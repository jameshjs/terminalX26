// Client for the design service: Gemini artwork for flat prints, and 3D models built on a
// rented GPU. The service runs on the organiser's own computer (port 4174) and only accepts
// pages opened from localhost, so on any other address `serviceBase()` is null and the
// Design step keeps to the logo mockup.
//
// Creating artwork and making or rebuilding a 3D model cost money on the service owner's
// accounts. Nothing here starts one by itself or retries a failed one.

export const ID = /^[0-9a-f]{32}$/;
const HOSTS = ["localhost", "127.0.0.1"];
const PORTS = ["5173", "8765"]; // the Vite dev server and the backend serving the built app

export function serviceBase() {
  const override = import.meta.env?.VITE_DESIGN_SERVICE_URL;
  if (override) return override.replace(/\/$/, "");
  return HOSTS.includes(location.hostname) && PORTS.includes(location.port) ? `http://${location.hostname}:4174` : null;
}

// Which service product draws the artwork for a catalogue shape. Other items keep the logo mockup.
export const ART_PRODUCT = { tee: "tee", tote: "tote", sticker: "sticker", mug: "mug" };
// The main 3D mesh for the mug: a file shipped with the app, so it shows everywhere, with or without the service.
export const MAIN_MODEL = { id: "units-mug", title: "Units mug", edited: false, url: "/mockups/units-mug.glb",
  description: "A ceramic mug printed with the units logo: red, yellow and blue toy bricks and the word units in white." };
// Shapes the service can build as a 3D model.
export const MODEL_SCENE = { mug: "mug" };

const PHASES = { queued: "Queued", planning: "Planning the design", imaging: "Drawing the reference image", meshing: "Building the 3D model", completed: "Done", failed: "Failed" };
const ALIAS = { pending: "queued", running: "planning", processing: "planning", generating_image: "imaging", succeeded: "completed", complete: "completed", error: "failed" };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function request(path, data, timeout = 15000) {
  const base = serviceBase();
  if (!base) throw new Error("The design service is not connected on this site.");
  const options = { signal: AbortSignal.timeout(timeout), cache: "no-store" };
  if (data) Object.assign(options, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  let response;
  try { response = await fetch(base + path, options); }
  catch { throw new Error("The design service is not reachable. Is it running on port 4174?"); }
  let result = {};
  try { result = await response.json(); } catch { /* not JSON */ }
  if (response.status === 429) throw new Error("The design service is busy. Wait a few seconds and try again.");
  if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : `The design service refused the request (${response.status}).`);
  return result;
}

/** What the service can do right now. Never throws: everything is false when it is not reachable. */
export async function status() {
  const off = { connected: false, art: false, quickArt: false, models: false, quickModels: false };
  if (!serviceBase()) return off;
  try {
    const [art, mesh] = await Promise.all([request("/api/merch/designs", null, 5000), request("/api/workflows", null, 5000)]);
    return {
      connected: true,
      art: art.available === true,
      quickArt: art.quick_edits === true && art.quick_designs === true,
      models: mesh.mesh_enabled === true,
      quickModels: mesh.quick_edits === true,
    };
  } catch { return off; }
}

// ---------------------------------------------------------------- artwork (flat print graphics)

export const artUrl = (id) => `${serviceBase()}/api/merch/designs/${id}/art`;

