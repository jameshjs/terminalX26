// Landing page at #/ (and /): what VoiceForge does, live mockups with the event's logo, and a way in.
import React from "react";
import "./landing.css";
import PhotoMockup from "../shell/PhotoMockup.jsx";
import { STEPS, TABS, primaryLogo } from "../shell/project.js";

const HERO = [
  { shape: "tee", color: "#ffffff", label: "T-shirt" },
  { shape: "hoodie", color: "#e4d5b7", label: "Hoodie" },
  { shape: "cap", color: "#ffc018", label: "Cap" },
  { shape: "bottle", color: "#0078d8", label: "Water bottle" },
];

export default function Landing({ project, onDemo }) {
  const logo = primaryLogo(project)?.dataUrl;
  const name = project.org.name.trim();
  const started = Boolean(name);

  return (
    <main className="vf-landing">
      <section className="vf-landing-hero">
        <div className="vf-landing-copy">
          <h1>From your logo to merch, suppliers and posters.</h1>
          <p className="vf-landing-lede">
            Give VoiceForge your organisation's name and logo. It suggests merch for your event, puts your logo on
            every item, finds suppliers to quote, and makes the posters, all in one flow.
          </p>
          <div className="vf-landing-actions">
            <a className="vf-btn vf-btn-primary" href="#/flow/organisation">{started ? `Continue ${name}` : "Start your event"}</a>
            <button type="button" className="vf-btn vf-btn-secondary" onClick={onDemo}>Try the demo event</button>
          </div>
        </div>
        <div className="vf-landing-mocks" aria-label={logo ? `Your logo on merch` : "Example merch"}>
          {HERO.map((m) => (
            <figure key={m.shape} className="vf-landing-mock">
              <PhotoMockup shape={m.shape} logo={logo} color={m.color} eventName={name || "Your event"} title={`${m.label} mockup`} />
              <figcaption>{m.label}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="vf-landing-steps" aria-labelledby="vf-how">
        <h2 id="vf-how">How it works</h2>
        <ol>
          {STEPS.map((s, i) => (
            <li key={s.id}>
              <a href={`#/flow/${s.id}`}>
                <span className="vf-landing-num" aria-hidden="true">{i + 1}</span>
                <span><strong>{s.title}</strong>{s.blurb ? <span className="vf-landing-blurb">{s.blurb}</span> : null}</span>
              </a>
            </li>
          ))}
        </ol>
        <p className="vf-landing-tabs">
          Any time: {TABS.map((t, i) => (
            <React.Fragment key={t.id}>{i ? ", " : ""}<a href={`#/${t.id}`}>{t.title}</a></React.Fragment>
          ))}.
        </p>
      </section>
    </main>
  );
}
