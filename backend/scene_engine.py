"""Architectural 3D scene state engine & natural-language voice command interpreter."""

from __future__ import annotations

import copy
import json
import math
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DATA_DIR = Path(__file__).resolve().parent / "data"
SCENE_FILE = DATA_DIR / "scene.json"

WALL_MATERIALS = {
    "stucco": {"color": "#f2ede4", "roughness": 0.85},
    "brick": {"color": "#9e4b3a", "roughness": 0.88},
    "wood": {"color": "#a87449", "roughness": 0.72},
    "cedar": {"color": "#9c6239", "roughness": 0.72},
    "concrete": {"color": "#bcbab4", "roughness": 0.9},
    "stone": {"color": "#8e8b82", "roughness": 0.92},
    "plaster": {"color": "#ece6da", "roughness": 0.82},
    "slate": {"color": "#454c54", "roughness": 0.78},
    "glass": {"color": "#b7d8e8", "roughness": 0.1},
}

COLOR_MAP = {
    "white": "#f5f3ef",
    "ivory": "#f4efe6",
    "cream": "#efe6d5",
    "beige": "#d8c7ad",
    "sand": "#d7c3a3",
    "gray": "#7d8288",
    "grey": "#7d8288",
    "charcoal": "#33373d",
    "black": "#222428",
    "wood": "#a46f43",
    "walnut": "#5b3b24",
    "oak": "#c49a6c",
    "cedar": "#9b5e36",
    "mahogany": "#5c2a1d",
    "terracotta": "#b85d43",
    "brick": "#9e4b3a",
    "red": "#b43c35",
    "crimson": "#8f242c",
    "rust": "#a64b2a",
    "orange": "#d97736",
    "amber": "#d49434",
    "gold": "#cfa144",
    "brass": "#c29b48",
    "yellow": "#e0be53",
    "olive": "#6d7849",
    "sage": "#899e82",
    "emerald": "#286e56",
    "green": "#3a7a52",
    "forest": "#284f3a",
    "teal": "#2d7c7e",
    "navy": "#253959",
    "blue": "#3d6b99",
    "sky": "#7ba9cc",
    "purple": "#6e4e85",
    "plum": "#59334d",
    "pink": "#d68c9a",
    "blush": "#dfb4b8",
    "marble": "#eceae4",
    "concrete": "#b7b5ae",
    "silver": "#c5c9cf",
    "copper": "#b86f4c",
}

CATALOG_DEFAULTS: dict[str, dict[str, Any]] = {
    "sofa": {"category": "furniture", "color": "#556862", "material": "fabric", "scale": [1, 1, 1]},
    "sectional_sofa": {"category": "furniture", "color": "#4d5c57", "material": "fabric", "scale": [1, 1, 1]},
    "armchair": {"category": "furniture", "color": "#b46a44", "material": "leather", "scale": [1, 1, 1]},
    "coffee_table": {"category": "furniture", "color": "#6e4c30", "material": "walnut", "scale": [1, 1, 1]},
    "dining_table": {"category": "furniture", "color": "#8b613c", "material": "oak", "scale": [1, 1, 1]},
    "kitchen_island": {"category": "interior", "color": "#eceae4", "material": "marble", "scale": [1, 1, 1]},
    "kitchen_counters": {"category": "interior", "color": "#3c4347", "material": "matte", "scale": [1, 1, 1]},
    "fireplace": {"category": "interior", "color": "#7b7872", "material": "stone", "scale": [1, 1, 1]},
    "staircase": {"category": "interior", "color": "#9b6f46", "material": "oak", "scale": [1, 1, 1]},
    "bed": {"category": "furniture", "color": "#d8cfc2", "material": "linen", "scale": [1, 1, 1]},
    "desk": {"category": "furniture", "color": "#6f4d32", "material": "walnut", "scale": [1, 1, 1]},
    "bookshelf": {"category": "furniture", "color": "#63432a", "material": "walnut", "scale": [1, 1, 1]},
    "rug": {"category": "decor", "color": "#c9bca7", "material": "fabric", "scale": [1, 1, 1]},
    "chandelier": {"category": "lighting", "color": "#cfa144", "material": "brass", "scale": [1, 1, 1]},
    "floor_lamp": {"category": "lighting", "color": "#d4a652", "material": "brass", "scale": [1, 1, 1]},
    "tv_console": {"category": "furniture", "color": "#3d332c", "material": "walnut", "scale": [1, 1, 1]},
    "indoor_plant": {"category": "decor", "color": "#3f7a49", "material": "foliage", "scale": [1, 1, 1]},
    "wall_art": {"category": "decor", "color": "#c87d4b", "material": "canvas", "scale": [1, 1, 1]},
    "bathtub": {"category": "interior", "color": "#f4f3ef", "material": "ceramic", "scale": [1, 1, 1]},
    "piano": {"category": "furniture", "color": "#1d1f24", "material": "lacquer", "scale": [1, 1, 1]},
    "sculpture": {"category": "decor", "color": "#d1c7b7", "material": "marble", "scale": [1, 1, 1]},
    "interior_wall": {"category": "architecture", "color": "#ede8df", "material": "plaster", "scale": [1, 1, 1]},
    "column": {"category": "architecture", "color": "#e9e4da", "material": "stone", "scale": [1, 1, 1]},
    "pool": {"category": "exterior", "color": "#33a8c7", "material": "water", "scale": [1, 1, 1]},
    "tree": {"category": "exterior", "color": "#3a6e3f", "material": "foliage", "scale": [1, 1, 1]},
    "pine_tree": {"category": "exterior", "color": "#2b5739", "material": "foliage", "scale": [1, 1, 1]},
    "patio_set": {"category": "exterior", "color": "#8b6342", "material": "teak", "scale": [1, 1, 1]},
    "car": {"category": "exterior", "color": "#364659", "material": "metal", "scale": [1, 1, 1]},
    "fountain": {"category": "exterior", "color": "#c7c2b8", "material": "stone", "scale": [1, 1, 1]},
    "gazebo": {"category": "exterior", "color": "#8b5f3c", "material": "cedar", "scale": [1, 1, 1]},
}


