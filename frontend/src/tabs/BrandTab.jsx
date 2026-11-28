// Tab: Brand imports. Owner: see IDEA.md (open work). Logo, art and designs the flow builds on.
import React, { useState } from "react";
import { Button, Card, Empty, Note } from "../shell/ui.jsx";
import { importBrandFile } from "../shell/colors.js";

export default function BrandTab({ project, update, title }) {
  const { imports, colors } = project.brand;
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);

  const addFiles = async (files) => {
    setBusy(true);
    for (const f of files) await importBrandFile(f, update, { primary: !imports.length && f.type.startsWith("image/") });
    setBusy(false);
  };

  const setPrimary = (id) => update("brand", (b) => ({ ...b, imports: b.imports.map((i) => ({ ...i, primary: i.id === id })) }));
  const setKind = (id, kind) => update("brand", (b) => ({ ...b, imports: b.imports.map((i) => (i.id === id ? { ...i, kind } : i)) }));
  const remove = (id) => update("brand", (b) => ({ ...b, imports: b.imports.filter((i) => i.id !== id) }));
  const useColours = (c) => update("brand", { colors: c });
  const setColour = (i, hex) => update("brand", (b) => ({ ...b, colors: b.colors.map((c, j) => (j === i ? hex : c)) }));
  const removeColour = (i) => update("brand", (b) => ({ ...b, colors: b.colors.filter((_, j) => j !== i) }));
  const addColour = () => update("brand", (b) => ({ ...b, colors: [...b.colors, "#888888"] }));

  return (
    <>
      <div className="vf-step-head">
        <p className="vf-step-count">Tab</p>
        <h1>{title}</h1>
        <p className="vf-step-blurb">Import your organisation's logo, art and existing designs. The main flow builds on these: ideas use the colours, Design places the logo, and posters use the art.</p>
      </div>

      <label
        className={`vf-drop ${over ? "over" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); addFiles([...e.dataTransfer.files]); }}
      >
        <span className="vf-strong">{busy ? "Reading files…" : "Drop files here, or click to choose"}</span>
        <span className="vf-muted">PNG, JPG, SVG or PDF</span>
        <input type="file" multiple accept="image/png,image/jpeg,image/svg+xml,image/webp,application/pdf" hidden onChange={(e) => { addFiles([...e.target.files]); e.target.value = ""; }} />
      </label>

      <Card title="Brand colours" aside={<Button variant="plain" onClick={addColour}>Add colour</Button>}>
        {colors.length ? (
          <div className="vf-colour-row">
            {colors.map((c, i) => (
              <div key={i} className="vf-colour">
                <input type="color" value={c} onChange={(e) => setColour(i, e.target.value)} aria-label={`Brand colour ${i + 1}`} />
                <code>{c}</code>
                <Button variant="plain" onClick={() => removeColour(i)} aria-label={`Remove ${c}`}>Remove</Button>
              </div>
            ))}
          </div>
        ) : (
          <Note>No colours yet. They are picked out of the first logo you import, or you can add them by hand.</Note>
        )}
      </Card>

      <section className="vf-section">
        <h2 className="vf-section-title">Files ({imports.length})</h2>
        {imports.length ? (
          <div className="vf-asset-grid">
            {imports.map((i) => (
              <Card key={i.id} className="vf-asset">
                <div className="vf-asset-thumb">{i.dataUrl ? <img src={i.dataUrl} alt={i.name} /> : <span className="vf-muted">{i.type}</span>}</div>
                <p className="vf-strong vf-ellipsis" title={i.name}>{i.name}</p>
                <select value={i.kind} onChange={(e) => setKind(i.id, e.target.value)} aria-label="File type">
                  {["Logo", "Art", "Design file"].map((k) => <option key={k}>{k}</option>)}
                </select>
                {i.colors.length > 0 && (
                  <div className="vf-swatches">{i.colors.map((c) => <span key={c} className="vf-swatch" style={{ background: c }} title={c} />)}</div>
                )}
                <div className="vf-control-row">
                  {i.dataUrl && (i.primary ? <span className="vf-ok">Main logo</span>
                    : <Button variant="plain" onClick={() => setPrimary(i.id)}>Use as main logo</Button>)}
                  {i.colors.length > 0 && <Button variant="plain" onClick={() => useColours(i.colors)}>Use colours</Button>}
                  <Button variant="plain" onClick={() => remove(i.id)}>Remove</Button>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Empty title="Nothing imported yet">Start with your logo. You can add art and past designs too.</Empty>
        )}
      </section>
    </>
  );
}
