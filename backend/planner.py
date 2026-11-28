"""Google Vertex AI (Gemini) LLM Design Planner for VoiceForge OS.

Uses Google Vertex AI Express Mode with an API key (x-goog-api-key):
  POST https://aiplatform.googleapis.com/v1/publishers/google/models/{model}:generateContent

Optionally supports regional Vertex AI endpoints if GOOGLE_VERTEX_PROJECT_ID is set:
  POST https://{location}-aiplatform.googleapis.com/v1/projects/{project}/locations/{location}/publishers/google/models/{model}:generateContent

Decomposes complex, open-ended, multi-studio voice dictation into structured atomic operations
across Architecture, Hardware, Automotive, 2D/3D Posters, and Websites, with instant fallback
to the offline rule-based interpreter if no key is configured or on any API error.
"""

from __future__ import annotations

import json
import logging
import os
import re
from typing import Any

import httpx

from .pipelines import reload_env

log = logging.getLogger("voiceforge-vertex-planner")

DEFAULT_VERTEX_MODEL = "gemini-2.5-flash"

SYSTEM_PROMPT = """You are the Universal Spatial & Product Design Planner inside VoiceForge OS.
Convert the user's spoken design prompt into a concise JSON execution plan across our 5 live studios:
1. architecture (houses, rooms, interior furnishings, cutaway/walkthrough cameras, lighting)
2. hardware (parametric CAD devices, dimensions in mm, finishes, exploded assembly view)
3. automotive (concept cars/SUVs/hypercars, paint, stance, wheels, studio stage)
4. poster (hybrid 2D/3D posters, Swiss/Bauhaus/Neo-Chrome/Risograph layouts, headlines, aspect ratios)
5. website (live responsive landing pages, dark/light themes, hero copy, embedded 3D subjects, features, pricing)

Respond ONLY with valid JSON matching this exact schema:
{
  "summary": "Friendly 1-sentence confirmation of what you designed or changed.",
  "steps": [
    // 1 to 8 atomic operations executed in order:
  ]
}

Allowed step objects:
- {"op": "switch_studio", "studio": "architecture|hardware|automotive|poster|website"}
- {"op": "build_house", "style": "modern_villa|cozy_cabin|glass_pavilion|colonial_home|studio_loft|empty_plot", "stories": 1..3, "width": 8..22, "depth": 7..18, "roof_style": "flat|gable|hip|shed", "wall_material": "stucco|brick|cedar|wood|concrete|stone", "furnished": true}
- {"op": "update_house", "patch": {"stories": 2, "width": 16, "depth": 11, "roof_style": "gable", "wall_material": "cedar", "wall_color": "#hex", "has_porch": true, "has_balcony": true, "has_skylight": true, "glass_front": true}}
- {"op": "add_room", "room_type": "living_room|kitchen|dining_room|bedroom|office|bathroom", "floor": 1|2, "width": 5.0, "depth": 4.5}
- {"op": "add_object", "name": "string", "mesh_type": "sofa|sectional_sofa|armchair|coffee_table|dining_table|kitchen_island|kitchen_counters|fireplace|staircase|bed|desk|bookshelf|rug|chandelier|floor_lamp|tv_console|indoor_plant|wall_art|bathtub|piano|sculpture|interior_wall|column|pool|tree|pine_tree|patio_set|car|fountain|gazebo", "room": "living_room|kitchen|dining_room|bedroom|office|bathroom|exterior", "color": "#hex", "floor": 1|2}
- {"op": "modify_object", "object_id_or_name": "name or id", "patch": {"color": "#hex", "scale": [1.2,1.2,1.2], "position": [x,y,z]}}
- {"op": "delete_object", "object_id_or_name": "name or id"}
- {"op": "set_camera", "mode": "exterior|dollhouse|interior|blueprint", "active_room": "optional"}
- {"op": "set_environment", "time_of_day": "morning|noon|golden_hour|twilight|night"}
- {"op": "update_hardware", "preset": "ai_recorder|smart_speaker|wearable_watch|camera_module|drone_controller|null", "patch": {"name": "string", "width_mm": 64, "height_mm": 102, "depth_mm": 14, "finish": "anodized_aluminum|brushed_titanium|matte_ceramic|carbon_fiber|matte_black|translucent_poly", "color": "#hex", "accent_color": "#hex", "has_screen": true, "has_dial": true, "has_grille": true, "has_camera": false, "exploded": true, "turntable": true}}
- {"op": "update_automotive", "preset": "ev_coupe|hypercar|offroad_suv|cyber_truck|null", "patch": {"name": "string", "paint_color": "#hex", "paint_finish": "metallic|clearcoat|matte|brushed_steel", "ride_height": 0.12, "width": 2.1, "wheel_color": "#hex", "caliper_color": "#hex", "lightbar_color": "#hex", "has_spoiler": true, "environment": "tokyo_dusk|studio_dark|desert_sun", "turntable": true}}
- {"op": "update_poster", "template": "swiss_brutalist|neo_chrome|bauhaus_editorial|risograph_bold|null", "patch": {"headline": "UPPERCASE TITLE", "subheadline": "SUBTITLE", "kicker": "EDITION", "aspect": "a2_portrait|square|story_9_16|banner_16_9", "bg_color": "#hex", "text_color": "#hex", "accent_color": "#hex", "mode_3d": true, "subject_source": "hardware|automotive|architecture", "show_grid": true}}
- {"op": "update_website", "template": "hardware_launch|automotive_reveal|architecture_studio|creative_agency|null", "patch": {"brand": "BRAND", "badge": "BADGE", "headline": "Headline", "subheadline": "Subheadline", "cta_primary": "CTA", "theme": "dark|light", "bg_color": "#hex", "surface_color": "#hex", "text_color": "#hex", "accent_color": "#hex", "viewport": "desktop|tablet|mobile", "hero_layout": "split_3d|centered", "hero_subject": "hardware|automotive|architecture|poster", "features": [{"title": "T", "desc": "D"}]}}
- {"op": "transfer_studio", "target_studio": "poster|website|architecture", "from_studio": "optional"}
- {"op": "generate_3d_object", "prompt": "detailed object description", "room": "living_room|kitchen|bedroom|office|exterior"}
- {"op": "generate_studio_asset", "prompt": "detailed visual/mesh prompt", "target_studio": "hardware|automotive|poster|website", "mode": "image|mesh"}

Rules:
- Only include fields you intend to set/change. Use realistic hex colors.
- If the user asks to design something spanning multiple studios (e.g., design a gadget, make a poster for it, then build a website), chain the steps cleanly using transfer_studio + updates!
- If the user asks for an exotic custom 3D sculpture/furniture piece not in the catalog, use generate_3d_object (or generate_studio_asset for poster/website artwork).
- Return pure JSON only, no markdown fences."""


