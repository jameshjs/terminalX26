// VoiceForge app shell: the main flow (5 steps) plus the Brand imports, Assets and Venue tabs.
import React, { useEffect, useRef, useState } from "react";
import "./shell.css";
import { STEPS, TABS, demoProject, emptyProject, stepStatus, useProject, primaryLogo } from "./project.js";
import { selectedItems } from "./catalog.js";
import { Button } from "./ui.jsx";
import { useVoiceBridge } from "./voiceBridge.js";
import VoiceDock from "./VoiceDock.jsx";
import { importBrandFile } from "./colors.js";
import unitsLogo from "./demo/units-logo.webp";

import OrganisationStep from "../steps/OrganisationStep.jsx";
import IdeasStep from "../steps/IdeasStep.jsx";
import DesignStep from "../steps/DesignStep.jsx";
import SuppliersStep from "../steps/SuppliersStep.jsx";
import PromotionStep from "../steps/PromotionStep.jsx";
import BrandTab from "../tabs/BrandTab.jsx";
import AssetsTab from "../tabs/AssetsTab.jsx";
import VenueTab from "../tabs/VenueTab.jsx";
import Landing from "../landing/Landing.jsx";

const STEP_VIEWS = {
  organisation: OrganisationStep,
  ideas: IdeasStep,
  design: DesignStep,
  suppliers: SuppliersStep,
  promotion: PromotionStep,
};
const TAB_VIEWS = { brand: BrandTab, assets: AssetsTab, venue: VenueTab };

// What each step takes in and what it hands to the next one. Shown on every step page.
const FLOW_IO = {
  organisation: { uses: ["Logo and colours from Brand imports"], gives: "The event details every later step builds on" },
  ideas: { uses: ["Event type, headcount and budget from Organisation", "Brand colours"], gives: "The merch you select goes to Design" },
  design: { uses: ["Selected merch from Merch ideas", "Logo from Brand imports"], gives: "Designs and print files for Suppliers and Promotion, saved to Assets" },
  suppliers: { uses: ["Designs from Design", "Headcount, budget and date from Organisation"], gives: "Approved quote requests to suppliers" },
  promotion: { uses: ["Merch designs from Design", "Building and room from Venue"], gives: "Event and wayfinding posters, saved to Assets" },
};

const THEME_KEY = "voiceforge.theme";
const systemTheme = () => (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light");

// Light/dark switch. Follows the system until the user picks one, then remembers it.
function useTheme() {
  const [choice, setChoice] = useState(() => localStorage.getItem(THEME_KEY));
  const [system, setSystem] = useState(systemTheme);
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!mq) return;
    const on = () => setSystem(mq.matches ? "dark" : "light");
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const theme = choice || system;
  useEffect(() => {
    document.documentElement.style.colorScheme = theme;
    document.documentElement.style.background = theme === "dark" ? "#111214" : "#f5f5f2";
  }, [theme]);
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    localStorage.setItem(THEME_KEY, next);
    setChoice(next);
  };
  return [theme, toggle];
}

// "Load demo event": the Units preset plus its logo in Brand imports (colours are read from the logo).
async function loadDemo(replace, update) {
  replace(demoProject());
  try {
    const blob = await (await fetch(unitsLogo)).blob();
    await importBrandFile(new File([blob], "Units logo.webp", { type: blob.type || "image/webp" }), update, { primary: true });
    // Colours read from the Units logo, ordered for the posters: blue background, yellow accent.
    update("brand", { colors: ["#0078d8", "#ffc018", "#a80018", "#181818"] });
  } catch {
    /* the demo still works without the logo */
  }
}

