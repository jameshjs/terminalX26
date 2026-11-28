import React, { useImperativeHandle } from "react";
import Embedded3DStage from "./Embedded3DStage.jsx";

const VIEWPORT_WIDTHS = {
  desktop: "min(980px, calc(100vw - 380px))",
  tablet: "680px",
  mobile: "385px",
};

const WebsiteStudio = React.forwardRef(function WebsiteStudio({ website, workspace }, ref) {
  const w = website || {};
  const isMobile = w.viewport === "mobile";

  const generateHTML = () => `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${w.brand || "VOICEFORGE"} — ${w.headline || ""}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: ${w.bg_color || "#0b0e14"}; color: ${w.text_color || "#f4f6fa"}; font-family: Inter, -apple-system, sans-serif; line-height: 1.5; }
    .container { max-width: 1120px; margin: 0 auto; padding: 28px 24px 80px; }
    nav { display: flex; justify-content: space-between; align-items: center; padding-bottom: 48px; }
    .brand { font-weight: 800; letter-spacing: 0.08em; }
    .links { display: flex; gap: 24px; opacity: 0.72; font-size: 14px; }
    .hero { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 40px; align-items: center; padding: 24px 0 64px; }
    .badge { display: inline-block; font-size: 11px; letter-spacing: 0.1em; padding: 6px 12px; border-radius: 99px; background: ${w.accent_color}22; color: ${w.accent_color}; font-weight: 700; margin-bottom: 16px; }
    h1 { font-size: clamp(34px, 5vw, 56px); line-height: 1.06; letter-spacing: -0.03em; margin-bottom: 18px; }
    p.sub { opacity: 0.75; font-size: 17px; margin-bottom: 28px; }
    .btn { display: inline-block; padding: 13px 24px; border-radius: 12px; font-weight: 600; text-decoration: none; margin-right: 12px; }
    .btn-primary { background: ${w.accent_color}; color: #111; }
    .btn-sec { border: 1px solid rgba(128,128,128,0.35); color: inherit; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 18px; margin-top: 24px; }
    .card { background: ${w.surface_color}; padding: 24px; border-radius: 16px; border: 1px solid rgba(128,128,128,0.16); }
    .card h3 { margin-bottom: 8px; font-size: 17px; }
    .card p { opacity: 0.72; font-size: 14px; }
  </style>
</head>
<body>
  <div class="container">
    <nav>
      <div class="brand">${w.brand || "FORMA"}</div>
      <div class="links">${(w.nav_links || []).map((l) => `<span>${l}</span>`).join("")}</div>
    </nav>
    <section class="hero">
      <div>
        <div class="badge">${w.badge || ""}</div>
        <h1>${w.headline || ""}</h1>
        <p class="sub">${w.subheadline || ""}</p>
        <a class="btn btn-primary" href="#pricing">${w.cta_primary || "Get Started"}</a>
        <a class="btn btn-sec" href="#features">${w.cta_secondary || "Learn More"}</a>
      </div>
      <div class="card" style="min-height:320px;display:grid;place-items:center;">
        ${w.hero_image_url ? `<img src="${w.hero_image_url}" style="width:100%;border-radius:12px" />` : `<div style="opacity:0.6">Interactive 3D Model (${w.hero_subject})</div>`}
      </div>
    </section>
    <section id="features" class="grid">
      ${(w.features || []).map((f) => `<div class="card"><h3>${f.title}</h3><p>${f.desc}</p></div>`).join("")}
    </section>
    <section id="pricing" class="grid" style="margin-top:40px">
      ${(w.pricing || []).map((t) => `<div class="card"><div class="badge">${t.tier}</div><h2 style="font-size:32px;margin-bottom:8px">${t.price}</h2><p>${t.perks}</p></div>`).join("")}
    </section>
  </div>
</body>
</html>`;

  useImperativeHandle(ref, () => ({
    exportHTML: () => {
      const url = URL.createObjectURL(new Blob([generateHTML()], { type: "text/html" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(w.brand || "site").toLowerCase().replace(/\s+/g, "-")}-landing.html`;
      a.click();
      URL.revokeObjectURL(url);
    },
    exportJSX: () => {
      const jsx = `export default function LandingPage() {\n  return (\n    <main style={{ background: "${w.bg_color}", color: "${w.text_color}", minHeight: "100vh", padding: "3rem" }}>\n      <header style={{ display: "flex", justifyContent: "space-between", marginBottom: "4rem" }}>\n        <strong>${w.brand}</strong>\n      </header>\n      <section>\n        <span style={{ color: "${w.accent_color}", fontWeight: 700 }}>${w.badge}</span>\n        <h1 style={{ fontSize: "3.2rem", margin: "1rem 0" }}>${w.headline}</h1>\n        <p style={{ maxWidth: 600, opacity: 0.78 }}>${w.subheadline}</p>\n      </section>\n    </main>\n  );\n}\n`;
      const url = URL.createObjectURL(new Blob([jsx], { type: "text/plain" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(w.brand || "LandingPage").replace(/[^A-Za-z0-9]/g, "")}.jsx`;
      a.click();
      URL.revokeObjectURL(url);
    },
  }));

  return (
    <div className="studio-stage-center website-stage-wrap">
      <div
        className="browser-frame"
        style={{
          width: VIEWPORT_WIDTHS[w.viewport] || VIEWPORT_WIDTHS.desktop,
          background: w.bg_color || "#0b0e14",
          color: w.text_color || "#f4f6fa",
        }}
      >
        {/* Browser Chrome Header */}
        <div className="browser-chrome">
          <div className="chrome-dots">
            <span style={{ background: "#ff5f56" }} />
            <span style={{ background: "#ffbd2e" }} />
            <span style={{ background: "#27c93f" }} />
          </div>
          <div className="chrome-url">
            https://{(w.brand || "forma").toLowerCase().replace(/[^a-z0-9]/g, "")}.voiceforge.design
          </div>
          <div style={{ fontSize: 10, color: "var(--muted)", textTransform: "uppercase" }}>{w.viewport || "desktop"}</div>
        </div>

        {/* Scrollable Live Website Canvas */}
        <div className="website-scroll">
          {/* Site Nav */}
          <nav className="ws-nav">
            <div className="ws-brand">{w.brand}</div>
            {!isMobile && (
              <div className="ws-links">
                {(w.nav_links || []).map((l) => (
                  <span key={l}>{l}</span>
                ))}
              </div>
            )}
            <span
              className="ws-nav-cta"
              style={{ background: w.accent_color, color: "#111318" }}
            >
              Reserve
            </span>
          </nav>

          {/* Hero Section */}
          <section
            className={`ws-hero ${w.hero_layout === "centered" || isMobile ? "centered" : ""}`}
          >
            <div className="ws-hero-copy">
              <span
                className="ws-badge"
                style={{
                  background: `${w.accent_color || "#e5a94c"}22`,
                  color: w.accent_color || "#e5a94c",
                  border: `1px solid ${w.accent_color || "#e5a94c"}44`,
                }}
              >
                {w.badge}
              </span>
              <h1 className="ws-h1" style={{ fontSize: isMobile ? 28 : 42 }}>
                {w.headline}
              </h1>
              <p className="ws-sub">{w.subheadline}</p>
              <div className="ws-cta-row">
                <button
                  className="ws-btn-primary"
                  style={{ background: w.accent_color, color: "#111318" }}
                >
                  {w.cta_primary}
                </button>
                <button className="ws-btn-secondary" style={{ color: w.text_color }}>
                  {w.cta_secondary}
                </button>
              </div>
            </div>

            {/* Live Interactive 3D Hero OR ElevenLabs Hero Image */}
            <div
              className="ws-hero-media"
              style={{ background: w.surface_color || "#141923" }}
            >
              {w.hero_image_url ? (
                <img src={w.hero_image_url} alt={w.headline} className="ws-hero-img" />
              ) : (
                <Embedded3DStage
                  subject={w.hero_subject === "poster" ? "hardware" : w.hero_subject || "hardware"}
                  workspace={workspace}
                />
              )}
              <div className="ws-hero-pill">LIVE 3D EMBED • DRAG TO ORBIT</div>
            </div>
          </section>

          {/* Bento Features Grid */}
          <section
            className="ws-bento"
            style={{ gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)" }}
          >
            {(w.features || []).map((f, i) => (
              <div key={i} className="ws-card" style={{ background: w.surface_color }}>
                <div className="ws-card-num" style={{ color: w.accent_color }}>
                  0{i + 1}
                </div>
                <h3>{f.title}</h3>
                <p>{f.desc}</p>
              </div>
            ))}
          </section>

          {/* Pricing Section */}
          <section
            className="ws-pricing"
            style={{ gridTemplateColumns: isMobile ? "1fr" : "repeat(2, 1fr)" }}
          >
            {(w.pricing || []).map((t, i) => (
              <div key={i} className="ws-card" style={{ background: w.surface_color }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: w.accent_color, textTransform: "uppercase" }}>
                  {t.tier}
                </div>
                <div style={{ fontSize: 28, fontWeight: 800, margin: "6px 0 8px" }}>{t.price}</div>
                <p>{t.perks}</p>
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
});

export default WebsiteStudio;
