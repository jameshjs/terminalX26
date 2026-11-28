// VoiceForge plan flow: 1 brand -> 2 merch -> 3 designs -> 4 vendors & price.
(function () {
  "use strict";
  const { PRODUCTS, PRESETS, textLogo, esc, logoSvg } = window.VF;
  const DEMO = "units"; // hard-coded demo brand for now (hackathon lead sponsor)
  const $ = (id) => document.getElementById(id);
  const KEY = "voiceforge:plan";
  const MAX_LOGO = 2 * 1024 * 1024;

  // ---------------------------------------------------------------- state
  const fresh = () => ({
    step: 1, org: PRESETS[DEMO].name, event: PRESETS[DEMO].event, logo: { preset: DEMO }, textLogo: false,
    items: {}, // type -> { on, qty, color }
    date: "", budget: "", buffer: "2", strategy: "best_value",
  });
  let state = fresh();
  try { Object.assign(state, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* private mode etc. */ }
  // The backend holds the shared state (backend/event_plan.py) so VoiceOS and this page
  // edit the same plan. localStorage is only an offline fallback.
  const CLIENT = Math.random().toString(36).slice(2);
  let applyingRemote = false, pushTimer = null;
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { try { localStorage.setItem(KEY, JSON.stringify(Object.assign({}, state, { logo: null }))); } catch (e2) { /* ignore */ } }
    if (applyingRemote) return; // don't echo VoiceOS changes back
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      fetch("/api/plan/state", { method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state, client_id: CLIENT }) }).catch(() => {});
    }, 200);
  }
  function normalize() {
    for (const t of Object.keys(PRODUCTS)) {
      state.items[t] = Object.assign({ on: false, qty: PRODUCTS[t].defaultQty, color: 0 }, (state.items || {})[t]);
    }
  }
  normalize();

  // ---------------------------------------------------------------- helpers
  const parseISO = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const fmtDate = (s) => parseISO(s).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" });
  const money = (n) => "$" + Number(n).toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const isoOffset = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString("en-CA"); };
  const selected = () => Object.keys(PRODUCTS).filter((t) => state.items[t].on && state.items[t].qty > 0);
  const colorOf = (t) => PRODUCTS[t].colors[state.items[t].color] || PRODUCTS[t].colors[0];
  const logoFor = (color) => state.logo || textLogo(state.org, color.ink);
  const ctx = () => ({ org: state.org, event: state.event, dateLabel: state.date ? fmtDate(state.date) : "" });

  // ---------------------------------------------------------------- navigation
  function go(step) {
    state.step = step;
    save();
    for (let i = 1; i <= 4; i++) $("step-" + i).hidden = i !== step;
    document.querySelectorAll("#steps li").forEach((li) => {
      const n = Number(li.dataset.step);
      li.classList.toggle("active", n === step);
      li.classList.toggle("done", n < step);
    });
    if (step === 2) renderProducts();
    if (step === 3) renderMockups();
    if (step === 4) loadPlan();
    window.scrollTo({ top: 0 });
  }
  document.querySelectorAll("[data-back]").forEach((b) => b.addEventListener("click", () => go(Number(b.dataset.back))));
  document.querySelectorAll("#steps li").forEach((li) => li.addEventListener("click", () => {
    const n = Number(li.dataset.step);
    if (n < state.step) go(n);
  }));

  // ---------------------------------------------------------------- step 1: brand
  const org = $("org"), ev = $("event"), file = $("logo"), drop = $("drop");
  org.value = state.org; ev.value = state.event;
  function check1() { $("next-1").disabled = !(state.org.trim() && (state.logo || state.textLogo)); }
  function showLogo() {
    const preview = $("logo-preview"), presetBox = $("logo-preset");
    const isPreset = !!(state.logo && state.logo.preset);
    const src = isPreset ? null : state.logo || (state.textLogo && state.org.trim() ? textLogo(state.org, "#f3f3f1") : null);
    preview.hidden = !src;
    if (src) preview.src = src;
    presetBox.hidden = !isPreset;
    presetBox.innerHTML = isPreset ? logoSvg(state.logo, "#f3f3f1", 280, 90) : "";
    $("drop-text").hidden = !!(src || isPreset);
    check1();
  }
  org.addEventListener("input", () => { state.org = org.value; save(); showLogo(); });
  ev.addEventListener("input", () => { state.event = ev.value; save(); });
  function readFile(f) {
    if (!f) return;
    if (!/^image\/(png|jpeg|svg\+xml|webp)$/.test(f.type)) return alert("Please use a PNG, JPG, SVG or WebP image.");
    if (f.size > MAX_LOGO) return alert("That logo is over 2 MB. Please use a smaller file.");
    const r = new FileReader();
    r.onload = () => { state.logo = r.result; state.textLogo = false; save(); showLogo(); };
    r.readAsDataURL(f);
  }
  file.addEventListener("change", () => readFile(file.files[0]));
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); readFile(e.dataTransfer.files[0]); });
  $("text-logo").addEventListener("click", () => {
    state.logo = null; state.textLogo = true; save(); showLogo();
    if (!state.org.trim()) org.focus();
  });
  $("next-1").addEventListener("click", () => go(2));

  // ---------------------------------------------------------------- step 2: merch + details
  const date = $("date"), budget = $("budget"), buffer = $("buffer");
  date.min = isoOffset(1);
  if (!state.date) state.date = isoOffset(14);
  date.value = state.date; budget.value = state.budget; buffer.value = state.buffer;
  date.addEventListener("input", () => { state.date = date.value; save(); check2(); });
  budget.addEventListener("input", () => { state.budget = budget.value; save(); });
  buffer.addEventListener("change", () => { state.buffer = buffer.value; save(); });
  function check2() { $("next-2").disabled = !(selected().length && state.date && state.date > isoOffset(0)); }

  function renderProducts() {
    const box = $("products");
    box.innerHTML = Object.entries(PRODUCTS).map(([t, p]) => {
      const it = state.items[t];
      return `<div class="product${it.on ? " on" : ""}" data-type="${t}" role="checkbox" aria-checked="${it.on}" tabindex="0">
        <span class="check">${it.on ? "✓" : ""}</span>
        ${p.svg(colorOf(t), logoFor(colorOf(t)), ctx())}
        <h3>${esc(p.label)}</h3><p>${esc(p.desc)}</p>
        <label class="qty"><span class="muted">Qty</span><input type="number" min="1" step="1" value="${it.qty}" aria-label="${esc(p.label)} quantity"></label>
      </div>`;
    }).join("");
    box.querySelectorAll(".product").forEach((card) => {
      const t = card.dataset.type;
      const toggle = () => { state.items[t].on = !state.items[t].on; save(); renderProducts(); };
      card.addEventListener("click", (e) => { if (!e.target.closest(".qty")) toggle(); });
      card.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === card) { e.preventDefault(); toggle(); } });
      const q = card.querySelector(".qty input");
      q.addEventListener("input", () => { state.items[t].qty = Math.max(0, parseInt(q.value, 10) || 0); save(); check2(); });
    });
    check2();
  }
  $("next-2").addEventListener("click", () => go(3));

  // ---------------------------------------------------------------- step 3: designs
  function renderMockups() {
    const box = $("mockups");
    box.innerHTML = selected().map((t) => {
      const p = PRODUCTS[t], c = colorOf(t);
      return `<div class="mock" data-type="${t}">
        <div class="stage">${p.svg(c, logoFor(c), ctx())}</div>
        <h3>${esc(p.label)} × ${state.items[t].qty}</h3>
        <p>${esc(p.desc)} · ${esc(c.name)}</p>
        <div class="swatches">${p.colors.map((col, i) =>
          `<button class="swatch${i === state.items[t].color ? " on" : ""}" style="background:${col.fill}" data-i="${i}" title="${esc(col.name)}" aria-label="${esc(col.name)}"></button>`).join("")}</div>
      </div>`;
    }).join("");
    box.querySelectorAll(".mock").forEach((m) => {
      m.querySelectorAll(".swatch").forEach((s) => s.addEventListener("click", () => {
        state.items[m.dataset.type].color = Number(s.dataset.i); save(); renderMockups();
      }));
    });
  }
  $("next-3").addEventListener("click", () => go(4));

  // ---------------------------------------------------------------- step 4: vendors & price
  let result = null, active = 0;

  function status(html, kind) {
    const s = $("plan-status");
    s.hidden = !html; s.className = "status" + (kind ? " " + kind : ""); s.innerHTML = html || "";
  }

  async function loadPlan() {
    const items = selected().map((t) => ({ type: t, qty: state.items[t].qty }));
    $("plan-sub").textContent = `${items.map((i) => `${i.qty} ${PRODUCTS[i.type].label.toLowerCase()}${i.qty === 1 ? "" : "s"}`).join(", ")} for ${state.event || state.org}, ${fmtDate(state.date)}.`;
    $("plan-tabs").innerHTML = ""; $("plan-body").innerHTML = "";
    status("Comparing Toronto vendors…");
    const body = { items, event_date: state.date, buffer_days: Number(state.buffer), allow_rush: true, today: isoOffset(0) };
    if (String(state.budget).trim()) body.budget = state.budget;
    try {
      const r = await fetch("/api/suppliers/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      result = await r.json();
    } catch (e) {
      return status("Couldn't reach the pricing service. Is the backend running?", "err");
    }
    if (result.error || result.detail) return status(esc(result.error || result.detail), "err");
    active = Math.max(0, result.plans.findIndex((p) => p.strategy === state.strategy));
    renderPlan();
  }

  function renderPlan() {
    const notes = [];
    for (const u of result.unfulfillable) {
      const name = `<b>${esc(PRODUCTS[u.item.type] ? PRODUCTS[u.item.type].label : u.item.type)} × ${u.item.qty}</b>`;
      notes.push(u.soonest
        ? `${name} can't arrive in time. The earliest is <b>${esc(fmtDate(u.soonest.arrival))}</b> via ${esc(u.soonest.vendor)}${u.soonest.speed === "rush" ? " (rush)" : ""}. Move the event, cut the quantity, or drop this item.`
        : `${name}: no Toronto vendor in our list makes this yet.`);
    }
    if (result.over_budget) notes.push(`No plan fits your ${money(state.budget)} budget. These are the closest options. Try fewer items or a later date.`);
    status(notes.join("<br>"), notes.length ? (result.over_budget && !result.unfulfillable.length ? "warn" : "err") : "");
    if (!result.plans.length) return;

    $("plan-tabs").innerHTML = result.plans.map((p, i) =>
      `<button class="tab${i === active ? " on" : ""}" role="tab" aria-selected="${i === active}" data-i="${i}">
        <small>${esc(p.label)}</small><b>${money(p.summary.total)}</b>
        <small>${p.summary.vendor_count} vendor${p.summary.vendor_count === 1 ? "" : "s"} · ${p.summary.min_slack_days} spare day${p.summary.min_slack_days === 1 ? "" : "s"}</small>
      </button>`).join("");
    $("plan-tabs").querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => { active = Number(b.dataset.i); state.strategy = result.plans[active].strategy; save(); renderPlan(); }));

    const p = result.plans[active], s = p.summary;
    const label = (t) => (PRODUCTS[t] ? PRODUCTS[t].label : t);
    const lines = p.lines.map((l) => `<tr>
        <td><b>${esc(label(l.item_type))}</b><br><span class="muted">× ${l.qty}</span></td>
        <td>${esc(l.vendor)}<br>
          ${l.pickup ? '<span class="tag pickup">Pickup</span>' : '<span class="tag">Shipped</span>'}
          ${l.speed === "rush" ? '<span class="tag rush">Rush</span>' : ""}
          ${l.quote_required ? '<span class="tag quote">Quote needed</span>' : ""}
          ${l.price_confidence === "estimate" ? '<span class="tag">Est. price</span>' : ""}</td>
        <td class="num">${money(l.unit_price)}<br><span class="muted">each</span></td>
        <td class="num"><b>${money(l.subtotal)}</b></td>
        <td class="num">Order by <b>${esc(fmtDate(l.order_by))}</b><br><span class="muted">${l.pickup ? "ready" : "arrives"} ${esc(fmtDate(l.arrival))} if ordered today</span></td>
      </tr>`).join("");

    const events = p.lines.map((l) => ({ d: l.order_by, t: `Last day to order: ${label(l.item_type).toLowerCase()} (${l.vendor})` }))
      .concat([{ d: result.deadline, t: "Everything in hand, buffer starts" }, { d: state.date, t: "Event day" }])
      .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));

    const budgetRow = p.budget_left === null ? "" :
      `<tr><td>${p.within_budget ? "Under budget by" : "Over budget by"}</td><td class="${p.within_budget ? "ok" : "bad"}">${money(Math.abs(p.budget_left))}</td></tr>`;

    $("plan-body").innerHTML = `<div class="plan">
      <div class="stack">
        <div class="card"><h2>Who makes what</h2>
          <div class="scroll"><table class="lines"><thead><tr><th>Item</th><th>Vendor</th><th class="num">Unit</th><th class="num">Subtotal</th><th class="num">Timing</th></tr></thead><tbody>${lines}</tbody></table></div>
        </div>
        <div class="card"><h2>Backup vendors</h2>
          ${p.backups.length ? `<ul class="list">${p.backups.map((b) =>
            `<li><b>${esc(label(b.item_type))}:</b> ${esc(b.vendor)} (${b.cost_delta >= 0 ? "+" : "−"}${money(Math.abs(b.cost_delta))}, ${b.pickup ? "ready" : "arrives"} ${esc(fmtDate(b.arrival))}), if ${esc(b.replaces)} falls through</li>`).join("")}</ul>`
            : '<p class="muted">No other vendor can deliver these in time.</p>'}
        </div>
        ${p.tier_tips.length ? `<div class="card"><h2>Price tips</h2><ul class="list">${p.tier_tips.map((t) => `<li>${esc(t.message)} at ${esc(t.vendor)}</li>`).join("")}</ul></div>` : ""}
      </div>
      <div class="stack">
        <div class="card"><h2>Total</h2>
          <table class="sum">
            <tr><td>Merch</td><td>${money(s.merch)}</td></tr>
            <tr><td>Shipping</td><td>${s.shipping ? money(s.shipping) : "Free / pickup"}</td></tr>
            ${s.duties ? `<tr><td>Duties</td><td>${money(s.duties)}</td></tr>` : ""}
            <tr><td>HST (13%)</td><td>${money(s.tax)}</td></tr>
            <tr class="total"><td>Total</td><td>${money(s.total)}</td></tr>
            ${budgetRow}
          </table>
        </div>
        <div class="card"><h2>Safety buffer</h2>
          <p style="margin:0">Everything is in hand by <b>${esc(fmtDate(s.all_arrive_by))}</b>, at least <b>${state.buffer} business day${state.buffer === "1" ? "" : "s"}</b> before your event${s.min_slack_days ? `, plus ${s.min_slack_days} more spare` : ""}. If a package is late, lost or stolen, you still have time to use a backup vendor.</p>
        </div>
        <div class="card"><h2>Order deadlines</h2><div class="timeline">${events.map((e) => `<div><span>${esc(e.t)}</span><span class="muted">${esc(fmtDate(e.d))}</span></div>`).join("")}</div></div>
        ${p.needs_quote.length ? `<div class="card"><h2>Confirm prices</h2><p class="muted" style="margin:0">${esc(p.needs_quote.join(", "))} price${p.needs_quote.length === 1 ? "s" : ""} by quote. Prices shown are estimates until they reply.</p></div>` : ""}
      </div>
    </div>`;
  }

  function syncInputs() {
    org.value = state.org || ""; ev.value = state.event || ""; date.value = state.date || "";
    budget.value = state.budget || ""; buffer.value = state.buffer || "2";
  }

  $("start-over").addEventListener("click", () => {
    if (!confirm("Clear everything and start over?")) return;
    state = fresh();
    for (const t of Object.keys(PRODUCTS)) state.items[t] = { on: false, qty: PRODUCTS[t].defaultQty, color: 0 };
    state.date = isoOffset(14);
    syncInputs(); save(); showLogo(); go(1);
  });

  // ---------------------------------------------------------------- VoiceOS live sync
  // VoiceOS -> mcp_server.py -> /api/plan/* -> broadcast on /ws -> this page.
  const HINTS = {
    1: "“Set up merch for Western Run Club's Winter Launch Run”",
    2: "“Add 200 stickers and 50 navy t-shirts, event December 12, budget 2,500”",
    3: "“Make the totes black” · “Show me the suppliers”",
    4: "“Which plan is fastest?” · “Use the one-stop shop”",
  };
  let toastTimer = null;
  function voiceToast(msg) {
    const t = $("voice-toast");
    // VoiceOS reads the full answer aloud; the banner only needs the headline.
    const first = String(msg).split(/(?<=\.)\s/)[0];
    t.textContent = "🎙 VoiceOS: " + (first.length > 140 ? first.slice(0, 137) + "…" : first);
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 6000);
  }
  function applyRemote(next, message, source) {
    applyingRemote = true;
    try {
      state = Object.assign(fresh(), next);
      normalize();
      syncInputs(); showLogo();
      go(state.step >= 1 && state.step <= 4 ? state.step : 1);
    } finally { applyingRemote = false; }
    if (message && source !== "browser") voiceToast(message);
  }
  const _go = go;
  go = function (step) { _go(step); $("voice-hint").textContent = HINTS[step] || ""; };

  function connect(delay) {
    let ws;
    try { ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`); }
    catch (e) { return; }
    // On (re)connect, push this page's copy: a restarted server (e.g. Render waking up) starts empty.
    ws.onopen = () => { $("voice-dot").classList.add("live"); delay = 1000; save(); };
    ws.onclose = () => { $("voice-dot").classList.remove("live"); setTimeout(() => connect(Math.min(delay * 2, 15000)), delay); };
    ws.onmessage = (ev) => {
      let msg; try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg.type === "plan_state" && msg.client_id !== CLIENT) applyRemote(msg.state, msg.message, msg.source);
    };
  }

  // ---------------------------------------------------------------- boot
  (async function boot() {
    try {
      const r = await fetch("/api/plan/state");
      if (r.ok) { state = Object.assign(fresh(), await r.json()); normalize(); }
    } catch (e) { /* offline: keep the localStorage copy */ }
    if (!state.date) state.date = isoOffset(14);
    applyingRemote = true; // first render shouldn't overwrite the server copy
    syncInputs(); showLogo();
    go(state.step >= 1 && state.step <= 4 ? state.step : 1);
    applyingRemote = false;
    connect(1000);
  })();
})();
