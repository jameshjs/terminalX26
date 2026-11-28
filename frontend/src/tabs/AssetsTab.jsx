// Tab: Assets. Owner: see IDEA.md (open work). Everything the flow has generated.
import React, { useState } from "react";
import { Button, Card, Empty, Segmented, downloadText, slug } from "../shell/ui.jsx";
import { STEPS } from "../shell/project.js";

const KINDS = [
  { id: "all", name: "All" },
  { id: "design", name: "Designs" },
  { id: "poster", name: "Posters" },
  { id: "message", name: "Messages" },
  { id: "logo", name: "Logos" },
];

export default function AssetsTab({ project, update, title }) {
  const [kind, setKind] = useState("all");
  // Logos from Brand imports show here too (main logo first), alongside what the flow generated.
  const logos = project.brand.imports
    .filter((i) => i.dataUrl && i.kind === "Logo")
    .sort((a, b) => Number(Boolean(b.primary)) - Number(Boolean(a.primary)))
    .map((i) => ({ id: `brand-${i.id}`, kind: "logo", title: i.name.replace(/\.[a-z0-9]+$/i, ""), step: "brand",
      image: i.dataUrl, fileName: i.name, createdAt: i.addedAt, fromBrand: true, primary: i.primary }));
  const assets = [...logos, ...project.assets].filter((a) => kind === "all" || a.kind === kind);
  const remove = (id) => update("assets", (list) => list.filter((a) => a.id !== id));
  const stepName = (id) => (id === "brand" ? "Brand imports" : STEPS.find((s) => s.id === id)?.title);

  const download = (a) => {
    if (a.image) {
      const link = document.createElement("a");
      link.href = a.image;
      link.download = a.fileName || `${slug(a.title)}.png`;
      link.click();
    } else if (a.svg) downloadText(`${slug(a.title)}.svg`, a.svg);
    else downloadText(`${slug(a.title)}.txt`, a.text || "", "text/plain");
  };

  return (
    <>
      <div className="vf-step-head">
        <p className="vf-step-count">Tab</p>
        <h1>{title}</h1>
        <p className="vf-step-blurb">Everything the flow has made: merch designs and their versions, posters, and approved supplier messages, plus your logos from Brand imports. Open, download or reuse any of them.</p>
      </div>

      <Segmented label="Filter assets" options={KINDS} value={kind} onChange={setKind} />

      {assets.length ? (
        <div className="vf-asset-grid vf-section">
          {assets.map((a) => (
            <Card key={a.id} className="vf-asset">
              <div className={`vf-asset-thumb ${a.kind}`}>
                {a.image ? <img src={a.image} alt={a.title} />
                  : a.svg ? <div className="vf-svg-thumb" dangerouslySetInnerHTML={{ __html: a.svg }} />
                  : <pre className="vf-draft vf-draft-sm">{a.text}</pre>}
              </div>
              <p className="vf-strong">{a.title}{a.primary && <span className="vf-ok"> · Main logo</span>}</p>
              <p className="vf-muted">
                From {stepName(a.step) || a.step}{a.createdAt ? ` · ${new Date(a.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}` : ""}
              </p>
              {a.credits?.length > 0 && <p className="vf-muted">Credits: {a.credits.join("; ")}</p>}
              <div className="vf-control-row">
                <Button variant="secondary" onClick={() => download(a)}>Download</Button>
                {a.fromBrand ? (
                  <a className="vf-btn vf-btn-plain" href="#/brand">Manage in Brand imports</a>
                ) : (
                  <>
                    <a className="vf-btn vf-btn-plain" href={`#/flow/${a.step}`}>Open step</a>
                    <Button variant="plain" onClick={() => remove(a.id)}>Delete</Button>
                  </>
                )}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Empty title={kind === "all" ? "Nothing saved yet" : `No ${KINDS.find((k) => k.id === kind).name.toLowerCase()} yet`}
          action={<a className="vf-btn vf-btn-primary" href="#/flow/design">Go to Design</a>}>
          Designs you save in step 3, posters from step 5 and messages you approve in step 4 appear here.
        </Empty>
      )}
    </>
  );
}
