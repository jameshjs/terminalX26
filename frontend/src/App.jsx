import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Box,
  Car,
  Compass,
  Copy,
  Cpu,
  Download,
  Eye,
  Globe,
  Home,
  Image as ImageIcon,
  Layers,
  Mic,
  MicOff,
  Monitor,
  Moon,
  Move,
  Plus,
  Send,
  Settings,
  Smartphone,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Tablet,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import SceneViewport from "./three/SceneViewport.jsx";
import HardwareViewport from "./studios/HardwareViewport.jsx";
import AutomotiveViewport from "./studios/AutomotiveViewport.jsx";
import PosterStudio from "./studios/PosterStudio.jsx";
import WebsiteStudio from "./studios/WebsiteStudio.jsx";

const STUDIOS = [
  { id: "architecture", label: "Houses", icon: Home },
  { id: "hardware", label: "Hardware", icon: Cpu },
  { id: "automotive", label: "Cars", icon: Car },
  { id: "poster", label: "2D/3D Posters", icon: ImageIcon },
  { id: "website", label: "Websites", icon: Globe },
];

const HOUSE_PRESETS = [
  { id: "modern_villa", name: "Modern Villa", sub: "2-story • glass & stucco" },
  { id: "cozy_cabin", name: "Timber Cabin", sub: "Gable roof • cedar & hearth" },
  { id: "glass_pavilion", name: "Glass Pavilion", sub: "Minimalist • travertine" },
  { id: "colonial_home", name: "Brick Colonial", sub: "2-story • classic hip roof" },
  { id: "studio_loft", name: "Studio Loft", sub: "Shed roof • open plan" },
  { id: "empty_plot", name: "Empty Plot", sub: "Build from scratch" },
];

const HARDWARE_PRESETS = [
  { id: "ai_recorder", name: "AI Field Recorder", sub: "Aluminum • OLED & dial" },
  { id: "smart_speaker", name: "Acoustic Pod", sub: "Matte ceramic • LED halo" },
  { id: "wearable_watch", name: "Spatial Watch", sub: "Brushed titanium • OLED" },
  { id: "camera_module", name: "Pocket Cinema", sub: "Matte black • prime lens" },
  { id: "drone_controller", name: "Aero Controller", sub: "Carbon fiber • twin sticks" },
];

const HARDWARE_FINISHES = [
  { id: "anodized_aluminum", label: "Aluminum", hex: "#cfd4dc" },
  { id: "brushed_titanium", label: "Titanium", hex: "#9ca3af" },
  { id: "matte_ceramic", label: "Ceramic", hex: "#ebe6dd" },
  { id: "carbon_fiber", label: "Carbon", hex: "#282c33" },
  { id: "translucent_poly", label: "Translucent", hex: "#7b8fa6" },
  { id: "matte_black", label: "Stealth", hex: "#21242a" },
];

const CAR_PRESETS = [
  { id: "ev_coupe", name: "Solstice GT Coupe", sub: "Aero EV • metallic clearcoat" },
  { id: "hypercar", name: "Apex Hypercar", sub: "Ultra-low • forged rims" },
  { id: "offroad_suv", name: "Terra 4x4 EV", sub: "High stance • matte olive" },
  { id: "cyber_truck", name: "Monolith Pickup", sub: "Wedge • brushed alloy" },
];

const CAR_COLORS = ["#1e4b45", "#d94f2b", "#22262e", "#e9e6df", "#25426b", "#6a735c", "#8f242c", "#c3c9d1"];

const POSTER_TEMPLATES = [
  { id: "swiss_brutalist", name: "Swiss Brutalist", sub: "Warm paper • stark grid" },
  { id: "neo_chrome", name: "Neo-Chrome Dark", sub: "Obsidian • cyan accent" },
  { id: "bauhaus_editorial", name: "Bauhaus Exhibition", sub: "Square • warm gold" },
  { id: "risograph_bold", name: "Risograph Motion", sub: "9:16 story • neon pink" },
];

const WEBSITE_TEMPLATES = [
  { id: "hardware_launch", name: "Hardware Launch", sub: "Dark • 3D hero + specs" },
  { id: "automotive_reveal", name: "Vehicle Reveal", sub: "Sleek EV configurator" },
  { id: "architecture_studio", name: "Architecture Firm", sub: "Warm editorial light" },
  { id: "creative_agency", name: "Creative Studio", sub: "Bold centered flagship" },
];

const WALL_SWATCHES = [
  { id: "stucco", label: "Stucco", hex: "#f2ede4" },
  { id: "brick", label: "Brick", hex: "#9e4b3a" },
  { id: "cedar", label: "Cedar", hex: "#9c6239" },
  { id: "concrete", label: "Concrete", hex: "#bcbab4" },
  { id: "stone", label: "Stone", hex: "#8e8b82" },
];

const CATALOG_GROUPS = [
  {
    title: "Interior Architecture",
    items: [
      { type: "fireplace", name: "Fireplace", room: "living_room" },
      { type: "kitchen_island", name: "Kitchen Island", room: "kitchen" },
      { type: "kitchen_counters", name: "Kitchen Counters", room: "kitchen" },
      { type: "staircase", name: "Staircase", room: "living_room" },
      { type: "interior_wall", name: "Partition Wall", room: "living_room" },
      { type: "bathtub", name: "Soaking Tub", room: "bathroom" },
    ],
  },
  {
    title: "Furniture & Decor",
    items: [
      { type: "sectional_sofa", name: "Sectional Sofa", room: "living_room" },
      { type: "armchair", name: "Lounge Chair", room: "living_room" },
      { type: "dining_table", name: "Dining Table", room: "dining_room" },
      { type: "bed", name: "Platform Bed", room: "bedroom" },
      { type: "desk", name: "Architect Desk", room: "office" },
      { type: "piano", name: "Grand Piano", room: "living_room" },
      { type: "chandelier", name: "Chandelier", room: "dining_room" },
      { type: "indoor_plant", name: "Indoor Plant", room: "living_room" },
    ],
  },
  {
    title: "Exterior",
    items: [
      { type: "pool", name: "Infinity Pool", room: "exterior" },
      { type: "tree", name: "Garden Tree", room: "exterior" },
      { type: "car", name: "Electric Coupe", room: "exterior" },
      { type: "fountain", name: "Stone Fountain", room: "exterior" },
    ],
  },
];

const PROMPTS_BY_STUDIO = {
  architecture: [
    "Open cutaway view to see inside",
    "Add a fireplace to the living room",
    "Build a cozy timber cabin",
    "Switch to hardware studio and design an aluminum AI recorder",
    "Switch to car studio and design a crimson hypercar",
    "Generate a 3D mesh of a sculptural walnut armchair",
  ],
  hardware: [
    "Explode the assembly view",
    "Switch finish to translucent polycarbonate with gold dial",
    "Design a pocket cinema camera in matte black",
    "Send this hardware to poster studio",
    "Build a website for this hardware",
    "Place this hardware inside my house",
  ],
  automotive: [
    "Design an apex hypercar in crimson clearcoat",
    "Make it wider and drop the ride height",
    "Switch environment to desert sun",
    "Send this car to poster studio",
    "Build a launch website for this car",
    "Park this car outside my house",
  ],
  poster: [
    "Switch to neo chrome dark poster",
    "Change headline to VOICEFORGE 2026",
    "Switch to 9:16 vertical story",
    "Switch subject to automotive",
    "Generate an ElevenLabs futuristic chrome backdrop image",
    "Build a website from this poster",
  ],
  website: [
    "Switch to light mode",
    "Preview mobile view",
    "Change accent color to emerald",
    "Switch to automotive reveal website",
    "Generate a hero image with ElevenLabs",
    "Switch back to architecture studio",
  ],
};