function parseHash() {
  const h = window.location.hash.replace(/^#\/?/, "");
  if (!h) return { view: "landing", step: null }; // / and #/ open the landing page
  const [view, id] = h.split("/");
  if (view === "flow" && STEP_VIEWS[id]) return { view: "flow", step: id };
  if (TAB_VIEWS[view]) return { view, step: null };
  return { view: "flow", step: null };
}

export default function Shell() {
  const [project, update, replace] = useProject();
  // VoiceOS and the in-app voice dock edit the same project (voiceBridge.js)
  useVoiceBridge(project, update, () => loadDemo(replace, update));
  const [route, setRoute] = useState(parseHash);
  const [lastStep, setLastStep] = useState("organisation");
  const [confirmReset, setConfirmReset] = useState(false);
  const [theme, toggleTheme] = useTheme();
  const vfRef = useRef(null);
  const chromeRef = useRef(null);

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (route.step) setLastStep(route.step);
    window.scrollTo({ top: 0 });
  }, [route.view, route.step]);

  useEffect(() => {
    if (!confirmReset) return;
    const t = setTimeout(() => setConfirmReset(false), 3000);
    return () => clearTimeout(t);
  }, [confirmReset]);

  useEffect(() => {
    const el = chromeRef.current;
    const root = vfRef.current;
    if (!el || !root) return;
    const syncHeight = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      root.style.setProperty("--chrome-h", `${h}px`);
      document.documentElement.style.scrollPaddingTop = `${h + 16}px`;
    };
    syncHeight();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [route.view]);

  const status = stepStatus(project);
  const currentStep = route.view === "flow" ? route.step || lastStep : null;
  const eventName = project.org.name.trim();
  const logo = primaryLogo(project);

  const props = { project, update };

  return (
    <div ref={vfRef} className={`vf ${route.view === "flow" ? "in-flow" : ""}`} data-theme={theme}>
      <div ref={chromeRef} className="vf-chrome">
        <header className="vf-top">
          <a className="vf-wordmark" href="#/">
            <span className="vf-logo-dot" aria-hidden="true" />
            VoiceForge
          </a>
          <a className="vf-event" href="#/brand" title="Brand imports">
            {logo && <img className="vf-brand-logo" src={logo.dataUrl} alt="" />}
            <span>{eventName || "New event"}</span>
          </a>
          <nav className="vf-nav" aria-label="Main">
            <a href={`#/flow/${currentStep || lastStep}`} className={route.view === "flow" ? "on" : ""}>
              Flow
            </a>
            {TABS.map((t) => (
              <a key={t.id} href={`#/${t.id}`} className={route.view === t.id ? "on" : ""}>
                {t.title}
              </a>
            ))}
          </nav>
          <div className="vf-top-actions">
            <Button variant="plain" className="vf-theme" onClick={toggleTheme} aria-pressed={theme === "light"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}>
              <span className="vf-theme-icon" aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>
              {theme === "dark" ? "Light mode" : "Dark mode"}
            </Button>
            <Button variant="plain" onClick={() => { loadDemo(replace, update); window.location.hash = "#/flow/organisation"; }}>
              Load demo event
            </Button>
            <Button
              variant="plain"
              onClick={() => {
                if (!confirmReset) return setConfirmReset(true);
                replace(emptyProject());
                setConfirmReset(false);
                window.location.hash = "#/flow/organisation";
              }}
            >
              {confirmReset ? "Click again to clear" : "Start over"}
            </Button>
          </div>
        </header>

        {route.view === "flow" && <Stepper current={currentStep} status={status} />}
      </div>

      {route.view === "landing" ? (
        <Landing project={project} onDemo={() => { loadDemo(replace, update); window.location.hash = "#/flow/organisation"; }} />
      ) : route.view === "flow" ? (
        <FlowView step={currentStep} status={status} project={project} {...props} />
      ) : (
        <TabView id={route.view} status={status} {...props} />
      )}
      <VoiceDock project={project} update={update} onLoadDemo={() => loadDemo(replace, update)} />
    </div>
  );
}

function Stepper({ current, status }) {
  const ref = useRef(null);
  // On narrow screens the stepper scrolls sideways: keep the current step in view.
  useEffect(() => {
    const el = ref.current?.querySelector('[aria-current="step"]');
    if (el && ref.current.scrollWidth > ref.current.clientWidth) {
      ref.current.scrollTo({ left: el.parentElement.offsetLeft - 16, behavior: "smooth" });
    }
  }, [current]);
  return (
    <ol ref={ref} className="vf-stepper" aria-label="Merch flow">
      {STEPS.map((s, i) => {
        const done = status[s.id];
        const state = s.id === current ? "current" : done ? "done" : "todo";
        return (
          <li key={s.id} className={`vf-stepper-item ${state}`}>
            <a href={`#/flow/${s.id}`} aria-current={s.id === current ? "step" : undefined}>
              <span className="vf-stepper-dot" aria-hidden="true">{done && s.id !== current ? "✓" : i + 1}</span>
              <span className="vf-stepper-text">
                <span className="vf-stepper-title">{s.title}</span>
                <span className="vf-stepper-blurb">{s.blurb}</span>
              </span>
            </a>
          </li>
        );
      })}
    </ol>
  );
}

