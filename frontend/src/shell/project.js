// The shared Event Project: every step and tab reads and writes this one object.
// For now it lives in the browser (localStorage). The backend-core owner can swap
// `load`/`save` for the API without changing the steps.
import { useCallback, useEffect, useState } from "react";

const KEY = "voiceforge.project.v1";

export const STEPS = [
  { id: "organisation", title: "Organisation", blurb: "Who you are and what the event is" },
  { id: "ideas", title: "Merch ideas", blurb: "Pick what to make" },
  { id: "design", title: "Design", blurb: "Put your logo on each item" },
  { id: "suppliers", title: "Suppliers", blurb: "Find makers and get quotes" },
  { id: "promotion", title: "Promotion", blurb: "Posters for the event" },
];

export const TABS = [
  { id: "brand", title: "Brand imports" },
  { id: "assets", title: "Assets" },
  { id: "venue", title: "Venue" },
];

export function emptyProject() {
  return {
    org: { name: "", eventType: "Hackathon", date: "", headcount: "", budget: "" },
    brand: { imports: [], colors: [] },
    ideas: { selected: [], custom: [], ai: null },
    designs: {},
    suppliers: { location: "Toronto, ON", searched: [], messages: {} },
    promotion: { headline: "", arrow: "right" },
    venue: {
      building: "",
      room: "",
      address: "",
      directions: "",
      zones: { merch: "", checkin: "", food: "", posters: "" },
      meals: 2,
      snacks: 1,
      dietary: { vegetarian: "", vegan: "", halal: "", allergies: "" },
      runSheet: [],
      deliveries: {},
      volunteers: "",
    },
    assets: [],
  };
}

// "Load demo event": Units (units.school), an AI-native online high school for teenage founders.
// Only the name and audience come from Units; the event details are an example to show the flow.
export function demoProject() {
  const p = emptyProject();
  // Units (YC, the hackathon's lead sponsor), 300 builders, three weeks out so supplier lead times
  // matter. The logo is drawn one-colour by /api/brand/units-logo.svg, like units.school does.
  const date = new Date(Date.now() + 21 * 864e5).toLocaleDateString("en-CA");
  p.org = { name: "Units", eventType: "Hackathon", date, headcount: "300", budget: "8000" };
  p.brand.imports = [{ id: uid(), name: "Units logo", type: "image/svg+xml", primary: true, dataUrl: "/api/brand/units-logo.svg" }];
  p.brand.colors = ["#ffc816", "#161616"];
  p.ideas.selected = ["tshirt", "hoodie", "sticker", "tote"];
  p.venue.building = "Venue to be confirmed";
  p.venue.room = "";
  p.venue.address = "Toronto, ON";
  p.venue.directions = "";
  p.venue.runSheet = [
    { id: uid(), time: "09:00", what: "Check-in and merch hand-out", who: "" },
    { id: uid(), time: "10:00", what: "Kickoff for teenage founders", who: "" },
    { id: uid(), time: "12:30", what: "Lunch", who: "" },
    { id: uid(), time: "16:00", what: "Demo pitches", who: "" },
  ];
  return p;
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...emptyProject(), ...JSON.parse(raw) };
  } catch {
    /* fall through to an empty project */
  }
  return emptyProject();
}

export function useProject() {
  const [project, setProject] = useState(load);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(project));
    } catch {
      /* storage full (large logo uploads): keep working in memory */
    }
  }, [project]);

  // update("org", { name: "X" }) merges into one section; update(fn) replaces the whole project.
  const update = useCallback((section, patch) => {
    setProject((prev) => {
      if (typeof section === "function") return section(prev);
      const current = prev[section];
      const next = typeof patch === "function" ? patch(current) : patch;
      const merged = Array.isArray(current) || typeof next !== "object" ? next : { ...current, ...next };
      return { ...prev, [section]: merged };
    });
  }, []);

  const replace = useCallback((p) => setProject(p), []);
  return [project, update, replace];
}

export function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export function addAsset(update, asset) {
  update((prev) => ({
    ...prev,
    assets: [{ id: uid(), createdAt: new Date().toISOString(), ...asset }, ...prev.assets],
  }));
}

// What each step needs before it counts as done. Shown in the stepper and the summary.
export function stepStatus(p) {
  const selectedCount = p.ideas.selected.length + p.ideas.custom.length;
  const designed = Object.values(p.designs).filter((d) => d.saved).length;
  const approved = Object.values(p.suppliers.messages).filter((m) => m.approved).length;
  const posters = p.assets.filter((a) => a.kind === "poster").length;
  return {
    organisation: Boolean(p.org.name.trim() && Number(p.org.headcount) > 0),
    ideas: selectedCount > 0,
    design: designed > 0,
    suppliers: approved > 0,
    promotion: posters > 0,
  };
}

export function primaryLogo(p) {
  return p.brand.imports.find((i) => i.primary && i.dataUrl) || p.brand.imports.find((i) => i.dataUrl) || null;
}

export function brandColor(p, index = 0, fallback = "#1f4fd8") {
  return p.brand.colors[index] || fallback;
}

export function initials(name) {
  return (name || "VF")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}
