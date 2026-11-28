// Step 5: Promotion. Owner: see IDEA.md (open work). Event poster + wayfinding poster.
import React, { useRef } from "react";
import { Button, Card, Field, Note, Segmented, downloadText, slug } from "../shell/ui.jsx";
import MerchArt, { isDark } from "../shell/MerchArt.jsx";
import { GARMENT_COLORS, selectedItems } from "../shell/catalog.js";
import { addAsset, brandColor, initials, primaryLogo } from "../shell/project.js";
import SocialKit from "./SocialKit.jsx";

const W = 420, H = 594; // A-series ratio

function wrap(text, max) {
  const words = (text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > max && line) { lines.push(line); line = w; }
    else line = (line + " " + w).trim();
  }
  if (line) lines.push(line);
  return lines;
}

function listMerch(items) {
  const names = items.map((i) => i.name.toLowerCase());
  if (names.length <= 1) return names[0] || "merch";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

function EventPoster({ project, items, headline, refEl }) {
  const bg = brandColor(project, 0, "#16181c");
  const ink = isDark(bg) ? "#f6f6f4" : "#16181c";
  const accent = brandColor(project, 1, isDark(bg) ? "#f6f6f4" : "#16181c");
  const logo = primaryLogo(project)?.dataUrl;
  const o = project.org, v = project.venue;
  const date = o.date ? new Date(o.date + "T00:00").toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric" }) : "Date to be announced";
  const titleLines = wrap(headline || o.name || "Your event", 12).slice(0, 3);
  const shown = items.slice(0, 3);
  const tile = 110, gap = 14, startX = (W - (shown.length * tile + (shown.length - 1) * gap)) / 2;
  const tagLines = wrap(`Free ${listMerch(shown)} for every attendee`, 40).slice(0, 2);

  return (
    <svg ref={refEl} viewBox={`0 0 ${W} ${H}`} xmlns="http://www.w3.org/2000/svg" className="vf-poster" role="img" aria-label="Event poster">
      <rect width={W} height={H} fill={bg} />
      {logo ? (
        <g>
          {/* white plate so dark logos stay visible on any poster colour */}
          <rect x="28" y="26" width="150" height="64" rx="12" fill="#ffffff" />
          <image href={logo} x="38" y="34" width="130" height="48" preserveAspectRatio="xMidYMid meet" />
        </g>
      )
        : <text x="32" y="70" fontFamily="Inter, system-ui, sans-serif" fontWeight="700" fontSize="28" fill={ink}>{initials(o.name)}</text>}
      <text x="32" y="130" fontFamily="Inter, system-ui, sans-serif" fontWeight="600" fontSize="14" fill={ink} opacity="0.8">{o.eventType || "Event"} · {o.headcount ? `${o.headcount} people` : ""}</text>
      {titleLines.map((l, i) => (
        <text key={i} x="32" y={190 + i * 50} fontFamily="Inter, system-ui, sans-serif" fontWeight="800" fontSize="48" letterSpacing="-1" fill={ink}>{l}</text>
      ))}
      <text x="32" y={190 + titleLines.length * 50 + 6} fontFamily="Inter, system-ui, sans-serif" fontWeight="600" fontSize="16" fill={accent}>{date}</text>
      {shown.map((it, i) => {
        const d = project.designs[it.id] || {};
        return (
          <g key={it.id}>
            <rect x={startX + i * (tile + gap)} y="346" width={tile} height={tile} rx="12" fill={ink} opacity="0.08" />
            <MerchArt elements={(project.designs[it.id] || {}).elements || []} x={startX + i * (tile + gap)} y="346" width={tile} height={tile} shape={it.shape} color={d.color || GARMENT_COLORS[1].hex}
              area={d.area || it.areas[0]} scale={d.scale || 1} dx={d.dx || 0} dy={d.dy || 0} logo={logo} mark={initials(o.name)} accent={brandColor(project)} />
          </g>
        );
      })}
      {tagLines.map((l, i) => (
        <text key={i} x={W / 2} y={486 + i * 21} textAnchor="middle" fontFamily="Inter, system-ui, sans-serif" fontWeight="700" fontSize="16" fill={ink}>{l}</text>
      ))}
      <line x1="32" x2={W - 32} y1="530" y2="530" stroke={ink} strokeOpacity="0.25" />
      <text x="32" y="554" fontFamily="Inter, system-ui, sans-serif" fontWeight="600" fontSize="13" fill={ink}>{[v.building, v.room].filter(Boolean).join(" · ") || "Venue to be announced"}</text>
      <text x="32" y="574" fontFamily="Inter, system-ui, sans-serif" fontSize="12" fill={ink} opacity="0.8">{v.address}</text>
    </svg>
  );
}

const ARROWS = {
  right: "M90 250 L250 250 L250 190 L340 290 L250 390 L250 330 L90 330 Z",
  left: "M330 250 L170 250 L170 190 L80 290 L170 390 L170 330 L330 330 Z",
  up: "M170 420 L170 260 L110 260 L210 170 L310 260 L250 260 L250 420 Z",
};

function WayfindingPoster({ project, arrow, refEl }) {
  const ink = "#16181c";
  const accent = brandColor(project, 0, "#1f4fd8");
  const o = project.org, v = project.venue;
  const nameLines = wrap(o.name || "Your event", 16).slice(0, 2);
  const dir = wrap(v.directions, 44).slice(0, 3);
  return (
    <svg ref={refEl} viewBox={`0 0 ${W} ${H}`} xmlns="http://www.w3.org/2000/svg" className="vf-poster" role="img" aria-label="Wayfinding poster">
      <rect width={W} height={H} fill="#ffffff" />
      <rect width={W} height="14" fill={accent} />
      {nameLines.map((l, i) => (
        <text key={i} x="32" y={70 + i * 38} fontFamily="Inter, system-ui, sans-serif" fontWeight="800" fontSize="34" fill={ink}>{l}</text>
      ))}
      <text x="32" y={70 + nameLines.length * 38} fontFamily="Inter, system-ui, sans-serif" fontWeight="600" fontSize="18" fill={accent}>This way</text>
      <path d={ARROWS[arrow] || ARROWS.right} fill={accent} transform="translate(0 0)" />
      <text x="32" y="470" fontFamily="Inter, system-ui, sans-serif" fontWeight="700" fontSize="22" fill={ink}>{v.building || "Building to be set in Venue"}</text>
      <text x="32" y="498" fontFamily="Inter, system-ui, sans-serif" fontSize="17" fill={ink}>{v.room || "Room to be set in Venue"}</text>
      {dir.map((l, i) => (
        <text key={i} x="32" y={530 + i * 18} fontFamily="Inter, system-ui, sans-serif" fontSize="13" fill="#4a4e55">{l}</text>
      ))}
    </svg>
  );
}

export default function PromotionStep({ project, update }) {
  const items = selectedItems(project);
  const eventRef = useRef(null);
  const wayRef = useRef(null);
  const p = project.promotion;
  const name = slug(project.org.name);

  const save = (ref, title) => addAsset(update, { kind: "poster", title, step: "promotion", svg: ref.current?.outerHTML || "" });
  const download = (ref, file) => downloadText(file, ref.current?.outerHTML || "");

  return (
    <>
      <Card title="Poster text">
        <div className="vf-row vf-row-end">
          <Field label="Headline" hint="Leave blank to use the event name.">
            <input value={p.headline} onChange={(e) => update("promotion", { headline: e.target.value })} placeholder={project.org.name || "Your event"} />
          </Field>
          <div className="vf-control">
            <span className="vf-label">Wayfinding arrow</span>
            <Segmented label="Arrow direction" value={p.arrow} onChange={(arrow) => update("promotion", { arrow })}
              options={[{ id: "left", name: "Left" }, { id: "up", name: "Ahead" }, { id: "right", name: "Right" }]} />
          </div>
        </div>
        {(!project.venue.building || !project.venue.room) && (
          <Note>The building and room come from the <a href="#/venue">Venue tab</a>.</Note>
        )}
        {!items.some((i) => project.designs[i.id]?.saved) && (
          <Note>The merch on the poster uses your designs from <a href="#/flow/design">step 3</a>.</Note>
        )}
      </Card>

      <div className="vf-grid-2 vf-posters">
        <Card title="Event poster">
          <EventPoster project={project} items={items} headline={p.headline} refEl={eventRef} />
          <div className="vf-control-row">
            <Button variant="primary" onClick={() => save(eventRef, "Event poster")}>Save to Assets</Button>
            <Button variant="secondary" onClick={() => download(eventRef, `${name}-event-poster.svg`)}>Download SVG</Button>
          </div>
        </Card>
        <Card title="Wayfinding poster">
          <WayfindingPoster project={project} arrow={p.arrow} refEl={wayRef} />
          <div className="vf-control-row">
            <Button variant="primary" onClick={() => save(wayRef, `Wayfinding poster · ${p.arrow}`)}>Save to Assets</Button>
            <Button variant="secondary" onClick={() => download(wayRef, `${name}-wayfinding-${p.arrow}.svg`)}>Download SVG</Button>
          </div>
        </Card>
      </div>

      <SocialKit project={project} update={update} items={items} />
    </>
  );
}
