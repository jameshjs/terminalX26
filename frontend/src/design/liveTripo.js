// 3D meshes through this site's own backend (backend/design_mesh.py), for when the local design
// service is not there, such as on the deployed site. Nothing is stored on the server: the
// model's id here is "tripo:<Tripo task id>", kept in the Event Project, and the GLB is fetched
// through the backend whenever it is shown.
//
// Each mesh spends Tripo credits. A start is one request and is never retried.
const API = "/api/design/tripo";
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const isLiveModel = (id) => typeof id === "string" && id.startsWith("tripo:");
export const liveModelUrl = (id) => `${API}/${encodeURIComponent(id.slice(6))}/model`;

/** Whether this site's backend can make Tripo meshes. Never throws. */
export async function liveTripoAvailable() {
  try {
    const response = await fetch(API, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    return response.ok && (await response.json()).configured === true;
  } catch { return false; }
}

async function json(response) {
  let body = {};
  try { body = await response.json(); } catch { /* not JSON */ }
  if (!response.ok) throw new Error(body.error || body.detail || `The 3D request was refused (${response.status}).`);
  return body;
}

/**
 * Start ONE Tripo mesh from a prompt (and optionally a PNG data URL of the item) and wait for it.
 * onUpdate gets the same progress updates as the other flows in generate.js.
 * Resolves to { id } where id is "tripo:<task id>".
 */
export async function liveTripoFlow({ prompt, image = "", title = "3D model" }, onUpdate = () => {}) {
  const started = Date.now();
  const marks = { planning: started };
  const update = (step, label, tripo, id = "") => onUpdate({
    id, step, label, seconds: Math.round((Date.now() - started) / 1000), started, marks: { ...marks }, title, image: "", tripo, edit: false, done: false,
  });
  update(0, "Sending the design to Tripo", null);
  const { task_id: task } = await json(await fetch(API, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt, image }),
  }));
  const id = `tripo:${task}`;
  marks.imaging = Date.now(); marks.meshing = Date.now();
  for (;;) {
    if (Date.now() - started > 10 * 60 * 1000) throw new Error("Tripo is still working after 10 minutes. The model will be here when you reopen it.");
    const state = await json(await fetch(`${API}/${encodeURIComponent(task)}`, { cache: "no-store" }));
    if (state.status === "success") return { id };
    if (state.status === "failed") throw new Error("Tripo could not build that model.");
    update(2, `Tripo is building the 3D model, ${state.progress || 0}%`, { status: "running", progress: state.progress || 0 }, id);
    await wait(3000);
  }
}
