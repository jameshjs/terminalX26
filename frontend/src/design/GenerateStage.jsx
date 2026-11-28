// The 3D view while a model is being made. A new model builds up as a wireframe; a rebuild
// keeps the current model in view with a scan sweeping over it, then transforms it into the
// changed model. Three steps and a clock show where the run is. Covers the viewer until done.
import React, { useEffect, useRef, useState } from "react";
import { createStage } from "./stage3d.js";
import { STEPS } from "./generate.js";
import "./generate.css";

const NAMES = [["Design", "Gemini"], ["Reference", "Image model"], ["Mesh", "Tripo"]];
const clock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

export default function GenerateStage({ run, previousUrl, onFinished }) {
  const frame = useRef(null), canvas = useRef(null), stage = useRef(null);
  const over = useRef(false);   // true once the model being rebuilt is on this stage
  const ending = useRef(false);
  const finished = useRef(onFinished);
  finished.current = onFinished;
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const css = getComputedStyle(frame.current);
    stage.current = createStage(frame.current, canvas.current, {
      accent: css.getPropertyValue("--accent").trim() || "#7c8cff",
      ghost: css.getPropertyValue("--muted").trim() || "#8f96b3",
    });
    let live = true;
    if (stage.current && previousUrl) {
      stage.current.load(previousUrl).then((shown) => { if (live && shown && !ending.current) { over.current = true; stage.current?.build(0, { over: true }); } });
    } else stage.current?.build(0);
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => { live = false; clearInterval(timer); stage.current?.dispose(); stage.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const step = run.step, done = run.done, doneUrl = run.url;
  useEffect(() => {
    if (!stage.current || ending.current) return undefined;
    if (!done) { stage.current.build(Math.max(0, Math.min(2, step)), { over: over.current }); return undefined; }
    // Finished: bring the new model in (a wipe from the old one for a rebuild), then hand back.
    ending.current = true;
    let timer = 0;
    const leave = () => { timer = setTimeout(() => finished.current?.(), 1700); };
    if (doneUrl) stage.current.load(doneUrl, { keepView: over.current, wipe: over.current }).then(leave); else leave();
    return () => clearTimeout(timer);
  }, [step, done, doneUrl]);

  const tripo = run.tripo;
  return (
    <div ref={frame} className="vfg" role="group" aria-label="3D model being made">
      <canvas ref={canvas} aria-hidden="true" />
      <div className="vfg-top">
        <div>
          <p className="vfg-tag"><span className="vfg-dot" aria-hidden="true" />{done ? "Ready" : run.edit ? "Rebuilding" : "Generating"}</p>
          {run.title && <p className="vfg-title">{run.title}</p>}
        </div>
        <p className="vfg-clock" aria-hidden="true">{clock((run.marks?.done || now) - run.started)}</p>
      </div>
      {run.image && step >= 2 && <img className="vfg-plate" src={run.image} alt="Reference image the model is built from" />}
      <div className="vfg-bottom">
        <p className="vfg-status" role="status" aria-live="polite">{run.label}</p>
        <ol className="vfg-track">
          {NAMES.map(([name, by], index) => {
            const state = done || index < step ? "done" : index === step ? "active" : "pending";
            const from = run.marks?.[STEPS[index]];
            const to = run.marks?.[STEPS[index + 1]] || run.marks?.done;
            let time = "";
            if (state === "done") time = from && to ? clock(to - from) : "Done";
            else if (state === "active" && index === 2 && tripo?.status === "running") time = `${Math.round(tripo.progress || 0)}%`;
            else if (state === "active" && from) time = clock(now - from);
            return (
              <li key={name} data-state={state}>
                <span className="vfg-n">{index + 1}</span>
                <span className="vfg-name">{name}<small>{by}</small></span>
                <span className="vfg-time">{time}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
