"""Step 4 - Suppliers: pick vendors for an event's merch (owner: Kash).

Given merch items + quantities, a budget and an event date, decides whether one
vendor can do everything or the order should be split, and returns 3 strategy
plans (best value / safest timing / one-stop) with per-item backups, order-by
dates, HST, a 1-2 business-day safety buffer, and quantity-tier tips.

No AI and no network: prices and lead times come from supplier records in
backend/supplier_data/<city>.json (Toronto for now). Each record says where its
numbers came from (price_confidence: "published" | "estimate") so the UI can
flag estimates until a quote confirms them. Exa search + extraction can later
fill the same record format for other cities without changing this solver.

    POST /api/suppliers/plan    -> solve(request)
    GET  /api/suppliers/vendors -> load_vendors()
    python3 -m backend.suppliers request.json --pretty

Request:
{
  "items": [{"type": "sticker", "qty": 150}, {"type": "tshirt", "qty": 20}],
  "budget": 1500,               # CAD, tax included (optional)
  "event_date": "2026-12-12",
  "today": "2026-11-28",        # optional, defaults to real today
  "buffer_days": 2,             # business days of slack before the event
  "allow_rush": true
}
"""
import itertools
import json
import sys
from datetime import date, timedelta
from pathlib import Path

DATA = Path(__file__).resolve().parent / "supplier_data" / "toronto.json"
COORDINATION_COST = 20.0   # soft cost per extra vendor (another order to manage)
MAX_OPTIONS_PER_ITEM = 6   # prune before cartesian product
TIER_TIP_THRESHOLD = 0.15  # suggest next tier if it costs <= 15% more in total
PLURAL = {"tshirt": "T-shirts", "tote": "tote bags", "sticker": "stickers", "poster": "posters", "mug": "mugs"}


# ---------- dates ----------

def add_business_days(d, n):
    while n > 0:
        d += timedelta(days=1)
        if d.weekday() < 5:
            n -= 1
    return d


def sub_business_days(d, n):
    while n > 0:
        d -= timedelta(days=1)
        if d.weekday() < 5:
            n -= 1
    return d


def latest_order_date(deadline, lead, today):
    """Latest calendar day you can place the order and still arrive by deadline."""
    d = sub_business_days(deadline, lead)
    # a weekend after that business day behaves the same as ordering on it
    while add_business_days(d + timedelta(days=1), lead) <= deadline:
        d += timedelta(days=1)
    return max(d, today)


def business_days_between(a, b):
    """Business days from a to b (positive if b is after a)."""
    sign = 1
    if b < a:
        a, b, sign = b, a, -1
    n, d = 0, a
    while d < b:
        d += timedelta(days=1)
        if d.weekday() < 5:
            n += 1
    return sign * n


# ---------- pricing ----------

def unit_price(product, qty):
    price = None
    for tier in sorted(product["price_tiers"], key=lambda t: t["min_qty"]):
        if qty >= tier["min_qty"]:
            price = tier["unit"]
    return price


def next_tier(product, qty):
    for tier in sorted(product["price_tiers"], key=lambda t: t["min_qty"]):
        if tier["min_qty"] > qty:
            return tier
    return None


def lead_days(vendor, production_days):
    ship_days = 0 if vendor["location"].get("pickup") else vendor["shipping"]["days"]
    return production_days + ship_days


# ---------- options per item ----------

