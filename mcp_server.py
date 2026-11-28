"""VoiceForge OS — Universal local stdio MCP server for VoiceOS, Claude Code & Codex.

Control ALL FIVE creation studios by voice from macOS VoiceOS:
  1. Architecture (Houses, Interiors, Rooms, Cutaway & Walkthrough)
  2. Industrial Hardware (CAD Enclosures, Gadgets, Exploded View, 3D-print STL/GLB)
  3. Automotive (Concept Cars, SUVs, Hypercars, Paint/Stance/Wheels)
  4. 2D & 3D Posters (Swiss Brutalist, Bauhaus, Risograph, ElevenLabs Art + Live 3D)
  5. Website Design (Live Responsive Landing Pages + Interactive 3D Hero + Code Export)

Connect in VoiceOS:
  Settings -> Integrations -> Custom Integrations -> Add
  Command:
    /path/to/terminalX26/.venv/bin/python /path/to/terminalX26/mcp_server.py
  (replace /path/to/terminalX26 with the full path to your clone)
"""

from __future__ import annotations

import logging
import math
import os
import sys
from pathlib import Path
from typing import Any

import httpx
from dotenv import load_dotenv
from mcp.server.fastmcp import FastMCP

HERE = Path(__file__).resolve().parent
load_dotenv(HERE / ".env")

logging.basicConfig(stream=sys.stderr, level=logging.INFO, format="%(levelname)s %(message)s")
log = logging.getLogger("voiceforge-mcp")

API_BASE = os.environ.get("ARCHITECT_API_BASE", "http://127.0.0.1:8765").rstrip("/")

mcp = FastMCP("voiceforge-os")


async def _api(method: str, path: str, json_body: dict[str, Any] | None = None) -> dict[str, Any]:
    try:
        async with httpx.AsyncClient(base_url=API_BASE, timeout=httpx.Timeout(60.0, connect=5.0)) as client:
            resp = await client.request(method, path, json=json_body)
            if not resp.is_success:
                raise RuntimeError(f"VoiceForge API {resp.status_code}: {resp.text[:300]}")
            return resp.json()
    except httpx.ConnectError as exc:
        raise RuntimeError(
            f"VoiceForge OS server is not running at {API_BASE}. "
            f"Start it with: cd {HERE} && ./start.sh"
        ) from exc


# ---------------------------------------------------------------- universal studio tools


@mcp.tool()
async def switch_studio(studio: str) -> str:
    """Switch the live VoiceForge OS web app between studios:
    'architecture' (houses & interiors), 'hardware' (industrial CAD gadgets),
    'automotive' (concept cars), 'poster' (2D/3D posters), or 'website' (live web design)."""
    data = await _api("POST", "/api/studio/switch", {"studio": studio, "source": "voiceos"})
    return data.get("message", f"Switched to {studio}.")


@mcp.tool()
async def dictate_design(command: str) -> str:
    """Execute ANY natural spoken design command across houses, hardware, cars, 2D/3D posters,
    or websites. Automatically switches studios or triggers ElevenLabs Image -> 3D Mesh when needed."""
    data = await _api("POST", "/api/voice/command", {"command": command, "source": "voiceos"})
    return data.get("message", "Applied design command.")


@mcp.tool()
async def send_to_studio(target_studio: str, from_studio: str = "") -> str:
    """Cross-studio handoff! Send your current creation (e.g. a hardware gadget or concept car)
    straight into 'poster', 'website', or 'architecture' (e.g. park your car outside your house)."""
    payload: dict[str, Any] = {"target_studio": target_studio, "source": "voiceos"}
    if from_studio.strip():
        payload["from_studio"] = from_studio.strip()
    data = await _api("POST", "/api/studio/transfer", payload)
    return data.get("message", f"Transferred asset to {target_studio}.")


@mcp.tool()
async def design_hardware(
    preset: str = "",
    name: str = "",
    finish: str = "",
    color: str = "",
    accent_color: str = "",
    width_mm: int | None = None,
    height_mm: int | None = None,
    depth_mm: int | None = None,
    exploded: bool | None = None,
) -> str:
    """Design industrial hardware / CAD enclosures in Hardware Studio.
    `preset`: ai_recorder, smart_speaker, wearable_watch, camera_module, drone_controller.
    `finish`: anodized_aluminum, brushed_titanium, matte_ceramic, carbon_fiber, matte_black, translucent_poly.
    Set `exploded=True` for an exploded assembly view showing internal PCB & battery."""
    patch: dict[str, Any] = {}
    if name:
        patch["name"] = name
    if finish:
        patch["finish"] = finish
    if color:
        patch["color"] = color
    if accent_color:
        patch["accent_color"] = accent_color
    if width_mm is not None:
        patch["width_mm"] = width_mm
    if height_mm is not None:
        patch["height_mm"] = height_mm
    if depth_mm is not None:
        patch["depth_mm"] = depth_mm
    if exploded is not None:
        patch["exploded"] = exploded
    data = await _api("POST", "/api/hardware", {"preset": preset or None, "patch": patch, "source": "voiceos"})
    return data.get("message", "Hardware updated.")


