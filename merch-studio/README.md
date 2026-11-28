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

## What is connected

- **Home** (`home.js`): a category tile, or typing in the voice bar and pressing Enter, opens Merch
  Studio with that product and brief. Nothing is created from Home.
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
