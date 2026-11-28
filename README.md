# VoiceForge — Event Merch Studio

> **Product design & team assignments:** see [`IDEA.md`](./IDEA.md).

Upload your logo, describe your event, and VoiceForge takes you through four steps: **(1) merch ideas → (2) 3D mockups with your logo → (3) posters, wayfinding signs & an event website → (4) supplier search (Exa), cost comparison, and drafted quote-request emails.** It starts as a merch tool and will grow into an all-in-one event planner for clubs, hackathons, and networking events.

The current codebase is the VoiceForge OS studio app (VoiceOS MCP, Google Vertex AI planner, ElevenLabs, Three.js studios), which the merch pipeline is built on. The sections below describe how to run that app today.

## UI Redesign Preview (Merch Studio)

This repository includes a static, clickable design preview of a new merch-first interface for VoiceForge, in [`design/preview/`](design/preview/). The direction is VoiceForge as a voice-driven merch design studio: you say what you want made, starting from six broad categories on Home (Clothing, Bags and accessories, Stickers and prints, Home and drinkware, 3D printed, Something else). Every screen has a light and a dark version, and the button at the top right of each preview page switches between them.

To view it, open [`design/preview/index.html`](design/preview/index.html) (or `Main.html`) in a browser. No build step or server is needed.

| Screen | What it shows |
|---|---|
| Home | "What are we making?", the six starting categories, and the current drop, Tokyo Jazz Festival — Drop 01 |
| Merch Studio | A large T-shirt mockup with print areas (Front, Back, Left chest, Sleeve), garment colours, graphic size and position, matching products, and PNG / SVG / PDF export |
| Collections | The Drop 01 collection: T-shirt, hoodie, sticker, tote bag and mug sharing one design, with one item marked for review and a print-ready pack export |
| Brand Kit | The festival's colours, type and logo versions, where the kit is used, and brand sheet PDF / tokens JSON export |
| 3D Print | A keychain model with material, print settings, printability checks, and STL / 3MF export |
| Venue (beta) | An aerial drawing of the festival venue with the drop's branding and merch in place, plus an eye-level view from the crowd |

The visual tokens and layout rules are in [`design/DESIGN-BRIEF.md`](design/DESIGN-BRIEF.md). The principle is restraint: the merch is the focus, with a few clear controls beside it and no dashboard clutter.

Limits of the preview:

- It is a design preview only. Moving between the screens and the light/dark switch work; nothing else does.
- No merch is designed or exported.
- The Venue 3D view is a drawing, not a live 3D scene.
- The application code (`frontend/` and `backend/`) is still the earlier multi-studio app described in the rest of this README. The redesign has not been built into it.

## System Architecture

```
VoiceOS (macOS MCP) ──► mcp_server.py ──┐
                                        ▼
Browser Voice Mic ────► FastAPI + WebSocket (:8765) ──► React + Three.js 5-Studio Web App (:5173)
                               │
       ┌───────────────────────┼──────────────────────────────┐
       ▼                       ▼                              ▼
Google Vertex AI       ElevenLabs Multimodal         3D Mesh Reconstruction
(Design Planner)       (/v1/flows/image + TTS)       (Meshy / Tripo3D / fal.ai)
Express Mode API Key   Concept art, poster/web       Converts concept images
Decomposes compound    hero photos & narration       into textured .GLB meshes
voice prompts into     (with instant offline         (with procedural fallback)
multi-studio steps     rule-based fallback)
```

## Five Adaptive Studios in One Web App

1. **Houses (Architecture Studio):** Multi-story parametric houses, interior rooms, cutaway dollhouse view, first-person `WASD` walkthrough, blueprint view, 30+ architectural/furniture meshes, and `.GLB` export.
2. **Hardware Studio:** Parametric CAD enclosures (`AI Field Recorder`, `Acoustic Pod`, `Spatial Watch`, `Pocket Cinema`, `Aero Controller`), millimeter sliders, CMF finishes (aluminum, titanium, ceramic, carbon, translucent), **animated Exploded Assembly View** (internal PCB + battery), and **3D-printable `.STL` + `.GLB` export**.
3. **Cars (Automotive Studio):** Concept EV coupe, hypercar, 4x4 SUV, and alloy pickup on a reflective studio cyclorama (`Tokyo Dusk`, `Dark Studio`, `Desert Sun`), clearcoat/matte/metallic paint, stance & aero controls, turntable mode, and `.GLB` export.
4. **2D / 3D Posters Studio:** Hybrid Swiss/Bauhaus/Neo-Chrome/Risograph poster canvas with embedded **live rotatable 3D models** OR **ElevenLabs Flows Image** artwork, A2/Square/9:16/16:9 formats, and high-res **`.PNG` + `.SVG` export**.
5. **Websites Studio:** Live interactive Desktop / Tablet / Mobile landing page studio with embedded **interactive 3D hero stages** (or ElevenLabs hero photography), bento features, pricing tiers, and standalone **`.HTML` + React `.JSX` export**.

