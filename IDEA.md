# VoiceForge — Event Merch Studio

> **One line:** Give your organisation's name and logo, and the app takes you from merch ideas to a designed product, real suppliers with quotes, and posters to promote the event.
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

## 2. Product structure: one main flow + three tabs

The **main flow** is the core of the product. It takes the user step by step from their organisation's name to merch ideas, the merch design, suppliers, and finally posters. Next to the flow are **three tabs** the user can open at any time.

```mermaid
flowchart LR
    subgraph Flow["Main flow"]
        O["1. Organisation<br/>name, event, headcount, budget"] --> I["2. Merch ideas<br/>pick from suggestions or add your own"]
        I --> D["3. Design<br/>3D mockup, move the logo, tweak"]
        D --> S["4. Suppliers<br/>search → cost + shipping → email & SMS"]
        S --> P["5. Promotion<br/>event & wayfinding posters"]
    end
    B["Tab: Brand imports<br/>logo, art, designs"] -.used by.-> Flow
    Flow -.saves to.-> A["Tab: Assets<br/>everything generated"]
    V["Tab: Venue<br/>layout, food, logistics"] <-.-> Flow
```

Every step and tab reads from and writes to one shared **Event Project**: organisation, brand imports, event details, headcount, budget, chosen merch, designs, suppliers, messages, posters, and venue plan.

### The main flow

#### Step 1 — Organisation

- **Input:** organisation name, event type, date, headcount (e.g. 350), rough budget.
- Uses whatever is in the **Brand imports** tab (logo, art, colours). If nothing is there yet, the user can upload a logo here, and it is saved to Brand imports.
- **Output:** the Event Project that every later step builds on.

#### Step 2 — Merch ideas

- **Output:** a short list of suggested merch items. Each item has a reason, a rough unit-cost band, and a fit score for this event.
  - Standard items: T-shirt, hoodie/sweater, tote bag, laptop sticker, mug.
  - Creative items: sunglasses, lanyards, enamel pins, socks, water bottles, and whatever else Gemini proposes.
- **Custom merch:** the user can describe their own item ("glow-in-the-dark wristband") or upload a reference image instead of picking from the list.
- The user **selects** the items to take forward.
- **Engine:** Vertex AI (Gemini) turns the event brief and brand colours into ranked suggestions. An offline rule-based list is the fallback.

#### Step 3 — Design

- A **3D model** of each chosen item (T-shirt, hoodie, tote, sticker, mug, sunglasses to start).
- The user can:
  - **Move, scale, and rotate the logo** on the product (drag it on the model, or say "move the logo to the left chest").
  - Change the base colour, the print colour, and where the print goes (front, back, sleeve).
  - Ask for creative variations ("make three bolder versions").
- **Output:** a PNG render of each item and a print-ready flat logo file. Both are saved to the **Assets** tab, and steps 4 and 5 use them.
- **Design elements:** search open-licence icons (Iconify) and Creative Commons images (Openverse, limited to CC0, public domain and CC BY) and add them to the merch as extra layers. Credits are saved with each design. Not Pinterest or general web images: those are mostly copyrighted and can't be scraped.
- **Engine:** procedural Three.js models, reusing the existing `mini3d.js` and Hardware studio code. ElevenLabs/Gemini images and Meshy/Tripo/fal.ai can add custom items.

#### Step 4 — Suppliers

- **Supplier search:** Exa web search finds suppliers for each item. Users can filter by location (e.g. Toronto/Ontario first), minimum order quantity, and turnaround time.
- **Extraction:** the agent reads each supplier page and pulls out unit price tiers, MOQ, print method, lead time, and shipping options. Any field it cannot find is marked *"ask in email"*, never guessed.
- **Cost calculator:** quantity × unit price + setup fees + shipping, compared side by side across suppliers and against the budget.
- **Email outreach:** one tailored quote-request email per supplier, with quantity, sizes, colours, print locations, deadline, and the print-ready logo attached.
- **SMS outreach:** for suppliers who list a phone number, a short text asking for a quote or a callback, plus follow-up reminders.
- **The user reviews and approves every email and text before it is sent.**
- **Engine:** Exa API for search and page contents, Gemini for extraction and drafting, Gmail (or a copy-to-clipboard fallback) for email, and an SMS provider such as Twilio for texts.

#### Step 5 — Promotion

- **Event poster** that shows the merch renders ("Free T-shirt + tote for every hacker").
- **Wayfinding posters** for campus: building, room, arrows, and a QR code to a map, for people who don't go to TMU. Venue details come from the **Venue** tab.
- Posters are saved to the **Assets** tab and export as PNG, SVG, and PDF.
- **Stretch goals:** a live event website and a short promo video with an ElevenLabs narrator.
- **Engine:** reuse the existing Poster studio (and Website studio for the stretch goal). Only the templates and data source change.

