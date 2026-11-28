"""VoiceOS <-> app bridge for the main flow (owner: Kash).

The Event Project lives in the browser (frontend/src/shell/project.js). The page sends a copy
here (PUT /api/project/snapshot) whenever it changes. A VoiceOS tool call turns into a short
list of ops, which we apply to that copy (so the next voice call sees it straight away) and
broadcast on /ws as {"type": "project_ops"}; frontend/src/shell/voiceBridge.js applies the same
ops to the real project. Ops:

    {"op": "set",    "path": ["org", "name"], "value": "Units"}
    {"op": "add",    "path": ["ideas", "selected"], "value": "tshirt"}     # array, no duplicates
    {"op": "remove", "path": ["ideas", "selected"], "value": "tshirt"}
    {"op": "route",  "value": "#/flow/suppliers"}
    {"op": "load_demo"}
"""

from __future__ import annotations

import copy
import re
from datetime import date, timedelta
from typing import Any

from . import suppliers

# Same ids and names as frontend/src/shell/catalog.js
CATALOG = {
    "tshirt": "T-shirt", "hoodie": "Hoodie", "tote": "Tote bag", "sticker": "Laptop sticker", "mug": "Mug",
    "cap": "Cap", "sunglasses": "Sunglasses", "pin": "Enamel pin", "socks": "Socks", "bottle": "Water bottle",
    "poster": "Poster",
}
ALIASES = {
    "t-shirt": "tshirt", "t shirt": "tshirt", "tee": "tshirt", "shirt": "tshirt", "hoody": "hoodie",
    "sweater": "hoodie", "sweatshirt": "hoodie", "tote bag": "tote", "bag": "tote", "laptop sticker": "sticker",
    "coffee mug": "mug", "cup": "mug", "shades": "sunglasses", "enamel pin": "pin", "badge": "pin",
    "sock": "socks", "water bottle": "bottle", "hat": "cap", "baseball cap": "cap", "posters": "poster", "sign": "poster",
}
GARMENT_COLORS = {"black": "#1b1c1f", "white": "#f6f6f4", "sand": "#d8c9ac", "navy": "#22304f"}
SOURCED = {"tshirt", "tote", "sticker", "mug", "poster"}  # covered by backend/supplier_data/toronto.json
STEPS = ["organisation", "ideas", "design", "suppliers", "promotion"]
STEP_ALIASES = {"organization": "organisation", "org": "organisation", "event": "organisation", "merch": "ideas",
                "merch ideas": "ideas", "idea": "ideas", "designs": "design", "vendors": "suppliers",
                "supplier": "suppliers", "quotes": "suppliers", "outreach": "suppliers", "posters": "promotion",
                "poster": "promotion", "social": "promotion", "brand": "brand", "brand imports": "brand",
                "logo": "brand", "assets": "assets", "venue": "venue"}
STRATEGIES = {"best value": "best_value", "cheapest": "best_value", "value": "best_value",
              "safest timing": "safest_timing", "safest": "safest_timing", "fastest": "safest_timing",
              "one stop": "one_stop", "one stop shop": "one_stop", "one vendor": "one_stop", "fewest": "one_stop"}
LABEL = {"best_value": "Best value", "safest_timing": "Safest timing", "one_stop": "One-stop shop"}


def _empty() -> dict[str, Any]:
    return {"org": {"name": "", "eventType": "Hackathon", "date": "", "headcount": "", "budget": ""},
            "ideas": {"selected": [], "custom": []}, "designs": {},
            "suppliers": {"location": "Toronto, ON", "messages": {}, "qty": {}, "buffer": "2"}}


def _demo() -> dict[str, Any]:  # mirrors demoProject() in project.js
    p = _empty()
    p["org"] = {"name": "Units", "eventType": "Hackathon", "date": (date.today() + timedelta(days=21)).isoformat(),
                "headcount": "300", "budget": "8000"}
    p["ideas"]["selected"] = ["tshirt", "hoodie", "sticker", "tote"]
    return p


