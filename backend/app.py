"""VoiceForge OS — Unified FastAPI backend, WebSocket live sync & ElevenLabs -> 3D Mesh API
supporting Architecture, Industrial Hardware, Automotive, 2D/3D Posters, and Website Design.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import sys
import uuid
from pathlib import Path
from typing import Any

import mimetypes
import re
import time

from fastapi import FastAPI, File, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .pipelines import (
    GENERATED_DIR,
    MESHES_DIR,
    _infer_procedural_type,
    generate_elevenlabs_image,
    get_provider_status,
    run_image_to_3d_pipeline,
    save_env_settings,
    synthesize_elevenlabs_speech,
)
from .ideation import EVENT_TYPES as MERCH_EVENT_TYPES
from .ideation import brief_key, suggest_merch
from .ideation import is_configured as merch_ideas_configured
from .planner import execute_plan_steps, is_vertex_configured, plan_with_vertex_ai
from .studio_engine import WorkspaceManager
from . import event_plan
from .suppliers import load_vendors, solve as plan_suppliers
from .elements import router as elements_router

logging.basicConfig(stream=sys.stderr, level=logging.INFO, format="%(levelname)s %(message)s")
log = logging.getLogger("voiceforge-api")

# python:3.12-slim (Render) has no /etc/mime.types and Python 3.12's built-in list lacks these,
# so StaticFiles served the demo's units-logo.webp as application/octet-stream and the browser
# import dropped it. Register them before any files are served.
mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("image/avif", ".avif")

ROOT_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIST = ROOT_DIR / "frontend" / "dist"

app = FastAPI(title="VoiceForge OS API", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

workspace = WorkspaceManager()
manager = workspace.arch


class ConnectionHub:
    def __init__(self) -> None:
        self.clients: set[WebSocket] = set()

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self.clients.add(ws)

    def disconnect(self, ws: WebSocket) -> None:
        self.clients.discard(ws)

    async def broadcast(self, payload: dict[str, Any]) -> None:
        dead: list[WebSocket] = []
        raw = json.dumps(payload)
        for ws in list(self.clients):
            try:
                await ws.send_text(raw)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.clients.discard(ws)


hub = ConnectionHub()


async def broadcast_all(message: str = "") -> None:
    await hub.broadcast(
        {
            "type": "scene_update",
            "message": message,
            "scene": manager.get_scene(),
            "workspace": workspace.get_full_state(),
        }
    )


# ---------------------------------------------------------------- request models


class VoiceCommandRequest(BaseModel):
    command: str
    source: str = "voice"
    mesh_provider: str = "auto"


class SwitchStudioRequest(BaseModel):
    studio: str
    source: str = "ui"


class TransferStudioRequest(BaseModel):
    target_studio: str
    from_studio: str | None = None
    source: str = "ui"


class StudioPatchRequest(BaseModel):
    preset: str | None = None
    template: str | None = None
    patch: dict[str, Any] = Field(default_factory=dict)
    source: str = "ui"


class BuildHouseRequest(BaseModel):
    style: str = "modern_villa"
    stories: int | None = None
    width: float | None = None
    depth: float | None = None
    roof_style: str | None = None
    wall_material: str | None = None
    furnished: bool = True
    source: str = "ui"


class HousePatchRequest(BaseModel):
    stories: int | None = None
    width: float | None = None
    depth: float | None = None
    wall_height: float | None = None
    roof_style: str | None = None
    roof_color: str | None = None
    wall_material: str | None = None
    wall_color: str | None = None
    accent_color: str | None = None
    trim_color: str | None = None
    floor_material: str | None = None
    has_porch: bool | None = None
    has_balcony: bool | None = None
    has_skylight: bool | None = None
    glass_front: bool | None = None
    source: str = "ui"


class AddRoomRequest(BaseModel):
    room_type: str = "living_room"
    floor: int = 1
    width: float = 5.0
    depth: float = 4.5
    x: float | None = None
    z: float | None = None
    source: str = "ui"


class AddObjectRequest(BaseModel):
    name: str
    mesh_type: str = "sculpture"
    position: list[float] | None = None
    rotation: list[float] | None = None
    scale: list[float] | None = None
    room: str | None = None
    color: str | None = None
    material: str | None = None
    floor: int | None = None
    source: str = "ui"


class ObjectPatchRequest(BaseModel):
    name: str | None = None
    position: list[float] | None = None
    rotation: list[float] | None = None
    scale: list[float] | None = None
    color: str | None = None
    material: str | None = None
    room: str | None = None
    floor: int | None = None


class CameraRequest(BaseModel):
    mode: str = "exterior"
    active_room: str | None = None
    source: str = "ui"


class EnvironmentRequest(BaseModel):
    time_of_day: str = "golden_hour"
    source: str = "ui"


class GenerateMeshRequest(BaseModel):
    prompt: str
    room: str = "living_room"
    position: list[float] | None = None
    scale: list[float] | None = None
    mesh_provider: str = "auto"
    image_model: str | None = None
    source: str = "voice"


class GenerateStudioAssetRequest(BaseModel):
    prompt: str
    target_studio: str = "poster"  # architecture | hardware | automotive | poster | website
    mode: str = "auto"  # image | mesh | auto
    mesh_provider: str = "auto"
    image_model: str | None = None
    source: str = "ui"


class SpeakRequest(BaseModel):
    text: str
    voice: str = ""


class SettingsUpdateRequest(BaseModel):
    updates: dict[str, str] = Field(default_factory=dict)


# ---------------------------------------------------------------- pipeline runners


async def _spawn_arch_mesh_job(
    prompt: str,
    room: str = "living_room",
    position: list[float] | None = None,
    scale: list[float] | None = None,
    mesh_provider: str = "auto",
    image_model: str | None = None,
    source: str = "voice",
) -> dict[str, Any]:
    inferred_type, pretty_title = _infer_procedural_type(prompt)
    status_info = get_provider_status()
    effective_provider = (
        status_info["active_mesh_provider"]
        if (not mesh_provider or mesh_provider == "auto")
        else mesh_provider
    )
    will_run_async = status_info["elevenlabs_configured"] or effective_provider in ("meshy", "tripo", "fal")

    added = manager.add_object(
        name=pretty_title,
        mesh_type=inferred_type,
        position=position,
        scale=scale,
        room=room,
        prompt=prompt,
        provider=effective_provider if will_run_async else "procedural",
        status="generating" if will_run_async else "ready",
        source=source,
    )
    obj = added["object"]
    await broadcast_all(added["message"])

    async def _run() -> None:
        async def on_progress(job_state: dict[str, Any]) -> None:
            manager.upsert_job(job_state)
            if job_state.get("image_url"):
                manager.update_object(
                    obj["id"],
                    {"image_url": job_state["image_url"]},
                    source=source,
                    record_history=False,
                )
            await hub.broadcast(
                {
                    "type": "job_progress",
                    "job": job_state,
                    "scene": manager.get_scene(),
                    "workspace": workspace.get_full_state(),
                }
            )

        result = await run_image_to_3d_pipeline(
            prompt=prompt,
            object_id=obj["id"],
            mesh_provider=mesh_provider,
            image_model=image_model,
            on_progress=on_progress,
        )
        manager.update_object(
            obj["id"],
            {
                "name": result["name"],
                "mesh_type": result["mesh_type"],
                "glb_url": result["glb_url"],
                "image_url": result["image_url"],
                "provider": result["provider"],
                "status": "ready",
            },
            source=source,
            record_history=False,
        )
        workspace.add_vault_asset(
            name=result["name"],
            kind="mesh_3d" if result["glb_url"] else "image",
            source_studio="architecture",
            image_url=result["image_url"],
            glb_url=result["glb_url"],
            prompt=prompt,
        )
        manager.log_event(f"3D Mesh ready: {result['name']} ({result['provider'].upper()})", source="pipeline")
        manager._save()
        await broadcast_all(f"3D mesh ready: {result['name']}")

    asyncio.create_task(_run())
    return {
        "ok": True,
        "message": (
            f"Placed '{pretty_title}' in {room.replace('_', ' ')} and started ElevenLabs Image → {effective_provider.upper()} 3D pipeline."
            if will_run_async
            else f"Created '{pretty_title}' procedural 3D mesh in {room.replace('_', ' ')}."
        ),
        "object": obj,
        "scene": manager.get_scene(),
        "workspace": workspace.get_full_state(),
    }


async def _spawn_studio_asset_job(
    prompt: str,
    target_studio: str,
    mode: str = "auto",
    mesh_provider: str = "auto",
    image_model: str | None = None,
    source: str = "ui",
) -> dict[str, Any]:
    """Generate ElevenLabs Image (for Poster/Website) or ElevenLabs Image -> 3D Mesh (for Hardware/Automotive)."""
    if target_studio == "architecture":
        return await _spawn_arch_mesh_job(
            prompt=prompt,
            room="living_room",
            mesh_provider=mesh_provider,
            image_model=image_model,
            source=source,
        )

    want_mesh = mode == "mesh" or (mode == "auto" and target_studio in ("hardware", "automotive"))
    status_info = get_provider_status()

    async def _run() -> None:
        if want_mesh:
            async def on_progress(job_state: dict[str, Any]) -> None:
                manager.upsert_job(job_state)
                await hub.broadcast(
                    {
                        "type": "job_progress",
                        "job": job_state,
                        "scene": manager.get_scene(),
                        "workspace": workspace.get_full_state(),
                    }
                )

            result = await run_image_to_3d_pipeline(
                prompt=prompt,
                object_id=f"{target_studio}_hero",
                mesh_provider=mesh_provider,
                image_model=image_model,
                on_progress=on_progress,
            )
            patch = {}
            if result.get("glb_url"):
                patch["custom_glb_url"] = result["glb_url"]
            if result.get("image_url"):
                patch["image_url"] = result["image_url"]
            if patch:
                if target_studio == "hardware":
                    workspace.update_hardware(patch, source="pipeline")
                elif target_studio == "automotive":
                    workspace.update_automotive(patch, source="pipeline")
            workspace.add_vault_asset(
                name=result["name"],
                kind="mesh_3d" if result.get("glb_url") else "image",
                source_studio=target_studio,
                image_url=result.get("image_url"),
                glb_url=result.get("glb_url"),
                prompt=prompt,
            )
            await broadcast_all(f"{target_studio.title()} 3D asset ready: {result['name']}")
        else:
            # 2D Poster or Website Hero image via ElevenLabs Flows Image API
            job = {
                "id": f"job_{uuid.uuid4().hex[:8]}",
                "object_id": target_studio,
                "prompt": prompt,
                "provider": "elevenlabs",
                "stage": "generating_image",
                "progress": 30,
                "image_url": None,
                "glb_url": None,
                "note": f"Generating {target_studio} visual with ElevenLabs Flows Image...",
            }
            manager.upsert_job(job)
            await hub.broadcast({"type": "job_progress", "job": job, "scene": manager.get_scene(), "workspace": workspace.get_full_state()})
            try:
                img = await generate_elevenlabs_image(prompt, model_id=image_model)
                job["image_url"] = img["local_url"]
                job["stage"] = "completed"
                job["progress"] = 100
                job["note"] = f"ElevenLabs image generated and applied to {target_studio.title()} Studio!"
                if target_studio == "poster":
                    workspace.update_poster({"image_url": img["local_url"]}, source="pipeline")
                elif target_studio == "website":
                    workspace.update_website({"hero_image_url": img["local_url"]}, source="pipeline")
                workspace.add_vault_asset(
                    name=prompt[:36].title(),
                    kind="image",
                    source_studio=target_studio,
                    image_url=img["local_url"],
                    prompt=prompt,
                )
            except Exception as exc:
                job["stage"] = "completed"
                job["progress"] = 100
                job["note"] = f"ElevenLabs Image note: {exc}"
            manager.upsert_job(job)
            await broadcast_all(job["note"])

    asyncio.create_task(_run())
    note = (
        f"Started ElevenLabs Flows Image{' → 3D Mesh' if want_mesh else ''} for {target_studio.title()} Studio."
        if status_info["elevenlabs_configured"]
        else f"Queued {target_studio.title()} asset (add ELEVENLABS_API_KEY in Settings for live AI imagery)."
    )
    return {"ok": True, "message": note, "workspace": workspace.get_full_state(), "scene": manager.get_scene()}


# ---------------------------------------------------------------- routes


@app.get("/api/health")
async def health() -> dict[str, Any]:
    return {"ok": True, "service": "VoiceForge OS", "providers": get_provider_status()}


# ---------------------------------------------------------------- step 2: merch ideas (Gemini)


class MerchIdeasRequest(BaseModel):
    org: str = Field("", max_length=60)
    event_type: str = Field("other", max_length=20)
    headcount: int | None = Field(None, ge=1, le=100_000)
    budget: int | None = Field(None, ge=0, le=1_000_000_000)
    date: str = Field("", max_length=10)
    goal: str = Field("", max_length=600)
    brand_colours: list[str] = Field(default_factory=list, max_length=8)


# Each uncached request is a paid Gemini call from a public page, so cap them per visitor.
_IDEAS_WINDOW, _IDEAS_LIMIT = 600, 8
_ideas_calls: dict[str, list[float]] = {}


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    return (forwarded.split(",")[0].strip() if forwarded else "") or (request.client.host if request.client else "unknown")


@app.post("/api/merch/mockup")
async def merch_mockup(request: Request) -> Any:
    """Gemini photo-real mockup of one item. Always HTTP 200; source "fallback" means keep the photo mockup."""
    from .artwork import fallback, generate_mockup

    try:
        body = await request.json()
        if not isinstance(body, dict):
            return fallback("bad_request")
        now, ip = time.time(), _client_ip(request)
        recent = [t for t in _ideas_calls.get("mock:" + ip, []) if now - t < _IDEAS_WINDOW]
        if len(recent) >= _IDEAS_LIMIT:
            return fallback("rate_limited")
        _ideas_calls["mock:" + ip] = recent + [now]
        return await generate_mockup(body)
    except Exception as exc:  # the demo must never see a 500 from here
        log.warning("Mockup endpoint error: %s", exc)
        return fallback("server_error")


@app.post("/api/merch/artwork")
async def merch_artwork(request: Request) -> Any:
    """Gemini-made print artwork for one item. Always HTTP 200; source "fallback" means keep the logo."""
    from .artwork import fallback, generate_artwork

    try:
        body = await request.json()
        if not isinstance(body, dict):
            return fallback("bad_request")
        now, ip = time.time(), _client_ip(request)
        recent = [t for t in _ideas_calls.get("art:" + ip, []) if now - t < _IDEAS_WINDOW]
        if len(recent) >= _IDEAS_LIMIT:
            return fallback("rate_limited")
        _ideas_calls["art:" + ip] = recent + [now]
        return await generate_artwork(body)
    except Exception as exc:  # the demo must never see a 500 from here
        log.warning("Artwork endpoint error: %s", exc)
        return fallback("server_error")


@app.post("/api/merch/ideas")
async def merch_ideas(body: MerchIdeasRequest, request: Request) -> Any:
    """Gemini's ranked merch ideas for the event. Any non-200 reply means: use the built-in rules."""
    if not merch_ideas_configured():
        return JSONResponse({"ok": False, "reason": "not_configured"}, status_code=503)
    brief = {
        "org": body.org.strip(),
        "event_type": body.event_type if body.event_type in MERCH_EVENT_TYPES else "other",
        "headcount": body.headcount,
        "budget": body.budget,
        "date": body.date if re.fullmatch(r"\d{4}-\d{2}-\d{2}", body.date) else "",
        "goal": body.goal.strip(),
        "brand_colours": [c.lower() for c in body.brand_colours if re.fullmatch(r"#[0-9a-fA-F]{6}", c)],
    }
    now, ip = time.time(), _client_ip(request)
    recent = [t for t in _ideas_calls.get(ip, []) if now - t < _IDEAS_WINDOW]
    if len(recent) >= _IDEAS_LIMIT:
        return JSONResponse({"ok": False, "reason": "rate_limited"}, status_code=429)
    _ideas_calls[ip] = recent + [now]
    if len(_ideas_calls) > 5000:  # forget old visitors
        for k in [k for k, v in _ideas_calls.items() if now - v[-1] > _IDEAS_WINDOW]:
            _ideas_calls.pop(k, None)

    result = await suggest_merch(brief)
    if not result:
        return JSONResponse({"ok": False, "reason": "gemini_failed"}, status_code=502)
    return {"ok": True, "source": "gemini", "brief": brief_key(brief)[:16], **result}


