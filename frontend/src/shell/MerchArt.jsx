// 2D merch mockups drawn in SVG (viewBox 0 0 400 400).
// The Design step owner can replace the stage with a 3D model; posters keep using these.
import React, { forwardRef, useId } from "react";

// Fabric items get a woven texture; hard goods (mug, bottle, pin, sticker, poster) don't.
const FABRIC = new Set(["tee", "hoodie", "tote", "socks", "cap"]);

// Seams and folds drawn over each shape, low opacity so they read as stitching and creases.
const DETAILS = {
  tee: (
    <g fill="none">
      <path d="M165 46 Q200 86 235 46" strokeWidth="3" strokeOpacity="0.35" />
      <path d="M168 50 Q200 80 232 50" strokeWidth="1" strokeDasharray="3 3" strokeOpacity="0.4" />
      <path d="M82 164 L54 112" strokeWidth="1" strokeDasharray="3 3" strokeOpacity="0.35" transform="translate(9 -4)" />
      <path d="M318 164 L346 112" strokeWidth="1" strokeDasharray="3 3" strokeOpacity="0.35" transform="translate(-9 -4)" />
      <path d="M112 342 L288 342" strokeWidth="1" strokeDasharray="3 3" strokeOpacity="0.35" />
      <path d="M140 250 Q150 290 138 330" strokeWidth="2" strokeOpacity="0.12" />
      <path d="M262 240 Q252 285 266 330" strokeWidth="2" strokeOpacity="0.12" />
      <path d="M128 150 Q140 175 126 205" strokeWidth="2" strokeOpacity="0.10" />
    </g>
  ),
  hoodie: (
    <g fill="none">
      <path d="M186 92 L182 150 M214 92 L218 150" strokeWidth="2.5" strokeOpacity="0.4" />
      <path d="M110 342 L290 342" strokeWidth="1" strokeDasharray="3 3" strokeOpacity="0.35" />
      <path d="M150 290 L250 290" strokeWidth="1" strokeDasharray="3 3" strokeOpacity="0.4" />
      <path d="M142 250 Q152 290 140 330" strokeWidth="2" strokeOpacity="0.12" />
      <path d="M260 245 Q250 288 264 330" strokeWidth="2" strokeOpacity="0.12" />
    </g>
  ),
  tote: (
    <g fill="none">
      <path d="M110 156 L290 156" strokeWidth="1" strokeDasharray="3 3" strokeOpacity="0.4" />
      <path d="M150 200 Q160 270 146 340" strokeWidth="2" strokeOpacity="0.10" />
      <path d="M254 200 Q246 270 258 340" strokeWidth="2" strokeOpacity="0.10" />
    </g>
  ),
  cap: (
    <g fill="none">
      <path d="M200 120 Q170 170 168 248 M200 120 Q230 170 232 248" strokeWidth="1.5" strokeOpacity="0.3" />
      <path d="M104 248 Q200 236 296 248" strokeWidth="1" strokeDasharray="3 3" strokeOpacity="0.4" />
    </g>
  ),
  socks: <path d="M150 96 L250 96" fill="none" strokeWidth="1" strokeDasharray="3 3" strokeOpacity="0.4" />,
  mug: <path d="M126 140 L126 316" fill="none" stroke="#fff" strokeWidth="8" strokeOpacity="0.18" strokeLinecap="round" />,
  bottle: <path d="M166 126 L166 340" fill="none" stroke="#fff" strokeWidth="7" strokeOpacity="0.2" strokeLinecap="round" />,
};

// Where the item sits, for its drop shadow: [cx, cy, rx].
const SHADOW = { tee: [200, 360, 110], hoodie: [200, 362, 110], tote: [200, 360, 96], mug: [210, 342, 100], bottle: [200, 368, 58], cap: [214, 284, 120], socks: [240, 366, 90] };

