// Merch Studio, wired to the local design service (the "merch designer" API on port 4174).
//
// What works: pick a product, type a brief, Create (the service designs the artwork),
// see it on the product, reopen saved versions, Revise, and download the PNG.
// The service only accepts requests from pages served on 127.0.0.1 or localhost,
// ports 4173 or 4175, so open this app at http://127.0.0.1:4175/.
//
// Every Create or Revise is one paid design request on your own account.
// Nothing here starts one by itself, and a failed request is never retried automatically.

(function () {
  "use strict";

  const API = new URL(`http://${location.hostname || "127.0.0.1"}:4174`);
  const PATH = "/api/merch/designs";
  const ID = /^[0-9a-f]{32}$/;
  const PRODUCTS = { tee: "T-shirt", cap: "Cap", tote: "Tote bag", sticker: "Sticker", poster: "Poster", mug: "Mug" };
  const GROUPS = [
    ["Clothing", ["tee", "cap"]],
    ["Bags and accessories", ["tote"]],
    ["Stickers and prints", ["sticker", "poster"]],
    ["Home and drinkware", ["mug"]],
  ];
  const DARK_GROUND = ["tee", "cap"]; // artwork for these is made for dark fabric

  const dark = /Dark\.html$/.test(location.pathname);
  const C = dark
    ? { ink: "#f3f3f1", sec: "#a9adb4", panel: "#1a1b1d", line: "#303236", ground: "#121314", warn: "#ff7a52", primaryBg: "#f3f3f1", primaryFg: "#121314" }
    : { ink: "#121314", sec: "#5a5d63", panel: "#ffffff", line: "#dededa", ground: "#f3f3f1", warn: "#c63a17", primaryBg: "#121314", primaryFg: "#ffffff" };

  // ---------------------------------------------------------------- page hooks

  const $ = (sel, root = document) => root.querySelector(sel);
  const el = (tag, style, text) => {
    const node = document.createElement(tag);
    if (style) node.setAttribute("style", style);
    if (text !== undefined) node.textContent = text; // never innerHTML: text from the service is data
    return node;
  };

  const left = $('aside[aria-label="Product"]');
  const main = $("main");
  const right = $('aside[aria-label="Options"]');
  const footer = $("footer");
  const voice = $("#voice");
  if (!left || !main || !right || !footer || !voice) return; // not the studio page

  const title = $("h1", main);
  const figure = $("figure", main);
  const teeSvg = $("svg", figure);
  const caption = $("figcaption", figure);
  const status = footer.lastElementChild; // the short status text at the right of the voice bar
  const sections = right.querySelectorAll("section");

  const state = { product: "tee", record: null, busy: false, available: false, versions: [] };

  // ---------------------------------------------------------------- left panel: the products the service can make

  const selectedRow = left.querySelector('button[aria-current="true"]');
  const plainRow = selectedRow && selectedRow.nextElementSibling;
  const rowStyle = (plainRow || selectedRow).getAttribute("style").replace(/padding:[^;]+;?/, "padding: 0 20px 0 32px;");
  const heading = $("h2", left);
  left.replaceChildren(heading);
  const rows = {};
  for (const [group, items] of GROUPS) {
    left.append(el("div", `margin: 12px 20px 4px; font-size: 13px; color: ${C.sec}`, group));
    for (const key of items) {
      const row = el("button", rowStyle, PRODUCTS[key]);
      row.type = "button";
      row.addEventListener("click", () => selectProduct(key));
      rows[key] = row;
      left.append(row);
    }
  }
  left.append(el("p", `margin: 20px 20px 0; font-size: 13px; color: ${C.sec}`, "Hoodies, socks and 3D prints are not connected yet."));

  function paintRows() {
    for (const [key, row] of Object.entries(rows)) {
      const on = key === state.product;
      row.style.background = on ? C.ground : "none";
      row.style.fontWeight = on ? "600" : "400";
      row.style.color = C.ink;
      if (on) row.setAttribute("aria-current", "true"); else row.removeAttribute("aria-current");
      row.disabled = state.busy;
    }
  }

  // ---------------------------------------------------------------- stage: the product with the artwork on it

  // Remove the sample graphic drawn on the shirt; real artwork goes in the dashed print area.
  const printArea = teeSvg.querySelector("rect[stroke-dasharray]");
  for (const node of [...teeSvg.children]) {
    if (node === printArea) continue;
    const isSampleText = node.tagName === "text";
    const isSampleDisc = node.tagName === "circle" && node.getAttribute("fill") === "#f04e23";
    if (isSampleText || isSampleDisc) node.remove();
  }
  const NS = "http://www.w3.org/2000/svg";
  const teeArt = document.createElementNS(NS, "image");
  for (const [k, v] of Object.entries({ x: 225, y: 122, width: 150, height: 200, preserveAspectRatio: "xMidYMid meet" })) teeArt.setAttribute(k, v);
  teeSvg.insertBefore(teeArt, printArea);

  // Products without a drawn mockup show the artwork on a plain tile.
  const tile = el("div", "display: none; align-self: center; padding: 24px; border-radius: 12px; max-width: 100%; box-sizing: border-box");
  const tileArt = el("img", "display: block; max-width: 100%; max-height: 440px; width: auto; height: auto");
  tileArt.alt = "";
  tile.append(tileArt);
  figure.insertBefore(tile, caption);

  // The print-area and garment-colour controls are not connected to the service; say so on hover,
  // and only show them for the T-shirt, where they make sense.
  const visualOnly = [...main.querySelectorAll('[role="group"]')];
  for (const group of visualOnly) group.title = "Not connected yet";

  function showArt(record) {
    const url = record ? record.url : "";
    const isTee = state.product === "tee";
    for (const group of visualOnly) group.style.visibility = isTee ? "visible" : "hidden";
    teeSvg.style.display = isTee ? "" : "none";
    tile.style.display = isTee ? "none" : (url ? "block" : "none");
    tile.style.background = DARK_GROUND.includes(state.product) ? "#121314" : "#ffffff";
    tile.style.border = `1px solid ${C.line}`;
    if (url) { teeArt.setAttribute("href", url); tileArt.src = url; tileArt.alt = record.title || `${PRODUCTS[state.product]} artwork`; }
    else { teeArt.removeAttribute("href"); tileArt.removeAttribute("src"); }
    teeSvg.setAttribute("aria-label", url ? `Black T-shirt with the artwork "${record.title || "untitled"}" on the chest` : "Black T-shirt with an empty print area");
    caption.style.fontFamily = "inherit";
    caption.textContent = url ? "" : `No ${PRODUCTS[state.product].toLowerCase()} design yet. Type what you want below and press Create.`;
  }

  // ---------------------------------------------------------------- right panel: this design, its versions, export

  const [infoSection, versionSection, exportSection] = sections;
  const sectionTitle = (section, text) => { const h = $("h2", section); h.textContent = text; section.replaceChildren(h); return h; };

  sectionTitle(infoSection, "Design");
  const infoTitle = el("p", "margin: 0 0 4px; font-weight: 600");
  const infoText = el("p", `margin: 0 0 12px; font-size: 14px; color: ${C.sec}`);
  const infoPalette = el("div", "display: flex; gap: 8px; flex-wrap: wrap");
  infoSection.append(infoTitle, infoText, infoPalette);

  sectionTitle(versionSection, "Versions");
  const versionList = el("div", "display: grid; gap: 8px");
  versionSection.append(versionList);

  const exportButtons = [...exportSection.querySelectorAll("button")];
  const pngButton = exportButtons.find((b) => b.textContent.trim() === "PNG");
  const primaryExport = exportButtons[exportButtons.length - 1];
  for (const b of exportButtons) {
    if (b === pngButton || b === primaryExport) continue;
    b.disabled = true; b.style.opacity = "0.45"; b.style.cursor = "default"; b.title = "The service exports PNG only";
  }
  primaryExport.textContent = "Download print file (PNG)";
  const download = () => { if (state.record) location.href = state.record.downloadUrl; };
  pngButton.addEventListener("click", download);
  primaryExport.addEventListener("click", download);

  function paintInfo() {
    const r = state.record;
    infoTitle.textContent = r ? (r.title || "Untitled") : "Nothing yet";
    infoText.textContent = r ? (r.description || "") : "Your design, its colours and its versions will show here.";
    infoPalette.replaceChildren();
    for (const hex of (r && r.palette) || []) {
      const sw = el("span", `width: 28px; height: 28px; border-radius: 50%; border: 1px solid ${C.line}; background: ${hex}`);
      sw.title = hex;
      infoPalette.append(sw);
    }
    for (const b of [pngButton, primaryExport]) { b.disabled = !r; b.style.opacity = r ? "1" : "0.45"; b.style.cursor = r ? "pointer" : "default"; }
    versionList.replaceChildren();
    const done = state.versions.filter((v) => v.status === "completed");
    if (!done.length) versionList.append(el("p", `margin: 0; font-size: 14px; color: ${C.sec}`, "No versions yet."));
    done.forEach((v, i) => {
      const on = r && v.id === r.id;
      const b = el("button", `display: flex; justify-content: space-between; align-items: center; width: 100%; min-height: 40px; padding: 0 12px; background: ${on ? C.ground : C.panel}; border: 1px solid ${C.line}; border-radius: 10px; color: ${C.ink}; font: inherit; font-weight: ${on ? 600 : 400}; cursor: pointer; text-align: left`);
      b.type = "button";
      b.append(el("span", "", i === 0 ? "Original" : `Revision ${i}`), el("span", `font-size: 13px; color: ${C.sec}`, on ? "Showing" : "Open"));
      b.disabled = state.busy;
      b.addEventListener("click", () => openJob(v.id));
      versionList.append(b);
    });
  }

  // ---------------------------------------------------------------- voice bar: brief, Create, Revise, status

  voice.value = "";
  voice.placeholder = "Say or type what to make…";
  const buttonBase = "height: 48px; padding: 0 20px; border-radius: 10px; font: inherit; font-weight: 600; cursor: pointer; white-space: nowrap";
  const createBtn = el("button", `${buttonBase}; background: ${C.primaryBg}; border: none; color: ${C.primaryFg}`, "Create");
  const reviseBtn = el("button", `${buttonBase}; background: ${C.panel}; border: 1px solid ${C.line}; color: ${C.ink}`, "Revise");
  createBtn.type = reviseBtn.type = "button";
  footer.insertBefore(createBtn, status);
  footer.insertBefore(reviseBtn, status);

  function say(text, problem) {
    status.textContent = text;
    status.style.color = problem ? C.warn : C.sec;
    status.style.whiteSpace = "normal";
    status.style.maxWidth = "320px";
  }

  function paintControls() {
    const canAct = state.available && !state.busy;
    createBtn.disabled = !canAct;
    reviseBtn.disabled = !canAct || !state.record;
    for (const b of [createBtn, reviseBtn]) { b.style.opacity = b.disabled ? "0.45" : "1"; b.style.cursor = b.disabled ? "default" : "pointer"; }
    createBtn.textContent = `Create ${PRODUCTS[state.product].toLowerCase()}`;
    reviseBtn.title = state.record ? "Change the design that is showing, using what you typed" : "Open or create a design first";
    voice.disabled = state.busy;
  }

  // The mic uses the browser's own dictation where it exists; it only fills the text box.
  const mic = $("button", footer);
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (Recognition) {
    let listening = null;
    mic.setAttribute("aria-label", "Dictate");
    mic.addEventListener("click", () => {
      if (listening) { listening.stop(); return; }
      listening = new Recognition();
      listening.interimResults = true;
      listening.onresult = (e) => { voice.value = [...e.results].map((r) => r[0].transcript).join(" "); };
      listening.onend = () => { listening = null; say(state.available ? "Ready" : "Design service is not running"); };
      listening.onerror = () => say("Dictation is not available here. Type instead.", true);
      listening.start();
      say("Listening…");
    });
  } else {
    mic.setAttribute("aria-label", "Dictation is not available in this browser");
    mic.title = "Dictation is not available in this browser. Type instead.";
  }

  // ---------------------------------------------------------------- the design service

  async function request(path, data) {
    const options = { signal: AbortSignal.timeout(15000), cache: "no-store" };
    if (data) Object.assign(options, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    let response;
    try { response = await fetch(new URL(path, API), options); }
    catch { throw new Error("The design service is not reachable. Is it running on port 4174?"); }
    let result = {};
    try { result = await response.json(); } catch { /* not JSON */ }
    if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : `The design service refused the request (${response.status}).`);
    return result;
  }

  // Turn a finished job into what the page shows, checking the id and that the art link points at the service.
  function toRecord(job) {
    if (!job || !ID.test(job.id || "") || !Object.hasOwn(PRODUCTS, job.product) || typeof job.art_url !== "string") {
      throw new Error("The finished design did not include artwork.");
    }
    const url = new URL(job.art_url, API);
    if (url.origin !== API.origin || url.pathname !== `${PATH}/${job.id}/art`) throw new Error("The design service returned an unexpected artwork link.");
    url.search = ""; url.hash = "";
    const downloadUrl = new URL(url); downloadUrl.searchParams.set("download", "1");
    const r = job.result || {};
    const palette = Array.isArray(r.palette) ? r.palette.filter((h) => /^#[0-9a-fA-F]{3,8}$/.test(h)).slice(0, 6) : [];
    return { id: job.id, product: job.product, title: typeof r.title === "string" ? r.title : "", description: typeof r.description === "string" ? r.description : "", palette, url: url.href, downloadUrl: downloadUrl.href };
  }

  async function follow(job, started) {
    const deadline = Date.now() + 15 * 60 * 1000;
    for (;;) {
      if (!job || !ID.test(job.id || "")) throw new Error("The design service returned an unexpected reply.");
      if (job.status === "completed") return toRecord(job);
      if (job.status === "failed") throw new Error(typeof job.error === "string" && job.error ? job.error : "The design failed.");
      if (Date.now() >= deadline) throw new Error("Still running after 15 minutes. Reload to check again.");
      say(`${job.status === "queued" ? "Queued" : "Designing"}… ${Math.round((Date.now() - started) / 1000)} s`);
      await new Promise((resolve) => setTimeout(resolve, 1300));
      const id = job.id;
      job = (await request(`${PATH}/${id}`)).job;
      if (!job || job.id !== id) throw new Error("The design update was not available.");
    }
  }

  async function loadVersions(id) {
    try {
      const { versions } = await request(`${PATH}/${id}/versions`);
      state.versions = Array.isArray(versions) ? versions.filter((v) => v && ID.test(v.id || "")) : [];
    } catch { state.versions = []; }
  }

  function remember(record) {
    try { localStorage.setItem(`voiceforge:last:${record.product}`, record.id); localStorage.setItem("voiceforge:product", record.product); } catch { /* private mode */ }
  }

  function paint() {
    title.textContent = PRODUCTS[state.product];
    document.title = `VoiceForge — ${state.record && state.record.title ? state.record.title + " · " : ""}${PRODUCTS[state.product]}`;
    paintRows(); showArt(state.record); paintInfo(); paintControls();
  }

  async function show(record) {
    state.product = record.product; state.record = record;
    remember(record);
    await loadVersions(record.id);
    history.replaceState(null, "", `?job=${record.id}`);
    paint();
  }

  // One paid request per click. Revise builds on the design that is showing.
  async function submit(revise) {
    if (state.busy || !state.available) return;
    const brief = voice.value.trim();
    if (revise && !state.record) return;
    if (revise && brief.length < 3) { say("Type what to change first.", true); voice.focus(); return; }
    const body = { product: state.product };
    if (brief) body.brief = brief;
    if (revise) body.previous_id = state.record.id;
    state.busy = true; paint();
    const started = Date.now();
    say("Sending…");
    try {
      const { job } = await request(PATH, body);
      const record = await follow(job, started);
      await show(record);
      voice.value = "";
      say(`Done in ${Math.round((Date.now() - started) / 1000)} s`);
    } catch (err) {
      say(err.message || "Something went wrong.", true);
    } finally {
      state.busy = false; paint();
    }
  }

  async function openJob(id) {
    if (!ID.test(id) || state.busy) return;
    state.busy = true; paintControls(); say("Opening…");
    try {
      const { job } = await request(`${PATH}/${id}`);
      if (!job || job.id !== id) throw new Error("That design could not be opened.");
      if (job.status !== "completed") throw new Error(job.status === "failed" ? "That design failed and has no artwork." : "That design is still being made.");
      await show(toRecord(job));
      say("Ready");
    } catch (err) {
      say(err.message, true);
    } finally {
      state.busy = false; paint();
    }
  }

  async function selectProduct(key) {
    if (state.busy || !Object.hasOwn(PRODUCTS, key)) return;
    state.product = key; state.record = null; state.versions = [];
    try { localStorage.setItem("voiceforge:product", key); } catch { /* private mode */ }
    history.replaceState(null, "", `?product=${key}`);
    paint();
    let last = null;
    try { last = localStorage.getItem(`voiceforge:last:${key}`); } catch { /* private mode */ }
    if (last && ID.test(last) && state.available) await openJob(last);
    else say(state.available ? "Ready" : "Design service is not running", !state.available);
  }

  createBtn.addEventListener("click", () => submit(false));
  reviseBtn.addEventListener("click", () => submit(true));
  voice.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(false); });

  // ---------------------------------------------------------------- start

  (async function start() {
    paint();
    say("Checking the design service…");
    try { state.available = (await request(PATH)).available === true; }
    catch (err) { state.available = false; say(err.message, true); paint(); return; }
    if (!state.available) { say("The design service is running but not ready to design.", true); paint(); return; }

    const params = new URLSearchParams(location.search);
    const job = params.get("job"), product = params.get("product"), brief = params.get("brief");
    if (brief) voice.value = brief.slice(0, 1500);
    if (job && ID.test(job)) { await openJob(job); return; }
    let start = product;
    if (!Object.hasOwn(PRODUCTS, start || "")) { try { start = localStorage.getItem("voiceforge:product"); } catch { start = null; } }
    await selectProduct(Object.hasOwn(PRODUCTS, start || "") ? start : "tee");
    if (brief) { say("Press Create to make it."); voice.focus(); }
  })();
})();
