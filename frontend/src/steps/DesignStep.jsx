// Step 3: Design. Owner: Arjun (IDEA.md). The 2D stage here is where the 3D model goes.
import React, { useRef, useState } from "react";
import { Button, Card, Empty, Note, Segmented } from "../shell/ui.jsx";
import MerchArt, { exportSvg } from "../shell/MerchArt.jsx";
import { GARMENT_COLORS, selectedItems } from "../shell/catalog.js";
import { addAsset, brandColor, initials, primaryLogo } from "../shell/project.js";

const LIMIT = 90;

export default function DesignStep({ project, update }) {
  const items = selectedItems(project);
  const [activeId, setActiveId] = useState(items[0]?.id);
  const svgRef = useRef(null);
  const drag = useRef(null);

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
    set({ saved: true, versions: version });
    addAsset(update, {
      kind: "design",
      title: `${item.name} · version ${version}`,
      itemId: item.id,
      step: "design",
      svg: exportSvg(svgRef.current),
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
        <MerchArt
          ref={svgRef}
          className="vf-stage-art"
          shape={item.shape}
          color={d.color}
          area={d.area}
          logo={logo}
          mark={initials(project.org.name)}
          accent={brandColor(project)}
          scale={d.scale}
          dx={d.dx}
          dy={d.dy}
          showPrintArea
          onLogoPointerDown={onLogoPointerDown}
          title={`${item.name} mockup`}
        />
        <p className="vf-stage-caption">{item.name} · {d.area}. Drag the logo to move it.</p>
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
        <Button variant="primary" className="vf-wide" onClick={save}>
          {d.saved ? `Save as version ${(d.versions || 0) + 1}` : "Save design"}
        </Button>
        <Note>Saved designs go to Assets. Suppliers and Promotion use the latest version.</Note>
        {!logo && <Note>No logo yet, so this shows your initials. <a href="#/brand">Add a logo</a>.</Note>}
      </Card>
    </div>
  );
}
