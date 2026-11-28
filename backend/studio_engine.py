"""Universal multi-studio state engine for VoiceForge OS:
Architecture, Hardware CAD, Automotive, 2D/3D Posters, Website Design & Shared Asset Vault.
"""

from __future__ import annotations

import copy
import json
import math
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .scene_engine import COLOR_MAP, SceneManager, _now_iso, _uid

DATA_DIR = Path(__file__).resolve().parent / "data"
STUDIO_FILE = DATA_DIR / "workspace.json"

STUDIO_IDS = ("architecture", "hardware", "automotive", "poster", "website")


def default_hardware_state(preset: str = "ai_recorder") -> dict[str, Any]:
    presets: dict[str, dict[str, Any]] = {
        "ai_recorder": {
            "preset": "ai_recorder",
            "name": "Forma Field Recorder",
            "body_shape": "rounded_slab",
            "width_mm": 64,
            "height_mm": 102,
            "depth_mm": 14,
            "corner_radius_mm": 9,
            "finish": "anodized_aluminum",
            "color": "#cfd4dc",
            "accent_color": "#e07a38",
            "has_screen": True,
            "has_dial": True,
            "has_grille": True,
            "has_buttons": True,
            "has_usbc": True,
            "has_camera": False,
            "exploded": False,
            "turntable": True,
            "custom_glb_url": None,
            "image_url": None,
        },
        "smart_speaker": {
            "preset": "smart_speaker",
            "name": "Aura Acoustic Pod",
            "body_shape": "cylinder",
            "width_mm": 118,
            "height_mm": 146,
            "depth_mm": 118,
            "corner_radius_mm": 14,
            "finish": "matte_ceramic",
            "color": "#ebe6dd",
            "accent_color": "#cfa144",
            "has_screen": False,
            "has_dial": True,
            "has_grille": True,
            "has_buttons": True,
            "has_usbc": True,
            "has_camera": False,
            "exploded": False,
            "turntable": True,
            "custom_glb_url": None,
            "image_url": None,
        },
        "wearable_watch": {
            "preset": "wearable_watch",
            "name": "Chrono Spatial Watch",
            "body_shape": "watch",
            "width_mm": 44,
            "height_mm": 48,
            "depth_mm": 11,
            "corner_radius_mm": 10,
            "finish": "brushed_titanium",
            "color": "#9ca3af",
            "accent_color": "#f97316",
            "has_screen": True,
            "has_dial": True,
            "has_grille": False,
            "has_buttons": True,
            "has_usbc": False,
            "has_camera": False,
            "exploded": False,
            "turntable": True,
            "custom_glb_url": None,
            "image_url": None,
        },
        "camera_module": {
            "preset": "camera_module",
            "name": "Optik Pocket Cinema",
            "body_shape": "camera",
            "width_mm": 112,
            "height_mm": 72,
            "depth_mm": 38,
            "corner_radius_mm": 8,
            "finish": "matte_black",
            "color": "#26292f",
            "accent_color": "#d9483b",
            "has_screen": True,
            "has_dial": True,
            "has_grille": True,
            "has_buttons": True,
            "has_usbc": True,
            "has_camera": True,
            "exploded": False,
            "turntable": True,
            "custom_glb_url": None,
            "image_url": None,
        },
        "drone_controller": {
            "preset": "drone_controller",
            "name": "Aero Deck Controller",
            "body_shape": "controller",
            "width_mm": 168,
            "height_mm": 86,
            "depth_mm": 24,
            "corner_radius_mm": 12,
            "finish": "carbon_fiber",
            "color": "#2c3138",
            "accent_color": "#38bdf8",
            "has_screen": True,
            "has_dial": True,
            "has_grille": True,
            "has_buttons": True,
            "has_usbc": True,
            "has_camera": False,
            "exploded": False,
            "turntable": True,
            "custom_glb_url": None,
            "image_url": None,
        },
    }
    return copy.deepcopy(presets.get(preset, presets["ai_recorder"]))