@app.get("/api/workspace")
async def get_workspace() -> dict[str, Any]:
    return {
        "ok": True,
        "workspace": workspace.get_full_state(),
        "scene": manager.get_scene(),
        "providers": get_provider_status(),
    }


@app.get("/api/scene")
async def get_scene() -> dict[str, Any]:
    return {
        "ok": True,
        "scene": manager.get_scene(),
        "workspace": workspace.get_full_state(),
        "providers": get_provider_status(),
    }


@app.get("/api/scene/summary")
async def get_scene_summary() -> dict[str, Any]:
    return {"ok": True, "summary": workspace.summary() + "\n\n" + manager.summary()}


@app.post("/api/studio/switch")
async def switch_studio(req: SwitchStudioRequest) -> dict[str, Any]:
    res = workspace.switch_studio(req.studio, source=req.source)
    await broadcast_all(res["message"])
    return res


@app.post("/api/studio/transfer")
async def transfer_studio(req: TransferStudioRequest) -> dict[str, Any]:
    res = workspace.send_to_studio(req.target_studio, from_studio=req.from_studio, source=req.source)
    await broadcast_all(res["message"])
    return res


@app.post("/api/hardware")
async def update_hardware(req: StudioPatchRequest) -> dict[str, Any]:
    res = workspace.update_hardware(req.patch, preset=req.preset, source=req.source)
    await broadcast_all(res["message"])
    return res


