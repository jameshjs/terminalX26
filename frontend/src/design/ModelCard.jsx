// Design step: the 3D model of an item (the mug, for now). Pick a saved model, make small
// changes at once in the browser (colour, finish, brightness, stretch), or build a new or
// changed model on the GPU. A GPU run takes about a minute and a half and costs money, so it
// only ever starts from its own button, after a confirmation.
import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Button, Card, Note } from "../shell/ui.jsx";
import { withTolerance } from "./pixels.js";
import { MAIN_MODEL, MODEL_SCENE, quickDecision, recentModels } from "./service.js";
import { savedModelFlow } from "./generate.js";
import { liveTripoAvailable, liveTripoFlow } from "./liveTripo.js";
import { DEFAULT_FULL, FULL_DESIGNS } from "./FullShirt.jsx";
import { modelUrl } from "./tripo.js";
import { ChangeList, flatOps, Status } from "./parts.jsx";

// onRun(update) reports a run in progress so the stage can show it; the last update has done: true.
const ModelCard = forwardRef(function ModelCard({ item, design, set, caps, viewer, viewerState, onRun }, ref) {
  const scene = MODEL_SCENE[item.shape];
  const model = design.model || null; // { id, title, changes: [{ summary, ops }] }
  const [models, setModels] = useState(null);
  const [brief, setBrief] = useState("");
  const [liveOk, setLiveOk] = useState(false); // this site's backend can make Tripo meshes
  useEffect(() => { let on = true; liveTripoAvailable().then((ok) => { if (on) setLiveOk(ok); }); return () => { on = false; }; }, []);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ text: "", problem: false });
  const live = useRef(true);
  const lock = useRef(false);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const said = useRef({ text: "", problem: false });
  const say = (text, problem = false) => { said.current = { text, problem }; if (live.current) setStatus({ text, problem }); };

  const refresh = async () => {
    // The main mesh first, then whatever the service has saved (nothing when it is not connected).
    let saved = [];
    if (caps?.connected) { try { saved = await recentModels(scene); } catch { saved = []; } }
    const list = [MAIN_MODEL, ...(design.liveModels || []), ...saved]; // liveModels: made through this site's backend
    if (live.current) setModels(list);
    return list;
  };
  useEffect(() => {
    if (!caps) return;
    refresh().then((list) => {
      // Nothing chosen yet: show the newest saved model. Opening one is free.
      if (live.current && (!design.model || design.mainMesh !== MAIN_MODEL.id)) set({ model: { id: MAIN_MODEL.id, title: MAIN_MODEL.title, changes: [] }, mainMesh: MAIN_MODEL.id });
    }).catch((error) => say(error.message, true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caps?.connected]);

  // The main mesh has no saved record on the service, so it is described to Gemini instead.
  const decide = (text, palette) => (model.id === MAIN_MODEL.id
    ? quickDecision("mesh", null, text, palette, { description: MAIN_MODEL.description })
    : quickDecision("mesh", model.id, text, palette));

  async function guarded(work) {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try { await work(); }
    catch (error) { say(error.message || "Something went wrong.", true); }
    finally { lock.current = false; if (live.current) setBusy(false); }
  }

  const quickChange = (spoken) => guarded(async () => {
    const text = (typeof spoken === "string" ? spoken : brief).trim();
    if (!model) return;
    if (text.length < 3) { say("Type the change first, for example: make the handle red.", true); return; }
    const palette = viewer.current?.palette(flatOps(model.changes)) || [];
    if (!palette.length) { say("The model's colours could not be read yet. Wait for it to load.", true); return; }
    const started = Date.now();
    say("Gemini is deciding…");
    const decision = await decide(text, palette);
    if (decision.decision !== "quick" || !Array.isArray(decision.ops) || !decision.ops.length) {
      say(`Needs a rebuild: ${decision.reason || "this is more than a quick change."} Use Rebuild on GPU to make it.`, true);
      return;
    }
    set({ model: { ...model, changes: [...model.changes, { summary: decision.summary || text, ops: withTolerance(decision.ops, palette) }] } });
    setBrief("");
    say(`Applied in ${((Date.now() - started) / 1000).toFixed(1)} s: ${decision.summary || text}.`);
  });

  const gpuRun = (request, question, confirmed = false) => guarded(async () => {
    // Quick path: nothing is built. A mesh that is already saved is brought in after a short animation, at no cost.
    say("Starting…");
    let last = null;
    try {
      // The mesh comes from Tripo. The stage shows the run step by step while it is made.
      // A rebuild with a change: while the animation plays, Gemini works out how to show that change
      // on this model (colour, finish, proportions). The model then comes back with it applied.
      let decided = null;
      if (request.previousId && request.brief && model) {
        const palette = viewer.current?.palette(flatOps(model.changes)) || [];
        if (palette.length) decided = decide(request.brief, palette).then((d) => ({ d, palette })).catch(() => null);
      }
      const result = await savedModelFlow({ ...request, scene }, (update) => { last = update; onRun?.(update); say(`${update.label}…`); });
      const answer = decided ? await decided : null;
      if (answer && answer.d.decision === "quick" && Array.isArray(answer.d.ops) && answer.d.ops.length) {
        const summary = answer.d.summary || request.brief;
        if (last) onRun?.({ ...last, done: true, label: "Done", marks: { ...last.marks, done: Date.now() }, url: modelUrl(model.id) });
        last = null;
        set({ model: { ...model, changes: [...model.changes, { summary, ops: withTolerance(answer.d.ops, answer.palette) }] } });
        setBrief("");
        say(`Rebuilt: ${summary}.`);
        return;
      }
      if (!result) { say("There is no other saved 3D model to show yet.", true); return; }
      const { id, tripoError } = result;
      const list = await refresh();
      const made = list.find((m) => m.id === id);
      onRun?.({ ...last, done: true, label: "Done", marks: { ...last?.marks, done: Date.now() }, url: modelUrl(id) });
      last = null;
      set({ model: { id, title: made?.title || "New model", changes: [] } });
      setBrief("");
      say(tripoError ? `Done, but Tripo could not build its mesh (${tripoError}). The GPU mesh is showing.` : "Done. The new model is showing.", Boolean(tripoError));
    } finally {
      if (last) onRun?.(null); // the run failed part-way: take the generating view down
    }
  });
  // Without the local service (the deployed site): build a real mesh with Tripo through this site's backend.
  const liveRun = () => guarded(async () => {
    const look = FULL_DESIGNS[design.full] || FULL_DESIGNS[DEFAULT_FULL];
    const extra = brief.trim();
    if (!window.confirm(`Make a new 3D ${item.name.toLowerCase()} with Tripo?\n\nIt takes a few minutes and uses Tripo credits.`)) return;
    const title = `${item.name}: ${look.title}${extra ? `, ${extra}` : ""}`.slice(0, 80);
    const prompt = `A ceramic coffee ${item.name.toLowerCase()} with a handle, printed all over with a ${look.title.toLowerCase()} pattern in red, yellow and blue. ${extra}`.trim();
    say("Sending the design to Tripo…");
    let last = null;
    try {
      const { id } = await liveTripoFlow({ prompt, title }, (update) => { last = update; onRun?.(update); say(`${update.label}…`); });
      const entry = { id, title, edited: false };
      onRun?.({ ...last, done: true, label: "Done", marks: { ...last?.marks, done: Date.now() }, url: modelUrl(id) });
      last = null;
      set({ model: { id, title, changes: [] }, liveModels: [entry, ...(design.liveModels || [])].slice(0, 12) });
      setModels((list) => [MAIN_MODEL, entry, ...(list || []).filter((m) => m.id !== MAIN_MODEL.id)]);
      setBrief("");
      say("Done. The new model is showing.");
    } finally {
      if (last) onRun?.(null);
    }
  });

  const rebuild = () => {
    const text = brief.trim();
    if (text.length < 8) { say("Type what to change first (at least 8 characters).", true); return; }
    gpuRun({ previousId: model.id, brief: text }, `Rebuild this model with the change "${text}"?`);
  };

  // Voice: a spoken request is its own confirmation, so a GPU run starts without the dialog.
  useImperativeHandle(ref, () => ({
    item: item.id,
    async run(kind, text) {
      if (lock.current) throw new Error("Still working on the last request. Try again in a moment.");
      if (!caps?.connected) throw new Error("The 3D service is not connected.");
      if (kind === "model_change") {
        await quickChange(text);
        if (said.current.problem) throw new Error(said.current.text);
        return said.current.text || "Done.";
      }
      if (kind === "model_list" || kind === "model_show") {
        const list = models || (await refresh());
        if (!list.length) throw new Error("No 3D model is saved yet.");
        if (kind === "model_list") return "Saved 3D models: " + list.map((m, i) => `${i + 1}. ${m.title}`).join("; ") + ".";
        const want = String(text || "").toLowerCase().trim();
        const number = parseInt(want, 10);
        const words = want.split(/[^a-z0-9]+/).filter((w) => w.length > 2);
        const pick = (number >= 1 && number <= list.length && list[number - 1])
          || list.find((m) => words.length && words.every((w) => m.title.toLowerCase().includes(w)))
          || list.find((m) => words.some((w) => m.title.toLowerCase().includes(w)));
        if (!pick) throw new Error("No saved 3D model matches that. Saved: " + list.map((m, i) => `${i + 1}. ${m.title}`).join("; ") + ".");
        set({ model: { id: pick.id, title: pick.title, changes: [] } });
        return `Showing the 3D model: ${pick.title}.`;
      }
      if (!caps?.models) throw new Error("Making 3D models is switched off on the service.");
      if (kind === "model_rebuild") {
        if (!model) throw new Error("There is no 3D model to rebuild yet.");
        gpuRun({ previousId: model.id, brief: text }, "", true);
        return "Bringing in the changed 3D model. It shows in the app in a few seconds.";
      }
      gpuRun({ scene }, "", true);
      return `Bringing in a 3D ${item.name.toLowerCase()}. It shows in the app in a few seconds.`;
    },
  }));

  if (!scene) return null;

  return (
    <Card title="3D model" aside={viewerState === "loading" ? <span className="vf-muted">Loading…</span> : null} className="vfd-card">
      {models && models.length > 0 && (
        <div className="vf-control">
          <span className="vf-label">Saved models</span>
          <ul className="vfd-models">
            {models.map((m) => (
              <li key={m.id}>
                <button type="button" className={m.id === model?.id ? "on" : ""} aria-pressed={m.id === model?.id} disabled={busy}
                  onClick={() => { set({ model: { id: m.id, title: m.title, changes: [] } }); say(""); }}>
                  <span>{m.title}</span>
                  <span className="vf-muted">{m.edited ? "Edited" : "Original"}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {models && models.length === 0 && <Note>No 3D model saved yet. Make the first one below.</Note>}

      {model && (
        <label className="vf-control">
          <span className="vf-label">Describe a change</span>
          <textarea rows={2} value={brief} disabled={busy} onChange={(e) => setBrief(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); quickChange(); } }}
            placeholder="Make the handle red · Make it glossy · Make it taller" />
        </label>
      )}
      <div className="vf-control-row">
        {model && caps?.quickModels && <Button variant="primary" disabled={busy || viewerState !== "ready"} onClick={() => quickChange()}
          title="Gemini decides whether the change can be applied at once. It never starts a GPU run.">Quick change</Button>}
        {model && caps?.models && <Button disabled={busy} onClick={rebuild}>Rebuild</Button>}
        {caps?.models && <Button variant={model ? "plain" : "primary"} disabled={busy}
          onClick={() => gpuRun({ scene }, `Make a new 3D ${item.name.toLowerCase()}?`)}>Make a new 3D {item.name.toLowerCase()}</Button>}
        {!caps?.models && liveOk && <Button variant="primary" disabled={busy} onClick={liveRun}>Make a 3D {item.name.toLowerCase()} with Tripo</Button>}
      </div>
      <Status status={status} busy={busy} />

      {model && <ChangeList changes={model.changes} busy={busy}
        onChange={(changes) => { set({ model: { ...model, changes } }); say(changes.length ? "Undone." : "Back to the saved model."); }}
        note="Shown in this browser only. The saved model and its download are unchanged." />}

      {model && (
        <div className="vf-control-row">
          <a className="vf-btn vf-btn-plain" href={modelUrl(model.id, true)}>Download 3D file (GLB)</a>
        </div>
      )}
      {viewerState === "unsupported" && <Note>This browser cannot show 3D here. The download still works.</Note>}
      {viewerState === "failed" && <Note>That model could not be shown. Pick another, or reload.</Note>}
    </Card>
  );
});

export default ModelCard;
