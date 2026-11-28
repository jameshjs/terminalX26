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

from fastapi import FastAPI, File, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse, Response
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
from .planner import execute_plan_steps, is_vertex_configured, plan_with_vertex_ai
from .studio_engine import WorkspaceManager
from . import event_plan
from .suppliers import load_vendors, solve as plan_suppliers

logging.basicConfig(stream=sys.stderr, level=logging.INFO, format="%(levelname)s %(message)s")
log = logging.getLogger("voiceforge-api")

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


# ---- /plan flow state, shared by the browser and VoiceOS (backend/event_plan.py) ----
async def _plan_changed(message: str, source: str = "voiceos", client_id: str = "") -> dict[str, Any]:
    state = event_plan.get_state()
    await hub.broadcast({"type": "plan_state", "state": state, "message": message,
                         "source": source, "client_id": client_id})
    return {"ok": True, "message": message, "state": state}


def _plan_call(fn, *args, **kwargs):
    try:
        return fn(*args, **kwargs)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


class PlanStatePut(BaseModel):
    state: dict[str, Any]
    client_id: str = ""


class PlanOrganisation(BaseModel):
    name: str = ""
    event_name: str = ""
    use_units: bool = False
    source: str = "voiceos"


class PlanMerch(BaseModel):
    item: str
    quantity: int | None = None
    colour: str = ""
    selected: bool = True
    source: str = "voiceos"


class PlanEvent(BaseModel):
    event_date: str = ""
    budget: float | None = None
    buffer_days: int | None = None
    source: str = "voiceos"


class PlanStep(BaseModel):
    step: str
    source: str = "voiceos"


class PlanSuppliers(BaseModel):
    strategy: str = ""
    source: str = "voiceos"


@app.get("/api/plan/state")
async def api_plan_state() -> dict[str, Any]:
    return event_plan.get_state()


@app.put("/api/plan/state")
async def api_plan_state_put(req: PlanStatePut) -> dict[str, Any]:
    event_plan.replace(req.state)
    return await _plan_changed("", source="browser", client_id=req.client_id)


@app.post("/api/plan/organisation")
async def api_plan_organisation(req: PlanOrganisation) -> dict[str, Any]:
    msg = _plan_call(event_plan.set_organisation, req.name, req.event_name, req.use_units)
    return await _plan_changed(msg, req.source)


@app.post("/api/plan/merch")
async def api_plan_merch(req: PlanMerch) -> dict[str, Any]:
    msg = _plan_call(event_plan.set_merch, req.item, req.quantity, req.colour, req.selected)
    return await _plan_changed(msg, req.source)


@app.post("/api/plan/event")
async def api_plan_event(req: PlanEvent) -> dict[str, Any]:
    msg = _plan_call(event_plan.set_event_details, req.event_date, req.budget, req.buffer_days)
    return await _plan_changed(msg, req.source)


@app.post("/api/plan/step")
async def api_plan_step(req: PlanStep) -> dict[str, Any]:
    msg = _plan_call(event_plan.go_to_step, req.step)
    return await _plan_changed(msg, req.source)


@app.post("/api/plan/suppliers")
async def api_plan_find_suppliers(req: PlanSuppliers) -> dict[str, Any]:
    msg, result = _plan_call(event_plan.find_suppliers, req.strategy)
    out = await _plan_changed(msg, req.source)
    out["result"] = result
    return out


@app.get("/api/plan/summary")
async def api_plan_summary() -> dict[str, Any]:
    return {"message": event_plan.describe(), "state": event_plan.get_state()}


@app.post("/api/plan/reset")
async def api_plan_reset(source: str = "voiceos") -> dict[str, Any]:
    event_plan.reset()
    return await _plan_changed("Started over with Units.", source)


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

# The earlier multi-studio app (built from frontend/) lives at /legacy/.
if FRONTEND_DIST.exists():

    @app.get("/legacy", include_in_schema=False)
    async def legacy_redirect() -> RedirectResponse:
        return RedirectResponse("/legacy/")

    app.mount("/legacy", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="legacy")

# Working prototype of the main flow (organisation -> merch -> design -> suppliers)
# with Step 4 wired to /api/suppliers/plan. Served until the React shell lands.
PLAN_FLOW_DIR = ROOT_DIR / "plan-flow"
if PLAN_FLOW_DIR.exists():

    @app.get("/plan", include_in_schema=False)
    async def plan_redirect() -> RedirectResponse:
        return RedirectResponse("/plan/")

    app.mount("/plan", StaticFiles(directory=str(PLAN_FLOW_DIR), html=True), name="plan-flow")

# The redesigned UI (merch-studio/) is the site root. Mounted last so the
# /api, /ws, /generated and /legacy routes above take precedence.
MERCH_STUDIO_DIR = ROOT_DIR / "merch-studio"
if MERCH_STUDIO_DIR.exists():
    app.mount("/", StaticFiles(directory=str(MERCH_STUDIO_DIR), html=True), name="merch-studio")


def run_server() -> None:
    import uvicorn

    host = os.environ.get("ARCHITECT_HOST", "127.0.0.1")
    port = int(os.environ.get("ARCHITECT_PORT", "8765"))
    uvicorn.run(app, host=host, port=port)


if __name__ == "__main__":
    run_server()
