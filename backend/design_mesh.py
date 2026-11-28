"""Step 3 — Design: 3D meshes from Tripo for the Design step's Studio.

Nothing is stored on this server, so a restart loses nothing: the Tripo task id is the handle.
The browser keeps the id in the Event Project, asks for progress with it, and loads the GLB
through this server, which fetches it from Tripo each time.

    POST /api/design/tripo                 start a mesh from a prompt (and optionally a picture)
    GET  /api/design/tripo/{task_id}       { status, progress }
    GET  /api/design/tripo/{task_id}/model the GLB file

Needs TRIPO_API_KEY. Every mesh spends Tripo credits, and this is a public page, so starts are
limited per visitor.
"""

from __future__ import annotations

import base64
import os
import re
import time
from typing import Any

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field

router = APIRouter()

TRIPO = "https://api.tripo3d.ai/v2/openapi"
TASK_ID = re.compile(r"[A-Za-z0-9_-]{8,80}")
MAX_IMAGE_BYTES = 6 * 1024 * 1024
_WINDOW, _LIMIT = 3600, 4  # mesh starts per visitor per hour
_starts: dict[str, list[float]] = {}


def _key() -> str:
    return os.environ.get("TRIPO_API_KEY", "").strip()


def _headers() -> dict[str, str]:
    return {"Authorization": f"Bearer {_key()}"}


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    return (forwarded.split(",")[0].strip() if forwarded else "") or (request.client.host if request.client else "unknown")


class MeshRequest(BaseModel):
    prompt: str = Field(..., min_length=3, max_length=600)
    image: str = Field("", max_length=9_000_000)  # optional PNG or JPEG data URL of the item to model


@router.get("/api/design/tripo")
async def tripo_status() -> dict[str, Any]:
    return {"configured": bool(_key())}


@router.post("/api/design/tripo")
async def tripo_start(body: MeshRequest, request: Request) -> Any:
    if not _key():
        return JSONResponse({"ok": False, "error": "Tripo is not set up on this site."}, status_code=503)
    now, ip = time.time(), _client_ip(request)
    recent = [t for t in _starts.get(ip, []) if now - t < _WINDOW]
    if len(recent) >= _LIMIT:
        return JSONResponse({"ok": False, "error": "That is enough 3D models for this hour. Try again later."}, status_code=429)

    payload: dict[str, Any] = {"type": "text_to_model", "prompt": " ".join(body.prompt.split())}
    used_image = False
    async with httpx.AsyncClient(timeout=httpx.Timeout(60.0, connect=10.0)) as client:
        match = re.fullmatch(r"data:image/(png|jpeg);base64,([A-Za-z0-9+/=]+)", body.image or "")
        if match:
            # A picture of the item gives a mesh that looks like it. If the upload fails, the prompt alone is used.
            try:
                raw = base64.b64decode(match.group(2), validate=True)
                if 0 < len(raw) <= MAX_IMAGE_BYTES:
                    kind = "jpg" if match.group(1) == "jpeg" else "png"
                    upload = await client.post(f"{TRIPO}/upload", headers=_headers(), files={"file": (f"item.{kind}", raw, f"image/{match.group(1)}")})
                    token = (upload.json().get("data") or {}).get("image_token") if upload.is_success else None
                    if token:
                        payload = {"type": "image_to_model", "file": {"type": kind, "file_token": token}}
                        used_image = True
            except (ValueError, httpx.HTTPError):
                pass
        try:
            resp = await client.post(f"{TRIPO}/task", headers={**_headers(), "Content-Type": "application/json"}, json=payload)
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=502, detail="Tripo could not be reached.") from exc
    task_id = (resp.json().get("data") or {}).get("task_id") if resp.is_success else None
    if not task_id:
        detail = ""
        try:
            detail = str(resp.json().get("message") or "")[:200]
        except ValueError:
            pass
        raise HTTPException(status_code=502, detail=f"Tripo refused the request ({resp.status_code}). {detail}".strip())
    _starts[ip] = recent + [now]
    if len(_starts) > 5000:
        for k in [k for k, v in _starts.items() if now - v[-1] > _WINDOW]:
            _starts.pop(k, None)
    return {"ok": True, "task_id": task_id, "from_image": used_image}


async def _task(task_id: str) -> dict[str, Any]:
    if not TASK_ID.fullmatch(task_id):
        raise HTTPException(status_code=400, detail="That is not a Tripo task id.")
    if not _key():
        raise HTTPException(status_code=503, detail="Tripo is not set up on this site.")
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(30.0, connect=10.0)) as client:
            resp = await client.get(f"{TRIPO}/task/{task_id}", headers=_headers())
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Tripo could not be reached.") from exc
    if resp.status_code == 404:
        raise HTTPException(status_code=404, detail="Tripo does not have that model any more.")
    if not resp.is_success:
        raise HTTPException(status_code=502, detail=f"Tripo answered {resp.status_code}.")
    return resp.json().get("data") or {}


@router.get("/api/design/tripo/{task_id}")
async def tripo_progress(task_id: str) -> dict[str, Any]:
    data = await _task(task_id)
    status = str(data.get("status", "")).lower()
    state = "success" if status == "success" else "failed" if status in ("failed", "cancelled", "banned", "expired", "unknown") else "running"
    return {"status": state, "progress": int(data.get("progress") or (100 if state == "success" else 0))}


@router.get("/api/design/tripo/{task_id}/model")
async def tripo_model(task_id: str) -> Response:
    data = await _task(task_id)
    out = data.get("output") or {}
    url = out.get("pbr_model") or out.get("model") or out.get("base_model")
    if str(data.get("status", "")).lower() != "success" or not url:
        raise HTTPException(status_code=409, detail="That model is not finished.")
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(180.0, connect=20.0), follow_redirects=True) as client:
            glb = await client.get(url)
            glb.raise_for_status()
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="The model file could not be fetched from Tripo.") from exc
    return Response(content=glb.content, media_type="model/gltf-binary",
                    headers={"Cache-Control": "private, max-age=3600", "Content-Disposition": f'inline; filename="{task_id}.glb"'})