function FlowView({ step, status, project, update }) {
  const index = STEPS.findIndex((s) => s.id === step);
  const meta = STEPS[index];
  const prev = STEPS[index - 1];
  const next = STEPS[index + 1];
  const View = STEP_VIEWS[step];
  const io = FLOW_IO[step];

  return (
    <div className="vf-flow">
      <div className="vf-body">
        <main className="vf-main">
          <div className="vf-step-head">
            <p className="vf-step-count">Step {index + 1} of {STEPS.length}</p>
            <h1>{meta.title}</h1>
            <p className="vf-step-blurb">{meta.blurb}.</p>
            <div className="vf-io">
              <div>
                <span className="vf-io-label">Uses</span>
                <ul>{io.uses.map((u) => <li key={u}>{u}</li>)}</ul>
              </div>
              <div>
                <span className="vf-io-label">Hands on</span>
                <ul><li>{io.gives}</li></ul>
              </div>
            </div>
          </div>

          <View project={project} update={update} />

          <div className="vf-step-foot">
            {prev ? (
              <a className="vf-btn vf-btn-secondary" href={`#/flow/${prev.id}`}>← {prev.title}</a>
            ) : <span />}
            {next ? (
              <a className={`vf-btn ${status[step] ? "vf-btn-primary" : "vf-btn-secondary"}`} href={`#/flow/${next.id}`}>
                Next: {next.title} →
              </a>
            ) : (
              <a className="vf-btn vf-btn-primary" href="#/assets">See everything in Assets →</a>
            )}
          </div>
        </main>
        <Summary project={project} status={status} current={step} />
      </div>
    </div>
  );
}

function TabView({ id, status, project, update }) {
  const View = TAB_VIEWS[id];
  const meta = TABS.find((t) => t.id === id);
  return (
    <div className="vf-flow">
      <div className="vf-body">
        <main className="vf-main">
          <View project={project} update={update} title={meta.title} />
        </main>
        <Summary project={project} status={status} current={null} />
      </div>
    </div>
  );
}

function Summary({ project, status, current }) {
  const items = selectedItems(project);
  const designed = items.filter((i) => project.designs[i.id]?.saved).length;
  const approved = Object.values(project.suppliers.messages).filter((m) => m.approved).length;
  const posters = project.assets.filter((a) => a.kind === "poster").length;
  const o = project.org;
  const lines = {
    organisation: o.name ? [o.name, o.headcount && `${o.headcount} people`, o.budget && `$${Number(o.budget).toLocaleString()} budget`].filter(Boolean).join(" · ") : "Not started",
    ideas: items.length ? items.map((i) => i.name).join(", ") : "Nothing selected",
    design: items.length ? `${designed} of ${items.length} designed` : "Waiting for merch ideas",
    suppliers: approved ? `${approved} message${approved > 1 ? "s" : ""} approved` : "No quote requests yet",
    promotion: posters ? `${posters} poster${posters > 1 ? "s" : ""} made` : "No posters yet",
  };
  const v = project.venue;
  const logo = primaryLogo(project);
  return (
    <aside className="vf-summary" aria-label="Event project">
      <h2>Event project</h2>
      {(logo || o.name) && (
        <a className="vf-summary-brand" href="#/brand">
          {logo && <img className="vf-brand-logo" src={logo.dataUrl} alt={`${o.name || "Event"} logo`} />}
          {!logo && <span className="vf-strong">{o.name}</span>}
        </a>
      )}
      <ol className="vf-summary-list">
        {STEPS.map((s, i) => (
          <li key={s.id} className={`${status[s.id] ? "done" : ""} ${s.id === current ? "current" : ""}`}>
            <a href={`#/flow/${s.id}`}>
              <span className="vf-summary-dot" aria-hidden="true">{status[s.id] ? "✓" : i + 1}</span>
              <span>
                <span className="vf-summary-title">{s.title}</span>
                <span className="vf-summary-line">{lines[s.id]}</span>
              </span>
            </a>
          </li>
        ))}
      </ol>
      <h2 className="vf-summary-tabs-title">Tabs</h2>
      <ul className="vf-summary-tabs">
        <li><a href="#/brand">Brand imports</a><span>{project.brand.imports.length} file{project.brand.imports.length === 1 ? "" : "s"}</span></li>
        <li><a href="#/assets">Assets</a><span>{project.assets.length + project.brand.imports.filter((i) => i.dataUrl && i.kind === "Logo").length} saved</span></li>
        <li><a href="#/venue">Venue</a><span>{v.building ? v.building : "Not set"}</span></li>
      </ul>
    </aside>
  );
}
