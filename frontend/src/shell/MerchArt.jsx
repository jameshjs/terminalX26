// 2D merch mockups drawn in SVG (viewBox 0 0 400 400).
// The Design step owner can replace the stage with a 3D model; posters keep using these.
import React, { forwardRef } from "react";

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
  const areas = AREAS[shape] || AREAS.generic;
  return areas[area] || Object.values(areas)[0];
}

export function isDark(hex) {
  const h = (hex || "#000").replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((x) => x + x).join("") : h, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
}

const MerchArt = forwardRef(function MerchArt(
  { shape = "generic", color = "#f6f6f4", area, logo, mark = "VF", accent = "#1f4fd8",
    scale = 1, dx = 0, dy = 0, showPrintArea = false, onLogoPointerDown, title, className, ...rest },
  ref
) {
  const draw = SHAPES[shape] || SHAPES.generic;
  const [bx, by, bw, bh] = printBox(shape, area);
  const w = bw * scale, h = bh * scale;
  const x = bx + (bw - w) / 2 + dx, y = by + (bh - h) / 2 + dy;
  const markInk = isDark(color) ? "#f6f6f4" : "#16181c";

  return (
    <svg ref={ref} viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg" className={className} role="img" aria-label={title || "Merch mockup"} {...rest}>
      <g stroke={isDark(color) ? "#5b5f66" : "rgba(0,0,0,0.18)"} strokeWidth="1.5">{draw(color)}</g>
      {showPrintArea && (
        <rect data-guide="" x={bx} y={by} width={bw} height={bh} fill="none" stroke={markInk} strokeOpacity="0.45" strokeDasharray="5 4" strokeWidth="1.5" />
      )}
      <g onPointerDown={onLogoPointerDown} style={onLogoPointerDown ? { cursor: "grab" } : undefined}>
        {logo ? (
          <image href={logo} x={x} y={y} width={w} height={h} preserveAspectRatio="xMidYMid meet" />
        ) : (
          <g>
            <circle cx={x + w / 2} cy={y + h * 0.36} r={Math.min(w, h) * 0.26} fill={accent} />
            <text x={x + w / 2} y={y + h * 0.92} textAnchor="middle" fontFamily="Inter, system-ui, sans-serif"
              fontWeight="700" fontSize={Math.max(8, h * 0.26)} fill={markInk}>{mark}</text>
          </g>
        )}
        <rect x={x} y={y} width={w} height={h} fill="transparent" />
      </g>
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
