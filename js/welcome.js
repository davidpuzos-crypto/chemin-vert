/* ==========================================================================
   Chemin Vert — Pré-page : sélection de la langue (la fleur)
   7 pétales (une langue chacun) autour d'un cœur = la langue choisie.

   La fleur est celle d'origine : des pétales en ellipse, dessinés en CSS.
   Ce fichier n'y ajoute que du comportement — le repli des drapeaux sous
   Windows, les flèches du clavier et la transition d'entrée.
   ========================================================================== */

(function () {
  "use strict";
  const KEY = "cv_lang";
  const langs = Object.keys(I18N.languages);

  // Libellé affiché sur la fleur : abréviation pour l'anglais et l'arabe
  const SHORT = { en: "En", ar: "Ar" };
  const petalLabel = (code, meta) => SHORT[code] || meta.label;
  // Drapeau, ou code de la langue là où les emoji-drapeaux n'existent pas
  const flagOf = (code, meta) => (typeof Art !== "undefined" ? Art.flag(code, meta) : meta.flag);

  function detect() {
    let saved = null;
    try { saved = localStorage.getItem(KEY); } catch (e) { /* stockage indisponible */ }
    if (saved && I18N.languages[saved]) return saved;
    const nav = (navigator.language || "fr").slice(0, 2).toLowerCase();
    return I18N.languages[nav] ? nav : "fr";
  }

  const flower = document.getElementById("flower");
  const bloom = document.getElementById("bloom");
  const bloomFlag = document.getElementById("bloomFlag");
  const bloomLang = document.getElementById("bloomLang");
  const bloomEnter = document.getElementById("bloomEnter");
  const chooseEl = document.getElementById("wChoose");
  const skipEl = document.getElementById("wSkip");

  let current = detect();

  // Construit les pétales, répartis en cercle
  const N = langs.length;
  const pets = langs.map((code, i) => {
    const meta = I18N.languages[code];
    const pet = document.createElement("button");
    pet.className = "pet";
    pet.type = "button";
    pet.style.setProperty("--a", (360 / N) * i + "deg");
    pet.style.setProperty("--i", i);
    pet.dataset.lang = code;
    pet.setAttribute("aria-label", meta.label);
    pet.innerHTML =
      '<span class="pet__shape"></span>' +
      '<span class="pet__label"><span class="pet__flag">' + flagOf(code, meta) + '</span>' +
      '<span class="pet__name">' + petalLabel(code, meta) + '</span></span>';
    pet.addEventListener("click", () => select(code));

    // Flèches du clavier : on fait le tour de la fleur, pétale après pétale
    pet.addEventListener("keydown", e => {
      const next = e.key === "ArrowRight" || e.key === "ArrowDown";
      const prev = e.key === "ArrowLeft" || e.key === "ArrowUp";
      if (!next && !prev) return;
      e.preventDefault();
      pets[(i + (next ? 1 : -1) + N) % N].focus();
    });

    flower.appendChild(pet);
    return pet;
  });

  function applyUI(code) {
    const meta = I18N.languages[code];
    const t = I18N.t[code];
    document.documentElement.lang = code;
    document.documentElement.dir = meta.dir;
    document.body.classList.toggle("rtl", meta.dir === "rtl");
    if (chooseEl) chooseEl.textContent = t["welcome.choose"];
    if (bloomEnter) bloomEnter.textContent = t["welcome.enter"];
    if (skipEl) { skipEl.textContent = t["welcome.skip"]; skipEl.setAttribute("href", homeOf(code)); }
    bloomFlag.textContent = flagOf(code, meta);
    bloomLang.textContent = petalLabel(code, meta);
  }

  function select(code) {
    current = code;
    applyUI(code);
    pets.forEach(p => p.classList.toggle("is-active", p.dataset.lang === code));
    bloom.classList.remove("pulse");
    void bloom.offsetWidth;
    bloom.classList.add("pulse");
  }

  /* ---------- Entrée ----------
     Les pétales s'effacent et le cœur de la fleur envahit l'écran, puis on
     passe à l'accueil. La langue est enregistrée AVANT l'animation : même si
     le visiteur ferme l'onglet à cet instant, son choix est gardé.

     Chaque langue a sa propre adresse : accueil.html en français,
     en/accueil.html en anglais, ar/accueil.html en arabe… */
  const homeOf = code => (code === "fr" ? "" : code + "/") + "accueil.html";

  const veil = document.createElement("div");
  veil.className = "welcome__veil";
  veil.setAttribute("aria-hidden", "true");
  document.body.appendChild(veil);

  let leaving = false;
  function enter() {
    if (leaving) return;
    try { localStorage.setItem(KEY, current); } catch (e) { /* stockage indisponible : on entre quand même */ }
    const go = () => { location.href = homeOf(current); };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { go(); return; }

    leaving = true;
    const r = bloom.getBoundingClientRect();
    veil.style.setProperty("--vx", (r.left + r.width / 2) + "px");
    veil.style.setProperty("--vy", (r.top + r.height / 2) + "px");
    document.body.classList.add("is-leaving");
    setTimeout(go, 560);
  }

  // Retour arrière du navigateur : la page peut ressortir du cache telle
  // qu'on l'a quittée, voile déployé. On la remet dans son état d'accueil.
  window.addEventListener("pageshow", e => {
    if (!e.persisted) return;
    leaving = false;
    document.body.classList.remove("is-leaving");
  });

  bloom.addEventListener("click", enter);
  // « Passer » est un vrai lien vers l'accueil (il fonctionne sans JavaScript
  // et les moteurs de recherche le suivent) ; ici, il joue la même entrée
  // que le cœur de la fleur, dans la langue sélectionnée.
  if (skipEl) skipEl.addEventListener("click", e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // ouverture dans un autre onglet : le lien suffit
    e.preventDefault();
    enter();
  });

  select(current);
})();
