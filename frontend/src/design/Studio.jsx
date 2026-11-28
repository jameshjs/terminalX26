// Studio: ready-made all-over designs for every item, and the 3D model view for the mug.
// Shown under the Design step's own controls (steps/DesignStep.jsx), which stay as they are.
// It keeps its choices in extra fields of project.designs[itemId] (full, fullColors, fullBase,
// model), so the rest of the flow is unaffected.
import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Button, Card, Empty, Note, Segmented } from "../shell/ui.jsx";
import { exportSvg } from "../shell/MerchArt.jsx";
import { GARMENT_COLORS, selectedItems } from "../shell/catalog.js";
import { addAsset, brandColor, initials, primaryLogo } from "../shell/project.js";
import ModelCard from "./ModelCard.jsx";
import { flatOps } from "./parts.jsx";
import { MODEL_SCENE, status as serviceStatus } from "./service.js";
import { modelUrl, tripoAvailable } from "./tripo.js";
import { DEFAULT_LOGO, useLogoWithArt } from "./logo.js";
import { useVoiceCommands } from "./voice.js";
import FullItem, { DEFAULT_FULL, DESIGN_COLORS, FULL_DESIGNS } from "./FullShirt.jsx";
import { quickDecision } from "./service.js";
import "./design.css";
import "./generate.css"; // also sizes the 3D view's frame, so it is needed before a run starts

const Viewer3D = lazy(() => import("./Viewer3D.jsx"));
const GenerateStage = lazy(() => import("./GenerateStage.jsx"));
const DEFAULTS = { color: GARMENT_COLORS[0].hex, scale: 1, dx: 0, dy: 0, versions: 0 };

const LIMIT = 90;

