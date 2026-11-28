"""Design step: open-licence design elements (icons and images) to add to merch.

Sources, both free to use on printed merch:
- Iconify (api.iconify.design): 200k+ open-source vector icons. Every result carries its icon
  set's licence (mostly MIT / Apache 2.0, some CC BY) and author.
- Openverse (api.openverse.org): Creative Commons images, limited to CC0, public domain and
  CC BY, i.e. commercial use and modification allowed, no share-alike or non-commercial terms.

Not Pinterest or general web scraping: those images are mostly copyrighted, and their terms do not
allow scraping. The browser only talks to this module; image bytes are proxied from fixed upstream
URLs built from validated ids, so this is not an open proxy.
"""

from __future__ import annotations

import logging
import re
import time
from typing import Any

import httpx
from fastapi import APIRouter, HTTPException, Query, Response

log = logging.getLogger("voiceforge-elements")
router = APIRouter(prefix="/api/elements", tags=["design elements"])

OPENVERSE = "https://api.openverse.org/v1/images/"
ICONIFY = "https://api.iconify.design"
OPENVERSE_LICENCES = "cc0,pdm,by"
LICENCE_NAMES = {"cc0": "CC0", "pdm": "Public domain", "by": "CC BY"}
HEADERS = {"User-Agent": "VoiceForge/1.0 (event merch design tool)"}

_UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
_ICON_PART = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")

# Small in-memory caches: searches for an hour, image bytes for a day.
_search_cache: dict[tuple[str, str, int], tuple[float, dict[str, Any]]] = {}
_bytes_cache: dict[str, tuple[float, bytes, str]] = {}
SEARCH_TTL, BYTES_TTL, MAX_CACHE = 3600, 86400, 500


def _cached(cache: dict, key, ttl: int):
    hit = cache.get(key)
    return hit if hit and time.time() - hit[0] < ttl else None


def _remember(cache: dict, key, value) -> None:
    if len(cache) >= MAX_CACHE:
        for k in sorted(cache, key=lambda k: cache[k][0])[: MAX_CACHE // 5]:
            cache.pop(k, None)
    cache[key] = value


async def _search_icons(q: str, page: int) -> dict[str, Any]:
    limit = 32
    async with httpx.AsyncClient(timeout=15, headers=HEADERS) as client:
        resp = await client.get(f"{ICONIFY}/search", params={"query": q, "limit": limit * page})
    resp.raise_for_status()
    data = resp.json()
    collections = data.get("collections") or {}
    results = []
    for full in (data.get("icons") or [])[limit * (page - 1): limit * page]:
        prefix, _, name = full.partition(":")
        if not (_ICON_PART.match(prefix) and _ICON_PART.match(name)):
            continue
        info = collections.get(prefix) or {}
        lic = info.get("license") or {}
        author = info.get("author") or {}
        results.append({
            "id": full,
            "kind": "icon",
            "title": name.replace("-", " "),
            "creator": author.get("name") or info.get("name") or prefix,
            "collection": info.get("name") or prefix,
            "license": lic.get("title") or lic.get("spdx") or "See icon set",
            "license_url": lic.get("url") or "",
            "source_url": f"https://icon-sets.iconify.design/{prefix}/?icon-filter={name}",
            "thumb": f"/api/elements/icon/{prefix}/{name}.svg",
        })
    return {"results": results, "has_more": len(data.get("icons") or []) >= limit * page}


async def _search_images(q: str, page: int) -> dict[str, Any]:
    params = {"q": q, "license": OPENVERSE_LICENCES, "page_size": 20, "page": page, "mature": "false"}
    async with httpx.AsyncClient(timeout=20, headers=HEADERS) as client:
        resp = await client.get(OPENVERSE, params=params)
    resp.raise_for_status()
    data = resp.json()
    results = []
    for r in data.get("results") or []:
        rid = str(r.get("id", ""))
        code = str(r.get("license", "")).lower()
        if not _UUID.match(rid) or code not in LICENCE_NAMES:
            continue
        version = r.get("license_version") or ""
        label = LICENCE_NAMES[code] + (f" {version}" if code == "by" and version else "")
        results.append({
            "id": rid,
            "kind": "image",
            "title": (r.get("title") or "Untitled")[:80],
            "creator": (r.get("creator") or "Unknown")[:60],
            "collection": r.get("source") or "",
            "license": label,
            "license_url": r.get("license_url") or "",
            "source_url": r.get("foreign_landing_url") or "",
            "thumb": f"/api/elements/image/{rid}",
        })
    return {"results": results, "has_more": page < int(data.get("page_count") or 1)}


@router.get("/search")
async def search(q: str = Query(..., min_length=1, max_length=60),
                 source: str = Query("icons", pattern="^(icons|images)$"),
                 page: int = Query(1, ge=1, le=5)) -> dict[str, Any]:
    query = q.strip().lower()
    key = (source, query, page)
    hit = _cached(_search_cache, key, SEARCH_TTL)
    if hit:
        return hit[1]
    try:
        result = await (_search_icons(query, page) if source == "icons" else _search_images(query, page))
    except httpx.HTTPStatusError as exc:
        log.warning("Elements %s search failed: HTTP %s", source, exc.response.status_code)
        busy = exc.response.status_code == 429
        raise HTTPException(503 if busy else 502, "rate_limited" if busy else "search_failed")
    except httpx.HTTPError as exc:
        log.warning("Elements %s search failed: %s", source, exc)
        raise HTTPException(502, "search_failed")
    body = {"ok": True, "source": source, "query": query, "page": page, **result}
    _remember(_search_cache, key, (time.time(), body))
    return body


async def _proxy(key: str, url: str, params: dict | None = None, default_type: str = "image/jpeg") -> Response:
    hit = _cached(_bytes_cache, key, BYTES_TTL)
    if not hit:
        try:
            async with httpx.AsyncClient(timeout=20, headers=HEADERS, follow_redirects=True) as client:
                resp = await client.get(url, params=params)
            resp.raise_for_status()
        except httpx.HTTPError as exc:
            log.warning("Elements fetch failed for %s: %s", key, exc)
            raise HTTPException(502, "fetch_failed")
        ctype = resp.headers.get("content-type", default_type).split(";")[0]
        if not ctype.startswith("image/") or len(resp.content) > 5 * 1024 * 1024:
            raise HTTPException(502, "not_an_image")
        hit = (time.time(), resp.content, ctype)
        _remember(_bytes_cache, key, hit)
    return Response(hit[1], media_type=hit[2], headers={"Cache-Control": "public, max-age=86400"})


@router.get("/image/{image_id}")
async def image(image_id: str) -> Response:
    if not _UUID.match(image_id):
        raise HTTPException(404, "unknown_image")
    return await _proxy(f"img:{image_id}", f"{OPENVERSE}{image_id}/thumb/")


@router.get("/icon/{prefix}/{name}.svg")
async def icon(prefix: str, name: str, color: str = Query("#16181c")) -> Response:
    if not (_ICON_PART.match(prefix) and _ICON_PART.match(name)) or not _HEX.match(color):
        raise HTTPException(404, "unknown_icon")
    return await _proxy(f"icon:{prefix}:{name}:{color.lower()}", f"{ICONIFY}/{prefix}/{name}.svg",
                        {"color": color, "height": "256"}, "image/svg+xml")
