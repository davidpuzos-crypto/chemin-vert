/* ==========================================================================
   Chemin Vert — En-tête, pied de page et liste des valeurs
   --------------------------------------------------------------------------
   Ces gabarits servent deux fois, à partir du même code :

   - scripts/pages.mjs les écrit d'avance dans le HTML de chaque page et de
     chaque langue. Le visiteur les voit donc dès la première image, et les
     moteurs de recherche les lisent sans avoir à exécuter de JavaScript ;
   - le navigateur ne les reconstruit que si la page n'a pas été préparée, ou
     si elle n'est plus à jour (boutique ouverte ou fermée entre-temps).

   La page active est indiquée par <body data-page="home|charter|join|shop">.
   ========================================================================== */

/* Boutique ouverte ? Piloté par SHOP_ENABLED dans config.js. Tant qu'elle est
   fermée, ses liens ne sont pas rendus du tout, plutôt que masqués en CSS.

   Le lien « Renoncer au contrat ici » du pied de page n'est pas décoratif :
   depuis le 19 juin 2026, un site qui vend en ligne doit l'afficher de façon
   visible et permanente. Ne pas le retirer tant que la boutique est ouverte. */
const shopEnabled = () =>
  !(window.CHEMIN_VERT_CONFIG && window.CHEMIN_VERT_CONFIG.SHOP_ENABLED === false);

/* Paysage du pied de page : trois plans de collines, le chemin qui les
   traverse, et la sphère du mouvement qui se lève à l'horizon. Décor pur
   (aria-hidden). Le chemin est tracé en trois tronçons, un par colline, pour
   passer derrière chaque crête comme un vrai sentier. */
const LANDSCAPE = `
        <svg viewBox="0 0 1440 250" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
          <defs>
            <radialGradient id="ldSun" cx="38%" cy="30%" r="78%">
              <stop offset="0" stop-color="#f1fff4"/><stop offset=".28" stop-color="#8dffb3"/>
              <stop offset=".66" stop-color="#17d978"/><stop offset="1" stop-color="#00a05c"/>
            </radialGradient>
            <radialGradient id="ldGlow">
              <stop offset="0" stop-color="#00f671" stop-opacity=".42"/><stop offset="1" stop-color="#00f671" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="ldFar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c6fbd1"/><stop offset="1" stop-color="#93f0ae"/></linearGradient>
            <linearGradient id="ldMid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#52e392"/><stop offset="1" stop-color="#12b866"/></linearGradient>
            <linearGradient id="ldNear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00a05c"/><stop offset="1" stop-color="#006841"/></linearGradient>
          </defs>
          <circle class="ld-glow" cx="930" cy="112" r="210" fill="url(#ldGlow)"/>
          <circle class="ld-sun" cx="930" cy="112" r="60" fill="url(#ldSun)"/>

          <path fill="url(#ldFar)" d="M0 152C150 112 320 104 480 134S800 176 1000 142s300-42 440-14v122H0z"/>
          <g fill="#5fdc97">
            <ellipse cx="1236" cy="96" rx="6" ry="19"/><ellipse cx="1254" cy="100" rx="5" ry="15"/>
            <ellipse cx="402" cy="100" rx="6" ry="18"/>
          </g>
          <path fill="#eafff0" fill-opacity=".9" d="M852 204c10-16 30-32 44-48l5 1c-10 18-30 34-36 50z"/>

          <path fill="url(#ldMid)" d="M0 196C190 152 380 152 560 180s340 26 530-8 250-20 350 2v76H0z"/>
          <g>
            <rect x="282.5" y="146" width="3" height="16" rx="1.5" fill="#006841"/><circle cx="284" cy="140" r="13" fill="#00a05c"/>
            <rect x="312.5" y="150" width="3" height="14" rx="1.5" fill="#006841"/><circle cx="314" cy="146" r="10" fill="#008651"/>
            <rect x="1180.5" y="148" width="3" height="16" rx="1.5" fill="#006841"/><circle cx="1182" cy="142" r="12" fill="#00a05c"/>
          </g>
          <path fill="#eafff0" fill-opacity=".92" d="M770 232c22-12 58-18 76-33l12 1c-14 17-46 24-62 34z"/>

          <path fill="url(#ldNear)" d="M0 232c220-34 480-24 700-8s420-8 740-22v48H0z"/>
          <path fill="#eafff0" d="M548 250c50-12 150-12 196-24l22 2c-30 16-90 18-116 22z"/>
        </svg>`;

/* Petite feuille : puce de secours de la liste des valeurs, si les
   pictogrammes (js/art.js) ne sont pas chargés. */
const LEAF_BULLET =
  '<svg class="vitem__leaf" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
  '<path d="M12 2C7 4 3 8 3 14c0 4 3 8 9 8 0-6-1-9-4-12 4 1 7 4 9 9 1-9-2-14-5-17z"/></svg>';

