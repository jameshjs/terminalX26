import React, { useImperativeHandle, useRef } from "react";
import Embedded3DStage from "./Embedded3DStage.jsx";

const ASPECT_DIMS = {
  a2_portrait: { w: 460, h: 650, label: "A2 Portrait (420×594mm)" },
  square: { w: 560, h: 560, label: "Square 1:1 (Album / Print)" },
  story_9_16: { w: 370, h: 655, label: "9:16 Motion Story" },
  banner_16_9: { w: 720, h: 410, label: "16:9 Key Visual Banner" },
};

const PosterStudio = React.forwardRef(function PosterStudio({ poster, workspace }, ref) {
  const stage3dRef = useRef(null);
  const p = poster || {};
  const dims = ASPECT_DIMS[p.aspect] || ASPECT_DIMS.a2_portrait;

  useImperativeHandle(ref, () => ({
    exportPNG: () => {
      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = dims.w * scale;
      canvas.height = dims.h * scale;
      const ctx = canvas.getContext("2d");
      ctx.scale(scale, scale);

      // Background
      ctx.fillStyle = p.bg_color || "#ebe5d9";
      ctx.fillRect(0, 0, dims.w, dims.h);

      // Subtle Swiss Grid
      if (p.show_grid) {
        ctx.strokeStyle = "rgba(128,128,128,0.16)";
        ctx.lineWidth = 1;
        for (let x = 28; x < dims.w; x += dims.w / 6) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, dims.h);
          ctx.stroke();
        }
      }

      // Accent Stripe
      ctx.fillStyle = p.accent_color || "#e05a2b";
      ctx.fillRect(28, 26, dims.w - 56, 7);

      // Kicker & Headline
      ctx.fillStyle = p.text_color || "#14161a";
      ctx.font = "600 11px Inter, sans-serif";
      ctx.fillText((p.kicker || "VOICEFORGE EDITION").toUpperCase(), 28, 54);
      ctx.font = "800 44px Inter, sans-serif";
      ctx.fillText((p.headline || "FORMA 01").toUpperCase(), 28, 102, dims.w - 56);
      ctx.font = "500 12px Inter, sans-serif";
      ctx.fillText((p.subheadline || "").toUpperCase(), 28, 126, dims.w - 56);

      // Composite live 3D render snapshot in center
      const finishDownload = () => {
        ctx.fillStyle = p.text_color || "#14161a";
        ctx.font = "600 10px JetBrains Mono, monospace";
        ctx.fillText(p.footer_left || "VOICEFORGE STUDIO", 28, dims.h - 24);
        const rightText = p.footer_right || dims.label;
        const m = ctx.measureText(rightText);
        ctx.fillText(rightText, dims.w - 28 - m.width, dims.h - 24);

        const a = document.createElement("a");
        a.href = canvas.toDataURL("image/png");
        a.download = `${(p.headline || "poster").toLowerCase().replace(/\s+/g, "-")}.png`;
        a.click();
      };

      const dataUrl = p.mode_3d ? stage3dRef.current?.captureDataURL() : null;
      if (dataUrl) {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 28, 145, dims.w - 56, dims.h - 210);
          finishDownload();
        };
        img.src = dataUrl;
      } else {
        finishDownload();
      }
    },
    exportSVG: () => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${dims.w}" height="${dims.h}" viewBox="0 0 ${dims.w} ${dims.h}">
  <rect width="100%" height="100%" fill="${p.bg_color || "#ebe5d9"}" />
  <rect x="28" y="26" width="${dims.w - 56}" height="8" fill="${p.accent_color || "#e05a2b"}" />
  <text x="28" y="56" font-family="Inter, sans-serif" font-size="11" font-weight="600" fill="${p.text_color || "#14161a"}">${escapeXml(p.kicker || "")}</text>
  <text x="28" y="106" font-family="Inter, sans-serif" font-size="44" font-weight="800" fill="${p.text_color || "#14161a"}">${escapeXml(p.headline || "FORMA 01")}</text>
  <text x="28" y="130" font-family="Inter, sans-serif" font-size="12" font-weight="500" fill="${p.text_color || "#14161a"}">${escapeXml(p.subheadline || "")}</text>
  <circle cx="${dims.w / 2}" cy="${dims.h / 2 + 24}" r="${Math.min(dims.w, dims.h) * 0.24}" fill="${p.accent_color || "#e05a2b"}" opacity="0.22" />
  <text x="28" y="${dims.h - 24}" font-family="monospace" font-size="10" fill="${p.text_color || "#14161a"}">${escapeXml(p.footer_left || "VOICEFORGE STUDIO")}</text>
  <text x="${dims.w - 28}" y="${dims.h - 24}" text-anchor="end" font-family="monospace" font-size="10" fill="${p.text_color || "#14161a"}">${escapeXml(p.footer_right || "")}</text>
</svg>`;
      const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(p.headline || "poster").toLowerCase().replace(/\s+/g, "-")}.svg`;
      a.click();
      URL.revokeObjectURL(url);
    },
  }));

  return (
    <div className="studio-stage-center">
      <div
        className={`poster-sheet ${p.template || "swiss_brutalist"}`}
        style={{
          width: dims.w,
          height: dims.h,
          background: p.bg_color || "#ebe5d9",
          color: p.text_color || "#14161a",
        }}
      >
        {/* Optional Swiss Layout Grid Overlay */}
        {p.show_grid && <div className="poster-grid-overlay" />}
        {p.grain && <div className="poster-grain-overlay" />}

        {/* Optional ElevenLabs Generated Hero Backdrop */}
        {p.image_url && (
          <img
            src={p.image_url}
            alt={p.headline}
            className="poster-bg-image"
            style={{ opacity: p.mode_3d ? 0.42 : 0.85 }}
          />
        )}

        {/* Top Accent Bar */}
        <div className="poster-accent-bar" style={{ background: p.accent_color || "#e05a2b" }} />

        {/* Typography Header */}
        <div className="poster-header">
          <div className="poster-kicker">{p.kicker}</div>
          <h1 className="poster-headline">{p.headline}</h1>
          <div className="poster-subheadline">{p.subheadline}</div>
        </div>

        {/* Center Visual Stage: Live Interactive 3D Model OR Pure 2D Geometric Graphic */}
        <div className="poster-visual-area">
          {p.mode_3d ? (
            <Embedded3DStage ref={stage3dRef} subject={p.subject_source || "hardware"} workspace={workspace} />
          ) : (
            <div className="poster-2d-graphic">
              <div
                className="poster-geo-circle"
                style={{ background: p.accent_color || "#e05a2b" }}
              />
              <div
                className="poster-geo-ring"
                style={{ borderColor: p.text_color || "#14161a" }}
              />
            </div>
          )}
        </div>

        {/* Footer Registration Metadata */}
        <div className="poster-footer">
          <span>{p.footer_left}</span>
          <span>{p.footer_right}</span>
        </div>
      </div>
    </div>
  );
});

function escapeXml(str) {
  return String(str).replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]));
}

export default PosterStudio;
