"""ElevenLabs Flows Image -> 3D Mesh (Meshy / Tripo3D / fal.ai / Procedural) pipeline."""

from __future__ import annotations

import asyncio
import base64
import logging
import os
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Awaitable, Callable

import httpx
from dotenv import dotenv_values, load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
GENERATED_DIR = Path(__file__).resolve().parent / "generated"
IMAGES_DIR = GENERATED_DIR / "images"
MESHES_DIR = GENERATED_DIR / "meshes"

IMAGES_DIR.mkdir(parents=True, exist_ok=True)
MESHES_DIR.mkdir(parents=True, exist_ok=True)

log = logging.getLogger("voicearchitect-pipelines")


def reload_env() -> None:
    """Load local .env and fall back to sibling ../voiceos-elevenlabs/.env for ElevenLabs key."""
    local_env = ROOT_DIR / ".env"
    if local_env.exists():
        load_dotenv(local_env, override=True)
    sibling_env = ROOT_DIR.parent / "voiceos-elevenlabs" / ".env"
    if not os.environ.get("ELEVENLABS_API_KEY", "").strip() and sibling_env.exists():
        vals = dotenv_values(sibling_env)
        if vals.get("ELEVENLABS_API_KEY"):
            os.environ["ELEVENLABS_API_KEY"] = str(vals["ELEVENLABS_API_KEY"]).strip()
        if vals.get("ELEVENLABS_DEFAULT_VOICE") and not os.environ.get("ELEVENLABS_DEFAULT_VOICE"):
            os.environ["ELEVENLABS_DEFAULT_VOICE"] = str(vals["ELEVENLABS_DEFAULT_VOICE"]).strip()


reload_env()