@mcp.tool()
async def design_vehicle(
    preset: str = "",
    name: str = "",
    paint_color: str = "",
    paint_finish: str = "",
    ride_height: float | None = None,
    has_spoiler: bool | None = None,
    environment: str = "",
) -> str:
    """Design a 3D concept car or vehicle in Automotive Studio.
    `preset`: ev_coupe, hypercar, offroad_suv, cyber_truck.
    `paint_finish`: metallic, clearcoat, matte, brushed_steel.
    `environment`: tokyo_dusk, studio_dark, desert_sun."""
    patch: dict[str, Any] = {}
    if name:
        patch["name"] = name
    if paint_color:
        patch["paint_color"] = paint_color
    if paint_finish:
        patch["paint_finish"] = paint_finish
    if ride_height is not None:
        patch["ride_height"] = ride_height
    if has_spoiler is not None:
        patch["has_spoiler"] = has_spoiler
    if environment:
        patch["environment"] = environment
    data = await _api("POST", "/api/automotive", {"preset": preset or None, "patch": patch, "source": "voiceos"})
    return data.get("message", "Vehicle updated.")


@mcp.tool()
async def design_poster(
    template: str = "",
    headline: str = "",
    subheadline: str = "",
    aspect: str = "",
    bg_color: str = "",
    accent_color: str = "",
    mode_3d: bool | None = None,
    subject_source: str = "",
) -> str:
    """Design a hybrid 2D / 3D poster in Poster Studio.
    `template`: swiss_brutalist, neo_chrome, bauhaus_editorial, risograph_bold.
    `aspect`: a2_portrait, square, story_9_16, banner_16_9.
    `subject_source`: hardware, automotive, or architecture."""
    patch: dict[str, Any] = {}
    if headline:
        patch["headline"] = headline
    if subheadline:
        patch["subheadline"] = subheadline
    if aspect:
        patch["aspect"] = aspect
    if bg_color:
        patch["bg_color"] = bg_color
    if accent_color:
        patch["accent_color"] = accent_color
    if mode_3d is not None:
        patch["mode_3d"] = mode_3d
    if subject_source:
        patch["subject_source"] = subject_source
    data = await _api("POST", "/api/poster", {"template": template or None, "patch": patch, "source": "voiceos"})
    return data.get("message", "Poster updated.")


@mcp.tool()
async def design_website(
    template: str = "",
    brand: str = "",
    headline: str = "",
    subheadline: str = "",
    theme: str = "",
    accent_color: str = "",
    viewport: str = "",
    hero_subject: str = "",
) -> str:
    """Design a live responsive website in Website Studio with optional embedded 3D hero.
    `template`: hardware_launch, automotive_reveal, architecture_studio, creative_agency.
    `theme`: dark or light. `viewport`: desktop, tablet, mobile."""
    patch: dict[str, Any] = {}
    if brand:
        patch["brand"] = brand
    if headline:
        patch["headline"] = headline
    if subheadline:
        patch["subheadline"] = subheadline
    if accent_color:
        patch["accent_color"] = accent_color
    if viewport:
        patch["viewport"] = viewport
    if hero_subject:
        patch["hero_subject"] = hero_subject
    if theme.lower() == "light":
        patch.update({"theme": "light", "bg_color": "#f6f3ec", "surface_color": "#ebe5da", "text_color": "#15171c"})
    elif theme.lower() == "dark":
        patch.update({"theme": "dark", "bg_color": "#0b0e14", "surface_color": "#141923", "text_color": "#f4f6fa"})
    data = await _api("POST", "/api/website", {"template": template or None, "patch": patch, "source": "voiceos"})
    return data.get("message", "Website updated.")


@mcp.tool()
async def generate_visual_or_3d(
    prompt: str,
    target_studio: str = "architecture",
    mode: str = "auto",
    mesh_provider: str = "auto",
) -> str:
    """Generate an ElevenLabs Flows Image (for posters/websites) OR an ElevenLabs Concept Image ->
    3D GLB Mesh (via Meshy / Tripo3D / fal.ai / Procedural) for architecture, hardware, or automotive."""
    data = await _api(
        "POST",
        "/api/pipeline/generate-asset",
        {
            "prompt": prompt,
            "target_studio": target_studio,
            "mode": mode,
            "mesh_provider": mesh_provider,
            "source": "voiceos",
        },
    )
    return data.get("message", "Generation started.")


