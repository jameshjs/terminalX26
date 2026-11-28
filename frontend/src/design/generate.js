// One 3D run from request to finished mesh, reported step by step so the stage can show it:
// Gemini designs the model, the reference image is drawn, and Tripo builds the mesh from it.
// Starting a run costs money (a design request, GPU time and Tripo credits), so nothing here
// starts one by itself or retries a failed one.
import { ID, cleanTitle, serviceBase } from "./service.js";
import { markTripo, startTripo, tripoAvailable, tripoState } from "./tripo.js";

export const STEPS = ["planning", "imaging", "meshing"];
const ALIAS = { pending: "queued", running: "planning", processing: "planning", generating_image: "imaging", succeeded: "completed", complete: "completed", error: "failed" };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const phaseOf = (job) => { const p = String(job.phase || job.status || "queued").toLowerCase(); return ALIAS[p] || p; };

async function call(path, data) {
  const base = serviceBase();
  if (!base) throw new Error("The design service is not connected on this site.");
  const options = { signal: AbortSignal.timeout(30000), cache: "no-store" };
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

function label(step, edit, tripo) {
  if (step < 0) return "Queued";
  if (step === 0) return edit ? "Gemini is revising the design" : "Gemini is designing the model";
  if (step === 1) return edit ? "Redrawing the reference image with the change" : "Drawing the reference image";
  if (tripo?.status === "running") return `Tripo is building the 3D model, ${Math.round(tripo.progress || 0)}%`;
  return "Building the 3D model";
}

/**
 * Start ONE 3D run and follow it to the end. Pass { scene } for a new model or
 * { previousId, brief } to rebuild one with a change. onUpdate gets
 * { id, step (-1 queued, 0 design, 1 reference, 2 mesh), label, seconds, started, marks, title,
 *   image, tripo, edit, done: false } about every two seconds; the caller sends the final
 * done: true update once it knows where the mesh is. Resolves to { id, tripo, tripoError }:
 * tripo is true when the model has a Tripo mesh. If Tripo is unavailable or fails, the run
 * still finishes with the design service's own mesh.
 */
export async function runModelFlow({ scene, previousId, brief }, onUpdate = () => {}) {
  const started = Date.now();
  const edit = Boolean(previousId);
  const useTripo = await tripoAvailable();
  const body = edit
    ? { autonomous: true, previous_id: previousId, brief: String(brief || "").slice(0, 1500) }
    : { autonomous: true, scene };
  const marks = {};
  let tripo = null;
  let asked = false;
  const report = (job, step) => onUpdate({
    id: job.id, step, label: label(step, edit, tripo), seconds: Math.round((Date.now() - started) / 1000),
    started, marks: { ...marks }, title: cleanTitle(job.result?.poster_title || ""),
    image: job.image_url ? `${serviceBase()}/api/workflows/${job.id}/image` : "", tripo, edit, done: false,
  });
  onUpdate({ id: "", step: -1, label: "Starting", seconds: 0, started, marks: {}, title: "", image: "", tripo: null, edit, done: false });

  let { job } = await call("/api/workflows", body);
  if (!job || !ID.test(job.id || "")) throw new Error("The 3D service returned an unexpected reply.");
  const id = job.id;
  for (;;) {
    const phase = phaseOf(job);
    if (phase === "failed") throw new Error(typeof job.error === "string" && job.error ? job.error : "The 3D run failed.");
    // Tripo starts as soon as the reference image exists, and is sent each model only once.
    if (useTripo && !asked && job.image_url) {
      asked = true;
      try { tripo = await startTripo(id); } catch (error) { tripo = { status: "failed", progress: 0, error: error.message }; }
    } else if (tripo?.status === "running") {
      try { tripo = await tripoState(id); } catch { /* keep the last known state and ask again */ }
    }
    const finished = phase === "completed";
    const step = finished ? 2 : STEPS.indexOf(phase);
    if (step >= 0) marks[STEPS[step]] ??= Date.now();
    if (finished && tripo?.status !== "running") {
      if (tripo?.status === "success") markTripo(id);
      return { id, tripo: tripo?.status === "success", tripoError: tripo?.status === "failed" ? tripo.error || "Tripo could not build the mesh." : "" };
    }
    if (Date.now() - started > 15 * 60 * 1000) throw new Error("Still running after 15 minutes. Reload to check again.");
    report(job, step);
    await wait(2000);
    if (!finished) {
      job = (await call(`/api/workflows/${id}`)).job;
      if (!job || job.id !== id) throw new Error("The run update was not available.");
    }
  }
}

/**
 * The quick path: no run is started. It picks a mesh that is already saved, plays the three
 * steps through in about three seconds, and resolves to { id, tripo, tripoError } like
 * runModelFlow. For a rebuild it prefers a saved edit of the current model; otherwise the next
 * saved model of the scene, favouring ones with a Tripo mesh. Resolves to null if nothing
 * else is saved.
 */
export async function savedModelFlow({ scene, previousId }, onUpdate = () => {}) {
  const started = Date.now();
  const edit = Boolean(previousId);
  await tripoAvailable();
  const { hasTripo } = await import("./tripo.js");
  const { runs } = await call("/api/workflows/recent");
  const saved = (Array.isArray(runs) ? runs : []).filter((r) => r && ID.test(r.id || "") && (!scene || r.scene === scene || edit) && r.id !== previousId);
  const pool = edit ? saved.filter((r) => r.scene === "mug" || !r.scene) : saved;
  const pick = (edit && pool.find((r) => r.previous_id === previousId)) || pool.find((r) => hasTripo(r.id)) || pool[0];
  if (!pick) return null;
  const marks = {};
  for (let step = 0; step < STEPS.length; step++) {
    marks[STEPS[step]] = Date.now();
    onUpdate({ id: pick.id, step, label: label(step, edit, null), seconds: Math.round((Date.now() - started) / 1000), started,
      marks: { ...marks }, title: cleanTitle(pick.title), image: step >= 2 ? `${serviceBase()}/api/workflows/${pick.id}/image` : "", tripo: null, edit, done: false });
    await wait(1000);
  }
  return { id: pick.id, tripo: hasTripo(pick.id), tripoError: "" };
}