_project: dict[str, Any] = _empty()


def snapshot() -> dict[str, Any]:
    return copy.deepcopy(_project)


def set_snapshot(p: dict[str, Any]) -> None:
    global _project
    base = _empty()
    for k in base:
        if isinstance(p.get(k), dict):
            base[k] = {**base[k], **p[k]}
    _project = base


def apply_ops(ops: list[dict[str, Any]]) -> None:
    global _project
    for o in ops:
        kind = o.get("op")
        if kind == "load_demo":
            _project = _demo()
            continue
        if kind not in ("set", "add", "remove"):
            continue
        *parents, last = o["path"]
        node = _project
        for key in parents:
            node = node.setdefault(key, {})
        if kind == "set":
            node[last] = o["value"]
        else:
            arr = node.setdefault(last, [])
            if kind == "add" and o["value"] not in arr:
                arr.append(o["value"])
            if kind == "remove" and o["value"] in arr:
                arr.remove(o["value"])


# ---------------------------------------------------------------- helpers

def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9 ]+", " ", str(s).lower()).strip()


def resolve_item(name: str) -> str:
    key = _norm(name).replace("  ", " ")
    for cand in (key, key.rstrip("s"), key[:-2] if key.endswith("es") else key):
        cand = ALIASES.get(cand, cand).replace(" ", "")
        cand = ALIASES.get(cand, cand)
        if cand in CATALOG:
            return cand
    for cid, label in CATALOG.items():
        if key in _norm(label) or _norm(label) in key:
            return cid
    raise ValueError(f"I don't have '{name}'. Options: " + ", ".join(v.lower() for v in CATALOG.values()) + ".")


def _day(iso: str) -> str:
    d = date.fromisoformat(iso)
    return f"{d.strftime('%a %b')} {d.day}"


def _route(step: str) -> str:
    return f"#/flow/{step}" if step in STEPS else f"#/{step}"


def _selected() -> list[str]:
    return list(dict.fromkeys(_project["ideas"]["selected"]))


def _qty(item: str) -> int:
    q = _project["suppliers"].get("qty", {}).get(item)
    return int(q) if q else int(float(_project["org"].get("headcount") or 0))


# ---------------------------------------------------------------- voice actions -> (message, ops)

def organisation(name="", event_type="", headcount=None, use_units_demo=False):
    if use_units_demo:
        return ("Loaded the Units demo: 300 builders, three weeks out, $8,000 budget, "
                "with t-shirts, hoodies, laptop stickers and tote bags."), [{"op": "load_demo"}, {"op": "route", "value": "#/flow/organisation"}]
    ops, said = [], []
    if name.strip():
        ops.append({"op": "set", "path": ["org", "name"], "value": name.strip()[:80]}); said.append(name.strip())
    if event_type.strip():
        types = {t.lower(): t for t in ("Hackathon", "Club event", "Networking night", "Conference", "Other")}
        label = types.get(event_type.strip().lower()) or next((t for k, t in types.items() if k.split()[0] in event_type.lower()), "Other")
        ops.append({"op": "set", "path": ["org", "eventType"], "value": label}); said.append(label.lower())
    if headcount:
        if int(headcount) <= 0:
            raise ValueError("Headcount has to be more than zero.")
        ops.append({"op": "set", "path": ["org", "headcount"], "value": str(int(headcount))}); said.append(f"{int(headcount)} people")
    if not ops:
        raise ValueError("Tell me the organisation name, event type or headcount.")
    ops.append({"op": "route", "value": "#/flow/organisation"})
    return "Organisation: " + ", ".join(said) + ".", ops