const SHAPES = {
  tee: (c) => (
    <path d="M128 62 L165 46 Q200 74 235 46 L272 62 L346 112 L318 164 L288 146 L288 352 L112 352 L112 146 L82 164 L54 112 Z" fill={c} />
  ),
  hoodie: (c) => (
    <g fill={c}>
      <path d="M124 70 L160 54 Q200 92 240 54 L276 70 L346 120 L318 172 L290 154 L290 354 L110 354 L110 154 L82 172 L54 120 Z" />
      <path d="M160 54 Q200 4 240 54 Q200 98 160 54 Z" opacity="0.85" />
      <path d="M150 290 L250 290 L262 340 L138 340 Z" fill="#000" opacity="0.10" />
    </g>
  ),
  tote: (c) => (
    <g>
      <path d="M150 140 Q150 70 200 70 Q250 70 250 140" fill="none" stroke={c} strokeWidth="14" />
      <rect x="110" y="138" width="180" height="214" rx="6" fill={c} />
    </g>
  ),
  sticker: (c) => (
    <g>
      <rect x="92" y="92" width="216" height="216" rx="40" fill="#ffffff" />
      <rect x="104" y="104" width="192" height="192" rx="32" fill={c} />
    </g>
  ),
  mug: (c) => (
    <g>
      <path d="M270 170 Q330 170 330 225 Q330 280 270 280" fill="none" stroke={c} strokeWidth="18" />
      <rect x="110" y="120" width="170" height="214" rx="14" fill={c} />
    </g>
  ),
  sunglasses: (c) => (
    <g fill={c}>
      <rect x="70" y="160" width="118" height="80" rx="34" />
      <rect x="212" y="160" width="118" height="80" rx="34" />
      <rect x="180" y="178" width="40" height="12" rx="6" />
      <rect x="326" y="172" width="54" height="10" rx="5" />
      <rect x="20" y="172" width="54" height="10" rx="5" />
    </g>
  ),
  pin: (c) => (
    <g>
      <circle cx="200" cy="200" r="104" fill="#c9ccd2" />
      <circle cx="200" cy="200" r="92" fill={c} />
    </g>
  ),
  socks: (c) => (
    <path d="M150 70 L250 70 L250 250 Q250 290 290 300 L320 308 Q350 318 340 350 L330 362 L200 340 Q150 330 150 280 Z" fill={c} />
  ),
  bottle: (c) => (
    <g>
      <rect x="176" y="60" width="48" height="40" rx="8" fill="#9aa0a8" />
      <rect x="150" y="96" width="100" height="266" rx="30" fill={c} />
    </g>
  ),
  cap: (c) => (
    <g fill={c}>
      <path d="M110 250 Q110 120 200 116 Q290 120 290 250 Z" />
      <path d="M100 246 Q200 230 300 246 L350 262 Q352 280 330 280 L110 270 Q96 262 100 246 Z" opacity="0.9" />
      <circle cx="200" cy="118" r="8" opacity="0.8" />
    </g>
  ),
  poster: (c) => (
    <g>
      <rect x="112" y="64" width="176" height="272" rx="2" fill={c} />
      <rect x="112" y="64" width="176" height="272" rx="2" fill="none" stroke="#000" strokeOpacity="0.12" />
    </g>
  ),
  generic: (c) => <rect x="100" y="100" width="200" height="200" rx="24" fill={c} />,
};

// Real product photos (frontend/public/mockups), drawn "slice" into the 400x400 viewBox.
export const PHOTOS = { tee: "/mockups/tee.jpg", hoodie: "/mockups/hoodie.jpg", cap: "/mockups/cap.webp", bottle: "/mockups/bottle.jpg" };
// Product cut-outs (white = product) so a colour can tint just the product. The tee has none: the
// white shirt on a light grey backdrop is too close in tone to cut out, so it stays white.
const PHOTO_MASKS = { hoodie: "/mockups/hoodie-mask.png", cap: "/mockups/cap-mask.png", bottle: "/mockups/bottle-mask.png" };
// The colour of each blank in its photo (the bottle is black).
const PHOTO_BLANK = { tee: "#ffffff", hoodie: "#ffffff", cap: "#ffffff", bottle: "#2b2b2b" };
// Print areas measured against each photo.
const PHOTO_AREAS = {
  tee: { Front: [132, 112, 136, 136], "Left chest": [226, 118, 40, 40], Back: [132, 112, 136, 136], Sleeve: [292, 130, 26, 26] },
  hoodie: { Front: [146, 150, 108, 90], "Left chest": [232, 128, 36, 36], Back: [146, 150, 108, 90], Sleeve: [306, 200, 26, 26] },
  cap: { Front: [160, 118, 84, 72], Side: [268, 140, 36, 36] },
  bottle: { Side: [150, 170, 100, 100] },
};
const nearWhite = (hex) => /^#?(f[a-f0-9]){3}$/i.test(hex || "");

