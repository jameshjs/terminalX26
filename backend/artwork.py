"""Design step: Gemini makes custom print artwork for a merch item from the logo and brand colours.

Image models are Google's "Nano Banana" family. Two ways to reach them, tried in this order:
1. ElevenLabs Image API (POST /v1/flows/image), when ELEVENLABS_API_KEY is set: billed in ElevenLabs
   credits (Pro plan or above). Model: ELEVENLABS_IMAGE_MODEL, default gemini-3.1-flash-image.
2. Google directly, with the same keys as backend/ideation.py (GEMINI_API_KEY first, else the Vertex
   GOOGLE_API_KEY): image models need billing on the Google project.
Never raises: every failure becomes a fallback reply, so the Design step keeps showing the logo.
"""

from __future__ import annotations

import asyncio
import base64
import logging
import os
import re
from typing import Any

import httpx

from .ideation import GEMINI_API_ENDPOINT, _provider
from .planner import _get_vertex_project_location, _vertex_endpoint

log = logging.getLogger("voiceforge-artwork")

IMAGE_MODELS = [
    os.environ.get("GEMINI_IMAGE_MODEL", "").strip() or "gemini-2.5-flash-image",
    "gemini-3.1-flash-image",  # the image model .env.example references
    "gemini-3.1-flash-lite-image",
]
ATTEMPT_TIMEOUT = 45.0
MAX_LOGO_BYTES = 4 * 1024 * 1024
_DATA_URL = re.compile(r"^data:(image/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$")


def _clean(text: Any, limit: int) -> str:
    return re.sub(r"\s+", " ", str(text or "")).strip()[:limit]


def fallback(reason: str) -> dict[str, Any]:
    return {"imageDataUrl": None, "source": "fallback", "reason": reason}