def _get_vertex_api_key() -> str:
    reload_env()
    return (
        os.environ.get("GOOGLE_API_KEY", "").strip()
        or os.environ.get("GOOGLE_VERTEX_API_KEY", "").strip()
    )


def _get_vertex_project_location() -> tuple[str, str]:
    project = (
        os.environ.get("GOOGLE_CLOUD_PROJECT", "").strip()
        or os.environ.get("GOOGLE_VERTEX_PROJECT_ID", "").strip()
    )
    location = (
        os.environ.get("GOOGLE_CLOUD_LOCATION", "").strip()
        or os.environ.get("GOOGLE_VERTEX_LOCATION", "").strip()
        or "global"
    )
    return project, location


def is_vertex_configured() -> bool:
    return bool(_get_vertex_api_key())


def get_vertex_config() -> dict[str, Any]:
    key = _get_vertex_api_key()
    model = os.environ.get("GOOGLE_VERTEX_MODEL", DEFAULT_VERTEX_MODEL).strip() or DEFAULT_VERTEX_MODEL
    project, location = _get_vertex_project_location()
    return {
        "vertex_configured": bool(key),
        "vertex_model": model,
        "vertex_mode": "project" if project else "express",
        "vertex_project_configured": bool(project),
        "vertex_location": location,
    }


