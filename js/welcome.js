/* ==========================================================================
   Chemin Vert — Pré-page : sélection de la langue (la fleur)
   7 pétales (une langue chacun) autour d'un cœur = la langue choisie.

   Le dessin de la fleur est un SVG tracé ici : une couronne de sépales, les
   sept pétales translucides, le pétale choisi rehaussé par-dessus, et un
   collier d'étamines autour du cœur. Les boutons, eux, restent de vrais
   <button> posés exactement sur les pétales : clavier et lecteurs d'écran
   s'y retrouvent, le dessin n'est que décor (aria-hidden).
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
    const saved = localStorage.getItem(KEY);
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

  const N = langs.length;
  const STEP = 360 / N;
  const angle = i => (STEP * i).toFixed(3) + "deg";

  /* ---------- Le dessin ----------
     Repère centré sur le cœur de la fleur (viewBox de -250 à 250) : chaque
     forme est tracée vers le haut, puis tournée autour du cœur.
     La rotation est écrite dans l'attribut SVG `transform` d'un groupe, et non
     en CSS : c'est le seul moyen d'obtenir le même résultat dans tous les
     navigateurs. Les animations CSS, elles, ne font que grandir ou incliner
     chaque forme autour de sa propre base (transform-box: fill-box). */
  const turn = deg => `rotate(${deg.toFixed(3)})`;
  const PETAL = "M0-6C-28-40-72-90-72-142-72-196-24-224 0-240 24-224 72-196 72-142 72-90 28-40 0-6Z";
  const GLOSS = "M0-230C-22-217-60-192-60-146-60-114-44-86-26-62-38-100-40-150-27-188-20-207-9-221 0-230Z";
  const VEIN  = "M0-24V-118";
  const SEPAL = "M0-40C-16-78-30-124-27-160-24-188-9-208 0-218 9-208 24-188 27-160 30-124 16-78 0-40Z";

  const petalInner =
    `<path class="petal__shape" d="${PETAL}"/>` +
    `<path class="petal__gloss" d="${GLOSS}"/>` +
    `<path class="petal__vein" d="${VEIN}"/>`;

  const STAMENS = 26;
  let stamens = "";
  for (let i = 0; i < STAMENS; i++) {
    const t = (i / STAMENS) * Math.PI * 2;
    stamens += `<circle class="stamen" style="--i:${i}" cx="${(Math.cos(t) * 109).toFixed(2)}" cy="${(Math.sin(t) * 109).toFixed(2)}" r="${i % 2 ? 2.6 : 3.6}"/>`;
  }

  const art =
    "<defs>" +
    // Le cœur de la fleur masque les pétales jusqu'au rayon 100 : les teintes
    // profondes sont donc placées avant 60 % du dégradé, là où on les voit.
    '<linearGradient id="flPetal" gradientUnits="userSpaceOnUse" x1="0" y1="-240" x2="0" y2="0">' +
    '<stop offset="0" stop-color="#c9ffd5"/><stop offset=".18" stop-color="#86f8ae"/>' +
    '<stop offset=".42" stop-color="#2fe487"/><stop offset=".62" stop-color="#00bd66"/>' +
    '<stop offset="1" stop-color="#008651"/></linearGradient>' +
    '<linearGradient id="flPetalOn" gradientUnits="userSpaceOnUse" x1="0" y1="-240" x2="0" y2="0">' +
    '<stop offset="0" stop-color="#a9ffbf"/><stop offset=".2" stop-color="#45ec92"/>' +
    '<stop offset=".44" stop-color="#00c46a"/><stop offset=".62" stop-color="#009a58"/>' +
    '<stop offset="1" stop-color="#006841"/></linearGradient>' +
    '<linearGradient id="flGloss" gradientUnits="userSpaceOnUse" x1="-66" y1="0" x2="-16" y2="0">' +
    '<stop offset="0" stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
    '<linearGradient id="flSepal" gradientUnits="userSpaceOnUse" x1="0" y1="-218" x2="0" y2="-40">' +
    '<stop offset="0" stop-color="#00a05c"/><stop offset="1" stop-color="#00482f"/></linearGradient>' +
    // Ombres portées : des filtres SVG natifs, compris partout (un
    // `filter` CSS posé sur un élément interne d'un SVG ne l'est pas).
    '<filter id="flShadow" x="-20%" y="-20%" width="140%" height="150%" color-interpolation-filters="sRGB">' +
    '<feDropShadow dx="0" dy="14" stdDeviation="9" flood-color="#006841" flood-opacity=".22"/></filter>' +
    '<filter id="flShadowOn" x="-40%" y="-40%" width="180%" height="190%" color-interpolation-filters="sRGB">' +
    '<feDropShadow dx="0" dy="8" stdDeviation="6" flood-color="#00482f" flood-opacity=".38"/></filter>' +
    "</defs>" +
    '<g class="flower__sepals">' +
    langs.map((_, i) => `<g transform="${turn(STEP * i + STEP / 2)}"><path class="sepal" style="--i:${i}" d="${SEPAL}"/></g>`).join("") +
    "</g>" +
    '<g class="flower__petals" filter="url(#flShadow)">' +
    langs.map((code, i) => `<g transform="${turn(STEP * i)}"><g class="petal" data-lang="${code}" style="--i:${i}">${petalInner}</g></g>`).join("") +
    "</g>" +
    `<g filter="url(#flShadowOn)"><g id="petalOnTurn"><g class="petal-on" id="petalOn">${petalInner}</g></g></g>` +
    `<g class="flower__stamens">${stamens}</g>`;

  flower.insertAdjacentHTML(
    "afterbegin",
    '<span class="flower__halo" aria-hidden="true"></span>' +
    '<span class="flower__ripple" aria-hidden="true"></span>' +
    '<span class="flower__ripple" aria-hidden="true"></span>' +
    '<svg class="flower__art" viewBox="-250 -250 500 500" aria-hidden="true" focusable="false">' + art + "</svg>"
  );
  const petalOn = document.getElementById("petalOn");
  const petalOnTurn = document.getElementById("petalOnTurn");
  const petalOf = code => flower.querySelector('.petal[data-lang="' + code + '"]');

  /* ---------- Les boutons, un par pétale ---------- */
  const pets = langs.map((code, i) => {
    const meta = I18N.languages[code];
    const pet = document.createElement("button");
    pet.className = "pet";
    pet.type = "button";
    pet.style.setProperty("--a", angle(i));
    pet.style.setProperty("--i", i);
    pet.dataset.lang = code;
    pet.setAttribute("aria-label", meta.label);
    pet.innerHTML =
      '<span class="pet__label"><span class="pet__flag">' + flagOf(code, meta) + '</span>' +
      '<span class="pet__name">' + petalLabel(code, meta) + '</span></span>';
    pet.addEventListener("click", () => select(code));

    // Le survol et le focus clavier se lisent sur le pétale dessiné
    const drawn = petalOf(code);
    pet.addEventListener("pointerenter", () => drawn.classList.add("is-hover"));
    pet.addEventListener("pointerleave", () => drawn.classList.remove("is-hover"));
    pet.addEventListener("focus", () => { if (pet.matches(":focus-visible")) drawn.classList.add("is-focus"); });
    pet.addEventListener("blur", () => drawn.classList.remove("is-focus"));

    // Flèches du clavier : on fait le tour de la fleur, pétale après pétale
    pet.addEventListener("keydown", e => {
      const next = e.key === "ArrowRight" || e.key === "ArrowDown";
      const prev = e.key === "ArrowLeft" || e.key === "ArrowUp";
      if (!next && !prev) return;
      e.preventDefault();
      pets[(i + (next ? 1 : -1) + N) % N].focus();
    });

    // Après le cœur dans le document, comme à l'origine : l'ordre de lecture et
    // de tabulation reste le même. (Le cœur passe au-dessus par z-index.)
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
    if (skipEl) skipEl.textContent = t["welcome.skip"];
    bloomFlag.textContent = flagOf(code, meta);
    bloomLang.textContent = petalLabel(code, meta);
  }

  function select(code) {
    current = code;
    applyUI(code);
    pets.forEach(p => p.classList.toggle("is-active", p.dataset.lang === code));
    flower.querySelectorAll(".petal").forEach(p => p.classList.toggle("is-active", p.dataset.lang === code));

    // Le pétale rehaussé vient se poser sur la langue choisie
    petalOnTurn.setAttribute("transform", turn(STEP * langs.indexOf(code)));
    petalOn.classList.remove("pop");
    bloom.classList.remove("pulse");
    void bloom.offsetWidth;
    petalOn.classList.add("pop");
    bloom.classList.add("pulse");
  }

  /* ---------- Entrée ----------
     Les pétales s'ouvrent et le cœur de la fleur envahit l'écran, puis on
     passe à l'accueil. La langue est enregistrée AVANT l'animation : même si
     le visiteur ferme l'onglet à cet instant, son choix est gardé. */
  const veil = document.createElement("div");
  veil.className = "welcome__veil";
  veil.setAttribute("aria-hidden", "true");
  document.body.appendChild(veil);

  let leaving = false;
  function enter() {
    if (leaving) return;
    try { localStorage.setItem(KEY, current); } catch (e) { /* stockage indisponible : on entre quand même */ }
    const go = () => { location.href = "accueil.html"; };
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
  if (skipEl) skipEl.addEventListener("click", enter);

  /* ---------- Pollen : quelques grains de lumière qui montent ---------- */
  const stage = flower.parentElement;
  if (stage && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const grains = window.innerWidth < 700 ? 9 : 16;
    let html = "";
    for (let i = 0; i < grains; i++) {
      const size = 4 + Math.random() * 7;
      html +=
        '<span class="pollen" aria-hidden="true" style="' +
        `--x:${(6 + Math.random() * 88).toFixed(1)}%;--s:${size.toFixed(1)}px;` +
        `--d:${(13 + Math.random() * 14).toFixed(1)}s;--delay:${(-Math.random() * 26).toFixed(1)}s;` +
        `--dx:${(Math.random() * 12 - 6).toFixed(1)}vw;--o:${(0.25 + Math.random() * 0.4).toFixed(2)}"></span>`;
    }
    stage.insertAdjacentHTML("afterbegin", html);
  }

  select(current);
  // Le rehaut n'apparaît qu'une fois la fleur éclose
  setTimeout(() => flower.classList.add("is-ready"), 950);
})();