function toArt(job) {
  if (!job || !ID.test(job.id || "")) throw new Error("The design service returned an unexpected reply.");
  const r = job.result || {};
  return {
    id: job.id,
    product: job.product,
    title: typeof r.title === "string" ? r.title : "Untitled",
    description: typeof r.description === "string" ? r.description : "",
    palette: Array.isArray(r.palette) ? r.palette.filter((c) => /^#[0-9a-f]{6}$/i.test(c)) : [],
    model: typeof r.model === "string" ? r.model : "",
    url: artUrl(job.id),
  };
}

/**
 * Make ONE piece of artwork and wait for it. `previousId` makes it a change to that design
 * (saved as a new version). `quick` uses the fast model: seconds instead of half a minute.
 * onTick(seconds) reports the wait. Costs one design request.
 */
export async function makeArt({ product, brief, previousId, quick = true }, onTick = () => {}) {
  const started = Date.now();
  const body = { product, brief: String(brief || "").slice(0, 1000), quick };
  if (previousId) body.previous_id = previousId;
  let { job } = await request("/api/merch/designs", body, 30000);
  if (!job || !ID.test(job.id || "")) throw new Error("The design service returned an unexpected reply.");
  const id = job.id;
  for (;;) {
    if (job.status === "completed") return { ...toArt(job), seconds: Math.round((Date.now() - started) / 100) / 10 };
    if (job.status === "failed") throw new Error(typeof job.error === "string" && job.error ? job.error : "The design could not be made.");
    if (Date.now() - started > 4 * 60 * 1000) throw new Error("Still designing after 4 minutes. Try again in a moment.");
    onTick(Math.round((Date.now() - started) / 1000));
    await wait(500);
    job = (await request(`/api/merch/designs/${id}`)).job;
    if (!job || job.id !== id) throw new Error("The design update was not available.");
  }
}

/** One saved design, or an error if it is missing or unfinished. */
export async function savedArt(id) {
  const { job } = await request(`/api/merch/designs/${id}`);
  if (!job || job.id !== id || job.status !== "completed") throw new Error("That design could not be opened.");
  return toArt(job);
}

/** The finished versions in a design's history, oldest first: [{ id, title }]. */
export async function artVersions(id) {
  const { versions } = await request(`/api/merch/designs/${id}/versions`);
  return (Array.isArray(versions) ? versions : [])
    .filter((v) => v && ID.test(v.id || "") && v.status === "completed")
    .map((v) => ({ id: v.id, title: typeof v.title === "string" ? v.title : "" }));
}

/**
 * Ask Gemini whether a small change can be applied at once. kind is "art" or "mesh".
 * Returns { decision: "quick" | "rebuild", reason, summary, ops }. For artwork an op may be
 * { op: "product_color", to } (the item's own colour). One small request; it
 * saves nothing and never starts a GPU run.
 */
export async function quickDecision(kind, id, brief, palette, shownOn = {}) {
  const body = { kind, id, brief: String(brief).slice(0, 500), palette: palette.slice(0, 8) };
  // For artwork: the item it is shown on and that item's colour, so Gemini can tell
  // "make the shirt blue" (the item) from "make the disc blue" (the artwork).
  if (shownOn.description) body.description = String(shownOn.description).slice(0, 600); // artwork drawn by the app: no saved id
  if (shownOn.item) {
    Object.assign(body, { item: String(shownOn.item).slice(0, 60), item_color: shownOn.color,
      item_areas: shownOn.areas, item_area: shownOn.area, item_size: shownOn.size, instant_changes: shownOn.changes });
  }
  return request("/api/quick-edit", body, 45000);
}

// ---------------------------------------------------------------- 3D models

export const meshUrl = (id, download) => `${serviceBase()}/api/workflows/${id}/mesh${download ? "?download=1" : ""}`;
export const cleanTitle = (title) => String(title || "Untitled").replace(/^Neon Habitat:\s*/i, "");
const phaseOf = (job) => { const p = String(job.phase || job.status || "queued").toLowerCase(); return ALIAS[p] || p; };

/** The newest finished models of one scene (for example "mug"): [{ id, title, edited }]. */
export async function recentModels(scene) {
  const { runs } = await request("/api/workflows/recent");
  return (Array.isArray(runs) ? runs : [])
    .filter((r) => r && ID.test(r.id || "") && (!scene || r.scene === scene))
    .map((r) => ({ id: r.id, title: cleanTitle(r.title), edited: Boolean(r.previous_id && r.previous_id !== "None") }));
}

/**
 * Start ONE 3D run and wait for it (about a minute and a half on the GPU). Pass
 * { scene } for a new model, or { previousId, brief } to rebuild an existing one with a change.
 * onPhase(label, seconds) reports progress. Returns the new model's id.
 */
export async function runModel({ scene, previousId, brief }, onPhase = () => {}) {
  const started = Date.now();
  const body = previousId
    ? { autonomous: true, previous_id: previousId, brief: String(brief || "").slice(0, 1500) }
    : { autonomous: true, scene };
  let { job } = await request("/api/workflows", body, 30000);
  if (!job || !ID.test(job.id || "")) throw new Error("The 3D service returned an unexpected reply.");
  const id = job.id;
  for (;;) {
    const phase = phaseOf(job);
    if (phase === "completed") return id;
    if (phase === "failed") throw new Error(typeof job.error === "string" && job.error ? job.error : "The 3D run failed.");
    if (Date.now() - started > 15 * 60 * 1000) throw new Error("Still running after 15 minutes. Reload to check again.");
    onPhase(PHASES[phase] || "Working", Math.round((Date.now() - started) / 1000));
    await wait(2000);
    job = (await request(`/api/workflows/${id}`)).job;
    if (!job || job.id !== id) throw new Error("The run update was not available.");
  }
}