def event_details(event_date="", budget=None, headcount=None, buffer_days=None):
    ops, said = [], []
    if event_date.strip():
        try:
            d = date.fromisoformat(event_date.strip())
        except ValueError as exc:
            raise ValueError("Say the date like 2026-12-19.") from exc
        if d <= date.today():
            raise ValueError("The event date has to be in the future.")
        ops.append({"op": "set", "path": ["org", "date"], "value": d.isoformat()}); said.append(f"event on {_day(d.isoformat())}")
    if budget is not None:
        if float(budget) < 0:
            raise ValueError("The budget can't be negative.")
        ops.append({"op": "set", "path": ["org", "budget"], "value": f"{float(budget):g}"}); said.append(f"budget ${float(budget):,.0f}")
    if headcount:
        ops.append({"op": "set", "path": ["org", "headcount"], "value": str(int(headcount))}); said.append(f"{int(headcount)} people")
    if buffer_days:
        if int(buffer_days) not in (1, 2):
            raise ValueError("The safety buffer is 1 or 2 business days.")
        ops.append({"op": "set", "path": ["suppliers", "buffer"], "value": str(int(buffer_days))}); said.append(f"{int(buffer_days)}-day buffer")
    if not ops:
        raise ValueError("Tell me the date, budget, headcount or buffer.")
    return "Set " + ", ".join(said) + ".", ops


def add_merch(item, quantity=None, colour=""):
    cid = resolve_item(item)
    ops = [{"op": "add", "path": ["ideas", "selected"], "value": cid}]
    said = CATALOG[cid]
    if quantity:
        if int(quantity) <= 0:
            raise ValueError("Quantity has to be more than zero.")
        ops.append({"op": "set", "path": ["suppliers", "qty", cid], "value": int(quantity)})
        said = f"{int(quantity)} × {said}"
    if colour.strip():
        hexv = GARMENT_COLORS.get(_norm(colour))
        if not hexv:
            raise ValueError("Colours: black, white, sand or navy.")
        design = {**_project["designs"].get(cid, {}), "color": hexv}
        ops.append({"op": "set", "path": ["designs", cid], "value": design})
        said += f" in {_norm(colour)}"
    if cid not in SOURCED:
        said += ". It's not in our Toronto supplier list yet, so I'll draft a quote request for it"
    ops.append({"op": "route", "value": "#/flow/ideas"})
    return f"Added {said}.", ops


# Studio (frontend/src/design): ready-made all-over designs and the main 3D mug mesh.
STUDIO_DESIGNS = {
    "bricks": "brick wall", "stripes": "diagonal stripes", "confetti": "confetti blocks",
    "sunburst": "sunburst", "blocks": "colour blocks", "blueprint": "blueprint grid",
}


def studio_design(item, design):
    cid = resolve_item(item)
    key = _norm(design).split(" ")[0] if design else ""
    key = next((k for k, label in STUDIO_DESIGNS.items() if key and (key == k or key in label)), "")
    if not key:
        raise ValueError("Ready-made designs: " + ", ".join(STUDIO_DESIGNS) + ".")
    current = {**_project["designs"].get(cid, {}), "full": key, "fullColors": {}, "fullBase": None}
    return f"The {CATALOG[cid].lower()} now has the {STUDIO_DESIGNS[key]} design. It shows in the Studio section of the Design step.", [
        {"op": "add", "path": ["ideas", "selected"], "value": cid},
        {"op": "set", "path": ["designs", cid], "value": current},
        {"op": "route", "value": "#/flow/design"},
    ]


def studio_main_model():
    current = {**_project["designs"].get("mug", {}), "model": {"id": "units-mug", "title": "Units mug", "changes": []}, "mainMesh": "units-mug"}
    return "The Units mug 3D model is set. Open the mug's 3D model view in the Studio section of the Design step to turn it.", [
        {"op": "add", "path": ["ideas", "selected"], "value": "mug"},
        {"op": "set", "path": ["designs", "mug"], "value": current},
        {"op": "route", "value": "#/flow/design"},
    ]


def remove_merch(item):
    cid = resolve_item(item)
    return f"Removed {CATALOG[cid].lower()}.", [{"op": "remove", "path": ["ideas", "selected"], "value": cid},
                                                {"op": "route", "value": "#/flow/ideas"}]