def _uid(prefix: str = "obj") -> str:
    return f"{prefix}_{uuid.uuid4().hex[:8]}"


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _make_object(
    name: str,
    mesh_type: str,
    position: list[float],
    rotation: list[float] | None = None,
    scale: list[float] | None = None,
    room: str = "exterior",
    color: str | None = None,
    material: str | None = None,
    category: str | None = None,
    glb_url: str | None = None,
    image_url: str | None = None,
    prompt: str | None = None,
    provider: str = "procedural",
    status: str = "ready",
    floor: int = 1,
) -> dict[str, Any]:
    defaults = CATALOG_DEFAULTS.get(
        mesh_type,
        {"category": "custom", "color": "#c9bca7", "material": "matte", "scale": [1, 1, 1]},
    )
    return {
        "id": _uid("obj"),
        "name": name,
        "mesh_type": mesh_type,
        "category": category or defaults["category"],
        "room": room,
        "floor": floor,
        "position": [round(float(v), 3) for v in position],
        "rotation": [round(float(v), 3) for v in (rotation or [0.0, 0.0, 0.0])],
        "scale": [round(float(v), 3) for v in (scale or list(defaults["scale"]))],
        "color": color or defaults["color"],
        "material": material or defaults["material"],
        "glb_url": glb_url,
        "image_url": image_url,
        "prompt": prompt,
        "provider": provider,
        "status": status,
    }


