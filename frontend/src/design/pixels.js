// Instant image changes, done in the browser on raw pixels. No network, no 3D library.
// Used for a 3D model's colour texture and for flat merch artwork.
//
// Operations (the same ones the quick-change service returns):
//   { op: "recolor", from: "#rrggbb", to: "#rrggbb", tol }   swap one colour, keep the shading
//   { op: "adjust", brightness: -1..1, saturation: -1..1 }   whole image
// Changes are always recomputed from the untouched original pixels plus the full list,
// so undo and reset are exact.

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function hexToRgb(hex) {
  const n = parseInt(String(hex).slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r, g, b) {
  return "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h, s, l) {
  if (s === 0) { const v = l * 255; return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const t = (x) => {
    if (x < 0) x += 1; if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [t(h + 1 / 3) * 255, t(h) * 255, t(h - 1 / 3) * 255];
}

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The main colours of an image as [{ hex, share }], biggest first. Transparent pixels are ignored. */
export function paletteOf(data, max = 8) {
  // Count colours in coarse buckets (16 levels per channel), sampling at most ~20,000 pixels.
  const step = Math.max(1, Math.floor(data.length / 4 / 20000)) * 4;
  const buckets = new Map();
  let counted = 0;
  for (let i = 0; i < data.length; i += step) {
    if (data[i + 3] < 128) continue;
    const key = (data[i] >> 4) << 8 | (data[i + 1] >> 4) << 4 | (data[i + 2] >> 4);
    const b = buckets.get(key);
    if (b) { b.n++; b.r += data[i]; b.g += data[i + 1]; b.b += data[i + 2]; }
    else buckets.set(key, { n: 1, r: data[i], g: data[i + 1], b: data[i + 2] });
    counted++;
  }
  if (!counted) return [];
  // Merge buckets that are close to a bigger one, so one printed colour is one entry.
  const groups = [];
  for (const b of [...buckets.values()].sort((x, y) => y.n - x.n)) {
    const rgb = [b.r / b.n, b.g / b.n, b.b / b.n];
    const near = groups.find((g) => distance(g.rgb, rgb) < 42);
    if (near) {
      const total = near.n + b.n;
      near.rgb = near.rgb.map((v, i) => (v * near.n + rgb[i] * b.n) / total);
      near.n = total;
    } else groups.push({ n: b.n, rgb });
  }
  return groups
    .sort((x, y) => y.n - x.n)
    .slice(0, max)
    .filter((g) => g.n / counted >= 0.004)
    .map((g) => ({ hex: rgbToHex(...g.rgb), share: Math.round((g.n / counted) * 1000) / 1000 }));
}

/**
 * Give each recolor its matching tolerance: half the distance to the nearest other palette
 * colour, so swapping one colour does not bleed into its neighbours.
 */
export function withTolerance(ops, palette) {
  const colours = palette.map((p) => hexToRgb(p.hex));
  return ops.map((op) => {
    if (op.op !== "recolor" || op.tol) return op;
    const from = hexToRgb(op.from);
    const others = colours.map((c) => distance(c, from)).filter((d) => d > 1);
    const nearest = others.length ? Math.min(...others) : 160;
    return { ...op, tol: Math.round(Math.max(26, Math.min(96, nearest * 0.5))) };
  });
}

/** Apply the operations, in order, to a copy of the pixels. Alpha is left alone. */
export function applyPixelOps(source, ops) {
  const out = new Uint8ClampedArray(source);
  for (const op of ops) {
    if (op.op === "recolor") {
      const from = hexToRgb(op.from), to = hexToRgb(op.to);
      const fromHsl = rgbToHsl(...from), toHsl = rgbToHsl(...to);
      const tol = op.tol || 60, inner = tol * 0.55;
      for (let i = 0; i < out.length; i += 4) {
        if (out[i + 3] === 0) continue;
        const d = Math.hypot(out[i] - from[0], out[i + 1] - from[1], out[i + 2] - from[2]);
        if (d >= tol) continue;
        // Full strength near the colour, fading out toward the edge of the tolerance.
        const t = d <= inner ? 1 : 1 - (d - inner) / (tol - inner);
        const w = t * t * (3 - 2 * t);
        // Keep how much lighter or darker this pixel was than the colour, so shading survives.
        const l = rgbToHsl(out[i], out[i + 1], out[i + 2])[2];
        const rgb = hslToRgb(toHsl[0], toHsl[1], clamp01(toHsl[2] + (l - fromHsl[2])));
        out[i] += (rgb[0] - out[i]) * w;
        out[i + 1] += (rgb[1] - out[i + 1]) * w;
        out[i + 2] += (rgb[2] - out[i + 2]) * w;
      }
    } else if (op.op === "adjust") {
      const brightness = op.brightness || 0, saturation = op.saturation || 0;
      for (let i = 0; i < out.length; i += 4) {
        if (out[i + 3] === 0) continue;
        const [h, s, l] = rgbToHsl(out[i], out[i + 1], out[i + 2]);
        const rgb = hslToRgb(h, clamp01(s * (1 + saturation)), clamp01(l + brightness * 0.5));
        out[i] = rgb[0]; out[i + 1] = rgb[1]; out[i + 2] = rgb[2];
      }
    }
  }
  return out;
}

/** Whether any operation changes pixels (as opposed to finish or scale, which do not). */
export const hasPixelOps = (ops) => ops.some((op) => op.op === "recolor" || op.op === "adjust");

/**
 * Flat artwork you can quick-change. Loads the image through fetch so its pixels can be read.
 * preview(ops) returns an object URL of a screen-sized copy; fullSize(ops) returns a PNG blob
 * at the original size for download.
 */
export async function createArtEditor(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("The artwork could not be loaded.");
  const bitmap = await createImageBitmap(await response.blob());
  const draw = (maxSide) => {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return { canvas, ctx };
  };
  const small = draw(1400);
  const original = small.ctx.getImageData(0, 0, small.canvas.width, small.canvas.height);
  let lastUrl = "";
  const toBlob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, "image/png"));

  return {
    width: bitmap.width,
    height: bitmap.height,
    palette(ops = []) { return paletteOf(ops.length ? applyPixelOps(original.data, ops) : original.data); },
    async preview(ops) {
      const data = new ImageData(applyPixelOps(original.data, ops), original.width, original.height);
      small.ctx.putImageData(data, 0, 0);
      const blob = await toBlob(small.canvas);
      if (lastUrl) URL.revokeObjectURL(lastUrl);
      lastUrl = URL.createObjectURL(blob);
      return lastUrl;
    },
    /** A small PNG data URL (longest side maxSide) with the changes applied, for saving in the project. */
    dataUrl(ops = [], maxSide = 512) {
      const copy = draw(maxSide);
      if (ops.length) {
        const image = copy.ctx.getImageData(0, 0, copy.canvas.width, copy.canvas.height);
        copy.ctx.putImageData(new ImageData(applyPixelOps(image.data, ops), image.width, image.height), 0, 0);
      }
      return copy.canvas.toDataURL("image/png");
    },
    async fullSize(ops) {
      const full = draw(Infinity);
      const image = full.ctx.getImageData(0, 0, full.canvas.width, full.canvas.height);
      full.ctx.putImageData(new ImageData(applyPixelOps(image.data, ops), image.width, image.height), 0, 0);
      return toBlob(full.canvas);
    },
  };
}
