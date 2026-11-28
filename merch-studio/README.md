> **Superseded.** This was an earlier design direction. The product design is now the main flow and three tabs described in [`IDEA.md`](../IDEA.md) (section 2). Don't build new work from this folder.

# Merch Studio (working copy of the redesigned UI)

The redesigned VoiceForge screens from [`design/preview/`](../design/preview/), with Merch Studio
connected to a merch design service: you pick a product, type a brief, and the service designs the
artwork.

## What you need

A merch design service listening on `127.0.0.1:4174` that provides these routes:

| Request | Result |
|---|---|
| `GET /api/merch/designs` | `{"available": true}` when it can design |
| `POST /api/merch/designs` with `{"product", "brief"?, "previous_id"?}` | A new design job (with `previous_id`, a revision of that design) |
| `GET /api/merch/designs/{id}` | The job: status, title, description, palette, artwork link |
| `GET /api/merch/designs/{id}/versions` | The original and its revisions |
| `GET /api/merch/designs/{id}/art?download=1` | The 300 PPI PNG |

That service is **not part of this repository** and is not deployed with it. Without it, the pages
load and Merch Studio says the design service is not reachable.

## Run

Serve this folder on port 4175. The service this was built against only accepts pages served from
`127.0.0.1` or `localhost` on ports 4173 and 4175.

```bash
python3 -m http.server 4175 --bind 127.0.0.1 --directory merch-studio
```

Open http://127.0.0.1:4175/.

## The event flow (the site's first page)

The exception to the note above: `index.html` opens **`Onboarding.html`** (`onboarding.js`, with
`merch-core.js` shared with Home), which follows the new structure in IDEA.md section 2 so the
deployed site has a working flow until the React app gets it. It runs entirely in the browser and
needs no service or API key.

**Main flow**
1. **Organisation:** name, logo (saved to Brand imports; or the example Tokyo Jazz logo; or a
   wordmark made from the name), event type, date, headcount, rough budget, and the goal.
2. **Merch ideas:** Gemini ranks the items for this event (`POST /api/merch/ideas`,
   `backend/ideation.py`; needs `GEMINI_API_KEY` from Google AI Studio, or the Vertex
   `GOOGLE_API_KEY`. Uses `gemini-flash-lite-latest`, about 2 s, with fallbacks when busy). Each is drawn with the logo, with a reason, a fit rating and a relative cost
   band (never prices), plus a few creative extras. Without a key or a server, built-in rules take
   over and the page says so. Custom items can be added; they go straight to suppliers.
3. **Design:** a 2D stand-in for the 3D studio. Every item with the logo on it; base colour, logo
   colour (Auto picks white or black when contrast is low), size, centre or left chest, PNG export.
4. **Suppliers:** a hand-off for supplier search: the order with quantities (from the headcount),
   colours and print details, the budget, and a CSV order sheet and logo download.
5. **Promotion:** event poster with the merch renders, wayfinding poster (building, room, arrow,
   QR code to the map, high-visibility colours), and the event website (stretch). PNG, SVG, HTML.

**Tabs:** Brand imports (logo, logo versions, brand colours, art), Assets (everything made, with
downloads), and Venue (building, room and map link used by the wayfinding poster; layout, food and
logistics still to come).

**Home** (`Main.html`, `home.js`) shows the event's own drop with its logo. Without an event it
asks you to set one up; Tokyo Jazz only appears if you chose the example logo.

Everything is kept in `localStorage` (`voiceforge:event`) on the visitor's device. Nothing is
uploaded.

## What is connected

- **Merch Studio** (`studio.js`): choose T-shirt, Cap, Tote bag, Sticker, Poster or Mug; type a
  brief or leave it blank; **Create** asks the service for artwork and shows it on the product;
  **Revise** changes the design that is showing; **Versions** reopens earlier ones;
  **Download print file** saves the PNG. `?job=<id>` opens a saved design.

Each Create or Revise is one design request to the service, which may be billed to whoever runs it.
Nothing starts one automatically, and failures are not retried.

## What is not connected

- Collections, Brand Kit, 3D Print and Venue are still drawings.
- In Merch Studio the print-area switch and garment colours are visual only, and export is PNG only.
- Hoodies, socks and 3D prints are not offered.
- This folder is separate from the deployed app in `frontend/` and `backend/`; the deployment does
  not serve it.

## Tested

Opening a saved design, switching versions, the Home tiles and the dark pages were checked against
a running service. Creating and revising a design are wired but have not been run end to end.
