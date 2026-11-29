/* ==========================================================================
   Chemin Vert — Logique commune à toutes les pages
   ========================================================================== */

(function () {
  "use strict";

  /* ---------- Injecte l'en-tête et le pied de page partagés ---------- */
  Layout.inject();

  /* ---------- Dessins (js/art.js) ----------
     Pictogrammes des valeurs, feuilles, drapeaux de secours. Tout est
     facultatif : si le fichier manque, la page s'affiche sans illustration,
     mais elle fonctionne. */
  const hasArt = typeof Art !== "undefined";
  const glyphOf = i => (hasArt ? Art.glyph(i) : "");
  const flagOf = (code, meta) => (hasArt ? Art.flag(code, meta) : meta.flag);

  /* ---------- Navigation : ombre au scroll + menu mobile ---------- */
  const nav = document.getElementById("nav");
  const burger = document.getElementById("burger");
  const navLinks = document.getElementById("navLinks");

  if (nav) {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      nav.classList.toggle("scrolled", y > 24);
      // Se masque quand on descend, réapparaît quand on remonte
      if (!nav.classList.contains("open")) {
        if (y > 200 && y > lastY + 6) nav.classList.add("nav--hidden");
        else if (y < lastY - 6) nav.classList.remove("nav--hidden");
      }
      lastY = y;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* ---------- Bouton « retour en haut » ---------- */
  const toTop = document.createElement("button");
  toTop.className = "to-top";
  toTop.setAttribute("aria-label", "Haut de page");
  toTop.innerHTML =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
  document.body.appendChild(toTop);
  toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  window.addEventListener("scroll", () => toTop.classList.toggle("show", window.scrollY > 620), { passive: true });
  if (burger) burger.addEventListener("click", () => nav.classList.toggle("open"));
  if (navLinks) {
    navLinks.addEventListener("click", e => {
      if (e.target.tagName === "A") nav.classList.remove("open");
    });
  }

  /* ---------- Sélecteur de langue ---------- */
  const lang = document.getElementById("lang");
  const langBtn = document.getElementById("langBtn");
  const langMenu = document.getElementById("langMenu");
  const langFlag = document.getElementById("langFlag");
  const langCode = document.getElementById("langCode");

  /* Le menu est écrit par Layout.header() : un lien par langue. Quand la page
     existe à une adresse par langue, le lien y mène ; on se contente de
     mémoriser le choix. Sinon, la page est traduite sur place. */
  const langLinks = () => langMenu.querySelectorAll("a[data-lang]");
  langLinks().forEach(a => {
    const code = a.dataset.lang;
    const meta = I18N.languages[code];
    const flag = a.querySelector(".flag");
    if (flag) flag.textContent = flagOf(code, meta);   // code de la langue là où les drapeaux n'existent pas
    const url = I18nEngine.urlFor(code);
    // On reste au même endroit de la même page : paramètres et ancre suivent.
    if (url) a.setAttribute("href", url + location.search + location.hash);
    a.addEventListener("click", e => {
      if (url && code === I18nEngine.current) { e.preventDefault(); return; }   // déjà dans cette langue
      I18nEngine.remember(code);
      if (url) return;                                  // le lien fait le reste
      e.preventDefault();
      I18nEngine.apply(code);
      lang.classList.remove("open");
      langBtn.setAttribute("aria-expanded", "false");
    });
  });

  langBtn.addEventListener("click", e => {
    e.stopPropagation();
    const open = lang.classList.toggle("open");
    langBtn.setAttribute("aria-expanded", String(open));
  });
  document.addEventListener("click", () => {
    lang.classList.remove("open");
    langBtn.setAttribute("aria-expanded", "false");
  });
  // Échap referme le menu et rend la main au bouton
  lang.addEventListener("keydown", e => {
    if (e.key !== "Escape" || !lang.classList.contains("open")) return;
    lang.classList.remove("open");
    langBtn.setAttribute("aria-expanded", "false");
    langBtn.focus();
  });

  function refreshLangButton(code) {
    const meta = I18N.languages[code];
    langFlag.textContent = flagOf(code, meta);
    langCode.textContent = code.toUpperCase();
    langLinks().forEach(a => {
      const on = a.dataset.lang === code;
      a.classList.toggle("active", on);
      if (on) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    });
  }

  /* ---------- Valeurs de la charte (rendu multilingue) ---------- */
  const valuesGrid = document.getElementById("valuesGrid");

  /* Les cartes et la liste sont déjà dans le HTML quand la page a été
     préparée (attribut data-lang) : on ne les reconstruit que si la langue
     affichée n'est pas la bonne. */
  function renderValues(current) {
    if (!valuesGrid) return;
    if (valuesGrid.dataset.lang !== current || !valuesGrid.firstElementChild) {
      valuesGrid.innerHTML = Layout.valuesGrid(current);
      valuesGrid.dataset.lang = current;
    }
    observeValues();
  }

  /* ---------- Liste des 15 valeurs sur l'accueil ---------- */
  const valuesHome = document.getElementById("valuesHome");

  function renderValuesHome(current) {
    if (!valuesHome) return;
    if (valuesHome.dataset.lang === current && valuesHome.firstElementChild) return;
    valuesHome.innerHTML = Layout.valuesHome(current);
    valuesHome.dataset.lang = current;
  }

  /* ---------- Compteur de signatures (générique : .js-counter) ---------- */
  const counterEls = () => document.querySelectorAll(".js-counter");
  const hasCounter = counterEls().length > 0;
  let currentCount = null;

  const MILESTONES = [100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000];
  function goalFor(count) {
    return MILESTONES.find(m => m > count) || Math.ceil((count + 1) / 1e6) * 1e6;
  }
  function lowerFor(count) {
    let low = 0;
    for (const m of MILESTONES) { if (m <= count) low = m; else break; }
    return low;
  }
  function renderMilestone(val) {
    const goal = goalFor(val);
    const low = lowerFor(val);
    const pct = Math.max(3, Math.min(100, Math.round(((val - low) / (goal - low)) * 100)));
    document.querySelectorAll("[data-milestone]").forEach(m => {
      const g = m.querySelector(".milestone__goal");
      const fill = m.querySelector(".milestone__fill");
      if (g) g.textContent = goal.toLocaleString(I18nEngine.current);
      if (fill) fill.style.width = pct + "%";
    });
  }

  function paintCount(val) {
    counterEls().forEach(el => (el.textContent = val.toLocaleString(I18nEngine.current)));
    renderMilestone(val);
    // Les décors qui suivent le compteur (la fleur de graines de la page
    // Adhérer, dans js/fx.js) reçoivent la valeur affichée et l'objectif.
    document.dispatchEvent(new CustomEvent("cv:count", {
      detail: { value: val, goal: goalFor(val), low: lowerFor(val) }
    }));
  }

  // Mouvement réduit demandé par le visiteur : le chiffre s'affiche d'emblée,
  // sans défiler de zéro jusqu'à sa valeur.
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function animateCount(target) {
    if (reduceMotion) { currentCount = target; paintCount(target); return; }
    const from = currentCount ?? 0;
    const dur = 1400;
    const start = performance.now();
    function tick(now) {
      const p = Math.min((now - start) / dur, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      paintCount(Math.round(from + (target - from) * eased));
      if (p < 1) requestAnimationFrame(tick);
      else {
        currentCount = target;
        document.querySelectorAll(".join-hero__num, .cband__num").forEach(el => {
          el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
        });
      }
    }
    requestAnimationFrame(tick);
  }

  /* Toutes les pages ne chargent pas signatures.js : les pages légales, par
     exemple, n'ont aucune raison d'ouvrir une connexion à la base. On ne
     suppose donc jamais que Signatures existe. */
  const signaturesDispo = () => typeof Signatures !== "undefined";

  async function refreshCount() {
    if (!signaturesDispo()) return;
    try {
      animateCount(await Signatures.getCount());
    } catch (err) {
      console.warn("Compteur indisponible :", err.message);
      if (currentCount === null) animateCount(0);
    }
  }

  /* ---------- Formulaire de signature ---------- */
  const form = document.getElementById("signForm");
  if (form) {
    const emailInput = document.getElementById("signEmail");
    const signBtn = document.getElementById("signBtn");
    const signMsg = document.getElementById("signMsg");
    const consent = document.getElementById("signConsent");

    form.addEventListener("submit", async e => {
      e.preventDefault();
      const email = emailInput.value;
      signMsg.textContent = "";
      signMsg.className = "sign__msg";

      /* Consentement vérifié AVANT l'adresse : le RGPD demande un acte positif,
         et rien ne doit partir vers le serveur tant qu'il n'est pas donné.
         Le `consent &&` couvre le cas d'une page sans la case. */
      if (consent && !consent.checked) {
        signMsg.textContent = I18nEngine.get("sign.consent_required");
        signMsg.classList.add("err");
        consent.focus();
        return;
      }

      if (!Signatures.emailValid(email)) {
        signMsg.textContent = I18nEngine.get("sign.invalid");
        signMsg.classList.add("err");
        return;
      }

      signBtn.classList.add("is-loading");
      const label = signBtn.querySelector("span");
      const prev = label.textContent;
      label.textContent = I18nEngine.get("sign.sending");

      try {
        const res = await Signatures.sign(email);
        if (res === "ok") {
          I18nEngine.remember(I18nEngine.current);   // la langue dans laquelle on signe est la sienne
          signMsg.textContent = I18nEngine.get("sign.success");
          signMsg.classList.add("ok");
          emailInput.value = "";
          if (consent) consent.checked = false;
          refreshCount();
          burstConfetti();
        } else if (res === "already") {
          signMsg.textContent = I18nEngine.get("sign.already");
          signMsg.classList.add("ok");
        } else {
          signMsg.textContent = I18nEngine.get("sign.invalid");
          signMsg.classList.add("err");
        }
      } catch (err) {
        console.error(err);
        signMsg.textContent = I18nEngine.get("sign.error");
        signMsg.classList.add("err");
      } finally {
        signBtn.classList.remove("is-loading");
        label.textContent = prev;
      }
    });
  }

  /* ---------- Désinscription ---------- */
  const unsubToggle = document.getElementById("unsubToggle");
  if (unsubToggle) {
    const unsubPanel = document.getElementById("unsubPanel");
    const unsubForm = document.getElementById("unsubForm");
    const unsubEmail = document.getElementById("unsubEmail");
    const unsubBtn = document.getElementById("unsubBtn");
    const unsubMsg = document.getElementById("unsubMsg");

    unsubToggle.addEventListener("click", () => {
      const willOpen = unsubPanel.hidden;
      unsubPanel.hidden = !willOpen;
      unsubToggle.setAttribute("aria-expanded", String(willOpen));
      unsubToggle.classList.toggle("open", willOpen);
      if (willOpen) unsubEmail.focus();
    });

    unsubForm.addEventListener("submit", async e => {
      e.preventDefault();
      unsubMsg.textContent = "";
      unsubMsg.className = "sign__msg";
      const email = unsubEmail.value;
      if (!Signatures.emailValid(email)) {
        unsubMsg.textContent = I18nEngine.get("sign.invalid");
        unsubMsg.classList.add("err");
        return;
      }
      unsubBtn.classList.add("is-loading");
      const span = unsubBtn.querySelector("span");
      const prev = span.textContent;
      span.textContent = I18nEngine.get("sign.sending");
      try {
        const res = await Signatures.unsubscribe(email);
        if (res === "ok") {
          unsubMsg.textContent = I18nEngine.get("unsub.success");
          unsubMsg.classList.add("ok");
          unsubEmail.value = "";
          refreshCount();
        } else if (res === "notfound") {
          unsubMsg.textContent = I18nEngine.get("unsub.notfound");
          unsubMsg.classList.add("err");
        } else {
          unsubMsg.textContent = I18nEngine.get("sign.invalid");
          unsubMsg.classList.add("err");
        }
      } catch (err) {
        console.error(err);
        unsubMsg.textContent = I18nEngine.get("sign.error");
        unsubMsg.classList.add("err");
      } finally {
        unsubBtn.classList.remove("is-loading");
        span.textContent = prev;
      }
    });
  }

  function burstConfetti() {
    const host = document.querySelector(".sign__card") || form;
    if (!host) return;
    host.style.position = "relative";
    for (let i = 0; i < 16; i++) {
      const s = document.createElement("span");
      s.textContent = "🌿";
      s.style.cssText =
        `position:absolute;left:${50 + (Math.random() * 40 - 20)}%;top:40%;` +
        `font-size:${12 + Math.random() * 16}px;pointer-events:none;z-index:5;`;
      host.appendChild(s);
      const dx = (Math.random() * 2 - 1) * 180;
      const dy = -(90 + Math.random() * 180);
      const rot = Math.random() * 720 - 360;
      s.animate(
        [
          { transform: "translate(0,0) rotate(0)", opacity: 1 },
          { transform: `translate(${dx}px,${dy}px) rotate(${rot}deg)`, opacity: 0 }
        ],
        { duration: 1300 + Math.random() * 700, easing: "cubic-bezier(.2,.7,.3,1)" }
      ).onfinish = () => s.remove();
    }
  }

  /* ---------- Bouton de téléchargement de la charte (PDF) ---------- */
  const downloadBtn = document.getElementById("downloadCharter");
  function refreshDownload(code) {
    if (!downloadBtn) return;
    downloadBtn.setAttribute("href", `${I18nEngine.root}assets/charte/charte-${code}.pdf`);
    downloadBtn.setAttribute("download", `charte-chemin-vert-${code}.pdf`);
  }

  /* ---------- Reveal au scroll ----------
     Un élément apparaît quand 12 % de sa hauteur est à l'écran. Ce seuil est
     inatteignable pour un bloc plus haut que l'écran : 12 % d'un texte de
     8 000 px, c'est près de 1 000 px, plus que la hauteur d'un écran courant.
     Le texte des conditions générales de vente, de la politique de
     confidentialité et des mentions légales restait donc invisible. Un bloc
     plus haut que l'écran apparaît désormais dès qu'il y entre (seuil 0). */
  const revealObserver = new IntersectionObserver(
    entries => entries.forEach(en => {
      if (!en.isIntersecting) return;
      const tall = en.rootBounds && en.boundingClientRect.height > en.rootBounds.height;
      if (en.intersectionRatio >= 0.12 || tall) {
        en.target.classList.add("in");
        revealObserver.unobserve(en.target);
      }
    }),
    { threshold: [0, 0.12], rootMargin: "0px 0px -8% 0px" }
  );
  function observeReveals() {
    document.querySelectorAll(".reveal:not(.in)").forEach(el => revealObserver.observe(el));
  }

  const valuesObserver = new IntersectionObserver(
    entries => entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add("in"); valuesObserver.unobserve(en.target); }
    }),
    { threshold: 0.1 }
  );
  function observeValues() {
    document.querySelectorAll(".value:not(.in)").forEach(el => valuesObserver.observe(el));
  }

  /* ---------- Feuilles flottantes en fond ---------- */
  /* Trois plans de profondeur : au loin de petites feuilles nettes et lentes,
     au premier plan quelques grandes feuilles floues et plus rapides. Chaque
     feuille reçoit ses réglages en variables CSS (taille, durée, dérive…) :
     l'animation elle-même vit dans la feuille de style. */
  function spawnLeaves() {
    const host = document.getElementById("leaves");
    if (!host) return;
    const leafSvg = hasArt ? Art.LEAF :
      '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 20C4 10 10 4 20 4c0 10-6 16-16 16z"/></svg>';
    const small = window.innerWidth < 700;
    const count = small ? 6 : 11;
    const rnd = (a, b) => a + Math.random() * (b - a);
    for (let i = 0; i < count; i++) {
      // un tiers de feuilles proches, le reste au loin ou à mi-distance
      const plane = i % 3 === 0 ? "near" : i % 3 === 1 ? "far" : "mid";
      const size = plane === "near" ? rnd(34, 50) : plane === "far" ? rnd(12, 18) : rnd(20, 28);
      const dur = plane === "near" ? rnd(15, 21) : plane === "far" ? rnd(28, 40) : rnd(20, 28);
      const leaf = document.createElement("span");
      leaf.className = "leaf leaf--" + plane;
      leaf.innerHTML = leafSvg;
      leaf.style.setProperty("--x", rnd(0, 100).toFixed(1) + "%");
      leaf.style.setProperty("--s", size.toFixed(0) + "px");
      leaf.style.setProperty("--d", dur.toFixed(1) + "s");
      leaf.style.setProperty("--delay", (-rnd(0, 36)).toFixed(1) + "s");
      leaf.style.setProperty("--dx", rnd(-9, 9).toFixed(1) + "vw");
      leaf.style.setProperty("--sw", rnd(4.5, 8).toFixed(1) + "s");
      leaf.style.setProperty("--o", (plane === "near" ? rnd(0.14, 0.22) : plane === "far" ? rnd(0.3, 0.45) : rnd(0.22, 0.34)).toFixed(2));
      host.appendChild(leaf);
    }
  }

  /* ---------- Parallaxe douce de l'emblème du hero ---------- */
  const heroEmblem = document.getElementById("heroEmblem");
  if (heroEmblem) {
    window.addEventListener("scroll", () => {
      const y = window.scrollY;
      if (y < window.innerHeight) heroEmblem.style.transform = `translateY(${y * 0.08}px)`;
    }, { passive: true });
  }

  /* ---------- Modale : une valeur dans les 7 langues (page Charte) ---------- */
  let vmodal = null;
  function initValueModal() {
    if (!valuesGrid) return;
    vmodal = document.createElement("div");
    vmodal.className = "vmodal";
    vmodal.innerHTML =
      '<div class="vmodal__box" role="dialog" aria-modal="true">' +
      '<button class="vmodal__close" aria-label="Fermer">&times;</button>' +
      '<div class="vmodal__ico" aria-hidden="true"></div>' +
      '<p class="vmodal__kicker"></p><h3 class="vmodal__title"></h3>' +
      '<ul class="vmodal__list"></ul></div>';
    document.body.appendChild(vmodal);
    const close = () => vmodal.classList.remove("open");
    vmodal.addEventListener("click", e => { if (e.target === vmodal) close(); });
    vmodal.querySelector(".vmodal__close").addEventListener("click", close);
    document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
    valuesGrid.addEventListener("click", e => {
      const card = e.target.closest(".value");
      if (!card) return;
      openValue([...valuesGrid.children].indexOf(card));
    });
  }
  function openValue(idx) {
    if (!vmodal || idx < 0) return;
    const cur = I18nEngine.current;
    vmodal.querySelector(".vmodal__ico").innerHTML = glyphOf(idx);
    vmodal.querySelector(".vmodal__kicker").textContent = I18nEngine.get("value.all_title");
    vmodal.querySelector(".vmodal__title").textContent = I18N.values[cur][idx];
    vmodal.querySelector(".vmodal__close").setAttribute("aria-label", I18nEngine.get("value.close"));
    const list = vmodal.querySelector(".vmodal__list");
    list.innerHTML = "";
    Object.entries(I18N.languages).forEach(([code, meta]) => {
      const li = document.createElement("li");
      li.dir = meta.dir;
      li.className = code === cur ? "is-current" : "";
      li.innerHTML =
        `<span class="vmodal__flag">${flagOf(code, meta)}</span>` +
        `<span class="vmodal__lang">${meta.label}</span>` +
        `<span class="vmodal__word">${I18N.values[code][idx]}</span>`;
      list.appendChild(li);
    });
    vmodal.classList.add("open");
  }

  /* ---------- Barre de progression de défilement ---------- */
  const progress = document.createElement("div");
  progress.className = "scroll-progress";
  document.body.appendChild(progress);
  window.addEventListener("scroll", () => {
    const h = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.transform = `scaleX(${h > 0 ? window.scrollY / h : 0})`;
  }, { passive: true });

  /* ---------- Réagit aux changements de langue ---------- */
  document.addEventListener("langchange", e => {
    const code = e.detail.lang;
    refreshLangButton(code);
    renderValues(code);
    renderValuesHome(code);
    refreshDownload(code);
    if (currentCount !== null) paintCount(currentCount);
  });

  /* ---------- Démarrage ---------- */
  initValueModal();

  const startLang = I18nEngine.detect();
  I18nEngine.apply(startLang);
  refreshLangButton(startLang);
  refreshDownload(startLang);
  spawnLeaves();
  observeReveals();
  if (hasCounter) refreshCount();
  setTimeout(observeReveals, 60);

  if (signaturesDispo() && !Signatures.configured) {
    console.info("%cChemin Vert — mode DÉMO", "color:#14713c;font-weight:bold",
      "\nRenseignez config.js (config Firebase) pour activer le compteur réel.");
  }
})();
