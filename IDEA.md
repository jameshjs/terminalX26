# VoiceForge — Event Merch Studio

> **One line:** Upload your logo, say what your event is, and get merch ideas, 3D mockups with your logo on them, promo posters, and supplier quotes with outreach emails already drafted.
>
> **Long-term goal:** an all-in-one event planner for club events, hackathons, and small-business networking nights. **We start with the merch pipeline**, because merch is the most visible part of running an event and the part that usually takes the most work.

---

## 1. The problem

Say we are organising a hackathon at TMU for 300 people, and it grows to 350. We need:

- T-shirts for every attendee
- Laptop stickers
- Tote bags with our logo
- Posters around campus so visitors who don't go to TMU can find the venue

Today that means a design tool for the mockups, a separate tool for posters, hours of searching for suppliers, a spreadsheet to compare prices and shipping, and one email at a time to ask for quotes. No single tool connects those steps.

---

## 2. The merch pipeline (4 steps)

```mermaid
flowchart LR
    I["1. Ideate<br/>logo + org name → merch ideas"] --> D["2. Design<br/>3D mockup, move the logo, tweak"]
    D --> P["3. Promote<br/>poster • event website • promo video"]
    D --> S["4. Source<br/>Exa supplier search → cost + shipping → drafted emails"]
    P -.uses merch renders.-> D
```

Each step reads from one shared **Event Project** (organisation name, logo, colours, event details, headcount, chosen merch). Step 3 and step 4 can run in either order after step 2.

### Step 1 — Ideation

- **Input:** organisation name, logo (PNG/SVG), event type, headcount (e.g. 350), date, rough budget.
- **Output:** a short list of suggested merch items. Each item has a reason, a rough unit-cost band, and a fit score for this event.
  - Standard items: T-shirt, hoodie/sweater, tote bag, laptop sticker, mug.
  - Creative items: sunglasses, lanyards, enamel pins, socks, water bottles, and whatever else Gemini proposes.
- **Custom merch:** the user can describe their own item ("glow-in-the-dark wristband") or upload a reference image instead of picking from the list.
- **Engine:** Vertex AI (Gemini) turns the event brief and logo colours into ranked suggestions. An offline rule-based list is the fallback.

### Step 2 — Design

- A **3D model** of each chosen item (T-shirt, hoodie, tote, sticker, mug, sunglasses to start).
- The user can:
  - **Move, scale, and rotate the logo** on the product (drag it on the model, or say "move the logo to the left chest").
  - Change the base colour, the print colour, and where the print goes (front, back, sleeve).
  - Ask for creative variations ("make three bolder versions").
- **Output:** a PNG render of each item (used in step 3) and a print-ready flat logo file for suppliers (used in step 4).
- **Engine:** procedural Three.js models, reusing the existing `mini3d.js` and Hardware studio code. ElevenLabs/Gemini images and Meshy/Tripo/fal.ai can add custom items.

### Step 3 — Promotion

- **Event poster** that shows the merch renders ("Free T-shirt + tote for every hacker").
- **Wayfinding posters** for campus: building, room, arrows, and a QR code to a map, for people who don't go to TMU.
- **Live event website:** a landing page with date, venue, schedule, merch preview, and a registration button. Exports as HTML/React.
- **Promo video (stretch goal):** a short vertical reel of the merch on a turntable with an ElevenLabs narrator and sound effects.
- **Engine:** reuse the existing Poster and Website studios. Only the templates and data source change.

### Step 4 — Suppliers, cost, and outreach

