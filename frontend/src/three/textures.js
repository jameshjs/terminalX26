import * as THREE from "three";

const textureCache = new Map();

function makeCanvasTexture(key, width, height, drawFn, repeatX = 2, repeatY = 2) {
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

export function getWallTexture(materialName, baseHex = "#f2ede4") {
  const key = `wall_${materialName}_${baseHex}`;
  if (materialName === "brick") {
    return makeCanvasTexture(
      key,
      512,
      512,
      (ctx, w, h) => {
        ctx.fillStyle = "#cfc8be";
        ctx.fillRect(0, 0, w, h);
        const rows = 12;
        const cols = 6;
        const bh = h / rows;
        const bw = w / cols;
        for (let r = 0; r < rows; r++) {
          const offset = r % 2 === 0 ? 0 : bw * 0.5;
          for (let c = -1; c <= cols; c++) {
            const shade = ((r * 17 + c * 31) % 24) - 12;
            ctx.fillStyle = shadeHex(baseHex, shade);
            ctx.fillRect(c * bw + offset + 3, r * bh + 3, bw - 6, bh - 6);
          }
        }
      },
      3,
      2
    );
  }
  if (materialName === "cedar" || materialName === "wood") {
    return makeCanvasTexture(
      key,
      512,
      512,
      (ctx, w, h) => {
        ctx.fillStyle = baseHex;
        ctx.fillRect(0, 0, w, h);
        const planks = 10;
        const ph = h / planks;
        for (let i = 0; i < planks; i++) {
          ctx.fillStyle = shadeHex(baseHex, ((i * 19) % 18) - 9);
          ctx.fillRect(0, i * ph, w, ph - 2);
          ctx.fillStyle = "rgba(30,18,10,0.22)";
          ctx.fillRect(0, (i + 1) * ph - 2, w, 2);
          ctx.strokeStyle = "rgba(50,28,12,0.12)";
          for (let g = 0; g < 6; g++) {
            ctx.beginPath();
            ctx.moveTo(0, i * ph + (g + 1) * (ph / 7));
            ctx.lineTo(w, i * ph + (g + 1) * (ph / 7) + ((g % 2) * 3 - 1.5));
            ctx.stroke();
          }
        }
      },
      2,
      2
    );
  }
  if (materialName === "concrete" || materialName === "stone") {
    return makeCanvasTexture(
      key,
      512,
      512,
      (ctx, w, h) => {
        ctx.fillStyle = baseHex;
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 1600; i++) {
          const x = (i * 97) % w;
          const y = (i * 53) % h;
          const a = (i % 7) * 0.012;
          ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${a})` : `rgba(20,20,20,${a})`;
          ctx.fillRect(x, y, 4, 4);
        }
        ctx.strokeStyle = "rgba(40,40,40,0.14)";
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, w / 2 - 2, h / 2 - 2);
        ctx.strokeRect(w / 2 + 1, 1, w / 2 - 2, h / 2 - 2);
        ctx.strokeRect(1, h / 2 + 1, w / 2 - 2, h / 2 - 2);
        ctx.strokeRect(w / 2 + 1, h / 2 + 1, w / 2 - 2, h / 2 - 2);
      },
      3,
      2
    );
  }
  // Stucco / plaster subtle mineral grain
  return makeCanvasTexture(
    key,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1400; i++) {
        const x = (i * 73) % w;
        const y = (i * 41) % h;
        ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.05)" : "rgba(40,35,28,0.04)";
        ctx.fillRect(x, y, 2, 2);
      }
    },
    4,
    3
  );
}

export function getFloorTexture(materialName = "oak") {
  const key = `floor_${materialName}`;
  if (materialName === "tile" || materialName === "marble" || materialName === "travertine") {
    const base = materialName === "marble" ? "#f1efe9" : materialName === "travertine" ? "#ddd4c3" : "#e5e0d7";
    return makeCanvasTexture(
      key,
      512,
      512,
      (ctx, w, h) => {
        ctx.fillStyle = base;
        ctx.fillRect(0, 0, w, h);
        const grid = 4;
        const step = w / grid;
        ctx.strokeStyle = "rgba(90,85,78,0.22)";
        ctx.lineWidth = 2;
        for (let i = 0; i <= grid; i++) {
          ctx.beginPath();
          ctx.moveTo(i * step, 0);
          ctx.lineTo(i * step, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i * step);
          ctx.lineTo(w, i * step);
          ctx.stroke();
        }
        if (materialName === "marble") {
          ctx.strokeStyle = "rgba(155,150,145,0.25)";
          ctx.lineWidth = 3;
          for (let v = 0; v < 7; v++) {
            ctx.beginPath();
            ctx.moveTo(0, v * 75);
            ctx.bezierCurveTo(w * 0.35, v * 75 + 24, w * 0.65, v * 75 - 24, w, v * 75 + 14);
            ctx.stroke();
          }
        }
      },
      3,
      3
    );
  }
  if (materialName === "concrete") {
    return getWallTexture("concrete", "#b9b7b0");
  }
  // Hardwood planks (oak / walnut / pine)
  const palette = {
    oak: "#c39a6d",
    walnut: "#6a482d",
    pine: "#cfa978",
  };
  const base = palette[materialName] || "#c39a6d";
  return makeCanvasTexture(
    key,
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      const planks = 8;
      const pw = w / planks;
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = shadeHex(base, ((i * 23) % 20) - 10);
        ctx.fillRect(i * pw, 0, pw - 2, h);
        ctx.fillStyle = "rgba(35,22,12,0.2)";
        ctx.fillRect((i + 1) * pw - 2, 0, 2, h);
        // End seam
        const seamY = ((i * 157) % 380) + 60;
        ctx.fillRect(i * pw, seamY, pw, 2);
      }
    },
    3,
    3
  );
}

export function getGrassTexture() {
  return makeCanvasTexture(
    "ground_lawn",
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = "#5f7c51";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4000; i++) {
        const x = (i * 113) % w;
        const y = (i * 67) % h;
        ctx.fillStyle = i % 3 === 0 ? "rgba(130,165,98,0.22)" : "rgba(55,78,45,0.18)";
        ctx.fillRect(x, y, 3, 6);
      }
    },
    14,
    14
  );
}

export function getMarbleTexture() {
  return getFloorTexture("marble");
}

function shadeHex(hex, percent) {
  const num = parseInt(hex.replace("#", ""), 16);
  const r = Math.min(255, Math.max(0, (num >> 16) + percent));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0x00ff) + percent));
  const b = Math.min(255, Math.max(0, (num & 0x0000ff) + percent));
  return `rgb(${r},${g},${b})`;
}
