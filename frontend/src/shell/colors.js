// Read uploaded files and pull the main colours out of a logo, all in the browser.
import { uid } from "./project.js";

export function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

const toHex = (r, g, b) => "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");

export function extractColors(dataUrl, max = 5) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = 48;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, size, size);
      let data;
      try {
        data = ctx.getImageData(0, 0, size, size).data;
      } catch {
        return resolve([]);
      }
      const buckets = new Map();
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
        if (a < 200) continue;
        if (r > 238 && g > 238 && b > 238) continue; // skip white background
        const key = [r, g, b].map((v) => Math.min(255, Math.round(v / 24) * 24)).join(",");
        buckets.set(key, (buckets.get(key) || 0) + 1);
      }
      const sorted = [...buckets.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k.split(",").map(Number));
      const picked = [];
      for (const c of sorted) {
        if (picked.every((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) > 60)) picked.push(c);
        if (picked.length >= max) break;
      }
      resolve(picked.map((c) => toHex(...c)));
    };
    img.onerror = () => resolve([]);
    img.src = dataUrl;
  });
}

// Turn an uploaded file into a Brand imports entry, and use its colours if the brand has none yet.
// Downscale a raster image so large photos fit in browser storage. SVGs are left alone.
export function downscale(dataUrl, max) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      if (k === 1) return resolve(dataUrl);
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/webp", 0.88));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export async function importBrandFile(file, update, { primary = false, kind, maxSize } = {}) {
  const isImage = file.type.startsWith("image/");
  let dataUrl = await readAsDataUrl(file);
  if (isImage && maxSize && file.type !== "image/svg+xml") dataUrl = await downscale(dataUrl, maxSize);
  const colors = isImage ? await extractColors(dataUrl) : [];
  const entry = {
    id: uid(),
    name: file.name,
    type: file.type || "file",
    kind: kind || (/logo/i.test(file.name) || primary ? "Logo" : isImage ? "Art" : "Design file"),
    dataUrl: isImage ? dataUrl : null,
    colors,
    primary,
    addedAt: new Date().toISOString(),
  };
  update("brand", (b) => ({
    ...b,
    imports: [...(primary ? b.imports.map((i) => ({ ...i, primary: false })) : b.imports), entry],
    colors: b.colors.length ? b.colors : colors,
  }));
  return entry;
}