const AREAS = {
  tee: { Front: [150, 130, 100, 100], "Left chest": [222, 112, 40, 40], Back: [150, 120, 100, 110], Sleeve: [300, 102, 28, 28] },
  hoodie: { Front: [150, 140, 100, 90], "Left chest": [224, 120, 38, 38], Back: [150, 120, 100, 110], Sleeve: [302, 110, 26, 26] },
  tote: { Front: [140, 180, 120, 120] },
  sticker: { Full: [122, 122, 156, 156] },
  mug: { Side: [140, 170, 110, 110] },
  sunglasses: { Arm: [330, 166, 40, 22] },
  pin: { Full: [140, 140, 120, 120] },
  socks: { Side: [168, 110, 64, 64] },
  bottle: { Side: [165, 170, 70, 70] },
  cap: { Front: [165, 150, 70, 60], Side: [245, 190, 34, 34] },
  poster: { Full: [132, 90, 136, 180] },
  generic: { Front: [140, 140, 120, 120] },
};

export function printBox(shape, area) {
  const areas = PHOTO_AREAS[shape] || AREAS[shape] || AREAS.generic;
  return areas[area] || Object.values(areas)[0];
}

export function isDark(hex) {
  const h = (hex || "#000").replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((x) => x + x).join("") : h, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
}