### The three tabs

#### Tab 1 — Brand imports

- The user imports their organisation's **logo, art, and existing designs** (PNG, SVG, PDF).
- The app pulls out the brand colours and keeps each logo version (full colour, one colour, light, dark).
- The main flow works on top of these: merch ideas use the colours, the design step places the logo, and posters use the art.

#### Tab 2 — Assets

- Everything the product has generated: merch designs and their versions, renders, print-ready files, posters, and supplier emails.
- The user can open, download, or reuse any asset, for example to put a finished T-shirt render on a new poster.

#### Tab 3 — Venue

- Organising the event venue: rooms and layout, where the merch table, check-in, and food go, and where each wayfinding poster is placed.
- **Food:** meal plan from headcount and schedule, dietary-needs summary (vegetarian, vegan, halal, allergies), caterer search and outreach (reusing the supplier step), and food cost against the budget.
- **Logistics:** event timeline and run sheet, merch delivery tracking (supplier, ETA, received yes/no), check-in and merch hand-out plan, and volunteer shifts.

---

## 3. Demo scenario (what we show judges)

**"Merch for a 350-person hackathon at TMU, start to finish, in about 3 minutes."**

1. In **Brand imports**, drop in the hackathon logo. The app picks out its colours.
2. **Organisation:** type or say *"350-person hackathon at TMU, budget $6,000, need it by March 1."*
3. **Merch ideas:** the app suggests T-shirts, stickers, totes, and one creative item. We select three and add custom sunglasses.
4. **Design:** a 3D T-shirt appears with our logo. We drag the logo to the left chest and change the shirt to black.
5. **Suppliers:** the panel fills in live with real suppliers, a price comparison table, and a total against the budget. Drafted emails and texts for the top 3 are ready to approve.
6. **Promotion:** one click makes the event poster with the shirt and tote on it, plus a wayfinding poster for the venue.
7. Open **Assets** to show everything that was made along the way.

**Wow moment:** you start with a logo and finish with a designed product, real suppliers, a costed plan, messages ready to send, and posters, all in one flow.

---

## 4. Technical stack

| Layer | Tool | Status |
|---|---|---|
| Voice control (optional) | VoiceOS MCP server (`mcp_server.py`) + browser Web Speech API | Exists — needs merch tools |
| Planner / agent | Google Vertex AI (Gemini 2.5) with offline fallback (`backend/planner.py`) | Exists — needs merch prompt and ops |
| 3D merch models | Three.js procedural models (`frontend/src/studios/mini3d.js`) | New models needed |
| Posters (website stretch) | Poster + Website studios | Exist — need event templates |
| Images, voice, SFX | ElevenLabs | Exists |
| Supplier search | **Exa API** (`EXA_API_KEY`) | New |
| Email & SMS outreach | Gemini drafting + Gmail API / clipboard fallback + SMS provider (e.g. Twilio) | New |
| App | FastAPI + WebSocket (`:8765`) + React/Vite (`:5173`) | Exists |

**Rule:** the whole demo must still load without API keys, using the offline fallbacks and cached sample data.

---

## 5. Roadmap

| Phase | Focus |
|---|---|
| **Phase 1 — now (hackathon)** | The main flow (organisation → merch ideas → design → suppliers → promotion) and the Brand imports, Assets, and Venue tabs, for one event. |
| **Phase 2** | Full event planner: budget across all costs, registration and check-in, and more venue and catering suppliers. Builds on the Venue tab. |
| **Phase 3** | Templates for different organisers (university clubs, hackathons, small-business networking nights) and reuse of suppliers across events. |

---

## 6. Team & work assignments

Three people have fixed areas. James, Ben, and Uzair are flexible: each one takes items from the **open work** list below, writes their name next to it in this file, and pushes, so two people don't pick the same thing. `frontend/src/App.jsx` and `backend/studio_engine.py` are shared files: keep your edits there small (register your panel, add your state block) and tell the team chat when you change them.

**App shell:** the layout is built in `frontend/src/shell/` (the stepper, step pages, tabs, and event summary). Each step and tab has its own file in `frontend/src/steps/` or `frontend/src/tabs/` with a working first version you can take over. The shared Event Project lives in `frontend/src/shell/project.js` (browser storage for now; backend core swaps it for the API). Placeholders are marked in the UI: supplier search shows sample rows, and nothing is sent.

**Design:** the product structure in section 2 (the main flow plus the Brand imports, Assets, and Venue tabs) is the design we build. The earlier design brief and mockups in `design/` and `merch-studio/` are superseded: don't build from them.