def build_house_preset(
    style: str = "modern_villa",
    stories: int | None = None,
    width: float | None = None,
    depth: float | None = None,
    roof_style: str | None = None,
    wall_material: str | None = None,
    furnished: bool = True,
) -> dict[str, Any]:
    """Generate a rich, architecturally coherent house with interior rooms & furnishings."""
    norm_style = style.lower().strip().replace(" ", "_").replace("-", "_")
    if "cabin" in norm_style or "timber" in norm_style or "chalet" in norm_style:
        norm_style = "cozy_cabin"
    elif "glass" in norm_style or "pavilion" in norm_style or "minimal" in norm_style:
        norm_style = "glass_pavilion"
    elif "colonial" in norm_style or "classic" in norm_style or "traditional" in norm_style or "brick" in norm_style:
        norm_style = "colonial_home"
    elif "loft" in norm_style or "studio" in norm_style or "industrial" in norm_style:
        norm_style = "studio_loft"
    elif "empty" in norm_style or "blank" in norm_style or "plot" in norm_style:
        norm_style = "empty_plot"
    else:
        norm_style = "modern_villa"

    presets: dict[str, dict[str, Any]] = {
        "modern_villa": {
            "stories": 2,
            "width": 14.0,
            "depth": 10.0,
            "wall_height": 3.3,
            "roof_style": "flat",
            "roof_color": "#2f343a",
            "wall_material": "stucco",
            "wall_color": "#f2ede4",
            "accent_color": "#a87449",
            "trim_color": "#2c3138",
            "floor_material": "oak",
            "has_porch": True,
            "has_balcony": True,
            "has_skylight": True,
            "glass_front": True,
        },
        "cozy_cabin": {
            "stories": 1,
            "width": 12.0,
            "depth": 9.0,
            "wall_height": 3.2,
            "roof_style": "gable",
            "roof_color": "#3d4642",
            "wall_material": "cedar",
            "wall_color": "#9c6239",
            "accent_color": "#6f4a2e",
            "trim_color": "#453326",
            "floor_material": "pine",
            "has_porch": True,
            "has_balcony": False,
            "has_skylight": False,
            "glass_front": False,
        },
        "glass_pavilion": {
            "stories": 1,
            "width": 15.0,
            "depth": 10.0,
            "wall_height": 3.6,
            "roof_style": "flat",
            "roof_color": "#262a2f",
            "wall_material": "concrete",
            "wall_color": "#cbc7bf",
            "accent_color": "#7b624b",
            "trim_color": "#1e2226",
            "floor_material": "travertine",
            "has_porch": True,
            "has_balcony": False,
            "has_skylight": True,
            "glass_front": True,
        },
        "colonial_home": {
            "stories": 2,
            "width": 14.0,
            "depth": 10.0,
            "wall_height": 3.2,
            "roof_style": "hip",
            "roof_color": "#393f47",
            "wall_material": "brick",
            "wall_color": "#9e4b3a",
            "accent_color": "#f5f2eb",
            "trim_color": "#f4f1ea",
            "floor_material": "walnut",
            "has_porch": True,
            "has_balcony": False,
            "has_skylight": False,
            "glass_front": False,
        },
        "studio_loft": {
            "stories": 1,
            "width": 12.0,
            "depth": 9.5,
            "wall_height": 3.8,
            "roof_style": "shed",
            "roof_color": "#343940",
            "wall_material": "brick",
            "wall_color": "#a85644",
            "accent_color": "#3c4147",
            "trim_color": "#24282e",
            "floor_material": "concrete",
            "has_porch": False,
            "has_balcony": False,
            "has_skylight": True,
            "glass_front": True,
        },
        "empty_plot": {
            "stories": 0,
            "width": 12.0,
            "depth": 9.0,
            "wall_height": 3.2,
            "roof_style": "flat",
            "roof_color": "#32373d",
            "wall_material": "stucco",
            "wall_color": "#f2ede4",
            "accent_color": "#a87449",
            "trim_color": "#2c3138",
            "floor_material": "oak",
            "has_porch": False,
            "has_balcony": False,
            "has_skylight": False,
            "glass_front": False,
        },
    }

    cfg = copy.deepcopy(presets[norm_style])
    cfg["style"] = norm_style
    if stories is not None:
        cfg["stories"] = max(0, min(3, int(stories)))
    if width is not None:
        cfg["width"] = max(6.0, min(24.0, float(width)))
    if depth is not None:
        cfg["depth"] = max(6.0, min(20.0, float(depth)))
    if roof_style:
        rs = roof_style.lower().strip()
        if rs in ("flat", "gable", "hip", "shed", "pitched"):
            cfg["roof_style"] = "gable" if rs == "pitched" else rs
    if wall_material:
        wm = wall_material.lower().strip()
        if wm in WALL_MATERIALS:
            cfg["wall_material"] = wm
            cfg["wall_color"] = WALL_MATERIALS[wm]["color"]

    w = cfg["width"]
    d = cfg["depth"]
    h = cfg["wall_height"]
    st = cfg["stories"]

    rooms: list[dict[str, Any]] = []
    objects: list[dict[str, Any]] = []

    if st >= 1:
        # Ground floor architectural room layout
        rooms.extend(
            [
                {
                    "id": _uid("room"),
                    "name": "Living Room",
                    "room_type": "living_room",
                    "floor": 1,
                    "x": -w * 0.24,
                    "z": d * 0.04,
                    "width": w * 0.48,
                    "depth": d * 0.88,
                    "floor_material": cfg["floor_material"],
                    "wall_color": "#f4efe6",
                    "ceiling_light": True,
                },
                {
                    "id": _uid("room"),
                    "name": "Kitchen & Dining",
                    "room_type": "kitchen",
                    "floor": 1,
                    "x": w * 0.24,
                    "z": -d * 0.14,
                    "width": w * 0.48,
                    "depth": d * 0.56,
                    "floor_material": "tile",
                    "wall_color": "#f1ece3",
                    "ceiling_light": True,
                },
                {
                    "id": _uid("room"),
                    "name": "Dining Alcove",
                    "room_type": "dining_room",
                    "floor": 1,
                    "x": w * 0.24,
                    "z": d * 0.28,
                    "width": w * 0.48,
                    "depth": d * 0.34,
                    "floor_material": cfg["floor_material"],
                    "wall_color": "#f4efe6",
                    "ceiling_light": True,
                },
            ]
        )

        if st >= 2:
            rooms.extend(
                [
                    {
                        "id": _uid("room"),
                        "name": "Master Bedroom",
                        "room_type": "bedroom",
                        "floor": 2,
                        "x": -w * 0.23,
                        "z": 0.0,
                        "width": w * 0.50,
                        "depth": d * 0.90,
                        "floor_material": "oak",
                        "wall_color": "#efe9df",
                        "ceiling_light": True,
                    },
                    {
                        "id": _uid("room"),
                        "name": "Architect Studio",
                        "room_type": "office",
                        "floor": 2,
                        "x": w * 0.24,
                        "z": -d * 0.12,
                        "width": w * 0.46,
                        "depth": d * 0.52,
                        "floor_material": "oak",
                        "wall_color": "#ede8df",
                        "ceiling_light": True,
                    },
                    {
                        "id": _uid("room"),
                        "name": "Spa Bath",
                        "room_type": "bathroom",
                        "floor": 2,
                        "x": w * 0.24,
                        "z": d * 0.28,
                        "width": w * 0.46,
                        "depth": d * 0.34,
                        "floor_material": "marble",
                        "wall_color": "#f3f1ec",
                        "ceiling_light": True,
                    },
                ]
            )

        if furnished:
            # Ground floor interior architecture & curated furnishings
            objects.extend(
                [
                    _make_object(
                        "Woven Area Rug",
                        "rug",
                        [-w * 0.24, 0.02, d * 0.08],
                        scale=[1.15, 1.0, 1.1],
                        room="living_room",
                        floor=1,
                    ),
                    _make_object(
                        "Sectional Sofa",
                        "sectional_sofa",
                        [-w * 0.24, 0.0, d * 0.2],
                        rotation=[0, math.pi, 0],
                        room="living_room",
                        color="#4a5f58" if norm_style != "cozy_cabin" else "#8f5438",
                        floor=1,
                    ),
                    _make_object(
                        "Walnut Coffee Table",
                        "coffee_table",
                        [-w * 0.24, 0.0, d * 0.02],
                        room="living_room",
                        floor=1,
                    ),
                    _make_object(
                        "Accent Lounge Chair",
                        "armchair",
                        [-w * 0.08, 0.0, -d * 0.06],
                        rotation=[0, -math.pi * 0.72, 0],
                        room="living_room",
                        floor=1,
                    ),
                    _make_object(
                        "Architectural Hearth Fireplace",
                        "fireplace",
                        [-w * 0.46, 0.0, 0.0],
                        rotation=[0, math.pi / 2, 0],
                        room="living_room",
                        floor=1,
                    ),
                    _make_object(
                        "Media Console & Display",
                        "tv_console",
                        [-w * 0.24, 0.0, -d * 0.38],
                        room="living_room",
                        floor=1,
                    ),
                    _make_object(
                        "Brass Floor Lamp",
                        "floor_lamp",
                        [-w * 0.41, 0.0, d * 0.3],
                        room="living_room",
                        floor=1,
                    ),
                    _make_object(
                        "Fiddle Leaf Fig",
                        "indoor_plant",
                        [-w * 0.06, 0.0, -d * 0.36],
                        room="living_room",
                        floor=1,
                    ),
                    _make_object(
                        "Kitchen Cabinetry & Range",
                        "kitchen_counters",
                        [w * 0.25, 0.0, -d * 0.41],
                        room="kitchen",
                        floor=1,
                    ),
                    _make_object(
                        "Marble Kitchen Island",
                        "kitchen_island",
                        [w * 0.24, 0.0, -d * 0.14],
                        room="kitchen",
                        floor=1,
                    ),
                    _make_object(
                        "Oak Dining Table",
                        "dining_table",
                        [w * 0.24, 0.0, d * 0.24],
                        room="dining_room",
                        floor=1,
                    ),
                    _make_object(
                        "Brass Chandelier",
                        "chandelier",
                        [w * 0.24, h - 0.15, d * 0.24],
                        room="dining_room",
                        floor=1,
                    ),
                ]
            )

            if st >= 2:
                y2 = h + 0.18
                objects.extend(
                    [
                        _make_object(
                            "Floating Timber Staircase",
                            "staircase",
                            [0.15, 0.0, -d * 0.22],
                            rotation=[0, 0, 0],
                            room="hallway",
                            floor=1,
                        ),
                        _make_object(
                            "Platform King Bed",
                            "bed",
                            [-w * 0.25, y2, -d * 0.12],
                            room="bedroom",
                            floor=2,
                        ),
                        _make_object(
                            "Bedroom Rug",
                            "rug",
                            [-w * 0.25, y2 + 0.02, -d * 0.05],
                            scale=[1.0, 1.0, 0.95],
                            color="#d6cab8",
                            room="bedroom",
                            floor=2,
                        ),
                        _make_object(
                            "Master Floor Lamp",
                            "floor_lamp",
                            [-w * 0.41, y2, -d * 0.32],
                            room="bedroom",
                            floor=2,
                        ),
                        _make_object(
                            "Architect Desk",
                            "desk",
                            [w * 0.25, y2, -d * 0.2],
                            rotation=[0, math.pi, 0],
                            room="office",
                            floor=2,
                        ),
                        _make_object(
                            "Walnut Bookshelf",
                            "bookshelf",
                            [w * 0.44, y2, -d * 0.16],
                            rotation=[0, -math.pi / 2, 0],
                            room="office",
                            floor=2,
                        ),
                        _make_object(
                            "Soaking Bathtub",
                            "bathtub",
                            [w * 0.26, y2, d * 0.28],
                            room="bathroom",
                            floor=2,
                        ),
                    ]
                )

            # Exterior landscaping & lifestyle architecture
            if norm_style in ("modern_villa", "glass_pavilion"):
                objects.append(
                    _make_object(
                        "Infinity Pool",
                        "pool",
                        [w * 0.08, 0.0, -d * 0.85],
                        scale=[1.1, 1.0, 1.0],
                        room="exterior",
                        floor=1,
                    )
                )
                objects.append(
                    _make_object(
                        "Teak Patio Lounge",
                        "patio_set",
                        [-w * 0.36, 0.0, -d * 0.78],
                        room="exterior",
                        floor=1,
                    )
                )

            tree_type = "pine_tree" if norm_style == "cozy_cabin" else "tree"
            objects.extend(
                [
                    _make_object(
                        "Garden Tree West",
                        tree_type,
                        [-w * 0.72, 0.0, d * 0.32],
                        scale=[1.15, 1.2, 1.15],
                        room="exterior",
                        floor=1,
                    ),
                    _make_object(
                        "Garden Tree East",
                        tree_type,
                        [w * 0.74, 0.0, -d * 0.22],
                        scale=[1.0, 1.05, 1.0],
                        room="exterior",
                        floor=1,
                    ),
                    _make_object(
                        "Backyard Tree",
                        tree_type,
                        [-w * 0.68, 0.0, -d * 0.72],
                        scale=[1.25, 1.3, 1.25],
                        room="exterior",
                        floor=1,
                    ),
                ]
            )

    return {
        "version": 1,
        "title": f"VoiceArchitect — {norm_style.replace('_', ' ').title()}",
        "updated_at": _now_iso(),
        "house": cfg,
        "rooms": rooms,
        "objects": objects,
        "environment": {
            "time_of_day": "golden_hour" if norm_style in ("modern_villa", "cozy_cabin") else "noon",
            "show_grid": True,
        },
        "camera": {
            "mode": "exterior",
            "active_room": None,
        },
        "jobs": [],
        "activity_log": [
            {
                "id": _uid("log"),
                "ts": _now_iso(),
                "source": "system",
                "text": f"Built {norm_style.replace('_', ' ')} ({st} story, {w:.0f}m × {d:.0f}m) with {len(rooms)} rooms and {len(objects)} 3D meshes.",
            }
        ],
    }


