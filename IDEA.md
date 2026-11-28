# VoiceForge OS — Universal Voice-to-Creation OS (2D, Web, Media & 3D)

> **Core Thesis:** Creative work shouldn't be trapped inside a dozen separate apps — and it shouldn't force everything into 3D when a clean 2D design is faster, sharper, or more useful. **VoiceForge OS** is a **Universal Voice-Native Creation Studio** powered by **VoiceOS (MCP)**, **Google Vertex AI (Gemini Design Planner)**, **ElevenLabs (Images + Voice + Audio)**, and modular **2D / Web / Code / 3D Engines**.
>
> **Start flat in 2D, ship in 2D — or lift any creation into 3D only when you want.**

---

## 1. The Big Philosophy: "2D-First Freedom, Optional 3D Depth"

Most tools either trap you in flat pixels or force clunky 3D workflows on every idea. **VoiceForge OS** treats **2D graphic design, websites/UI, pitch decks, blueprints, brand systems, audio/motion, AND 3D spatial models** as equal first-class mediums inside **one spoken loop**:

1. **Speak Intent (VoiceOS MCP + Live Mic + Cursor Pointing)**
   - Talk naturally — *"Design a minimalist Swiss poster for a Tokyo jazz festival"*, *"Build a dark SaaS landing page with a pricing toggle"*, *"Draft a 5-slide product pitch deck"*, *"Sketch a 2D apartment floorplan"*, or *"Design a brushed-titanium audio recorder."*
2. **Multi-Step Design Planning (Google Vertex AI + Offline Fallback)**
   - **Google Vertex AI Express Mode (`GOOGLE_VERTEX_API_KEY`)** decomposes complex, open-ended voice briefs into clean, structured design edits across any studio — with an instant offline rule-based fallback when no key is set.
3. **Right-Sized Output (Pure 2D, Live Code, Audio/Motion, or 3D)**
   - **Pure 2D & Vector Engine:** Crisp typography, Swiss grids, flat editorial layouts, brand palettes, UI wireframes, 2D floorplans, hardware schematics, and slide decks — instant, razor-sharp, zero 3D overhead.
   - **ElevenLabs Multimodal Engine:** Generates photography, editorial illustrations, textures, moodboards, brand visuals (`/v1/flows/image`), voiceovers (TTS), and sound design (SFX).
   - **Live Web & App Engine:** Real responsive HTML/CSS/React layouts you can click, inspect on Desktop/Tablet/Mobile, and export directly to production code.
   - **Optional 3D & CAD Elevation (Three.js + Meshy / Tripo3D / fal.ai):** Whenever you *do* want depth — houses, interiors, hardware enclosures, concept cars, or 3D hero pieces — elevate any 2D concept image, blueprint, or prompt straight into an interactive `.GLB` / 3D-printable `.STL` mesh.
4. **Shared Asset Vault & Cross-Medium Continuity**
   - Every color palette, ElevenLabs image, typography system, 2D vector, slide, website section, voiceover, and optional 3D model lives in **one shared Vault** so assets flow effortlessly across mediums.

```mermaid
flowchart TD
    V["VoiceOS (macOS MCP) + Live Mic + Pointing"] --> O["Google Vertex AI Design Planner (Express Mode API Key + Offline Fallback)"]
    O --> G["Unified Document & Asset Graph (WebSocket Live Sync)"]

    subgraph AI["Multimodal Generation Layer"]
        EL["ElevenLabs Hub (Flows Images • Moodboards • TTS • SFX)"]
        M3D["Optional 3D Mesh Engine (Meshy • Tripo3D • fal.ai • Procedural)"]
        EL -->|"Optional 2D -> 3D Lift"| M3D
    end

    O <--> AI
    AI --> G

    subgraph Studios2D["2D, Web & Media Studios (Zero 3D Required)"]
        D1["2D Posters, Print & Social Kits"]
        D2["Websites, Mobile UI & Wireframes"]
        D3["Brand Kits, Moodboards & Pitch Decks"]
        D4["2D Floorplans, Schematics & Diagrams"]
        D5["Motion Graphics, Video & Audio Narrations"]
    end

    subgraph Studios3D["Optional 3D & Spatial Studios"]
        T1["Architecture & Interiors (Houses • Rooms)"]
        T2["Industrial Hardware (CAD • Exploded • 3D Print)"]
        T3["Automotive & Mobility (Cars • Concepts)"]
    end

    G --> Studios2D
    G --> Studios3D
    Studios2D <-->|"Promote 2D -> 3D or Embed 3D -> 2D"| Studios3D
    Studios2D --> E1["Exports: .PNG • .SVG • .PDF • HTML/React • .MP4/.MP3"]
    Studios3D --> E2["Exports: .GLB • .STL/.STEP • .USDZ"]
```