const GLOBE =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">' +
  '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 2.5 15.4 0 18M12 3c-2.5 2.6-2.5 15.4 0 18"/></svg>';

const Layout = {
  /* Ce que les gabarits ont besoin de savoir sur la page. Dans le navigateur,
     tout se lit dans le document ; scripts/pages.mjs fournit les mêmes
     valeurs à la main.
       page  : page active (data-page du <body>)
       lang  : langue de la page
       shop  : boutique ouverte ?
       logo  : assets/logo.png existe ? (dans le navigateur on l'essaie, et
               l'image s'efface d'elle-même si elle manque)
       root  : chemin vers la racine du site ("" ou "../")
       links : adresse de cette même page dans chaque langue
       year  : année du pied de page */
  context(o = {}) {
    const d = typeof document !== "undefined" ? document : null;
    const moteur = typeof I18nEngine !== "undefined" ? I18nEngine : null;
    // Le repli n'est calculé que s'il sert : hors navigateur, il n'aurait
    // ni document ni stockage à interroger.
    const pick = (v, repli) => (v !== undefined ? v : repli());
    return {
      page:  pick(o.page,  () => (d && d.body ? d.body.dataset.page : "")),
      lang:  pick(o.lang,  () => (moteur ? moteur.detect() : "fr")),
      shop:  pick(o.shop,  () => shopEnabled()),
      logo:  pick(o.logo,  () => true),
      root:  pick(o.root,  () => (moteur ? moteur.root : "")),
      links: pick(o.links, () => (moteur ? moteur.links() : {})),
      year:  pick(o.year,  () => new Date().getFullYear())
    };
  },

  header(opts) {
    const o = this.context(opts);
    const meta = I18N.languages[o.lang] || I18N.languages.fr;
    const actif = page => (o.page === page ? ' class="active" aria-current="page"' : "");

    /* Une langue = un lien. Là où la page existe dans chaque langue, le lien y
       mène pour de bon : il fonctionne sans JavaScript et les moteurs de
       recherche le suivent. Écrit sans espace entre les éléments, comme le
       faisait le script qui les ajoutait un à un. */
    const menu = Object.entries(I18N.languages).map(([code, m]) =>
      `<li><a href="${o.links[code] || "#"}" hreflang="${code}" lang="${code}" data-lang="${code}"` +
      (code === o.lang ? ' class="active" aria-current="true"' : "") +
      `><span class="flag">${m.flag}</span><span>${m.label}</span></a></li>`
    ).join("");

    return `
    <header class="nav" id="nav">
      <a href="accueil.html" class="nav__brand${o.logo ? "" : " no-logo"}" aria-label="Chemin Vert">
        ${o.logo ? `<img class="nav__logo" id="navLogo" src="${o.root}assets/logo.png" alt="" />` : ""}
        <span class="nav__name">Chemin&nbsp;Vert</span>
      </a>

      <nav class="nav__links" id="navLinks">
        <a href="accueil.html"  data-nav="home"    data-i18n="nav.home"${actif("home")}>Accueil</a>
        <a href="charte.html"   data-nav="charter" data-i18n="nav.charter"${actif("charter")}>La charte</a>
        <a href="adherer.html"  data-nav="join"    data-i18n="nav.join"${actif("join")}>Adhérer</a>
        ${o.shop ? `<a href="boutique.html" data-nav="shop"    data-i18n="nav.shop"${actif("shop")}>Boutique</a>` : ""}
      </nav>

      <div class="nav__actions">
        <div class="lang" id="lang">
          <button class="lang__btn" id="langBtn" aria-expanded="false" aria-controls="langMenu">
            <span class="lang__flag" id="langFlag">${meta.flag}</span>
            <span class="lang__code" id="langCode">${o.lang.toUpperCase()}</span>
            <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
          <ul class="lang__menu" id="langMenu">${menu}</ul>
        </div>

        <a href="adherer.html" class="btn btn--sm btn--primary nav__cta">
          <span data-i18n="nav.join">Adhérer</span>
          <span class="nav__cta-count js-counter" aria-hidden="true">—</span>
        </a>

        <button class="nav__burger" id="burger" aria-label="Menu">
          <span></span><span></span><span></span>
        </button>
      </div>
    </header>`;
  },

  footer(opts) {
    const o = this.context(opts);
    return `
    <footer class="footer">
      <div class="footer__land" aria-hidden="true">${LANDSCAPE}
      </div>
      <div class="container footer__inner">
        <div class="footer__brand${o.logo ? "" : " no-logo"}">
          ${o.logo ? `<img class="footer__logo" id="footerLogo" src="${o.root}assets/logo.png" alt="" />` : ""}
          <div>
            <strong>Chemin Vert</strong>
            <p data-i18n="footer.tagline">Reprenons le chemin des valeurs qui nous unissent.</p>
          </div>
        </div>
        <nav class="footer__nav">
          <a href="accueil.html"  data-i18n="nav.home">Accueil</a>
          <a href="charte.html"   data-i18n="nav.charter">La charte</a>
          <a href="adherer.html"  data-i18n="nav.join">Adhérer</a>
          ${o.shop ? `<a href="boutique.html" data-i18n="nav.shop">Boutique</a>` : ""}
        </nav>
        <div class="footer__meta">
          <p class="footer__rights">© <span id="year">${o.year}</span> Chemin Vert — <span data-i18n="footer.rights">Tous droits réservés.</span></p>
          <p class="footer__legal">
            <a href="mentions-legales.html" data-i18n="legal.mentions">Mentions légales</a>
            <span aria-hidden="true">·</span>
            <a href="confidentialite.html" data-i18n="legal.privacy">Politique de confidentialité</a>
            ${o.shop ? `<span aria-hidden="true">·</span>
            <a href="cgv.html" data-i18n="legal.cgv">Conditions générales de vente</a>
            <span aria-hidden="true">·</span>
            <a href="retractation.html" data-i18n="legal.withdraw">Renoncer au contrat ici</a>` : ""}
          </p>
        </div>
      </div>
    </footer>`;
  },

  /* ---------- Les quinze valeurs ----------
     Deux présentations : la liste de l'accueil et les cartes de la charte.
     Chaque valeur porte son pictogramme (js/art.js) ; à défaut, la feuille. */
  valuesHome(lang) {
    const dessin = i => (typeof Art !== "undefined" ? Art.glyph(i) : "");
    return (I18N.values[lang] || I18N.values.fr)
      .map((v, i) => {
        const ico = dessin(i);
        const bullet = ico ? `<span class="vitem__ico" aria-hidden="true">${ico}</span>` : LEAF_BULLET;
        return `<span class="vitem" data-i="${i}">${bullet}<span>${v}</span></span>`;
      })
      .join("");
  },

  valuesGrid(lang) {
    const dessin = i => (typeof Art !== "undefined" ? Art.glyph(i) : "");
    const principale = I18N.values[lang] || I18N.values.fr;
    // Sous chaque valeur, le même mot dans deux autres langues
    const autres = Object.keys(I18N.values).filter(l => l !== lang).slice(0, 2);
    return principale
      .map((name, i) => {
        const alt = autres.map(l => `<span>${I18N.values[l][i]}</span>`).join("");
        const ico = dessin(i);
        return `<article class="value" style="transition-delay:${(i % 5) * 60}ms">` +
          (ico ? `<span class="value__ico" aria-hidden="true">${ico}</span>` : "") +
          `<span class="value__idx">${String(i + 1).padStart(2, "0")}</span>` +
          `<h3 class="value__name">${name}</h3>` +
          `<div class="value__alt">${alt}</div>` +
          `<span class="value__globe">${GLOBE}</span>` +
          `</article>`;
      })
      .join("");
  },

  /* ---------- Boutique : fiches en attente ----------
     Trois silhouettes de fiche produit, le temps que le catalogue arrive.
     Écrites d'avance dans la page : la place du catalogue est ainsi réservée
     dès la première image, et rien ne saute quand il s'affiche. */
  skeletons(n = 3) {
    return Array.from({ length: n }, () => `
      <article class="product product--skeleton" aria-hidden="true">
        <div class="sk sk--visual"></div>
        <div class="product__body">
          <div class="sk sk--line sk--title"></div>
          <div class="sk sk--line sk--short"></div>
          <div class="sk sk--pills"></div>
          <div class="sk sk--btn"></div>
        </div>
      </article>`).join("");
  },

  /* Marque posée sur les blocs écrits d'avance : tant qu'elle correspond à
     l'état de la page, le navigateur n'a rien à reconstruire. */
  stamp(o) {
    return `${o.lang}|${o.shop ? 1 : 0}`;
  },

  inject() {
    const o = this.context();
    const marque = this.stamp(o);
    [["site-header", "header"], ["site-footer", "footer"]].forEach(([id, partie]) => {
      const hote = document.getElementById(id);
      if (!hote) return;
      if (hote.dataset.static === marque && hote.firstElementChild) return;   // déjà en place
      hote.innerHTML = this[partie](o);
    });

    // Logo absent : on masque l'image sans gestionnaire `onerror` en ligne,
    // que la politique de sécurité du contenu (CSP) interdit à juste titre.
    // La classe « no-logo » permet au pied de page de montrer la sphère à la
    // place du logo tant que assets/logo.png n'est pas déposé.
    document.querySelectorAll(".nav__logo, .footer__logo").forEach(img => {
      const hide = () => {
        img.style.display = "none";
        if (img.parentElement) img.parentElement.classList.add("no-logo");
      };
      if (img.complete && img.naturalWidth === 0) hide();   // échec déjà survenu
      else img.addEventListener("error", hide, { once: true });
    });

    // Année du pied de page
    const y = document.getElementById("year");
    if (y) y.textContent = new Date().getFullYear();
  }
};