class SceneManager:
    """Manages persistent architectural scene state, undo history, and voice command execution."""

    def __init__(self) -> None:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        self.history: list[dict[str, Any]] = []
        self.scene: dict[str, Any] = self._load_or_init()

    def _load_or_init(self) -> dict[str, Any]:
        if SCENE_FILE.exists():
            try:
                data = json.loads(SCENE_FILE.read_text(encoding="utf-8"))
                if isinstance(data, dict) and "house" in data and "objects" in data:
                    data.setdefault("jobs", [])
                    data.setdefault("activity_log", [])
                    return data
            except Exception:
                pass
        scene = build_house_preset("modern_villa")
        self._save(scene)
        return scene

    def _save(self, scene: dict[str, Any] | None = None) -> None:
        target = scene or self.scene
        target["updated_at"] = _now_iso()
        SCENE_FILE.write_text(json.dumps(target, indent=2), encoding="utf-8")

    def _snapshot(self) -> None:
        self.history.append(copy.deepcopy(self.scene))
        if len(self.history) > 25:
            self.history.pop(0)

    def log_event(self, text: str, source: str = "voice") -> None:
        self.scene.setdefault("activity_log", []).append(
            {"id": _uid("log"), "ts": _now_iso(), "source": source, "text": text}
        )
        self.scene["activity_log"] = self.scene["activity_log"][-40:]

    def get_scene(self) -> dict[str, Any]:
        return self.scene

    def undo(self) -> dict[str, Any]:
        if not self.history:
            return {"ok": False, "message": "Nothing to undo.", "scene": self.scene}
        self.scene = self.history.pop()
        self.log_event("Undid last architectural edit.", source="system")
        self._save()
        return {"ok": True, "message": "Reverted to previous scene state.", "scene": self.scene}

    def reset_house(
        self,
        style: str = "modern_villa",
        stories: int | None = None,
        width: float | None = None,
        depth: float | None = None,
        roof_style: str | None = None,
        wall_material: str | None = None,
        furnished: bool = True,
        source: str = "voice",
    ) -> dict[str, Any]:
        self._snapshot()
        self.scene = build_house_preset(
            style=style,
            stories=stories,
            width=width,
            depth=depth,
            roof_style=roof_style,
            wall_material=wall_material,
            furnished=furnished,
        )
        h = self.scene["house"]
        msg = (
            f"Built {h['style'].replace('_', ' ')} "
            f"({h['stories']} story, {h['width']:.0f}m × {h['depth']:.0f}m, "
            f"{h['roof_style']} roof, {h['wall_material']} walls)."
        )
        self.log_event(msg, source=source)
        self._save()
        return {"ok": True, "message": msg, "scene": self.scene}

    def update_house(self, patch: dict[str, Any], source: str = "ui") -> dict[str, Any]:
        self._snapshot()
        house = self.scene["house"]
        for k, v in patch.items():
            if v is not None:
                house[k] = v
        if "wall_material" in patch and patch["wall_material"] in WALL_MATERIALS and "wall_color" not in patch:
            house["wall_color"] = WALL_MATERIALS[patch["wall_material"]]["color"]
        if house.get("stories", 1) >= 2:
            # Ensure a staircase exists if upgraded to 2+ stories
            has_stairs = any(o["mesh_type"] == "staircase" for o in self.scene["objects"])
            if not has_stairs:
                self.scene["objects"].append(
                    _make_object(
                        "Floating Timber Staircase",
                        "staircase",
                        [0.15, 0.0, -house["depth"] * 0.22],
                        room="hallway",
                        floor=1,
                    )
                )
        msg = "Updated house architecture."
        self.log_event(msg, source=source)
        self._save()
        return {"ok": True, "message": msg, "scene": self.scene}

    def _room_center(self, room_hint: str | None, floor: int = 1) -> tuple[list[float], str, int]:
        house = self.scene["house"]
        wh = float(house.get("wall_height", 3.3))
        if room_hint:
            hint = room_hint.lower().replace(" ", "_")
            if hint in ("exterior", "yard", "garden", "backyard", "outside", "frontyard", "patio"):
                z = -house["depth"] * 0.85 if "back" in hint else house["depth"] * 0.82
                return [0.0, 0.0, z], "exterior", 1
            for r in self.scene.get("rooms", []):
                if hint in r["room_type"].lower() or hint in r["name"].lower().replace(" ", "_"):
                    # Offset slightly to avoid exact overlap with existing items in same room
                    same = [o for o in self.scene["objects"] if o.get("room") == r["room_type"]]
                    angle = len(same) * 1.15
                    rad = min(r["width"], r["depth"]) * 0.16
                    ox = r["x"] + math.cos(angle) * rad
                    oz = r["z"] + math.sin(angle) * rad
                    oy = 0.0 if r["floor"] <= 1 else (r["floor"] - 1) * (wh + 0.18)
                    return [round(ox, 2), round(oy, 2), round(oz, 2)], r["room_type"], r["floor"]
        # Default inside living room or center of house
        y = 0.0 if floor <= 1 else (floor - 1) * (wh + 0.18)
        same = [o for o in self.scene["objects"] if o.get("floor", 1) == floor]
        angle = len(same) * 1.1
        return [round(math.cos(angle) * 1.8, 2), round(y, 2), round(math.sin(angle) * 1.4, 2)], "living_room", floor

    def add_room(
        self,
        room_type: str,
        floor: int = 1,
        width: float = 5.0,
        depth: float = 4.5,
        x: float | None = None,
        z: float | None = None,
        source: str = "voice",
    ) -> dict[str, Any]:
        self._snapshot()
        house = self.scene["house"]
        if house["stories"] < floor:
            house["stories"] = floor
        w, d = float(house["width"]), float(house["depth"])
        existing_on_floor = [r for r in self.scene["rooms"] if r.get("floor") == floor]
        if x is None:
            x = -w * 0.22 if len(existing_on_floor) % 2 == 0 else w * 0.22
        if z is None:
            z = -d * 0.18 if (len(existing_on_floor) // 2) % 2 == 0 else d * 0.22

        rt = room_type.lower().strip().replace(" ", "_")
        pretty = rt.replace("_", " ").title()
        floor_mat = "tile" if rt in ("kitchen", "bathroom") else "oak"
        room = {
            "id": _uid("room"),
            "name": pretty,
            "room_type": rt,
            "floor": floor,
            "x": round(float(x), 2),
            "z": round(float(z), 2),
            "width": round(min(float(width), w * 0.55), 2),
            "depth": round(min(float(depth), d * 0.55), 2),
            "floor_material": floor_mat,
            "wall_color": "#f3eee5",
            "ceiling_light": True,
        }
        self.scene["rooms"].append(room)

        # Auto-furnish signature centerpiece so the new room immediately feels alive
        wh = float(house.get("wall_height", 3.3))
        y = 0.0 if floor <= 1 else (floor - 1) * (wh + 0.18)
        starter_map = {
            "living_room": ("Sectional Sofa", "sectional_sofa"),
            "bedroom": ("Platform Bed", "bed"),
            "kitchen": ("Marble Kitchen Island", "kitchen_island"),
            "dining_room": ("Oak Dining Table", "dining_table"),
            "office": ("Architect Desk", "desk"),
            "bathroom": ("Soaking Bathtub", "bathtub"),
        }
        if rt in starter_map:
            sname, smesh = starter_map[rt]
            self.scene["objects"].append(
                _make_object(sname, smesh, [room["x"], y, room["z"]], room=rt, floor=floor)
            )

        self.scene["camera"]["mode"] = "dollhouse"
        msg = f"Added {pretty} on floor {floor} ({room['width']}m × {room['depth']}m)."
        self.log_event(msg, source=source)
        self._save()
        return {"ok": True, "message": msg, "room": room, "scene": self.scene}

    def add_object(
        self,
        name: str,
        mesh_type: str,
        position: list[float] | None = None,
        rotation: list[float] | None = None,
        scale: list[float] | None = None,
        room: str | None = None,
        color: str | None = None,
        material: str | None = None,
        glb_url: str | None = None,
        image_url: str | None = None,
        prompt: str | None = None,
        provider: str = "procedural",
        status: str = "ready",
        floor: int | None = None,
        source: str = "voice",
    ) -> dict[str, Any]:
        self._snapshot()
        is_exterior = mesh_type in ("pool", "tree", "pine_tree", "patio_set", "car", "fountain", "gazebo")
        target_room = room or ("exterior" if is_exterior else "living_room")
        auto_pos, resolved_room, resolved_floor = self._room_center(target_room, floor or 1)
        final_pos = list(position) if position is not None else auto_pos
        if mesh_type == "chandelier" and position is None:
            wh = float(self.scene["house"].get("wall_height", 3.3))
            final_pos[1] = resolved_floor * wh - 0.15

        obj = _make_object(
            name=name,
            mesh_type=mesh_type,
            position=final_pos,
            rotation=rotation,
            scale=scale,
            room=resolved_room,
            color=color,
            material=material,
            glb_url=glb_url,
            image_url=image_url,
            prompt=prompt,
            provider=provider,
            status=status,
            floor=floor or resolved_floor,
        )
        self.scene["objects"].append(obj)
        msg = f"Placed {obj['name']} in {resolved_room.replace('_', ' ')}."
        self.log_event(msg, source=source)
        self._save()
        return {"ok": True, "message": msg, "object": obj, "scene": self.scene}

    def update_object(
        self,
        object_id: str,
        patch: dict[str, Any],
        source: str = "ui",
        record_history: bool = True,
    ) -> dict[str, Any]:
        target = self._find_object(object_id)
        if not target:
            return {"ok": False, "message": f"Object '{object_id}' not found.", "scene": self.scene}
        if record_history:
            self._snapshot()
        for k, v in patch.items():
            if v is not None and k in (
                "name",
                "position",
                "rotation",
                "scale",
                "color",
                "material",
                "room",
                "floor",
                "glb_url",
                "image_url",
                "provider",
                "status",
                "mesh_type",
            ):
                target[k] = v
        self._save()
        return {"ok": True, "message": f"Updated {target['name']}.", "object": target, "scene": self.scene}

    def delete_object(self, object_id: str, source: str = "ui") -> dict[str, Any]:
        target = self._find_object(object_id)
        if not target:
            return {"ok": False, "message": f"Object '{object_id}' not found.", "scene": self.scene}
        self._snapshot()
        self.scene["objects"] = [o for o in self.scene["objects"] if o["id"] != target["id"]]
        msg = f"Removed {target['name']}."
        self.log_event(msg, source=source)
        self._save()
        return {"ok": True, "message": msg, "scene": self.scene}

    def _find_object(self, id_or_name: str) -> dict[str, Any] | None:
        key = id_or_name.strip().lower()
        for o in self.scene["objects"]:
            if o["id"].lower() == key:
                return o
        for o in reversed(self.scene["objects"]):
            if key in o["name"].lower() or key in o["mesh_type"].lower().replace("_", " "):
                return o
        return None

    def set_camera(self, mode: str, active_room: str | None = None, source: str = "voice") -> dict[str, Any]:
        norm = mode.lower().strip().replace(" ", "_")
        if norm in ("cutaway", "inside", "dollhouse", "interior_cutaway", "floorplan"):
            norm = "dollhouse"
        elif norm in ("walkthrough", "first_person", "interior", "walk"):
            norm = "interior"
        elif norm in ("top", "blueprint", "plan", "top_blueprint", "overhead"):
            norm = "blueprint"
        else:
            norm = "exterior"
        self.scene["camera"] = {"mode": norm, "active_room": active_room}
        msg = f"Switched camera to {norm.replace('_', ' ')} view."
        self.log_event(msg, source=source)
        self._save()
        return {"ok": True, "message": msg, "scene": self.scene}

    def set_environment(self, time_of_day: str, source: str = "voice") -> dict[str, Any]:
        norm = time_of_day.lower().strip().replace(" ", "_")
        aliases = {
            "sunset": "golden_hour",
            "golden": "golden_hour",
            "golden_hour": "golden_hour",
            "morning": "morning",
            "sunrise": "morning",
            "day": "noon",
            "noon": "noon",
            "afternoon": "noon",
            "twilight": "twilight",
            "dusk": "twilight",
            "night": "night",
            "evening": "night",
        }
        resolved = aliases.get(norm, "golden_hour")
        self.scene["environment"]["time_of_day"] = resolved
        msg = f"Lighting set to {resolved.replace('_', ' ')}."
        self.log_event(msg, source=source)
        self._save()
        return {"ok": True, "message": msg, "scene": self.scene}

    def upsert_job(self, job: dict[str, Any]) -> None:
        jobs = self.scene.setdefault("jobs", [])
        for i, existing in enumerate(jobs):
            if existing["id"] == job["id"]:
                jobs[i] = job
                break
        else:
            jobs.insert(0, job)
        self.scene["jobs"] = jobs[:15]
        self._save()

    def summary(self) -> str:
        h = self.scene["house"]
        rooms = self.scene.get("rooms", [])
        objs = self.scene.get("objects", [])
        lines = [
            f"House: {h['style'].replace('_', ' ').title()} | {h['stories']} stories | "
            f"{h['width']}m × {h['depth']}m | Roof: {h['roof_style']} | Walls: {h['wall_material']}",
            f"Camera: {self.scene['camera']['mode']} | Lighting: {self.scene['environment']['time_of_day']}",
            f"Rooms ({len(rooms)}): " + (", ".join(f"{r['name']} (F{r['floor']})" for r in rooms) or "none"),
            f"3D Objects ({len(objs)}):",
        ]
        for o in objs:
            tag = f" [GLB:{o['provider']}]" if o.get("glb_url") else ""
            lines.append(
                f"  - {o['name']} (id={o['id']}, type={o['mesh_type']}, room={o['room']}, "
                f"pos={o['position']}){tag}"
            )
        return "\n".join(lines)

    # ------------------------------------------------------------------ voice NLP

    def _extract_color(self, text: str) -> str | None:
        for name, hex_code in COLOR_MAP.items():
            if re.search(rf"\b{re.escape(name)}\b", text):
                return hex_code
        return None

    def _extract_room(self, text: str) -> str | None:
        room_patterns = [
            ("living_room", r"\bliving\s*room\b|\blounge\b"),
            ("kitchen", r"\bkitchen\b"),
            ("dining_room", r"\bdining\s*room\b|\bdining\b"),
            ("bedroom", r"\bbed\s*room\b|\bmaster\b"),
            ("office", r"\boffice\b|\bstudy\b|\bstudio\b"),
            ("bathroom", r"\bbath\s*room\b|\bspa\b"),
            ("exterior", r"\bback\s*yard\b|\bfront\s*yard\b|\byard\b|\bgarden\b|\boutside\b|\bpatio\b|\bexterior\b"),
        ]
        for key, pat in room_patterns:
            if re.search(pat, text):
                return key
        return None

    def interpret_voice_command(self, raw_command: str, source: str = "voice") -> dict[str, Any]:
        """Parse natural spoken dictation into scene actions or AI 3D mesh generation intents."""
        cmd = raw_command.strip()
        low = cmd.lower()
        if not cmd:
            return {"ok": False, "message": "Empty voice command.", "scene": self.scene}

        # 1. Undo
        if re.search(r"\b(undo|revert|go back)\b", low):
            return self.undo()

        # 2. Custom AI 3D Mesh generation trigger (ElevenLabs Image -> 3D Mesh)
        gen_match = re.search(
            r"(?:generate|create|sculpt|make|synthesize)\s+(?:a\s+|an\s+)?(?:custom\s+)?(?:3d\s+)?(?:mesh|model|object|asset|sculpture|statue|piece)\s+(?:of\s+)?(.+)",
            low,
        )
        if gen_match or ("elevenlabs" in low and ("3d" in low or "mesh" in low or "image" in low)):
            prompt_text = gen_match.group(1).strip() if gen_match else cmd
            room = self._extract_room(low) or "living_room"
            # Strip trailing "in the living room" from prompt for cleaner image generation
            clean_prompt = re.sub(
                r"\s+(?:in|inside|for|into|on)\s+the\s+(?:living\s*room|kitchen|bedroom|dining\s*room|office|bathroom|backyard|yard|garden).*$",
                "",
                prompt_text,
            ).strip()
            return {
                "ok": True,
                "action": "generate_mesh",
                "prompt": clean_prompt or cmd,
                "room": room,
                "message": f"Starting ElevenLabs Image → 3D Mesh pipeline for '{clean_prompt or cmd}'...",
                "scene": self.scene,
            }

        # 3. Build / rebuild whole house
        if re.search(r"\b(build|create|design|start|make|generate)\b.*\b(house|home|villa|cabin|pavilion|loft|mansion|plot)\b", low):
            style = "modern_villa"
            if any(w in low for w in ("cabin", "timber", "chalet", "log", "wooden")):
                style = "cozy_cabin"
            elif any(w in low for w in ("glass", "pavilion", "minimalist")):
                style = "glass_pavilion"
            elif any(w in low for w in ("colonial", "brick", "traditional", "classic")):
                style = "colonial_home"
            elif any(w in low for w in ("loft", "studio", "industrial")):
                style = "studio_loft"
            elif any(w in low for w in ("empty", "blank", "clear", "plot")):
                style = "empty_plot"

            stories = None
            if re.search(r"\b(two|2)\s*[-]?\s*(story|stories|floor|floors|level)\b", low):
                stories = 2
            elif re.search(r"\b(three|3)\s*[-]?\s*(story|stories|floor|floors|level)\b", low):
                stories = 3
            elif re.search(r"\b(one|1|single)\s*[-]?\s*(story|floor|level)\b", low):
                stories = 1

            roof = None
            for rs in ("flat", "gable", "pitched", "hip", "shed"):
                if rs in low:
                    roof = rs
                    break

            wall_mat = None
            for wm in WALL_MATERIALS:
                if wm in low:
                    wall_mat = wm
                    break

            furnished = "empty" not in low and "unfurnished" not in low
            return self.reset_house(
                style=style,
                stories=stories,
                roof_style=roof,
                wall_material=wall_mat,
                furnished=furnished,
                source=source,
            )

        # 4. Camera / view switching
        if re.search(r"\b(cutaway|dollhouse|cut\s*away|open\s*roof|show\s*inside|interior\s*view|inside\s*architecture)\b", low):
            return self.set_camera("dollhouse", source=source)
        if re.search(r"\b(walkthrough|walk\s*inside|first\s*person|go\s*inside|step\s*inside|enter\s*the\s*house)\b", low):
            return self.set_camera("interior", active_room=self._extract_room(low), source=source)
        if re.search(r"\b(blueprint|top\s*view|floor\s*plan|overhead)\b", low):
            return self.set_camera("blueprint", source=source)
        if re.search(r"\b(exterior\s*view|outside\s*view|close\s*roof|orbit\s*view|full\s*house)\b", low):
            return self.set_camera("exterior", source=source)

        # 5. Lighting / environment
        if re.search(r"\b(sunset|golden\s*hour|night|twilight|dusk|morning|sunrise|noon|daylight|lighting)\b", low):
            for tod in ("golden_hour", "sunset", "night", "twilight", "dusk", "morning", "sunrise", "noon", "day"):
                if tod.replace("_", " ") in low or tod in low:
                    return self.set_environment(tod, source=source)

        # 6. House architecture modifications (stories, roof, walls, porch, balcony, skylight, size)
        if re.search(r"\b(roof|second\s*floor|third\s*floor|another\s*floor|balcony|porch|skylight|walls?|exterior|wider|bigger|larger|glass\s*facade)\b", low) and not re.search(
            r"\b(sofa|chair|table|bed|lamp|pool|tree|fireplace|piano|island|bookshelf|rug|desk|bathtub|art|painting)\b",
            low,
        ):
            patch: dict[str, Any] = {}
            h = self.scene["house"]
            if "second floor" in low or "2nd floor" in low or "add a floor" in low or "another floor" in low:
                patch["stories"] = max(2, h["stories"] + 1) if "another" in low else 2
            elif "third floor" in low or "3rd floor" in low:
                patch["stories"] = 3
            elif "single story" in low or "one story" in low:
                patch["stories"] = 1

            for rs in ("flat", "gable", "pitched", "hip", "shed"):
                if rs in low and "roof" in low:
                    patch["roof_style"] = "gable" if rs == "pitched" else rs
            if "roof" in low:
                c = self._extract_color(low)
                if c:
                    patch["roof_color"] = c

            for wm in WALL_MATERIALS:
                if wm in low and ("wall" in low or "exterior" in low or "house" in low or "facade" in low or "make" in low):
                    patch["wall_material"] = wm
                    patch["wall_color"] = WALL_MATERIALS[wm]["color"]
            if ("wall" in low or "exterior" in low) and "wall_material" not in patch:
                c = self._extract_color(low)
                if c:
                    patch["wall_color"] = c

            if "balcony" in low:
                patch["has_balcony"] = "remove" not in low and "no " not in low
            if "porch" in low:
                patch["has_porch"] = "remove" not in low and "no " not in low
            if "skylight" in low:
                patch["has_skylight"] = "remove" not in low and "no " not in low
            if "glass facade" in low or "glass wall" in low:
                patch["glass_front"] = "remove" not in low
            if "wider" in low or "bigger" in low or "larger" in low:
                patch["width"] = min(22.0, h["width"] + 2.0)
                patch["depth"] = min(18.0, h["depth"] + 1.5)

            if patch:
                return self.update_house(patch, source=source)

        # 7. Delete / remove objects
        if re.search(r"\b(delete|remove|clear)\b", low):
            if "last" in low and self.scene["objects"]:
                return self.delete_object(self.scene["objects"][-1]["id"], source=source)
            for obj in reversed(self.scene["objects"]):
                if obj["name"].lower() in low or obj["mesh_type"].replace("_", " ") in low:
                    return self.delete_object(obj["id"], source=source)

        # 8. Modify existing object (move / rotate / scale / recolor)
        if re.search(r"\b(move|shift|rotate|turn|spin|scale|resize|bigger|smaller|recolor|paint|change\s+the)\b", low):
            for obj in reversed(self.scene["objects"]):
                mword = obj["mesh_type"].replace("_", " ")
                if obj["name"].lower() in low or mword in low or any(w in low for w in obj["name"].lower().split() if len(w) > 3):
                    patch = {}
                    pos = list(obj["position"])
                    rot = list(obj["rotation"])
                    scl = list(obj["scale"])
                    if "left" in low:
                        pos[0] -= 1.2
                        patch["position"] = pos
                    elif "right" in low:
                        pos[0] += 1.2
                        patch["position"] = pos
                    elif "forward" in low or "front" in low:
                        pos[2] += 1.2
                        patch["position"] = pos
                    elif "back" in low:
                        pos[2] -= 1.2
                        patch["position"] = pos
                    if "rotate" in low or "turn" in low or "spin" in low:
                        rot[1] += math.pi / 4
                        patch["rotation"] = rot
                    if "bigger" in low or "larger" in low:
                        patch["scale"] = [round(s * 1.25, 2) for s in scl]
                    elif "smaller" in low:
                        patch["scale"] = [round(s * 0.8, 2) for s in scl]
                    c = self._extract_color(low)
                    if c:
                        patch["color"] = c
                    if patch:
                        res = self.update_object(obj["id"], patch, source=source)
                        self.log_event(f"Modified {obj['name']} via voice: {cmd}", source=source)
                        self._save()
                        return res

        # 9. Add architectural room
        room_add = re.search(
            r"\b(?:add|build|create)\b.*\b(living\s*room|kitchen|bed\s*room|bath\s*room|dining\s*room|office|study|studio)\b",
            low,
        )
        if room_add and not re.search(
            r"\b(to|in|into|inside)\s+the\s+(living\s*room|kitchen|bed\s*room|bath\s*room|dining\s*room|office|study|studio)\b",
            low,
        ):
            rtype = room_add.group(1)
            floor = 2 if ("second" in low or "upstairs" in low or "2nd" in low) else 1
            return self.add_room(rtype, floor=floor, source=source)

        # 10. Add catalog 3D architectural / interior / exterior object
        item_patterns: list[tuple[str, str, str]] = [
            ("sectional_sofa", "Sectional Sofa", r"\bsectional\b"),
            ("sofa", "Modern Sofa", r"\bsofa\b|\bcouch\b"),
            ("armchair", "Lounge Armchair", r"\barm\s*chair\b|\blounge\s*chair\b|\bchair\b"),
            ("coffee_table", "Coffee Table", r"\bcoffee\s*table\b"),
            ("dining_table", "Dining Table", r"\bdining\s*table\b|\btable\b"),
            ("kitchen_island", "Kitchen Island", r"\bkitchen\s*island\b|\bisland\b"),
            ("kitchen_counters", "Kitchen Cabinetry", r"\bkitchen\s*cabinet|\bcounter\b|\bkitchen\s*set\b"),
            ("fireplace", "Architectural Fireplace", r"\bfire\s*place\b|\bhearth\b"),
            ("staircase", "Timber Staircase", r"\bstair\s*case\b|\bstairs\b"),
            ("bed", "Platform Bed", r"\bking\s*bed\b|\bqueen\s*bed\b|\bbed\b"),
            ("desk", "Architect Desk", r"\bdesk\b|\bwork\s*station\b"),
            ("bookshelf", "Bookshelf", r"\bbook\s*shelf\b|\bbook\s*case\b|\bshelves\b"),
            ("rug", "Woven Rug", r"\brug\b|\bcarpet\b"),
            ("chandelier", "Chandelier", r"\bchandelier\b|\bpendant\s*light\b"),
            ("floor_lamp", "Floor Lamp", r"\blamp\b|\blight\b"),
            ("tv_console", "Media Console", r"\btv\b|\btelevision\b|\bmedia\s*console\b"),
            ("indoor_plant", "Indoor Plant", r"\bplant\b|\bfiddle\b|\bbonsai\b|\bmonstera\b"),
            ("wall_art", "Framed Wall Art", r"\bpainting\b|\bwall\s*art\b|\bartwork\b"),
            ("bathtub", "Soaking Bathtub", r"\bbath\s*tub\b|\btub\b"),
            ("piano", "Grand Piano", r"\bpiano\b"),
            ("sculpture", "Modern Sculpture", r"\bsculpture\b|\bstatue\b|\bvase\b"),
            ("interior_wall", "Interior Partition Wall", r"\bpartition\b|\binterior\s*wall\b|\bdivider\b"),
            ("column", "Architectural Column", r"\bcolumn\b|\bpillar\b"),
            ("pool", "Swimming Pool", r"\bpool\b|\bswimming\b"),
            ("pine_tree", "Pine Tree", r"\bpine\s*tree\b|\bevergreen\b"),
            ("tree", "Garden Tree", r"\btree\b|\btrees\b"),
            ("patio_set", "Patio Lounge", r"\bpatio\b|\boutdoor\s*seating\b"),
            ("car", "Electric Coupe", r"\bcar\b|\bvehicle\b|\bsedan\b|\bcoupe\b"),
            ("fountain", "Stone Fountain", r"\bfountain\b"),
            ("gazebo", "Cedar Gazebo", r"\bgazebo\b|\bpergola\b"),
        ]

        count = 1
        num_match = re.search(r"\b(two|three|four|2|3|4)\b", low)
        if num_match:
            word_to_int = {"two": 2, "three": 3, "four": 4, "2": 2, "3": 3, "4": 4}
            count = word_to_int.get(num_match.group(1), 1)

        color = self._extract_color(low)
        room = self._extract_room(low)
        floor = 2 if ("second floor" in low or "upstairs" in low or "2nd floor" in low) else None

        for mesh_type, pretty_name, pat in item_patterns:
            if re.search(pat, low):
                last_res = None
                for _ in range(min(count, 4)):
                    last_res = self.add_object(
                        name=pretty_name,
                        mesh_type=mesh_type,
                        room=room,
                        color=color,
                        floor=floor,
                        source=source,
                    )
                if last_res:
                    return last_res

        # 11. Fallback: treat as custom AI 3D object generation!
        return {
            "ok": True,
            "action": "generate_mesh",
            "prompt": cmd,
            "room": room or "living_room",
            "message": f"Interpreting '{cmd}' as a custom 3D mesh generation request (ElevenLabs Image → 3D Mesh).",
            "scene": self.scene,
        }
