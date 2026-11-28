// Client for the Tripo mesh service. 3D models are meshed by Tripo: the design service draws
// the reference image, and the 3D Studio server (port 4176 on the organiser's own computer)
// sends that image to Tripo and keeps the GLB. Like the design service, it only accepts
// pages opened from localhost on port 5173 or 8765; anywhere else nothing is requested.
//
// A Tripo mesh costs Tripo credits (about 30). Each model is sent once: asking again for a
// model that is building or built starts nothing new.
import { meshUrl, MAIN_MODEL } from "./service.js";
import { isLiveModel, liveModelUrl } from "./liveTripo.js";

const HOSTS = ["localhost", "127.0.0.1"];
const PORTS = ["5173", "8765"];
const base = () => (HOSTS.includes(location.hostname) && PORTS.includes(location.port) ? `http://${location.hostname}:4176` : null);

let built = new Set(); // ids of models that have a Tripo mesh
let ready = null;      // the one in-flight or finished availability check

async function call(path, method = "GET") {
  const root = base();
  if (!root) throw new Error("The Tripo mesh service is not connected on this site.");
  let response;
  try { response = await fetch(root + path, { method, cache: "no-store", signal: AbortSignal.timeout(15000) }); }
  catch { throw new Error("The Tripo mesh service is not reachable. Is the 3D Studio server running on port 4176?"); }
  let result = {};
  try { result = await response.json(); } catch { /* not JSON */ }
  if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : `The Tripo mesh service refused the request (${response.status}).`);
  return result;
}

/** Whether Tripo meshes can be made here. Never throws; also learns which models already have one. */
export function tripoAvailable(refresh = false) {
  if (!ready || refresh) {
    ready = base()
      ? call("/api/tripo").then((info) => { built = new Set(Array.isArray(info.tagged) ? info.tagged : []); return info.configured === true; }).catch(() => false)
      : Promise.resolve(false);
  }
  return ready;
}

export const hasTripo = (id) => built.has(id);
/** Start the Tripo mesh for a model whose reference image exists. Returns its state. */
export const startTripo = (id) => call(`/api/tripo/${id}`, "POST");
/** { status: "none" | "running" | "success" | "failed", progress, error, credits, seconds } */
export const tripoState = (id) => call(`/api/tripo/${id}`);
export const markTripo = (id) => { built.add(id); };

/** Where to load a model from: its Tripo mesh when it has one, otherwise the design service's own mesh. */
export const modelUrl = (id, download) =>
  (id === MAIN_MODEL.id ? MAIN_MODEL.url : isLiveModel(id) ? liveModelUrl(id) : hasTripo(id) ? `${base()}/api/tripo/${id}/mesh${download ? "?download=1" : ""}` : meshUrl(id, download));