- **Supplier search:** Exa web search finds suppliers for each item. Users can filter by location (e.g. Toronto/Ontario first), minimum order quantity, and turnaround time.
- **Extraction:** the agent reads each supplier page and pulls out unit price tiers, MOQ, print method, lead time, and shipping options. Any field it cannot find is marked *"ask in email"*, never guessed.
- **Cost calculator:** quantity × unit price + setup fees + shipping, compared side by side across suppliers and against the budget.
- **Agentic email drafting:** one tailored quote-request email per supplier, with quantity, sizes, colours, print locations, deadline, and the logo attached. **The user reviews and approves every email before it is sent.**
- **SMS outreach:** for suppliers who list a phone number, the agent drafts a short text asking for a quote or a callback, and sends follow-up reminders. Same rule: nothing is sent until the user approves it.
- **Engine:** Exa API for search and page contents, Gemini for extraction and drafting, Gmail (or a copy-to-clipboard fallback) for email, and an SMS provider such as Twilio for texts.

---

## 3. Demo scenario (what we show judges)

**"Merch for a 350-person hackathon at TMU, start to finish, in about 3 minutes."**

1. Upload the hackathon logo and type or say: *"350-person hackathon at TMU, budget $6,000, need it by March 1."*
2. The app suggests T-shirts, stickers, totes, and one creative item. We add custom sunglasses.
3. A 3D T-shirt appears with our logo. We drag the logo to the left chest and change the shirt to black.
4. One click makes the event poster with the shirt and tote on it, plus a wayfinding poster for the venue.
5. The supplier panel fills in live: real suppliers, a price comparison table, and a total against the budget.
6. Drafted emails appear for the top 3 suppliers, ready to approve and send.

**Wow moment:** you start with a logo and finish with real suppliers, a costed plan, and emails ready to send, and the posters and website come along without any extra work.

---

## 4. Technical stack

| Layer | Tool | Status |
|---|---|---|
| Voice control (optional) | VoiceOS MCP server (`mcp_server.py`) + browser Web Speech API | Exists — needs merch tools |
| Planner / agent | Google Vertex AI (Gemini 2.5) with offline fallback (`backend/planner.py`) | Exists — needs merch prompt and ops |
| 3D merch models | Three.js procedural models (`frontend/src/studios/mini3d.js`) | New models needed |
| Posters & website | Poster + Website studios | Exist — need event templates |
| Images, voice, SFX | ElevenLabs | Exists |
| Supplier search | **Exa API** (`EXA_API_KEY`) | New |
| Email & SMS outreach | Gemini drafting + Gmail API / clipboard fallback + SMS provider (e.g. Twilio) | New |
| App | FastAPI + WebSocket (`:8765`) + React/Vite (`:5173`) | Exists |

**Rule:** the whole demo must still load without API keys, using the offline fallbacks and cached sample data.

---

## 5. Roadmap

| Phase | Focus |
|---|---|
| **Phase 1 — now (hackathon)** | The 4-step merch pipeline for one event. |
| **Phase 2 — food & logistics started now (Ishaq)** | Event planner: budget across all costs, catering and venue suppliers, food planning, logistics and run sheet, registration and check-in, volunteer schedule. |
| **Phase 3** | Templates for different organisers (university clubs, hackathons, small-business networking nights) and reuse of suppliers across events. |

---

## 6. Team & work assignments

Three people have fixed areas. James, Ben, and Uzair are flexible: each one takes items from the **open work** list below, writes their name next to it in this file, and pushes, so two people don't pick the same thing. `frontend/src/App.jsx` and `backend/studio_engine.py` are shared files: keep your edits there small (register your panel, add your state block) and tell the team chat when you change them.

**UI:** every screen follows the look in [`design/DESIGN-BRIEF.md`](design/DESIGN-BRIEF.md), with clickable mockups in [`design/preview/`](design/preview/).

### Fixed areas

