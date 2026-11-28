// Design step: one box. Type what you want and Gemini decides what to do with it:
// change the item's colour, move or resize the print, recolour the artwork (all at once, in
// the browser), or make a design change (a fast design request saved as a new version).
// The chosen artwork is kept in the Event Project as a small PNG, so the mockup, Assets and
// posters can use it without the service.
import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Button, Card, Note } from "../shell/ui.jsx";
import { createArtEditor, withTolerance } from "./pixels.js";
import { ART_PRODUCT, artUrl, artVersions, makeArt, quickDecision, savedArt } from "./service.js";
import { flatOps, Status } from "./parts.jsx";
import { DEFAULT_BRAND_COLORS, DEFAULT_LOGO } from "./logo.js";

function defaultBrief(project, item) {
  const org = project.org.name.trim() || DEFAULT_LOGO.name;
  return `${org} ${String(project.org.eventType || "event").toLowerCase()} ${item.name.toLowerCase()}: a bold, simple graphic to sit under the ${org} logo, without repeating the name. Use these brand colours: ${DEFAULT_BRAND_COLORS.join(", ")}.`;
}

const ArtCard = forwardRef(function ArtCard({ item, project, design, set, caps }, ref) {
  const product = ART_PRODUCT[item.shape];
  const art = design.art || null; // { id, title, thumb, changes: [{ summary, ops }] }
  const [brief, setBrief] = useState(() => (design.art ? "" : defaultBrief(project, item)));
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ text: "", problem: false });
  const [versions, setVersions] = useState([]);
  const editors = useRef(new Map());
  const live = useRef(true);
  const lock = useRef(false);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  const said = useRef({ text: "", problem: false });
  const say = (text, problem = false) => { said.current = { text, problem }; if (live.current) setStatus({ text, problem }); };
  const editorFor = (id) => {
    if (!editors.current.has(id)) editors.current.set(id, createArtEditor(artUrl(id)));
    return editors.current.get(id).catch((error) => { editors.current.delete(id); throw error; });
  };
  const loadVersions = (id) => artVersions(id).then((list) => { if (live.current) setVersions(list); }).catch(() => {});

  useEffect(() => {
    if (art?.id && caps?.art) loadVersions(art.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [art?.id, caps?.art]);

  // Put a design (and its instant changes) on the item, as a small PNG kept in the project.
  async function adopt(record, changes = [], extra = {}) {
    const editor = await editorFor(record.id);
    if (!live.current) return;
    set({ ...extra, art: { id: record.id, title: record.title, thumb: editor.dataUrl(flatOps(changes)), changes } });
  }

  // One thing at a time. The ref (not the state) is the lock, so a double press cannot start two paid requests.
  async function guarded(work) {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try { await work(); }
    catch (error) { say(error.message || "Something went wrong.", true); }
    finally { lock.current = false; if (live.current) setBusy(false); }
  }

  // What Gemini decided about the item itself: its colour and where the print sits.
  function itemPatch(ops) {
    const patch = {};
    for (const op of ops) {
      if (op.op === "product_color") patch.color = op.to;
      if (op.op === "place") {
        const area = item.areas.find((a) => a.toLowerCase() === String(op.area || "").toLowerCase());
        if (area) Object.assign(patch, { area, dx: 0, dy: 0 });
        if (typeof op.size === "number") patch.scale = op.size;
        if (typeof op.dx === "number") patch.dx = Math.max(-90, Math.min(90, (patch.dx ?? design.dx) + op.dx));
        if (typeof op.dy === "number") patch.dy = Math.max(-90, Math.min(90, (patch.dy ?? design.dy) + op.dy));
      }
    }
    return patch;
  }

  const go = (spoken, fresh = false) => guarded(async () => {
    const text = (typeof spoken === "string" ? spoken : brief).trim();
    if (text.length < 3) { say("Type what you want first.", true); return; }
    const started = Date.now();
    const took = () => ((Date.now() - started) / 1000).toFixed(1);

    if (!art || fresh) {
      say("Designing…");
      const record = await makeArt({ product, brief: text, quick: true }, (s) => say(`Designing… ${s} s`));
      await adopt(record, [], { saved: true });
      if (!live.current) return;
      setBrief("");
      say(`Done in ${record.seconds} s.`);
      loadVersions(record.id);
      return;
    }

    say("Gemini is deciding…");
    const editor = await editorFor(art.id);
    const palette = editor.palette(flatOps(art.changes));
    const decision = await quickDecision("art", art.id, text, palette, {
      item: item.name, color: design.color, areas: item.areas, area: design.area, size: design.scale, changes: art.changes.length,
    });
    if (decision.decision === "quick" && Array.isArray(decision.ops) && decision.ops.length) {
      const patch = itemPatch(decision.ops);
      const pixelOps = decision.ops.filter((op) => op.op === "recolor" || op.op === "adjust");
      let changes = art.changes;
      if (decision.ops.some((op) => op.op === "reset")) changes = [];
      else if (decision.ops.some((op) => op.op === "undo")) changes = changes.slice(0, -1);
      if (pixelOps.length) changes = [...changes, { summary: decision.summary || text, ops: withTolerance(pixelOps, palette) }];
      if (changes !== art.changes) await adopt(art, changes, patch); else set(patch);
      if (!live.current) return;
      setBrief("");
      say(`Done in ${took()} s: ${decision.summary || text}.`);
      return;
    }
    // A change to the design itself: one fast design request, saved as a new version.
    const record = await makeArt({ product, brief: text, previousId: art.id, quick: true }, (s) => say(`Making the change… ${s} s`));
    await adopt(record, [], { saved: true });
    if (!live.current) return;
    setBrief("");
    say(`Done in ${took()} s, saved as a new version.`);
    loadVersions(record.id);
  });

  // Voice: carry out a spoken request exactly like a typed one, and report what happened.
  useImperativeHandle(ref, () => ({
    item: item.id,
    async run(text, fresh = false) {
      if (lock.current) throw new Error("Still working on the last request. Try again in a moment.");
      if (!caps?.connected || !product) throw new Error(`Gemini designs are not available for the ${item.name.toLowerCase()} here.`);
      await go(text, fresh);
      if (said.current.problem) throw new Error(said.current.text);
      return said.current.text || "Done.";
    },
  }));

  const open = (id) => guarded(async () => { say("Opening…"); await adopt(await savedArt(id)); say(""); });
  const download = () => guarded(async () => {
    say("Preparing the print file…");
    const blob = await (await editorFor(art.id)).fullSize(flatOps(art.changes));
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${(art.title || item.name).toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    say("Print file downloaded (300 PPI PNG).");
  });

  if (!caps) return <Card title="Design with Gemini"><Note>Checking the design service…</Note></Card>;
  if (!caps.connected || !caps.art) {
    return <Card title="Design with Gemini"><Note>Gemini designs run on the design service, which is not connected on this site. The logo mockup is shown as it is.</Note></Card>;
  }
  if (!product) {
    return <Card title="Design with Gemini"><Note>Gemini designs are available for the T-shirt, tote bag, sticker and mug. This item shows the logo.</Note></Card>;
  }

  return (
    <Card title="Design with Gemini" className="vfd-card">
      <label className="vf-control">
        <span className="vf-label">{art ? "What should change?" : "What should it show?"}</span>
        <textarea rows={3} value={brief} disabled={busy} onChange={(e) => setBrief(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); go(); } }}
          placeholder={`Make the ${item.name.toLowerCase()} navy · Move it to the left chest · Make it bigger · Add a star · Undo`} />
      </label>
      <Button variant="primary" className="vf-wide" disabled={busy} onClick={() => go()}>{art ? "Change it" : "Design it"}</Button>
      <Status status={status} busy={busy} />
      {versions.length > 1 && (
        <div className="vfd-versions" role="group" aria-label="Earlier versions">
          {versions.map((v, i) => (
            <button key={v.id} type="button" className={v.id === art?.id ? "on" : ""} aria-pressed={v.id === art?.id} disabled={busy} onClick={() => open(v.id)}>
              {i === 0 ? "Original" : `Version ${i + 1}`}
            </button>
          ))}
        </div>
      )}
      {art && <Button variant="plain" disabled={busy} onClick={download}>Download print file</Button>}
    </Card>
  );
});

export default ArtCard;