def default_automotive_state(preset: str = "ev_coupe") -> dict[str, Any]:
    presets: dict[str, dict[str, Any]] = {
        "ev_coupe": {
            "preset": "ev_coupe",
            "name": "Solstice GT Electric Coupe",
            "body_style": "coupe",
            "length": 4.65,
            "width": 1.98,
            "height": 1.28,
            "ride_height": 0.16,
            "paint_color": "#1e4b45",
            "paint_finish": "metallic",
            "wheel_style": "aero_turbine",
            "wheel_color": "#cfd5de",
            "caliper_color": "#e5a94c",
            "lightbar_color": "#ff384c",
            "has_spoiler": True,
            "has_roof_glass": True,
            "environment": "tokyo_dusk",
            "turntable": True,
            "custom_glb_url": None,
            "image_url": None,
        },
        "hypercar": {
            "preset": "hypercar",
            "name": "Valkyrie Apex Hypercar",
            "body_style": "hypercar",
            "length": 4.78,
            "width": 2.12,
            "height": 1.12,
            "ride_height": 0.11,
            "paint_color": "#d94f2b",
            "paint_finish": "clearcoat",
            "wheel_style": "forged_spoke",
            "wheel_color": "#1f2329",
            "caliper_color": "#facc15",
            "lightbar_color": "#ff2a3c",
            "has_spoiler": True,
            "has_roof_glass": True,
            "environment": "studio_dark",
            "turntable": True,
            "custom_glb_url": None,
            "image_url": None,
        },
        "offroad_suv": {
            "preset": "offroad_suv",
            "name": "Terra Overland 4x4 EV",
            "body_style": "suv",
            "length": 4.88,
            "width": 2.08,
            "height": 1.82,
            "ride_height": 0.32,
            "paint_color": "#6a735c",
            "paint_finish": "matte",
            "wheel_style": "rugged_beadlock",
            "wheel_color": "#26292e",
            "caliper_color": "#f97316",
            "lightbar_color": "#fbbf24",
            "has_spoiler": False,
            "has_roof_glass": True,
            "environment": "desert_sun",
            "turntable": True,
            "custom_glb_url": None,
            "image_url": None,
        },
        "cyber_truck": {
            "preset": "cyber_truck",
            "name": "Monolith Alloy Pickup",
            "body_style": "wedge_truck",
            "length": 5.3,
            "width": 2.06,
            "height": 1.72,
            "ride_height": 0.28,
            "paint_color": "#c3c9d1",
            "paint_finish": "brushed_steel",
            "wheel_style": "aero_disc",
            "wheel_color": "#242830",
            "caliper_color": "#38bdf8",
            "lightbar_color": "#ef4444",
            "has_spoiler": False,
            "has_roof_glass": True,
            "environment": "studio_dark",
            "turntable": True,
            "custom_glb_url": None,
            "image_url": None,
        },
    }
    return copy.deepcopy(presets.get(preset, presets["ev_coupe"]))


def default_poster_state(template: str = "swiss_brutalist") -> dict[str, Any]:
    templates: dict[str, dict[str, Any]] = {
        "swiss_brutalist": {
            "template": "swiss_brutalist",
            "aspect": "a2_portrait",
            "headline": "FORMA 01",
            "subheadline": "VOICE-CRAFTED SPATIAL HARDWARE & ARCHITECTURE",
            "kicker": "EDITION 2026 • TOKYO / ZURICH",
            "footer_left": "VOICEFORGE STUDIO",
            "footer_right": "A2 / 420 × 594 MM",
            "bg_color": "#ebe5d9",
            "text_color": "#14161a",
            "accent_color": "#e05a2b",
            "mode_3d": True,
            "subject_source": "hardware",
            "subject_label": "Forma Field Recorder",
            "image_url": None,
            "grain": True,
            "show_grid": True,
        },
        "neo_chrome": {
            "template": "neo_chrome",
            "aspect": "a2_portrait",
            "headline": "SOLSTICE GT",
            "subheadline": "SILENT AERODYNAMICS • ZERO-EMISSION SCULPTURE",
            "kicker": "CONCEPT REVEAL 04",
            "footer_left": "VOICEFORGE MOBILITY",
            "footer_right": "LIMITED PROTOTYPE",
            "bg_color": "#0d1118",
            "text_color": "#f3f6fa",
            "accent_color": "#38bdf8",
            "mode_3d": True,
            "subject_source": "automotive",
            "subject_label": "Solstice GT Coupe",
            "image_url": None,
            "grain": True,
            "show_grid": False,
        },
        "bauhaus_editorial": {
            "template": "bauhaus_editorial",
            "aspect": "square",
            "headline": "LIVING FORM",
            "subheadline": "SPOKEN ARCHITECTURE EXHIBITION",
            "kicker": "PAVILION SERIES NO. 09",
            "footer_left": "GLASS & CEDAR",
            "footer_right": "NOV 28 — DEC 18",
            "bg_color": "#f4efe4",
            "text_color": "#1b1d22",
            "accent_color": "#d99b38",
            "mode_3d": True,
            "subject_source": "architecture",
            "subject_label": "Modern Villa",
            "image_url": None,
            "grain": True,
            "show_grid": True,
        },
        "risograph_bold": {
            "template": "risograph_bold",
            "aspect": "story_9_16",
            "headline": "SPEAK IT REAL",
            "subheadline": "FROM VOICE TO 3D OBJECTS, POSTERS & WEBSITES",
            "kicker": "LIVE DEMO • VOICEOS",
            "footer_left": "ELEVENLABS + 3D MESH",
            "footer_right": "OPEN STUDIO",
            "bg_color": "#1a1730",
            "text_color": "#f8f4e8",
            "accent_color": "#ff4d79",
            "mode_3d": True,
            "subject_source": "hardware",
            "subject_label": "Studio Artifact",
            "image_url": None,
            "grain": True,
            "show_grid": True,
        },
    }
    return copy.deepcopy(templates.get(template, templates["swiss_brutalist"]))