async def generate_artwork(body: dict[str, Any]) -> dict[str, Any]:
    provider = _provider()
    if not provider and not _elevenlabs_key():
        return fallback("not_configured")
    name, _, api_key = provider or ("", "", "")

    item = _clean(body.get("item"), 40) or "T-shirt"
    event = _clean(body.get("eventName"), 60) or "the event"
    event_type = _clean(body.get("eventType"), 40) or "event"
    colors = [c for c in (body.get("colors") or [])[:6] if isinstance(c, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", c)]
    hint = _clean(body.get("prompt"), 120)
    idea = _clean(body.get("eventIdea"), 300)

    prompt = (
        f"Create print-ready merch artwork for a {item} for {event} ({event_type}). "
        f"Use the logo's shapes, style and colours{' ' + ', '.join(colors) if colors else ''}. "
        "Flat graphic suitable for screen printing, transparent or solid background, no mockup, "
        f"no product photo, no text other than the event name \"{event}\"."
        + (f" The event idea, which the artwork should express: {idea}" if idea else "")
        + (f" Style: {hint}." if hint else "")
    )
    parts: list[dict[str, Any]] = [{"text": prompt}]
    m = _DATA_URL.match(body.get("logoDataUrl") or "")
    if m:
        data = re.sub(r"\s+", "", m.group(2))
        if len(data) * 3 // 4 <= MAX_LOGO_BYTES:
            parts.insert(0, {"inlineData": {"mimeType": m.group(1), "data": data}})

    return await _generate_image(name, api_key, parts, "Artwork")


def _logo_part(body: dict[str, Any]) -> dict[str, Any] | None:
    m = _DATA_URL.match(body.get("logoDataUrl") or "")
    if not m:
        return None
    data = re.sub(r"\s+", "", m.group(2))
    return {"inlineData": {"mimeType": m.group(1), "data": data}} if len(data) * 3 // 4 <= MAX_LOGO_BYTES else None


ELEVENLABS_API = "https://api.elevenlabs.io"
ELEVENLABS_MODELS = {"gemini-2.5-flash-image", "gemini-3.1-flash-image", "gemini-3-pro-image"}
ELEVENLABS_POLL_SECONDS, ELEVENLABS_MAX_POLLS = 2.0, 50  # docs: poll images at most every 2 s


def _elevenlabs_key() -> str:
    from .pipelines import reload_env

    reload_env()
    return os.environ.get("ELEVENLABS_API_KEY", "").strip()


def _elevenlabs_model() -> str:
    model = os.environ.get("ELEVENLABS_IMAGE_MODEL", "").strip() or "gemini-3.1-flash-image"
    return model if model in ELEVENLABS_MODELS else "gemini-3.1-flash-image"


async def _elevenlabs_image(api_key: str, parts: list[dict[str, Any]], label: str) -> dict[str, Any] | None:
    """Nano Banana through the ElevenLabs Image API. Returns None on any failure so Google can take over."""
    prompt = " ".join(p["text"] for p in parts if p.get("text"))
    model = _elevenlabs_model()
    body: dict[str, Any] = {"model_id": model, "prompt": prompt[:4000], "aspect_ratio": "1:1"}
    refs = []
    for p in parts:
        inline = p.get("inlineData")
        if inline and inline.get("data"):
            refs.append({"type": "inline_base64", "content_base64": inline["data"], "mime_type": inline.get("mimeType") or "image/png"})
    if refs:
        body["images"] = refs[:5]
    headers = {"xi-api-key": api_key, "Content-Type": "application/json"}
    try:
        async with httpx.AsyncClient(base_url=ELEVENLABS_API, timeout=httpx.Timeout(30.0, connect=10.0)) as client:
            resp = await client.post("/v1/flows/image", headers=headers, json=body)
            if not resp.is_success:
                log.warning("%s: ElevenLabs %s HTTP %s: %s", label, model, resp.status_code, resp.text[:200])
                return None
            gen_id = resp.json().get("id")
            if not gen_id:
                log.warning("%s: ElevenLabs reply had no generation id", label)
                return None
            for _ in range(ELEVENLABS_MAX_POLLS):
                await asyncio.sleep(ELEVENLABS_POLL_SECONDS)
                poll = await client.get(f"/v1/flows/image/{gen_id}", headers={"xi-api-key": api_key})
                if not poll.is_success:
                    log.warning("%s: ElevenLabs poll HTTP %s: %s", label, poll.status_code, poll.text[:200])
                    return None
                data = poll.json()
                status = str(data.get("status", "")).lower()
                if status == "completed" and data.get("content_url"):
                    img = await client.get(data["content_url"])
                    img.raise_for_status()
                    mime = (data.get("content_mime_type") or img.headers.get("content-type") or "image/png").split(";")[0]
                    encoded = base64.b64encode(img.content).decode()
                    return {"imageDataUrl": f"data:{mime};base64,{encoded}", "source": "gemini", "provider": "elevenlabs", "model": model}
                if status == "failed":
                    log.warning("%s: ElevenLabs generation failed: %s %s", label, data.get("failure_reason"), data.get("error_message"))
                    return None
            log.warning("%s: ElevenLabs generation %s still running after %ss", label, gen_id, int(ELEVENLABS_POLL_SECONDS * ELEVENLABS_MAX_POLLS))
    except Exception as exc:
        log.warning("%s: ElevenLabs error: %s", label, exc)
    return None


async def _generate_image(name: str, api_key: str, parts: list[dict[str, Any]], label: str) -> dict[str, Any]:
    """ElevenLabs first when its key is set, then each Google image model in turn. Never raises."""
    eleven = _elevenlabs_key()
    if eleven:
        result = await _elevenlabs_image(eleven, parts, label)
        if result:
            return result
        if not name:
            return fallback("elevenlabs_failed")
    payload = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {"responseModalities": ["TEXT", "IMAGE"], "temperature": 0.8},
    }
    last = "no_image"
    async with httpx.AsyncClient(timeout=httpx.Timeout(ATTEMPT_TIMEOUT, connect=10.0)) as client:
        for model in IMAGE_MODELS:
            if name == "gemini-api":
                url = GEMINI_API_ENDPOINT.format(model=model)
            else:
                project, location = _get_vertex_project_location()
                url = _vertex_endpoint(model, project, location)
            try:
                resp = await client.post(url, headers={"Content-Type": "application/json", "x-goog-api-key": api_key}, json=payload)
            except httpx.TimeoutException:
                log.warning("%s: %s timed out, trying the next model", label, model)
                last = "timeout"
                continue
            except Exception as exc:
                log.warning("%s: %s request error: %s", label, model, exc)
                last = "request_failed"
                continue
            if not resp.is_success:
                log.warning("%s: %s HTTP %s: %s", label, model, resp.status_code, resp.text[:200])
                last = f"http_{resp.status_code}"
                continue
            try:
                for cand in resp.json().get("candidates") or []:
                    for part in (cand.get("content") or {}).get("parts") or []:
                        inline = part.get("inlineData") or part.get("inline_data")
                        if inline and inline.get("data"):
                            mime = inline.get("mimeType") or inline.get("mime_type") or "image/png"
                            return {"imageDataUrl": f"data:{mime};base64,{inline['data']}", "source": "gemini", "model": model}
            except Exception as exc:
                log.warning("%s: %s bad reply: %s", label, model, exc)
            last = "no_image"
    return fallback(last)


COLOUR_WORDS = {"#ffffff": "white", "#f6f6f4": "white", "#16181c": "black", "#121314": "black", "#1f2a44": "navy"}


async def generate_mockup(body: dict[str, Any]) -> dict[str, Any]:
    """A photo-real product mockup of the item in its colour with the logo printed on it."""
    provider = _provider()
    if not provider and not _elevenlabs_key():
        return fallback("not_configured")
    name, _, api_key = provider or ("", "", "")
    item = _clean(body.get("item"), 40) or "T-shirt"
    area = _clean(body.get("area"), 30) or "front"
    event = _clean(body.get("eventName"), 60)
    color = body.get("color") if isinstance(body.get("color"), str) and re.fullmatch(r"#[0-9a-fA-F]{6}", body.get("color") or "") else "#ffffff"
    colour = COLOUR_WORDS.get(color.lower(), f"colour {color}")
    prompt = (
        f"Photorealistic studio product photo of a blank {colour} {item}"
        f"{' for ' + event if event else ''}, with the attached logo printed on the {area.lower()}. "
        "Soft studio lighting, plain light grey background, front view, centred, realistic fabric or material "
        "texture, the print follows the folds. No people, no extra text or logos, no watermark."
    )
    parts: list[dict[str, Any]] = [{"text": prompt}]
    logo = _logo_part(body)
    if logo:
        parts.insert(0, logo)
    return await _generate_image(name, api_key, parts, "Mockup")
