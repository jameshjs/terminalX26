// Step 2: Merch ideas. Owner: see IDEA.md (open work).
import React, { useState } from "react";
import { Button, Card, Field, Note } from "../shell/ui.jsx";
import MerchArt from "../shell/MerchArt.jsx";
import { CATALOG, makeCustomItem } from "../shell/catalog.js";
import { brandColor, initials, primaryLogo, uid } from "../shell/project.js";

// Gemini ranking via POST /api/merch/ideas (backend/ideation.py). Only runs when asked: each call is billed.
const GEMINI_KEYS = { tee: "tshirt", hoodie: "hoodie", cap: "cap", tote: "tote", sticker: "sticker", mug: "mug", poster: "poster", bottle: "bottle" };
const EVENT_TYPE_KEYS = { Hackathon: "hackathon", "Club event": "club", "Networking night": "networking", Conference: "conference" };
const FIT_ORDER = { strong: 0, good: 1, okay: 2 };
const GEMINI_ERRORS = {
  not_configured: "Gemini isn't set up on this server yet (it needs GEMINI_API_KEY or GOOGLE_API_KEY). Showing the built-in list.",
  rate_limited: "Too many Gemini requests from here. Try again in a few minutes.",
  timeout: "Gemini took too long to answer. Showing the built-in list.",
};

function briefFor(project) {
  const o = project.org;
  return {
    org: o.name.trim(),
    event_type: EVENT_TYPE_KEYS[o.eventType] || "other",
    headcount: Number(o.headcount) || null,
    budget: o.budget === "" ? null : Number(o.budget),
    date: o.date || "",
    goal: (o.idea || "").trim().slice(0, 600),
    brand_colours: project.brand.colors.slice(0, 8),
  };
}