def item_options(item, vendors, today, deadline, allow_rush):
    """Every (vendor, standard|rush) way to make this item that arrives by deadline."""
    options, rejected = [], []
    for v in vendors:
        for p in v["products"]:
            if p["type"] != item["type"]:
                continue
            if item["qty"] < p["min_qty"]:
                rejected.append({"vendor": v["name"], "reason": "min order %d" % p["min_qty"]})
                continue
            unit = unit_price(p, item["qty"])
            speeds = [("standard", p["production_days"], 0)]
            if allow_rush and p.get("rush"):
                speeds.append(("rush", p["rush"]["production_days"], p["rush"]["surcharge_pct"]))
            for speed, prod_days, surcharge in speeds:
                days = lead_days(v, prod_days)
                arrival = add_business_days(today, days)
                if arrival > deadline:
                    rejected.append({"vendor": v["name"], "speed": speed,
                                     "reason": "arrives %s, too late" % arrival.isoformat()})
                    continue
                subtotal = unit * item["qty"] * (1 + surcharge / 100.0) + p.get("setup_fee", 0)
                options.append({
                    "item_type": item["type"],
                    "qty": item["qty"],
                    "vendor_id": v["id"],
                    "vendor": v["name"],
                    "variant": p["variant"],
                    "speed": speed,
                    "unit_price": round(unit * (1 + surcharge / 100.0), 2),
                    "subtotal": round(subtotal, 2),
                    "lead_days": days,
                    "arrival": arrival.isoformat(),
                    "order_by": latest_order_date(deadline, days, today).isoformat(),
                    "slack_days": business_days_between(arrival, deadline),
                    "pickup": bool(v["location"].get("pickup")),
                    "price_confidence": p.get("price_confidence", "estimate"),
                    "quote_required": v.get("quote_required", False),
                    "_product": p,
                })
    # if both standard and rush fit, standard is strictly cheaper -> drop dominated rush
    options = _drop_dominated(options)
    options.sort(key=lambda o: o["subtotal"])
    return options, rejected


def _drop_dominated(options):
    keep = []
    for o in options:
        dominated = any(
            x is not o and x["vendor_id"] == o["vendor_id"]
            and x["subtotal"] <= o["subtotal"] and x["slack_days"] >= o["slack_days"]
            and (x["subtotal"], -x["slack_days"]) != (o["subtotal"], -o["slack_days"])
            for x in options)
        if not dominated:
            keep.append(o)
    return keep


def _prune(options):
    """Keep the cheapest few plus the fastest and any pickup option, so strategies have variety."""
    keep = options[:MAX_OPTIONS_PER_ITEM]
    extras = [max(options, key=lambda o: o["slack_days"])] + [o for o in options if o["pickup"]]
    for e in extras:
        if e not in keep:
            keep.append(e)
    return keep


# ---------- plans ----------

def price_plan(lines, vendors_by_id, tax_rate):
    vendor_ids = sorted({l["vendor_id"] for l in lines})
    merch = sum(l["subtotal"] for l in lines)
    shipping = duties = 0.0
    for vid in vendor_ids:
        v = vendors_by_id[vid]
        vendor_merch = sum(l["subtotal"] for l in lines if l["vendor_id"] == vid)
        if not v["location"].get("pickup"):
            shipping += v["shipping"]["cost"]          # once per vendor, not per item
        d = v.get("duties", {})
        if not d.get("included", True):
            duties += vendor_merch * d.get("pct", 0) / 100.0 + d.get("brokerage_flat", 0)
    tax = (merch + shipping) * tax_rate
    total = merch + shipping + duties + tax
    return {
        "vendors": [vendors_by_id[v]["name"] for v in vendor_ids],
        "vendor_count": len(vendor_ids),
        "merch": round(merch, 2),
        "shipping": round(shipping, 2),
        "duties": round(duties, 2),
        "tax": round(tax, 2),
        "total": round(total, 2),
        "min_slack_days": min(l["slack_days"] for l in lines),
        "all_arrive_by": max(l["arrival"] for l in lines),
        # what the solver optimizes; coordination cost is soft, not charged
        "_score": total + COORDINATION_COST * (len(vendor_ids) - 1),
    }