def default_website_state(template: str = "hardware_launch") -> dict[str, Any]:
    templates: dict[str, dict[str, Any]] = {
        "hardware_launch": {
            "template": "hardware_launch",
            "brand": "FORMA",
            "nav_links": ["Overview", "Hardware", "Specs", "Reserve"],
            "badge": "INTRODUCING FORMA 01",
            "headline": "Precision hardware, shaped by your voice.",
            "subheadline": "Milled from bead-blasted aluminum with a tactile brass dial, studio microphones, and an always-on spatial AI engine.",
            "cta_primary": "Pre-order — $299",
            "cta_secondary": "Watch Film",
            "theme": "dark",
            "bg_color": "#0b0e14",
            "surface_color": "#141923",
            "text_color": "#f4f6fa",
            "accent_color": "#e5a94c",
            "hero_layout": "split_3d",
            "hero_subject": "hardware",
            "hero_image_url": None,
            "viewport": "desktop",
            "features": [
                {"title": "Unibody Aluminum", "desc": "CNC-machined aerospace enclosure with 9mm chamfered ergonomics."},
                {"title": "Tactile Brass Dial", "desc": "Zero-latency magnetic detent wheel for instant spatial scrubbing."},
                {"title": "VoiceOS Native", "desc": "Speak directly to control 3D spaces, lighting, and physical workflows."},
            ],
            "pricing": [
                {"tier": "Creator", "price": "$299", "perks": "Forma 01 Device • USB-C Braided Cable • VoiceOS Link"},
                {"tier": "Studio Pro", "price": "$449", "perks": "Forma 01 Titanium • Charging Dock • ElevenLabs Pro Bundle"},
            ],
        },
        "automotive_reveal": {
            "template": "automotive_reveal",
            "brand": "SOLSTICE",
            "nav_links": ["Design", "Performance", "Interior", "Configure"],
            "badge": "WORLD PREMIERE • GT-E",
            "headline": "Sculpted by wind. Driven by silence.",
            "subheadline": "840 horsepower dual-motor architecture wrapped in an ultra-low 0.19 Cd electric grand tourer.",
            "cta_primary": "Configure Yours",
            "cta_secondary": "Explore 3D Model",
            "theme": "dark",
            "bg_color": "#0a0d12",
            "surface_color": "#131922",
            "text_color": "#f3f6fb",
            "accent_color": "#38bdf8",
            "hero_layout": "split_3d",
            "hero_subject": "automotive",
            "hero_image_url": None,
            "viewport": "desktop",
            "features": [
                {"title": "0–60 in 2.1s", "desc": "Torque-vectoring tri-motor chassis tuned for razor-sharp balance."},
                {"title": "520-Mile Range", "desc": "Structural solid-state pack with 800V 12-minute rapid charging."},
                {"title": "Glass Canopy", "desc": "Electrochromic panoramic roof dimming instantly on voice command."},
            ],
            "pricing": [
                {"tier": "GT Touring", "price": "$89,000", "perks": "Dual Motor AWD • 20\" Aero Wheels • Glass Roof"},
                {"tier": "Apex Edition", "price": "$124,000", "perks": "Tri-Motor • Carbon Aero Kit • Bespoke Paint"},
            ],
        },
        "architecture_studio": {
            "template": "architecture_studio",
            "brand": "ATELIER V",
            "nav_links": ["Residences", "Interiors", "Process", "Inquire"],
            "badge": "BESPOKE MODERN LIVING",
            "headline": "Architecture designed at the speed of conversation.",
            "subheadline": "Explore sunlit travertine villas, warm cedar cabins, and custom interiors tailored in interactive 3D before breaking ground.",
            "cta_primary": "Book Private Walkthrough",
            "cta_secondary": "View Floorplans",
            "theme": "light",
            "bg_color": "#f6f2ea",
            "surface_color": "#ebe4d8",
            "text_color": "#17181c",
            "accent_color": "#b46a44",
            "hero_layout": "split_3d",
            "hero_subject": "architecture",
            "hero_image_url": None,
            "viewport": "desktop",
            "features": [
                {"title": "Passive Solar Design", "desc": "Every room oriented around golden-hour daylight and cross-breezes."},
                {"title": "Tactile Materials", "desc": "Hand-troweled lime plaster, vertical grain cedar, and honed stone."},
                {"title": "Walkable 3D Twins", "desc": "Step inside your residence in real time before pouring foundations."},
            ],
            "pricing": [
                {"tier": "Concept Study", "price": "$4,500", "perks": "Interactive 3D Villa • Cutaway Interior • Lighting Study"},
                {"tier": "Full Schematic", "price": "$18,000", "perks": "Complete Architectural Set • Custom 3D Furnishings • AR Twin"},
            ],
        },
        "creative_agency": {
            "template": "creative_agency",
            "brand": "MONO / LAB",
            "nav_links": ["Work", "Posters", "3D Systems", "Contact"],
            "badge": "MULTIDISCIPLINARY DESIGN OS",
            "headline": "We turn spoken ideas into physical and digital icons.",
            "subheadline": "Industrial hardware, spatial interiors, automotive concepts, Swiss posters, and live web flagships — crafted in one studio.",
            "cta_primary": "Start a Project",
            "cta_secondary": "See Archive",
            "theme": "dark",
            "bg_color": "#111018",
            "surface_color": "#1c1a28",
            "text_color": "#f9f7f2",
            "accent_color": "#ff5c77",
            "hero_layout": "centered",
            "hero_subject": "poster",
            "hero_image_url": None,
            "viewport": "desktop",
            "features": [
                {"title": "2D & 3D Identity", "desc": "Kinetic poster systems paired with bespoke WebGL sculptures."},
                {"title": "Product Prototyping", "desc": "From napkin voice memo to 3D-printable STL in an afternoon."},
                {"title": "Launch Flagships", "desc": "Editorial websites powered by real-time 3D product showcases."},
            ],
            "pricing": [
                {"tier": "Sprint", "price": "$6,000", "perks": "Identity Poster System + Interactive Landing Page"},
                {"tier": "Flagship", "price": "$22,000", "perks": "Hardware/3D Asset + Campaign Posters + Full Launch Site"},
            ],
        },
    }
    return copy.deepcopy(templates.get(template, templates["hardware_launch"]))