@app.post("/api/automotive")
async def update_automotive(req: StudioPatchRequest) -> dict[str, Any]:
    res = workspace.update_automotive(req.patch, preset=req.preset, source=req.source)
    await broadcast_all(res["message"])
    return res


@app.post("/api/poster")
async def update_poster(req: StudioPatchRequest) -> dict[str, Any]:
    res = workspace.update_poster(req.patch, template=req.template, source=req.source)
    await broadcast_all(res["message"])
    return res


@app.post("/api/website")
async def update_website(req: StudioPatchRequest) -> dict[str, Any]:
    res = workspace.update_website(req.patch, template=req.template, source=req.source)
    await broadcast_all(res["message"])
    return res


@app.post("/api/scene/undo")
async def undo_scene() -> dict[str, Any]:
    res = manager.undo()
    await broadcast_all(res["message"])
    res["workspace"] = workspace.get_full_state()
    return res


@app.post("/api/house/build")
async def build_house(req: BuildHouseRequest) -> dict[str, Any]:
    workspace.state["active_studio"] = "architecture"
    res = manager.reset_house(
        style=req.style,
        stories=req.stories,
        width=req.width,
        depth=req.depth,
        roof_style=req.roof_style,
        wall_material=req.wall_material,
        furnished=req.furnished,
        source=req.source,
    )
    workspace._save()
    await broadcast_all(res["message"])
    res["workspace"] = workspace.get_full_state()
    return res


