/* ==========================================================================
   Chemin Vert — Effets visuels
   --------------------------------------------------------------------------
   Tout ce qui anime le décor sans rien porter d'essentiel :
     · la rosace en filigrane (charte) ;
     · l'éventail des quinze valeurs (accueil), relié à la liste ;
     · la couronne de feuilles autour du grand compteur (adhérer) ;
     · le chemin pointillé qui se dessine au défilement (accueil) ;
     · la lumière de la sphère qui suit le pointeur.

   Ce fichier est chargé en dernier et ne touche à aucun texte. S'il manque
   ou s'il échoue, le site reste entièrement lisible et utilisable.
   ========================================================================== */

(function () {
  "use strict";
  if (typeof Art === "undefined") return;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  /** Regroupe les appels rapprochés (redimensionnement) en un seul. */
  const debounce = (fn, ms = 160) => {
    let t;
    return () => { clearTimeout(t); t = setTimeout(fn, ms); };
  };

  /* ---------- Rosaces en filigrane ---------- */
  document.querySelectorAll("[data-rosette]").forEach(el => {
    el.innerHTML = Art.rosette(parseInt(el.dataset.rosette, 10) || 15);
  });

  /* ---------- Éventail des quinze valeurs (accueil) ----------
     Un pétale par valeur. Survoler une valeur allume son pétale, survoler un
     pétale désigne sa valeur ; au repos, une lueur fait lentement le tour. */
  (function fan() {
    const host = document.getElementById("valuesFan");
    const list = document.getElementById("valuesHome");
    if (!host || !list) return;

    const n = I18N.values.fr.length;
    host.innerHTML = Art.fan(n);
    const petals = Array.from(host.querySelectorAll(".fan__petal"));
    let lit = -1;
    let busy = false;      // le visiteur survole : la lueur automatique s'efface

    function light(i) {
      lit = i;
      petals.forEach((p, k) => p.classList.toggle("is-lit", k === i));
      list.querySelectorAll(".vitem").forEach((v, k) => v.classList.toggle("is-lit", k === i));
    }

    list.addEventListener("pointerover", e => {
      const item = e.target.closest(".vitem");
      if (!item) return;
      busy = true;
      light(Number(item.dataset.i));
    });
    list.addEventListener("pointerleave", () => { busy = false; light(-1); });
    petals.forEach((p, i) => {
      p.addEventListener("pointerenter", () => { busy = true; light(i); });
      p.addEventListener("pointerleave", () => { busy = false; light(-1); });
    });

    // La liste est reconstruite à chaque changement de langue : on y reporte
    // l'état en cours (ce fichier s'exécute après app.js, donc après le rendu).
    document.addEventListener("langchange", () => light(lit));

    if (reduce) { host.classList.add("in"); return; }

    let timer = null;
    let step = -1;
    const tick = () => {
      if (busy) return;
      step = (step + 1) % n;
      light(step);
    };
    new IntersectionObserver(entries => entries.forEach(en => {
      if (en.isIntersecting) {
        host.classList.add("in");
        if (!timer) timer = setInterval(tick, 1700);
      } else {
        clearInterval(timer);
        timer = null;
      }
    }), { threshold: 0.3 }).observe(host);
  })();

  /* ---------- Couronne de feuilles (adhérer) ----------
     Une feuille par signataire, de part et d'autre du grand compteur, comme
     les deux branches d'une couronne de laurier. Les feuilles sont semées
     selon la spirale des tournesols (chacune tourne de l'angle d'or par
     rapport à la précédente), du cœur vers l'extérieur.
     La couronne compte autant de feuilles que le prochain objectif : pleines
     pour les signatures déjà reçues, en simple contour pour celles qui
     manquent encore. Elle laisse le haut et le bas dégagés, pour ne jamais
     passer sous le texte ni sous la barre d'objectif. */
  (function wreath() {
    const host = document.querySelector(".seeds");
    const num = document.querySelector(".join-hero__num");
    if (!host || !num) return;

    const canvas = document.createElement("canvas");
    host.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const GOLDEN = Math.PI * (3 - Math.sqrt(5));
    const MAX = 1500;      // au-delà, une feuille représente plusieurs signataires
    const hero = host.parentElement;
    let state = { value: 0, goal: 100 };
    let leaves = [];
    let leafLen = 0;
    let dpr = 1;
    let raf = 0;

    /** Largeur réelle d'un texte (son bloc, lui, occupe toute la ligne). */
    function textRect(el) {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect();
    }

    /** Place les feuilles : positions, orientation, éloignement du cœur.
        Tout est mesuré sur la page : la couronne s'adapte au chiffre affiché,
        à la langue et à la taille de l'écran. */
    function sow() {
      const n = Math.min(Math.max(1, state.goal), MAX);
      const R = canvas.width / 2;
      const small = window.innerWidth < 700;

      // Le cœur, laissé vide : le chiffre et les deux libellés qui l'encadrent.
      const digits = num.querySelector(".js-counter") || num;
      const d = digits.getBoundingClientRect();
      const cx = d.left + d.width / 2, cy = d.top + d.height / 2;
      let innerCss = Math.max(40, d.width / 2) + (small ? 18 : 36);
      hero.querySelectorAll(".join-hero__pre, .join-hero__post").forEach(el => {
        const r = textRect(el);
        const dx = Math.max(Math.abs(r.left - cx), Math.abs(r.right - cx));
        const dy = Math.min(Math.abs(r.top - cy), Math.abs(r.bottom - cy));
        innerCss = Math.max(innerCss, Math.hypot(dx, dy) + (small ? 8 : 14));
      });
      const inner = innerCss * dpr;
      const outer = Math.max(inner + 50 * dpr, Math.min(R * 0.95, (window.innerWidth / 2 + 26) * dpr));

      // L'ouverture des deux branches : jamais jusqu'à la barre d'objectif.
      let open = (38 * Math.PI) / 180;
      const bar = hero.querySelector(".milestone");
      if (bar) {
        const r = bar.getBoundingClientRect();
        const dx = Math.max(Math.abs(r.left - cx), Math.abs(r.right - cx)) + 8;
        const dy = Math.max(12, r.top - cy - (small ? 16 : 30));
        open = Math.min(open, Math.atan2(dy, dx));
      }
      const limit = Math.sin(open);
      const share = (4 * open) / (2 * Math.PI);          // part du cercle occupée par les deux branches

      const stepArea = ((outer * outer - inner * inner) * share) / n;   // progression de r² par feuille semée
      leafLen = Math.sqrt(Math.PI * stepArea) * 0.8;
      leaves = [];
      for (let j = 0; leaves.length < n && j < n * 12; j++) {
        const t = j * GOLDEN;
        if (Math.abs(Math.sin(t)) > limit) continue;         // hors des deux branches
        const r = Math.sqrt(inner * inner + j * stepArea);
        leaves.push({
          x: R + r * Math.cos(t),
          y: R + r * Math.sin(t),
          a: t + Math.sin(j * 1.7) * 0.5,                   // légère inclinaison, jamais deux fois la même
          k: Math.min(1, (r - inner) / (outer - inner))     // 0 près du cœur, 1 au bord
        });
      }
    }

    function leafPath(l, scale) {
      const len = leafLen * (0.78 + 0.34 * l.k) * scale;
      const wid = len * 0.24;
      ctx.setTransform(Math.cos(l.a), Math.sin(l.a), -Math.sin(l.a), Math.cos(l.a), l.x, l.y);
      ctx.beginPath();
      ctx.moveTo(-len / 2, 0);
      ctx.quadraticCurveTo(0, -wid * 2, len / 2, 0);
      ctx.quadraticCurveTo(0, wid * 2, -len / 2, 0);
      ctx.closePath();
      return len;
    }

    function draw() {
      const n = leaves.length;
      if (!n) return;
      const goal = Math.max(1, state.goal);
      const lit = Math.min(n, goal > MAX ? Math.round((state.value / goal) * n) : state.value);

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.lineJoin = "round";

      for (let i = 0; i < n; i++) {
        const l = leaves[i];
        const len = leafPath(l, 1);
        if (i < lit) {
          // de l'émeraude près du cœur à la menthe au bord
          const g = ctx.createLinearGradient(-len / 2, 0, len / 2, 0);
          g.addColorStop(0, `rgba(0,${Math.round(134 + 50 * l.k)},${Math.round(81 + 22 * l.k)},.78)`);
          g.addColorStop(1, `rgba(${Math.round(23 + 90 * l.k)},${Math.round(217 + 30 * l.k)},${Math.round(120 + 40 * l.k)},.7)`);
          ctx.fillStyle = g;
          ctx.fill();
          // la nervure
          ctx.beginPath(); ctx.moveTo(-len * 0.36, 0); ctx.lineTo(len * 0.34, 0);
          ctx.lineWidth = Math.max(0.6 * dpr, len * 0.035);
          ctx.strokeStyle = "rgba(255,255,255,.55)";
          ctx.stroke();
        } else {
          ctx.fillStyle = "rgba(255,255,255,.55)";
          ctx.fill();
          ctx.lineWidth = Math.max(0.8 * dpr, len * 0.04);
          ctx.strokeStyle = "rgba(0,160,92,.3)";
          ctx.stroke();
        }
      }

      // La feuille la plus récente : plus sombre, auréolée
      if (lit > 0) {
        const l = leaves[lit - 1];
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.beginPath(); ctx.arc(l.x, l.y, leafLen * 0.95, 0, Math.PI * 2);
        const halo = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, leafLen * 0.95);
        halo.addColorStop(0, "rgba(0,246,113,.4)"); halo.addColorStop(1, "rgba(0,246,113,0)");
        ctx.fillStyle = halo; ctx.fill();
        leafPath(l, 1.12);
        ctx.fillStyle = "rgba(0,104,65,.92)";
        ctx.fill();
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    function fit() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const side = Math.round(host.clientWidth * dpr);
      if (side && side !== canvas.width) { canvas.width = canvas.height = side; }
      // La couronne se centre sur le chiffre, où qu'il soit dans le hero
      let y = num.offsetHeight / 2;
      for (let el = num; el && el !== host.parentElement; el = el.offsetParent) y += el.offsetTop;
      host.style.setProperty("--seed-y", y + "px");
      sow();
      draw();
    }

    document.addEventListener("cv:count", e => {
      const regrow = e.detail.goal !== state.goal;
      state = e.detail;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => { if (regrow) sow(); draw(); });
    });
    // Le chiffre change de largeur quand le compteur s'anime ou que la langue
    // change : on réajuste une fois le calme revenu.
    const refit = debounce(fit, 220);
    window.addEventListener("resize", refit);
    document.addEventListener("langchange", refit);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    setTimeout(fit, 1700);     // après l'animation du compteur
    fit();
  })();

  /* ---------- Le chemin (accueil) ----------
     Un fil pointillé part de l'emblème du hero, serpente derrière les
     sections et s'achève sur le fleuron du salut final. Il se dessine à
     mesure que l'on défile, précédé d'une petite sphère. */
  (function trail() {
    const main = document.querySelector("main");
    if (!main || document.body.dataset.page !== "home" || reduce) return;

    /* Deux tracés identiques superposés : le fil complet, à peine visible, et
       le fil déjà parcouru, plus soutenu. Comme le tracé ne remonte jamais,
       révéler le second revient à le rogner à la hauteur atteinte : un simple
       cadre dont on change la hauteur, sans masque à recalculer à chaque image. */
    const host = document.createElement("div");
    host.className = "trail";
    host.setAttribute("aria-hidden", "true");
    host.innerHTML =
      '<svg focusable="false"><path class="trail__ghost"/></svg>' +
      '<div class="trail__clip"><svg focusable="false"><path class="trail__line"/></svg></div>' +
      '<span class="trail__dot"></span>';
    main.insertBefore(host, main.firstChild);

    const svgs = host.querySelectorAll("svg");
    const ghost = host.querySelector(".trail__ghost");
    const line = host.querySelector(".trail__line");
    const clip = host.querySelector(".trail__clip");
    const dot = host.querySelector(".trail__dot");
    let total = 0;
    let table = [];        // correspondance hauteur → longueur le long du tracé
    let ready = false;

    function build() {
      const W = main.clientWidth;
      const H = main.offsetHeight;
      // Trop étroit : le fil passerait sous le texte. On s'en passe.
      if (W < 900) { host.style.display = "none"; ready = false; return; }
      host.style.display = "";
      svgs.forEach(svg => {
        svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
        svg.style.width = W + "px";
        svg.style.height = H + "px";
      });

      const mainTop = main.getBoundingClientRect().top;
      const mid = el => { const r = el.getBoundingClientRect(); return r.top - mainTop + r.height / 2; };

      // Les marges de part et d'autre de la colonne de contenu
      const content = Math.min(1120, W * 0.92);
      const margin = (W - content) / 2;
      const left = Math.max(26, margin - Math.min(84, margin * 0.55));
      const right = W - left;

      // Départ : juste sous l'emblème (la sphère et son mot-symbole), pour ne
      // jamais passer sur les lettres.
      const pts = [];
      const emblem = document.getElementById("heroEmblem");
      if (emblem) {
        const r = emblem.getBoundingClientRect();
        pts.push([r.left + r.width / 2, r.bottom - mainTop + 22]);
      } else {
        pts.push([W / 2, 120]);
      }
      const stops = [".pillars", "#values", ".mblocks", ".cband", ".section--explore"];
      let side = 0;      // 0 : à gauche, 1 : à droite — en alternance
      stops.forEach(sel => {
        const el = document.querySelector(sel);
        if (!el) return;
        pts.push([side ? right : left, mid(el)]);
        side = 1 - side;
      });
      // Arrivée : le fleuron qui précède le salut final, au centre de la page
      const salut = document.querySelector(".salut");
      if (salut) {
        const r = salut.getBoundingClientRect();
        pts.push([r.left + r.width / 2, r.top - mainTop + parseFloat(getComputedStyle(salut).paddingTop) + 13]);
      } else {
        pts.push([W / 2, H - 40]);
      }

      // Courbes en S, tangentes verticales à chaque étape : la hauteur ne
      // revient jamais en arrière, ce qui permet de la relier au défilement.
      let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        const ym = (y0 + y1) / 2;
        d += `C${x0.toFixed(1)} ${ym.toFixed(1)} ${x1.toFixed(1)} ${ym.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
      }
      ghost.setAttribute("d", d);
      line.setAttribute("d", d);
      total = ghost.getTotalLength();

      table = [];
      const samples = 260;
      for (let i = 0; i <= samples; i++) {
        const l = (total * i) / samples;
        table.push([ghost.getPointAtLength(l).y, l]);
      }
      ready = true;
      update();
    }

    function lengthAt(y) {
      if (y <= table[0][0]) return 0;
      for (let i = 1; i < table.length; i++) {
        if (table[i][0] >= y) {
          const [y0, l0] = table[i - 1], [y1, l1] = table[i];
          return l0 + ((y - y0) / Math.max(1e-6, y1 - y0)) * (l1 - l0);
        }
      }
      return total;
    }

    let ticking = false;
    function update() {
      ticking = false;
      if (!ready) return;
      const mainTop = main.getBoundingClientRect().top;
      const l = lengthAt(-mainTop + window.innerHeight * 0.62);
      const p = ghost.getPointAtLength(l);
      clip.style.height = Math.max(0, p.y).toFixed(1) + "px";
      dot.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      host.classList.toggle("is-on", l > 4 && l < total - 6);
    }
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", debounce(build));
    window.addEventListener("load", build);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(build);
    // Le contenu bouge encore un peu après le chargement (compteur, images)
    setTimeout(build, 900);
    build();
  })();

  /* ---------- La lumière de la sphère suit le pointeur ---------- */
  (function emblem() {
    const hero = document.getElementById("hero");
    const visual = document.querySelector(".emblem-visual");
    if (!hero || !visual || reduce || !finePointer) return;
    let raf = 0;
    hero.addEventListener("pointermove", e => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = hero.getBoundingClientRect();
        const px = ((e.clientX - r.left) / r.width) * 2 - 1;
        const py = ((e.clientY - r.top) / r.height) * 2 - 1;
        visual.style.setProperty("--px", px.toFixed(3));
        visual.style.setProperty("--py", py.toFixed(3));
      });
    });
    hero.addEventListener("pointerleave", () => {
      visual.style.setProperty("--px", 0);
      visual.style.setProperty("--py", 0);
    });
  })();
})();
