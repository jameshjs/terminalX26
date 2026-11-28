// Home, built from the event set up in onboarding (merch-core.js, window.VF):
// - with an event: "<org> — Drop 01" shows that event's merch with its logo on it, and the
//   category tiles and voice bar lead into the pipeline;
// - without one: the drop section asks you to set up your event.
// The Tokyo Jazz drop only appears if you chose the example logo in onboarding.

(function () {
  "use strict";
  const VF = window.VF;
  const dark = /Dark\.html$/.test(location.pathname);
  try { localStorage.setItem("voiceforge:theme", dark ? "dark" : "light"); } catch { /* storage blocked */ }

  const PIPELINE = "Onboarding.html";
  const CATEGORY = {
    "Clothing": ["tee", "hoodie", "cap"],
    "Bags and accessories": ["tote"],
    "Stickers and prints": ["sticker", "poster"],
    "Home and drinkware": ["mug", "bottle"],
  };
  const C = dark
    ? { ink: "#f3f3f1", sec: "#a9adb4", tile: "#2a2c30", primaryBg: "#f3f3f1", primaryFg: "#121314" }
    : { ink: "#121314", sec: "#5a5d63", tile: "#e9e9e6", primaryBg: "#121314", primaryFg: "#ffffff" };

  const state = VF ? VF.loadState() : null;
  const hasEvent = !!(state && VF.ready(state));

  // Swap a button for a copy, dropping the page's built-in link to the drawn Collection screen.
  const fresh = (button) => { const b = button.cloneNode(true); button.replaceWith(b); return b; };

  // ---------------------------------------------------------------- category tiles

  for (const button of document.querySelectorAll("main > div > div > button")) {
    const name = (button.querySelector("span > span") || button).textContent.trim();
    if (CATEGORY[name]) {
      button.addEventListener("click", () => {
        if (!hasEvent) { location.href = PIPELINE; return; }
        // Open the first item from this category, adding it to the event if it isn't there yet.
        const keys = CATEGORY[name], pick = keys.find((k) => state.merch.includes(k)) || keys[0];
        if (!state.merch.includes(pick)) state.merch.push(pick);
        state.current = pick;
        VF.saveState(state);
        location.href = `${PIPELINE}#design`;
      });
    } else if (name === "3D printed") {
      button.title = "3D printing is not connected yet";
      button.addEventListener("click", () => { location.href = dark ? "Print3DDark.html" : "Print3D.html"; });
    } else if (name === "Something else") {
      button.addEventListener("click", () => { if (voice) { voice.focus(); voice.select(); } });
    }
  }

  // ---------------------------------------------------------------- voice bar

  const voice = document.getElementById("voice");
  if (voice) {
    voice.value = "";
    voice.placeholder = hasEvent ? `Say or type what to make for ${state.org}…` : "Say or type what your event is…";
    voice.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" || !voice.value.trim()) return;
      if (state) {
        if (!hasEvent) state.goal = voice.value.trim().slice(0, 600); // carries into the event form
        VF.saveState(state);
      }
      location.href = hasEvent ? `${PIPELINE}#design` : PIPELINE;
    });
    const status = voice.closest("footer").lastElementChild;
    if (status) status.textContent = hasEvent ? "Type what to make, then press Enter" : "Start by setting up your event";
  }

  // ---------------------------------------------------------------- hero and drop

  const lede = document.querySelector("main h1 + p");
  if (lede && hasEvent) lede.textContent = `Making merch for ${state.org}. Say anything you want made, or pick a place to start.`;

  const section = document.querySelector('section[aria-label="Current drop"]');
  if (!section || !VF) return;
  const heading = section.querySelector("h2");
  const open = fresh(section.querySelector("button"));
  const shelf = heading.parentElement.nextElementSibling;

  if (!hasEvent) {
    section.setAttribute("aria-label", "Your event");
    heading.textContent = "No event yet";
    open.textContent = "Set up your event";
    open.addEventListener("click", () => { location.href = PIPELINE; });
    const p = document.createElement("p");
    p.setAttribute("style", `margin: 0; color: ${C.sec}; font-size: 16px`);
    p.textContent = "Add your logo, pick your merch, and it shows up here with the logo on it.";
    shelf.replaceWith(p);
    return;
  }

  heading.textContent = `${state.org} — Drop 01`;
  open.textContent = "Open collection";
  open.addEventListener("click", () => { location.href = `${PIPELINE}#design`; });

  (async function drawDrop() {
    try { await VF.buildLogo(state); } catch { return; }
    shelf.replaceChildren();
    for (const key of state.merch.slice(0, 6)) {
      const tile = document.createElement("a");
      tile.href = `${PIPELINE}#design`;
      tile.setAttribute("style", `display: grid; place-items: center; width: 112px; height: 112px; background: ${C.tile}; border-radius: 12px`);
      tile.setAttribute("aria-label", `${VF.PRODUCTS[key].name} with the ${state.org} logo`);
      tile.innerHTML = VF.productSvg(state, key, `home-${key}`, { stage: C.tile }).replace("<svg ", '<svg width="92" height="92" aria-hidden="true" ');
      tile.addEventListener("click", () => { state.current = key; VF.saveState(state); });
      shelf.append(tile);
    }
    const more = document.createElement("a");
    more.href = PIPELINE;
    more.textContent = "Edit event";
    more.setAttribute("style", `align-self: center; margin-left: 8px; color: ${C.ink}`);
    shelf.append(more);
  })();
})();
