// Shared by the pipeline (Onboarding.html) and Home: the saved event, the logo, and the merch drawings.
// Everything runs in the browser. The event is kept in localStorage ("voiceforge:event") on this
// device; the logo is never uploaded anywhere.

(function () {
  "use strict";

  const STORE = "voiceforge:event";
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "event";
  const safeUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ""; } catch { return ""; } };

  // ------------------------------------------------------------------ colour maths (WCAG)

  const hexToRgb = (hex) => {
    let h = hex.replace("#", "");
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const n = parseInt(h.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const rgbToHex = (r, g, b) => "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
  const channel = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lumRgb = (r, g, b) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  const lum = (hex) => lumRgb(...hexToRgb(hex));
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const mix = (hex, target, t) => { const a = hexToRgb(hex), b = hexToRgb(target); return rgbToHex(...a.map((v, i) => v + (b[i] - v) * t)); };
  const WHITE = "#ffffff", BLACK = "#121314", OFFWHITE = "#f3f3f1";
  const inkOn = (base) => (ratio(lum(base), lum(WHITE)) >= ratio(lum(base), lum(BLACK)) ? WHITE : BLACK);

  const COLOURS = [
    ["Black", "#121314"], ["White", "#ffffff"], ["Heather grey", "#b9bbbe"], ["Navy", "#1f2a44"],
    ["Royal blue", "#2a52be"], ["Forest green", "#24463a"], ["Maroon", "#6b2131"], ["Red", "#c8302c"], ["Sand", "#d6c6a5"],
    ["Natural", "#efe9dc"],
  ];

  // A readable name for any colour, so a choice never depends on seeing the swatch.
  function colourName(hex, logo) {
    const known = COLOURS.find(([, h]) => h.toLowerCase() === hex.toLowerCase());
    if (known) return known[0];
    const brand = ((logo && logo.colours) || []).indexOf(hex.toLowerCase());
    if (brand >= 0) return `Logo colour ${brand + 1}`;
    const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
    const cap = (s) => s.replace(/^./, (c) => c.toUpperCase());
    const light = l > 0.75 ? "light " : l < 0.25 ? "dark " : "";
    if (d < 0.12) return l > 0.85 ? "Off-white" : l < 0.15 ? "Near black" : cap(`${light}grey`);
    let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    const hue = h < 15 ? "red" : h < 40 ? "orange" : h < 65 ? "yellow" : h < 160 ? "green" : h < 195 ? "teal" : h < 255 ? "blue" : h < 290 ? "purple" : h < 335 ? "pink" : "red";
    return cap(light + hue);
  }

  // ------------------------------------------------------------------ event types and suggestions

  const EVENT_TYPES = { hackathon: "Hackathon", club: "Club event", networking: "Networking night", conference: "Conference", festival: "Festival", other: "Event" };
  const SUGGEST = {
    hackathon: ["tee", "sticker", "tote", "bottle"],
    club: ["tee", "sticker", "poster"],
    networking: ["tote", "mug", "sticker"],
    conference: ["tote", "bottle", "sticker", "tee"],
    festival: ["tee", "tote", "sticker", "mug"],
    other: ["tee", "sticker"],
  };
  // Merch ideas, rule-based (the offline fallback IDEA.md asks for; a Gemini ranking can replace it).
  // Cost is a relative band only: real prices come from suppliers in step 4.
  const IDEAS = {
    tee: { why: "Everyone wears it at the event and long after, so it's the most visible item.", cost: "Medium" },
    hoodie: { why: "Good for cold venues and overnight events, and people keep hoodies for years.", cost: "High" },
    cap: { why: "Stands out outdoors and in crowds, and works with a small logo.", cost: "Medium" },
    tote: { why: "Carries the rest of the swag on the day, then gets used every week.", cost: "Medium" },
    sticker: { why: "The lowest cost per person, and it ends up on laptops and bottles.", cost: "Low" },
    mug: { why: "Lives on desks after the event, which suits professional crowds.", cost: "Medium" },
    poster: { why: "Promotes the event before it happens and brands the venue on the day.", cost: "Low" },
    bottle: { why: "Practical for long days, reusable, and has a large print area.", cost: "High" },
  };
  const ALSO_FITS = {
    hackathon: ["hoodie", "mug"], club: ["tote", "cap"], networking: ["bottle", "tee"],
    conference: ["mug", "hoodie"], festival: ["cap", "bottle", "poster"], other: ["tote", "mug"],
  };
  const fitFor = (eventType, key) => (SUGGEST[eventType].includes(key) ? "Strong fit" : ALSO_FITS[eventType].includes(key) ? "Good fit" : "Okay fit");
  const CREATIVE = ["Sunglasses", "Lanyards", "Enamel pins", "Socks", "Wristbands", "Phone stands"];
  const SUGGEST_LABEL = { hackathon: "hackathons", club: "club events", networking: "networking nights", conference: "conferences", festival: "festivals", other: "most events" };
  const formatDate = (iso) => { const d = new Date(iso + "T12:00:00"); return iso && !isNaN(d) ? d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : ""; };

  // ------------------------------------------------------------------ products

  // Each product: its drawing (given its colours), print areas, and whether the logo sits at the top
  // of the area (chest prints) or in the middle.
  const PRODUCTS = {
    tee: {
      name: "T-shirt", vb: "0 40 600 440", base: "#121314",
      areas: { centre: { x: 228, y: 128, w: 144, h: 170, top: true }, left: { x: 336, y: 132, w: 58, h: 58, top: true } },
      draw: (c) => `
        <path d="M245 60C225 70 190 82 152 94C118 108 92 160 70 236L138 266C150 246 160 232 174 220C177 300 174 380 176 450C250 457 350 457 424 450C426 380 423 300 426 220C440 232 450 246 462 266L530 236C508 160 482 108 448 94C410 82 375 70 355 60C345 108 255 108 245 60Z" fill="${c.base}" stroke="${c.edge}" stroke-width="2"/>
        <path d="M152 94C118 108 92 160 70 236L138 266C150 246 160 232 174 220C172 180 166 130 152 94Z" fill="${c.shade}"/>
        <path d="M448 94C482 108 508 160 530 236L462 266C450 246 440 232 426 220C428 180 434 130 448 94Z" fill="${c.shade}"/>
        <path d="M245 60C265 72 335 72 355 60C345 108 255 108 245 60Z" fill="${c.deep}"/>
        <path d="M245 60C255 108 345 108 355 60L363 65C350 120 250 120 237 65Z" fill="${c.seam}"/>
        <g fill="none" stroke="${c.seam}" stroke-width="1.5" stroke-linecap="round">
          <path d="M152 94C166 130 172 180 174 220"/><path d="M448 94C434 130 428 180 426 220"/>
          <path d="M78 222L144 252"/><path d="M522 222L456 252"/><path d="M177 436C250 443 350 443 423 436"/>
        </g>`,
    },
    hoodie: {
      name: "Hoodie", vb: "0 20 600 500", base: "#1f2a44",
      areas: { centre: { x: 232, y: 196, w: 136, h: 140, top: true }, left: { x: 334, y: 200, w: 56, h: 56, top: true } },
      draw: (c) => `
        <path d="M205 120C170 128 140 138 122 150C96 168 84 210 74 270L52 470C70 480 96 484 118 482L150 300L156 500C250 510 350 510 444 500L450 300L482 482C504 484 530 480 548 470L526 270C516 210 504 168 478 150C460 138 430 128 395 120Z" fill="${c.base}" stroke="${c.edge}" stroke-width="2"/>
        <path d="M205 122C210 60 250 34 300 34C350 34 390 60 395 122C370 150 330 162 300 162C270 162 230 150 205 122Z" fill="${c.shade}" stroke="${c.edge}" stroke-width="2"/>
        <path d="M240 120C245 80 270 62 300 62C330 62 355 80 360 120C340 138 320 146 300 146C280 146 260 138 240 120Z" fill="${c.deep}"/>
        <g fill="none" stroke="${c.seam}" stroke-width="2" stroke-linecap="round">
          <path d="M215 384L385 384L404 470L196 470Z"/><path d="M284 152L280 232"/><path d="M316 152L320 232"/>
          <path d="M56 448L116 458"/><path d="M544 448L484 458"/><path d="M157 480C250 490 350 490 443 480"/>
        </g>`,
    },
    cap: {
      name: "Cap", vb: "60 80 540 360", base: "#121314",
      areas: { centre: { x: 236, y: 186, w: 128, h: 108 } },
      draw: (c) => `
        <path d="M130 330C130 190 210 120 300 120C390 120 470 190 470 330Z" fill="${c.base}" stroke="${c.edge}" stroke-width="2"/>
        <path d="M120 330C200 312 400 312 480 330C540 344 575 372 570 392C500 378 420 372 300 372C200 372 140 360 120 330Z" fill="${c.shade}" stroke="${c.edge}" stroke-width="2"/>
        <g fill="none" stroke="${c.seam}" stroke-width="2"><path d="M300 124C240 160 214 240 210 328"/><path d="M300 124C360 160 386 240 390 328"/></g>
        <circle cx="300" cy="122" r="9" fill="${c.shade}"/>`,
    },
    tote: {
      name: "Tote bag", vb: "60 40 480 520", base: "#efe9dc",
      areas: { centre: { x: 200, y: 270, w: 200, h: 200 } },
      draw: (c) => `
        <path d="M215 204C215 86 268 62 300 62C332 62 385 86 385 204" fill="none" stroke="${c.shade}" stroke-width="18" stroke-linecap="round"/>
        <path d="M140 200L460 200L478 540L122 540Z" fill="${c.base}" stroke="${c.edge}" stroke-width="2"/>
        <path d="M140 224L461 224" stroke="${c.seam}" stroke-width="2"/>`,
    },
    sticker: {
      name: "Sticker", vb: "90 90 420 420", base: "#ffffff",
      areas: { centre: { x: 180, y: 180, w: 240, h: 240 } },
      draw: (c) => `
        <rect x="146" y="150" width="320" height="320" rx="64" fill="#000" opacity="0.12"/>
        <rect x="140" y="140" width="320" height="320" rx="64" fill="#ffffff" stroke="${c.edgeWhite}" stroke-width="2"/>
        <rect x="152" y="152" width="296" height="296" rx="54" fill="${c.base}"/>`,
    },
    mug: {
      name: "Mug", vb: "90 100 480 420", base: "#ffffff",
      areas: { centre: { x: 196, y: 210, w: 188, h: 210 } },
      draw: (c) => `
        <path d="M424 214C506 214 520 262 520 304C520 352 498 398 424 398" fill="none" stroke="${c.edge}" stroke-width="38" stroke-linecap="round"/>
        <path d="M424 214C506 214 520 262 520 304C520 352 498 398 424 398" fill="none" stroke="${c.base}" stroke-width="34" stroke-linecap="round"/>
        <path d="M150 150L430 150L430 450C430 475 410 490 385 490L195 490C170 490 150 475 150 450Z" fill="${c.base}" stroke="${c.edge}" stroke-width="2"/>
        <ellipse cx="290" cy="150" rx="140" ry="16" fill="${c.shade}" stroke="${c.edge}" stroke-width="2"/>
        <rect x="168" y="178" width="12" height="262" rx="6" fill="#ffffff" opacity="0.18"/>`,
    },
    poster: {
      name: "Poster", vb: "100 20 400 600", base: "#121314",
      areas: { centre: { x: 180, y: 96, w: 240, h: 230 } },
      draw: (c) => `<rect x="120" y="40" width="360" height="540" fill="${c.base}" stroke="${c.edge}" stroke-width="2"/>`,
      // The poster also carries the event's name and details, in whichever of white or ink reads best.
      extra: (c, state) => {
        const ink = inkOn(c.base);
        const org = state.org || "Your event";
        const size = Math.max(20, Math.min(40, Math.floor(560 / Math.max(org.length, 8))));
        const line2 = [EVENT_TYPES[state.eventType] || "", formatDate(state.date)].filter(Boolean).join(" · ");
        const line3 = state.headcount ? `For ${Number(state.headcount).toLocaleString()} people` : "";
        return `<g fill="${ink}" text-anchor="middle">
          <text x="300" y="400" font-family="'Bricolage Grotesque', system-ui, sans-serif" font-weight="700" font-size="${size}" letter-spacing="-1">${esc(org)}</text>
          <text x="300" y="446" font-family="'IBM Plex Sans', system-ui, sans-serif" font-weight="500" font-size="18">${esc(line2)}</text>
          <text x="300" y="476" font-family="'IBM Plex Sans', system-ui, sans-serif" font-size="16" opacity="0.85">${esc(line3)}</text>
        </g>`;
      },
    },
    bottle: {
      name: "Water bottle", vb: "100 40 400 600", base: "#24463a",
      areas: { centre: { x: 222, y: 296, w: 156, h: 200 } },
      draw: (c) => `
        <rect x="250" y="62" width="100" height="72" rx="12" fill="${c.shade}" stroke="${c.edge}" stroke-width="2"/>
        <path d="M255 132L345 132L345 170C395 190 410 225 410 270L410 560C410 590 390 605 360 605L240 605C210 605 190 590 190 560L190 270C190 225 205 190 255 170Z" fill="${c.base}" stroke="${c.edge}" stroke-width="2"/>
        <rect x="212" y="282" width="12" height="282" rx="6" fill="#ffffff" opacity="0.2"/>`,
    },
  };
  const ORDER = Object.keys(PRODUCTS);

  // Small outline icons for the item picker.
  const ICONS = {
    tee: '<path d="M22 8c2 4 6 6 10 6s8-2 10-6l14 6 4 12-9 4-3-5v31H16V25l-3 5-9-4 4-12z"/>',
    hoodie: '<path d="M22 12c0-4 4-8 10-8s10 4 10 8l12 5 4 30-8 1-2-18v26H16V30l-2 18-8-1 4-30z"/><path d="M26 12c2 4 4 6 6 6s4-2 6-6"/>',
    cap: '<path d="M12 42c0-16 9-24 20-24s20 8 20 24z"/><path d="M10 42c10-2 34-2 44 0 6 2 6 6 4 6-10-2-38-2-48-6z"/>',
    tote: '<path d="M12 24h40l-3 32H15z"/><path d="M22 24v-6a10 10 0 0 1 20 0v6"/>',
    sticker: '<path d="M12 12h40v26L38 52H12z"/><path d="M52 38H38v14"/>',
    mug: '<path d="M12 16h30v32a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4z"/><path d="M42 24h6a6 6 0 0 1 0 16h-6"/>',
    poster: '<path d="M16 8h32v48H16z"/><path d="M22 40h20M22 46h12"/><circle cx="32" cy="24" r="7"/>',
    bottle: '<path d="M26 6h12v8H26z"/><path d="M27 14h10v4c5 2 7 5 7 10v26a4 4 0 0 1-4 4H24a4 4 0 0 1-4-4V28c0-5 2-8 7-10z"/>',
  };

  // ------------------------------------------------------------------ the saved event

  // The Event Project (IDEA.md section 2), as far as the browser keeps it.
  function blankState() {
    return {
      // 1. Organisation
      org: "", eventType: "hackathon", headcount: "", date: "", budget: "", goal: "",
      // 2. Merch ideas: drawable items, plus custom ones that go straight to suppliers
      merch: SUGGEST.hackathon.slice(), merchTouched: false, customItems: [], // [{ name, qty }]
      ai: null, // Gemini's last ranking: { brief, ideas: [{ key, why, fit, cost }], creative: [{ name, why }] }
      // Brand imports tab
      logoRaw: null, logoKind: null, removeBg: false, // logoKind: "upload" | "example" | "generated"
      art: [], extraColours: [], // art: [{ name, url }]
      // 3. Design
      items: {}, current: null,
      // 5. Promotion
      promote: { current: "poster", headline: "", posterBase: "", register: "", schedule: "", direction: "right", signStyle: "light" },
      // Venue tab
      venue: { building: "", room: "", link: "" },
      logo: null, // derived each visit: { url, w, h, lum, colours, whiteBg, onDark? }
    };
  }

  function itemSettings(state, key) {
    if (!state.items[key]) state.items[key] = { base: PRODUCTS[key].base, mode: "auto", size: 80, place: "centre", qty: "" };
    return state.items[key];
  }

  const hasPicks = (state) => state.merch.length + state.customItems.length > 0;
  const ready = (state) => !!(state.org && state.logoKind);

  function saveState(state) {
    const data = { ...state, logo: undefined, logoRaw: state.logoKind === "upload" ? state.logoRaw : null };
    try { localStorage.setItem(STORE, JSON.stringify(data)); return true; }
    catch {
      // Too big for storage: drop the art first, then the uploaded logo, and keep everything else.
      for (const smaller of [{ ...data, art: [] }, { ...data, art: [], logoRaw: null, logoKind: state.logoKind === "upload" ? "generated" : state.logoKind }]) {
        try { localStorage.setItem(STORE, JSON.stringify(smaller)); break; } catch { /* try smaller */ }
      }
      return false;
    }
  }

  function loadState() {
    const state = blankState();
    let data = null;
    try { data = JSON.parse(localStorage.getItem(STORE) || "null"); } catch { /* nothing saved, or storage blocked */ }
    if (!data || typeof data !== "object") return state;
    const str = (v, max = 600) => (typeof v === "string" ? v.slice(0, max) : "");
    state.org = str(data.org, 60); state.headcount = str(String(data.headcount || ""), 7); state.date = str(data.date, 10); state.goal = str(data.goal);
    state.budget = /^\d{1,9}$/.test(String(data.budget || "")) ? String(data.budget) : "";
    if (Array.isArray(data.customItems)) {
      state.customItems = data.customItems.filter((c) => c && typeof c.name === "string" && c.name.trim()).slice(0, 12)
        .map((c) => ({ name: c.name.trim().slice(0, 60), qty: /^\d{1,6}$/.test(String(c.qty || "")) ? String(c.qty) : "" }));
    }
    if (Array.isArray(data.art)) {
      state.art = data.art.filter((a) => a && typeof a.url === "string" && /^data:image\/(png|jpeg);/.test(a.url)).slice(0, 8)
        .map((a) => ({ name: str(a.name, 80) || "Artwork", url: a.url }));
    }
    if (data.ai && typeof data.ai === "object" && typeof data.ai.brief === "string" && Array.isArray(data.ai.ideas)) {
      const ideas = data.ai.ideas.filter((i) => i && PRODUCTS[i.key] && typeof i.why === "string")
        .map((i) => ({ key: i.key, why: str(i.why, 160), fit: ["strong", "good", "okay"].includes(i.fit) ? i.fit : "good", cost: ["low", "medium", "high"].includes(i.cost) ? i.cost : null }));
      const creative = (Array.isArray(data.ai.creative) ? data.ai.creative : []).filter((c) => c && typeof c.name === "string" && typeof c.why === "string")
        .slice(0, 4).map((c) => ({ name: str(c.name, 40), why: str(c.why, 160) }));
      if (ideas.length) state.ai = { brief: data.ai.brief.slice(0, 2000), ideas, creative };
    }
    if (Array.isArray(data.extraColours)) state.extraColours = data.extraColours.filter((h) => /^#[0-9a-f]{6}$/i.test(h)).slice(0, 6);
    if (data.venue && typeof data.venue === "object") for (const k of ["building", "room", "link"]) state.venue[k] = str(data.venue[k], 300);
    if (EVENT_TYPES[data.eventType]) state.eventType = data.eventType;
    if (Array.isArray(data.merch)) state.merch = data.merch.filter((k) => PRODUCTS[k]);
    state.merchTouched = !!data.merchTouched;
    state.current = PRODUCTS[data.current] ? data.current : null;
    state.removeBg = !!data.removeBg;
    if (data.logoGenerated) data.logoKind = "generated"; // earlier saves
    if (["upload", "example", "generated"].includes(data.logoKind)) state.logoKind = data.logoKind;
    if (typeof data.logoRaw === "string" && data.logoRaw.startsWith("data:image/png")) state.logoRaw = data.logoRaw;
    if (state.logoKind === "upload" && !state.logoRaw) state.logoKind = null;
    if (data.items && typeof data.items === "object") {
      for (const [k, v] of Object.entries(data.items)) {
        if (!PRODUCTS[k] || !v) continue;
        state.items[k] = {
          base: /^#[0-9a-f]{6}$/i.test(v.base) ? v.base : PRODUCTS[k].base,
          mode: ["auto", "original", "white", "black"].includes(v.mode) ? v.mode : "auto",
          size: Math.min(100, Math.max(40, Number(v.size) || 80)),
          place: v.place === "left" ? "left" : "centre",
          qty: /^\d{1,6}$/.test(String(v.qty || "")) ? String(v.qty) : "",
        };
      }
    }
    if (data.promote && typeof data.promote === "object") {
      const p = data.promote, s = state.promote;
      if (["poster", "sign", "website"].includes(p.current)) s.current = p.current;
      for (const k of ["headline", "register", "schedule"]) s[k] = str(p[k], k === "schedule" ? 1200 : 300);
      // Earlier saves kept the venue on the promotion step.
      for (const [from, to] of [["venue", "building"], ["room", "room"], ["link", "link"]]) if (!state.venue[to] && p[from]) state.venue[to] = str(p[from], 300);
      s.posterBase = /^#[0-9a-f]{6}$/i.test(p.posterBase || "") ? p.posterBase : "";
      if (["left", "up", "right", "down"].includes(p.direction)) s.direction = p.direction;
      if (["light", "dark", "yellow"].includes(p.signStyle)) s.signStyle = p.signStyle;
    }
    return state;
  }

  // ------------------------------------------------------------------ logo

  const MAX_RAW = 900, MAX_SHOW = 640;

  const loadImage = (src) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That file couldn't be read as an image."));
    img.src = src;
  });
  function canvasOf(w, h) { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

  // Read an uploaded file into a PNG data URL no bigger than MAX_RAW on its long side.
  async function rasterize(file) {
    if (!/^image\/(png|jpeg|svg\+xml|webp)$/.test(file.type)) throw new Error("Use a PNG, JPG, SVG or WebP image.");
    if (file.size > 15 * 1024 * 1024) throw new Error("That image is over 15 MB. Try a smaller one.");
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      let w = img.naturalWidth || 800, h = img.naturalHeight || 800;
      const scale = file.type === "image/svg+xml" ? MAX_RAW / Math.max(w, h) : Math.min(1, MAX_RAW / Math.max(w, h));
      w *= scale; h *= scale;
      const c = canvasOf(w, h);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL("image/png");
    } finally { URL.revokeObjectURL(url); }
  }

  // Brand art: kept small (600px, JPEG unless it has transparency) so several fit in storage.
  async function artFromFile(file) {
    if (!/^image\/(png|jpeg|svg\+xml|webp)$/.test(file.type)) throw new Error(`${file.name}: use PNG, JPG, SVG or WebP. PDFs aren't supported yet.`);
    if (file.size > 15 * 1024 * 1024) throw new Error(`${file.name} is over 15 MB.`);
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      const w = img.naturalWidth || 600, h = img.naturalHeight || 600, k = Math.min(1, 600 / Math.max(w, h)) || 1;
      const c = canvasOf(w * k, h * k), ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const keepAlpha = file.type !== "image/jpeg";
      return { name: file.name.slice(0, 80), url: keepAlpha ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.85) };
    } finally { URL.revokeObjectURL(url); }
  }

  const headingFont = (s) => `700 ${s}px 'Bricolage Grotesque', system-ui, sans-serif`;
  async function fontsReady() { try { await document.fonts.load(headingFont(120)); } catch { /* fallback font */ } }

  // No logo? Set the organisation's name as a simple wordmark.
  async function textLogo(name) {
    await fontsReady();
    const words = name.trim() || "Your event";
    const c = canvasOf(1000, 400), ctx = c.getContext("2d");
    let size = 150;
    ctx.font = headingFont(size);
    while (ctx.measureText(words).width > 940 && size > 40) { size -= 6; ctx.font = headingFont(size); }
    ctx.fillStyle = BLACK; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(words, 500, 200);
    return c.toDataURL("image/png");
  }

  // The example logo: the Tokyo Jazz mark (orange disc above a tight two-line wordmark),
  // drawn with ink text for light products or off-white text for dark ones.
  async function exampleLogo(textColour) {
    await fontsReady();
    const c = canvasOf(640, 560), ctx = c.getContext("2d");
    ctx.fillStyle = "#f04e23";
    ctx.beginPath(); ctx.arc(320, 120, 100, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = textColour; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.font = headingFont(150);
    ctx.fillText("TOKYO", 320, 380);
    ctx.fillText("JAZZ", 320, 510);
    ctx.font = "500 34px 'IBM Plex Sans', system-ui, sans-serif";
    ctx.fillText("Drop 01 · 2026", 320, 556);
    return c.toDataURL("image/png");
  }
  const EXAMPLE = { org: "Tokyo Jazz Festival", eventType: "festival" };

  // Turn a logo image into what the mockups show: optional white-background removal, cropped
  // tight, plus its main colours and brightness for the contrast check.
  async function analyseLogo(raw, removeBg) {
    const img = await loadImage(raw);
    const c = canvasOf(img.naturalWidth, img.naturalHeight), ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const { width: W, height: H } = c;
    const data = ctx.getImageData(0, 0, W, H), px = data.data;
    const whiteAt = (i) => px[i + 3] > 200 && px[i] > 232 && px[i + 1] > 232 && px[i + 2] > 232;
    const corners = [0, (W - 1) * 4, (H - 1) * W * 4, ((H - 1) * W + W - 1) * 4];
    const whiteBg = corners.every(whiteAt);

    if (removeBg && whiteBg) {
      // Flood-fill the white that touches the edges, so white inside the logo stays.
      const seen = new Uint8Array(W * H), stack = [];
      for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x);
      for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
      while (stack.length) {
        const p = stack.pop();
        if (seen[p]) continue;
        seen[p] = 1;
        if (!whiteAt(p * 4)) continue;
        px[p * 4 + 3] = 0;
        const x = p % W;
        if (x > 0) stack.push(p - 1);
        if (x < W - 1) stack.push(p + 1);
        if (p >= W) stack.push(p - W);
        if (p < W * (H - 1)) stack.push(p + W);
      }
    }

    let minX = W, minY = H, maxX = -1, maxY = -1, lumSum = 0, count = 0;
    const buckets = new Map();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (px[i + 3] < 128) continue;
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      if ((x + y) % 3) continue; // a third of the pixels is plenty for colour
      lumSum += lumRgb(px[i], px[i + 1], px[i + 2]); count++;
      const key = ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4);
      buckets.set(key, (buckets.get(key) || 0) + 1);
    }
    if (maxX < 0) throw new Error("That image looks empty.");
    ctx.putImageData(data, 0, 0);

    const cw = maxX - minX + 1, ch = maxY - minY + 1, scale = Math.min(1, MAX_SHOW / Math.max(cw, ch));
    const out = canvasOf(cw * scale, ch * scale);
    out.getContext("2d").drawImage(c, minX, minY, cw, ch, 0, 0, out.width, out.height);

    // Contrast is judged on the logo's main colour: an average would let small white lettering
    // inside a coloured mark make the whole logo look lighter than it reads.
    const sorted = [...buckets].sort((a, b) => b[1] - a[1]);
    const top = sorted.length ? [(sorted[0][0] >> 8) & 15, (sorted[0][0] >> 4) & 15, sorted[0][0] & 15].map((v) => v * 16 + 8) : null;
    const mainLum = top ? lumRgb(...top) : (count ? lumSum / count : 0);

    // Up to three clearly different main colours that aren't just a standard garment colour.
    const colours = [];
    for (const [key, n] of sorted) {
      if (n < count * 0.03) break; // edge blends and specks aren't brand colours
      const rgb = [(key >> 8) & 15, (key >> 4) & 15, key & 15].map((v) => v * 16 + 8);
      if (whiteBg && !removeBg && rgb.every((v) => v > 230)) continue;
      const near = (limit) => (h) => { const o = hexToRgb(h); return Math.hypot(o[0] - rgb[0], o[1] - rgb[1], o[2] - rgb[2]) < limit; };
      if (colours.some(near(70)) || COLOURS.some(([, h]) => near(36)(h)) || near(36)(OFFWHITE)) continue;
      colours.push(rgbToHex(...rgb));
      if (colours.length === 3) break;
    }
    return { url: out.toDataURL("image/png"), w: out.width, h: out.height, lum: mainLum, colours, whiteBg };
  }

  // Rebuild state.logo from what was saved.
  async function buildLogo(state) {
    if (state.logoKind === "example") {
      const [light, dark] = await Promise.all([exampleLogo(BLACK), exampleLogo(OFFWHITE)]);
      state.logo = await analyseLogo(light, false);
      state.logo.onDark = await analyseLogo(dark, false);
      state.logoRaw = null;
      return;
    }
    if (state.logoKind === "generated") state.logoRaw = state.org ? await textLogo(state.org) : null;
    state.logo = state.logoRaw ? await analyseLogo(state.logoRaw, state.removeBg) : null;
  }

  // ------------------------------------------------------------------ drawing

  function coloursFor(base, stage) {
    const dark = lum(base) < 0.08, darkStage = lum(stage) < 0.1;
    return {
      base,
      shade: dark ? mix(base, WHITE, 0.04) : mix(base, "#000000", 0.1),
      deep: mix(base, "#000000", 0.35),
      seam: dark ? mix(base, WHITE, 0.12) : mix(base, "#000000", 0.18),
      edge: ratio(lum(base), lum(stage)) < 1.6 ? (darkStage ? "#55585e" : "#b8b8b2") : mix(base, "#000000", 0.25),
      edgeWhite: darkStage ? "#55585e" : "#c9c9c4",
    };
  }

  // Which version of the logo to print on a colour, and how well it stands out.
  function logoChoice(state, base, wanted = "auto") {
    const b = lum(base), L = state.logo;
    let orig = L ? { url: L.url, lum: L.lum } : { url: null, lum: lum(BLACK) };
    if (L && L.onDark && ratio(L.onDark.lum, b) > ratio(L.lum, b)) orig = { url: L.onDark.url, lum: L.onDark.lum };
    const lums = { original: orig.lum, white: lum(WHITE), black: lum(BLACK) };
    let mode = wanted;
    if (mode === "auto") mode = ratio(orig.lum, b) >= 3 ? "original" : ratio(lums.white, b) >= ratio(lums.black, b) ? "white" : "black";
    return { mode, contrast: ratio(lums[mode], b), url: orig.url };
  }
  const logoFor = (state, key) => { const s = itemSettings(state, key); return logoChoice(state, s.base, s.mode); };

  const monoFilters = (uid) => `<defs>
    <filter id="${uid}-white" color-interpolation-filters="sRGB"><feFlood flood-color="${WHITE}"/><feComposite in2="SourceAlpha" operator="in"/></filter>
    <filter id="${uid}-black" color-interpolation-filters="sRGB"><feFlood flood-color="${BLACK}"/><feComposite in2="SourceAlpha" operator="in"/></filter>
  </defs>`;

  // The logo fitted inside a box. top: sit near the top (chest prints) instead of the middle.
  function logoImage(state, choice, box, uid, k = 1, top = false) {
    if (!state.logo || !choice.url) return "";
    const bw = box.w * k, bh = box.h * k, ar = state.logo.w / state.logo.h;
    const w = ar > bw / bh ? bw : bh * ar, h = ar > bw / bh ? bw / ar : bh;
    const x = box.x + (box.w - w) / 2;
    const y = top ? box.y + box.h * 0.35 * (1 - k) : box.y + (box.h - h) / 2;
    const filter = choice.mode === "white" || choice.mode === "black" ? ` filter="url(#${uid}-${choice.mode})"` : "";
    return `<image href="${choice.url}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" preserveAspectRatio="xMidYMid meet"${filter}/>`;
  }

  // One product with the logo on it, as an SVG string. opts.stage: backdrop colour (for outlines);
  // opts.box: {x,y,w,h} to nest it inside another drawing.
  function productSvg(state, key, uid, opts = {}) {
    const p = PRODUCTS[key], s = itemSettings(state, key), c = coloursFor(s.base, opts.stage || "#e9e9e6");
    const area = p.areas[s.place] || p.areas.centre;
    const logo = logoImage(state, logoFor(state, key), area, uid, s.size / 100, area.top);
    const at = opts.box ? ` x="${opts.box.x}" y="${opts.box.y}" width="${opts.box.w}" height="${opts.box.h}"` : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${p.vb}"${at}>${monoFilters(uid)}${p.draw(c)}${logo}${p.extra ? p.extra(c, state) : ""}</svg>`;
  }

  // ------------------------------------------------------------------ downloads

  function downloadBlob(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function svgToPng(svg, width, height, name, background) {
    const img = await loadImage("data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg));
    const c = canvasOf(width, height), ctx = c.getContext("2d");
    if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((resolve, reject) => { try { c.toBlob((b) => (b ? resolve(b) : reject(new Error("no image"))), "image/png"); } catch (err) { reject(err); } });
    downloadBlob(blob, name);
  }

  window.VF = {
    STORE, esc, slug, safeUrl, hexToRgb, lum, ratio, mix, inkOn, WHITE, BLACK, OFFWHITE,
    COLOURS, colourName, EVENT_TYPES, SUGGEST, SUGGEST_LABEL, IDEAS, fitFor, CREATIVE, formatDate, PRODUCTS, ORDER, ICONS, EXAMPLE,
    blankState, loadState, saveState, itemSettings, ready, hasPicks,
    rasterize, artFromFile, buildLogo, logoChoice, logoFor, logoImage, monoFilters, productSvg, coloursFor,
    downloadBlob, svgToPng, loadImage,
  };
})();