# ---------------------------------------------------------------- architecture tools (preserved)


@mcp.tool()
async def build_house(
    style: str = "modern_villa",
    stories: int = 2,
    width: float = 14.0,
    depth: float = 10.0,
    roof_style: str = "",
    wall_material: str = "",
    furnished: bool = True,
) -> str:
    """Build or rebuild a complete 3D architectural house with interior rooms and furnishings."""
    payload: dict[str, Any] = {
        "style": style,
        "stories": stories,
        "width": width,
        "depth": depth,
        "furnished": furnished,
        "source": "voiceos",
    }
    if roof_style.strip():
        payload["roof_style"] = roof_style.strip()
    if wall_material.strip():
        payload["wall_material"] = wall_material.strip()
    data = await _api("POST", "/api/house/build", payload)
    return data.get("message", "House built.")


@mcp.tool()
async def add_room(room_type: str, floor: int = 1, width: float = 5.0, depth: float = 4.5) -> str:
    """Add an interior room (living_room, kitchen, bedroom, bathroom, dining_room, office)."""
    data = await _api(
        "POST",
        "/api/rooms",
        {"room_type": room_type, "floor": floor, "width": width, "depth": depth, "source": "voiceos"},
    )
    return data.get("message", "Room added.")


@mcp.tool()
async def create_3d_object(
    prompt: str,
    room: str = "living_room",
    mesh_provider: str = "auto",
    image_model: str = "",
    scale: float = 1.0,
) -> str:
    """Create a custom 3D mesh via ElevenLabs Flows Image -> 3D Mesh and place it inside the house."""
    payload: dict[str, Any] = {
        "prompt": prompt,
        "room": room,
        "scale": [scale, scale, scale],
        "mesh_provider": mesh_provider,
        "source": "voiceos",
    }
    if image_model.strip():
        payload["image_model"] = image_model.strip()
    data = await _api("POST", "/api/pipeline/generate-object", payload)
    return data.get("message", "3D mesh creation started.")


@mcp.tool()
async def set_camera_view(mode: str = "dollhouse", room: str = "") -> str:
    """Switch Architecture camera: exterior, dollhouse (cutaway inside), interior (walkthrough), blueprint."""
    data = await _api("POST", "/api/camera", {"mode": mode, "active_room": room or None, "source": "voiceos"})
    return data.get("message", f"Camera set to {mode}.")


@mcp.tool()
async def set_environment(time_of_day: str = "golden_hour") -> str:
    """Change Architecture sky & lighting: morning, noon, golden_hour, twilight, night."""
    data = await _api("POST", "/api/environment", {"time_of_day": time_of_day, "source": "voiceos"})
    return data.get("message", f"Environment set to {time_of_day}.")


@mcp.tool()
async def modify_object(
    object_id_or_name: str,
    action: str = "update",
    x: float | None = None,
    y: float | None = None,
    z: float | None = None,
    rotation_degrees: float | None = None,
    scale: float | None = None,
    color: str = "",
) -> str:
    """Move, rotate, scale, recolor, or delete an object inside the Architecture scene."""
    if action.lower().strip() == "delete":
        data = await _api("DELETE", f"/api/objects/{object_id_or_name}")
        return data.get("message", "Object deleted.")
    patch: dict[str, Any] = {}
    if x is not None and y is not None and z is not None:
        patch["position"] = [x, y, z]
    if rotation_degrees is not None:
        patch["rotation"] = [0.0, math.radians(rotation_degrees), 0.0]
    if scale is not None:
        patch["scale"] = [scale, scale, scale]
    if color.strip():
        patch["color"] = color.strip()
    data = await _api("PATCH", f"/api/objects/{object_id_or_name}", patch)
    return data.get("message", "Object updated.")


@mcp.tool()
async def get_workspace_summary() -> str:
    """Inspect the active studio and current designs across Architecture, Hardware, Automotive, Poster, and Website."""
    data = await _api("GET", "/api/scene/summary")
    return data.get("summary", "No workspace data.")


@mcp.tool()
async def undo_last_change() -> str:
    """Undo the most recent architecture edit."""
    data = await _api("POST", "/api/scene/undo")
    return data.get("message", "Undone.")


# ---------------------------------------------------------------- event merch flow (main app)
# Organisation -> Merch ideas -> Design -> Suppliers -> Promotion. Each call edits the open app's
# Event Project live (backend/event_plan.py + frontend/src/shell/voiceBridge.js).


