// The built-in organisation logo, used wherever no logo has been imported yet (Organisation,
// Design, Promotion). Hardcoded for now: importing a logo in Brand imports replaces it.
// It also composes a logo with Gemini artwork into one picture for the mockup.
import { useEffect, useState } from "react";
import unitsLogo from "./units-logo.png?inline";

export const DEFAULT_LOGO = { id: "builtin-units", name: "units", kind: "Logo", dataUrl: unitsLogo, primary: true, builtin: true };
export const DEFAULT_BRAND_COLORS = ["#d8362b", "#f2b632", "#2f6fc6"]; // the logo's red, yellow and blue

const load = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

/** The logo above the artwork as one PNG data URL, or "" while it is not ready or not wanted. */
export function useLogoWithArt(logo, art, wanted) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!wanted || !logo || !art) { setUrl(""); return undefined; }
    let live = true;
    Promise.all([load(logo), load(art)]).then(([l, a]) => {
      if (!live) return;
      const width = 512, logoW = width * 0.62, logoH = logoW * (l.height / l.width), gap = width * 0.05;
      const artH = width * (a.height / a.width);
      const canvas = document.createElement("canvas");
      canvas.width = width; canvas.height = Math.round(logoH + gap + artH);
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(l, (width - logoW) / 2, 0, logoW, logoH);
      ctx.drawImage(a, 0, logoH + gap, width, artH);
      setUrl(canvas.toDataURL("image/png"));
    }).catch(() => { if (live) setUrl(""); });
    return () => { live = false; };
  }, [logo, art, wanted]);
  return url;
}