export default function IdeasStep({ project, update }) {
  const selected = new Set(project.ideas.selected);
  const logo = primaryLogo(project)?.dataUrl;
  const mark = initials(project.org.name);
  const accent = brandColor(project);
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [asking, setAsking] = useState(false);
  const ai = project.ideas.ai;
  const briefKey = JSON.stringify(briefFor(project));
  const aiFresh = ai && ai.brief === briefKey && !ai.error;

  const askGemini = async () => {
    setAsking(true);
    let result;
    try {
      const resp = await fetch("/api/merch/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: briefKey,
        signal: AbortSignal.timeout(45000),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok || !Array.isArray(data.ideas)) throw new Error(data.reason || "failed");
      const ranked = {};
      data.ideas.forEach((i) => {
        const id = GEMINI_KEYS[i.key];
        if (id && typeof i.why === "string") ranked[id] = { why: i.why.slice(0, 200), fit: FIT_ORDER[i.fit] != null ? i.fit : "good" };
      });
      const creative = (data.creative || []).filter((c) => c && c.name && c.why).slice(0, 4).map((c) => ({ name: String(c.name).slice(0, 40), why: String(c.why).slice(0, 200) }));
      result = { brief: briefKey, ranked, creative };
    } catch (err) {
      result = { brief: briefKey, error: err?.name === "TimeoutError" ? "timeout" : err?.message || "failed" };
    }
    update("ideas", { ai: result });
    setAsking(false);
  };

  const toggle = (id) =>
    update("ideas", (i) => ({
      ...i,
      selected: selected.has(id) ? i.selected.filter((x) => x !== id) : [...i.selected, id],
    }));

  const addCustom = () => {
    if (!name.trim()) return;
    update("ideas", (i) => ({ ...i, custom: [...i.custom, makeCustomItem(name.trim(), notes.trim(), `custom-${uid()}`)] }));
    setName("");
    setNotes("");
  };

  const removeCustom = (id) => update("ideas", (i) => ({ ...i, custom: i.custom.filter((c) => c.id !== id) }));

  const count = project.ideas.selected.length + project.ideas.custom.length;
  const who = project.org.headcount ? `${project.org.headcount} people` : "your event";

  return (
    <>
      <Card>
        <div className="vf-card-head">
          <p className="vf-note">
            Suggestions for {who}{project.org.eventType ? ` at a ${project.org.eventType.toLowerCase()}` : ""}. {count} selected.{" "}
            {aiFresh ? "Ranked by Gemini for this event." : "This is the built-in list."}
          </p>
          <Button variant={aiFresh ? "secondary" : "primary"} onClick={askGemini} disabled={asking}>
            {asking ? "Asking Gemini…" : aiFresh ? "Ask again" : "Rank with Gemini"}
          </Button>
        </div>
        {ai?.error && ai.brief === briefKey && <Note>{GEMINI_ERRORS[ai.error] || "Gemini couldn't answer. Showing the built-in list."}</Note>}
      </Card>

      {["Standard", "Creative"].map((group) => (
        <section key={group} className="vf-section">
          <h2 className="vf-section-title">{group}</h2>
          <div className="vf-idea-grid">
            {CATALOG.filter((c) => c.group === group)
              .map((c) => ({ ...c, ai: aiFresh ? ai.ranked[c.id] : null }))
              .sort((a, b) => (a.ai ? FIT_ORDER[a.ai.fit] : 3) - (b.ai ? FIT_ORDER[b.ai.fit] : 3))
              .map((c) => {
              const on = selected.has(c.id);
              return (
                <button key={c.id} type="button" className={`vf-idea ${on ? "on" : ""}`} aria-pressed={on} onClick={() => toggle(c.id)}>
                  <MerchArt className="vf-idea-art" shape={c.shape} color="#f6f6f4" logo={logo} mark={mark} accent={accent} title={c.name} />
                  <span className="vf-idea-name">{c.name}<span className="vf-check" aria-hidden="true">{on ? "✓" : "+"}</span></span>
                  <span className="vf-idea-reason">{c.ai ? c.ai.why : c.reason}</span>
                  <span className="vf-idea-cost">{c.ai ? `Gemini: ${c.ai.fit} fit · ` : ""}Cost: {c.cost.toLowerCase()}</span>
                </button>
              );
            })}
          </div>
        </section>
      ))}

      {aiFresh && ai.creative.length > 0 && (
        <section className="vf-section">
          <h2 className="vf-section-title">Gemini's creative ideas</h2>
          <div className="vf-grid-2">
            {ai.creative.map((c) => {
              const added = project.ideas.custom.some((x) => x.name === c.name);
              return (
                <Card key={c.name} title={c.name} aside={
                  <Button variant={added ? "plain" : "secondary"} disabled={added}
                    onClick={() => update("ideas", (i) => ({ ...i, custom: [...i.custom, makeCustomItem(c.name, c.why, `custom-${uid()}`)] }))}>
                    {added ? "Added" : "Add"}
                  </Button>}>
                  <p className="vf-note">{c.why}</p>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      <section className="vf-section">
        <h2 className="vf-section-title">Your own idea</h2>
        <Card>
          <div className="vf-row vf-row-end">
            <Field label="Item">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Glow-in-the-dark wristband" onKeyDown={(e) => e.key === "Enter" && addCustom()} />
            </Field>
            <Field label="Notes (optional)">
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Colour, material, anything else" onKeyDown={(e) => e.key === "Enter" && addCustom()} />
            </Field>
            <Button variant="secondary" onClick={addCustom} disabled={!name.trim()}>Add</Button>
          </div>
          {project.ideas.custom.length > 0 && (
            <ul className="vf-list">
              {project.ideas.custom.map((c) => (
                <li key={c.id}>
                  <span><span className="vf-strong">{c.name}</span>{c.notes && <span className="vf-muted"> · {c.notes}</span>}</span>
                  <Button variant="plain" onClick={() => removeCustom(c.id)}>Remove</Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
    </>
  );
}