@app.patch("/api/house")
async def patch_house(req: HousePatchRequest) -> dict[str, Any]:
    patch = req.model_dump(exclude={"source"}, exclude_none=True)
    res = manager.update_house(patch, source=req.source)
    await broadcast_all(res["message"])
    res["workspace"] = workspace.get_full_state()
    return res


@app.post("/api/rooms")
async def add_room(req: AddRoomRequest) -> dict[str, Any]:
    res = manager.add_room(
        room_type=req.room_type,
        floor=req.floor,
        width=req.width,
        depth=req.depth,
        x=req.x,
        z=req.z,
        source=req.source,
    )
    await broadcast_all(res["message"])
    res["workspace"] = workspace.get_full_state()
    return res


@app.post("/api/objects")
async def add_object(req: AddObjectRequest) -> dict[str, Any]:
    res = manager.add_object(
        name=req.name,
        mesh_type=req.mesh_type,
        position=req.position,
        rotation=req.rotation,
        scale=req.scale,
        room=req.room,
        color=req.color,
        material=req.material,
        floor=req.floor,
        source=req.source,
    )
    await broadcast_all(res["message"])
    res["workspace"] = workspace.get_full_state()
    return res


@app.patch("/api/objects/{object_id}")
async def patch_object(object_id: str, req: ObjectPatchRequest) -> dict[str, Any]:
    patch = req.model_dump(exclude_none=True)
    res = manager.update_object(object_id, patch, source="ui")
    if not res["ok"]:
        raise HTTPException(status_code=404, detail=res["message"])
    await broadcast_all(res["message"])
    res["workspace"] = workspace.get_full_state()
    return res


