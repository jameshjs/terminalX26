# plan-flow: working prototype of the main flow (Kash, Step 4)

Served at **`/plan/`** by the FastAPI backend. Plain HTML/JS, no build step.

1. **Organisation**: name, event, logo upload (or a text logo). Preloaded with **Units** (lead sponsor) as the demo brand. The Units logo is loaded from units.school and drawn as a one-colour mask, so it needs internet.
2. **Merch**: T-shirt, tote, sticker, poster, mug + quantities, event date, budget, 1–2 business-day safety buffer.
3. **Design**: logo on each product (SVG mockups, colour swatches). Placeholder until Arjun's 3D step lands.
4. **Suppliers**: calls `POST /api/suppliers/plan` (`backend/suppliers.py`) and shows 3 plans (best value / safest timing / one-stop): who makes what, unit price, order-by date, pickup vs shipped, total with 13% HST, budget left, buffer, backups, quantity-tier tips, and which vendors need a quote.

## Supplier data

`backend/supplier_data/toronto.json`: 10 Toronto/Canadian vendors × tshirt / tote / sticker / poster / mug.

- Each price has `price_confidence`: `"published"` (from the vendor's page) or `"estimate"`. Most Toronto print shops are quote-only, so **most prices are estimates** and the UI tags them "Est. price" / "Quote needed".
- ⚠️ Team rule (IDEA.md): *prices come only from real pages; unknown = unknown*. These estimates are a placeholder for the offline demo until Exa search + extraction or real quotes replace them.
- Published facts used: Sticker Mule ships to Canada with duties included; Custom Ink "Available in Canada" has free ~2-week shipping, no extra duties; Artik ~2 working weeks production; Jukebox has Toronto pickup.

## API

```
POST /api/suppliers/plan     {"items":[{"type":"tshirt","qty":50}], "budget":2500, "event_date":"2026-12-12", "buffer_days":2}
GET  /api/suppliers/vendors
```

400 with `detail` for bad input (no items, bad date, past event, qty ≤ 0). Items no vendor can make in time come back in `unfulfillable[]` with the earliest possible date.
