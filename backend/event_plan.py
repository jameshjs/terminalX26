"""Shared state for the /plan flow so VoiceOS (MCP) and the browser edit the same thing.

Flow: 1 organisation -> 2 merch -> 3 design -> 4 suppliers.
The browser PUTs its whole state on every change; MCP tools make targeted
changes. app.py broadcasts every change on /ws as {"type": "plan_state", ...}
so every open page follows along live. In-memory: one event per server process.
"""

from __future__ import annotations

import copy
import re
from datetime import date, timedelta
from typing import Any

from . import suppliers

UNITS = {"name": "Units", "event": "Terminal X26"}

# Must match web colours in plan-flow/mockups.js (same order).
PRODUCTS: dict[str, dict[str, Any]] = {
    "tshirt": {"label": "T-shirt", "qty": 50, "colours": ["Black", "White", "Sand", "Navy", "Yellow"]},
    "tote": {"label": "Tote bag", "qty": 100, "colours": ["Natural", "Black"]},
    "sticker": {"label": "Sticker", "qty": 200, "colours": ["White border", "Dark", "Yellow"]},
    "poster": {"label": "Poster", "qty": 10, "colours": ["Paper", "Ink", "Signal"]},
    "mug": {"label": "Mug", "qty": 24, "colours": ["White", "Black"]},
}
ALIASES = {
    "t-shirt": "tshirt", "t shirt": "tshirt", "tee": "tshirt", "tees": "tshirt", "shirt": "tshirt", "shirts": "tshirt",
    "tshirts": "tshirt", "t-shirts": "tshirt", "tote bag": "tote", "tote bags": "tote", "totes": "tote", "bag": "tote",
    "bags": "tote", "stickers": "sticker", "laptop sticker": "sticker", "laptop stickers": "sticker", "posters": "poster",
    "sign": "poster", "signs": "poster", "mugs": "mug", "cup": "mug", "cups": "mug", "coffee mug": "mug",
}
STEPS = {"organisation": 1, "organization": 1, "brand": 1, "merch": 2, "design": 3, "designs": 3,
         "suppliers": 4, "vendors": 4, "price": 4, "prices": 4}
STRATEGIES = {
    "best_value": "best_value", "cheapest": "best_value", "best value": "best_value", "value": "best_value",
    "safest_timing": "safest_timing", "safest": "safest_timing", "fastest": "safest_timing", "safe": "safest_timing",
    "one_stop": "one_stop", "one stop": "one_stop", "one-stop": "one_stop", "one vendor": "one_stop", "single": "one_stop",
}


def _fresh() -> dict[str, Any]:
    return {
        "step": 1,
        "org": UNITS["name"],
        "event": UNITS["event"],
        "logo": {"preset": "units"},
        "textLogo": False,
        "items": {t: {"on": False, "qty": p["qty"], "color": 0} for t, p in PRODUCTS.items()},
        "date": (date.today() + timedelta(days=14)).isoformat(),
        "budget": "",
        "buffer": "2",
        "strategy": "best_value",
    }


_state: dict[str, Any] = _fresh()


def get_state() -> dict[str, Any]:
    return copy.deepcopy(_state)


def reset() -> dict[str, Any]:
    global _state
    _state = _fresh()
    return get_state()


def replace(new_state: dict[str, Any]) -> dict[str, Any]:
    """Browser writes its whole state. Keep only known keys, fill gaps from defaults."""
    global _state
    base = _fresh()
    for key in base:
        if key in new_state:
            base[key] = new_state[key]
    items = base["items"] if isinstance(base["items"], dict) else {}
    base["items"] = {t: {**_fresh()["items"][t], **(items.get(t) or {})} for t in PRODUCTS}
    _state = base
    return get_state()


# ---------------------------------------------------------------- voice-friendly edits

def resolve_item(name: str) -> str:
    key = re.sub(r"\s+", " ", str(name).strip().lower())
    key = ALIASES.get(key, key)
    if key not in PRODUCTS:
        raise ValueError(f"Unknown merch '{name}'. Options: t-shirt, tote bag, sticker, poster, mug.")
    return key


def set_organisation(name: str = "", event_name: str = "", use_units: bool = False) -> str:
    if use_units:
        _state.update(org=UNITS["name"], event=UNITS["event"], logo={"preset": "units"}, textLogo=False)
    if name.strip():
        new = name.strip()[:60]
        if new.lower() != "units" and isinstance(_state.get("logo"), dict):
            _state.update(logo=None, textLogo=True)  # Units logo doesn't belong to another org
        if new.lower() == "units":
            _state.update(logo={"preset": "units"}, textLogo=False)
        _state["org"] = new
    if event_name.strip():
        _state["event"] = event_name.strip()[:60]
    _state["step"] = max(_state["step"], 1)
    logo = "Units logo" if isinstance(_state.get("logo"), dict) else ("uploaded logo" if _state.get("logo") else "text logo")
    return f"Organisation set to {_state['org']}" + (f" for {_state['event']}" if _state["event"] else "") + f", using the {logo}."


def set_merch(item: str, quantity: int | None = None, colour: str = "", selected: bool = True) -> str:
    t = resolve_item(item)
    it = _state["items"][t]
    label = PRODUCTS[t]["label"]
    if not selected:
        it["on"] = False
        return f"Removed {label.lower()}s."
    it["on"] = True
    if quantity is not None:
        if int(quantity) <= 0:
            raise ValueError("Quantity must be more than 0.")
        it["qty"] = int(quantity)
    msg = f"{label} × {it['qty']}"
    if colour.strip():
        names = PRODUCTS[t]["colours"]
        match = next((i for i, n in enumerate(names) if n.lower() == colour.strip().lower()), None)
        if match is None:
            match = next((i for i, n in enumerate(names) if colour.strip().lower() in n.lower()), None)
        if match is None:
            raise ValueError(f"{label} colours: {', '.join(names)}.")
        it["color"] = match
        msg += f" in {names[match].lower()}"
    if _state["step"] < 2:
        _state["step"] = 2
    return msg + "."