---

## 2. Creation Studios Across 2D, Web, Media & 3D

### A. Pure 2D, Web & Media Studios *(Fast, Crisp, Immediately Ship-Ready)*

1. **2D Graphic, Poster & Social Campaign Studio**
   - **Speak it:** *"Make a clean flat Bauhaus exhibition poster on warm cream paper"*, *"Generate a moody film-grain hero photo with ElevenLabs"*, *"Adapt this A2 poster into an Instagram carousel, YouTube thumbnail, and square album cover."*
   - **Outputs:** High-DPI `.PNG`, editable `.SVG`, print-ready `.PDF` (with optional live 3D layer only if toggled on).

2. **Website, Landing Page & Mobile UI Studio**
   - **Speak it:** *"Design a minimal editorial portfolio website in light mode"*, *"Build a dark AI startup landing page with bento cards and pricing tiers"*, *"Switch to mobile view and make the headline punchier."*
   - **Outputs:** Live clickable Desktop / Tablet / Mobile preview + clean standalone `.HTML` and **React `.JSX`** code export. Supports flat 2D photography/illustrations OR optional live 3D hero embeds.

3. **Brand Identity, Moodboards & Pitch Deck Studio *(Expansion)***
   - **Speak it:** *"Create a brand kit for a Kyoto matcha & ceramics studio — earth tones, serif display type, 4 ElevenLabs editorial moodboard photos, and a 6-slide pitch deck."*
   - **Outputs:** Reusable color/type tokens applied across every other studio, shareable brand sheets, and exportable slide decks (`.PDF` / HTML slides).

4. **2D Blueprints, Technical Schematics & System Diagrams *(Expansion)***
   - **Speak it:** *"Draft a 2D two-bedroom apartment floorplan with dimensions"*, *"Draw an orthographic front/side spec sheet for a 64mm aluminum recorder"*, *"Sketch a clean SaaS architecture diagram."*
   - **Outputs:** Precision vector `.SVG`/`.PDF` blueprints — with a one-command *"Extrude to 3D"* bridge whenever you want to walk inside or 3D-print it.

5. **Voiceover, Soundscapes & Motion Teasers *(Expansion)***
   - **Speak it:** *"Animate this poster headline into a 10-second vertical launch reel with an ElevenLabs narrator and subtle ambient synth."*
   - **Outputs:** `.MP3` narration, Web Audio soundscapes, and animated `.MP4` social/launch teasers.

---

### B. Optional 3D & Spatial Studios *(When You Want Depth, Walkthroughs, or Physical Prototypes)*

6. **Architecture & Interior Spaces *(Houses, Rooms, Landscapes)***
   - Multi-story parametric houses, interior rooms & furniture, cutaway Dollhouse view, `WASD` first-person walkthrough, lighting presets, and `.GLB` / `.USDZ` export.
7. **Industrial Hardware & Product CAD *(Gadgets, Enclosures, 3D Print)***
   - Millimeter-exact hardware assemblies (`AI Recorder`, `Acoustic Pod`, `Watch`, `Pocket Cinema`, `Drone Controller`), CMF finishes, **Exploded Assembly View** (internal PCB & battery), and 3D-printable **`.STL` + `.GLB`** export.
8. **Automotive & Mobility Studio *(Concept Cars, SUVs, Hypercars)***
   - Modular vehicle silhouettes, clearcoat/matte/metallic paint, stance/wheel/aero tuning, reflective studio cycloramas (`Tokyo Dusk`, `Dark Studio`, `Desert Sun`), and `.GLB` export.

