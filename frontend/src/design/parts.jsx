// Small pieces shared by the artwork and 3D panels of the Design step.
import React from "react";
import { Button } from "../shell/ui.jsx";

/** All operations of a list of quick changes, in order. */
export const flatOps = (changes) => (changes || []).flatMap((c) => c.ops || []);

export function Status({ status, busy }) {
  if (!status.text) return null;
  return <p className={`vfd-status ${status.problem ? "problem" : ""}`} role="status" aria-live="polite">{busy && <span className="vfd-dot" aria-hidden="true" />}{status.text}</p>;
}

/** The quick changes applied so far, with Undo last and Reset. */
export function ChangeList({ changes, busy, onChange, note }) {
  if (!changes?.length) return null;
  return (
    <div className="vf-control">
      <span className="vf-label">Quick changes</span>
      <ol className="vfd-changes">{changes.map((c, i) => <li key={i}>{c.summary}</li>)}</ol>
      <div className="vf-control-row">
        <Button variant="plain" disabled={busy} onClick={() => onChange(changes.slice(0, -1))}>Undo last</Button>
        <Button variant="plain" disabled={busy} onClick={() => onChange([])}>Reset</Button>
      </div>
      {note && <p className="vf-hint">{note}</p>}
    </div>
  );
}
