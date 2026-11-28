// Step 1: Organisation. Owner: see IDEA.md (open work).
import React, { useState } from "react";
import { Card, Field, Note } from "../shell/ui.jsx";
import { primaryLogo } from "../shell/project.js";
import { importBrandFile } from "../shell/colors.js";

const EVENT_TYPES = ["Hackathon", "Club event", "Networking night", "Conference", "Other"];

export default function OrganisationStep({ project, update }) {
  const o = project.org;
  const set = (k) => (e) => update("org", { [k]: e.target.value });
  const logo = primaryLogo(project);
  const [busy, setBusy] = useState(false);

  const onLogo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    await importBrandFile(file, update, { primary: true });
    setBusy(false);
    e.target.value = "";
  };

  return (
    <div className="vf-grid-2">
      <Card title="About the event">
        <div className="vf-form">
          <Field label="Organisation or event name">
            <input value={o.name} onChange={set("name")} placeholder="e.g. TMU Hackathon" />
          </Field>
          <Field label="Event type">
            <select value={o.eventType} onChange={set("eventType")}>
              {EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </Field>
          <div className="vf-row">
            <Field label="Date">
              <input type="date" value={o.date} onChange={set("date")} />
            </Field>
            <Field label="Headcount">
              <input type="number" min="1" inputMode="numeric" value={o.headcount} onChange={set("headcount")} placeholder="350" />
            </Field>
          </div>
          <Field label="Event idea" hint="A sentence or two about the theme and vibe. Gemini uses it for merch ideas and Nano Banana artwork.">
            <textarea rows="3" maxLength={300} value={o.idea || ""} onChange={set("idea")}
              placeholder="e.g. A space-themed hackathon where students build climate tools overnight" />
          </Field>
          <Field label="Merch budget (CAD)" hint="A rough number is fine. Suppliers use it to compare quotes.">
            <input type="number" min="0" inputMode="numeric" value={o.budget} onChange={set("budget")} placeholder="6000" />
          </Field>
        </div>
      </Card>

      <Card title="Logo">
        {logo ? (
          <div className="vf-logo-preview">
            <img src={logo.dataUrl} alt={`${logo.name} logo`} />
            <div>
              <p className="vf-strong">{logo.name}</p>
              <div className="vf-swatches">
                {project.brand.colors.map((c) => <span key={c} className="vf-swatch" style={{ background: c }} title={c} />)}
              </div>
              <a href="#/brand">Manage in Brand imports →</a>
            </div>
          </div>
        ) : (
          <Note>No logo yet. Upload one here, or add logos and art in the Brand imports tab.</Note>
        )}
        <label className="vf-btn vf-btn-secondary vf-upload">
          {busy ? "Reading…" : logo ? "Replace logo" : "Upload logo"}
          <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" onChange={onLogo} hidden />
        </label>
        <Note>The logo and its colours are saved to Brand imports, and every later step uses them.</Note>
      </Card>
    </div>
  );
}