---

## 3. Seamless 2D ↔ 3D Continuity (Example Flows)

### Flow 1: 100% 2D Launch Campaign *(Zero 3D Needed)*
1. Speak a **brand vibe** → ElevenLabs generates hero visuals + Studio sets typography & palette.
2. Dictate a **flat 2D editorial poster** + **social story variants** → export `.PNG` & `.SVG`.
3. Say *"Turn this poster's style into a responsive website"* → live Desktop/Mobile site builds instantly → export `.HTML` / React `.JSX`.
4. Add an **ElevenLabs voiceover** for the promo reel.

### Flow 2: 2D Sketch → 3D Physical Prototype → Web Launch
1. Start with a **2D orthographic spec / ElevenLabs concept image** of a hardware gadget.
2. Say *"Build this in Hardware Studio with brushed titanium and show the exploded view"* → export 3D-printable `.STL`.
3. Say *"Send this to Poster Studio as an A2 Swiss poster"* → export `.PNG`/`.SVG`.
4. Say *"Build a dark product launch website with this live 3D model"* → export `.HTML`/`.JSX`.

### Flow 3: Dream Home + Lifestyle
1. Start from a **2D blueprint** or **3D Modern Villa** → open cutaway view to furnish rooms by voice.
2. Design a **concept electric coupe** in Automotive Studio → say *"Park this car outside my house."*
3. Generate custom hero pieces with **ElevenLabs Image → 3D Mesh (Meshy / Tripo3D / fal.ai)**.

---

## 4. Technical Stack

- **Voice Control:** macOS **VoiceOS** via local stdio MCP server (`mcp_server.py`, 16 live tools) + in-browser Web Speech API dictation.
- **LLM Design Planner:** **Google Vertex AI Express Mode** (`GOOGLE_VERTEX_API_KEY`, `gemini-2.5-flash` / `gemini-2.5-pro`, optional regional Project/Location) with automatic offline rule-based fallback.
- **Visual & Audio AI:** **ElevenLabs Flows Image API** (`/v1/flows/image`) + **ElevenLabs TTS / SFX**.
- **Optional 3D Mesh AI:** **Meshy**, **Tripo3D**, and **fal.ai (Trellis 2 / Meshy)** converting concept images into `.GLB` meshes, backed by an instant procedural Three.js engine.
- **Live App Stack:** FastAPI + WebSocket real-time state sync + React + Vite + Three.js (`GLTFLoader`, `GLTFExporter`, `STLExporter`) + Canvas/SVG 2D exporters + standalone HTML/React code generators.

---

## 5. Phased Roadmap

| Phase | Status | Focus | Highlights |
|---|---|---|---|
| **Phase 1** | Built | 3D Architecture + VoiceOS Core | Houses & interiors by voice, cutaway/walkthrough/blueprint cameras, VoiceOS MCP, ElevenLabs Flows Image → 3D Mesh pipeline. |
| **Phase 2** | Built | **Multi-Studio OS + Google Vertex AI Planner** | Unified 5-studio app (`Houses`, `Hardware`, `Cars`, `2D/3D Posters`, `Websites`), Shared Vault, `.STL`/`.GLB`/`.PNG`/`.SVG`/`.HTML`/`.JSX` exports, and **Google Vertex AI Express Mode Planner** with offline fallback. |
| **Phase 3** | Next | **Deep 2D Creative Suites** | Full **2D Brand Kit & Moodboard Studio**, **Voice-to-Pitch-Deck / Storyboard Studio**, **Interactive 2D Floorplan & Diagram Canvas** (with one-click *"Lift to 3D"*), drag-and-drop 2D poster layers, and multi-page website builder. |
| **Phase 4** | Vision | **Motion, Audio & Multiplayer** | Animated 2D/3D launch reels with ElevenLabs voiceover & SFX, cursor-hover *"put that there"* across 2D & 3D, 3-up voice branching variations, `.USDZ` AR export, and live multiplayer co-design. |
