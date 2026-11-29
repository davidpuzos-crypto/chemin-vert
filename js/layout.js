/* ==========================================================================
   Chemin Vert — En-tête & pied de page partagés
   Injectés sur chaque page dans #site-header / #site-footer.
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

const Layout = {
  header() {
    return `
    <header class="nav" id="nav">
      <a href="accueil.html" class="nav__brand" aria-label="Chemin Vert">
        <img class="nav__logo" id="navLogo" src="assets/logo.png" alt="" />
        <span class="nav__name">Chemin&nbsp;Vert</span>
      </a>

      <nav class="nav__links" id="navLinks">
        <a href="accueil.html"  data-nav="home"    data-i18n="nav.home">Accueil</a>
        <a href="charte.html"   data-nav="charter" data-i18n="nav.charter">La charte</a>
        <a href="adherer.html"  data-nav="join"    data-i18n="nav.join">Adhérer</a>
        ${shopEnabled() ? `<a href="boutique.html" data-nav="shop"    data-i18n="nav.shop">Boutique</a>` : ""}
      </nav>

      <div class="nav__actions">
        <div class="lang" id="lang">
          <button class="lang__btn" id="langBtn" aria-haspopup="listbox" aria-expanded="false">
            <span class="lang__flag" id="langFlag">🇫🇷</span>
            <span class="lang__code" id="langCode">FR</span>
            <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
          <ul class="lang__menu" id="langMenu" role="listbox"></ul>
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

  footer() {
    return `
    <footer class="footer">
      <div class="footer__land" aria-hidden="true">${LANDSCAPE}
      </div>
      <div class="container footer__inner">
        <div class="footer__brand">
          <img class="footer__logo" id="footerLogo" src="assets/logo.png" alt="" />
          <div>
            <strong>Chemin Vert</strong>
            <p data-i18n="footer.tagline">Reprenons le chemin des valeurs qui nous unissent.</p>
          </div>
        </div>
        <nav class="footer__nav">
          <a href="accueil.html"  data-i18n="nav.home">Accueil</a>
          <a href="charte.html"   data-i18n="nav.charter">La charte</a>
          <a href="adherer.html"  data-i18n="nav.join">Adhérer</a>
          ${shopEnabled() ? `<a href="boutique.html" data-i18n="nav.shop">Boutique</a>` : ""}
        </nav>
        <div class="footer__meta">
          <p class="footer__rights">© <span id="year"></span> Chemin Vert — <span data-i18n="footer.rights">Tous droits réservés.</span></p>
          <p class="footer__legal">
            <a href="mentions-legales.html" data-i18n="legal.mentions">Mentions légales</a>
            <span aria-hidden="true">·</span>
            <a href="confidentialite.html" data-i18n="legal.privacy">Politique de confidentialité</a>
            ${shopEnabled() ? `<span aria-hidden="true">·</span>
            <a href="cgv.html" data-i18n="legal.cgv">Conditions générales de vente</a>
            <span aria-hidden="true">·</span>
            <a href="retractation.html" data-i18n="legal.withdraw">Renoncer au contrat ici</a>` : ""}
          </p>
        </div>
      </div>
    </footer>`;
  },

  inject() {
    const h = document.getElementById("site-header");
    if (h) h.innerHTML = this.header();
    const f = document.getElementById("site-footer");
    if (f) f.innerHTML = this.footer();

    // Lien de navigation actif (+ aria-current pour l'accessibilité)
    const page = document.body.dataset.page;
    document.querySelectorAll("[data-nav]").forEach(a => {
      const on = a.dataset.nav === page;
      a.classList.toggle("active", on);
      if (on) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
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