### Fixed areas

| Owner | Area | What to build | Main files |
|---|---|---|---|
| **Arjun** | Step 3 — Design | 3D models for T-shirt, hoodie, tote, sticker, mug, and sunglasses. Logo as a decal you can drag, scale, and rotate. Base and print colours. Front/back/sleeve placement. Voice commands for the 3D studio ("move the logo to the left chest"). PNG renders and print-ready logo export, saved to Assets. | `frontend/src/steps/DesignStep.jsx`, `frontend/src/shell/MerchArt.jsx`, `frontend/src/studios/mini3d.js`, `mcp_server.py` |
| **Kash** | Step 4 — Suppliers, outreach & SMS | Exa search for each merch item, filtered by location, MOQ, and turnaround. Extract price tiers, MOQ, lead time, shipping, contact email, and phone into a standard supplier record. Cost calculator and comparison against the budget. Agent that drafts one quote-request email per supplier, plus SMS for suppliers with a phone number (quote request and follow-up reminders). Review/approve/send UI. Cached sample results for offline demos. Make search and outreach reusable for any category (Ishaq uses them for caterers). | `backend/suppliers.py`, `backend/outreach.py`, `frontend/src/steps/SuppliersStep.jsx` |
| **Ishaq** | Tab 3 — Venue | Venue layout (rooms, merch table, check-in, food, poster spots). **Food:** meal plan, dietary-needs summary, caterer search and outreach (reusing Kash's), food cost. **Logistics:** run sheet, merch delivery tracking, check-in and hand-out plan, volunteer shifts. | `backend/venue.py`, `frontend/src/tabs/VenueTab.jsx` |

### Open work (James, Ben, Uzair — pick any)

Write your name in the **Taken by** column before you start.

| Area | What to build | Main files | Taken by |
|---|---|---|---|
| Backend core | The **Event Project** data model (organisation, brand imports, event info, headcount, budget, chosen merch, designs, suppliers, messages, posters, venue), API routes, WebSocket sync, and the app shell: the 5-step flow plus the three tabs. **Do this first: everyone else depends on it.** | `backend/studio_engine.py`, `backend/app.py` | |
| Step 1 — Organisation | Form for name, event type, date, headcount, and budget. Logo upload that saves into Brand imports. | `frontend/src/steps/OrganisationStep.jsx` | |
| Step 2 — Merch ideas | Gemini merch suggestions from the event and brand colours, with reasons and cost bands. Custom-merch input. Selection that feeds step 3. | `backend/ideation.py`, `frontend/src/steps/IdeasStep.jsx` | |
| Step 5 — Promotion | Event poster that shows the merch renders. Wayfinding poster (building, room, arrows, QR code) using Venue details. PNG/SVG/PDF export to Assets. Stretch: event website and promo video. | `frontend/src/steps/PromotionStep.jsx` | |
| Tab 1 — Brand imports | Upload logo, art, and designs (PNG/SVG/PDF). Extract brand colours. Keep logo versions. | `backend/brand.py`, `frontend/src/tabs/BrandTab.jsx` | |
| Tab 2 — Assets | Library of everything generated: designs and versions, renders, print files, posters, emails. Open, download, reuse. | `frontend/src/tabs/AssetsTab.jsx` | |
| Planner & voice | Update the Gemini planner prompt and offline fallback for the flow and tabs. Add matching MCP tools for VoiceOS. | `backend/planner.py`, `mcp_server.py` | |
| Demo & QA | Add `EXA_API_KEY` and SMS keys to `.env.example`, write the demo script, record a backup video, and run rehearsals. | `README.md`, `.env.example`, `start.sh` | |
| Pitch | Pitch slides and the story for the judges. | — | |

### Hand-offs (agree on these first)

- **Backend core → everyone (day 1):** the Event Project JSON shape and the API routes, so everyone can build against fake data. Ishaq adds the `venue` block.
- **Brand imports → Organisation, Merch ideas, Design, Promotion:** logo files and brand colours.
- **Merch ideas → Arjun:** the selected-merch list format (item type, colour, notes).
- **Arjun → Kash, Promotion, Assets:** render PNGs and the print-ready logo file, at known paths in the Event Project.
- **Kash → Ishaq:** the supplier record format and search/outreach functions that take any category.
- **Ishaq → Promotion:** venue, room, and schedule details for the wayfinding posters.

### Working agreement

- One branch per person (for example `arjun/merch-studio`), merged into `main` when it works.
- Nothing may require an API key to load: every step needs an offline fallback or cached sample data.
- No email or SMS is sent without the user clicking **Approve**.
- Supplier prices come only from real pages. If a price is unknown, mark it unknown instead of inventing it.
