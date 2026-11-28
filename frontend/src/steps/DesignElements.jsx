// Design step: search open-licence icons (Iconify) and images (Openverse) and add them to the merch.
// Backend: backend/elements.py. Every element keeps its creator and licence for the credits.
import React, { useState } from "react";
import { Button, Note, Segmented } from "../shell/ui.jsx";
import { uid } from "../shell/project.js";

const SOURCES = [
  { id: "icons", name: "Icons" },
  { id: "images", name: "Images" },
];
const ERRORS = {
  rate_limited: "The image library is busy. Try again in a minute.",
  search_failed: "Search didn't work. Try another word.",
};

function toDataUrl(blob, max = 480) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(r.error);
    r.onload = () => {
      if (blob.type === "image/svg+xml") return resolve(r.result); // vectors stay sharp and small
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/webp", 0.85));
      };
      img.onerror = () => resolve(r.result);
      img.src = r.result;
    };
    r.readAsDataURL(blob);
  });
}

export function creditLine(el) {
  return `${el.title} by ${el.creator} (${el.license})`;
}

export default function DesignElements({ elements, onChange, selected, onSelect, inkColor }) {
  const [source, setSource] = useState("icons");
  const [q, setQ] = useState("");
  const [state, setState] = useState({ busy: false, results: [], error: "", adding: "" });

  const search = async (e) => {
    e?.preventDefault();
    if (!q.trim()) return;
    setState((s) => ({ ...s, busy: true, error: "" }));
    try {
      const resp = await fetch(`/api/elements/search?source=${source}&q=${encodeURIComponent(q.trim())}`);
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) throw new Error(data.detail || "search_failed");
      setState({ busy: false, results: data.results, error: data.results.length ? "" : "Nothing found. Try another word.", adding: "" });
    } catch (err) {
      setState({ busy: false, results: [], error: ERRORS[err.message] || ERRORS.search_failed, adding: "" });
    }
  };

  const thumbUrl = (r) => (r.kind === "icon" ? `${r.thumb}?color=${encodeURIComponent(inkColor)}` : r.thumb);

  const add = async (r) => {
    setState((s) => ({ ...s, adding: r.id }));
    try {
      const blob = await (await fetch(thumbUrl(r))).blob();
      const src = await toDataUrl(blob);
      const el = {
        id: uid(), kind: r.kind, src, title: r.title, creator: r.creator, license: r.license,
        license_url: r.license_url, source_url: r.source_url,
        // start below the logo, spread sideways when there are several
        ex: ((elements.length % 3) - 1) * 44, ey: 56, size: r.kind === "icon" ? 0.9 : 1,
      };
      onChange([...elements, el]);
      onSelect(el.id);
    } catch {
      setState((s) => ({ ...s, error: "Couldn't add that one. Try another." }));
    }
    setState((s) => ({ ...s, adding: "" }));
  };

  const setEl = (id, patch) => onChange(elements.map((el) => (el.id === id ? { ...el, ...patch } : el)));
  const remove = (id) => onChange(elements.filter((el) => el.id !== id));

  return (
    <div className="vf-control vf-elements">
      <span className="vf-label">Design elements</span>
      <Segmented label="Element type" options={SOURCES} value={source}
        onChange={(v) => { setSource(v); setState({ busy: false, results: [], error: "", adding: "" }); }} />
      <form className="vf-elements-search" onSubmit={search}>
        <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={60}
          placeholder={source === "icons" ? "e.g. rocket, code, star" : "e.g. city skyline, stars"} aria-label="Search design elements" />
        <Button variant="secondary" onClick={search} disabled={state.busy || !q.trim()}>{state.busy ? "…" : "Search"}</Button>
      </form>
      {state.error && <Note>{state.error}</Note>}
      {state.results.length > 0 && (
        <div className="vf-elements-grid" role="list">
          {state.results.map((r) => (
            <button key={r.id} type="button" role="listitem" className="vf-element-pick" onClick={() => add(r)}
              disabled={state.adding === r.id} title={`Add ${creditLine(r)}`}>
              <img src={thumbUrl(r)} alt={r.title} loading="lazy" />
            </button>
          ))}
        </div>
      )}
      <Note>
        {source === "icons" ? "Open-source icons from Iconify." : "Creative Commons images from Openverse (CC0, public domain or CC BY)."}{" "}
        All free to print. Credits are saved with the design.
      </Note>

      {elements.length > 0 && (
        <ul className="vf-element-list">
          {elements.map((el) => (
            <li key={el.id} className={selected === el.id ? "on" : ""}>
              <button type="button" className="vf-element-row" onClick={() => onSelect(el.id)} aria-pressed={selected === el.id}>
                <img src={el.src} alt="" />
                <span>
                  <span className="vf-strong">{el.title}</span>
                  <span className="vf-muted">
                    {el.creator} · {el.license_url ? <a href={el.license_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{el.license}</a> : el.license}
                  </span>
                </span>
              </button>
              {selected === el.id && (
                <div className="vf-element-controls">
                  <label className="vf-control">
                    <span className="vf-label">Size · {Math.round((el.size || 1) * 100)}%</span>
                    <input type="range" min="0.2" max="2" step="0.05" value={el.size || 1} onChange={(e) => setEl(el.id, { size: Number(e.target.value) })} />
                  </label>
                  <div className="vf-control-row">
                    <Button variant="plain" onClick={() => setEl(el.id, { ex: 0, ey: 0 })}>Centre</Button>
                    {el.source_url && <a className="vf-btn vf-btn-plain" href={el.source_url} target="_blank" rel="noreferrer">Source</a>}
                    <Button variant="plain" onClick={() => remove(el.id)}>Remove</Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
