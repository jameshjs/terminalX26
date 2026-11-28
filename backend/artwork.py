"""Design step: Gemini makes custom print artwork for a merch item from the logo and brand colours.

Uses the same keys as backend/ideation.py (GEMINI_API_KEY first, else the Vertex GOOGLE_API_KEY) and
tries image models in order until one answers. Never raises: every failure becomes a fallback reply,
so the Design step keeps showing the logo.
"""

from __future__ import annotations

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
    if not provider:
        return fallback("not_configured")
    name, _, api_key = provider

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


async def _generate_image(name: str, api_key: str, parts: list[dict[str, Any]], label: str) -> dict[str, Any]:
    """Ask each image model in turn; the first image back wins. Never raises."""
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
    if not provider:
        return fallback("not_configured")
    name, _, api_key = provider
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