def get_provider_status() -> dict[str, Any]:
    reload_env()
    el_key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    meshy_key = os.environ.get("MESHY_API_KEY", "").strip()
    tripo_key = os.environ.get("TRIPO_API_KEY", "").strip()
    fal_key = os.environ.get("FAL_KEY", "").strip()
    preferred = os.environ.get("MESH_PROVIDER", "auto").strip().lower()

    active_3d = "procedural"
    if preferred in ("meshy", "tripo", "fal", "procedural"):
        if preferred == "meshy" and meshy_key:
            active_3d = "meshy"
        elif preferred == "tripo" and tripo_key:
            active_3d = "tripo"
        elif preferred == "fal" and fal_key:
            active_3d = "fal"
        elif preferred == "procedural":
            active_3d = "procedural"
    if active_3d == "procedural" and preferred == "auto":
        if meshy_key:
            active_3d = "meshy"
        elif tripo_key:
            active_3d = "tripo"
        elif fal_key:
            active_3d = "fal"

    vertex_key = os.environ.get("GOOGLE_API_KEY", "").strip() or os.environ.get("GOOGLE_VERTEX_API_KEY", "").strip()
    vertex_proj = os.environ.get("GOOGLE_CLOUD_PROJECT", "").strip() or os.environ.get("GOOGLE_VERTEX_PROJECT_ID", "").strip()
    vertex_loc = os.environ.get("GOOGLE_CLOUD_LOCATION", "").strip() or os.environ.get("GOOGLE_VERTEX_LOCATION", "").strip() or "global"

    return {
        "vertex_configured": bool(vertex_key),
        "vertex_model": os.environ.get("GOOGLE_VERTEX_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash",
        "vertex_mode": "project" if vertex_proj else "express",
        "vertex_location": vertex_loc,
        "elevenlabs_configured": bool(el_key),
        "elevenlabs_image_model": os.environ.get("ELEVENLABS_IMAGE_MODEL", "gemini-3.1-flash-image"),
        "meshy_configured": bool(meshy_key),
        "tripo_configured": bool(tripo_key),
        "fal_configured": bool(fal_key),
        "fal_3d_model": os.environ.get("FAL_3D_MODEL", "fal-ai/trellis-2"),
        "preferred_mesh_provider": preferred,
        "active_mesh_provider": active_3d,
        "voiceos_mcp_command": f"{ROOT_DIR / '.venv' / 'bin' / 'python'} {ROOT_DIR / 'mcp_server.py'}",
    }


def save_env_settings(updates: dict[str, str]) -> dict[str, Any]:
    """Safely update keys in local .env without clearing untouched keys."""
    env_path = ROOT_DIR / ".env"
    allowed = {
        "GOOGLE_API_KEY",
        "GOOGLE_GENAI_USE_VERTEXAI",
        "GOOGLE_CLOUD_PROJECT",
        "GOOGLE_CLOUD_LOCATION",
        "GOOGLE_VERTEX_API_KEY",
        "GOOGLE_VERTEX_MODEL",
        "GOOGLE_VERTEX_PROJECT_ID",
        "GOOGLE_VERTEX_LOCATION",
        "ELEVENLABS_API_KEY",
        "ELEVENLABS_IMAGE_MODEL",
        "ELEVENLABS_DEFAULT_VOICE",
        "MESHY_API_KEY",
        "TRIPO_API_KEY",
        "FAL_KEY",
        "FAL_3D_MODEL",
        "MESH_PROVIDER",
    }
    lines = env_path.read_text(encoding="utf-8").splitlines() if env_path.exists() else []
    applied: set[str] = set()
    new_lines: list[str] = []
    for line in lines:
        m = re.match(r"^\s*([A-Z0-9_]+)\s*=", line)
        if m and m.group(1) in updates and m.group(1) in allowed:
            k = m.group(1)
            val = updates[k].strip()
            new_lines.append(f"{k}={val}")
            os.environ[k] = val
            applied.add(k)
        else:
            new_lines.append(line)
    for k, v in updates.items():
        if k in allowed and k not in applied:
            val = v.strip()
            new_lines.append(f"{k}={val}")
            os.environ[k] = val
    env_path.write_text("\n".join(new_lines) + "\n", encoding="utf-8")
    reload_env()
    return get_provider_status()


def _infer_procedural_type(prompt: str) -> tuple[str, str]:
    low = prompt.lower()
    mapping = [
        ("armchair", r"armchair|chair|throne|stool|seat"),
        ("sofa", r"sofa|couch|loveseat|divan"),
        ("coffee_table", r"coffee\s*table|side\s*table|end\s*table"),
        ("dining_table", r"dining\s*table|table|banquet"),
        ("bed", r"bed|bunk|mattress"),
        ("fireplace", r"fireplace|hearth|stove"),
        ("chandelier", r"chandelier|pendant|ceiling\s*light"),
        ("floor_lamp", r"lamp|lantern|sconce"),
        ("bookshelf", r"bookshelf|bookcase|shelf|cabinet|wardrobe"),
        ("desk", r"desk|console|workstation"),
        ("piano", r"piano|organ|harp"),
        ("indoor_plant", r"bonsai|plant|fern|monstera|cactus|flower|vase"),
        ("tree", r"tree|oak|maple|olive|palm"),
        ("pine_tree", r"pine|spruce|fir|cypress"),
        ("fountain", r"fountain|birdbath|pond"),
        ("bathtub", r"bathtub|tub|jacuzzi|hot\s*tub"),
        ("car", r"car|vehicle|porsche|tesla|coupe|suv"),
        ("gazebo", r"gazebo|pergola|pavilion"),
        ("pool", r"pool"),
        ("kitchen_island", r"island|bar\s*counter"),
        ("staircase", r"stair"),
        ("column", r"column|pillar|arch"),
        ("wall_art", r"painting|frame|canvas|poster|mirror"),
    ]
    for mtype, pat in mapping:
        if re.search(pat, low):
            return mtype, _title_from_prompt(prompt)
    return "sculpture", _title_from_prompt(prompt)


def _title_from_prompt(prompt: str) -> str:
    cleaned = re.sub(r"^(a|an|the)\s+", "", prompt.strip(), flags=re.I)
    words = cleaned.split()[:5]
    return " ".join(w.capitalize() for w in words) or "Custom 3D Mesh"


# ---------------------------------------------------------------- ElevenLabs Flows Image


async def generate_elevenlabs_image(
    prompt: str,
    model_id: str | None = None,
) -> dict[str, Any]:
    """Generate a clean 3D-ready concept image using ElevenLabs Flows Image API."""
    reload_env()
    api_key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError(
            "ELEVENLABS_API_KEY is not configured. Add it in Settings or .env to enable ElevenLabs image generation."
        )

    chosen_model = (model_id or os.environ.get("ELEVENLABS_IMAGE_MODEL") or "gemini-3.1-flash-image").strip()
    studio_prompt = (
        f"Studio product photography of {prompt}, centered single 3D object, "
        "clean pure white seamless studio background, soft architectural studio lighting, "
        "sharp edges, full object visible, 3/4 isometric perspective, no text, no watermark"
    )

    headers = {"xi-api-key": api_key, "Content-Type": "application/json"}
    async with httpx.AsyncClient(base_url="https://api.elevenlabs.io", timeout=httpx.Timeout(120.0, connect=15.0)) as client:
        resp = await client.post(
            "/v1/flows/image",
            headers=headers,
            json={"model_id": chosen_model, "prompt": studio_prompt},
        )
        if not resp.is_success:
            raise RuntimeError(f"ElevenLabs Flows Image API {resp.status_code}: {resp.text[:300]}")
        created = resp.json()
        gen_id = created.get("id") or created.get("generation_id")
        if not gen_id:
            raise RuntimeError(f"ElevenLabs response missing generation id: {created}")

        # Poll until completed
        image_url: str | None = None
        for _ in range(90):
            await asyncio.sleep(2.0)
            poll = await client.get(f"/v1/flows/image/{gen_id}", headers={"xi-api-key": api_key})
            if not poll.is_success:
                raise RuntimeError(f"ElevenLabs poll error {poll.status_code}: {poll.text[:300]}")
            data = poll.json()
            status = str(data.get("status", "")).lower()
            if status in ("completed", "succeeded", "done"):
                out = data.get("output") or {}
                image_url = out.get("image_url") or data.get("image_url")
                if not image_url and isinstance(out.get("images"), list) and out["images"]:
                    first = out["images"][0]
                    image_url = first.get("url") if isinstance(first, dict) else str(first)
                break
            if status in ("failed", "error", "cancelled"):
                raise RuntimeError(f"ElevenLabs image generation failed: {data}")

        if not image_url:
            raise RuntimeError("ElevenLabs image generation timed out before returning an image_url.")

        # Download and cache locally so signed URLs never expire
        img_resp = await client.get(image_url)
        img_resp.raise_for_status()
        ext = "png"
        ct = img_resp.headers.get("content-type", "")
        if "jpeg" in ct or "jpg" in ct:
            ext = "jpg"
        elif "webp" in ct:
            ext = "webp"

        filename = f"el_{uuid.uuid4().hex[:10]}.{ext}"
        local_path = IMAGES_DIR / filename
        local_path.write_bytes(img_resp.content)

        return {
            "generation_id": gen_id,
            "model_id": chosen_model,
            "remote_url": image_url,
            "local_url": f"/generated/images/{filename}",
            "local_path": str(local_path),
            "mime": f"image/{'jpeg' if ext == 'jpg' else ext}",
        }


# ---------------------------------------------------------------- ElevenLabs TTS


async def synthesize_elevenlabs_speech(text: str, voice: str = "") -> bytes:
    """Optional ElevenLabs TTS for architectural narration."""
    reload_env()
    api_key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("ELEVENLABS_API_KEY is not configured.")
    headers = {"xi-api-key": api_key}
    async with httpx.AsyncClient(base_url="https://api.elevenlabs.io", timeout=httpx.Timeout(60.0)) as client:
        vresp = await client.get("/v1/voices", headers=headers)
        vresp.raise_for_status()
        voices = vresp.json().get("voices", [])
        if not voices:
            raise RuntimeError("No voices found in ElevenLabs account.")
        wanted = (voice or os.environ.get("ELEVENLABS_DEFAULT_VOICE", "")).strip().lower()
        chosen = voices[0]["voice_id"]
        if wanted:
            for v in voices:
                if v["voice_id"].lower() == wanted or v.get("name", "").lower().startswith(wanted):
                    chosen = v["voice_id"]
                    break
        tts = await client.post(
            f"/v1/text-to-speech/{chosen}",
            headers={**headers, "Accept": "audio/mpeg"},
            params={"output_format": "mp3_44100_128"},
            json={"text": text[:600], "model_id": "eleven_multilingual_v2"},
        )
        tts.raise_for_status()
        return tts.content


# ---------------------------------------------------------------- 3D Mesh Providers


async def _download_glb(url: str, prefix: str) -> str:
    async with httpx.AsyncClient(timeout=httpx.Timeout(180.0, connect=20.0), follow_redirects=True) as client:
        resp = await client.get(url)
        resp.raise_for_status()
        filename = f"{prefix}_{uuid.uuid4().hex[:10]}.glb"
        (MESHES_DIR / filename).write_bytes(resp.content)
        return f"/generated/meshes/{filename}"


def _image_to_data_uri(local_path: str, mime: str = "image/png") -> str:
    raw = Path(local_path).read_bytes()
    b64 = base64.b64encode(raw).decode("ascii")
    return f"data:{mime};base64,{b64}"


async def generate_mesh_meshy(
    prompt: str,
    image_info: dict[str, Any] | None = None,
) -> str:
    """Generate a textured .glb mesh via Meshy Image-to-3D (or Text-to-3D if no image)."""
    api_key = os.environ.get("MESHY_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("MESHY_API_KEY is not configured.")
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}

    async with httpx.AsyncClient(base_url="https://api.meshy.ai", timeout=httpx.Timeout(120.0)) as client:
        if image_info:
            img_ref = image_info.get("remote_url") or _image_to_data_uri(
                image_info["local_path"], image_info.get("mime", "image/png")
            )
            resp = await client.post(
                "/openapi/v1/image-to-3d",
                headers=headers,
                json={
                    "image_url": img_ref,
                    "enable_pbr": True,
                    "should_remesh": True,
                    "should_texture": True,
                },
            )
            resp.raise_for_status()
            task_id = resp.json().get("result")
            poll_path = f"/openapi/v1/image-to-3d/{task_id}"
        else:
            resp = await client.post(
                "/openapi/v2/text-to-3d",
                headers=headers,
                json={"mode": "preview", "prompt": prompt, "art_style": "realistic"},
            )
            resp.raise_for_status()
            task_id = resp.json().get("result")
            poll_path = f"/openapi/v2/text-to-3d/{task_id}"

        for _ in range(120):
            await asyncio.sleep(3.0)
            poll = await client.get(poll_path, headers={"Authorization": f"Bearer {api_key}"})
            poll.raise_for_status()
            data = poll.json()
            status = str(data.get("status", "")).upper()
            if status == "SUCCEEDED":
                glb = (data.get("model_urls") or {}).get("glb")
                if not glb:
                    raise RuntimeError(f"Meshy succeeded without GLB URL: {data}")
                return await _download_glb(glb, "meshy")
            if status in ("FAILED", "EXPIRED"):
                raise RuntimeError(f"Meshy task failed: {data}")
    raise RuntimeError("Meshy 3D generation timed out.")


async def generate_mesh_tripo(
    prompt: str,
    image_info: dict[str, Any] | None = None,
) -> str:
    """Generate a PBR .glb mesh via Tripo3D REST API."""
    api_key = os.environ.get("TRIPO_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("TRIPO_API_KEY is not configured.")
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}

    async with httpx.AsyncClient(base_url="https://api.tripo3d.ai", timeout=httpx.Timeout(120.0)) as client:
        if image_info and image_info.get("remote_url"):
            payload: dict[str, Any] = {
                "type": "image_to_model",
                "file": {"type": "png", "url": image_info["remote_url"]},
                "texture": True,
                "pbr": True,
            }
        else:
            payload = {"type": "text_to_model", "prompt": prompt, "texture": True, "pbr": True}

        resp = await client.post("/v2/openapi/task", headers=headers, json=payload)
        resp.raise_for_status()
        task_id = (resp.json().get("data") or {}).get("task_id")
        if not task_id:
            raise RuntimeError(f"Tripo3D missing task_id: {resp.json()}")

        for _ in range(120):
            await asyncio.sleep(3.0)
            poll = await client.get(f"/v2/openapi/task/{task_id}", headers=headers)
            poll.raise_for_status()
            data = poll.json().get("data") or {}
            status = str(data.get("status", "")).lower()
            if status == "success":
                out = data.get("output") or {}
                glb = out.get("pbr_model") or out.get("model") or out.get("base_model")
                if not glb:
                    raise RuntimeError(f"Tripo3D succeeded without GLB URL: {data}")
                return await _download_glb(glb, "tripo")
            if status in ("failed", "cancelled", "unknown"):
                raise RuntimeError(f"Tripo3D task failed: {data}")
    raise RuntimeError("Tripo3D generation timed out.")


async def generate_mesh_fal(
    prompt: str,
    image_info: dict[str, Any] | None = None,
) -> str:
    """Generate a .glb mesh via fal.ai (Trellis 2 or Meshy hosted on fal)."""
    fal_key = os.environ.get("FAL_KEY", "").strip()
    if not fal_key:
        raise RuntimeError("FAL_KEY is not configured.")
    model = os.environ.get("FAL_3D_MODEL", "fal-ai/trellis-2").strip()
    headers = {"Authorization": f"Key {fal_key}", "Content-Type": "application/json"}

    if not image_info:
        raise RuntimeError("fal.ai Image-to-3D requires a reference image (configure ElevenLabs API key).")
    img_ref = image_info.get("remote_url") or _image_to_data_uri(
        image_info["local_path"], image_info.get("mime", "image/png")
    )

    async with httpx.AsyncClient(timeout=httpx.Timeout(120.0)) as client:
        submit = await client.post(
            f"https://queue.fal.run/{model}",
            headers=headers,
            json={"image_url": img_ref},
        )
        submit.raise_for_status()
        queued = submit.json()
        status_url = queued.get("status_url")
        response_url = queued.get("response_url")
        if not status_url or not response_url:
            raise RuntimeError(f"Unexpected fal.ai queue response: {queued}")

        for _ in range(120):
            await asyncio.sleep(3.0)
            st = await client.get(status_url, headers={"Authorization": f"Key {fal_key}"})
            st.raise_for_status()
            st_data = st.json()
            state = str(st_data.get("status", "")).upper()
            if state == "COMPLETED":
                res = await client.get(response_url, headers={"Authorization": f"Key {fal_key}"})
                res.raise_for_status()
                body = res.json()
                glb = (
                    (body.get("model_mesh") or {}).get("url")
                    or (body.get("model_glb") or {}).get("url")
                    or (body.get("glb") or {}).get("url")
                )
                if not glb:
                    raise RuntimeError(f"fal.ai response missing GLB url: {body}")
                return await _download_glb(glb, "fal")
            if state in ("FAILED", "CANCELLED"):
                raise RuntimeError(f"fal.ai job failed: {st_data}")
    raise RuntimeError("fal.ai 3D generation timed out.")


# ---------------------------------------------------------------- Orchestrator


async def run_image_to_3d_pipeline(
    prompt: str,
    object_id: str,
    mesh_provider: str = "auto",
    image_model: str | None = None,
    on_progress: Callable[[dict[str, Any]], Awaitable[None]] | None = None,
) -> dict[str, Any]:
    """Full 2-stage pipeline:
    Stage 1: ElevenLabs Flows Image generation (if ELEVENLABS_API_KEY configured)
    Stage 2: 3D Mesh reconstruction (Meshy / Tripo3D / fal.ai, or smart Procedural fallback)
    """
    status_info = get_provider_status()
    chosen_provider = mesh_provider.lower().strip() if mesh_provider else "auto"
    if chosen_provider == "auto":
        chosen_provider = status_info["active_mesh_provider"]

    job: dict[str, Any] = {
        "id": f"job_{uuid.uuid4().hex[:8]}",
        "object_id": object_id,
        "prompt": prompt,
        "provider": chosen_provider,
        "stage": "queued",
        "progress": 10,
        "image_url": None,
        "glb_url": None,
        "note": "Queued for 3D creation...",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    async def emit() -> None:
        if on_progress:
            await on_progress(dict(job))

    await emit()

    image_info: dict[str, Any] | None = None
    # Stage 1: ElevenLabs Image Generation
    if status_info["elevenlabs_configured"]:
        job["stage"] = "generating_image"
        job["progress"] = 25
        job["note"] = f"Generating concept image with ElevenLabs ({image_model or status_info['elevenlabs_image_model']})..."
        await emit()
        try:
            image_info = await generate_elevenlabs_image(prompt, model_id=image_model)
            job["image_url"] = image_info["local_url"]
            job["stage"] = "image_ready"
            job["progress"] = 55
            job["note"] = "ElevenLabs concept image ready! Reconstructing 3D mesh..."
            await emit()
        except Exception as exc:
            log.warning("ElevenLabs image stage skipped/failed: %s", exc)
            job["note"] = f"ElevenLabs image note: {exc}. Continuing to 3D mesh..."
            await emit()

    # Stage 2: 3D Mesh Generation
    glb_url: str | None = None
    inferred_type, pretty_title = _infer_procedural_type(prompt)
    if chosen_provider in ("meshy", "tripo", "fal"):
        job["stage"] = "generating_mesh"
        job["progress"] = 70
        job["note"] = f"Synthesizing textured GLB 3D mesh via {chosen_provider.upper()}..."
        await emit()
        try:
            if chosen_provider == "meshy":
                glb_url = await generate_mesh_meshy(prompt, image_info)
            elif chosen_provider == "tripo":
                glb_url = await generate_mesh_tripo(prompt, image_info)
            elif chosen_provider == "fal":
                glb_url = await generate_mesh_fal(prompt, image_info)
            job["glb_url"] = glb_url
            job["stage"] = "completed"
            job["progress"] = 100
            job["note"] = f"3D GLB mesh generated via {chosen_provider.upper()} and placed in scene!"
            await emit()
            return {
                "job": job,
                "glb_url": glb_url,
                "image_url": job["image_url"],
                "mesh_type": "custom_glb",
                "provider": chosen_provider,
                "name": pretty_title,
            }
        except Exception as exc:
            log.warning("3D provider %s failed: %s — falling back to procedural mesh", chosen_provider, exc)
            job["note"] = f"{chosen_provider.upper()} error ({exc}) — rendered high-detail procedural 3D mesh instead."

    # Procedural high-detail 3D mesh completion (instant, always succeeds!)
    job["stage"] = "completed"
    job["progress"] = 100
    job["provider"] = "procedural"
    if not job["image_url"]:
        job["note"] = (
            f"Built procedural 3D '{inferred_type.replace('_', ' ')}' mesh immediately. "
            "Add ELEVENLABS_API_KEY + MESHY_API_KEY/TRIPO_API_KEY/FAL_KEY in Settings for photoreal AI GLB meshes."
        )
    else:
        job["note"] = (
            "ElevenLabs concept image generated! Built procedural 3D mesh "
            "(add MESHY_API_KEY, TRIPO_API_KEY, or FAL_KEY for AI GLB conversion)."
        )
    await emit()

    return {
        "job": job,
        "glb_url": None,
        "image_url": job["image_url"],
        "mesh_type": inferred_type,
        "provider": "procedural",
        "name": pretty_title,
    }