def _vertex_endpoint(model: str, project: str, location: str) -> str:
    if project:
        host = (
            "aiplatform.googleapis.com"
            if location.lower() == "global"
            else f"{location}-aiplatform.googleapis.com"
        )
        return (
            f"https://{host}/v1/projects/{project}/locations/{location}/"
            f"publishers/google/models/{model}:generateContent"
        )
    return f"https://aiplatform.googleapis.com/v1/publishers/google/models/{model}:generateContent"


def _extract_json_block(text: str) -> dict[str, Any]:
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.I)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        m = re.search(r"\{.*\}", cleaned, flags=re.S)
        if m:
            return json.loads(m.group(0))
        raise


async def plan_with_vertex_ai(command: str, workspace_summary: str) -> dict[str, Any] | None:
    """Call Google Vertex AI Gemini to decompose an open-ended voice command into structured steps.
    Returns None if GOOGLE_API_KEY / GOOGLE_VERTEX_API_KEY is not set or if the request fails.
    """
    api_key = _get_vertex_api_key()
    if not api_key:
        return None

    model = os.environ.get("GOOGLE_VERTEX_MODEL", DEFAULT_VERTEX_MODEL).strip() or DEFAULT_VERTEX_MODEL
    project, location = _get_vertex_project_location()
    url = _vertex_endpoint(model, project, location)

    user_prompt = (
        f"CURRENT WORKSPACE STATE:\n{workspace_summary}\n\n"
        f"USER SPOKEN COMMAND:\n{command}\n\n"
        "Output the JSON plan now:"
    )

    payload = {
        "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.25,
            "maxOutputTokens": 1400,
            "responseMimeType": "application/json",
        },
    }

    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(30.0, connect=10.0)) as client:
            resp = await client.post(
                url,
                headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
                json=payload,
            )
            if not resp.is_success:
                log.warning("Vertex AI planner HTTP %s: %s", resp.status_code, resp.text[:260])
                return None
            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                return None
            parts = ((candidates[0].get("content") or {}).get("parts")) or []
            raw_text = "".join(p.get("text", "") for p in parts if isinstance(p, dict))
            if not raw_text.strip():
                return None
            plan = _extract_json_block(raw_text)
            if not isinstance(plan, dict) or not isinstance(plan.get("steps"), list) or not plan["steps"]:
                return None
            return plan
    except Exception as exc:
        log.warning("Vertex AI planner error (falling back to rule engine): %s", exc)
        return None


