// Home: the category tiles and the voice bar lead into Merch Studio.
// Nothing is created from this page; Merch Studio asks you to press Create.

(function () {
  "use strict";
  const dark = /Dark\.html$/.test(location.pathname);
  const studio = dark ? "DesignDark.html" : "Design.html";
  const START = {
    "Clothing": "tee",
    "Bags and accessories": "tote",
    "Stickers and prints": "sticker",
    "Home and drinkware": "mug",
  };
  const voice = document.getElementById("voice");
  const brief = () => (voice && voice.value.trim() ? `&brief=${encodeURIComponent(voice.value.trim().slice(0, 1500))}` : "");

  for (const button of document.querySelectorAll("main button")) {
    const name = (button.querySelector("span > span") || button).textContent.trim();
    if (START[name]) {
      button.addEventListener("click", () => { location.href = `${studio}?product=${START[name]}${brief()}`; });
    } else if (name === "3D printed") {
      button.title = "3D printing is not connected yet";
      button.addEventListener("click", () => { location.href = dark ? "Print3DDark.html" : "Print3D.html"; });
    } else if (name === "Something else") {
      button.addEventListener("click", () => { if (voice) { voice.focus(); voice.select(); } });
    }
  }

  if (voice) {
    voice.value = "";
    voice.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && voice.value.trim()) location.href = `${studio}?product=tee${brief()}`;
    });
    const status = voice.closest("footer").lastElementChild;
    if (status) status.textContent = "Type what to make, then press Enter";
  }
})();