@app.delete("/api/objects/{object_id}")
async def delete_object(object_id: str) -> dict[str, Any]:
    res = manager.delete_object(object_id, source="ui")
    if not res["ok"]:
        raise HTTPException(status_code=404, detail=res["message"])
    await broadcast_all(res["message"])
    res["workspace"] = workspace.get_full_state()
    return res


@app.post("/api/objects/upload-glb")
async def upload_glb(file: UploadFile = File(...), room: str = "living_room", studio: str = "architecture") -> dict[str, Any]:
    if not file.filename or not file.filename.lower().endswith((".glb", ".gltf")):
        raise HTTPException(status_code=400, detail="Please upload a .glb or .gltf 3D mesh file.")
    content = await file.read()
    ext = Path(file.filename).suffix.lower()
    fname = f"upload_{uuid.uuid4().hex[:10]}{ext}"
    (MESHES_DIR / fname).write_bytes(content)
    glb_url = f"/generated/meshes/{fname}"
    title = Path(file.filename).stem.replace("_", " ").replace("-", " ").title()
    workspace.add_vault_asset(name=title, kind="mesh_3d", source_studio=studio, glb_url=glb_url)

    if studio == "hardware":
        res = workspace.update_hardware({"custom_glb_url": glb_url, "name": title}, source="upload")
    elif studio == "automotive":
        res = workspace.update_automotive({"custom_glb_url": glb_url, "name": title}, source="upload")
    else:
        res = manager.add_object(
            name=title,
            mesh_type="custom_glb",
            room=room,
            glb_url=glb_url,
            provider="upload",
            source="upload",
        )
        res["workspace"] = workspace.get_full_state()
    await broadcast_all(res["message"])
    return res