async def _voice(action: str, **args: Any) -> str:
    """POST /api/project/voice. A 400 (bad item, past date...) comes back as a sentence to say."""
    body = {"action": action, "args": {k: v for k, v in args.items() if v not in (None, "", 0, -1)}}
    try:
        async with httpx.AsyncClient(base_url=API_BASE, timeout=httpx.Timeout(30.0, connect=5.0)) as client:
            resp = await client.post("/api/project/voice", json=body)
    except httpx.ConnectError as exc:
        raise RuntimeError(f"VoiceForge server is not running at {API_BASE}. Start it with ./start.sh") from exc
    if resp.status_code == 400:
        return resp.json().get("detail", "That didn't work.")
    if not resp.is_success:
        raise RuntimeError(f"VoiceForge API {resp.status_code}: {resp.text[:300]}")
    return resp.json().get("message", "Done.")


@mcp.tool()
async def set_event_organisation(name: str = "", event_type: str = "", headcount: int = 0, use_units_demo: bool = False) -> str:
    """Step 1 of event merch planning: who the event is for.
    name: organisation or club (e.g. 'Western Run Club'). event_type: e.g. 'Hackathon', 'Club event', 'Networking'.
    headcount: number of attendees (merch quantities start from this).
    use_units_demo: true to load the demo event (Units, 300 builders, t-shirts + stickers + totes)."""
    return await _voice("organisation", name=name, event_type=event_type, headcount=headcount or None,
                        use_units_demo=use_units_demo or None)


@mcp.tool()
async def set_event_details(event_date: str = "", budget: float = -1, headcount: int = 0, buffer_days: int = 0) -> str:
    """Set the event date, merch budget, headcount and safety buffer.
    event_date: YYYY-MM-DD (convert spoken dates, e.g. 'December 19' -> '2026-12-19').
    budget: total merch budget in CAD including tax (-1 = unchanged).
    buffer_days: 1 or 2 business days so merch arrives early in case a package is late or stolen (0 = unchanged)."""
    return await _voice("event_details", event_date=event_date, budget=budget if budget >= 0 else None,
                        headcount=headcount or None, buffer_days=buffer_days or None)


@mcp.tool()
async def add_merch(item: str, quantity: int = 0, colour: str = "") -> str:
    """Step 2: add a merch item, optionally with a quantity and colour. Call once per item.
    item: t-shirt, hoodie, tote bag, laptop sticker, mug, cap, poster, sunglasses, enamel pin, socks or water bottle.
    quantity: how many (0 = use the headcount). colour: black, white, sand or navy.
    'Add 600 stickers and navy t-shirts' -> add_merch('sticker', 600), add_merch('t-shirt', 0, 'navy')."""
    return await _voice("add_merch", item=item, quantity=quantity or None, colour=colour)


@mcp.tool()
async def remove_merch(item: str) -> str:
    """Step 2: drop a merch item, e.g. 'drop the mugs' -> remove_merch('mug')."""
    return await _voice("remove_merch", item=item)


@mcp.tool()
async def show_step(step: str) -> str:
    """Open a step of the flow: organisation, merch ideas, design, suppliers, promotion,
    or a tab: brand (logo imports), assets, venue."""
    return await _voice("show", step=step)


@mcp.tool()
async def add_ready_design(item: str, design: str) -> str:
    """Step 3 (Design): cover a merch item with one of the ready-made Studio designs, instantly and for free.
    item: t-shirt, hoodie, tote bag, laptop sticker or mug.
    design: bricks (toy bricks on black), stripes (diagonal red, yellow, blue), confetti (blocks on navy),
    sunburst (rays on yellow), blocks (big colour blocks) or blueprint (grid on navy).
    'Put the sunburst on the t-shirt' -> add_ready_design('t-shirt', 'sunburst'). For 'something cool', pick one."""
    return await _voice("studio_design", item=item, design=design)


@mcp.tool()
async def show_units_mug_3d() -> str:
    """Step 3 (Design): make the Units mug the 3D model for the mug and open the Design step."""
    return await _voice("studio_main_model")


@mcp.tool()
async def find_merch_suppliers(plan: str = "") -> str:
    """Step 4: price the merch with Toronto suppliers and open the Suppliers step: who makes each item,
    pickup or shipped, last day to order, total with 13% HST, budget left, and backups.
    plan: optional 'best value' (cheapest), 'safest timing' (most spare days) or 'one-stop' (fewest suppliers).
    Quote request emails for each supplier are drafted on screen for the user to approve and send."""
    return await _voice("find_suppliers", plan=plan)


@mcp.tool()
async def get_event_summary() -> str:
    """Read back the event: organisation, headcount, date, budget, chosen merch and approved quote requests."""
    try:
        async with httpx.AsyncClient(base_url=API_BASE, timeout=10.0) as client:
            return (await client.get("/api/project/summary")).json()["message"]
    except httpx.ConnectError as exc:
        raise RuntimeError(f"VoiceForge server is not running at {API_BASE}.") from exc


if __name__ == "__main__":
    mcp.run(transport="stdio")
