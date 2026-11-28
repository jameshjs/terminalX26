// Hardcoded all-over T-shirt designs: the whole shirt is the artwork, with the logo on the
// chest. Drawn here in SVG, so they are instant and need no service.
import React, { forwardRef } from "react";

const RED = "#d8362b", YELLOW = "#f2b632", BLUE = "#2f6fc6", INK = "#15171a", PAPER = "#f6f6f4", NAVY = "#16264a";
const TEE = "M128 62 L165 46 Q200 74 235 46 L272 62 L346 112 L318 164 L288 146 L288 352 L112 352 L112 146 L82 164 L54 112 Z";

// name -> { title, base colour, the pattern drawn over the whole shirt }
export const DESIGN_COLORS = { RED, YELLOW, BLUE, INK, PAPER, NAVY };
export const FULL_DESIGNS = {
  bricks: { title: "Brick wall", base: "INK", art: (c) => (
    <>
      <pattern id="fs-bricks" width="64" height="44" patternUnits="userSpaceOnUse">
        {[[0, 0, c.RED], [32, 0, c.YELLOW], [-16, 22, c.BLUE], [16, 22, c.RED], [48, 22, c.YELLOW]].map(([x, y, c], i) => (
          <g key={i}><rect x={x + 1} y={y + 5} width="30" height="16" rx="2" fill={c} /><rect x={x + 5} y={y + 1} width="7" height="5" rx="1.5" fill={c} /><rect x={x + 19} y={y + 1} width="7" height="5" rx="1.5" fill={c} /></g>
        ))}
      </pattern>
      <rect width="400" height="400" fill="url(#fs-bricks)" />
    </>
  ) },
  stripes: { title: "Diagonal stripes", base: "PAPER", art: (c) => (
    <>
      <pattern id="fs-stripes" width="90" height="90" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
        <rect width="90" height="22" fill={c.RED} /><rect y="30" width="90" height="22" fill={c.YELLOW} /><rect y="60" width="90" height="22" fill={c.BLUE} />
      </pattern>
      <rect width="400" height="400" fill="url(#fs-stripes)" />
    </>
  ) },
  confetti: { title: "Confetti blocks", base: "NAVY", art: (c) => (
    <>
      <pattern id="fs-confetti" width="80" height="80" patternUnits="userSpaceOnUse">
        <rect x="6" y="8" width="18" height="18" rx="4" fill={c.RED} transform="rotate(12 15 17)" />
        <rect x="46" y="14" width="14" height="14" rx="3" fill={c.YELLOW} transform="rotate(-18 53 21)" />
        <circle cx="30" cy="50" r="8" fill={c.BLUE} /><rect x="56" y="52" width="16" height="8" rx="3" fill={c.PAPER} transform="rotate(30 64 56)" />
        <circle cx="10" cy="66" r="4" fill={c.YELLOW} />
      </pattern>
      <rect width="400" height="400" fill="url(#fs-confetti)" />
    </>
  ) },
  sunburst: { title: "Sunburst", base: "YELLOW", art: (c) => (
    <g transform="translate(200 215)">
      {Array.from({ length: 18 }, (_, i) => <path key={i} d="M0 0 L-28 -330 L28 -330 Z" fill={i % 2 ? c.RED : c.BLUE} opacity={i % 2 ? 0.95 : 0.9} transform={`rotate(${i * 20})`} />)}
      <circle r="70" fill={c.INK} />
    </g>
  ) },
  blocks: { title: "Colour blocks", base: "BLUE", art: (c) => (
    <>
      <rect x="0" y="0" width="400" height="150" fill={c.BLUE} /><rect x="0" y="150" width="400" height="46" fill={c.YELLOW} />
      <rect x="0" y="196" width="400" height="204" fill={c.RED} /><rect x="0" y="0" width="150" height="400" fill={c.INK} opacity="0.22" />
    </>
  ) },
  blueprint: { title: "Blueprint grid", base: "NAVY", art: (c) => (
    <>
      <pattern id="fs-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0 H0 V24" fill="none" stroke="#6f93d6" strokeWidth="1" /></pattern>
      <rect width="400" height="400" fill="url(#fs-grid)" />
      <g fill="none" stroke={c.YELLOW} strokeWidth="3"><rect x="150" y="230" width="100" height="56" /><circle cx="175" cy="226" r="9" /><circle cx="225" cy="226" r="9" /></g>
      <g fill="none" stroke={c.RED} strokeWidth="3"><path d="M112 310 H288 M130 300 V320 M270 300 V320" /></g>
    </>
  ) },
};
export const DEFAULT_FULL = "bricks";

// Each item's outline (the artwork is clipped to it), any part drawn in the base colour, and where the logo goes.
const HOODIE = "M124 70 L160 54 Q200 4 240 54 L276 70 L346 120 L318 172 L290 154 L290 354 L110 354 L110 154 L82 172 L54 120 Z";
const ITEMS = {
  tee: { outline: <path d={TEE} />, logo: [126, 96] },
  hoodie: { outline: <path d={HOODIE} />, logo: [126, 112] },
  tote: { outline: <rect x="110" y="138" width="180" height="214" rx="6" />, logo: [126, 162],
    extra: (c) => <path d="M150 140 Q150 70 200 70 Q250 70 250 140" fill="none" stroke={c} strokeWidth="14" /> },
  sticker: { outline: <rect x="92" y="92" width="216" height="216" rx="40" />, logo: [126, 172] },
  mug: { outline: <rect x="110" y="120" width="170" height="214" rx="14" />, logo: [121, 150],
    extra: (c) => <path d="M270 170 Q330 170 330 225 Q330 280 270 280" fill="none" stroke={c} strokeWidth="18" /> },
  generic: { outline: <rect x="90" y="90" width="220" height="220" rx="24" />, logo: [126, 172] },
};

/** Any merch item covered in one of the hardcoded designs, with the logo on it. */
const FullItem = forwardRef(function FullItem({ shape, design, logo, className, title, colors, base }, ref) {
  const d = FULL_DESIGNS[design] || FULL_DESIGNS[DEFAULT_FULL];
  const item = ITEMS[shape] || ITEMS.generic;
  const c = { ...DESIGN_COLORS, ...colors }; // colours as changed by Gemini's decisions
  const ground = base || c[d.base];
  const [lx, ly] = item.logo;
  const clip = `fs-clip-${shape in ITEMS ? shape : "generic"}`;
  return (
    <svg ref={ref} viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg" className={className} role="img" aria-label={title || d.title}>
      <defs><clipPath id={clip}>{item.outline}</clipPath></defs>
      {item.extra && item.extra(ground)}
      {React.cloneElement(item.outline, { fill: ground })}
      <g clipPath={`url(#${clip})`}>{d.art(c)}</g>
      <g clipPath={`url(#${clip})`}>
        <rect x={lx} y={ly} width="148" height="56" rx="10" fill={INK} />
        {logo && <image href={logo} x={lx + 10} y={ly + 8} width="128" height="40" preserveAspectRatio="xMidYMid meet" />}
      </g>
      {React.cloneElement(item.outline, { fill: "none", stroke: "rgba(0,0,0,0.35)", strokeWidth: 1.5 })}
    </svg>
  );
});
export default FullItem;
