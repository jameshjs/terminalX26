// VoiceOS bridge for the main flow (owner: Kash). Two jobs:
//  1. Send a copy of the Event Project to the backend so voice tools can read it
//     (PUT /api/project/snapshot, without logo images or assets).
//  2. Apply edits that VoiceOS makes ({"type": "project_ops"} on /ws) to the real project,
//     and show a short "VoiceOS: ..." banner. See backend/event_plan.py for the op format.
import { useEffect, useRef } from "react";
import { demoProject } from "./project.js";

// One id per browser tab, so the voice dock can tell its own broadcasts apart.
export const CLIENT_ID = Math.random().toString(36).slice(2, 10);

export function lean(project) {
  const { brand, assets, venue, ...rest } = project; // big or irrelevant for voice
  const suppliers = { ...rest.suppliers };
  delete suppliers.plan;
  return { ...rest, suppliers };
}

function setIn(obj, [key, ...rest], fn) {
  const cur = obj?.[key];
  if (!rest.length) return { ...obj, [key]: fn(cur) };
  return { ...obj, [key]: setIn(cur && typeof cur === "object" ? cur : {}, rest, fn) };
}

export function applyOps(project, ops) {
  let p = project;
  for (const o of ops) {
    if (o.op === "load_demo") p = demoProject(); // the logo import runs separately (onLoadDemo)
    else if (o.op === "set") p = setIn(p, o.path, () => o.value);
    else if (o.op === "add") p = setIn(p, o.path, (a = []) => (a.includes(o.value) ? a : [...a, o.value]));
    else if (o.op === "remove") p = setIn(p, o.path, (a = []) => a.filter((v) => v !== o.value));
  }
  return p;
}

function banner(message) {
  let el = document.getElementById("vf-voice-banner");
  if (!el) {
    el = document.createElement("div");
    el.id = "vf-voice-banner";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    Object.assign(el.style, {
      position: "fixed", left: "50%", bottom: "24px", transform: "translateX(-50%)", zIndex: 50,
      maxWidth: "min(560px, calc(100vw - 32px))", padding: "10px 16px", borderRadius: "10px",
      font: "500 14px/1.45 Inter, ui-sans-serif, system-ui, sans-serif", color: "#f2f2ef",
      background: "#15171a", boxShadow: "0 10px 30px rgba(0,0,0,.35)", transition: "opacity .2s",
    });
    document.body.appendChild(el);
  }
  const first = String(message).split(/(?<=\.)\s/)[0]; // VoiceOS reads the rest aloud
  el.textContent = "VoiceOS · " + (first.length > 150 ? first.slice(0, 147) + "…" : first);
  el.style.opacity = "1";
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.style.opacity = "0"; }, 5000);
}

export function useVoiceBridge(project, update, onLoadDemo) {
  const timer = useRef(null);
  const onLoadDemoRef = useRef(onLoadDemo);
  onLoadDemoRef.current = onLoadDemo;

  // 1. keep the backend's copy current (debounced)
  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      fetch("/api/project/snapshot", { method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project: lean(project) }) }).catch(() => {});
    }, 250);
  }, [project]);

  // 2. follow VoiceOS
  useEffect(() => {
    let ws, retry, delay = 1000, closed = false;
    const connect = () => {
      ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
      ws.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.type !== "project_ops") return;
        const ops = msg.ops || [];
        if (msg.client_id && msg.client_id === CLIENT_ID) return; // our own voice dock already applied these
        update((prev) => applyOps(prev, ops));
        if (ops.some((o) => o.op === "load_demo")) onLoadDemoRef.current?.();
        const route = ops.filter((o) => o.op === "route").pop();
        if (route) window.location.hash = route.value;
        if (msg.message) banner(msg.message);
      };
      ws.onopen = () => { delay = 1000; };
      ws.onclose = () => { if (!closed) retry = setTimeout(connect, (delay = Math.min(delay * 2, 15000))); };
    };
    connect();
    return () => { closed = true; clearTimeout(retry); ws?.close(); };
  }, [update]);
}
