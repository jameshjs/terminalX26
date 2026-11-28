// Small shared UI pieces for the new layout.
import React from "react";

export function Card({ title, aside, children, className = "" }) {
  return (
    <section className={`vf-card ${className}`}>
      {(title || aside) && (
        <div className="vf-card-head">
          {title && <h3>{title}</h3>}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="vf-field">
      <span className="vf-label">{label}</span>
      {children}
      {hint && <span className="vf-hint">{hint}</span>}
    </label>
  );
}

export function Button({ variant = "secondary", className = "", ...props }) {
  return <button type="button" className={`vf-btn vf-btn-${variant} ${className}`} {...props} />;
}

export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="vf-seg" role="group" aria-label={label}>
      {options.map((o) => {
        const id = typeof o === "string" ? o : o.id;
        const text = typeof o === "string" ? o : o.name;
        return (
          <button key={id} type="button" className={value === id ? "on" : ""} aria-pressed={value === id} onClick={() => onChange(id)}>
            {text}
          </button>
        );
      })}
    </div>
  );
}

export function Empty({ title, children, action }) {
  return (
    <div className="vf-empty">
      <p className="vf-empty-title">{title}</p>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Note({ children }) {
  return <p className="vf-note">{children}</p>;
}

export function go(hash) {
  window.location.hash = hash;
}

export function downloadText(filename, text, type = "image/svg+xml") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slug(s) {
  return (s || "voiceforge").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "voiceforge";
}