def set_event_details(event_date: str = "", budget: float | None = None, buffer_days: int | None = None) -> str:
    parts = []
    if event_date.strip():
        try:
            d = date.fromisoformat(event_date.strip())
        except ValueError as exc:
            raise ValueError("Give the event date as YYYY-MM-DD, e.g. 2026-12-12.") from exc
        if d <= date.today():
            raise ValueError("The event date has to be in the future.")
        _state["date"] = d.isoformat()
        parts.append(f"event on {_day(d.isoformat())}")
    if budget is not None:
        if float(budget) < 0:
            raise ValueError("Budget can't be negative.")
        _state["budget"] = str(int(budget)) if float(budget).is_integer() else str(budget)
        parts.append(f"budget ${float(budget):,.0f}")
    if buffer_days is not None:
        if int(buffer_days) not in (1, 2):
            raise ValueError("Safety buffer is 1 or 2 business days.")
        _state["buffer"] = str(int(buffer_days))
        parts.append(f"{int(buffer_days)}-day safety buffer")
    if not parts:
        raise ValueError("Tell me the event date, budget, or buffer days.")
    return "Set " + ", ".join(parts) + "."


def go_to_step(step: str | int) -> str:
    n = step if isinstance(step, int) else STEPS.get(str(step).strip().lower())
    if n not in (1, 2, 3, 4):
        raise ValueError("Steps: organisation, merch, design, suppliers.")
    if n >= 2 and not selected_items():
        raise ValueError("Pick some merch first, e.g. 'add 200 stickers'.")
    _state["step"] = n
    return f"Showing step {n}: {['organisation', 'merch', 'design', 'suppliers'][n - 1]}."


def selected_items() -> list[dict[str, Any]]:
    return [{"type": t, "qty": it["qty"]} for t, it in _state["items"].items() if it["on"] and it["qty"] > 0]


# ---------------------------------------------------------------- suppliers

def solve_current() -> dict[str, Any]:
    req: dict[str, Any] = {
        "items": selected_items(),
        "event_date": _state["date"],
        "buffer_days": int(_state["buffer"]),
        "allow_rush": True,
    }
    if str(_state.get("budget", "")).strip():
        req["budget"] = _state["budget"]
    return suppliers.solve(req)


def find_suppliers(strategy: str = "") -> tuple[str, dict[str, Any]]:
    if not selected_items():
        raise ValueError("Pick some merch first, e.g. 'add 200 stickers and 50 t-shirts'.")
    if strategy.strip():
        key = STRATEGIES.get(strategy.strip().lower().replace("-", " ").replace("_", " "),
                             STRATEGIES.get(strategy.strip().lower()))
        if not key:
            raise ValueError("Plans: best value, safest timing, or one-stop shop.")
        _state["strategy"] = key
    result = solve_current()
    if result.get("error"):
        raise ValueError(result["error"])
    _state["step"] = 4
    return speak(result), result


def _day(iso: str) -> str:
    d = date.fromisoformat(iso)
    return f"{d.strftime('%a %b')} {d.day}"


def speak(result: dict[str, Any]) -> str:
    """Short summary VoiceOS can read out."""
    out = []
    for u in result.get("unfulfillable", []):
        s = u.get("soonest")
        name = PRODUCTS.get(u["item"]["type"], {}).get("label", u["item"]["type"])
        out.append(f"{name}s can't arrive in time" + (f"; earliest is {_day(s['arrival'])} via {s['vendor']}." if s else "."))
    plans = result.get("plans") or []
    if not plans:
        return " ".join(out) or "No plan found."
    plan = next((p for p in plans if p["strategy"] == _state["strategy"]), plans[0])
    s = plan["summary"]
    budget = ""
    if plan.get("budget_left") is not None:
        budget = (f", ${plan['budget_left']:,.0f} under budget" if plan["within_budget"]
                  else f", ${-plan['budget_left']:,.0f} over budget")
    out.append(f"{plan['label']}: ${s['total']:,.2f} with HST from {s['vendor_count']} "
               f"vendor{'s' if s['vendor_count'] != 1 else ''}{budget}.")
    for line in plan["lines"]:
        label = PRODUCTS.get(line["item_type"], {}).get("label", line["item_type"])
        how = "pickup" if line["pickup"] else "shipped"
        out.append(f"{label}s from {line['vendor']} ({how}), order by {_day(line['order_by'])}.")
    out.append(f"Everything is in hand by {_day(s['all_arrive_by'])}, before the {_state['buffer']}-day buffer.")
    if plan.get("needs_quote"):
        out.append("Prices are estimates until we get quotes from " + " and ".join(plan["needs_quote"]) + ".")
    others = [f"{p['label']} ${p['summary']['total']:,.0f}" for p in plans if p is not plan]
    if others:
        out.append("Other options: " + "; ".join(others) + ".")
    return " ".join(out)


def describe() -> str:
    st = _state
    items = ", ".join(f"{i['qty']} {PRODUCTS[i['type']]['label'].lower()}s" for i in selected_items()) or "no merch yet"
    budget = f"${float(st['budget']):,.0f} budget" if str(st.get("budget", "")).strip() else "no budget set"
    step = ["organisation", "merch", "design", "suppliers"][st["step"] - 1]
    return (f"{st['org']}" + (f", {st['event']}" if st["event"] else "") + f" on {_day(st['date'])}: {items}; {budget}; "
            f"{st['buffer']}-day buffer. On the {step} step.")