def execute_plan_steps(
    workspace: Any,
    plan: dict[str, Any],
    source: str = "voice",
) -> dict[str, Any]:
    """Execute deterministic workspace steps from a Vertex AI plan and collect any async AI asset jobs."""
    steps = plan.get("steps") or []
    async_jobs: list[dict[str, Any]] = []
    executed: list[str] = []

    for step in steps[:10]:
        if not isinstance(step, dict):
            continue
        op = str(step.get("op", "")).strip().lower()
        try:
            if op == "switch_studio" and step.get("studio"):
                res = workspace.switch_studio(str(step["studio"]), source=source)
                executed.append(res["message"])
            elif op == "build_house":
                workspace.state["active_studio"] = "architecture"
                res = workspace.arch.reset_house(
                    style=str(step.get("style", "modern_villa")),
                    stories=step.get("stories"),
                    width=step.get("width"),
                    depth=step.get("depth"),
                    roof_style=step.get("roof_style"),
                    wall_material=step.get("wall_material"),
                    furnished=bool(step.get("furnished", True)),
                    source=source,
                )
                workspace._save()
                executed.append(res["message"])
            elif op == "update_house" and isinstance(step.get("patch"), dict):
                res = workspace.arch.update_house(step["patch"], source=source)
                executed.append(res["message"])
            elif op == "add_room" and step.get("room_type"):
                res = workspace.arch.add_room(
                    room_type=str(step["room_type"]),
                    floor=int(step.get("floor", 1)),
                    width=float(step.get("width", 5.0)),
                    depth=float(step.get("depth", 4.5)),
                    source=source,
                )
                executed.append(res["message"])
            elif op == "add_object" and step.get("mesh_type"):
                res = workspace.arch.add_object(
                    name=str(step.get("name") or step["mesh_type"].replace("_", " ").title()),
                    mesh_type=str(step["mesh_type"]),
                    room=step.get("room"),
                    color=step.get("color"),
                    floor=step.get("floor"),
                    scale=step.get("scale"),
                    position=step.get("position"),
                    source=source,
                )
                executed.append(res["message"])
            elif op == "modify_object" and step.get("object_id_or_name") and isinstance(step.get("patch"), dict):
                res = workspace.arch.update_object(str(step["object_id_or_name"]), step["patch"], source=source)
                executed.append(res["message"])
            elif op == "delete_object" and step.get("object_id_or_name"):
                res = workspace.arch.delete_object(str(step["object_id_or_name"]), source=source)
                executed.append(res["message"])
            elif op == "set_camera" and step.get("mode"):
                res = workspace.arch.set_camera(str(step["mode"]), step.get("active_room"), source=source)
                executed.append(res["message"])
            elif op == "set_environment" and step.get("time_of_day"):
                res = workspace.arch.set_environment(str(step["time_of_day"]), source=source)
                executed.append(res["message"])
            elif op == "update_hardware":
                res = workspace.update_hardware(
                    step.get("patch") if isinstance(step.get("patch"), dict) else {},
                    preset=step.get("preset"),
                    source=source,
                )
                executed.append(res["message"])
            elif op == "update_automotive":
                res = workspace.update_automotive(
                    step.get("patch") if isinstance(step.get("patch"), dict) else {},
                    preset=step.get("preset"),
                    source=source,
                )
                executed.append(res["message"])
            elif op == "update_poster":
                res = workspace.update_poster(
                    step.get("patch") if isinstance(step.get("patch"), dict) else {},
                    template=step.get("template"),
                    source=source,
                )
                executed.append(res["message"])
            elif op == "update_website":
                res = workspace.update_website(
                    step.get("patch") if isinstance(step.get("patch"), dict) else {},
                    template=step.get("template"),
                    source=source,
                )
                executed.append(res["message"])
            elif op == "transfer_studio" and step.get("target_studio"):
                res = workspace.send_to_studio(
                    str(step["target_studio"]),
                    from_studio=step.get("from_studio"),
                    source=source,
                )
                executed.append(res["message"])
            elif op == "generate_3d_object" and step.get("prompt"):
                async_jobs.append(
                    {
                        "kind": "arch_mesh",
                        "prompt": str(step["prompt"]),
                        "room": str(step.get("room") or "living_room"),
                    }
                )
            elif op == "generate_studio_asset" and step.get("prompt"):
                async_jobs.append(
                    {
                        "kind": "studio_asset",
                        "prompt": str(step["prompt"]),
                        "target_studio": str(step.get("target_studio") or workspace.state["active_studio"]),
                        "mode": str(step.get("mode") or "auto"),
                    }
                )
        except Exception as exc:
            log.warning("Skipping planner step %s due to error: %s", op, exc)

    summary = str(plan.get("summary") or (executed[-1] if executed else "Applied Vertex AI design plan.")).strip()
    workspace.arch.log_event(f"[Vertex AI] {summary}", source="vertex_ai")
    workspace._save()
    return {
        "ok": True,
        "planner": "vertex_ai",
        "message": summary,
        "steps_executed": len(executed),
        "async_jobs": async_jobs,
        "scene": workspace.arch.get_scene(),
        "workspace": workspace.get_full_state(),
    }
