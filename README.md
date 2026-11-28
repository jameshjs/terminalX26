# VoiceForge OS — Universal Voice-Native Designing Tool (2D, Web & 3D)

> **Full Product Vision & Concept Blueprint:** See [`IDEA.md`](./IDEA.md) for the complete VoiceForge OS vision — a single 2D-first, 3D-optional voice designing tool powered by VoiceOS, Google Vertex AI, ElevenLabs, and 3D mesh engines.

One VoiceOS-connected designing web app for **2D/3D Posters & Brand Graphics**, **Live Responsive Websites**, **Houses & Interiors**, **Industrial Hardware (CAD & `.STL`)**, and **Concept Cars** — powered by **VoiceOS (MCP)**, **Google Vertex AI (Gemini Design Planner)**, **ElevenLabs Flows Image + TTS**, and optional **Meshy / Tripo3D / fal.ai** 3D mesh reconstruction.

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
cd /Users/arjunbehl/Developer/CANtutorial/terminalX26
./start.sh
```

Open **http://127.0.0.1:5173** *(or run just the backend — it also serves the built production app at **http://127.0.0.1:8765**)*.

## Connect VoiceOS (16 MCP Tools)

In **VoiceOS → Settings → Integrations → Custom Integrations → Add**:
- **Name:** `VoiceForge OS`
- **Command:**
  ```
  /Users/arjunbehl/Developer/CANtutorial/terminalX26/.venv/bin/python /Users/arjunbehl/Developer/CANtutorial/terminalX26/mcp_server.py
  ```

## Connect All API Keys (Settings UI or `.env`)

Click **VoiceOS & APIs** in the top-right corner of the web app (or edit `.env` using `.env.example`):

| Key | Purpose |
|---|---|
| `GOOGLE_VERTEX_API_KEY` | Google Vertex AI Express Mode LLM Design Planner (`gemini-2.5-flash` / `gemini-2.5-pro`) |
| `GOOGLE_VERTEX_MODEL` | Optional Vertex Gemini model ID (defaults to `gemini-2.5-flash`) |
| `GOOGLE_VERTEX_PROJECT_ID` / `GOOGLE_VERTEX_LOCATION` | Optional — switches from Express Mode to a regional Vertex AI project endpoint |
| `ELEVENLABS_API_KEY` | ElevenLabs Flows Image API (`POST /v1/flows/image`) + optional TTS narration |
| `MESHY_API_KEY` / `TRIPO_API_KEY` / `FAL_KEY` | Image → `.GLB` 3D mesh reconstruction (falls back to instant procedural 3D meshes if blank) |
