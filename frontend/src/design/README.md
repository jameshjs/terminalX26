# Design step: Gemini designs and 3D models

The Design step (`../steps/DesignStep.jsx`) shows each item with the organisation's logo. The
logo is hardcoded for now: it is always the built-in units logo (`logo.js`), and its red, yellow
and blue are the brand colours. When Gemini artwork exists, the logo sits above it on the item.

## One box, and Gemini decides

`ArtCard.jsx` has one text box and one button. Type what you want in plain words. The first
time, that creates the artwork (T-shirt, tote bag, sticker and mug). After that, each request
goes to Gemini's decision (`quickDecision` in `service.js`), which picks what to do:

- change the item's own colour ("make the t-shirt navy");
- move or resize the print ("put it on the left chest", "make it bigger");
- recolour the artwork, or undo or reset those recolours;
- or, for anything else (new words, an added or removed part), make a design change, saved as a
  new version.

The first four are applied at once in the browser. Earlier versions can be reopened, and
**Download print file** saves the 300 PPI PNG. There are no manual sliders or swatches.

## 3D model

For the mug, the stage has a **3D model** view (`ModelCard.jsx`, `Viewer3D.jsx`): saved models,
quick changes to colour, finish and shape in the browser, and **Rebuild on GPU** or **Make a new
3D mug**, which start a real GPU run (about a minute and a half, billed to the service owner)
after a confirmation.

## Generating view and Tripo meshes

While a 3D model is being made, `GenerateStage.jsx` covers the viewer (`stage3d.js` draws it). A
new model builds up as a wireframe; a rebuild keeps the current model in view with a scan sweeping
over it, then transforms it into the changed model. Three steps (Design, Reference, Mesh) and a
clock show where the run is.

The mesh comes from Tripo. `generate.js` follows the run: the design service plans the model and
draws the reference image, then the 3D Studio server on port 4176 (`tripo.js`) sends that image to
Tripo and keeps the GLB. The Mesh step shows Tripo's own percentage, and a run takes about two and
a half minutes and about 30 Tripo credits. Each model is sent to Tripo once. If the Tripo service
is not running or fails, the run still finishes with the design service's own GPU mesh, and the
panel says so. Models made before this show their GPU mesh.

## The design service

`service.js` talks to it. The service runs on the organiser's own computer on port 4174 and only
accepts pages opened from `localhost` or `127.0.0.1` on port 5173 (`npm run dev`) or 8765 (the
backend serving the built app). On any other address, including the deployed site, the step shows
the logo mockup and a short note, and makes no requests. Set `VITE_DESIGN_SERVICE_URL` at build
time to point at a hosted service instead.

Costs: each new artwork or design change is one design request on the service owner's Gemini
account; a decision is one small request; a GPU run rents a GPU for its duration. Nothing starts
by itself and nothing is retried.