## Google Vertex AI Design Planner (Multi-Step Voice Intelligence)

Adding a **Google Vertex AI API Key** unlocks open-ended, compound, cross-studio voice commands that decompose automatically into up to 10 structured atomic edits across all 5 studios — while automatically falling back to the built-in offline rule-based engine if no key is set or offline.

### Express Mode (Recommended — API Key Only)
Uses Google Vertex AI Express Mode (`POST https://aiplatform.googleapis.com/v1/publishers/google/models/{model}:generateContent` with `x-goog-api-key`), so no OAuth or GCP service account JSON is required:
- `GOOGLE_VERTEX_API_KEY` — Your Google Vertex AI API key
- `GOOGLE_VERTEX_MODEL` — `gemini-2.5-flash` (default), `gemini-2.5-pro`, or `gemini-2.5-flash-lite`

### Optional Regional Vertex AI Endpoint
If you prefer routing through a specific GCP project and region, also set:
- `GOOGLE_VERTEX_PROJECT_ID` — Your GCP Project ID
- `GOOGLE_VERTEX_LOCATION` — Region (default `us-central1`)

### Example Multi-Step Voice Prompts (Powered by Vertex AI)
- *"Design a brushed titanium handheld synth with a cyan dial and exploded view, send it to Poster Studio as a Swiss brutalist A2 poster titled SYNTH 01, and build a matching dark website."*
- *"Build a two-story cedar cabin with a pitched roof, add a grand piano and fireplace to the living room, switch to twilight lighting, and open cutaway view."*
- *"Create an emerald matte hypercar lowered in Tokyo dusk, park it outside my house, and switch to exterior view."*

## Run the Web App

```bash
cd terminalX26   # the folder you cloned this repository into
./start.sh
```

Open **http://127.0.0.1:5173** *(or run just the backend — it also serves the built production app at **http://127.0.0.1:8765**)*.

## Connect VoiceOS (16 MCP Tools)

In **VoiceOS → Settings → Integrations → Custom Integrations → Add**:
- **Name:** `VoiceForge OS`
- **Command:**
  ```
  /path/to/terminalX26/.venv/bin/python /path/to/terminalX26/mcp_server.py
  ```
  Replace `/path/to/terminalX26` with the full path to your clone.

## Connect All API Keys (Settings UI or `.env`)

Click **VoiceOS & APIs** in the top-right corner of the web app (or edit `.env` using `.env.example`):

| Key | Purpose |
|---|---|
| `GOOGLE_VERTEX_API_KEY` | Google Vertex AI Express Mode LLM Design Planner (`gemini-2.5-flash` / `gemini-2.5-pro`) |
| `GOOGLE_VERTEX_MODEL` | Optional Vertex Gemini model ID (defaults to `gemini-2.5-flash`) |
| `GOOGLE_VERTEX_PROJECT_ID` / `GOOGLE_VERTEX_LOCATION` | Optional — switches from Express Mode to a regional Vertex AI project endpoint |
| `ELEVENLABS_API_KEY` | ElevenLabs Flows Image API (`POST /v1/flows/image`) + optional TTS narration |
| `MESHY_API_KEY` / `TRIPO_API_KEY` / `FAL_KEY` | Image → `.GLB` 3D mesh reconstruction (falls back to instant procedural 3D meshes if blank) |
| `EXA_API_KEY` | Exa web search for merch suppliers (step 4) — *planned* |

## Deploy on Render

The repo deploys as one Render web service from [`render.yaml`](./render.yaml): the `Dockerfile` builds the frontend, then runs the FastAPI backend on Render's `$PORT`.

- **`/`** serves the redesigned UI from [`merch-studio/`](./merch-studio/). Its **Create** and **Revise** buttons need the merch design service on port 4174, which is not deployed, so on Render they report that the service is not reachable.
- **`/legacy/`** serves the earlier multi-studio app built from `frontend/`.
- **`/api`**, **`/ws`** and **`/generated`** are the backend, as before.

- **Auto-deploy:** every push to `main` triggers a new deploy.
- **API keys:** set them in the Render dashboard under the service's **Environment** tab. The in-app settings form is locked on Render (`SETTINGS_LOCKED=1`), so visitors cannot change them.
- **Data does not persist:** the free plan's disk is wiped on each deploy and restart, so `backend/data/` and generated images reset. The service also sleeps after about 15 minutes without traffic, so the first visit after that is slow.
- **VoiceOS:** the MCP server runs on your own Mac. To drive the deployed app, set `ARCHITECT_API_BASE=https://<your-service>.onrender.com` in the VoiceOS integration command.