@app.post("/api/camera")
async def set_camera(req: CameraRequest) -> dict[str, Any]:
    res = manager.set_camera(req.mode, req.active_room, source=req.source)
    await broadcast_all(res["message"])
    res["workspace"] = workspace.get_full_state()
    return res


@app.post("/api/environment")
async def set_environment(req: EnvironmentRequest) -> dict[str, Any]:
    res = manager.set_environment(req.time_of_day, source=req.source)
    await broadcast_all(res["message"])
    res["workspace"] = workspace.get_full_state()
    return res


@app.post("/api/voice/command")
async def execute_voice_command(req: VoiceCommandRequest) -> dict[str, Any]:
    # Stage A: Try Google Vertex AI LLM Design Planner if GOOGLE_VERTEX_API_KEY is configured
    if is_vertex_configured():
        plan = await plan_with_vertex_ai(req.command, workspace.summary())
        if plan:
            res = execute_plan_steps(workspace, plan, source=req.source)
            for job in res.pop("async_jobs", []):
                if job["kind"] == "arch_mesh":
                    await _spawn_arch_mesh_job(
                        prompt=job["prompt"],
                        room=job.get("room", "living_room"),
                        mesh_provider=req.mesh_provider,
                        source=req.source,
                    )
                elif job["kind"] == "studio_asset":
                    await _spawn_studio_asset_job(
                        prompt=job["prompt"],
                        target_studio=job.get("target_studio", workspace.state["active_studio"]),
                        mode=job.get("mode", "auto"),
                        mesh_provider=req.mesh_provider,
                        source=req.source,
                    )
            await broadcast_all(res["message"])
            return res

    # Stage B: Instant offline rule-based fallback across all 5 studios
    res = workspace.interpret_universal_command(req.command, source=req.source)
    res["planner"] = "rule_based"
    if res.get("action") == "generate_mesh":
        out = await _spawn_arch_mesh_job(
            prompt=res["prompt"],
            room=res.get("room", "living_room"),
            mesh_provider=req.mesh_provider,
            source=req.source,
        )
        out["planner"] = "rule_based"
        return out
    if res.get("action") == "generate_studio_asset":
        out = await _spawn_studio_asset_job(
            prompt=res["prompt"],
            target_studio=res.get("target_studio", "poster"),
            mode=res.get("mode", "auto"),
            mesh_provider=req.mesh_provider,
            source=req.source,
        )
        out["planner"] = "rule_based"
        return out
    await broadcast_all(res["message"])
    return res


@app.post("/api/pipeline/generate-object")
async def generate_3d_object(req: GenerateMeshRequest) -> dict[str, Any]:
    return await _spawn_arch_mesh_job(
        prompt=req.prompt,
        room=req.room,
        position=req.position,
        scale=req.scale,
        mesh_provider=req.mesh_provider,
        image_model=req.image_model,
        source=req.source,
    )


@app.post("/api/pipeline/generate-asset")
async def generate_studio_asset(req: GenerateStudioAssetRequest) -> dict[str, Any]:
    return await _spawn_studio_asset_job(
        prompt=req.prompt,
        target_studio=req.target_studio,
        mode=req.mode,
        mesh_provider=req.mesh_provider,
        image_model=req.image_model,
        source=req.source,
    )