def show(step):
    key = STEP_ALIASES.get(_norm(step), _norm(step))
    if key not in STEPS and key not in ("brand", "assets", "venue"):
        raise ValueError("Steps: organisation, merch ideas, design, suppliers, promotion. Tabs: brand, assets, venue.")
    return f"Showing {key}.", [{"op": "route", "value": _route(key)}]


def find_suppliers(plan=""):
    strategy = _project["suppliers"].get("strategy") or "best_value"
    if plan.strip():
        strategy = STRATEGIES.get(_norm(plan).replace("_", " "), STRATEGIES.get(_norm(plan)))
        if not strategy:
            raise ValueError("Plans: best value, safest timing, or one-stop shop.")
    org = _project["org"]
    if not org.get("date"):
        raise ValueError("I need the event date first.")
    items = [i for i in _selected() if i in SOURCED]
    if not items:
        raise ValueError("Pick some merch first, like t-shirts, stickers or tote bags.")
    if not all(_qty(i) > 0 for i in items):
        raise ValueError("I need the headcount or a quantity for each item.")
    req: dict[str, Any] = {"items": [{"type": i, "qty": _qty(i)} for i in items], "event_date": org["date"],
                           "buffer_days": int(_project["suppliers"].get("buffer") or 2), "allow_rush": True}
    if str(org.get("budget") or "").strip():
        req["budget"] = org["budget"]
    result = suppliers.solve(req)
    if result.get("error"):
        raise ValueError(result["error"])
    ops = [{"op": "set", "path": ["suppliers", "plan"], "value": result},
           {"op": "set", "path": ["suppliers", "strategy"], "value": strategy},
           {"op": "route", "value": "#/flow/suppliers"}]
    return _speak(result, strategy), ops


def _speak(result, strategy):
    out = []
    for u in result.get("unfulfillable", []):
        s = u.get("soonest")
        out.append(f"{CATALOG.get(u['item']['type'], u['item']['type'])} can't arrive in time"
                   + (f"; earliest is {_day(s['arrival'])} via {s['vendor']}." if s else "."))
    plans = result.get("plans") or []
    if not plans:
        return " ".join(out) or "No plan found."
    p = next((x for x in plans if x["strategy"] == strategy), plans[0])
    s = p["summary"]
    budget = ""
    if p.get("budget_left") is not None:
        budget = f", ${abs(p['budget_left']):,.0f} {'under' if p['within_budget'] else 'over'} budget"
    out.append(f"{LABEL[p['strategy']]}: ${s['total']:,.2f} with HST from {s['vendor_count']} "
               f"supplier{'s' if s['vendor_count'] != 1 else ''}{budget}.")
    for line in p["lines"]:
        how = "pickup" if line["pickup"] else "shipped"
        out.append(f"{CATALOG.get(line['item_type'], line['item_type'])}s from {line['vendor']} ({how}), order by {_day(line['order_by'])}.")
    out.append(f"Everything is in hand by {_day(s['all_arrive_by'])}.")
    if any(l.get("price_confidence") == "estimate" for l in p["lines"]):
        out.append("Some prices are estimates until the quotes come back.")
    others = [f"{LABEL[x['strategy']]} ${x['summary']['total']:,.0f}" for x in plans if x is not p]
    if others:
        out.append("Other options: " + "; ".join(others) + ".")
    return " ".join(out)


def describe():
    o = _project["org"]
    items = ", ".join(f"{_qty(i) or '?'} {CATALOG.get(i, i).lower()}s" for i in _selected()) or "no merch yet"
    bits = [o.get("name") or "No organisation yet"]
    if o.get("headcount"):
        bits.append(f"{o['headcount']} people")
    if o.get("date"):
        bits.append(_day(o["date"]))
    if o.get("budget"):
        bits.append(f"${float(o['budget']):,.0f} budget")
    msgs = _project["suppliers"].get("messages", {})
    approved = sum(1 for m in msgs.values() if isinstance(m, dict) and m.get("approved"))
    return ", ".join(bits) + f". Merch: {items}. {approved} quote request{'s' if approved != 1 else ''} approved."