const OBJECT_COLORS = [
  "#f2ede4",
  "#4a5f58",
  "#b46a44",
  "#6e4c30",
  "#286e56",
  "#253959",
  "#cfa144",
  "#8f242c",
  "#33373d",
];

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || `HTTP ${res.status}`);
  }
  return res.json();
}

export default function App() {
  const archRef = useRef(null);
  const hwRef = useRef(null);
  const carRef = useRef(null);
  const posterRef = useRef(null);
  const webRef = useRef(null);
  const recognitionRef = useRef(null);
  const fileInputRef = useRef(null);

  const [workspace, setWorkspace] = useState(null);
  const [providers, setProviders] = useState({});
  const [wsConnected, setWsConnected] = useState(false);
  const [activeTab, setActiveTab] = useState("studio"); // studio | ai | vault
  const [selectedId, setSelectedId] = useState(null);
  const [dragMode, setDragMode] = useState(false);
  const [toast, setToast] = useState("");
  const [voiceInput, setVoiceInput] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // AI Lab state
  const [aiPrompt, setAiPrompt] = useState("");
  const [meshRoom, setMeshRoom] = useState("living_room");
  const [meshProvider, setMeshProvider] = useState("auto");
  const [submittingAi, setSubmittingAi] = useState(false);

  const [keyForm, setKeyForm] = useState({
    GOOGLE_VERTEX_API_KEY: "",
    GOOGLE_VERTEX_MODEL: "gemini-2.5-flash",
    GOOGLE_VERTEX_PROJECT_ID: "",
    GOOGLE_VERTEX_LOCATION: "us-central1",
    ELEVENLABS_API_KEY: "",
    ELEVENLABS_IMAGE_MODEL: "gemini-3.1-flash-image",
    MESHY_API_KEY: "",
    TRIPO_API_KEY: "",
    FAL_KEY: "",
    FAL_3D_MODEL: "fal-ai/trellis-2",
    MESH_PROVIDER: "auto",
  });
  const [copiedMcp, setCopiedMcp] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    clearTimeout(window.__vfToastTimer);
    window.__vfToastTimer = setTimeout(() => setToast(""), 4800);
  };

  const speakFeedback = async (text) => {
    if (!voiceFeedback || !text) return;
    if (providers.elevenlabs_configured) {
      try {
        const resp = await fetch("/api/voice/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
        if (resp.ok) {
          const blob = await resp.blob();
          new Audio(URL.createObjectURL(blob)).play().catch(() => {});
          return;
        }
      } catch {
        // fallback to Web Speech
      }
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.06;
      window.speechSynthesis.speak(u);
    }
  };

  useEffect(() => {
    api("/api/workspace")
      .then((data) => {
        setWorkspace(data.workspace);
        setProviders(data.providers || {});
      })
      .catch((err) => showToast(`Backend offline: ${err.message}`));

    let ws = null;
    let reconnectTimer = null;
    const connect = () => {
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => {
        setWsConnected(false);
        reconnectTimer = setTimeout(connect, 2000);
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.workspace) setWorkspace(msg.workspace);
          if (msg.providers) setProviders(msg.providers);
          if (msg.type === "scene_update" && msg.message && !msg.message.startsWith("Connected")) {
            showToast(msg.message);
          }
          if (msg.type === "job_progress" && msg.job?.note) {
            showToast(msg.job.note);
          }
        } catch {
          // ignore
        }
      };
    };
    connect();
    return () => {
      clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, []);

  const activeStudio = workspace?.active_studio || "architecture";
  const sceneData = workspace?.architecture || null;
  const house = sceneData?.house || {};
  const hardware = workspace?.hardware || {};
  const automotive = workspace?.automotive || {};
  const poster = workspace?.poster || {};
  const website = workspace?.website || {};
  const vault = workspace?.vault || [];

  const toggleListening = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      showToast("Browser SpeechRecognition unavailable — type commands or use VoiceOS MCP!");
      return;
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const rec = new SR();
    rec.lang = "en-US";
    rec.interimResults = true;
    rec.onstart = () => {
      setListening(true);
      showToast(`Listening (${activeStudio} studio)... speak any command`);
    };
    rec.onresult = (ev) => {
      let transcript = "";
      let isFinal = false;
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        transcript += ev.results[i][0].transcript;
        if (ev.results[i].isFinal) isFinal = true;
      }
      setVoiceInput(transcript);
      if (isFinal && transcript.trim()) runVoiceCommand(transcript.trim());
    };
    rec.onerror = (ev) => {
      setListening(false);
      showToast(`Mic error: ${ev.error}`);
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    rec.start();
  };

  const runVoiceCommand = async (cmdText) => {
    const clean = (cmdText ?? voiceInput).trim();
    if (!clean) return;
    setVoiceInput("");
    try {
      const res = await api("/api/voice/command", {
        method: "POST",
        body: JSON.stringify({ command: clean, source: "voice", mesh_provider: meshProvider }),
      });
      if (res.workspace) setWorkspace(res.workspace);
      showToast(res.message || "Applied.");
      speakFeedback(res.message);
    } catch (err) {
      showToast(`Command failed: ${err.message}`);
    }
  };

  const switchStudio = async (studio) => {
    const res = await api("/api/studio/switch", {
      method: "POST",
      body: JSON.stringify({ studio, source: "ui" }),
    });
    setWorkspace(res.workspace);
    setSelectedId(null);
  };

  const sendToStudio = async (target_studio) => {
    const res = await api("/api/studio/transfer", {
      method: "POST",
      body: JSON.stringify({ target_studio, from_studio: activeStudio, source: "ui" }),
    });
    setWorkspace(res.workspace);
    showToast(res.message);
  };

  // Per-studio patch helpers
  const buildPresetHouse = async (style) => {
    const res = await api("/api/house/build", { method: "POST", body: JSON.stringify({ style, source: "ui" }) });
    setWorkspace(res.workspace);
    setSelectedId(null);
    showToast(res.message);
  };

  const patchHouse = async (patch) => {
    const res = await api("/api/house", { method: "PATCH", body: JSON.stringify({ ...patch, source: "ui" }) });
    setWorkspace(res.workspace);
  };

  const addRoom = async (room_type, floor = 1) => {
    const res = await api("/api/rooms", { method: "POST", body: JSON.stringify({ room_type, floor, source: "ui" }) });
    setWorkspace(res.workspace);
    showToast(res.message);
  };

  const addCatalogItem = async (item) => {
    const res = await api("/api/objects", {
      method: "POST",
      body: JSON.stringify({ name: item.name, mesh_type: item.type, room: item.room, source: "ui" }),
    });
    setWorkspace(res.workspace);
    if (res.object) setSelectedId(res.object.id);
    showToast(res.message);
  };

  const updateHardware = async (patch = {}, preset = null) => {
    const res = await api("/api/hardware", { method: "POST", body: JSON.stringify({ preset, patch, source: "ui" }) });
    setWorkspace(res.workspace);
  };

  const updateAutomotive = async (patch = {}, preset = null) => {
    const res = await api("/api/automotive", { method: "POST", body: JSON.stringify({ preset, patch, source: "ui" }) });
    setWorkspace(res.workspace);
  };

  const updatePoster = async (patch = {}, template = null) => {
    const res = await api("/api/poster", { method: "POST", body: JSON.stringify({ template, patch, source: "ui" }) });
    setWorkspace(res.workspace);
  };

  const updateWebsite = async (patch = {}, template = null) => {
    const res = await api("/api/website", { method: "POST", body: JSON.stringify({ template, patch, source: "ui" }) });
    setWorkspace(res.workspace);
  };

  const runAiGeneration = async (e) => {
    e?.preventDefault();
    if (!aiPrompt.trim()) return;
    setSubmittingAi(true);
    try {
      const res =
        activeStudio === "architecture"
          ? await api("/api/pipeline/generate-object", {
              method: "POST",
              body: JSON.stringify({
                prompt: aiPrompt.trim(),
                room: meshRoom,
                mesh_provider: meshProvider,
                source: "ui",
              }),
            })
          : await api("/api/pipeline/generate-asset", {
              method: "POST",
              body: JSON.stringify({
                prompt: aiPrompt.trim(),
                target_studio: activeStudio,
                mode: activeStudio === "poster" || activeStudio === "website" ? "image" : "mesh",
                mesh_provider: meshProvider,
                source: "ui",
              }),
            });
      if (res.workspace) setWorkspace(res.workspace);
      setAiPrompt("");
      showToast(res.message);
    } catch (err) {
      showToast(`AI Pipeline error: ${err.message}`);
    } finally {
      setSubmittingAi(false);
    }
  };

  const handleUploadGLB = async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await fetch(
        `/api/objects/upload-glb?room=${encodeURIComponent(meshRoom)}&studio=${encodeURIComponent(activeStudio)}`,
        { method: "POST", body: fd }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Upload failed");
      if (data.workspace) setWorkspace(data.workspace);
      showToast(data.message);
    } catch (err) {
      showToast(err.message);
    } finally {
      ev.target.value = "";
    }
  };

  const patchSelected = async (patch) => {
    if (!selectedId) return;
    const res = await api(`/api/objects/${selectedId}`, { method: "PATCH", body: JSON.stringify(patch) });
    setWorkspace(res.workspace);
  };

  const deleteSelected = async () => {
    if (!selectedId) return;
    const res = await api(`/api/objects/${selectedId}`, { method: "DELETE" });
    setWorkspace(res.workspace);
    setSelectedId(null);
    showToast(res.message);
  };

  const setCameraMode = async (mode) => {
    const res = await api("/api/camera", { method: "POST", body: JSON.stringify({ mode, source: "ui" }) });
    setWorkspace(res.workspace);
    archRef.current?.focusCamera(mode);
  };

  const setTimeOfDay = async (time_of_day) => {
    const res = await api("/api/environment", { method: "POST", body: JSON.stringify({ time_of_day, source: "ui" }) });
    setWorkspace(res.workspace);
  };

  const handleUndo = async () => {
    const res = await api("/api/scene/undo", { method: "POST" });
    if (res.workspace) setWorkspace(res.workspace);
    showToast(res.message);
  };

  const saveSettings = async (e) => {
    e.preventDefault();
    const updates = {};
    Object.entries(keyForm).forEach(([k, v]) => {
      if (v && v.trim()) updates[k] = v.trim();
    });
    const res = await api("/api/settings", { method: "POST", body: JSON.stringify({ updates }) });
    setProviders(res.providers || {});
    showToast("Saved API connections to .env!");
    setShowSettings(false);
  };

  const selectedObj = useMemo(
    () => (sceneData?.objects || []).find((o) => o.id === selectedId) || null,
    [sceneData, selectedId]
  );

  const camMode = sceneData?.camera?.mode || "exterior";
  const tod = sceneData?.environment?.time_of_day || "golden_hour";

  return (
    <div className="studio-shell">
      {/* ACTIVE STUDIO STAGE */}
      {activeStudio === "architecture" && (
        <SceneViewport
          ref={archRef}
          sceneData={sceneData}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onObjectMove={(id, position) =>
            api(`/api/objects/${id}`, { method: "PATCH", body: JSON.stringify({ position }) }).then((r) =>
              setWorkspace(r.workspace)
            )
          }
          dragMode={dragMode}
        />
      )}
      {activeStudio === "hardware" && <HardwareViewport ref={hwRef} hardware={hardware} />}
      {activeStudio === "automotive" && <AutomotiveViewport ref={carRef} automotive={automotive} />}
      {activeStudio === "poster" && <PosterStudio ref={posterRef} poster={poster} workspace={workspace} />}
      {activeStudio === "website" && <WebsiteStudio ref={webRef} website={website} workspace={workspace} />}

      {/* TOP BAR WITH UNIVERSAL 5-STUDIO SWITCHER */}
      <header className="top-bar glass">
        <div className="brand">
          <div className="brand-badge">VF</div>
          <div>
            <div>VoiceForge OS</div>
            <div style={{ fontSize: 10, color: "var(--muted)", fontWeight: 500 }}>
              VoiceOS • {providers.vertex_configured ? "Vertex AI" : "Local Rules"} • ElevenLabs
            </div>
          </div>
          <span
            className={`ws-dot ${wsConnected ? "" : "offline"}`}
            title={wsConnected ? "Live WebSocket synced with VoiceOS MCP" : "Reconnecting..."}
          />
        </div>

        {/* 5-Studio Mode Switcher */}
        <div className="pill-group" role="tablist" aria-label="Creation Studios">
          {STUDIOS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`pill-btn ${activeStudio === id ? "active" : ""}`}
              onClick={() => switchStudio(id)}
            >
              <Icon size={13} />
              {label}
            </button>
          ))}
        </div>

        {/* Studio-Specific Export & Quick Controls */}
        <div className="top-actions">
          {activeStudio === "architecture" && (
            <>
              <button
                className={`icon-btn ${camMode === "dollhouse" ? "active-toggle" : ""}`}
                onClick={() => setCameraMode(camMode === "dollhouse" ? "exterior" : "dollhouse")}
                title="Toggle Inside Cutaway Dollhouse View"
              >
                <Layers size={13} />
                {camMode === "dollhouse" ? "Exterior" : "Cutaway"}
              </button>
              <button
                className={`icon-btn ${dragMode ? "active-toggle" : ""}`}
                onClick={() => setDragMode((v) => !v)}
                title="Drag objects on floor"
              >
                <Move size={13} />
              </button>
              <button className="icon-btn" onClick={handleUndo} title="Undo">
                <Undo2 size={13} />
              </button>
              <button className="icon-btn" onClick={() => archRef.current?.exportGLB()}>
                <Download size={13} /> GLB
              </button>
            </>
          )}
          {activeStudio === "hardware" && (
            <>
              <button
                className={`icon-btn ${hardware.exploded ? "active-toggle" : ""}`}
                onClick={() => updateHardware({ exploded: !hardware.exploded })}
              >
                <Layers size={13} /> {hardware.exploded ? "Assemble" : "Explode"}
              </button>
              <button className="icon-btn" onClick={() => hwRef.current?.exportSTL()}>
                <Download size={13} /> STL (3D Print)
              </button>
              <button className="icon-btn" onClick={() => hwRef.current?.exportGLB()}>
                <Download size={13} /> GLB
              </button>
            </>
          )}
          {activeStudio === "automotive" && (
            <button className="icon-btn" onClick={() => carRef.current?.exportGLB()}>
              <Download size={13} /> Export GLB
            </button>
          )}
          {activeStudio === "poster" && (
            <>
              <button className="icon-btn" onClick={() => posterRef.current?.exportPNG()}>
                <Download size={13} /> PNG
              </button>
              <button className="icon-btn" onClick={() => posterRef.current?.exportSVG()}>
                <Download size={13} /> SVG
              </button>
            </>
          )}
          {activeStudio === "website" && (
            <>
              <button className="icon-btn" onClick={() => webRef.current?.exportHTML()}>
                <Download size={13} /> HTML
              </button>
              <button className="icon-btn" onClick={() => webRef.current?.exportJSX()}>
                <Download size={13} /> React
              </button>
            </>
          )}

          <button className="icon-btn primary" onClick={() => setShowSettings(true)}>
            <Settings size={13} /> VoiceOS & APIs
          </button>
        </div>
      </header>

      {toast && (
        <div className="status-toast glass">
          <Sparkles size={13} color="var(--accent)" />
          <span>{toast}</span>
        </div>
      )}

      {/* LEFT STUDIO RAIL */}
      <aside className="left-rail glass">
        <div className="rail-tabs">
          <button className={`rail-tab ${activeTab === "studio" ? "active" : ""}`} onClick={() => setActiveTab("studio")}>
            <Layers size={13} /> Design
          </button>
          <button className={`rail-tab ${activeTab === "ai" ? "active" : ""}`} onClick={() => setActiveTab("ai")}>
            <Sparkles size={13} /> AI Studio
          </button>
          <button className={`rail-tab ${activeTab === "vault" ? "active" : ""}`} onClick={() => setActiveTab("vault")}>
            <Box size={13} /> {activeStudio === "architecture" ? "Objects" : "Vault"}
          </button>
        </div>

        <div className="rail-body">
          {/* TAB 1: CONTEXTUAL STUDIO CONTROLS */}
          {activeTab === "studio" && activeStudio === "architecture" && (
            <>
              <div style={{ display: "flex", gap: 4 }}>
                {[
                  { id: "exterior", label: "Exterior", icon: Home },
                  { id: "dollhouse", label: "Inside", icon: Layers },
                  { id: "interior", label: "Walk", icon: Eye },
                  { id: "blueprint", label: "Plan", icon: Compass },
                ].map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    className={`pill-btn ${camMode === id ? "active" : ""}`}
                    style={{ flex: 1, justifyContent: "center" }}
                    onClick={() => setCameraMode(id)}
                  >
                    <Icon size={12} /> {label}
                  </button>
                ))}
              </div>
              <div style={{ display: "flex", gap: 4 }}>
                {[
                  { id: "morning", icon: Sunrise, label: "AM" },
                  { id: "noon", icon: Sun, label: "Day" },
                  { id: "golden_hour", icon: Sunset, label: "Gold" },
                  { id: "night", icon: Moon, label: "Night" },
                ].map(({ id, icon: Icon, label }) => (
                  <button
                    key={id}
                    className={`pill-btn ${tod === id ? "active" : ""}`}
                    style={{ flex: 1, justifyContent: "center" }}
                    onClick={() => setTimeOfDay(id)}
                  >
                    <Icon size={12} /> {label}
                  </button>
                ))}
              </div>
              <div>
                <div className="section-label">House Styles</div>
                <div className="preset-grid">
                  {HOUSE_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      className={`preset-card ${house.style === p.id ? "active" : ""}`}
                      onClick={() => buildPresetHouse(p.id)}
                    >
                      <div className="preset-title">{p.name}</div>
                      <div className="preset-sub">{p.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
              <div className="control-row">
                <div className="section-label">Structure</div>
                <div className="slider-line">
                  <span>Stories</span>
                  <span>{house.stories ?? 2}</span>
                </div>
                <input type="range" min={1} max={3} step={1} value={house.stories ?? 2} onChange={(e) => patchHouse({ stories: Number(e.target.value) })} />
                <div className="slider-line">
                  <span>Width</span>
                  <span>{(house.width ?? 14).toFixed(0)}m</span>
                </div>
                <input type="range" min={8} max={22} step={1} value={house.width ?? 14} onChange={(e) => patchHouse({ width: Number(e.target.value) })} />
              </div>
              <div>
                <div className="section-label">Roof & Materials</div>
                <div className="swatch-row" style={{ marginBottom: 8 }}>
                  {["flat", "gable", "hip", "shed"].map((r) => (
                    <button key={r} className={`swatch-btn ${house.roof_style === r ? "active" : ""}`} onClick={() => patchHouse({ roof_style: r })}>
                      {r}
                    </button>
                  ))}
                </div>
                <div className="swatch-row">
                  {WALL_SWATCHES.map((m) => (
                    <button key={m.id} className={`swatch-btn ${house.wall_material === m.id ? "active" : ""}`} onClick={() => patchHouse({ wall_material: m.id, wall_color: m.hex })}>
                      <span className="swatch-dot" style={{ background: m.hex }} /> {m.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="section-label">Add Interior Rooms</div>
                <div className="catalog-grid">
                  {[
                    ["living_room", "Living Room", 1],
                    ["kitchen", "Kitchen", 1],
                    ["bedroom", "Bedroom (F2)", 2],
                    ["office", "Studio Office", 2],
                    ["bathroom", "Spa Bath", 2],
                  ].map(([rt, label, fl]) => (
                    <button key={rt} className="catalog-item" onClick={() => addRoom(rt, fl)}>
                      <span>{label}</span>
                      <Plus size={12} color="var(--accent)" />
                    </button>
                  ))}
                </div>
              </div>
              <div className="section-label">Cross-Studio Handoff</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                <button className="icon-btn" onClick={() => sendToStudio("poster")}>
                  <ArrowRight size={12} /> Poster
                </button>
                <button className="icon-btn" onClick={() => sendToStudio("website")}>
                  <ArrowRight size={12} /> Website
                </button>
              </div>
            </>
          )}

          {activeTab === "studio" && activeStudio === "hardware" && (
            <>
              <div>
                <div className="section-label">Hardware CAD Presets</div>
                <div className="preset-grid">
                  {HARDWARE_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      className={`preset-card ${hardware.preset === p.id ? "active" : ""}`}
                      onClick={() => updateHardware({}, p.id)}
                    >
                      <div className="preset-title">{p.name}</div>
                      <div className="preset-sub">{p.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
              <div className="control-row">
                <div className="section-label">Dimensions (Millimeters)</div>
                <div className="slider-line">
                  <span>Width</span>
                  <span>{hardware.width_mm || 64} mm</span>
                </div>
                <input type="range" min={36} max={180} value={hardware.width_mm || 64} onChange={(e) => updateHardware({ width_mm: Number(e.target.value) })} />
                <div className="slider-line">
                  <span>Height</span>
                  <span>{hardware.height_mm || 102} mm</span>
                </div>
                <input type="range" min={40} max={180} value={hardware.height_mm || 102} onChange={(e) => updateHardware({ height_mm: Number(e.target.value) })} />
                <div className="slider-line">
                  <span>Depth</span>
                  <span>{hardware.depth_mm || 14} mm</span>
                </div>
                <input type="range" min={8} max={60} value={hardware.depth_mm || 14} onChange={(e) => updateHardware({ depth_mm: Number(e.target.value) })} />
              </div>
              <div>
                <div className="section-label">CMF Material Finish</div>
                <div className="swatch-row">
                  {HARDWARE_FINISHES.map((f) => (
                    <button
                      key={f.id}
                      className={`swatch-btn ${hardware.finish === f.id ? "active" : ""}`}
                      onClick={() => updateHardware({ finish: f.id, color: f.hex })}
                    >
                      <span className="swatch-dot" style={{ background: f.hex }} /> {f.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="section-label">Hardware Components</div>
                <div className="toggle-grid">
                  {[
                    ["exploded", "Exploded View"],
                    ["has_screen", "OLED Display"],
                    ["has_dial", "Rotary Dial"],
                    ["has_grille", "Speaker Grille"],
                    ["has_camera", "Lens Barrel"],
                    ["turntable", "Auto Spin"],
                  ].map(([k, label]) => (
                    <button key={k} className={`toggle-chip ${hardware[k] ? "on" : ""}`} onClick={() => updateHardware({ [k]: !hardware[k] })}>
                      <span>{label}</span>
                      <span>{hardware[k] ? "ON" : "OFF"}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="section-label">Send Hardware Across Studios</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                  <button className="icon-btn" onClick={() => sendToStudio("poster")}>
                    <ArrowRight size={12} /> 3D Poster
                  </button>
                  <button className="icon-btn" onClick={() => sendToStudio("website")}>
                    <ArrowRight size={12} /> Launch Site
                  </button>
                  <button className="icon-btn" style={{ gridColumn: "span 2", justifyContent: "center" }} onClick={() => sendToStudio("architecture")}>
                    <ArrowRight size={12} /> Place on Desk in House
                  </button>
                </div>
              </div>
            </>
          )}

          {activeTab === "studio" && activeStudio === "automotive" && (
            <>
              <div>
                <div className="section-label">Vehicle Platforms</div>
                <div className="preset-grid">
                  {CAR_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      className={`preset-card ${automotive.preset === p.id ? "active" : ""}`}
                      onClick={() => updateAutomotive({}, p.id)}
                    >
                      <div className="preset-title">{p.name}</div>
                      <div className="preset-sub">{p.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="section-label">Paint & Finish</div>
                <div className="swatch-row" style={{ marginBottom: 8 }}>
                  {CAR_COLORS.map((hex) => (
                    <button key={hex} className={`swatch-btn ${automotive.paint_color === hex ? "active" : ""}`} style={{ padding: 5 }} onClick={() => updateAutomotive({ paint_color: hex })}>
                      <span className="swatch-dot" style={{ background: hex, width: 16, height: 16 }} />
                    </button>
                  ))}
                </div>
                <div className="swatch-row">
                  {["metallic", "clearcoat", "matte", "brushed_steel"].map((f) => (
                    <button key={f} className={`swatch-btn ${automotive.paint_finish === f ? "active" : ""}`} onClick={() => updateAutomotive({ paint_finish: f })}>
                      {f.replace("_", " ")}
                    </button>
                  ))}
                </div>
              </div>
              <div className="control-row">
                <div className="section-label">Stance & Aero</div>
                <div className="slider-line">
                  <span>Ride Height</span>
                  <span>{Math.round((automotive.ride_height || 0.16) * 1000)} mm</span>
                </div>
                <input type="range" min={0.09} max={0.38} step={0.01} value={automotive.ride_height || 0.16} onChange={(e) => updateAutomotive({ ride_height: Number(e.target.value) })} />
                <div className="slider-line">
                  <span>Track Width</span>
                  <span>{(automotive.width || 1.98).toFixed(2)} m</span>
                </div>
                <input type="range" min={1.75} max={2.35} step={0.02} value={automotive.width || 1.98} onChange={(e) => updateAutomotive({ width: Number(e.target.value) })} />
              </div>
              <div>
                <div className="section-label">Studio Stage & Aero</div>
                <div className="swatch-row" style={{ marginBottom: 8 }}>
                  {[
                    ["tokyo_dusk", "Tokyo Dusk"],
                    ["studio_dark", "Dark Studio"],
                    ["desert_sun", "Desert Sun"],
                  ].map(([id, label]) => (
                    <button key={id} className={`swatch-btn ${automotive.environment === id ? "active" : ""}`} onClick={() => updateAutomotive({ environment: id })}>
                      {label}
                    </button>
                  ))}
                </div>
                <div className="toggle-grid">
                  <button className={`toggle-chip ${automotive.has_spoiler ? "on" : ""}`} onClick={() => updateAutomotive({ has_spoiler: !automotive.has_spoiler })}>
                    <span>Rear Wing</span>
                    <span>{automotive.has_spoiler ? "ON" : "OFF"}</span>
                  </button>
                  <button className={`toggle-chip ${automotive.turntable ? "on" : ""}`} onClick={() => updateAutomotive({ turntable: !automotive.turntable })}>
                    <span>Turntable</span>
                    <span>{automotive.turntable ? "ON" : "OFF"}</span>
                  </button>
                </div>
              </div>
              <div>
                <div className="section-label">Send Vehicle Across Studios</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                  <button className="icon-btn" onClick={() => sendToStudio("poster")}>
                    <ArrowRight size={12} /> 3D Poster
                  </button>
                  <button className="icon-btn" onClick={() => sendToStudio("website")}>
                    <ArrowRight size={12} /> Launch Site
                  </button>
                  <button className="icon-btn" style={{ gridColumn: "span 2", justifyContent: "center" }} onClick={() => sendToStudio("architecture")}>
                    <ArrowRight size={12} /> Park Outside House
                  </button>
                </div>
              </div>
            </>
          )}

          {activeTab === "studio" && activeStudio === "poster" && (
            <>
              <div>
                <div className="section-label">2D / 3D Poster Styles</div>
                <div className="preset-grid">
                  {POSTER_TEMPLATES.map((t) => (
                    <button key={t.id} className={`preset-card ${poster.template === t.id ? "active" : ""}`} onClick={() => updatePoster({}, t.id)}>
                      <div className="preset-title">{t.name}</div>
                      <div className="preset-sub">{t.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
              <div className="control-row">
                <div className="section-label">Typography & Copy</div>
                <input className="field-input" value={poster.headline || ""} placeholder="Headline" onChange={(e) => updatePoster({ headline: e.target.value })} />
                <input className="field-input" value={poster.subheadline || ""} placeholder="Subheadline" onChange={(e) => updatePoster({ subheadline: e.target.value })} />
                <input className="field-input" value={poster.kicker || ""} placeholder="Edition / Kicker" onChange={(e) => updatePoster({ kicker: e.target.value })} />
              </div>
              <div>
                <div className="section-label">Format & Live 3D Subject</div>
                <div className="swatch-row" style={{ marginBottom: 8 }}>
                  {[
                    ["a2_portrait", "A2"],
                    ["square", "1:1"],
                    ["story_9_16", "9:16"],
                    ["banner_16_9", "16:9"],
                  ].map(([id, label]) => (
                    <button key={id} className={`swatch-btn ${poster.aspect === id ? "active" : ""}`} onClick={() => updatePoster({ aspect: id })}>
                      {label}
                    </button>
                  ))}
                </div>
                <div className="swatch-row" style={{ marginBottom: 8 }}>
                  {["hardware", "automotive", "architecture"].map((s) => (
                    <button key={s} className={`swatch-btn ${poster.subject_source === s ? "active" : ""}`} onClick={() => updatePoster({ subject_source: s, mode_3d: true })}>
                      3D: {s}
                    </button>
                  ))}
                </div>
                <div className="toggle-grid">
                  <button className={`toggle-chip ${poster.mode_3d ? "on" : ""}`} onClick={() => updatePoster({ mode_3d: !poster.mode_3d })}>
                    <span>3D Layer</span>
                    <span>{poster.mode_3d ? "3D" : "2D"}</span>
                  </button>
                  <button className={`toggle-chip ${poster.show_grid ? "on" : ""}`} onClick={() => updatePoster({ show_grid: !poster.show_grid })}>
                    <span>Swiss Grid</span>
                    <span>{poster.show_grid ? "ON" : "OFF"}</span>
                  </button>
                </div>
              </div>
              <button className="icon-btn" style={{ justifyContent: "center" }} onClick={() => sendToStudio("website")}>
                <ArrowRight size={12} /> Build Website From This Poster
              </button>
            </>
          )}

          {activeTab === "studio" && activeStudio === "website" && (
            <>
              <div>
                <div className="section-label">Website Templates</div>
                <div className="preset-grid">
                  {WEBSITE_TEMPLATES.map((t) => (
                    <button key={t.id} className={`preset-card ${website.template === t.id ? "active" : ""}`} onClick={() => updateWebsite({}, t.id)}>
                      <div className="preset-title">{t.name}</div>
                      <div className="preset-sub">{t.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="section-label">Responsive Breakpoint</div>
                <div style={{ display: "flex", gap: 4 }}>
                  {[
                    ["desktop", Monitor, "Desktop"],
                    ["tablet", Tablet, "Tablet"],
                    ["mobile", Smartphone, "Mobile"],
                  ].map(([id, Icon, label]) => (
                    <button
                      key={id}
                      className={`pill-btn ${website.viewport === id ? "active" : ""}`}
                      style={{ flex: 1, justifyContent: "center" }}
                      onClick={() => updateWebsite({ viewport: id })}
                    >
                      <Icon size={12} /> {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="control-row">
                <div className="section-label">Brand & Hero Copy</div>
                <input className="field-input" value={website.brand || ""} placeholder="Brand" onChange={(e) => updateWebsite({ brand: e.target.value })} />
                <input className="field-input" value={website.headline || ""} placeholder="Hero Headline" onChange={(e) => updateWebsite({ headline: e.target.value })} />
                <textarea className="lab-textarea" style={{ minHeight: 56 }} value={website.subheadline || ""} onChange={(e) => updateWebsite({ subheadline: e.target.value })} />
              </div>
              <div>
                <div className="section-label">Theme & 3D Hero Embed</div>
                <div className="swatch-row" style={{ marginBottom: 8 }}>
                  <button
                    className={`swatch-btn ${website.theme === "dark" ? "active" : ""}`}
                    onClick={() => updateWebsite({ theme: "dark", bg_color: "#0b0e14", surface_color: "#141923", text_color: "#f4f6fa" })}
                  >
                    Dark
                  </button>
                  <button
                    className={`swatch-btn ${website.theme === "light" ? "active" : ""}`}
                    onClick={() => updateWebsite({ theme: "light", bg_color: "#f6f3ec", surface_color: "#ebe5da", text_color: "#15171c" })}
                  >
                    Light
                  </button>
                  {["hardware", "automotive", "architecture"].map((s) => (
                    <button key={s} className={`swatch-btn ${website.hero_subject === s ? "active" : ""}`} onClick={() => updateWebsite({ hero_subject: s, hero_image_url: null })}>
                      3D: {s}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* TAB 2: ELEVENLABS IMAGES + 3D MESH AI STUDIO */}
          {activeTab === "ai" && (
            <>
              <form onSubmit={runAiGeneration} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div className="section-label">
                  <span>
                    {activeStudio === "poster" || activeStudio === "website"
                      ? "ElevenLabs Hero Image"
                      : "ElevenLabs Image → 3D Mesh"}
                  </span>
                  <span className={`status-pill ${providers.elevenlabs_configured ? "ok" : "warn"}`}>
                    {providers.elevenlabs_configured ? "EL Live" : "Local"}
                  </span>
                </div>
                <textarea
                  className="lab-textarea"
                  placeholder={
                    activeStudio === "poster"
                      ? "Describe ElevenLabs poster artwork... e.g. 'Liquid brushed chrome sculpture in dramatic orange rim lighting'"
                      : activeStudio === "website"
                      ? "Describe ElevenLabs website hero photo... e.g. 'Minimalist architectural studio desk with brushed aluminum audio hardware'"
                      : "Describe any 3D mesh to synthesize... e.g. 'Sculptural walnut lounge chair' or 'Futuristic carbon fiber drone body'"
                  }
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                />
                {activeStudio === "architecture" && (
                  <select className="field-select" value={meshRoom} onChange={(e) => setMeshRoom(e.target.value)}>
                    <option value="living_room">Room: Living Room</option>
                    <option value="kitchen">Room: Kitchen</option>
                    <option value="bedroom">Room: Bedroom (F2)</option>
                    <option value="office">Room: Office (F2)</option>
                    <option value="exterior">Exterior / Backyard</option>
                  </select>
                )}
                {activeStudio !== "poster" && activeStudio !== "website" && (
                  <select className="field-select" value={meshProvider} onChange={(e) => setMeshProvider(e.target.value)}>
                    <option value="auto">3D Engine: Auto ({providers.active_mesh_provider || "procedural"})</option>
                    <option value="meshy">Meshy Image → .GLB</option>
                    <option value="tripo">Tripo3D Image → .GLB</option>
                    <option value="fal">fal.ai Trellis 2 → .GLB</option>
                    <option value="procedural">Instant Procedural</option>
                  </select>
                )}
                <button type="submit" className="icon-btn primary" disabled={submittingAi} style={{ justifyContent: "center", height: 38 }}>
                  <Sparkles size={14} />
                  {submittingAi
                    ? "Synthesizing..."
                    : activeStudio === "poster" || activeStudio === "website"
                    ? "Generate ElevenLabs Visual"
                    : "Generate Image → 3D Mesh"}
                </button>
              </form>

              <div>
                <div className="section-label">Import Custom .GLB Mesh</div>
                <input ref={fileInputRef} type="file" accept=".glb,.gltf" style={{ display: "none" }} onChange={handleUploadGLB} />
                <button className="icon-btn" style={{ width: "100%", justifyContent: "center" }} onClick={() => fileInputRef.current?.click()}>
                  <Upload size={13} /> Upload .GLB into {activeStudio}
                </button>
              </div>

              <div>
                <div className="section-label">Live Pipeline Queue</div>
                {(sceneData?.jobs || []).slice(0, 5).map((job) => (
                  <div key={job.id} className="pipeline-card" style={{ marginBottom: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, fontWeight: 600 }}>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{job.prompt}</span>
                      <span style={{ color: "var(--accent)", textTransform: "uppercase" }}>{job.provider}</span>
                    </div>
                    {job.image_url && <img src={job.image_url} alt={job.prompt} className="pipeline-thumb" />}
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${job.progress || 10}%` }} />
                    </div>
                    <div style={{ fontSize: 10, color: "var(--muted)" }}>{job.note}</div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* TAB 3: OBJECTS CATALOG (Architecture) OR SHARED ASSET VAULT */}
          {activeTab === "vault" && activeStudio === "architecture" && (
            <>
              {CATALOG_GROUPS.map((grp) => (
                <div key={grp.title}>
                  <div className="section-label">{grp.title}</div>
                  <div className="catalog-grid">
                    {grp.items.map((item) => (
                      <button key={item.type} className="catalog-item" onClick={() => addCatalogItem(item)}>
                        <span>{item.name}</span>
                        <Plus size={12} color="var(--accent)" />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </>
          )}

          {activeTab === "vault" && activeStudio !== "architecture" && (
            <div>
              <div className="section-label">Shared Cross-Studio Vault ({vault.length})</div>
              {vault.length === 0 ? (
                <div style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.5 }}>
                  Generate an ElevenLabs image, AI 3D mesh, or upload a <code>.glb</code> in any studio — it will appear here so you can reuse it across Houses, Hardware, Cars, Posters, and Websites.
                </div>
              ) : (
                vault.map((asset) => (
                  <div key={asset.id} className="pipeline-card" style={{ marginBottom: 8 }}>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{asset.name}</div>
                    <div style={{ fontSize: 10, color: "var(--muted)" }}>
                      {asset.kind} • from {asset.source_studio}
                    </div>
                    {asset.image_url && <img src={asset.image_url} alt={asset.name} className="pipeline-thumb" />}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </aside>

      {/* RIGHT INSPECTOR (Architecture Selected Object) */}
      {activeStudio === "architecture" && selectedObj && (
        <aside className="right-inspector glass">
          <div className="inspector-header">
            <div>
              <div className="inspector-title">{selectedObj.name}</div>
              <div style={{ fontSize: 11, color: "var(--muted)" }}>{selectedObj.room?.replace("_", " ")}</div>
            </div>
            <button className="icon-btn" style={{ height: 28, padding: "0 7px" }} onClick={() => setSelectedId(null)}>
              <X size={13} />
            </button>
          </div>
          {selectedObj.image_url && <img src={selectedObj.image_url} alt={selectedObj.name} className="pipeline-thumb" />}
          <div className="control-row">
            {["X", "Y", "Z"].map((axis, idx) => (
              <div key={axis}>
                <div className="slider-line">
                  <span>{axis}</span>
                  <span>{(selectedObj.position?.[idx] ?? 0).toFixed(2)}m</span>
                </div>
                <input
                  type="range"
                  min={idx === 1 ? 0 : -14}
                  max={idx === 1 ? 8 : 14}
                  step={0.1}
                  value={selectedObj.position?.[idx] ?? 0}
                  onChange={(e) => {
                    const pos = [...(selectedObj.position || [0, 0, 0])];
                    pos[idx] = Number(e.target.value);
                    patchSelected({ position: pos });
                  }}
                />
              </div>
            ))}
            <div className="slider-line">
              <span>Rotation</span>
              <span>{Math.round(((selectedObj.rotation?.[1] || 0) * 180) / Math.PI)}°</span>
            </div>
            <input
              type="range"
              min={-180}
              max={180}
              step={5}
              value={Math.round(((selectedObj.rotation?.[1] || 0) * 180) / Math.PI)}
              onChange={(e) => patchSelected({ rotation: [0, (Number(e.target.value) * Math.PI) / 180, 0] })}
            />
            <div className="slider-line">
              <span>Scale</span>
              <span>{(selectedObj.scale?.[0] ?? 1).toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.4}
              step={0.05}
              value={selectedObj.scale?.[0] ?? 1}
              onChange={(e) => {
                const s = Number(e.target.value);
                patchSelected({ scale: [s, s, s] });
              }}
            />
          </div>
          <div className="swatch-row">
            {OBJECT_COLORS.map((hex) => (
              <button key={hex} className={`swatch-btn ${selectedObj.color === hex ? "active" : ""}`} style={{ padding: 5 }} onClick={() => patchSelected({ color: hex })}>
                <span className="swatch-dot" style={{ background: hex, width: 15, height: 15 }} />
              </button>
            ))}
          </div>
          <button className="icon-btn" style={{ color: "var(--danger)", justifyContent: "center" }} onClick={deleteSelected}>
            <Trash2 size={13} /> Delete Object
          </button>
        </aside>
      )}

      {/* UNIVERSAL VOICE DICTATION DOCK */}
      <div className="voice-dock glass">
        <form
          className="voice-main-row"
          onSubmit={(e) => {
            e.preventDefault();
            runVoiceCommand();
          }}
        >
          <button
            type="button"
            className={`mic-btn ${listening ? "listening" : ""}`}
            onClick={toggleListening}
            title="Dictate across Houses, Hardware, Cars, Posters & Websites"
          >
            {listening ? <MicOff size={20} /> : <Mic size={20} />}
          </button>
          <input
            className="voice-input"
            placeholder="Speak anything: 'Design an aluminum AI recorder', 'Explode view', 'Make a crimson hypercar', 'Send this to poster studio', 'Build a dark website for it'..."
            value={voiceInput}
            onChange={(e) => setVoiceInput(e.target.value)}
          />
          <button
            type="button"
            className={`icon-btn ${voiceFeedback ? "active-toggle" : ""}`}
            style={{ height: 44 }}
            onClick={() => setVoiceFeedback((v) => !v)}
            title="Toggle spoken architect feedback (ElevenLabs TTS / Browser Voice)"
          >
            {voiceFeedback ? <Volume2 size={15} /> : <VolumeX size={15} />}
          </button>
          <button type="submit" className="icon-btn primary" style={{ height: 44, padding: "0 16px" }}>
            <Send size={14} /> Create
          </button>
        </form>

        <div className="chip-strip">
          {(PROMPTS_BY_STUDIO[activeStudio] || PROMPTS_BY_STUDIO.architecture).map((p) => (
            <button key={p} className="prompt-chip" onClick={() => runVoiceCommand(p)}>
              “{p}”
            </button>
          ))}
        </div>
      </div>

      {/* SETTINGS & VOICEOS MCP MODAL */}
      {showSettings && (
        <div className="modal-backdrop" onClick={() => setShowSettings(false)}>
          <div className="modal-card glass" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <h2 style={{ fontSize: 17, fontWeight: 700 }}>VoiceForge OS — VoiceOS MCP & AI Pipelines</h2>
                <p style={{ fontSize: 12, color: "var(--muted)", marginTop: 3 }}>
                  One VoiceOS connection controls Houses, Hardware, Cars, Posters & Websites live.
                </p>
              </div>
              <button className="icon-btn" onClick={() => setShowSettings(false)}>
                <X size={14} />
              </button>
            </div>

            <div className="pipeline-card">
              <div className="section-label">
                <span>1. VoiceOS Custom Integration (MCP)</span>
                <span className="status-pill ok">16 Voice Tools</span>
              </div>
              <div className="code-block">{providers.voiceos_mcp_command || "Loading..."}</div>
              <button
                type="button"
                className="icon-btn"
                style={{ alignSelf: "flex-start" }}
                onClick={() => {
                  navigator.clipboard?.writeText(providers.voiceos_mcp_command || "");
                  setCopiedMcp(true);
                  setTimeout(() => setCopiedMcp(false), 2000);
                }}
              >
                <Copy size={12} /> {copiedMcp ? "Copied!" : "Copy VoiceOS Launch Command"}
              </button>
            </div>

            <form onSubmit={saveSettings} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="pipeline-card">
                <div className="section-label">
                  <span>2. Google Vertex AI Design Planner (Multi-Step LLM)</span>
                  <span className={`status-pill ${providers.vertex_configured ? "ok" : "warn"}`}>
                    {providers.vertex_configured ? `Vertex (${providers.vertex_mode || "express"})` : "Offline Fallback"}
                  </span>
                </div>
                <p style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.45 }}>
                  Decomposes complex multi-studio voice prompts into structured edits across all 5 studios. Uses{" "}
                  <strong>Vertex AI Express Mode</strong> (API key only — project/location optional).
                </p>
                <input
                  className="field-input"
                  type="password"
                  placeholder={
                    providers.vertex_configured
                      ? "•••••••• (Vertex API key connected — enter new key to replace)"
                      : "GOOGLE_VERTEX_API_KEY (Vertex AI Express Mode key)"
                  }
                  value={keyForm.GOOGLE_VERTEX_API_KEY}
                  onChange={(e) => setKeyForm({ ...keyForm, GOOGLE_VERTEX_API_KEY: e.target.value })}
                />
                <select
                  className="field-select"
                  value={keyForm.GOOGLE_VERTEX_MODEL}
                  onChange={(e) => setKeyForm({ ...keyForm, GOOGLE_VERTEX_MODEL: e.target.value })}
                >
                  <option value="gemini-2.5-flash">Vertex Model: gemini-2.5-flash (Fastest Spatial Planner)</option>
                  <option value="gemini-2.5-pro">Vertex Model: gemini-2.5-pro (Deep Multi-Studio Reasoning)</option>
                  <option value="gemini-2.5-flash-lite">Vertex Model: gemini-2.5-flash-lite (Ultra Low Latency)</option>
                </select>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                  <input
                    className="field-input"
                    placeholder="Optional: GCP Project ID (for regional)"
                    value={keyForm.GOOGLE_VERTEX_PROJECT_ID}
                    onChange={(e) => setKeyForm({ ...keyForm, GOOGLE_VERTEX_PROJECT_ID: e.target.value })}
                  />
                  <input
                    className="field-input"
                    placeholder="Location (us-central1)"
                    value={keyForm.GOOGLE_VERTEX_LOCATION}
                    onChange={(e) => setKeyForm({ ...keyForm, GOOGLE_VERTEX_LOCATION: e.target.value })}
                  />
                </div>
              </div>

              <div className="pipeline-card">
                <div className="section-label">
                  <span>3. ElevenLabs (Flows Images + Voice TTS)</span>
                  <span className={`status-pill ${providers.elevenlabs_configured ? "ok" : "warn"}`}>
                    {providers.elevenlabs_configured ? "Connected" : "Not Set"}
                  </span>
                </div>
                <input
                  className="field-input"
                  type="password"
                  placeholder={providers.elevenlabs_configured ? "•••••••• (connected)" : "ELEVENLABS_API_KEY"}
                  value={keyForm.ELEVENLABS_API_KEY}
                  onChange={(e) => setKeyForm({ ...keyForm, ELEVENLABS_API_KEY: e.target.value })}
                />
                <select
                  className="field-select"
                  value={keyForm.ELEVENLABS_IMAGE_MODEL}
                  onChange={(e) => setKeyForm({ ...keyForm, ELEVENLABS_IMAGE_MODEL: e.target.value })}
                >
                  <option value="gemini-3.1-flash-image">ElevenLabs: gemini-3.1-flash-image</option>
                  <option value="gemini-3-pro-image">ElevenLabs: gemini-3-pro-image</option>
                  <option value="gpt-image-1.5">ElevenLabs: gpt-image-1.5</option>
                </select>
              </div>

              <div className="pipeline-card">
                <div className="section-label">
                  <span>4. 3D Mesh Engine (Meshy / Tripo3D / fal.ai)</span>
                  <span className="status-pill ok">Active: {providers.active_mesh_provider || "procedural"}</span>
                </div>
                <input className="field-input" type="password" placeholder="MESHY_API_KEY" value={keyForm.MESHY_API_KEY} onChange={(e) => setKeyForm({ ...keyForm, MESHY_API_KEY: e.target.value })} />
                <input className="field-input" type="password" placeholder="TRIPO_API_KEY" value={keyForm.TRIPO_API_KEY} onChange={(e) => setKeyForm({ ...keyForm, TRIPO_API_KEY: e.target.value })} />
                <input className="field-input" type="password" placeholder="FAL_KEY" value={keyForm.FAL_KEY} onChange={(e) => setKeyForm({ ...keyForm, FAL_KEY: e.target.value })} />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="icon-btn" onClick={() => setShowSettings(false)}>
                  Cancel
                </button>
                <button type="submit" className="icon-btn primary">
                  Save Configuration
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