@app.post("/api/voice/speak")
async def speak_text(req: SpeakRequest) -> Response:
    try:
        audio = await synthesize_elevenlabs_speech(req.text, req.voice)
        return Response(content=audio, media_type="audio/mpeg")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/settings")
async def get_settings() -> dict[str, Any]:
    return {"ok": True, "providers": get_provider_status()}


@app.post("/api/settings")
async def update_settings(req: SettingsUpdateRequest) -> dict[str, Any]:
    if os.environ.get("SETTINGS_LOCKED", "").strip().lower() in ("1", "true", "yes"):
        raise HTTPException(
            status_code=403,
            detail="Settings are locked on this deployment. Set API keys in the hosting dashboard instead.",
        )
    status = save_env_settings(req.updates)
    await hub.broadcast({"type": "providers_update", "providers": status})
    return {"ok": True, "providers": status}


# ---- Demo brand: Units (hackathon lead sponsor) ----
# units.school draws its logo by using logo.svg as a mask filled with one colour. We do the
# same server-side: fetch once, paint every filled path in one ink, cache. Same-origin, so it
# works in <img> and canvas exports. Falls back to a plain wordmark when offline.
UNITS_LOGO_URL = "https://units.school/assets/logo/logo.svg"
_units_logo_cache: dict[str, str] = {}


@app.get("/api/brand/units-logo.svg", include_in_schema=False)
async def units_logo(ink: str = "161616") -> Response:
    ink = ink if re.fullmatch(r"[0-9a-fA-F]{6}", ink) else "161616"
    if "raw" not in _units_logo_cache:
        try:
            import httpx

            async with httpx.AsyncClient(timeout=8.0, follow_redirects=True) as client:
                r = await client.get(UNITS_LOGO_URL)
            if r.status_code == 200 and r.text.lstrip().startswith("<svg") and "<script" not in r.text.lower():
                _units_logo_cache["raw"] = r.text
        except Exception as exc:  # offline: use the wordmark below
            log.info("Units logo fetch failed: %s", exc)
    raw = _units_logo_cache.get("raw")
    if raw:
        svg = re.sub(r'fill="(?!none)[^"]*"', f'fill="#{ink}"', raw)
    else:
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 837 240"><text x="0" y="190" '
               f'font-family="Georgia, serif" font-weight="700" font-size="200" fill="#{ink}">units</text></svg>')
    return Response(svg, media_type="image/svg+xml", headers={"Cache-Control": "public, max-age=3600"})


# ---- Step 4: Suppliers (backend/suppliers.py) ----
@app.get("/api/suppliers/vendors")
async def api_supplier_vendors() -> dict[str, Any]:
    return load_vendors()


@app.post("/api/suppliers/plan")
async def api_supplier_plan(body: dict[str, Any]) -> Any:
    result = plan_suppliers(body)
    if result.get("error"):
        raise HTTPException(status_code=400, detail=result["error"])
    return result


# ---- VoiceOS <-> main flow bridge (backend/event_plan.py, frontend/src/shell/voiceBridge.js) ----
class ProjectSnapshot(BaseModel):
    project: dict[str, Any]


class VoiceAction(BaseModel):
    action: str
    args: dict[str, Any] = Field(default_factory=dict)


from .design_mesh import router as design_mesh_router  # Design step: Tripo meshes, nothing stored here

app.include_router(design_mesh_router)

_VOICE_ACTIONS = {
    "organisation": event_plan.organisation,
    "event_details": event_plan.event_details,
    "add_merch": event_plan.add_merch,
    "remove_merch": event_plan.remove_merch,
    "show": event_plan.show,
    "find_suppliers": event_plan.find_suppliers,
    "studio_design": event_plan.studio_design,          # Studio: ready-made designs
    "studio_main_model": event_plan.studio_main_model,  # Studio: the main 3D mug mesh
}


class VoiceAgentRequest(BaseModel):
    text: str
    project: dict[str, Any] | None = None  # the page's current copy, so the agent never acts on stale data
    client_id: str = ""


