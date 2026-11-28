// Promotion add-on (Kash): event images sized for Luma and LinkedIn, downloadable as PNG.
// Uses the same brand colours, logo and merch art as the posters above.
import React, { useRef, useState } from "react";
import { Button, Note, slug } from "../shell/ui.jsx";
import MerchArt, { isDark } from "../shell/MerchArt.jsx";
import { GARMENT_COLORS } from "../shell/catalog.js";
import { addAsset, brandColor, initials, primaryLogo } from "../shell/project.js";
import "./social.css";

// Sizes: Luma asks for a square cover (help.luma.com/p/event-cover-images). LinkedIn: 1.91:1 link/post
// image is the documented 1200×627; 4:5 portrait performs best in the feed; event banners are 16:9.
export const SOCIAL_FORMATS = [
  { id: "luma", platform: "Luma", name: "Event cover", w: 1200, h: 1200 },
  { id: "linkedin-post", platform: "LinkedIn", name: "Post", w: 1200, h: 627 },
  { id: "linkedin-portrait", platform: "LinkedIn", name: "Portrait post", w: 1080, h: 1350 },
  { id: "linkedin-event", platform: "LinkedIn", name: "Event banner", w: 1920, h: 1080 },
];

const FONT = "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

function merchPhrase(items, headcount) {
  const names = items.slice(0, 3).map((i) => i.name.toLowerCase());
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} & ${names.at(-1)}` : names[0] || "merch";
  return `Free ${list} for ${headcount ? `all ${headcount}` : "every"} ${headcount ? "builders" : "attendee"}`;
}

// Units' logo route can recolour itself; uploaded logos are used as they are.
const logoFor = (logo, onDark) => (logo && logo.startsWith("/api/brand/units-logo.svg") ? `/api/brand/units-logo.svg?ink=${onDark ? "f6f6f4" : "161616"}` : logo);

function SocialArt({ f, project, items, refEl }) {
  const { w, h } = f;
  const bg = brandColor(project, 0, "#16181c");
  const dark = isDark(bg);
  const ink = dark ? "#f6f6f4" : "#16181c";
  const o = project.org;
  const logo = primaryLogo(project)?.dataUrl;
  const title = (project.promotion?.headline || o.name || "Your event").trim();
  const date = o.date ? new Date(o.date + "T00:00").toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric" }) : "Date to be announced";
  const where = [project.venue?.building, project.venue?.address?.split(",").slice(-1)[0]?.trim()].filter(Boolean).join(" · ");
  const wide = w / h > 1.4;
  const pad = Math.round(Math.min(w, h) * 0.075);
  const unit = Math.min(w, h) / 100; // type scale

  // text block on the left for wide images, top for square/tall; merch row fills the rest
  const textW = wide ? w * 0.52 : w - pad * 2;
  const titleSize = Math.min(unit * (wide ? 12 : 11), (textW / Math.max(6, title.length)) * 1.7);
  const shown = items.slice(0, 3);
  const zone = wide ? { x: w * 0.55, y: pad, w: w * 0.45 - pad, h: h - pad * 2 } : { x: pad, y: h * 0.5, w: w - pad * 2, h: h * 0.5 - pad * 1.6 };
  const gap = unit * 2;
  const tile = Math.min((zone.w - gap * (shown.length - 1)) / Math.max(1, shown.length), zone.h);
  const rowX = zone.x + (zone.w - (tile * shown.length + gap * (shown.length - 1))) / 2;
  const rowY = zone.y + (zone.h - tile) / 2;

  return (
    <svg ref={refEl} viewBox={`0 0 ${w} ${h}`} width={w} height={h} xmlns="http://www.w3.org/2000/svg" className="vf-social-svg" role="img" aria-label={`${f.platform} ${f.name}`}>
      <rect width={w} height={h} fill={bg} />
      {logo
        ? <image href={logoFor(logo, dark)} x={pad} y={pad} width={unit * 26} height={unit * 9} preserveAspectRatio="xMinYMin meet" />
        : <text x={pad} y={pad + unit * 7} fontFamily={FONT} fontWeight="700" fontSize={unit * 7} fill={ink}>{initials(o.name)}</text>}
      <text x={pad} y={pad + unit * 22} fontFamily={FONT} fontWeight="600" fontSize={unit * 3.4} fill={ink} opacity="0.75" letterSpacing={unit * 0.2}>
        {(o.eventType || "Event").toUpperCase()}{o.headcount ? ` · ${o.headcount} PEOPLE` : ""}
      </text>
      <text x={pad} y={pad + unit * 22 + titleSize * 1.05} fontFamily={FONT} fontWeight="800" fontSize={titleSize} letterSpacing={-titleSize * 0.03} fill={ink}>{title}</text>
      <text x={pad} y={pad + unit * 22 + titleSize * 1.05 + unit * 7} fontFamily={FONT} fontWeight="600" fontSize={unit * 4.2} fill={ink}>{date}</text>
      {where && <text x={pad} y={pad + unit * 22 + titleSize * 1.05 + unit * 12.5} fontFamily={FONT} fontSize={unit * 3.4} fill={ink} opacity="0.75">{where}</text>}
      {shown.map((it, i) => {
        const d = project.designs[it.id] || {};
        const color = d.color || GARMENT_COLORS[1].hex;
        return (
          <g key={it.id}>
            <rect x={rowX + i * (tile + gap)} y={rowY} width={tile} height={tile} rx={unit * 2} fill={ink} opacity="0.07" />
            <MerchArt elements={(project.designs[it.id] || {}).elements || []} x={rowX + i * (tile + gap)} y={rowY} width={tile} height={tile} shape={it.shape} color={color}
              area={d.area || it.areas[0]} scale={d.scale || 1} dx={d.dx || 0} dy={d.dy || 0}
              logo={logoFor(logo, isDark(color))} mark={initials(o.name)} accent={brandColor(project, 1)} />
          </g>
        );
      })}
      {shown.length > 0 && (
        <text x={wide ? pad : w / 2} y={h - pad * 0.7} textAnchor={wide ? "start" : "middle"} fontFamily={FONT} fontWeight="600" fontSize={unit * 3.4} fill={ink}>
          {merchPhrase(shown, o.headcount)}
        </text>
      )}
    </svg>
  );
}

// SVG -> PNG. Images inside an SVG drawn to a canvas must be inlined first.
async function inlineImages(svgText) {
  const hrefs = [...new Set([...svgText.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith("data:")))];
  for (const href of hrefs) {
    try {
      const blob = await (await fetch(href.replace(/&amp;/g, "&"))).blob();
      const data = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
      svgText = svgText.split(`href="${href}"`).join(`href="${data}"`);
    } catch { /* leave it: that image just won't show in the PNG */ }
  }
  return svgText;
}

async function toPng(svgEl, w, h) {
  const text = await inlineImages(new XMLSerializer().serializeToString(svgEl));
  const url = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function FormatCard({ f, project, items, update }) {
  const ref = useRef(null);
  const [state, setState] = useState("");
  const file = `${slug(project.org.name)}-${f.id}-${f.w}x${f.h}.png`;
  const run = async (save) => {
    setState("working");
    try {
      const png = await toPng(ref.current, f.w, f.h);
      if (save) addAsset(update, { kind: "social", title: `${f.platform} ${f.name.toLowerCase()} · ${f.w}×${f.h}`, step: "promotion", dataUrl: png });
      else Object.assign(document.createElement("a"), { href: png, download: file }).click();
      setState(save ? "saved" : "");
    } catch {
      setState("error");
    }
  };
  return (
    <figure className="vf-social-card">
      <div className="vf-social-frame">
        <SocialArt f={f} project={project} items={items} refEl={ref} />
      </div>
      <figcaption><strong>{f.platform}</strong> {f.name.toLowerCase()} <span className="vf-muted">{f.w} × {f.h}</span></figcaption>
      <div className="vf-control-row">
        <Button variant="primary" onClick={() => run(false)} disabled={state === "working"}>{state === "working" ? "Rendering…" : "Download PNG"}</Button>
        <Button variant="plain" onClick={() => run(true)} disabled={state === "working"}>{state === "saved" ? "Saved to Assets" : "Save to Assets"}</Button>
        {state === "error" && <span className="vf-muted">Couldn't render. Try again.</span>}
      </div>
    </figure>
  );
}

export default function SocialKit({ project, update, items }) {
  return (
    <section className="vf-section">
      <h2 className="vf-section-title">Images for Luma and LinkedIn</h2>
      <Note>Sized for each platform, from your brand colours, logo, headline and merch designs.</Note>
      <div className="vf-social-grid">
        {SOCIAL_FORMATS.map((f) => <FormatCard key={f.id} f={f} project={project} items={items} update={update} />)}
      </div>
    </section>
  );
}