def tier_tips(line):
    p = line["_product"]
    nt = next_tier(p, line["qty"])
    if not nt:
        return None
    cur_total = line["subtotal"]
    surcharge = line["unit_price"] / unit_price(p, line["qty"]) if unit_price(p, line["qty"]) else 1
    new_total = nt["unit"] * surcharge * nt["min_qty"] + p.get("setup_fee", 0)
    if new_total <= cur_total * (1 + TIER_TIP_THRESHOLD):
        extra = new_total - cur_total
        n = nt["min_qty"] - line["qty"]
        noun = PLURAL.get(line["item_type"], line["item_type"] + "s")
        if extra < -0.005:
            msg = "Order %d more %s and save $%.2f" % (n, noun, -extra)
        elif extra < 0.005:
            msg = "Get %d more %s for free" % (n, noun)
        else:
            msg = "Get %d more %s for only $%.2f extra" % (n, noun, extra)
        return {
            "item_type": line["item_type"],
            "vendor": line["vendor"],
            "message": msg + ": %d hits the $%.2f/each price tier" % (nt["min_qty"], nt["unit"] * surcharge),
            "extra_units": nt["min_qty"] - line["qty"],
            "extra_cost": round(new_total - cur_total, 2),
        }
    return None


def clean_line(l):
    return {k: v for k, v in l.items() if not k.startswith("_")}


def _error(msg):
    return {"ok": False, "error": msg, "deadline": None, "over_budget": False,
            "unfulfillable": [], "plans": []}


def load_vendors():
    return json.loads(DATA.read_text())


def solve(request, data=None):
    data = data or load_vendors()
    tax_rate = data["_meta"]["tax"]["rate"]
    vendors = data["vendors"]
    vendors_by_id = {v["id"]: v for v in vendors}

    # ---- normalize input (LLM output can be sloppy: strings, nulls, "$1,200") ----
    try:
        today = date.fromisoformat(request.get("today") or date.today().isoformat())
        event = date.fromisoformat(str(request["event_date"]))
    except (KeyError, ValueError):
        return _error("event_date missing or not YYYY-MM-DD")
    if event <= today:
        return _error("event date %s is not in the future" % event.isoformat())
    raw_budget = request.get("budget")
    try:
        budget = float(str(raw_budget).replace("$", "").replace(",", "")) if raw_budget not in (None, "") else float("inf")
    except ValueError:
        return _error("budget is not a number: %r" % raw_budget)
    items = []
    for it in request.get("items") or []:
        try:
            qty = int(float(str(it.get("qty", 0)).replace(",", "")))
        except ValueError:
            return _error("qty is not a number for %s" % it.get("type"))
        if qty <= 0:
            return _error("qty must be > 0 for %s" % it.get("type"))
        items.append({"type": str(it.get("type", "")).strip().lower(), "qty": qty})
    if not items:
        return _error("no items requested")
    deadline = sub_business_days(event, int(request.get("buffer_days", 2)))
    allow_rush = request.get("allow_rush", True)
    request = dict(request, items=items)

    per_item, unfulfillable = [], []
    for item in request["items"]:
        opts, rejected = item_options(item, vendors, today, deadline, allow_rush)
        if not opts:
            # nothing fits: find the soonest anyone could deliver, so the UI can suggest a fix
            far, _ = item_options(item, vendors, today, today + timedelta(days=120), allow_rush)
            soonest = min(far, key=lambda o: o["arrival"]) if far else None
            unfulfillable.append({
                "item": item,
                "why": rejected,
                "soonest": ({"arrival": soonest["arrival"], "vendor": soonest["vendor"], "speed": soonest["speed"]}
                            if soonest else None),
                "suggestion": ("Earliest possible: %s via %s%s. Move the event, cut quantity, "
                               "or swap this item." % (soonest["arrival"], soonest["vendor"],
                                                       " (rush)" if soonest["speed"] == "rush" else ""))
                              if soonest else "No vendor in the dataset makes this item.",
            })
        else:
            per_item.append((item, opts))

    if not per_item:
        return {"ok": False, "deadline": deadline.isoformat(), "over_budget": False,
                "unfulfillable": unfulfillable, "plans": []}

    candidates = []
    for combo in itertools.product(*[_prune(o) for _, o in per_item]):
        summary = price_plan(list(combo), vendors_by_id, tax_rate)
        candidates.append((summary, list(combo)))

    in_budget = [c for c in candidates if c[0]["total"] <= budget]
    pool = in_budget or candidates  # if nothing fits, still show closest plans
    over_budget = not in_budget

    strategies = [
        ("best_value", "Best value", lambda c: (c[0]["_score"], -c[0]["min_slack_days"])),
        ("safest_timing", "Safest timing", lambda c: (-c[0]["min_slack_days"], c[0]["_score"])),
        ("one_stop", "One-stop shop", lambda c: (c[0]["vendor_count"], c[0]["_score"])),
    ]
    plans, seen = [], set()
    for key, label, sort_key in strategies:
        for summary, lines in sorted(pool, key=sort_key):
            sig = tuple((l["vendor_id"], l["speed"]) for l in lines)
            if sig in seen:
                continue
            seen.add(sig)
            backups = []
            for line, (item, opts) in zip(lines, per_item):
                alt = next((o for o in opts if o["vendor_id"] != line["vendor_id"]), None)
                if alt:
                    backups.append(dict(clean_line(alt), replaces=line["vendor"],
                                        cost_delta=round(alt["subtotal"] - line["subtotal"], 2)))
            summary = {k: v for k, v in summary.items() if not k.startswith("_")}
            plans.append({
                "strategy": key,
                "label": label,
                "summary": summary,
                "within_budget": summary["total"] <= budget,
                "budget_left": round(budget - summary["total"], 2) if budget != float("inf") else None,
                "lines": [clean_line(l) for l in lines],
                "backups": backups,
                "tier_tips": [t for t in (tier_tips(l) for l in lines) if t],
                "needs_quote": sorted({l["vendor"] for l in lines if l["quote_required"]}),
            })
            break

    return {
        "ok": not unfulfillable and not over_budget,
        "deadline": deadline.isoformat(),
        "over_budget": over_budget,
        "unfulfillable": unfulfillable,
        "plans": plans,
    }


