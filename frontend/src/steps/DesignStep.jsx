// Step 3: Design. Owner: Arjun (IDEA.md). The 2D stage here is where the 3D model goes.
import React, { useRef, useState } from "react";
import { Button, Card, Empty, Note, Segmented } from "../shell/ui.jsx";
import MerchArt, { PHOTOS, exportSvg, isDark } from "../shell/MerchArt.jsx";
import DesignElements, { creditLine, needsCredit } from "./DesignElements.jsx";
import { GARMENT_COLORS, selectedItems } from "../shell/catalog.js";
import { addAsset, brandColor, initials, primaryLogo } from "../shell/project.js";
import Studio from "../design/Studio.jsx";

// Shrink generated artwork (often 1 MB+) so it fits in browser storage with the rest of the project.
function shrink(dataUrl, max = 640) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/webp", 0.85));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

const LIMIT = 90;

export default function DesignStep({ project, update }) {
  const items = selectedItems(project);
  const [menu, setMenu] = useState("design"); // which part of the step is showing: "design" or "studio"
  const [activeId, setActiveId] = useState(items[0]?.id);
  const svgRef = useRef(null);
  const drag = useRef(null);
  const [art, setArt] = useState({ busy: false, note: "", hint: "" });
  const [shot, setShot] = useState({ busy: false, note: "" });
  const [selectedEl, setSelectedEl] = useState(null);

  if (!items.length) {
    return (
      <Empty title="No merch selected yet" action={<a className="vf-btn vf-btn-primary" href="#/flow/ideas">Pick merch ideas</a>}>
        Choose at least one item in Merch ideas, and it will show up here to design.
      </Empty>
    );
  }

  const item = items.find((i) => i.id === activeId) || items[0];
  const d = { color: GARMENT_COLORS[1].hex, area: item.areas[0], scale: 1, dx: 0, dy: 0, versions: 0, ...project.designs[item.id] };
  const set = (patch) => update("designs", (all) => ({ ...all, [item.id]: { ...d, ...patch } }));
  const logo = primaryLogo(project)?.dataUrl;

  // Gemini artwork for this item (POST /api/merch/artwork). Any failure keeps the logo.
  const generateArtwork = async () => {
    setArt((a) => ({ ...a, busy: true, note: "" }));
    try {
      const resp = await fetch("/api/merch/artwork", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          item: item.name, eventName: project.org.name, eventType: project.org.eventType,
          eventIdea: project.org.idea || "",
          colors: project.brand.colors.slice(0, 6), logoDataUrl: logo, prompt: art.hint,
        }),
        signal: AbortSignal.timeout(150000),
      });
      const data = await resp.json().catch(() => ({}));
      if (data.source !== "gemini" || !data.imageDataUrl) throw new Error(data.reason || "fallback");
      const artwork = await shrink(data.imageDataUrl);
      set({ artwork });
      addAsset(update, { kind: "artwork", title: `${item.name} · Gemini artwork`, itemId: item.id, step: "design", dataUrl: artwork });
      setArt((a) => ({ ...a, busy: false, note: "" }));
    } catch {
      setArt((a) => ({ ...a, busy: false, note: "Gemini unavailable, using your logo." }));
    }
  };
  // Gemini photo-real mockup (POST /api/merch/mockup) for items with a product photo. On any failure the
  // photo mockup above stays as it is.
  const hasPhoto = Boolean(PHOTOS[item.shape]);
  const generatePhoto = async () => {
    setShot({ busy: true, note: "" });
    try {
      const resp = await fetch("/api/merch/mockup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item: item.name, color: d.color, area: d.area, eventName: project.org.name, logoDataUrl: d.artwork || logo }),
        signal: AbortSignal.timeout(150000),
      });
      const data = await resp.json().catch(() => ({}));
      if (data.source !== "gemini" || !data.imageDataUrl) throw new Error(data.reason || "fallback");
      const photo = await shrink(data.imageDataUrl, 900);
      set({ photo });
      addAsset(update, { kind: "mockup", title: `${item.name} · Gemini photo mockup`, itemId: item.id, step: "design", dataUrl: photo });
      setShot({ busy: false, note: "" });
    } catch {
      setShot({ busy: false, note: "Gemini unavailable, showing the photo mockup." });
    }
  };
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
    try { e.currentTarget.ownerSVGElement?.parentElement?.setPointerCapture?.(e.pointerId); } catch { /* drag still works without capture */ }
  };
  const elements = d.elements || [];
  const onElementPointerDown = (id, e) => {
    e.preventDefault();
    e.stopPropagation();
    const el = elements.find((x) => x.id === id);
    if (!el) return;
    const p = toSvg(e);
    setSelectedEl(id);
    drag.current = { element: id, x: p.x, y: p.y, dx: el.ex || 0, dy: el.ey || 0 };
    try { e.currentTarget.ownerSVGElement?.parentElement?.setPointerCapture?.(e.pointerId); } catch { /* drag still works without capture */ }
  };
  const onPointerMove = (e) => {
    if (!drag.current) return;
    const p = toSvg(e);
    const clamp = (v) => Math.max(-LIMIT * 1.5, Math.min(LIMIT * 1.5, v));
    const nx = clamp(drag.current.dx + p.x - drag.current.x), ny = clamp(drag.current.dy + p.y - drag.current.y);
    if (drag.current.element) {
      set({ elements: elements.map((el) => (el.id === drag.current.element ? { ...el, ex: nx, ey: ny } : el)) });
    } else {
      set({ dx: Math.max(-LIMIT, Math.min(LIMIT, nx)), dy: Math.max(-LIMIT, Math.min(LIMIT, ny)) });
    }
  };
  const endDrag = () => { drag.current = null; };

  const save = () => {
    const version = (d.versions || 0) + 1;
    set({ saved: true, versions: version });
    addAsset(update, {
      kind: "design",
      title: `${item.name} · version ${version}`,
      itemId: item.id,
      step: "design",
      svg: exportSvg(svgRef.current),
      credits: elements.filter(needsCredit).map(creditLine),
    });
  };

  return (
    <>
    <div className="vfd-menu">
      <Segmented label="Design menu" value={menu} onChange={setMenu}
        options={[{ id: "design", name: "Logo and artwork" }, { id: "studio", name: "Ready-made designs and 3D" }]} />
    </div>
    <div hidden={menu !== "design"}>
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
        <MerchArt
          ref={svgRef}
          className="vf-stage-art"
          shape={item.shape}
          color={d.color}
          area={d.area}
          logo={logo}
          artwork={d.artwork}
          mark={initials(project.org.name)}
          accent={brandColor(project)}
          scale={d.scale}
          dx={d.dx}
          dy={d.dy}
          showPrintArea
          onLogoPointerDown={onLogoPointerDown}
          elements={elements}
          onElementPointerDown={onElementPointerDown}
          selectedElement={selectedEl}
          title={`${item.name} mockup`}
        />
        <p className="vf-stage-caption">{item.name} · {d.area}. Drag the logo{elements.length ? " or any element" : ""} to move it.</p>
        {hasPhoto && d.photo && (
          <figure className="vf-gemini-photo">
            <img src={d.photo} alt={`${item.name} photo mockup made by Gemini`} />
            <figcaption>
              Gemini photo mockup <Button variant="plain" onClick={() => set({ photo: null })}>Remove</Button>
            </figcaption>
          </figure>
        )}
      </div>

      <Card title="Adjust" className="vf-studio-controls">
        <div className="vf-control">
          <span className="vf-label">Print area</span>
          <Segmented label="Print area" options={item.areas} value={d.area} onChange={(area) => set({ area, dx: 0, dy: 0 })} />
        </div>
        <div className="vf-control">
          <span className="vf-label">Colour</span>
          <div className="vf-swatches vf-swatches-lg" role="group" aria-label="Product colour">
            {colours.map((c) => (
              <button key={c.id} type="button" className={`vf-swatch ${d.color === c.hex ? "on" : ""}`} style={{ background: c.hex }}
                aria-label={c.name} aria-pressed={d.color === c.hex} title={c.name} onClick={() => set({ color: c.hex })} />
            ))}
          </div>
        </div>
        <label className="vf-control">
          <span className="vf-label">Logo size · {Math.round(d.scale * 100)}%</span>
          <input type="range" min="0.4" max="1.6" step="0.05" value={d.scale} onChange={(e) => set({ scale: Number(e.target.value) })} />
        </label>
        <div className="vf-control-row">
          <Button variant="plain" onClick={() => set({ dx: 0, dy: 0, scale: 1 })}>Reset position</Button>
        </div>
        <div className="vf-control">
          <span className="vf-label">Gemini artwork</span>
          <input type="text" placeholder="Style hint: retro, neon, minimal…" value={art.hint} maxLength={120}
            aria-label="Style hint for Gemini artwork" onChange={(e) => setArt((a) => ({ ...a, hint: e.target.value }))} />
          <Button variant="secondary" className="vf-wide" onClick={generateArtwork} disabled={art.busy}>
            {art.busy ? "Generating artwork…" : "Generate artwork with Gemini"}
          </Button>
          {d.artwork && <Button variant="plain" onClick={() => set({ artwork: null })}>Use my logo instead</Button>}
          {art.note && <Note>{art.note}</Note>}
          {hasPhoto && (
            <Button variant="secondary" className="vf-wide" onClick={generatePhoto} disabled={shot.busy}>
              {shot.busy ? "Generating photo mockup…" : "Generate photo mockup with Gemini"}
            </Button>
          )}
          {shot.note && <Note>{shot.note}</Note>}
        </div>
        <DesignElements
          project={project}
          update={update}
          elements={elements}
          onChange={(next) => set({ elements: next })}
          selected={selectedEl}
          onSelect={setSelectedEl}
          inkColor={isDark(d.color) ? "#f6f6f4" : brandColor(project, 0, "#16181c")}
        />
        <Button variant="primary" className="vf-wide" onClick={save}>
          {d.saved ? `Save as version ${(d.versions || 0) + 1}` : "Save design"}
        </Button>
        <Note>Saved designs go to Assets. Suppliers and Promotion use the latest version.</Note>
        {!logo && <Note>No logo yet, so this shows your initials. <a href="#/brand">Add a logo</a>.</Note>}
      </Card>
    </div>
    </div>
    {/* Ready-made designs for every item and the 3D model view (design/Studio.jsx). Kept mounted so voice commands reach it. */}
    <section className="vfd-studio-extra" hidden={menu !== "studio"}>
      <Studio project={project} update={update} />
    </section>
    </>
  );
}
