// In-app voice (owner: Kash): the VoiceOS flow without the VoiceOS app.
// Hold ⌥ Option (or click the mic), speak, and the app runs the same actions the VoiceOS MCP tools do
// (POST /api/project/agent -> backend/voice_agent.py), then answers out loud.
// Speech-to-text: the browser's SpeechRecognition; otherwise record and transcribe on the server
// (/api/voice/transcribe, ElevenLabs when a key is set); otherwise type.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, Mic, Square, Volume2, VolumeX, X } from "lucide-react";
import { CLIENT_ID, applyOps, lean } from "./voiceBridge.js";
import { useElapsed } from "./motion.js";
import "./voice.css";

const Recognition = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
const EXAMPLES = [
  "Load the demo",
  "300 builders on December 19, budget 9k",
  "Add 600 stickers and navy t-shirts",
  "Find suppliers",
  "Go with the one-stop shop",
];

function speak(text, muted) {
  if (muted || !text || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.length > 420 ? text.slice(0, text.lastIndexOf(".", 420) + 1) || text.slice(0, 420) : text);
  u.lang = "en-CA";
  u.rate = 1.05;
  window.speechSynthesis.speak(u);
}

export default function VoiceDock({ project, update, onLoadDemo }) {
  const [state, setState] = useState("idle"); // idle | listening | thinking
  const [heard, setHeard] = useState("");
  const [reply, setReply] = useState("");
  const [typing, setTyping] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [text, setText] = useState("");
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem("vf.voice.muted") === "1"; } catch { return false; } });
  const [mode, setMode] = useState(Recognition ? "browser" : "server"); // how we turn speech into text
  const rec = useRef(null);
  const media = useRef(null);
  const projectRef = useRef(project);
  projectRef.current = project;
  const holding = useRef(false);

  useEffect(() => { try { localStorage.setItem("vf.voice.muted", muted ? "1" : "0"); } catch { /* ignore */ } }, [muted]);

  // The reply is spoken; on screen it fades after a few seconds unless the user is reading it.
  const hover = useRef(false);
  useEffect(() => {
    if (!reply || state !== "idle") return undefined;
    const t = setTimeout(() => { if (!hover.current) { setHeard(""); setReply(""); } }, expanded ? 30000 : 9000);
    return () => clearTimeout(t);
  }, [reply, state, expanded]);

  const run = useCallback(async (utterance) => {
    const said = utterance.trim();
    if (!said) { setHeard(""); setReply("I didn't hear anything. Hold ⌥ Option the whole time you're speaking."); setState("idle"); return; }
    setHeard(said);
    setState("thinking");
    try {
      const r = await fetch("/api/project/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: said, project: lean(projectRef.current), client_id: CLIENT_ID }),
      });
      const out = await r.json();
      if (!r.ok) throw new Error(out.detail || "Voice service error");
      const ops = out.ops || [];
      if (ops.length) {
        update((prev) => applyOps(prev, ops));
        if (ops.some((o) => o.op === "load_demo")) onLoadDemo?.();
        const route = ops.filter((o) => o.op === "route").pop();
        if (route) window.location.hash = route.value;
      }
      setExpanded(false);
      setReply(out.reply);
      speak(out.reply, muted);
    } catch (e) {
      setReply(e.message === "Failed to fetch" ? "I can't reach the server right now." : e.message);
    } finally {
      setState("idle");
    }
  }, [update, onLoadDemo, muted]);

  // ---- browser speech recognition
  const startBrowser = useCallback(() => {
    const r = new Recognition();
    r.lang = "en-CA";
    r.interimResults = true;
    r.continuous = false;
    let final = "";
    r.onresult = (ev) => {
      let interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        if (ev.results[i].isFinal) final += ev.results[i][0].transcript;
        else interim += ev.results[i][0].transcript;
      }
      setHeard((final + " " + interim).trim());
    };
    r.onerror = (ev) => {
      if (ev.error === "not-allowed") setReply("Microphone access is blocked. Allow it in the address bar, or type instead.");
      else if (ev.error === "network" || ev.error === "service-not-allowed") { setMode("server"); setReply("Switching to server transcription. Try again."); }
      else if (ev.error !== "no-speech" && ev.error !== "aborted") setReply(`Voice input stopped (${ev.error}).`);
    };
    r.onend = () => { rec.current = null; if (final.trim()) run(final); else setState("idle"); };
    rec.current = r;
    window.speechSynthesis?.cancel();
    setHeard(""); setReply(""); setState("listening");
    r.start();
  }, [run]);

  // ---- record + server transcription (Firefox, Electron, or when the browser service is blocked)
  const startServer = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const chunks = [];
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        media.current = null;
        setState("thinking");
        const fd = new FormData();
        fd.append("audio", new Blob(chunks, { type: mr.mimeType || "audio/webm" }), "speech.webm");
        try {
          const r = await fetch("/api/voice/transcribe", { method: "POST", body: fd });
          const out = await r.json();
          if (!r.ok) throw new Error(out.detail || "Transcription isn't set up on this server.");
          run(out.text || "");
        } catch (e) {
          setReply(`${e.message} You can type instead.`);
          setTyping(true);
          setState("idle");
        }
      };
      media.current = mr;
      window.speechSynthesis?.cancel();
      setHeard(""); setReply(""); setState("listening");
      mr.start();
    } catch {
      setReply("Microphone access is blocked. Allow it in the address bar, or type instead.");
      setTyping(true);
    }
  }, [run]);

  const start = useCallback(() => {
    if (state !== "idle") return;
    if (mode === "browser" && Recognition) startBrowser();
    else if (navigator.mediaDevices?.getUserMedia && window.MediaRecorder) startServer();
    else { setTyping(true); setReply("Voice input isn't available in this browser. Type instead."); }
  }, [state, mode, startBrowser, startServer]);

  const stop = useCallback(() => {
    rec.current?.stop();
    if (media.current?.state === "recording") media.current.stop();
  }, []);

  // Hold ⌥ Option / Alt to talk, like VoiceOS's fn key.
  useEffect(() => {
    const down = (e) => {
      if (e.key !== "Alt" || e.repeat || holding.current) return;
      if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;
      holding.current = true;
      e.preventDefault();
      start();
    };
    const up = (e) => { if (e.key === "Alt" && holding.current) { holding.current = false; stop(); } };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [start, stop]);

  const submitTyped = (e) => {
    e.preventDefault();
    const t = text;
    setText("");
    run(t);
  };

  const listening = state === "listening";
  const elapsed = useElapsed(listening);
  const hint = listening ? "Listening… release to send" : state === "thinking" ? "Working on it" : "Hold ⌥ Option or click to talk";

  return (
    <div className={`vf-voice ${state}`} role="region" aria-label="Voice control">
      {(heard || reply) && (
        <div className="vf-voice-log" aria-live="polite" onMouseEnter={() => { hover.current = true; }} onMouseLeave={() => { hover.current = false; }}>
          <button type="button" className="vf-voice-close" aria-label="Hide" onClick={() => { setHeard(""); setReply(""); }}><X size={14} /></button>
          {heard && <p className="vf-voice-you"><span>You</span>{heard}</p>}
          {reply && (() => {
            // The full answer is spoken; on screen the first sentence is enough unless asked.
            const sentences = reply.split(/(?<=\.)\s+/);
            const short = sentences.slice(0, 2).join(" ");
            const long = reply.length > short.length + 2;
            return (
              <p className="vf-voice-it"><span>VoiceForge</span>{expanded || !long ? reply : short}
                {long && <button type="button" className="vf-voice-more" onClick={() => setExpanded((x) => !x)}>{expanded ? "Less" : "More"}</button>}
              </p>
            );
          })()}
        </div>
      )}
      <div className="vf-voice-bar">
        <button type="button" className="vf-voice-mic" aria-pressed={listening} aria-label={listening ? "Stop listening" : "Start talking"}
          onClick={() => (listening ? stop() : start())} disabled={state === "thinking"}>
          {listening ? <Square size={16} /> : <Mic size={18} />}
        </button>
        {typing ? (
          <form className="vf-voice-form" onSubmit={submitTyped}>
            <input className="vf-voice-in" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Type what you'd say…" aria-label="Type a voice command" />
          </form>
        ) : (
          <div className="vf-voice-hint">
            {listening ? (
              <span className="vf-voice-live">
                <span className="vf-voice-wave" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ "--i": i }} />)}</span>
                <span className="vf-voice-time">{String(Math.floor(elapsed / 60)).padStart(2, "0")}:{String(elapsed % 60).padStart(2, "0")}</span>
              </span>
            ) : null}
            <span className={state === "thinking" ? "vf-voice-dots" : undefined}>{hint}</span>
            {!heard && !reply && state === "idle" && <span className="vf-voice-eg">“{EXAMPLES[Math.floor(Date.now() / 8000) % EXAMPLES.length]}”</span>}
          </div>
        )}
        <button type="button" className="vf-voice-icon" onClick={() => setTyping((t) => !t)} aria-label={typing ? "Use the microphone" : "Type instead"} title={typing ? "Use the microphone" : "Type instead"}>
          <Keyboard size={16} />
        </button>
        <button type="button" className="vf-voice-icon" onClick={() => { setMuted((m) => !m); window.speechSynthesis?.cancel(); }} aria-pressed={muted} aria-label={muted ? "Unmute replies" : "Mute replies"} title={muted ? "Unmute replies" : "Mute replies"}>
          {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>
      </div>
    </div>
  );
}