| Owner | Area | What to build | Main files |
|---|---|---|---|
| **Arjun** | Step 2 — 3D design | 3D models for T-shirt, hoodie, tote, sticker, mug, and sunglasses. Logo as a decal you can drag, scale, and rotate. Base and print colours. Front/back/sleeve placement. Voice commands for the 3D studio ("move the logo to the left chest"). PNG renders and print-ready logo export. | `frontend/src/steps/MerchStudio.jsx` (new), `frontend/src/studios/mini3d.js`, `mcp_server.py` |
| **Kash** | Step 4 — Supplier search, outreach & SMS | Exa search for each merch item, filtered by location, MOQ, and turnaround. Extract price tiers, MOQ, lead time, shipping, contact email, and phone into a standard supplier record. Cost calculator and comparison against the budget. Agent that drafts one quote-request email per supplier, plus SMS for suppliers with a phone number (quote request and follow-up reminders). Review/approve/send UI. Cached sample results for offline demos. Make search and outreach reusable for any category (Ishaq uses them for caterers). | `backend/suppliers.py` (new), `backend/outreach.py` (new), `frontend/src/steps/SuppliersStep.jsx` (new), `frontend/src/steps/OutreachStep.jsx` (new) |
| **Ishaq** | Event planning — food & logistics | **Food:** meal plan from headcount and schedule, dietary-needs summary (vegetarian, vegan, halal, allergies), caterer search and outreach (reusing Kash's search and outreach), and food cost against the budget. **Logistics:** event timeline and run sheet, room and venue checklist, merch delivery tracking (supplier, ETA, received yes/no), check-in and merch hand-out plan, volunteer shifts, and where each wayfinding poster goes. | `backend/event_planner.py` (new), `frontend/src/steps/EventPlanStep.jsx` (new) |

### Open work (James, Ben, Uzair — pick any)

Write your name in the **Taken by** column before you start.

| Area | What to build | Main files | Taken by |
|---|---|---|---|
| Backend core | The **Event Project** data model (org, logo, colours, event info, headcount, chosen merch, suppliers, messages, food, logistics), API routes, WebSocket sync, and the 4-step navigation shell. **Do this first: everyone else depends on it.** | `backend/studio_engine.py`, `backend/app.py` | |
| Step 1 — Ideation | Onboarding form (name, logo upload, event type, headcount, date, budget). Extract the logo colours. Gemini merch suggestions with reasons and cost bands. Custom-merch input. Pick list that feeds step 2. | `backend/ideation.py` (new), `frontend/src/steps/IdeationStep.jsx` (new) | |
| Step 3 — Promotion | Event poster that shows the merch renders. Wayfinding poster (building, room, arrows, QR code). Event website (date, venue, schedule, merch, register). Stretch: promo reel with ElevenLabs narration. | `frontend/src/studios/PosterStudio.jsx`, `frontend/src/studios/WebsiteStudio.jsx` | |
| Planner & voice | Update the Gemini planner prompt and offline fallback for merch and event commands. Add matching MCP tools for VoiceOS. | `backend/planner.py`, `mcp_server.py` | |
| Demo & QA | Add `EXA_API_KEY` and SMS keys to `.env.example`, write the demo script, record a backup video, and run rehearsals. | `README.md`, `.env.example`, `start.sh` | |
| Pitch | Pitch slides and the story for the judges. | — | |

### Hand-offs (agree on these first)

- **Backend core → everyone (day 1):** the Event Project JSON shape and the API routes, so everyone can build against fake data. Ishaq adds the `food` and `logistics` blocks.
- **Ideation → Arjun:** the chosen-merch list format (item type, colour, notes).
- **Arjun → Promotion, Kash:** render PNGs and the print-ready logo file, at known paths in the Event Project.
- **Kash → Ishaq:** the supplier record format and search/outreach functions that take any category.
- **Promotion ↔ Ishaq:** venue, room, and schedule details for the website and wayfinding posters.

### Working agreement

- One branch per person (for example `arjun/merch-studio`), merged into `main` when it works.
- Nothing may require an API key to load: every step needs an offline fallback or cached sample data.
- No email or SMS is sent without the user clicking **Approve**.
- Supplier prices come only from real pages. If a price is unknown, mark it unknown instead of inventing it.