export default function Studio({ project, update }) {
  const items = selectedItems(project);
  const [activeId, setActiveId] = useState(items[0]?.id);
  const [caps, setCaps] = useState(null); // what the design service can do; null while checking
  const [views, setViews] = useState({}); // per item: "mockup" or "3d"
  const [viewerState, setViewerState] = useState("");
  const viewerNow = useRef("");
  viewerNow.current = viewerState;
  const [run, setRun] = useState(null); // a 3D run in progress: { itemId, previousUrl, ...latest update }
  const [, setTripoKnown] = useState(false); // re-render once we know which models have a Tripo mesh
  const svgRef = useRef(null);
  const viewerRef = useRef(null);
  const drag = useRef(null);
  const artRef = useRef(null);
  const modelRef = useRef(null);

  // Voice: carry out a spoken command (from the voice MCP server) as if it were typed here.
  useVoiceCommands(async (command) => {
    const wanted = String(command.item || "").toLowerCase().replace(/[^a-z]/g, "");
    const is3d = command.kind.startsWith("model_");
    let target = null;
    if (wanted) target = items.find((i) => [i.name, i.id, i.shape].some((n) => { const k = n.toLowerCase().replace(/[^a-z]/g, ""); return k.includes(wanted) || wanted.includes(k); }));
    if (wanted && !target) throw new Error(`There is no "${command.item}" in the selected merch. Selected: ${items.map((i) => i.name).join(", ")}.`);
    if (is3d && !target) target = items.find((i) => MODEL_SCENE[i.shape]);
    if (is3d && (!target || !MODEL_SCENE[target.shape])) throw new Error("3D models are available for the mug. Add a mug in Merch ideas first.");
    if (target) setActiveId(target.id);
    const shown = target || items.find((i) => i.id === activeId) || items[0];
    if (!shown) throw new Error("No merch is selected yet. Pick items in Merch ideas first.");
    setViews((all) => ({ ...all, [shown.id]: is3d ? "3d" : "mockup" }));
    if (command.kind === "show") return `Showing the ${shown.name.toLowerCase()}.`;
    if (command.kind === "full_design") {
      // A hardcoded all-over design on the named item (or the one showing): instant, nothing is sent anywhere.
      if (!FULL_DESIGNS[command.text]) throw new Error("Unknown design.");
      update("designs", (all) => ({ ...all, [shown.id]: { ...all[shown.id], full: command.text, saved: true } }));
      return `The ${shown.name.toLowerCase()} now has the ${FULL_DESIGNS[command.text].title.toLowerCase()} design.`;
    }
    // Wait for the right panel to be on screen, then hand it the request.
    if (!is3d) {
      // Gemini decides: recolour parts of the ready-made design, or change the item's own colour.
      const now = project.designs[shown.id] || {};
      const design = FULL_DESIGNS[now.full] || FULL_DESIGNS[DEFAULT_FULL];
      const colours = { ...DESIGN_COLORS, ...now.fullColors };
      const ground = now.fullBase || colours[design.base];
      const palette = [...new Set(["RED", "YELLOW", "BLUE", "PAPER"].map((k) => colours[k].toLowerCase()))].map((hex) => ({ hex, share: 0.25 }));
      const decision = await quickDecision("art", null, command.text || "", palette, {
        item: shown.name, color: ground, description: `${design.title}: a ready-made pattern covering the whole ${shown.name.toLowerCase()}, printed in the palette colours on a ${ground} ${shown.name.toLowerCase()}.`,
      });
      const ops = decision.decision === "quick" && Array.isArray(decision.ops) ? decision.ops : [];
      const next = { ...now.fullColors };
      let base = now.fullBase;
      for (const op of ops) {
        if (op.op === "product_color") base = op.to;
        if (op.op === "recolor") for (const k of Object.keys(DESIGN_COLORS)) if (colours[k].toLowerCase() === op.from) next[k] = op.to;
        if (op.op === "reset" || op.op === "undo") { for (const k of Object.keys(next)) delete next[k]; base = undefined; }
      }
      if (!ops.length) throw new Error(`Gemini could not do that as a colour change (${decision.reason || "no reason given"}). Ask for a colour change, or pick a design by name: ${Object.keys(FULL_DESIGNS).join(", ")}.`);
      update("designs", (all) => ({ ...all, [shown.id]: { ...all[shown.id], fullColors: next, fullBase: base } }));
      return `Done: ${decision.summary || command.text}.`;
    }
    const panel = modelRef;
    for (let i = 0; i < 60 && !(panel.current && panel.current.item === shown.id); i++) await new Promise((r) => setTimeout(r, 100));
    if (!panel.current) throw new Error("The Design step is not ready. Open it and try again.");
    // A change to the 3D model needs the model on screen first.
    if (command.kind === "model_change") for (let i = 0; i < 200 && viewerNow.current !== "ready"; i++) await new Promise((r) => setTimeout(r, 100));
    return is3d ? panel.current.run(command.kind, command.text || "") : panel.current.run(command.text || "", command.kind === "design_new");
  });

  useEffect(() => {
    let live = true;
    serviceStatus().then((result) => { if (live) setCaps(result); });
    tripoAvailable().then(() => { if (live) setTripoKnown(true); });
    // ?previewRun in the address shows the generating view with made-up progress, without starting a run.
    if (new URLSearchParams(location.search).has("previewRun")) {
      const started = Date.now() - 47000;
      setRun({ preview: true, id: "", step: 2, label: "Tripo is building the 3D model, 38%", seconds: 47, started,
        marks: { planning: started, imaging: started + 24000, meshing: started + 38000 }, title: "Preview mug", image: "",
        tripo: { status: "running", progress: 38 }, edit: new URLSearchParams(location.search).get("previewRun") === "edit", done: false });
    }
    return () => { live = false; };
  }, []);

  // The organisation's logo and the Gemini artwork together, as one picture for the mockup.
  const current = items.find((i) => i.id === activeId) || items[0];
  const stored = (current && project.designs[current.id]) || {};
  const orgLogo = primaryLogo(project)?.dataUrl || DEFAULT_LOGO.dataUrl;
  const combined = useLogoWithArt(orgLogo, stored.art?.thumb, true);

  if (!items.length) {
    return (
      <Empty title="No merch selected yet" action={<a className="vf-btn vf-btn-primary" href="#/flow/ideas">Pick merch ideas</a>}>
        Choose at least one item in Merch ideas, and it will show up here to design.
      </Empty>
    );
  }

  const item = items.find((i) => i.id === activeId) || items[0];
  const base = { ...DEFAULTS, area: item.areas[0] };
  const d = { ...base, ...project.designs[item.id] };
  // Merge into the newest saved state, so a result that arrives later cannot undo other edits.
  const set = (patch) => update("designs", (all) => ({ ...all, [item.id]: { ...base, ...all[item.id], ...patch } }));
  const ownLogo = orgLogo;
  const artwork = d.art ? combined || d.art.thumb : null;
  const logo = artwork || ownLogo;
  const has3d = Boolean(MODEL_SCENE[item.shape]); // the main mesh ships with the app, so 3D shows without the service too
  const view = has3d && views[item.id] === "3d" ? "3d" : "mockup";
  const model = d.model || null;
  const colours = [...GARMENT_COLORS, ...project.brand.colors.slice(0, 3).map((hex, i) => ({ id: `brand-${i}`, name: `Brand ${i + 1}`, hex }))];

  const toSvg = (e) => {
    const ctm = svgRef.current?.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
  };
  const onLogoPointerDown = (e) => {
    e.preventDefault();
    const p = toSvg(e);
    drag.current = { x: p.x, y: p.y, dx: d.dx, dy: d.dy };
    e.currentTarget.ownerSVGElement?.parentElement?.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!drag.current) return;
    const p = toSvg(e);
    const clamp = (v) => Math.max(-LIMIT, Math.min(LIMIT, v));
    set({ dx: clamp(drag.current.dx + p.x - drag.current.x), dy: clamp(drag.current.dy + p.y - drag.current.y) });
  };
  const endDrag = () => { drag.current = null; };

  const save = () => {
    const version = (d.versions || 0) + 1;
    let svg = exportSvg(svgRef.current);
    if (view === "3d") {
      // Save the 3D view as a picture, small enough to keep in the browser.
      const shot = viewerRef.current?.snapshot();
      if (!shot) return;
      svg = `<svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${item.name} 3D view"><image href="${shot}" x="0" y="0" width="400" height="400" preserveAspectRatio="xMidYMid meet"/></svg>`;
    }
    set({ saved: true, versions: version });
    addAsset(update, {
      kind: "design",
      title: `${item.name} · version ${version}${view === "3d" ? " (3D)" : ""}`,
      itemId: item.id,
      step: "design",
      svg,
    });
  };

  return (
    <div className="vf-studio">
      <Card title="Selected merch" className="vf-studio-list">
        <ul className="vf-pick-list">
          {items.map((i) => {
            const saved = project.designs[i.id]?.saved;
            return (
              <li key={i.id}>
                <button type="button" className={i.id === item.id ? "on" : ""} onClick={() => setActiveId(i.id)}>
                  <span>{i.name}</span>
                  <span className={`vf-pill-dot ${saved ? "done" : ""}`}>{saved ? "Saved" : "To do"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </Card>

      <div className="vf-stage" onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}>
        {has3d && (
          <div className="vfd-stage-head">
            <Segmented label="View" options={[{ id: "mockup", name: "Mockup" }, { id: "3d", name: "3D model" }]} value={view}
              onChange={(next) => setViews((all) => ({ ...all, [item.id]: next }))} />
          </div>
        )}
        {view === "3d" ? (
          <div className="vfd-gen-wrap">
            {model ? (
              <Suspense fallback={<div className="vfd-stage-empty">Loading the 3D view…</div>}>
                <Viewer3D key={item.id} ref={viewerRef} url={modelUrl(model.id)} ops={flatOps(model.changes)} label={model.title} onState={setViewerState} />
              </Suspense>
            ) : (
              <div className="vfd-stage-empty">No 3D model chosen yet. Pick or make one in the 3D model panel.</div>
            )}
            {/* While a model is being made, the generating view covers the viewer. */}
            {run && (run.preview || run.itemId === item.id) && (
              <Suspense fallback={null}>
                <GenerateStage run={run} previousUrl={run.preview ? (run.edit && model ? modelUrl(model.id) : "") : run.previousUrl} onFinished={() => setRun(null)} />
              </Suspense>
            )}
          </div>
        ) : (
          <FullItem ref={svgRef} className="vf-stage-art" shape={item.shape} design={d.full || DEFAULT_FULL} colors={d.fullColors} base={d.fullBase} logo={ownLogo} title={`${item.name} mockup`} />
        )}
        <p className="vf-stage-caption">
          {view === "3d"
            ? (model ? `${model.title}. Drag to turn, scroll to zoom.` : item.name)
            : `${item.name} · ${(FULL_DESIGNS[d.full] || FULL_DESIGNS[DEFAULT_FULL]).title}`}
        </p>
      </div>

      <div className="vfd-side">
      {view === "3d" ? (
        <>
          <ModelCard key={item.id} ref={modelRef} item={item} design={d} set={set} caps={caps} viewer={viewerRef} viewerState={viewerState}
            onRun={(update) => setRun((was) => (update
              ? { ...update, itemId: item.id, previousUrl: was ? was.previousUrl : (update.edit && model ? modelUrl(model.id) : "") }
              : null))} />
          <Card>
            <Button variant="primary" className="vf-wide" disabled={!model || viewerState !== "ready"} onClick={save}>
              {d.saved ? `Save 3D view as version ${(d.versions || 0) + 1}` : "Save 3D view"}
            </Button>
            <Note>Saves a picture of the model as it looks now to Assets.</Note>
          </Card>
        </>
      ) : (
      <>
      <Card title="Designs">
        <div className="vfd-designs" role="group" aria-label="Ready-made designs">
          {Object.entries(FULL_DESIGNS).map(([key, design]) => (
            <button key={key} type="button" className={(d.full || DEFAULT_FULL) === key ? "on" : ""} aria-pressed={(d.full || DEFAULT_FULL) === key}
              onClick={() => set({ full: key, fullColors: {}, fullBase: undefined })}>
              <FullItem shape={item.shape} design={key} logo={ownLogo} title={`${item.name}, ${design.title}`} />
              <span>{design.title}</span>
            </button>
          ))}
        </div>
        <Note>Or say it: hold Control and Option and ask for a design by name.</Note>
      </Card>
      <Card>
        <Button variant="primary" className="vf-wide" onClick={save}>
          {d.saved ? `Save as version ${(d.versions || 0) + 1}` : "Save design"}
        </Button>
        <Note>Saves this mockup to Assets for Suppliers and Promotion.</Note>
      </Card>
      </>
      )}
      </div>
    </div>
  );
}