# ---------- CLI ----------

def pretty(result, budget):
    if result.get("error"):
        return "!! " + result["error"]
    out = ["Deliver-by deadline (event minus buffer): %s" % result.get("deadline")]
    if result.get("over_budget"):
        out.append("!! No plan fits the $%.0f budget; showing closest." % budget)
    for u in result["unfulfillable"]:
        out.append("!! Can't make %s x%d in time. %s" % (u["item"]["type"], u["item"]["qty"], u["suggestion"]))
    for p in result["plans"]:
        s = p["summary"]
        out.append("\n== %s: $%.2f (%d vendor%s, %d day%s slack)" % (
            p["label"], s["total"], s["vendor_count"], "" if s["vendor_count"] == 1 else "s",
            s["min_slack_days"], "" if s["min_slack_days"] == 1 else "s"))
        for l in p["lines"]:
            out.append("   %-8s x%-4d %-42s $%8.2f  %s, order by %s%s" % (
                l["item_type"], l["qty"], l["vendor"] + (" (RUSH)" if l["speed"] == "rush" else ""),
                l["subtotal"], "pickup " + l["arrival"] if l["pickup"] else "arrives " + l["arrival"],
                l["order_by"], "  [quote]" if l["quote_required"] else ""))
        out.append("   merch $%.2f + shipping $%.2f + duties $%.2f + HST $%.2f" % (
            s["merch"], s["shipping"], s["duties"], s["tax"]))
        for b in p["backups"]:
            out.append("   backup for %s: %s ($%+.2f)" % (b["item_type"], b["vendor"], b["cost_delta"]))
        for t in p["tier_tips"]:
            out.append("   tip: %s at %s" % (t["message"], t["vendor"]))
        if p["needs_quote"]:
            out.append("   prices are estimates until quoted: %s" % ", ".join(p["needs_quote"]))
    return "\n".join(out)


if __name__ == "__main__":
    req = json.loads(Path(sys.argv[1]).read_text())
    res = solve(req)
    if "--pretty" in sys.argv:
        print(pretty(res, float(req.get("budget", 0))))
    else:
        print(json.dumps(res, indent=2))
