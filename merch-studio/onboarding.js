// The product structure from IDEA.md section 2, in the browser:
//   Main flow: 1 Organisation → 2 Merch ideas → 3 Design → 4 Suppliers → 5 Promotion
//   Tabs:      Brand imports · Assets · Venue
// Design is a 2D stand-in for the 3D studio; Suppliers and Venue hand off what they'll need.
// Shared drawing and storage live in merch-core.js (window.VF).

(function () {
  "use strict";

  const VF = window.VF;
  const { esc, PRODUCTS, ORDER, COLOURS, BLACK, WHITE } = VF;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const state = VF.loadState();
  const save = () => VF.saveState(state);
  const item = (key) => VF.itemSettings(state, key);
  const stageColour = () => getComputedStyle(document.documentElement).getPropertyValue("--stage").trim() || "#e9e9e6";
  const product = (key, uid) => VF.productSvg(state, key, uid, { stage: stageColour() });
  const listJoin = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
  const people = () => (state.headcount ? `${Number(state.headcount).toLocaleString()} people` : "");
  const money = (n) => `$${Number(n).toLocaleString()}`;

  // Brand colours: the logo's own, plus any added in Brand imports.
  function brandColours() {
    const fromLogo = (state.logo && state.logoKind !== "generated" && state.logo.colours) || [];
    return [...new Set([...fromLogo, ...state.extraColours].map((h) => h.toLowerCase()))];
  }
  function nameOf(hex) {
    const i = brandColours().indexOf(hex.toLowerCase());
    return COLOURS.some(([, h]) => h.toLowerCase() === hex.toLowerCase()) || i < 0 ? VF.colourName(hex) : `Brand colour ${i + 1}`;
  }
  const palette = () => [...COLOURS, ...brandColours().map((h, i) => [`Brand colour ${i + 1}`, h])];

  // ================================================================== logo (Organisation and Brand imports)

  const ACCEPT = "image/png,image/jpeg,image/svg+xml,image/webp";
  const blocks = $$("[data-logo-block]").map((root) => {
    const where = root.dataset.logoBlock;
    root.innerHTML = `
      <div class="drop" data-part="drop">
        <div class="drop-preview" data-part="preview"><span>No logo yet</span></div>
        <div class="drop-body">
          <p class="hint" id="${where}-logo-hint">PNG, JPG, SVG or WebP. Drop it here or choose a file.${where === "org" ? " It's saved to Brand imports. No logo? We'll make one from your name." : ""}</p>
          <div class="drop-actions">
            <button type="button" class="btn" data-part="pick" aria-describedby="${where}-logo-hint">Choose a logo file</button>
            <input type="file" data-part="file" accept="${ACCEPT}" hidden>
            <button type="button" class="btn plain" data-part="example">Use the example logo</button>
            <button type="button" class="btn plain" data-part="clear" hidden>Remove logo</button>
          </div>
          <label class="check" data-part="bgwrap" hidden><input type="checkbox" data-part="bg"> Remove the white background</label>
          <p class="error" data-part="error" role="alert" hidden></p>
        </div>
      </div>`;
    const part = (name) => root.querySelector(`[data-part="${name}"]`);
    return { root, part };
  });

  function paintLogoBlocks() {
    const shown = state.logo && (state.logoKind === "upload" || state.logoKind === "example");
    for (const { part } of blocks) {
      const preview = part("preview");
      preview.replaceChildren();
      if (shown) {
        const img = document.createElement("img");
        img.src = state.logo.url;
        img.alt = state.logoKind === "example" ? "The example logo: Tokyo Jazz" : "Your logo";
        preview.append(img);
      } else {
        const span = document.createElement("span");
        span.textContent = state.logoKind === "generated" ? "Made from your name" : "No logo yet";
        preview.append(span);
      }
      part("clear").hidden = !shown;
      part("example").hidden = state.logoKind === "example";
      part("bgwrap").hidden = !(state.logoKind === "upload" && state.logo && state.logo.whiteBg);
      part("bg").checked = state.removeBg;
    }
  }
  function sayLogo(block, text) { const e = block.part("error"); e.textContent = text; e.hidden = !text; }
  function logoChanged() { paintLogoBlocks(); if (!views.brand.hidden) paintBrand(); }

  async function takeFile(block, file) {
    if (!file) return;
    sayLogo(block, "");
    const before = { logoRaw: state.logoRaw, logoKind: state.logoKind, removeBg: state.removeBg, logo: state.logo };
    try {
      state.logoRaw = await VF.rasterize(file);
      state.logoKind = "upload";
      state.removeBg = true; // try it by default; the checkbox turns it off
      await VF.buildLogo(state);
      if (!state.logo.whiteBg) state.removeBg = false;
      logoChanged();
      if (!save()) sayLogo(block, "Your logo is too large to keep after you leave this page, but it works for now.");
    } catch (err) {
      Object.assign(state, before);
      sayLogo(block, err.message || "That image couldn't be used.");
      block.part("file").value = "";
    }
  }

  for (const block of blocks) {
    const { part } = block;
    part("pick").addEventListener("click", () => part("file").click());
    part("file").addEventListener("change", () => takeFile(block, part("file").files[0]));
    const drop = part("drop");
    for (const ev of ["dragenter", "dragover"]) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); });
    for (const ev of ["dragleave", "drop"]) drop.addEventListener(ev, () => drop.classList.remove("over"));
    drop.addEventListener("drop", (e) => { e.preventDefault(); takeFile(block, e.dataTransfer.files[0]); });
    part("bg").addEventListener("change", async () => { state.removeBg = part("bg").checked; await VF.buildLogo(state); logoChanged(); save(); });
    part("clear").addEventListener("click", () => {
      Object.assign(state, { logoRaw: null, logoKind: null, logo: null, removeBg: false });
      part("file").value = ""; logoChanged(); save(); part("pick").focus();
    });
    // The example logo fills in the example event's name too, if nothing's typed yet.
    part("example").addEventListener("click", async () => {
      sayLogo(block, "");
      state.logoKind = "example"; state.removeBg = false;
      if (!state.org) {
        state.org = fields.org.value = VF.EXAMPLE.org;
        state.eventType = fields.eventType.value = VF.EXAMPLE.eventType;
        if (!state.merchTouched) state.merch = VF.SUGGEST[state.eventType].slice();
        showOrgError(false);
      }
      await VF.buildLogo(state);
      logoChanged(); save(); paintNav();
      part("clear").focus();
    });
  }

  // ================================================================== 1. Organisation

  const fields = { org: $("#org"), eventType: $("#event-type"), headcount: $("#headcount"), date: $("#date"), budget: $("#budget"), goal: $("#goal") };
  fields.eventType.addEventListener("change", () => {
    state.eventType = fields.eventType.value;
    if (!state.merchTouched) state.merch = VF.SUGGEST[state.eventType].slice();
    save();
  });
  for (const k of ["org", "headcount", "date", "budget", "goal"]) {
    fields[k].addEventListener("input", () => { state[k] = fields[k].value.trim(); if (k === "org" && state.org) showOrgError(false); save(); });
  }
  function showOrgError(on) { $("#org-error").hidden = !on; fields.org.setAttribute("aria-invalid", on ? "true" : "false"); }

  $("#org-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const summary = $("#error-summary");
    state.org = fields.org.value.trim();
    if (!state.org) { showOrgError(true); summary.textContent = "Add your organisation's name."; summary.hidden = false; fields.org.focus(); return; }
    summary.hidden = true; showOrgError(false);
    if (!state.logoKind || state.logoKind === "generated") { state.logoKind = "generated"; await VF.buildLogo(state); } // the wordmark follows the name
    save();
    go("ideas");
  });

  // ================================================================== 2. Merch ideas

  const ideasGrid = $("#ideas"), customList = $("#custom-list"), customName = $("#custom-name"), creative = $("#creative");
  const sourceLine = $("#ideas-source"), retry = $("#ideas-retry");
  const FIT_LABEL = { strong: "Strong fit", good: "Good fit", okay: "Okay fit" }, FIT_RANK = { strong: 0, good: 1, okay: 2 };

  // Gemini ranks the ideas through /api/merch/ideas (backend/ideation.py). The built-in rules are
  // the fallback: no server, no key, a failed call, or while Gemini is still answering.
  const briefFor = () => JSON.stringify({
    org: state.org, event_type: state.eventType,
    headcount: Number(state.headcount) || null, budget: state.budget === "" ? null : Number(state.budget),
    date: state.date, goal: state.goal, brand_colours: brandColours().slice(0, 8),
  });
  const aiFresh = () => !!(state.ai && state.ai.brief === briefFor());
  let asking = null, lastAsked = null, problem = "";

  function ruleIdeas() {
    return ORDER.map((key) => ({ key, why: VF.IDEAS[key].why, fit: VF.fitFor(state.eventType, key).split(" ")[0].toLowerCase(), cost: VF.IDEAS[key].cost.toLowerCase() }))
      .sort((a, b) => FIT_RANK[a.fit] - FIT_RANK[b.fit]);
  }
  function ideaList() {
    const rules = ruleIdeas();
    if (!aiFresh()) return rules;
    const ai = state.ai.ideas.map((i) => ({ ...i, cost: i.cost || VF.IDEAS[i.key].cost.toLowerCase() }));
    return [...ai, ...rules.filter((r) => !ai.some((a) => a.key === r.key)).map((r) => ({ ...r, fit: "okay" }))];
  }

  async function askGemini(force) {
    const brief = briefFor();
    if (asking === brief || (!force && (aiFresh() || lastAsked === brief))) return;
    asking = brief; paintSource();
    try {
      const resp = await fetch("/api/merch/ideas", { method: "POST", headers: { "Content-Type": "application/json" }, body: brief, signal: AbortSignal.timeout(45000) });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok || !Array.isArray(data.ideas)) throw new Error(data.reason || (resp.status === 404 || resp.status === 405 || resp.status === 501 ? "no_backend" : "gemini_failed"));
      const ideas = data.ideas.filter((i) => i && PRODUCTS[i.key] && typeof i.why === "string")
        .map((i) => ({ key: i.key, why: i.why.slice(0, 160), fit: FIT_LABEL[i.fit] ? i.fit : "good", cost: ["low", "medium", "high"].includes(i.cost) ? i.cost : null }));
      const creativeIdeas = (Array.isArray(data.creative) ? data.creative : []).filter((c) => c && typeof c.name === "string" && typeof c.why === "string")
        .slice(0, 4).map((c) => ({ name: c.name.slice(0, 40), why: c.why.slice(0, 160) }));
      if (!ideas.length) throw new Error("gemini_failed");
      state.ai = { brief, ideas, creative: creativeIdeas };
      // Until the organiser picks for themselves, start from Gemini's strong fits.
      const strong = ORDER.filter((k) => ideas.some((i) => i.key === k && i.fit === "strong"));
      if (!state.merchTouched && strong.length) state.merch = strong;
      problem = "";
      save();
    } catch (err) {
      problem = err && err.name === "TimeoutError" ? "timeout" : (err && err.message) || "gemini_failed";
    } finally {
      lastAsked = brief; asking = null;
      if (!views.ideas.hidden) paintIdeas(false);
      paintNav();
    }
  }
  retry.addEventListener("click", () => askGemini(true));

  function paintSource() {
    const messages = {
      not_configured: "Gemini isn't set up on this server yet, so these are built-in suggestions.",
      no_backend: "No server is connected, so these are built-in suggestions.",
      rate_limited: "Gemini has had a lot of requests from you just now, so these are built-in suggestions. Try again in a few minutes.",
      timeout: "Gemini took too long to answer, so these are built-in suggestions.",
    };
    if (asking) sourceLine.textContent = "Asking Gemini for ideas for your event…";
    else if (aiFresh()) sourceLine.textContent = "Ranked by Gemini for your event.";
    else if (problem) sourceLine.textContent = messages[problem] || "Gemini didn't answer, so these are built-in suggestions.";
    else sourceLine.textContent = "";
    retry.hidden = !!asking || aiFresh() || !problem || problem === "no_backend" || problem === "not_configured";
  }

  function paintIdeas(ask = true) {
    const type = VF.EVENT_TYPES[state.eventType].toLowerCase();
    $("#ideas-lede").textContent = `Suggested for a ${type}${people() ? ` of ${people()}` : ""}, with your logo on each. Select what to make.`;
    ideasGrid.replaceChildren();
    for (const idea of ideaList()) {
      const key = idea.key, fit = FIT_LABEL[idea.fit];
      const label = document.createElement("label");
      label.className = "idea";
      label.innerHTML = `<span class="pic" aria-hidden="true">${product(key, `i-${key}`)}</span>
        <span class="name">${esc(PRODUCTS[key].name)}</span>
        <p class="why">${esc(idea.why)}</p>
        <p class="facts"><strong>${fit}</strong> · Cost per person: ${esc(idea.cost)}</p>`;
      const box = document.createElement("input");
      box.type = "checkbox"; box.value = key; box.checked = state.merch.includes(key);
      box.setAttribute("aria-label", `${PRODUCTS[key].name}: ${fit.toLowerCase()}, ${idea.cost} cost per person. ${idea.why}`);
      box.addEventListener("change", () => {
        state.merchTouched = true;
        state.merch = ORDER.filter((k) => (k === key ? box.checked : state.merch.includes(k)));
        if (VF.hasPicks(state)) $("#ideas-error").hidden = true;
        save(); paintNav();
      });
      label.prepend(box);
      ideasGrid.append(label);
    }
    paintCustom();
    paintSource();
    if (ask) askGemini(false);
  }

  function paintCustom() {
    customList.replaceChildren();
    state.customItems.forEach((c, i) => {
      const li = document.createElement("li");
      const name = document.createElement("span"); name.textContent = c.name;
      const rm = document.createElement("button");
      rm.type = "button"; rm.className = "btn plain small"; rm.textContent = "Remove";
      rm.setAttribute("aria-label", `Remove ${c.name}`);
      rm.addEventListener("click", () => { state.customItems.splice(i, 1); save(); paintCustom(); paintNav(); customName.focus(); });
      li.append(name, rm);
      customList.append(li);
    });
    creative.replaceChildren();
    // Gemini's creative extras for this event when it has them, else a standard few.
    const extras = aiFresh() && state.ai.creative.length ? state.ai.creative : VF.CREATIVE.map((name) => ({ name, why: "" }));
    for (const { name, why } of extras) {
      if (state.customItems.some((c) => c.name.toLowerCase() === name.toLowerCase())) continue;
      const b = document.createElement("button");
      b.type = "button"; b.className = "btn small"; b.textContent = `Add ${name.toLowerCase()}`;
      if (why) { b.title = why; b.setAttribute("aria-label", `Add ${name.toLowerCase()}: ${why}`); }
      b.addEventListener("click", () => addCustom(name));
      creative.append(b);
    }
  }
  function addCustom(name) {
    name = name.trim().slice(0, 60);
    if (!name || state.customItems.length >= 12 || state.customItems.some((c) => c.name.toLowerCase() === name.toLowerCase())) return;
    state.customItems.push({ name, qty: "" });
    $("#ideas-error").hidden = true;
    save(); paintCustom(); paintNav();
  }
  $("#custom-add").addEventListener("click", () => { addCustom(customName.value); customName.value = ""; customName.focus(); });
  customName.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addCustom(customName.value); customName.value = ""; } });
  $("#ideas-next").addEventListener("click", () => {
    if (!VF.hasPicks(state)) { $("#ideas-error").hidden = false; ideasGrid.querySelector("input").focus(); return; }
    if (!state.merch.includes(state.current)) state.current = state.merch[0] || null;
    save();
    go(state.merch.length ? "design" : "suppliers");
  });

  // ================================================================== 3. Design (2D stand-in for the 3D studio)

  const list = $("#item-list"), stage = $("#stage"), title = $("#item-title"), sub = $("#item-sub");
  const swatches = $("#swatches"), custom = $("#custom-colour"), colourLabel = $("#colour-name"), brandNote = $("#brand-note");
  const modeGroup = $("#mode"), size = $("#size"), place = $("#place"), placeWrap = $("#place-wrap");
  const contrastLine = $("#contrast"), status = $("#status");

  function paintList() {
    list.replaceChildren();
    for (const key of state.merch) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "item-row";
      if (key === state.current) b.setAttribute("aria-current", "true");
      b.innerHTML = `<span class="thumb" aria-hidden="true">${product(key, `t-${key}`)}</span><span>${esc(PRODUCTS[key].name)}</span>`;
      b.addEventListener("click", () => { state.current = key; save(); paintDesign(); });
      list.append(b);
    }
    const note = $("#custom-note");
    note.hidden = !state.customItems.length;
    note.textContent = `${listJoin(state.customItems.map((c) => c.name))} ${state.customItems.length > 1 ? "go" : "goes"} straight to suppliers.`;
  }

  function paintSwatches() {
    const s = item(state.current), all = palette();
    brandNote.hidden = all.length === COLOURS.length;
    swatches.replaceChildren();
    for (const [name, hex] of all) {
      const wrap = document.createElement("label");
      wrap.className = "swatch"; wrap.title = name;
      const input = document.createElement("input");
      input.type = "radio"; input.name = "base"; input.value = hex;
      input.checked = hex.toLowerCase() === s.base.toLowerCase();
      input.setAttribute("aria-label", name);
      input.addEventListener("change", () => { item(state.current).base = hex; save(); paintDesign(); });
      const dot = document.createElement("span");
      dot.style.background = hex;
      wrap.append(input, dot);
      swatches.append(wrap);
    }
    custom.value = s.base;
    colourLabel.textContent = nameOf(s.base);
  }

  function paintStage() {
    const key = state.current, s = item(key), p = PRODUCTS[key];
    const { mode, contrast } = VF.logoFor(state, key);
    title.textContent = p.name;
    sub.textContent = [state.org, people()].filter(Boolean).join(" · ");
    stage.innerHTML = product(key, "main");
    const svg = stage.firstElementChild;
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `${nameOf(s.base)} ${p.name.toLowerCase()} with the ${state.org} logo in ${mode === "original" ? "its original colours" : mode}${p.areas.left && s.place === "left" ? " on the left chest" : ""}`);
    document.title = `VoiceForge — ${state.org} ${p.name.toLowerCase()}`;
    for (const b of $$("button", modeGroup)) b.setAttribute("aria-pressed", String(b.dataset.mode === s.mode));
    size.value = s.size;
    size.setAttribute("aria-valuetext", `${s.size} percent of the print area`);
    placeWrap.hidden = !p.areas.left;
    place.value = s.place;
    const r = contrast.toFixed(1);
    contrastLine.replaceChildren();
    if (contrast >= 3) {
      contrastLine.className = "contrast";
      const dot = document.createElement("span"); dot.className = "dot"; dot.setAttribute("aria-hidden", "true");
      const note = s.mode === "auto" && mode !== "original" ? ` Switched to ${mode} so it shows up.` : "";
      contrastLine.append(dot, `${contrast >= 4.5 ? "Easy to see" : "Readable, could be stronger"} (contrast ${r}:1).${note}`);
    } else {
      contrastLine.className = "contrast low";
      contrastLine.textContent = `Hard to see (contrast ${r}:1). Try Auto or another base colour.`;
    }
  }

  function paintDesign() {
    if (!state.merch.includes(state.current)) state.current = state.merch[0];
    paintList(); paintSwatches(); paintStage();
  }

  custom.addEventListener("input", () => { item(state.current).base = custom.value; colourLabel.textContent = nameOf(custom.value); paintStage(); paintList(); });
  custom.addEventListener("change", () => { save(); paintSwatches(); });
  modeGroup.addEventListener("click", (e) => { const b = e.target.closest("button[data-mode]"); if (b) { item(state.current).mode = b.dataset.mode; save(); paintStage(); paintList(); } });
  size.addEventListener("input", () => { item(state.current).size = Number(size.value); paintStage(); });
  size.addEventListener("change", () => { save(); paintList(); });
  place.addEventListener("change", () => { item(state.current).place = place.value; save(); paintStage(); paintList(); });
  $("#apply-all").addEventListener("click", () => {
    const hex = item(state.current).base;
    for (const key of state.merch) item(key).base = hex;
    save(); paintDesign();
    status.textContent = `${nameOf(hex)} is now the base colour for all ${state.merch.length} items.`;
  });

  async function downloadMockup(key, say) {
    const [, , vw, vh] = PRODUCTS[key].vb.split(" ").map(Number);
    const name = `${VF.slug(state.org)}-${VF.slug(PRODUCTS[key].name)}.png`;
    say("Preparing the PNG…");
    try { await VF.svgToPng(VF.productSvg(state, key, "dl"), 1600, 1600 * (vh / vw), name, "#e9e9e6"); say(`Saved ${name}.`); }
    catch { say("This browser couldn't make the PNG. Try Chrome or Firefox."); }
  }
  $("#download").addEventListener("click", () => downloadMockup(state.current, (t) => { status.textContent = t; }));

  // ================================================================== 4. Suppliers (hand-off for supplier search)

  const orderBody = $("#order-body"), orderStatus = $("#order-status");
  const qtyOf = (s) => s.qty || state.headcount || "";
  const placeText = (key) => (PRODUCTS[key].areas.left ? (item(key).place === "left" ? "Left chest" : "Centre chest") : "Front");
  const modeText = (mode) => (mode === "original" ? "full-colour logo" : `${mode} logo`);

  function qtyInput(label, holder) {
    const input = document.createElement("input");
    input.type = "number"; input.min = "1"; input.max = "100000"; input.inputMode = "numeric";
    input.value = qtyOf(holder); input.placeholder = "Quantity";
    input.setAttribute("aria-label", `${label} quantity`);
    input.addEventListener("input", () => { holder.qty = /^\d{1,6}$/.test(input.value) ? input.value : ""; save(); });
    return input;
  }

  function paintSuppliers() {
    const parts = [];
    if (state.headcount) parts.push(`Quantities start at your headcount (${Number(state.headcount).toLocaleString()}).`);
    else parts.push("Add a quantity for each item.");
    if (state.budget) parts.push(`Budget: ${money(state.budget)}.`);
    $("#order-lede").textContent = parts.join(" ");
    orderBody.replaceChildren();
    for (const key of state.merch) {
      const s = item(key), { mode } = VF.logoFor(state, key);
      const tr = document.createElement("tr");
      tr.innerHTML = `<td class="item"><span class="thumb" aria-hidden="true">${product(key, `o-${key}`)}</span>${esc(PRODUCTS[key].name)}</td>
        <td><span class="chip" style="background:${s.base}" aria-hidden="true"></span>${esc(nameOf(s.base))}</td>
        <td>${esc(placeText(key))}, ${esc(modeText(mode))}</td><td></td>`;
      tr.lastElementChild.append(qtyInput(PRODUCTS[key].name, s));
      orderBody.append(tr);
    }
    for (const c of state.customItems) {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td class="item"><span class="thumb" aria-hidden="true"></span>${esc(c.name)}</td><td>Ask the supplier</td><td>Logo, ask the supplier</td><td></td>`;
      tr.lastElementChild.append(qtyInput(c.name, c));
      orderBody.append(tr);
    }
  }

  function orderCsv() {
    const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = ["Item", "Quantity", "Base colour", "Base colour hex", "Logo colour", "Print placement", "Logo size (% of print area)", "Organisation", "Event date", "Budget", "Venue"];
    const rows = state.merch.map((key) => {
      const s = item(key), { mode } = VF.logoFor(state, key);
      return [PRODUCTS[key].name, qtyOf(s), nameOf(s.base), s.base, mode, placeText(key), s.size, state.org, state.date, state.budget, state.venue.building];
    });
    for (const c of state.customItems) rows.push([c.name, qtyOf(c), "", "", "", "", "", state.org, state.date, state.budget, state.venue.building]);
    return [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  }
  const saveCsv = (say) => { const name = `${VF.slug(state.org)}-merch-order.csv`; VF.downloadBlob(new Blob([orderCsv()], { type: "text/csv" }), name); say(`Saved ${name}.`); };
  async function saveLogo(say) {
    if (!state.logo) return;
    const name = `${VF.slug(state.org)}-logo.png`;
    VF.downloadBlob(await (await fetch(state.logo.url)).blob(), name);
    say(`Saved ${name}.`);
  }
  $("#order-csv").addEventListener("click", () => saveCsv((t) => { orderStatus.textContent = t; }));
  $("#order-logo").addEventListener("click", () => saveLogo((t) => { orderStatus.textContent = t; }));

  // ================================================================== 5. Promotion

  const P = state.promote, V = state.venue;
  const promoList = $("#promo-list"), promoStage = $("#promo-stage"), promoStatus = $("#promo-status"), posterColour = $("#p-colour");
  const PROMOS = { poster: "Event poster", sign: "Wayfinding poster", website: "Event website" };
  const giveaways = () => state.merch.filter((k) => k !== "poster");
  const defaultHeadline = () => {
    const names = giveaways().slice(0, 3).map((k) => PRODUCTS[k].name.toLowerCase().replace("t-shirt", "T-shirt"));
    return names.length ? `Free ${listJoin(names)} for every attendee` : `Join us at ${state.org}`;
  };
  // Rough fit: Bricolage at weight 700 averages about 0.56 em per character.
  const fitSize = (text, width, max, min = 18) => Math.max(min, Math.min(max, Math.floor(width / (Math.max(text.length, 1) * 0.56))));
  function wrap(text, maxChars, maxLines) {
    const lines = [];
    let line = "";
    for (const w of text.split(/\s+/).filter(Boolean)) {
      if ((line + " " + w).trim().length > maxChars && line) { lines.push(line); line = w; } else line = (line + " " + w).trim();
    }
    if (line) lines.push(line);
    if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "…"); }
    return lines;
  }
  // QR code as SVG squares on a white plate, so it scans on any poster colour.
  function qrSvg(text, x, y, size) {
    if (typeof window.qrcode !== "function" || !text) return "";
    const qr = window.qrcode(0, "M");
    qr.addData(text); qr.make();
    const n = qr.getModuleCount(), cell = size / (n + 4);
    let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) d += `M${(x + (c + 2) * cell).toFixed(2)} ${(y + (r + 2) * cell).toFixed(2)}h${cell.toFixed(2)}v${cell.toFixed(2)}h-${cell.toFixed(2)}z`;
    }
    return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="8" fill="#ffffff"/><path d="${d}" fill="#000000"/>`;
  }
  const HEAD = "font-family=\"'Bricolage Grotesque', system-ui, sans-serif\" font-weight=\"700\"";
  const BODY = "font-family=\"'IBM Plex Sans', system-ui, sans-serif\"";
  const posterBase = () => P.posterBase || (state.merch.includes("poster") ? item("poster").base : BLACK);

  function posterSvg(uid) {
    const base = posterBase(), ink = VF.inkOn(base);
    const logo = VF.logoImage(state, VF.logoChoice(state, base), { x: 150, y: 56, w: 300, h: 200 }, uid);
    const org = state.org, orgSize = fitSize(org, 520, 64);
    const lines = wrap(P.headline || defaultHeadline(), 28, 2);
    const details = [VF.formatDate(state.date), V.building, V.room].filter(Boolean).join(" · ");
    const items = giveaways().slice(0, 4), cellW = Math.min(150, 520 / Math.max(items.length, 1)), start = 300 - (cellW * items.length) / 2;
    const row = items.map((k, i) => VF.productSvg(state, k, `${uid}-${k}`, { stage: base, box: { x: (start + i * cellW + 6).toFixed(1), y: 560, w: (cellW - 12).toFixed(1), h: 160 } })).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 848">${VF.monoFilters(uid)}
      <rect width="600" height="848" fill="${base}"/>${logo}
      <g fill="${ink}" text-anchor="middle">
        <text x="300" y="${320 + orgSize * 0.4}" ${HEAD} font-size="${orgSize}" letter-spacing="-1">${esc(org)}</text>
        ${lines.map((l, i) => `<text x="300" y="${420 + i * 40}" ${BODY} font-weight="600" font-size="32">${esc(l)}</text>`).join("")}
        <text x="300" y="${lines.length > 1 ? 520 : 480}" ${BODY} font-size="20" opacity="0.9">${esc(details)}</text>
      </g>${row}
      <text x="300" y="800" text-anchor="middle" fill="${ink}" ${BODY} font-size="16" opacity="0.85">${esc([VF.EVENT_TYPES[state.eventType], people()].filter(Boolean).join(" · "))}</text>
    </svg>`;
  }

  const SIGN = { light: { bg: "#ffffff", ink: BLACK }, dark: { bg: BLACK, ink: "#ffffff" }, yellow: { bg: "#ffd60a", ink: BLACK } };
  function signSvg(uid) {
    const { bg, ink } = SIGN[P.signStyle];
    const logo = VF.logoImage(state, VF.logoChoice(state, bg), { x: 40, y: 40, w: 150, h: 96 }, uid);
    const rot = { right: 0, down: 90, left: 180, up: -90 }[P.direction];
    const building = V.building || "Building", room = V.room || "";
    const qr = qrSvg(VF.safeUrl(V.link), 440, 670, 120);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 848">${VF.monoFilters(uid)}
      <rect width="600" height="848" fill="${bg}" stroke="${VF.mix(bg, "#000000", 0.2)}" stroke-width="2"/>${logo}
      <text x="210" y="100" fill="${ink}" ${HEAD} font-size="${fitSize(state.org, 350, 34, 16)}">${esc(state.org)}</text>
      <path transform="translate(300 350) rotate(${rot})" d="M-150 -45H40V-120L160 0L40 120V45H-150Z" fill="${ink}"/>
      <g fill="${ink}" text-anchor="middle">
        <text x="300" y="580" ${HEAD} font-size="${fitSize(building, 520, 64, 28)}" letter-spacing="-1">${esc(building)}</text>
        ${room ? `<text x="300" y="640" ${BODY} font-weight="600" font-size="${fitSize(room, 520, 44, 22)}">${esc(room)}</text>` : ""}
      </g>
      <text x="40" y="${qr ? 740 : 760}" fill="${ink}" ${BODY} font-weight="500" font-size="22">This way to</text>
      <text x="40" y="${qr ? 772 : 792}" fill="${ink}" ${BODY} font-weight="600" font-size="${fitSize(state.org, qr ? 360 : 520, 26, 16)}">${esc(state.org)}</text>
      ${qr}${qr ? `<text x="500" y="818" fill="${ink}" text-anchor="middle" ${BODY} font-size="15">Scan for the map</text>` : ""}
    </svg>`;
  }

  function siteHtml() {
    const org = esc(state.org);
    const logoUrl = VF.logoChoice(state, WHITE).url;
    const brand = brandColours()[0];
    const accent = brand && VF.ratio(VF.lum(brand), VF.lum(WHITE)) >= 4.5 ? brand : BLACK;
    const reg = VF.safeUrl(P.register), map = VF.safeUrl(V.link);
    const meta = [VF.EVENT_TYPES[state.eventType], VF.formatDate(state.date), V.building].filter(Boolean).map(esc).join(" · ");
    const schedule = P.schedule.split("\n").map((l) => l.trim()).filter(Boolean);
    const cards = giveaways().map((k) => `<figure>${VF.productSvg(state, k, `w-${k}`, { stage: "#f3f3f1" })}<figcaption>${esc(PRODUCTS[k].name)}</figcaption></figure>`).join("");
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${org}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700&family=IBM+Plex+Sans:wght@400;600&display=swap">
<style>
*{box-sizing:border-box}body{margin:0;background:#fff;color:#121314;font:16px/1.55 'IBM Plex Sans',system-ui,sans-serif}
.wrap{max-width:960px;margin:0 auto;padding:0 20px}header{padding:20px 0}header img{height:56px;width:auto;display:block}
h1,h2{font-family:'Bricolage Grotesque',system-ui,sans-serif;letter-spacing:-0.02em;line-height:1.05}
.hero{padding:40px 0 56px}.hero h1{font-size:clamp(40px,8vw,72px);margin:0 0 12px}.meta{color:#5a5d63;font-size:18px;margin:0 0 16px}
.goal{max-width:620px;margin:0 0 28px}.cta{display:inline-flex;align-items:center;height:52px;padding:0 28px;border-radius:10px;background:${accent};color:#fff;font-weight:600;text-decoration:none}
.cta.muted{background:#e9e9e6;color:#121314}section{padding:40px 0;border-top:1px solid #dededa}h2{font-size:32px;margin:0 0 20px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:16px}figure{margin:0;background:#f3f3f1;border-radius:14px;padding:16px}
figure svg{width:100%;height:auto;display:block}figcaption{font-weight:600;margin-top:8px}ul{padding-left:20px;margin:0}li{margin:6px 0}
a{color:#121314}footer{padding:32px 0;color:#5a5d63;font-size:14px;border-top:1px solid #dededa}
</style></head><body><div class="wrap">
<header>${logoUrl ? `<img src="${logoUrl}" alt="${org} logo">` : ""}</header>
<div class="hero"><h1>${org}</h1>${meta ? `<p class="meta">${meta}</p>` : ""}${state.goal ? `<p class="goal">${esc(state.goal)}</p>` : ""}
${reg ? `<a class="cta" href="${esc(reg)}" target="_blank" rel="noopener">Register</a>` : `<span class="cta muted">Registration opens soon</span>`}</div>
${cards ? `<section><h2>Merch for every attendee</h2><div class="grid">${cards}</div></section>` : ""}
${schedule.length ? `<section><h2>Schedule</h2><ul>${schedule.map((l) => `<li>${esc(l)}</li>`).join("")}</ul></section>` : ""}
${V.building || V.room || map ? `<section><h2>Getting there</h2><p>${[V.building, V.room].filter(Boolean).map(esc).join(", ")}</p>${map ? `<p><a href="${esc(map)}" target="_blank" rel="noopener">Open the map</a></p>` : ""}</section>` : ""}
<footer>${org}${people() ? ` · ${people()}` : ""}</footer>
</div></body></html>`;
  }

  const WEB_ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="6" y="10" width="52" height="44" rx="6" fill="#ffffff" stroke="#121314" stroke-width="2"/><path d="M6 20h52" stroke="#121314" stroke-width="2"/><rect x="14" y="28" width="24" height="5" rx="2" fill="#121314"/><rect x="14" y="38" width="14" height="6" rx="3" fill="#f04e23"/></svg>`;
  const promoSvg = (key, uid) => (key === "poster" ? posterSvg(uid) : key === "sign" ? signSvg(uid) : WEB_ICON);

  function paintPromoList() {
    promoList.replaceChildren();
    for (const [key, label] of Object.entries(PROMOS)) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "item-row";
      if (key === P.current) b.setAttribute("aria-current", "true");
      b.innerHTML = `<span class="thumb" aria-hidden="true">${promoSvg(key, `pt-${key}`)}</span><span>${label}</span>`;
      b.addEventListener("click", () => { P.current = key; save(); paintPromotion(); });
      promoList.append(b);
    }
  }

  function paintPromoStage() {
    const key = P.current;
    $("#promo-heading").textContent = PROMOS[key];
    $("#promo-sub").textContent = state.org;
    document.title = `VoiceForge — ${state.org} ${PROMOS[key].toLowerCase()}`;
    $("#this-title").textContent = { poster: "This poster", sign: "This poster", website: "This website" }[key];
    for (const box of $$("[data-for]")) box.hidden = box.dataset.for !== key;
    $("#promo-png").textContent = key === "website" ? "Download website (HTML)" : "Download PNG";
    $("#promo-svg").hidden = key === "website";
    if (key === "website") {
      const frame = document.createElement("iframe");
      frame.title = `Preview of the ${state.org} event website`;
      frame.setAttribute("sandbox", "allow-popups allow-popups-to-escape-sandbox");
      frame.srcdoc = siteHtml();
      promoStage.replaceChildren(frame);
    } else {
      promoStage.innerHTML = promoSvg(key, "pm");
      const svg = promoStage.firstElementChild;
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", key === "poster"
        ? `Event poster for ${state.org}: ${P.headline || defaultHeadline()}`
        : `Wayfinding poster pointing ${P.direction === "up" ? "straight ahead" : P.direction} to ${state.org}${V.building ? `, ${V.building}` : ""}${V.room ? `, ${V.room}` : ""}`);
    }
    for (const b of $$("#p-dir button")) b.setAttribute("aria-pressed", String(b.dataset.dir === P.direction));
    for (const b of $$("#p-style button")) b.setAttribute("aria-pressed", String(b.dataset.style === P.signStyle));
  }

  function paintPosterColours() {
    const current = posterBase(), all = palette();
    if (!all.some(([, h]) => h.toLowerCase() === current.toLowerCase())) all.push([nameOf(current), current]);
    posterColour.replaceChildren(...all.map(([name, hex]) => { const o = new Option(name, hex); o.selected = hex.toLowerCase() === current.toLowerCase(); return o; }));
  }

  function paintPromotion() {
    paintFields();
    $("#p-headline").placeholder = defaultHeadline();
    paintPosterColours(); paintPromoList(); paintPromoStage();
  }

  // Venue details are shared by the Venue tab and the promotion step; promotion text lives on the step.
  function paintFields() {
    for (const input of $$("[data-venue]")) if (document.activeElement !== input) input.value = V[input.dataset.venue];
    for (const input of $$("[data-promote]")) if (document.activeElement !== input) input.value = P[input.dataset.promote];
  }
  let redraw = null;
  const redrawSoon = () => { clearTimeout(redraw); redraw = setTimeout(() => { if (!views.promotion.hidden) { paintPromoStage(); paintPromoList(); } }, 250); };
  for (const input of $$("[data-venue]")) input.addEventListener("input", () => { V[input.dataset.venue] = input.value.trim() ? input.value : ""; save(); paintFields(); redrawSoon(); });
  for (const input of $$("[data-promote]")) input.addEventListener("input", () => { P[input.dataset.promote] = input.value.trim() ? input.value : ""; save(); redrawSoon(); });
  posterColour.addEventListener("change", () => { P.posterBase = posterColour.value; save(); paintPromoStage(); paintPromoList(); });
  $("#p-dir").addEventListener("click", (e) => { const b = e.target.closest("button[data-dir]"); if (b) { P.direction = b.dataset.dir; save(); paintPromoStage(); paintPromoList(); } });
  $("#p-style").addEventListener("click", (e) => { const b = e.target.closest("button[data-style]"); if (b) { P.signStyle = b.dataset.style; save(); paintPromoStage(); paintPromoList(); } });

  const promoFile = (key, ext) => `${VF.slug(state.org)}-${key === "poster" ? "event-poster" : key === "sign" ? "wayfinding-poster" : "website"}.${ext}`;
  async function downloadPromo(key, kind, say) {
    try {
      if (key === "website") { VF.downloadBlob(new Blob([siteHtml()], { type: "text/html" }), promoFile(key, "html")); say(`Saved ${promoFile(key, "html")}. Open it in a browser or upload it to any static host.`); return; }
      if (kind === "svg") { VF.downloadBlob(new Blob([promoSvg(key, "psvg")], { type: "image/svg+xml" }), promoFile(key, "svg")); say(`Saved ${promoFile(key, "svg")}.`); return; }
      say("Preparing the PNG…");
      await VF.svgToPng(promoSvg(key, "ppng"), 1414, 2000, promoFile(key, "png"));
      say(`Saved ${promoFile(key, "png")}.`);
    } catch { say("This browser couldn't make the file. Try Chrome or Firefox."); }
  }
  $("#promo-png").addEventListener("click", () => downloadPromo(P.current, "png", (t) => { promoStatus.textContent = t; }));
  $("#promo-svg").addEventListener("click", () => downloadPromo(P.current, "svg", (t) => { promoStatus.textContent = t; }));

  // ================================================================== Tab: Brand imports

  function versionSvg(mode, url) {
    const L = state.logo, f = mode === "white" || mode === "black" ? ` filter="url(#bv-${mode})"` : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.w} ${L.h}">${VF.monoFilters("bv")}<image href="${url}" width="${L.w}" height="${L.h}"${f}/></svg>`;
  }

  function paintBrand() {
    const versions = $("#logo-versions"), coloursBox = $("#brand-colours");
    versions.replaceChildren(); coloursBox.replaceChildren();
    if (!state.logo) {
      versions.innerHTML = `<p class="empty">Add a logo above, or enter your organisation's name in step 1 and we'll make a simple one.</p>`;
    } else {
      const L = state.logo;
      const list = [
        ["Full colour", "original", L.url, "#e9e9e6"],
        ["One colour, black", "black", L.url, "#ffffff"],
        ["One colour, white", "white", L.url, BLACK],
        ["For dark backgrounds", "original", (L.onDark || L).url, BLACK],
      ];
      for (const [name, mode, url, bg] of list) {
        const tile = document.createElement("div");
        tile.className = "tile";
        tile.innerHTML = `<div class="pic" style="background:${bg}">${versionSvg(mode, url)}</div><p class="name">${name}</p><div class="acts"></div>`;
        const svg = $("svg", tile); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", `${state.org} logo, ${name.toLowerCase()}`);
        const b = document.createElement("button");
        b.type = "button"; b.className = "btn small"; b.textContent = "Download PNG";
        b.addEventListener("click", async () => {
          const file = `${VF.slug(state.org)}-logo-${VF.slug(name)}.png`, k = 1200 / Math.max(L.w, L.h);
          try { await VF.svgToPng(versionSvg(mode, url), L.w * k, L.h * k, file); } catch { /* browser can't render */ }
        });
        $(".acts", tile).append(b);
        versions.append(tile);
      }
    }
    const colours = brandColours();
    if (!colours.length) coloursBox.innerHTML = `<p class="empty">No brand colours yet. Upload a coloured logo, or add one below.</p>`;
    colours.forEach((hex, i) => {
      const wrap = document.createElement("div");
      wrap.className = "brand-colour";
      wrap.innerHTML = `<span class="sw" style="background:${hex}" aria-hidden="true"></span><span><strong>Brand colour ${i + 1}</strong><code>${hex.toUpperCase()}</code></span>`;
      if (state.extraColours.map((h) => h.toLowerCase()).includes(hex)) {
        const rm = document.createElement("button");
        rm.type = "button"; rm.className = "btn plain small"; rm.textContent = "Remove";
        rm.setAttribute("aria-label", `Remove brand colour ${i + 1}`);
        rm.addEventListener("click", () => { state.extraColours = state.extraColours.filter((h) => h.toLowerCase() !== hex); save(); paintBrand(); });
        wrap.append(rm);
      }
      coloursBox.append(wrap);
    });
    paintArt();
  }

  $("#add-colour-btn").addEventListener("click", () => {
    const hex = $("#add-colour").value.toLowerCase();
    if (!brandColours().includes(hex) && state.extraColours.length < 6) { state.extraColours.push(hex); save(); paintBrand(); }
  });

  function paintArt() {
    const box = $("#art-list");
    box.replaceChildren();
    if (!state.art.length) { box.innerHTML = `<p class="empty">No art yet.</p>`; return; }
    state.art.forEach((a, i) => {
      const tile = document.createElement("div");
      tile.className = "tile";
      tile.innerHTML = `<div class="pic"><img alt=""></div><p class="name"></p><div class="acts"></div>`;
      $("img", tile).src = a.url; $("img", tile).alt = a.name; $(".name", tile).textContent = a.name;
      const dl = document.createElement("button"); dl.type = "button"; dl.className = "btn small"; dl.textContent = "Download";
      dl.addEventListener("click", async () => VF.downloadBlob(await (await fetch(a.url)).blob(), a.name.replace(/\.\w+$/, "") + (a.url.startsWith("data:image/png") ? ".png" : ".jpg")));
      const rm = document.createElement("button"); rm.type = "button"; rm.className = "btn plain small"; rm.textContent = "Remove";
      rm.setAttribute("aria-label", `Remove ${a.name}`);
      rm.addEventListener("click", () => { state.art.splice(i, 1); save(); paintArt(); });
      $(".acts", tile).append(dl, rm);
      box.append(tile);
    });
  }

  $("#art-pick").addEventListener("click", () => $("#art-file").click());
  $("#art-file").addEventListener("change", async () => {
    const err = $("#art-error"), problems = [];
    for (const file of $("#art-file").files) {
      if (state.art.length >= 8) { problems.push("You can keep up to 8 art files."); break; }
      try { state.art.push(await VF.artFromFile(file)); } catch (e) { problems.push(e.message); }
    }
    $("#art-file").value = "";
    if (!save()) problems.push("Your art is too large to keep after you leave this page, but it's here for now.");
    err.textContent = problems.join(" "); err.hidden = !problems.length;
    paintArt();
  });

  // ================================================================== Tab: Assets

  function paintAssets() {
    const box = $("#assets"), say = (t) => { $("#assets-status").textContent = t; };
    box.replaceChildren();
    if (!VF.ready(state) || !state.logo) {
      box.innerHTML = `<p class="empty">Nothing yet. Start with your organisation, and everything you make shows up here.</p>`;
      const b = document.createElement("button"); b.type = "button"; b.className = "btn primary"; b.style.marginTop = "16px"; b.textContent = "Start with your organisation";
      b.addEventListener("click", () => go("organisation"));
      box.append(b);
      return;
    }
    const group = (titleText, tiles) => {
      if (!tiles.length) return;
      const h = document.createElement("h2"); h.className = "block"; h.textContent = titleText;
      const grid = document.createElement("div"); grid.className = "tiles";
      grid.append(...tiles);
      box.append(h, grid);
    };
    const tile = (name, meta, pic, actions) => {
      const t = document.createElement("div");
      t.className = "tile";
      t.innerHTML = `<div class="pic" aria-hidden="true">${pic}</div><p class="name"></p><p class="meta"></p><div class="acts"></div>`;
      $(".name", t).textContent = name; $(".meta", t).textContent = meta;
      for (const [label, fn, aria] of actions) {
        const b = document.createElement("button"); b.type = "button"; b.className = "btn small"; b.textContent = label;
        b.setAttribute("aria-label", aria || `${label}: ${name}`);
        b.addEventListener("click", fn);
        $(".acts", t).append(b);
      }
      return t;
    };

    group("Merch designs", state.merch.map((key) => {
      const s = item(key), { mode } = VF.logoFor(state, key);
      return tile(PRODUCTS[key].name, `${nameOf(s.base)}, ${modeText(mode)}`, product(key, `a-${key}`), [
        ["PNG", () => downloadMockup(key, say)],
        ["Open", () => { state.current = key; save(); go("design"); }],
      ]);
    }));
    group("Posters", Object.entries(PROMOS).map(([key, label]) => tile(label, key === "website" ? "HTML page" : "PNG or SVG", promoSvg(key, `ap-${key}`), [
      ...(key === "website" ? [["HTML", () => downloadPromo(key, "html", say)]] : [["PNG", () => downloadPromo(key, "png", say)], ["SVG", () => downloadPromo(key, "svg", say)]]),
      ["Open", () => { P.current = key; save(); go("promotion"); }],
    ])));
    group("Brand", [
      tile("Logo", state.logoKind === "generated" ? "Made from your name" : state.logoKind === "example" ? "Example logo" : "Uploaded", `<img src="${state.logo.url}" alt="">`, [
        ["PNG", () => saveLogo(say)], ["Open", () => go("brand")],
      ]),
      ...state.art.map((a) => tile(a.name, "Art", `<img src="${a.url}" alt="">`, [["Open", () => go("brand")]])),
    ]);
    group("Supplier files", [
      tile("Order sheet", `${state.merch.length + state.customItems.length} items, CSV`, `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><rect x="12" y="6" width="40" height="52" rx="4" fill="#fff" stroke="#121314" stroke-width="2"/><path d="M20 20h24M20 30h24M20 40h16" stroke="#121314" stroke-width="2"/></svg>`, [
        ["CSV", () => saveCsv(say)], ["Open", () => go("suppliers")],
      ]),
    ]);
  }

  // ================================================================== views, nav, theme, start

  const FLOW = ["organisation", "ideas", "design", "suppliers", "promotion"];
  const TABS = ["brand", "assets", "venue"];
  const views = Object.fromEntries([...FLOW, ...TABS].map((v) => [v, $(`#view-${v}`)]));
  const TITLES = { organisation: "Your organisation", ideas: "Merch ideas", brand: "Brand imports", assets: "Assets", venue: "Venue" };
  const go = (view) => { if (location.hash === `#${view}`) route(); else location.hash = view; };

  // What each view needs before it can open.
  function allowed(view) {
    if (view === "organisation" || TABS.includes(view)) return true;
    if (!VF.ready(state) || !state.logo) return false;
    if (view === "ideas") return true;
    if (view === "design") return state.merch.length > 0;
    return VF.hasPicks(state);
  }

  function paintNav(current) {
    for (const b of $$("nav.bar button")) {
      const v = b.dataset.view;
      if (v === current) b.setAttribute("aria-current", FLOW.includes(v) ? "step" : "page"); else if (current) b.removeAttribute("aria-current");
      b.disabled = !allowed(v);
      if (v === "design") b.title = b.disabled && VF.hasPicks(state) ? "Custom items have no mockup yet" : "";
    }
  }

  function route() {
    let view = location.hash.replace("#", "") || "organisation";
    if (view === "merch") view = "design"; // earlier links
    if (view === "promote") view = "promotion";
    if (!views[view] || !allowed(view)) view = views[view] && view === "design" && VF.hasPicks(state) && state.logo ? "suppliers" : "organisation";
    for (const [k, el] of Object.entries(views)) el.hidden = k !== view;
    paintNav(view);
    $("#step-note").textContent = FLOW.includes(view) ? `Step ${FLOW.indexOf(view) + 1} of 5` : "";
    if (TITLES[view]) document.title = `VoiceForge — ${TITLES[view]}`;
    if (view === "ideas") paintIdeas();
    if (view === "design") paintDesign();
    if (view === "suppliers") { paintSuppliers(); document.title = `VoiceForge — ${state.org} suppliers`; }
    if (view === "promotion") paintPromotion();
    if (view === "brand") paintBrand();
    if (view === "assets") paintAssets();
    if (view === "venue") paintFields();
    $("h1", views[view]).focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);
  for (const b of $$("nav.bar button, [data-go]")) b.addEventListener("click", () => go(b.dataset.view || b.dataset.go));

  const themeBtn = $("#theme");
  const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; };
  const paintTheme = () => { themeBtn.textContent = isDark() ? "Light mode" : "Dark mode"; $("#home-link").href = isDark() ? "MainDark.html" : "Main.html"; };
  themeBtn.addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("voiceforge:theme", next); } catch { /* storage blocked */ }
    paintTheme();
    route(); // mockup outlines depend on the stage colour
  });
  paintTheme();

  (async function start() {
    for (const k of Object.keys(fields)) fields[k].value = state[k];
    try { await VF.buildLogo(state); } catch { Object.assign(state, { logoRaw: null, logoKind: null, logo: null }); }
    paintLogoBlocks();
    route();
  })();
})();
