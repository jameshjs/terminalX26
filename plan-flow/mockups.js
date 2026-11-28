// Product catalogue + SVG mockups. Each product puts the logo in its print area.
// Keys match the solver's product types (vendors.json).
(function () {
  "use strict";

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Text logo used when no file is uploaded; ink colour adapts to the product colour.
  function textLogo(name, ink) {
    const words = String(name || "Your Org").trim().toUpperCase().split(/\s+/).slice(0, 3);
    const size = words.length === 1 ? 64 : 48;
    const lines = words.map((w, i) =>
      `<text x="200" y="${100 + (i - (words.length - 1) / 2) * size * 1.05}" font-family="Bricolage Grotesque, Arial Black, sans-serif" font-weight="700" font-size="${size}" fill="${ink}" text-anchor="middle" dominant-baseline="middle" textLength="${Math.min(360, w.length * size * 0.62)}" lengthAdjust="spacingAndGlyphs">${esc(w)}</text>`).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200">${lines}</svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  // Hard-coded demo brands. Their logo is used as an alpha mask (like units.school does)
  // and filled with one ink colour, so it reads on light and dark merch.
  const PRESETS = {
    units: { name: "Units", event: "Terminal X26", url: "https://units.school/assets/logo/logo.svg" },
  };
  let uid = 0;

  // logo: a URL / data URL string, or { preset: "units" }
  function img(logo, x, y, w, h, ink) {
    const p = logo && logo.preset && PRESETS[logo.preset];
    if (p) {
      const id = "vf-logo-" + (++uid);
      return `<mask id="${id}" maskUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}" style="mask-type:alpha">
          <image href="${esc(p.url)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/></mask>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${ink}" mask="url(#${id})"/>`;
    }
    return `<image href="${esc(logo)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`;
  }
  const stroke = "rgba(255,255,255,.18)";

  const PRODUCTS = {
    tshirt: {
      label: "T-shirt", desc: "Front print, cotton tee", defaultQty: 50,
      colors: [
        { name: "Black", fill: "#1d1e20", ink: "#f3f3f1" },
        { name: "White", fill: "#f3f3f1", ink: "#121314" },
        { name: "Sand", fill: "#d8cdb8", ink: "#121314" },
        { name: "Navy", fill: "#1f2a44", ink: "#f3f3f1" },
        { name: "Yellow", fill: "#ffc816", ink: "#161616" },
      ],
      svg: (c, logo) => `<svg viewBox="0 0 260 260" xmlns="http://www.w3.org/2000/svg">
        <path d="M70 30 L105 18 Q130 36 155 18 L190 30 L240 70 L212 104 L192 90 L192 240 L68 240 L68 90 L48 104 L20 70 Z" fill="${c.fill}" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M105 18 Q130 42 155 18" fill="none" stroke="${stroke}" stroke-width="1.5"/>
        ${img(logo, 82, 60, 96, 84, c.ink)}</svg>`,
    },
    tote: {
      label: "Tote bag", desc: "Cotton tote, one side", defaultQty: 100,
      colors: [
        { name: "Natural", fill: "#e9dfc9", ink: "#121314" },
        { name: "Black", fill: "#1d1e20", ink: "#f3f3f1" },
      ],
      svg: (c, logo) => `<svg viewBox="0 0 260 260" xmlns="http://www.w3.org/2000/svg">
        <path d="M98 72 C98 22 162 22 162 72" fill="none" stroke="${c.fill}" stroke-width="9" stroke-linecap="round"/>
        <rect x="58" y="68" width="144" height="172" rx="4" fill="${c.fill}" stroke="${stroke}" stroke-width="1.5"/>
        ${img(logo, 86, 110, 88, 88, c.ink)}</svg>`,
    },
    sticker: {
      label: "Sticker", desc: "3×3 in die-cut vinyl", defaultQty: 200,
      colors: [
        { name: "White border", fill: "#ffffff", ink: "#121314" },
        { name: "Dark", fill: "#1d1e20", ink: "#f3f3f1" },
        { name: "Yellow", fill: "#ffc816", ink: "#161616" },
      ],
      svg: (c, logo) => `<svg viewBox="0 0 260 260" xmlns="http://www.w3.org/2000/svg">
        <rect x="48" y="52" width="164" height="164" rx="40" fill="rgba(0,0,0,.35)" transform="translate(4 6)"/>
        <rect x="48" y="48" width="164" height="164" rx="40" fill="${c.fill}"/>
        ${img(logo, 66, 66, 128, 128, c.ink)}</svg>`,
    },
    poster: {
      label: "Poster", desc: "18×24 in, event + directions", defaultQty: 10,
      colors: [
        { name: "Paper", fill: "#f3f3f1", ink: "#121314" },
        { name: "Ink", fill: "#1d1e20", ink: "#f3f3f1" },
        { name: "Signal", fill: "#f04e23", ink: "#ffffff" },
      ],
      svg: (c, logo, ctx) => `<svg viewBox="0 0 260 260" xmlns="http://www.w3.org/2000/svg">
        <rect x="62" y="14" width="136" height="232" rx="3" fill="${c.fill}" stroke="${stroke}" stroke-width="1.5"/>
        ${img(logo, 82, 40, 96, 96, c.ink)}
        ${(() => { const t = (ctx.event || ctx.org || "").slice(0, 28); const fit = Math.min(116, t.length * 7.2);
          return `<text x="130" y="168" fill="${c.ink}" font-family="Bricolage Grotesque, sans-serif" font-weight="700" font-size="13" text-anchor="middle"${t.length > 14 ? ` textLength="${fit}" lengthAdjust="spacingAndGlyphs"` : ""}>${esc(t)}</text>`; })()}
        <text x="130" y="188" fill="${c.ink}" opacity=".75" font-family="IBM Plex Sans, sans-serif" font-size="10" text-anchor="middle">${esc(ctx.dateLabel || "")}</text>
        <path d="M100 214 h48 l-8 -6 m8 6 l-8 6" fill="none" stroke="${c.ink}" stroke-width="2" opacity=".8"/>
        <text x="130" y="234" fill="${c.ink}" opacity=".7" font-family="IBM Plex Sans, sans-serif" font-size="8" text-anchor="middle">THIS WAY</text></svg>`,
    },
    mug: {
      label: "Mug", desc: "11 oz ceramic", defaultQty: 24,
      colors: [
        { name: "White", fill: "#f3f3f1", ink: "#121314" },
        { name: "Black", fill: "#1d1e20", ink: "#f3f3f1" },
      ],
      svg: (c, logo) => `<svg viewBox="0 0 260 260" xmlns="http://www.w3.org/2000/svg">
        <path d="M184 96 C232 96 232 176 184 176" fill="none" stroke="${c.fill}" stroke-width="14"/>
        <rect x="58" y="62" width="128" height="150" rx="12" fill="${c.fill}" stroke="${stroke}" stroke-width="1.5"/>
        <ellipse cx="122" cy="64" rx="64" ry="8" fill="rgba(0,0,0,.25)"/>
        ${img(logo, 70, 92, 104, 92, c.ink)}</svg>`,
    },
  };

  window.VF = { PRODUCTS, PRESETS, textLogo, esc, logoSvg: (logo, ink, w, h) => `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">${img(logo, 0, 0, w, h, ink)}</svg>` };
})();