@app.post("/api/project/agent")
async def api_project_agent(req: VoiceAgentRequest) -> dict[str, Any]:
    """In-app voice: spoken text -> the same actions as the VoiceOS MCP tools (backend/voice_agent.py)."""
    from . import voice_agent

    if req.project:
        event_plan.set_snapshot(req.project)
    # No broadcast: the page that asked applies the ops itself. Broadcasting would push one
    # visitor's voice edits into everyone else's open project on the shared site.
    return await voice_agent.handle(req.text[:800])


@app.post("/api/voice/transcribe")
async def api_voice_transcribe(audio: UploadFile = File(...)) -> dict[str, Any]:
    """Speech -> text for browsers without built-in speech recognition (ElevenLabs Scribe)."""
    import httpx

    key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    if not key:
        raise HTTPException(status_code=501, detail="Server transcription isn't set up (no ElevenLabs key).")
    data = await audio.read()
    if not data or len(data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="That recording is empty or too long.")
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.post("https://api.elevenlabs.io/v1/speech-to-text", headers={"xi-api-key": key},
                                  data={"model_id": "scribe_v1", "language_code": "en"},
                                  files={"file": (audio.filename or "speech.webm", data, audio.content_type or "audio/webm")})
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Couldn't reach the transcription service.") from exc
    if not r.is_success:
        log.warning("Transcribe: ElevenLabs HTTP %s: %s", r.status_code, r.text[:200])
        raise HTTPException(status_code=502, detail="Transcription failed.")
    return {"text": (r.json().get("text") or "").strip()}


@app.put("/api/project/snapshot")
async def api_project_snapshot(req: ProjectSnapshot) -> dict[str, Any]:
    event_plan.set_snapshot(req.project)
    return {"ok": True}


@app.get("/api/project/summary")
async def api_project_summary() -> dict[str, Any]:
    return {"message": event_plan.describe()}


@app.post("/api/project/voice")
async def api_project_voice(req: VoiceAction) -> dict[str, Any]:
    fn = _VOICE_ACTIONS.get(req.action)
    if not fn:
        raise HTTPException(status_code=404, detail=f"Unknown action {req.action}")
    try:
        message, ops = fn(**req.args)
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    event_plan.apply_ops(ops)
    await hub.broadcast({"type": "project_ops", "ops": ops, "message": message, "source": "voiceos"})
    return {"ok": True, "message": message}


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket) -> None:
    await hub.connect(ws)
    try:
        await ws.send_text(
            json.dumps(
                {
                    "type": "scene_update",
                    "message": "Connected to VoiceForge OS",
                    "scene": manager.get_scene(),
                    "workspace": workspace.get_full_state(),
                    "providers": get_provider_status(),
                }
            )
        )
        while True:
            raw = await ws.receive_text()
            if raw == "ping":
                await ws.send_text(json.dumps({"type": "pong"}))
    except WebSocketDisconnect:
        hub.disconnect(ws)
    except Exception:
        hub.disconnect(ws)


app.mount("/generated", StaticFiles(directory=str(GENERATED_DIR)), name="generated")

# Design step: open-licence icons and images to add to merch (backend/elements.py).
app.include_router(elements_router)

# The built frontend: the new flow + tabs app at /, and the earlier multi-studio
# app at /legacy/ (the same bundle picks which one to show from the path).
if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST / "assets")), name="assets")
    if (FRONTEND_DIST / "mockups").exists():  # product photos for the merch mockups
        app.mount("/mockups", StaticFiles(directory=str(FRONTEND_DIST / "mockups")), name="mockups")

    @app.get("/legacy", include_in_schema=False)
    async def legacy_redirect() -> RedirectResponse:
        return RedirectResponse("/legacy/")

    @app.get("/", include_in_schema=False)
    @app.get("/legacy/{rest:path}", include_in_schema=False)
    async def serve_index(rest: str = "") -> FileResponse:
        return FileResponse(str(FRONTEND_DIST / "index.html"))


# Uzair's static version of the flow (merch-studio/), kept reachable at /studio/.
MERCH_STUDIO_DIR = ROOT_DIR / "merch-studio"
if MERCH_STUDIO_DIR.exists():
    app.mount("/studio", StaticFiles(directory=str(MERCH_STUDIO_DIR), html=True), name="studio")


def run_server() -> None:
    import uvicorn

    host = os.environ.get("ARCHITECT_HOST", "127.0.0.1")
    port = int(os.environ.get("ARCHITECT_PORT", "8765"))
    uvicorn.run(app, host=host, port=port)


if __name__ == "__main__":
    run_server()