class WorkspaceManager:
    """Unified multi-studio manager wrapping Architecture SceneManager + Hardware, Automotive,
    2D/3D Poster, Website, and the Shared Asset Vault.
    """

    def __init__(self) -> None:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        self.arch = SceneManager()
        self.state = self._load_or_init()

    def _load_or_init(self) -> dict[str, Any]:
        if STUDIO_FILE.exists():
            try:
                data = json.loads(STUDIO_FILE.read_text(encoding="utf-8"))
                if isinstance(data, dict) and "hardware" in data and "automotive" in data:
                    data.setdefault("active_studio", "architecture")
                    data.setdefault("vault", [])
                    return data
            except Exception:
                pass
        st = {
            "active_studio": "architecture",
            "hardware": default_hardware_state("ai_recorder"),
            "automotive": default_automotive_state("ev_coupe"),
            "poster": default_poster_state("swiss_brutalist"),
            "website": default_website_state("hardware_launch"),
            "vault": [],
        }
        self._save(st)
        return st

    def _save(self, state: dict[str, Any] | None = None) -> None:
        target = state or self.state
        STUDIO_FILE.write_text(json.dumps(target, indent=2), encoding="utf-8")

    def get_full_state(self) -> dict[str, Any]:
        return {
            "active_studio": self.state["active_studio"],
            "architecture": self.arch.get_scene(),
            "hardware": self.state["hardware"],
            "automotive": self.state["automotive"],
            "poster": self.state["poster"],
            "website": self.state["website"],
            "vault": self.state["vault"],
        }

    def add_vault_asset(
        self,
        name: str,
        kind: str,
        source_studio: str,
        image_url: str | None = None,
        glb_url: str | None = None,
        prompt: str | None = None,
        meta: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        asset = {
            "id": _uid("asset"),
            "name": name,
            "kind": kind,  # image | mesh_3d | hardware_model | vehicle_model | poster_snapshot
            "source_studio": source_studio,
            "image_url": image_url,
            "glb_url": glb_url,
            "prompt": prompt,
            "meta": meta or {},
            "created_at": _now_iso(),
        }
        self.state["vault"].insert(0, asset)
        self.state["vault"] = self.state["vault"][:30]
        self._save()
        return asset

    def switch_studio(self, studio: str, source: str = "voice") -> dict[str, Any]:
        norm = studio.lower().strip()
        aliases = {
            "house": "architecture",
            "houses": "architecture",
            "home": "architecture",
            "interior": "architecture",
            "architecture": "architecture",
            "hardware": "hardware",
            "cad": "hardware",
            "product": "hardware",
            "gadget": "hardware",
            "device": "hardware",
            "car": "automotive",
            "cars": "automotive",
            "auto": "automotive",
            "automotive": "automotive",
            "vehicle": "automotive",
            "poster": "poster",
            "posters": "poster",
            "graphic": "poster",
            "2d": "poster",
            "print": "poster",
            "web": "website",
            "website": "website",
            "site": "website",
            "landing": "website",
        }
        resolved = aliases.get(norm, "architecture")
        self.state["active_studio"] = resolved
        self.arch.log_event(f"Switched studio to {resolved.title()}.", source=source)
        self._save()
        return {"ok": True, "message": f"Switched to {resolved.title()} Studio.", "workspace": self.get_full_state()}

    def update_hardware(self, patch: dict[str, Any], preset: str | None = None, source: str = "ui") -> dict[str, Any]:
        if preset:
            self.state["hardware"] = default_hardware_state(preset)
        for k, v in patch.items():
            if v is not None:
                self.state["hardware"][k] = v
        self.state["active_studio"] = "hardware"
        msg = f"Updated Hardware Studio: {self.state['hardware']['name']}."
        self.arch.log_event(msg, source=source)
        self._save()
        return {"ok": True, "message": msg, "workspace": self.get_full_state()}

    def update_automotive(self, patch: dict[str, Any], preset: str | None = None, source: str = "ui") -> dict[str, Any]:
        if preset:
            self.state["automotive"] = default_automotive_state(preset)
        for k, v in patch.items():
            if v is not None:
                self.state["automotive"][k] = v
        self.state["active_studio"] = "automotive"
        msg = f"Updated Automotive Studio: {self.state['automotive']['name']}."
        self.arch.log_event(msg, source=source)
        self._save()
        return {"ok": True, "message": msg, "workspace": self.get_full_state()}

    def update_poster(self, patch: dict[str, Any], template: str | None = None, source: str = "ui") -> dict[str, Any]:
        if template:
            self.state["poster"] = default_poster_state(template)
        for k, v in patch.items():
            if v is not None:
                self.state["poster"][k] = v
        self.state["active_studio"] = "poster"
        msg = f"Updated 2D/3D Poster Studio: '{self.state['poster']['headline']}'."
        self.arch.log_event(msg, source=source)
        self._save()
        return {"ok": True, "message": msg, "workspace": self.get_full_state()}

    def update_website(self, patch: dict[str, Any], template: str | None = None, source: str = "ui") -> dict[str, Any]:
        if template:
            self.state["website"] = default_website_state(template)
        for k, v in patch.items():
            if v is not None:
                self.state["website"][k] = v
        self.state["active_studio"] = "website"
        msg = f"Updated Website Studio: {self.state['website']['brand']}."
        self.arch.log_event(msg, source=source)
        self._save()
        return {"ok": True, "message": msg, "workspace": self.get_full_state()}

    def send_to_studio(self, target_studio: str, from_studio: str | None = None, source: str = "voice") -> dict[str, Any]:
        """Cross-studio handoff: link the active creation into Poster, Website, or Architecture!"""
        src = from_studio or self.state["active_studio"]
        target = target_studio.lower().strip()
        if target in ("poster", "posters", "2d"):
            p = self.state["poster"]
            p["subject_source"] = src
            p["mode_3d"] = True
            if src == "hardware":
                hw = self.state["hardware"]
                p["headline"] = hw["name"].upper()[:20]
                p["subheadline"] = f"{hw['width_mm']}×{hw['height_mm']}MM • {hw['finish'].replace('_', ' ').upper()}"
                p["accent_color"] = hw["accent_color"]
                p["subject_label"] = hw["name"]
                if hw.get("image_url"):
                    p["image_url"] = hw["image_url"]
            elif src == "automotive":
                car = self.state["automotive"]
                p["headline"] = car["name"].upper()[:20]
                p["subheadline"] = f"{car['body_style'].upper()} • {car['paint_finish'].upper()} CONCEPT"
                p["accent_color"] = car["caliper_color"]
                p["subject_label"] = car["name"]
                if car.get("image_url"):
                    p["image_url"] = car["image_url"]
            elif src == "architecture":
                h = self.arch.get_scene()["house"]
                p["headline"] = h["style"].replace("_", " ").upper()
                p["subheadline"] = f"{h['stories']} STORIES • {h['wall_material'].upper()} ARCHITECTURE"
                p["subject_label"] = h["style"].replace("_", " ").title()
            self.state["active_studio"] = "poster"
            msg = f"Sent {src} creation straight into 2D/3D Poster Studio!"
        elif target in ("website", "web", "site"):
            if src == "hardware":
                w = default_website_state("hardware_launch")
                hw = self.state["hardware"]
                w["brand"] = hw["name"].split()[0].upper()
                w["badge"] = f"INTRODUCING {hw['name'].upper()}"
                w["headline"] = f"{hw['name']} — shaped by voice."
                w["accent_color"] = hw["accent_color"]
                w["hero_subject"] = "hardware"
                w["hero_image_url"] = hw.get("image_url")
                self.state["website"] = w
            elif src == "automotive":
                w = default_website_state("automotive_reveal")
                car = self.state["automotive"]
                w["brand"] = car["name"].split()[0].upper()
                w["badge"] = f"CONCEPT REVEAL • {car['body_style'].upper()}"
                w["headline"] = f"{car['name']} — sculpted by air."
                w["accent_color"] = car["caliper_color"]
                w["hero_subject"] = "automotive"
                w["hero_image_url"] = car.get("image_url")
                self.state["website"] = w
            elif src == "architecture":
                w = default_website_state("architecture_studio")
                h = self.arch.get_scene()["house"]
                w["headline"] = f"{h['style'].replace('_', ' ').title()} — designed by voice."
                w["hero_subject"] = "architecture"
                self.state["website"] = w
            elif src == "poster":
                w = default_website_state("creative_agency")
                p = self.state["poster"]
                w["brand"] = p["headline"][:14]
                w["headline"] = p["subheadline"].title()
                w["accent_color"] = p["accent_color"]
                w["hero_subject"] = p["subject_source"]
                w["hero_image_url"] = p.get("image_url")
                self.state["website"] = w
            self.state["active_studio"] = "website"
            msg = f"Launched a live Website Studio built around your {src} design!"
        else:
            # Send to architecture (e.g., park car outside house or place hardware on desk)
            if src == "automotive":
                car = self.state["automotive"]
                self.arch.add_object(
                    name=car["name"],
                    mesh_type="car",
                    room="exterior",
                    color=car["paint_color"],
                    glb_url=car.get("custom_glb_url"),
                    image_url=car.get("image_url"),
                    source=source,
                )
            elif src == "hardware":
                hw = self.state["hardware"]
                self.arch.add_object(
                    name=hw["name"],
                    mesh_type="sculpture",
                    room="office",
                    color=hw["accent_color"],
                    scale=[0.45, 0.45, 0.45],
                    glb_url=hw.get("custom_glb_url"),
                    image_url=hw.get("image_url"),
                    source=source,
                )
            self.state["active_studio"] = "architecture"
            msg = f"Placed your {src} creation inside the Architecture Studio!"

        self.arch.log_event(msg, source=source)
        self._save()
        return {"ok": True, "message": msg, "workspace": self.get_full_state()}

    def _extract_color(self, low: str) -> str | None:
        for name, hx in COLOR_MAP.items():
            if re.search(rf"\b{re.escape(name)}\b", low):
                return hx
        return None

    def interpret_universal_command(self, raw_command: str, source: str = "voice") -> dict[str, Any]:
        """Route spoken dictation across Architecture, Hardware, Automotive, Poster & Website studios."""
        cmd = raw_command.strip()
        low = cmd.lower()
        if not cmd:
            return {"ok": False, "message": "Empty voice command.", "workspace": self.get_full_state()}

        # 1. Cross-studio handoff ("send this to poster", "make a website for this", "park this car outside my house")
        if re.search(r"\b(send|turn|bring|put|launch)\b.*\b(poster|flyer|print)\b", low) and self.state["active_studio"] != "poster":
            return self.send_to_studio("poster", source=source)
        if re.search(r"\b(send|turn|build|create|launch|make)\b.*\b(website|landing\s*page|web\s*page|site)\b.*\b(for\s+(this|it)|from\s+this)\b", low):
            return self.send_to_studio("website", source=source)
        if re.search(r"\b(park|put|place|drop)\b.*\b(outside|inside|house|villa|desk)\b", low) and self.state["active_studio"] in ("automotive", "hardware"):
            return self.send_to_studio("architecture", source=source)

        # 2. Explicit Studio Switching
        sw = re.search(
            r"\b(?:switch|go|open|enter)\s+(?:to\s+)?(?:the\s+)?(architecture|house|hardware|cad|product|automotive|car|vehicle|poster|2d|website|web)\b",
            low,
        )
        if sw and len(low.split()) <= 6:
            return self.switch_studio(sw.group(1), source=source)

        # 3. Direct domain triggers (auto-switch studio + apply command!)
        # 3a. Website Studio triggers
        other_domains = r"\b(house|cabin|villa|pavilion|loft|car|coupe|hypercar|supercar|suv|truck|pickup|vehicle|hardware|recorder|watch|speaker|camera|controller|drone|poster|flyer|billboard|risograph|bauhaus)\b"
        if (
            re.search(r"\b(website|landing\s*page|web\s*page|web\s*design|hero\s*section|pricing\s*section|mobile\s*view|tablet\s*view|desktop\s*view)\b", low)
            or (self.state["active_studio"] == "website" and not re.search(other_domains, low))
        ):
            return self._handle_website_voice(cmd, low, source)

        # 3b. Poster Studio triggers
        if (
            re.search(r"\b(poster|billboard|album\s*cover|flyer|risograph|swiss\s*grid|bauhaus|a2\s*poster|instagram\s*story)\b", low)
            or (self.state["active_studio"] == "poster" and not re.search(r"\b(house|cabin|villa|car|coupe|hypercar|supercar|suv|truck|vehicle|hardware|recorder|watch|speaker|camera|website|landing)\b", low))
        ):
            return self._handle_poster_voice(cmd, low, source)

        # 3c. Automotive Studio triggers
        if (
            re.search(r"\b(car|coupe|hypercar|supercar|suv|truck|pickup|vehicle|wheels?|rims?|spoiler|ride\s*height|headlights?|taillights?|paint\s*job|tokyo\s*dusk)\b", low)
            and not re.search(r"\b(park|driveway|yard|house)\b", low)
        ) or (self.state["active_studio"] == "automotive" and not re.search(r"\b(house|cabin|villa|room|hardware|recorder|watch|speaker|camera|poster|website)\b", low)):
            return self._handle_automotive_voice(cmd, low, source)

        # 3d. Hardware Studio triggers
        if (
            re.search(r"\b(hardware|device|gadget|recorder|smart\s*speaker|speaker|watch|wearable|camera|controller|drone|enclosure|exploded\s*view|explode|anodized|aluminum|titanium|knurled|dial|usb-c|oled|cad|3d\s*print)\b", low)
            or (self.state["active_studio"] == "hardware" and not re.search(r"\b(house|cabin|villa|room|car|coupe|hypercar|suv|truck|poster|website)\b", low))
        ):
            return self._handle_hardware_voice(cmd, low, source)

        # 4. Default: Architecture Studio
        self.state["active_studio"] = "architecture"
        res = self.arch.interpret_voice_command(cmd, source=source)
        self._save()
        res["workspace"] = self.get_full_state()
        return res

    # ------------------------------------------------------------ per-studio NLP

    def _handle_hardware_voice(self, cmd: str, low: str, source: str) -> dict[str, Any]:
        hw = self.state["hardware"]
        if re.search(r"\b(generate|create|sculpt)\b.*\b(3d\s*mesh|mesh|elevenlabs|custom\s*3d)\b", low):
            return {
                "ok": True,
                "action": "generate_studio_asset",
                "target_studio": "hardware",
                "prompt": cmd,
                "mode": "mesh",
                "message": f"Generating ElevenLabs Concept Image → 3D Mesh for Hardware Studio: '{cmd}'",
                "workspace": self.get_full_state(),
            }

        preset = None
        if "speaker" in low or "pod" in low:
            preset = "smart_speaker"
        elif "watch" in low or "wearable" in low:
            preset = "wearable_watch"
        elif "camera" in low or "cinema" in low:
            preset = "camera_module"
        elif "controller" in low or "drone" in low or "deck" in low:
            preset = "drone_controller"
        elif "recorder" in low or "handheld" in low or "pin" in low:
            preset = "ai_recorder"

        patch: dict[str, Any] = {}
        if "explode" in low or "exploded" in low:
            patch["exploded"] = "collapse" not in low and "assemble" not in low
        elif "collapse" in low or "assemble" in low:
            patch["exploded"] = False

        if "aluminum" in low or "aluminium" in low:
            patch["finish"] = "anodized_aluminum"
            patch["color"] = "#cfd4dc"
        elif "titanium" in low:
            patch["finish"] = "brushed_titanium"
            patch["color"] = "#9aa2ad"
        elif "ceramic" in low:
            patch["finish"] = "matte_ceramic"
            patch["color"] = "#ece7de"
        elif "carbon" in low:
            patch["finish"] = "carbon_fiber"
            patch["color"] = "#282c33"
        elif "translucent" in low or "clear" in low or "transparent" in low:
            patch["finish"] = "translucent_poly"
            patch["color"] = "#7b8fa6"
        elif "matte black" in low or "stealth" in low:
            patch["finish"] = "matte_black"
            patch["color"] = "#21242a"

        col = self._extract_color(low)
        if col and "accent" in low or "dial" in low or "button" in low:
            patch["accent_color"] = col
        elif col and "finish" not in patch:
            patch["color"] = col

        if "screen" in low or "oled" in low or "display" in low:
            patch["has_screen"] = "remove" not in low and "no " not in low
        if "dial" in low or "knob" in low or "wheel" in low:
            patch["has_dial"] = "remove" not in low and "no " not in low
        if "grille" in low or "speaker" in low:
            patch["has_grille"] = "remove" not in low
        if "camera" in low or "lens" in low:
            patch["has_camera"] = "remove" not in low and "no " not in low
        if "thinner" in low or "slim" in low:
            patch["depth_mm"] = max(8, int(hw["depth_mm"]) - 4)
        elif "thicker" in low:
            patch["depth_mm"] = min(60, int(hw["depth_mm"]) + 6)
        if "taller" in low:
            patch["height_mm"] = min(180, int(hw["height_mm"]) + 16)
        elif "wider" in low:
            patch["width_mm"] = min(180, int(hw["width_mm"]) + 16)

        return self.update_hardware(patch, preset=preset, source=source)

    def _handle_automotive_voice(self, cmd: str, low: str, source: str) -> dict[str, Any]:
        car = self.state["automotive"]
        if re.search(r"\b(generate|create|sculpt)\b.*\b(3d\s*mesh|mesh|elevenlabs|custom\s*3d)\b", low):
            return {
                "ok": True,
                "action": "generate_studio_asset",
                "target_studio": "automotive",
                "prompt": cmd,
                "mode": "mesh",
                "message": f"Generating ElevenLabs Concept Image → 3D Vehicle Mesh: '{cmd}'",
                "workspace": self.get_full_state(),
            }

        preset = None
        if "hypercar" in low or "supercar" in low:
            preset = "hypercar"
        elif "suv" in low or "offroad" in low or "off-road" in low or "4x4" in low:
            preset = "offroad_suv"
        elif "truck" in low or "pickup" in low or "cyber" in low:
            preset = "cyber_truck"
        elif "coupe" in low or "sports car" in low or "gt" in low:
            preset = "ev_coupe"

        patch: dict[str, Any] = {}
        if "matte" in low:
            patch["paint_finish"] = "matte"
        elif "metallic" in low:
            patch["paint_finish"] = "metallic"
        elif "brushed" in low or "steel" in low:
            patch["paint_finish"] = "brushed_steel"
        elif "gloss" in low or "clearcoat" in low:
            patch["paint_finish"] = "clearcoat"

        col = self._extract_color(low)
        if col:
            if "wheel" in low or "rim" in low:
                patch["wheel_color"] = col
            elif "caliper" in low or "brake" in low:
                patch["caliper_color"] = col
            elif "light" in low:
                patch["lightbar_color"] = col
            else:
                patch["paint_color"] = col

        if "spoiler" in low or "wing" in low:
            patch["has_spoiler"] = "remove" not in low and "no " not in low
        if "drop" in low or "lower" in low or "slam" in low:
            patch["ride_height"] = max(0.09, round(float(car["ride_height"]) - 0.05, 2))
        elif "lift" in low or "raise" in low or "higher" in low:
            patch["ride_height"] = min(0.4, round(float(car["ride_height"]) + 0.06, 2))
        if "wider" in low or "widebody" in low:
            patch["width"] = min(2.35, round(float(car["width"]) + 0.14, 2))
        if "tokyo" in low or "neon" in low or "dusk" in low:
            patch["environment"] = "tokyo_dusk"
        elif "desert" in low or "sun" in low or "day" in low:
            patch["environment"] = "desert_sun"
        elif "dark" in low or "studio" in low:
            patch["environment"] = "studio_dark"
        if "stop" in low and ("spin" in low or "turn" in low):
            patch["turntable"] = False
        elif "spin" in low or "turntable" in low or "rotate" in low:
            patch["turntable"] = True

        return self.update_automotive(patch, preset=preset, source=source)

    def _handle_poster_voice(self, cmd: str, low: str, source: str) -> dict[str, Any]:
        if re.search(r"\b(generate|create|render|make)\b.*\b(image|artwork|backdrop|illustration|elevenlabs|photo)\b", low):
            return {
                "ok": True,
                "action": "generate_studio_asset",
                "target_studio": "poster",
                "prompt": cmd,
                "mode": "image",
                "message": f"Generating ElevenLabs poster artwork for '{cmd}'...",
                "workspace": self.get_full_state(),
            }

        template = None
        if "swiss" in low or "brutalist" in low:
            template = "swiss_brutalist"
        elif "chrome" in low or "cyber" in low or "futuristic" in low or "dark" in low:
            template = "neo_chrome"
        elif "bauhaus" in low or "editorial" in low or "exhibition" in low:
            template = "bauhaus_editorial"
        elif "riso" in low or "risograph" in low or "bold" in low:
            template = "risograph_bold"

        patch: dict[str, Any] = {}
        if "story" in low or "vertical" in low or "9:16" in low:
            patch["aspect"] = "story_9_16"
        elif "square" in low or "album" in low:
            patch["aspect"] = "square"
        elif "banner" in low or "landscape" in low or "16:9" in low:
            patch["aspect"] = "banner_16_9"
        elif "a2" in low or "portrait" in low:
            patch["aspect"] = "a2_portrait"

        if "2d" in low and "3d" not in low:
            patch["mode_3d"] = False
        elif "3d" in low:
            patch["mode_3d"] = True

        if "car" in low or "coupe" in low:
            patch["subject_source"] = "automotive"
        elif "hardware" in low or "device" in low or "watch" in low or "speaker" in low:
            patch["subject_source"] = "hardware"
        elif "house" in low or "villa" in low or "architecture" in low:
            patch["subject_source"] = "architecture"

        title_m = re.search(r"(?:headline|title|text|say|titled|called)\s+(?:to\s+)?['\"]?([^'\"]+)['\"]?$", cmd, re.I)
        if title_m:
            patch["headline"] = title_m.group(1).strip().upper()[:32]

        col = self._extract_color(low)
        if col:
            if "background" in low or "bg" in low:
                patch["bg_color"] = col
            else:
                patch["accent_color"] = col

        return self.update_poster(patch, template=template, source=source)

    def _handle_website_voice(self, cmd: str, low: str, source: str) -> dict[str, Any]:
        if re.search(r"\b(generate|create)\b.*\b(hero\s*image|image|photo|elevenlabs)\b", low):
            return {
                "ok": True,
                "action": "generate_studio_asset",
                "target_studio": "website",
                "prompt": cmd,
                "mode": "image",
                "message": f"Generating ElevenLabs website hero image for '{cmd}'...",
                "workspace": self.get_full_state(),
            }

        template = None
        if "car" in low or "automotive" in low or "coupe" in low or "ev" in low:
            template = "automotive_reveal"
        elif "architecture" in low or "house" in low or "real estate" in low or "villa" in low:
            template = "architecture_studio"
        elif "agency" in low or "portfolio" in low or "creative" in low or "poster" in low:
            template = "creative_agency"
        elif "hardware" in low or "product" in low or "gadget" in low or "launch" in low:
            template = "hardware_launch"

        patch: dict[str, Any] = {}
        if "light mode" in low or "light theme" in low or "white background" in low:
            patch.update({"theme": "light", "bg_color": "#f6f3ec", "surface_color": "#ebe5da", "text_color": "#15171c"})
        elif "dark mode" in low or "dark theme" in low:
            patch.update({"theme": "dark", "bg_color": "#0b0e14", "surface_color": "#141923", "text_color": "#f4f6fa"})

        if "mobile" in low or "phone" in low:
            patch["viewport"] = "mobile"
        elif "tablet" in low or "ipad" in low:
            patch["viewport"] = "tablet"
        elif "desktop" in low:
            patch["viewport"] = "desktop"

        if "centered" in low:
            patch["hero_layout"] = "centered"
        elif "split" in low or "3d hero" in low:
            patch["hero_layout"] = "split_3d"

        title_m = re.search(r"(?:headline|title|hero)\s+(?:to\s+)?['\"]?([^'\"]+)['\"]?$", cmd, re.I)
        if title_m:
            patch["headline"] = title_m.group(1).strip()[:90]
        brand_m = re.search(r"(?:brand|name|called)\s+['\"]?([A-Za-z0-9 /_-]+)['\"]?", cmd, re.I)
        if brand_m:
            patch["brand"] = brand_m.group(1).strip().upper()[:18]

        col = self._extract_color(low)
        if col and "light" not in low and "dark" not in low:
            patch["accent_color"] = col

        return self.update_website(patch, template=template, source=source)

    def summary(self) -> str:
        st = self.state
        return "\n".join(
            [
                f"Active Studio: {st['active_studio'].upper()}",
                f"Architecture: {self.arch.summary().splitlines()[0]}",
                f"Hardware: {st['hardware']['name']} ({st['hardware']['width_mm']}×{st['hardware']['height_mm']}×{st['hardware']['depth_mm']}mm, {st['hardware']['finish']}, exploded={st['hardware']['exploded']})",
                f"Automotive: {st['automotive']['name']} ({st['automotive']['body_style']}, paint={st['automotive']['paint_color']} {st['automotive']['paint_finish']})",
                f"Poster: '{st['poster']['headline']}' ({st['poster']['template']}, {st['poster']['aspect']}, 3D={st['poster']['mode_3d']})",
                f"Website: {st['website']['brand']} — '{st['website']['headline']}' ({st['website']['theme']}, {st['website']['viewport']})",
                f"Shared Vault Assets: {len(st['vault'])}",
            ]
        )