const MerchArt = forwardRef(function MerchArt(
  { shape = "generic", color = "#f6f6f4", area, logo, artwork, mark = "VF", accent = "#1f4fd8",
    scale = 1, dx = 0, dy = 0, showPrintArea = false, onLogoPointerDown, title, className,
    elements = [], onElementPointerDown, selectedElement, ...rest },
  ref
) {
  const uid = "m" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const draw = SHAPES[shape] || SHAPES.generic;
  const [bx, by, bw, bh] = printBox(shape, area);
  const w = bw * scale, h = bh * scale;
  const x = bx + (bw - w) / 2 + dx, y = by + (bh - h) / 2 + dy;
  const photo = PHOTOS[shape];
  // Tint the photo's product with the chosen colour when there's a cut-out and the colour isn't white.
  const tint = photo && PHOTO_MASKS[shape] && color && !nearWhite(color) ? color : null;
  const surface = photo ? tint || PHOTO_BLANK[shape] : color;
  const dark = isDark(surface);
  const markInk = dark ? "#f6f6f4" : "#16181c";
  const shadow = SHADOW[shape];
  const print = artwork || logo;
  // Ink sits in the fabric: multiply on light colours; on dark ones multiply would hide it.
  const inkStyle = { mixBlendMode: dark ? "normal" : "multiply", opacity: photo ? 0.92 : 0.94 };

  return (
    <svg ref={ref} viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg" className={className} role="img" aria-label={title || "Merch mockup"} {...rest}>
      <defs>
        <radialGradient id={`${uid}-shade`} cx="50%" cy="42%" r="65%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="55%" stopColor="#fff" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.28" />
        </radialGradient>
        <radialGradient id={`${uid}-shadow`}>
          <stop offset="0%" stopColor="#000" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        {tint && (
          <mask id={`${uid}-cut`}>
            <image href={PHOTO_MASKS[shape]} x="0" y="0" width="400" height="400" preserveAspectRatio="xMidYMid slice" />
          </mask>
        )}
        <filter id={`${uid}-weave`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="noise" />
          <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.55 0" result="grain" />
          <feComposite in="grain" in2="SourceAlpha" operator="in" />
        </filter>
      </defs>
      {photo ? (
        <>
          <image href={photo} x="0" y="0" width="400" height="400" preserveAspectRatio="xMidYMid slice" />
          {tint && (
            // White blanks take the colour by multiply (keeps the folds); the black bottle by hard-light.
            <rect x="0" y="0" width="400" height="400" fill={tint} mask={`url(#${uid}-cut)`}
              style={{ mixBlendMode: PHOTO_BLANK[shape] === "#ffffff" ? "multiply" : "hard-light" }} opacity={PHOTO_BLANK[shape] === "#ffffff" ? 1 : 0.9} />
          )}
        </>
      ) : (<>
      {shadow && <ellipse data-shadow="" cx={shadow[0]} cy={shadow[1]} rx={shadow[2]} ry={shadow[2] * 0.12} fill={`url(#${uid}-shadow)`} />}
      <g stroke={dark ? "#5b5f66" : "rgba(0,0,0,0.18)"} strokeWidth="1.5">{draw(color)}</g>
      {FABRIC.has(shape) && <g opacity="0.14" filter={`url(#${uid}-weave)`} style={{ mixBlendMode: "multiply" }}>{draw("#000")}</g>}
      <g stroke="none">{draw(`url(#${uid}-shade)`)}</g>
      {DETAILS[shape] && <g stroke={dark ? "#fff" : "#000"}>{DETAILS[shape]}</g>}
      </>)}
      {showPrintArea && (
        <rect data-guide="" x={bx} y={by} width={bw} height={bh} fill="none" stroke={markInk} strokeOpacity="0.45" strokeDasharray="5 4" strokeWidth="1.5" />
      )}
      <g onPointerDown={onLogoPointerDown} style={onLogoPointerDown ? { cursor: "grab" } : undefined}>
        {print ? (
          <image href={print} x={x} y={y} width={w} height={h} preserveAspectRatio="xMidYMid meet" style={inkStyle} />
        ) : (
          <g>
            <circle cx={x + w / 2} cy={y + h * 0.36} r={Math.min(w, h) * 0.26} fill={accent} />
            <text x={x + w / 2} y={y + h * 0.92} textAnchor="middle" fontFamily="Inter, system-ui, sans-serif"
              fontWeight="700" fontSize={Math.max(8, h * 0.26)} fill={markInk}>{mark}</text>
          </g>
        )}
        <rect x={x} y={y} width={w} height={h} fill="transparent" />
      </g>
      {/* Design elements (icons and images from the Design step), positioned from the print area's centre. */}
      {elements.map((el) => {
        const size = Math.min(bw, bh) * 0.5 * (el.size || 1);
        const ex = bx + bw / 2 + (el.ex || 0) - size / 2, ey = by + bh / 2 + (el.ey || 0) - size / 2;
        return (
          <g key={el.id} onPointerDown={onElementPointerDown ? (e) => onElementPointerDown(el.id, e) : undefined}
            style={onElementPointerDown ? { cursor: "grab" } : undefined}>
            <image href={el.src} x={ex} y={ey} width={size} height={size} preserveAspectRatio="xMidYMid meet" style={inkStyle} />
            {selectedElement === el.id && showPrintArea && (
              <rect data-guide="" x={ex} y={ey} width={size} height={size} fill="none" stroke={markInk} strokeOpacity="0.6" strokeDasharray="3 3" />
            )}
            <rect x={ex} y={ey} width={size} height={size} fill="transparent" />
          </g>
        );
      })}
    </svg>
  );
});

export default MerchArt;

// SVG markup for saving or downloading, without the editing guides.
export function exportSvg(svgEl) {
  if (!svgEl) return "";
  const copy = svgEl.cloneNode(true);
  copy.querySelectorAll("[data-guide]").forEach((n) => n.remove());
  return copy.outerHTML;
}
