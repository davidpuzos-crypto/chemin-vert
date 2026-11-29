/* ==========================================================================
   Chemin Vert — Boutique
   Le catalogue est chargé automatiquement depuis Printful via la fonction
   serverless /api/get-products (la clé API reste côté serveur).

   Le paiement passe par la page hébergée de SumUp : aucun numéro de carte ne
   transite par ce site. SumUp ne demande ni adresse ni frais de port : c'est
   donc le panier qui recueille l'adresse de livraison, affiche les frais de
   port réels et le total, puis envoie le client payer.

   Tous les montants affichés viennent du serveur, qui les relit dans
   Printful. Ce fichier n'en calcule aucun de lui-même au moment de payer.
   ========================================================================== */

(function () {
  "use strict";

  const grid = document.getElementById("shopGrid");
  if (!grid) return; // pas sur la page boutique

  const notice = document.getElementById("shopNotice");
  const trust = document.getElementById("shopTrust");
  const fab = document.getElementById("cartFab");
  const CART_KEY = "cv_cart";
  const CHECKOUT_KEY = "cv_checkout";      // adresse en cours de saisie (onglet)
  const PENDING_KEY = "cv_pending_order";  // commande partie au paiement
  const MAX_QTY = 20;
  const REF_RE = /^CV-[2-9A-HJ-NP-Z]{10}$/;

  /* Boutique fermée au public (SHOP_ENABLED: false dans config.js) : elle
     reste utilisable à l'adresse boutique.html?apercu=1, pour essayer un vrai
     paiement avant l'ouverture. Le mode aperçu vaut pour l'onglet en cours. */
  const SHOP_CLOSED = !!(window.CHEMIN_VERT_CONFIG && window.CHEMIN_VERT_CONFIG.SHOP_ENABLED === false);
  const PREVIEW = (() => {
    const demande = /[?&]apercu\b/.test(location.search);
    try {
      if (demande) sessionStorage.setItem("cv_apercu", "1");
      return sessionStorage.getItem("cv_apercu") === "1";
    } catch { return demande; }
  })();

  /* ---------------- Utilitaires ---------------- */
  const t = (k) => (typeof I18nEngine !== "undefined" ? I18nEngine.get(k) : k);
  const money = (amount, currency = "EUR") =>
    new Intl.NumberFormat(typeof I18nEngine !== "undefined" ? I18nEngine.current : "fr", {
      style: "currency", currency
    }).format(amount);

  const esc = (s) => String(s).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const clamp = (n) => Math.max(1, Math.min(MAX_QTY, n));
  const getCart = () => { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; } };
  const saveCart = (c) => { try { localStorage.setItem(CART_KEY, JSON.stringify(c)); } catch {} };

  let CATALOG = [];
  let COUNTRIES = ["FR"];   // pays de livraison ouverts, donnés par le serveur
  let cartUI = null;        // renseigné par initCartUI()
  const variantById = new Map();

  /* ---------------- Message éphémère ---------------- */
  const toastEl = document.getElementById("shopToast");
  let toastTimer;
  function hideToast() {
    if (!toastEl) return;
    clearTimeout(toastTimer);
    toastEl.classList.remove("show");
    toastEl.hidden = true;
  }
  function toast(message, duree = 2200) {
    if (!toastEl) return;
    // Inutile — et gênant — quand le tiroir est ouvert : il recouvrirait le
    // bouton « Commander », alors que le panier affiche déjà la modification.
    if (document.getElementById("cart")?.classList.contains("open")) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    // Forcer un reflow pour rejouer l'animation si un message est déjà affiché
    void toastEl.offsetWidth;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
      setTimeout(() => { toastEl.hidden = true; }, 300);
    }, duree);
  }

  /* ---------------- Chargement du catalogue ---------------- */
  /* Les fiches en attente sont déjà dans la page quand elle a été préparée
     (scripts/pages.mjs) : on ne les réécrit que si elles manquent. */
  function skeletons(n) {
    if (grid.querySelectorAll(".product--skeleton").length === n) return;
    grid.innerHTML = Layout.skeletons(n);
  }

  /* Boutique fermée, ou catalogue injoignable : même rendu dans les deux cas.
     « La boutique ouvre bientôt », ni grille, ni arguments de confiance, ni
     bouton panier — donc aucun chemin vers le paiement. */
  function showClosed() {
    grid.innerHTML = "";
    grid.hidden = true;
    if (notice) notice.hidden = false;
    if (trust) trust.hidden = true;
    if (fab) fab.style.display = "none";
  }

  async function loadCatalog() {
    // Fermée : on n'appelle même pas Printful (sauf en mode aperçu).
    if (SHOP_CLOSED && !PREVIEW) {
      showClosed();
      return;
    }
    const bandeau = document.getElementById("shopPreview");
    if (bandeau) bandeau.hidden = !(SHOP_CLOSED && PREVIEW);

    skeletons(3);
    grid.setAttribute("aria-busy", "true");

    try {
      const res = await fetch("/api/get-products");
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      CATALOG = Array.isArray(data.products) ? data.products : [];
      const pays = (Array.isArray(data.countries) ? data.countries : []).filter(c => /^[A-Z]{2}$/.test(c));
      if (pays.length) COUNTRIES = pays;
    } catch (err) {
      console.warn("Boutique indisponible :", err.message);
      CATALOG = [];
    }

    grid.removeAttribute("aria-busy");
    variantById.clear();
    CATALOG.forEach(p => p.variants.forEach(v => variantById.set(v.id, { ...v, productName: p.name })));

    if (!CATALOG.length) {
      showClosed();
      return;
    }

    if (notice) notice.hidden = true;
    if (trust) trust.hidden = false;
    grid.hidden = false;
    // Une seule fiche ne doit pas s'étirer sur toute la largeur.
    grid.classList.toggle("shop__grid--few", CATALOG.length < 3);
    renderProducts();
    renderCart();
    cartUI?.refresh();
  }

  /* ---------------- Fiches produits ---------------- */
  function renderProducts() {
    grid.innerHTML = CATALOG.map((p, pi) => {
      const first = p.variants[0];
      const multi = p.variants.length > 1;
      const sizes = p.variants.map((v, i) => `
        <label class="size ${i === 0 ? "is-checked" : ""}">
          <input type="radio" name="size-${pi}" value="${esc(v.id)}" ${i === 0 ? "checked" : ""}>
          <span>${esc(v.size)}</span>
        </label>`).join("");

      return `
      <article class="product reveal" data-product="${pi}">
        <button type="button" class="product__visual product__visual--photo js-open"
                aria-label="${esc(t("shop.view"))} — ${esc(p.name)}">
          ${first.image ? `<img src="${esc(first.image)}" alt="${esc(p.name)}" loading="lazy" class="product__img">` : ""}
          <span class="product__price js-price">${money(parseFloat(first.price), first.currency)}</span>
          <span class="product__zoom" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6M11 8v6M8 11h6"/></svg>
          </span>
        </button>
        <div class="product__body">
          <h3>${esc(p.name)}</h3>
          ${multi ? `
          <p class="product__sizelabel" id="sizelabel-${pi}">${esc(t("shop.size"))}</p>
          <div class="sizes" role="radiogroup" aria-labelledby="sizelabel-${pi}">${sizes}</div>` : `
          <p class="product__sizelabel">${esc(first.size)}</p>
          <div class="sizes" hidden>${sizes}</div>`}
          <div class="product__buy">
            <div class="qty" role="group" aria-label="${esc(t("shop.qty"))}">
              <button type="button" class="js-q" data-step="-1" aria-label="${esc(t("shop.decrease"))}">&minus;</button>
              <output class="js-qval">1</output>
              <button type="button" class="js-q" data-step="1" aria-label="${esc(t("shop.increase"))}">+</button>
            </div>
            <button class="btn btn--primary product__add js-add">
              <span>${esc(t("shop.add"))}</span>
            </button>
          </div>
        </div>
      </article>`;
    }).join("");

    grid.querySelectorAll(".product").forEach(card => {
      const priceEl = card.querySelector(".js-price");
      const imgEl = card.querySelector(".product__img");
      const qtyEl = card.querySelector(".js-qval");
      const pi = Number(card.dataset.product);
      const product = CATALOG[pi];

      // Changement de taille : prix et visuel suivent
      card.querySelectorAll('input[type="radio"]').forEach(radio => {
        radio.addEventListener("change", () => {
          card.querySelectorAll(".size").forEach(l => l.classList.remove("is-checked"));
          radio.closest(".size").classList.add("is-checked");
          const v = variantById.get(radio.value);
          if (v) {
            priceEl.textContent = money(parseFloat(v.price), v.currency);
            if (imgEl && v.image) imgEl.src = v.image;
          }
        });
      });

      // Sélecteur de quantité
      card.querySelectorAll(".js-q").forEach(btn => {
        btn.addEventListener("click", () => {
          qtyEl.value = clamp(Number(qtyEl.value) + Number(btn.dataset.step));
        });
      });

      card.querySelector(".js-add").addEventListener("click", (e) => {
        const id = card.querySelector('input[type="radio"]:checked')?.value || product.variants[0].id;
        addToCart(id, clamp(Number(qtyEl.value)));
        qtyEl.value = 1;
        flash(e.currentTarget);
      });

      // Clic sur le visuel : fiche agrandie, sur la taille déjà sélectionnée
      card.querySelector(".js-open")?.addEventListener("click", () => {
        const id = card.querySelector('input[type="radio"]:checked')?.value || product.variants[0].id;
        openProduct(pi, id);
      });
    });

    // Les cartes injectées après coup doivent aussi apparaître en fondu
    grid.querySelectorAll(".reveal").forEach(el => el.classList.add("in"));
  }

  function flash(btn) {
    const span = btn.querySelector("span");
    const prev = span.textContent;
    span.textContent = t("shop.added");
    btn.classList.add("added");
    setTimeout(() => { span.textContent = prev; btn.classList.remove("added"); }, 1200);
  }

  /* ---------------- Panier ---------------- */
  function addToCart(variantId, qty = 1) {
    const cart = getCart();
    const line = cart.find(l => l.id === variantId);
    if (line) line.qty = clamp(line.qty + qty);
    else cart.push({ id: variantId, qty: clamp(qty) });
    saveCart(cart);
    renderCart();

    const v = variantById.get(variantId);
    toast(`${v ? v.productName + " · " + v.size : ""} — ${t("shop.added")}`.trim());
    if (fab) { fab.classList.remove("bump"); void fab.offsetWidth; fab.classList.add("bump"); }
  }

  function renderCart() {
    const badge = document.getElementById("cartBadge");
    const itemsEl = document.getElementById("cartItems");
    const totalEl = document.getElementById("cartTotal");
    const countEl = document.getElementById("cartCount");
    if (!itemsEl || !totalEl) return;

    // On ignore silencieusement les variantes disparues du catalogue
    const cart = getCart().filter(l => variantById.has(l.id));
    saveCart(cart);

    const count = cart.reduce((n, l) => n + l.qty, 0);
    if (badge) { badge.textContent = count; badge.classList.toggle("show", count > 0); }
    if (countEl) countEl.textContent = count ? `(${count})` : "";

    if (!cart.length) {
      itemsEl.innerHTML = `
        <div class="cart__empty">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/></svg>
          <p>${esc(t("shop.cart_empty"))}</p>
          <button type="button" class="btn btn--ghost" id="cartContinue">${esc(t("shop.continue"))}</button>
        </div>`;
      totalEl.textContent = money(0);
      return;
    }

    let total = 0;
    itemsEl.innerHTML = cart.map(l => {
      const v = variantById.get(l.id);
      total += parseFloat(v.price) * l.qty;
      return `
      <div class="cart__row">
        <div class="cart__thumb">${v.image ? `<img src="${esc(v.image)}" alt="">` : ""}</div>
        <div class="cart__info">
          <strong>${esc(v.productName)}</strong>
          <span>${esc(v.size)} · ${money(parseFloat(v.price), v.currency)}</span>
        </div>
        <div class="cart__qty">
          <button data-act="dec" data-id="${esc(l.id)}" aria-label="${esc(t("shop.decrease"))}">&minus;</button>
          <span>${l.qty}</span>
          <button data-act="inc" data-id="${esc(l.id)}" aria-label="${esc(t("shop.increase"))}">+</button>
        </div>
        <button class="cart__rm" data-act="rm" data-id="${esc(l.id)}" aria-label="${esc(t("shop.remove"))}">&times;</button>
      </div>`;
    }).join("");

    totalEl.textContent = money(total);
  }

  /* ---------------- Dialogues (tiroir + fiche agrandie) ----------------
     Deux dialogues partagent les mêmes exigences : fermeture par Échap, focus
     retenu à l'intérieur puis restitué, arrière-plan non défilable. */
  function makeDialog(el, extra = []) {
    let lastFocused = null;
    const focusables = () =>
      [...el.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
        .filter(n => !n.disabled && n.offsetParent !== null);

    function open() {
      hideToast();
      lastFocused = document.activeElement;
      el.classList.add("open");
      extra.forEach(n => n?.classList.add("open"));
      el.setAttribute("aria-hidden", "false");
      document.body.classList.add("no-scroll");
      // Le dialogue est encore en `visibility: hidden` à cet instant, et un
      // élément invisible refuse le focus : on attend le rendu suivant.
      requestAnimationFrame(() => focusables()[0]?.focus());
    }
    function close() {
      el.classList.remove("open");
      extra.forEach(n => n?.classList.remove("open"));
      el.setAttribute("aria-hidden", "true");
      // Un autre dialogue peut rester ouvert : on ne relâche le fond qu'après.
      if (!document.querySelector(".cart.open, .pmodal.open")) {
        document.body.classList.remove("no-scroll");
      }
      lastFocused?.focus();
    }

    document.addEventListener("keydown", e => {
      if (!el.classList.contains("open")) return;
      if (e.key === "Escape") { close(); return; }
      if (e.key !== "Tab") return;
      const f = focusables();
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    return { open, close };
  }

  /* ---------------- Fiche produit agrandie ---------------- */
  let productDialog = null;

  function initProductModal() {
    const modal = document.getElementById("pModal");
    if (!modal) return;
    productDialog = makeDialog(modal);

    // Clic en dehors du panneau
    modal.addEventListener("click", e => {
      if (!e.target.closest(".pmodal__box")) productDialog.close();
    });
    document.getElementById("pmClose")?.addEventListener("click", () => productDialog.close());

    const qtyEl = document.getElementById("pmQty");
    document.getElementById("pmMinus")?.addEventListener("click", () => { qtyEl.value = clamp(Number(qtyEl.value) - 1); });
    document.getElementById("pmPlus")?.addEventListener("click", () => { qtyEl.value = clamp(Number(qtyEl.value) + 1); });

    document.getElementById("pmAdd")?.addEventListener("click", () => {
      const id = modal.querySelector('input[name="pm-size"]:checked')?.value;
      if (!id) return;
      const qty = clamp(Number(qtyEl.value));
      productDialog.close();          // fermer d'abord : le message reste visible
      addToCart(id, qty);
    });
  }

  function openProduct(productIndex, variantId) {
    const modal = document.getElementById("pModal");
    const product = CATALOG[productIndex];
    if (!modal || !product || !productDialog) return;

    const imgEl = document.getElementById("pmImg");
    const priceEl = document.getElementById("pmPrice");
    const sizesEl = document.getElementById("pmSizes");
    const multi = product.variants.length > 1;

    document.getElementById("pmTitle").textContent = product.name;
    document.getElementById("pmQty").value = 1;
    document.getElementById("pmSizeLabel").hidden = !multi;
    sizesEl.hidden = !multi;

    const paint = (v) => {
      priceEl.textContent = money(parseFloat(v.price), v.currency);
      if (v.image) { imgEl.src = v.image; imgEl.alt = `${product.name} — ${v.size}`; }
      else { imgEl.removeAttribute("src"); imgEl.alt = ""; }
    };

    sizesEl.innerHTML = product.variants.map(v => `
      <label class="size ${v.id === variantId ? "is-checked" : ""}">
        <input type="radio" name="pm-size" value="${esc(v.id)}" ${v.id === variantId ? "checked" : ""}>
        <span>${esc(v.size)}</span>
      </label>`).join("");

    sizesEl.querySelectorAll('input[name="pm-size"]').forEach(radio => {
      radio.addEventListener("change", () => {
        sizesEl.querySelectorAll(".size").forEach(l => l.classList.remove("is-checked"));
        radio.closest(".size").classList.add("is-checked");
        const v = variantById.get(radio.value);
        if (v) paint(v);
      });
    });

    paint(variantById.get(variantId) || product.variants[0]);
    productDialog.open();
  }

  /* ---------------- Tiroir + commande ----------------
     Trois étapes dans le même panneau :
       "cart"     le panier
       "address"  l'adresse de livraison
       "review"   le récapitulatif : frais de port réels, total, CGV
     Le bouton du bas avance d'une étape. À la dernière, il envoie le client
     sur la page de paiement hébergée par SumUp. */
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;   // même règle que le serveur
  const STATE_COUNTRIES = ["US", "CA", "AU"];
  const FIELDS = ["name", "email", "line1", "line2", "zip", "city", "state", "country", "phone"];

  function initCartUI() {
    const drawer = document.getElementById("cart");
    const overlay = document.getElementById("cartOverlay");
    const itemsEl = document.getElementById("cartItems");
    const form = document.getElementById("shipForm");
    const review = document.getElementById("cartReview");
    const msgEl = document.getElementById("cartMsg");
    const checkout = document.getElementById("cartCheckout");
    const label = document.getElementById("cartCheckoutLabel");
    const backBtn = document.getElementById("cartBack");
    const titleEl = document.getElementById("cartTitleText");
    const countEl = document.getElementById("cartCount");
    const cgvBox = document.getElementById("cgvBox");
    if (!drawer || !fab || !form || !review) return;

    const { open, close } = makeDialog(drawer, [overlay]);
    const field = (name) => form.elements[name];

    let step = "cart";
    let quote = null;    // dernier devis reçu du serveur
    let shipId = null;   // mode de livraison choisi
    let busy = false;

    const say = (text = "") => { msgEl.textContent = text; };
    const setBusy = (on) => {
      busy = on;
      checkout.classList.toggle("is-loading", on);
      checkout.disabled = on;
    };
    /* data-i18n est mis à jour avec le texte : un changement de langue en
       cours de commande retraduit donc le bon libellé. */
    const setText = (el, key) => { el.dataset.i18n = key; el.textContent = t(key); };

    /* ---------- Étapes ---------- */
    function setStep(next, { focus = true } = {}) {
      step = next;
      drawer.dataset.step = next;
      itemsEl.hidden = next !== "cart";
      form.hidden = next !== "address";
      review.hidden = next !== "review";
      backBtn.hidden = next === "cart";
      countEl.hidden = next !== "cart";
      document.getElementById("cartSubtotalRow").hidden = next === "review";
      document.getElementById("cartShipNote").hidden = next !== "cart";
      document.getElementById("cartGrandRow").hidden = next !== "review";
      document.getElementById("cgvRow").hidden = next !== "review";
      setText(titleEl, { cart: "shop.cart", address: "shop.step_address", review: "shop.step_review" }[next]);
      setText(label, { cart: "shop.checkout", address: "shop.to_review", review: "shop.pay" }[next]);
      say("");

      if (!focus || !drawer.classList.contains("open")) return;
      requestAnimationFrame(() => {
        if (next === "address") (FIELDS.map(field).find(el => el && el.required && !el.value) || field("name")).focus();
        else if (next === "review") { review.scrollTop = 0; review.focus(); }
        else checkout.focus();
      });
    }

    /* ---------- Formulaire d'adresse ---------- */
    function readForm() {
      const a = {};
      FIELDS.forEach(f => { a[f] = (field(f)?.value || "").trim(); });
      if (!STATE_COUNTRIES.includes(a.country)) a.state = "";
      return a;
    }
    /* L'adresse survit à un aller-retour vers la page de paiement, mais pas à
       la fermeture de l'onglet : sessionStorage, jamais localStorage. */
    const saveForm = () => { try { sessionStorage.setItem(CHECKOUT_KEY, JSON.stringify(readForm())); } catch {} };

    function restoreForm() {
      let saved = {};
      try { saved = JSON.parse(sessionStorage.getItem(CHECKOUT_KEY)) || {}; } catch {}
      FIELDS.forEach(f => {
        if (f !== "country" && typeof saved[f] === "string" && field(f)) field(f).value = saved[f].slice(0, 254);
      });
      return typeof saved.country === "string" ? saved.country : "";
    }

    function toggleState() {
      const need = STATE_COUNTRIES.includes(field("country").value);
      document.getElementById("fieldState").hidden = !need;
      field("state").required = need;
    }

    function fillCountries(wanted) {
      const sel = field("country");
      const current = wanted || sel.value;
      let names = null;
      try { names = new Intl.DisplayNames([I18nEngine.current], { type: "region" }); } catch {}
      const list = COUNTRIES
        .map(code => ({ code, name: (names && names.of(code)) || code }))
        .sort((a, b) => a.name.localeCompare(b.name, I18nEngine.current));
      sel.innerHTML = list.map(c => `<option value="${esc(c.code)}">${esc(c.name)}</option>`).join("");
      sel.value = COUNTRIES.includes(current) ? current : (COUNTRIES.includes("FR") ? "FR" : COUNTRIES[0]);
      toggleState();
    }
    const countryName = (code) => {
      try { return new Intl.DisplayNames([I18nEngine.current], { type: "region" }).of(code) || code; }
      catch { return code; }
    };

    function markFields(bad) {
      FIELDS.forEach(f => {
        const el = field(f);
        if (!el) return;
        const ko = bad.includes(f);
        el.closest(".field")?.classList.toggle("field--err", ko);
        if (ko) el.setAttribute("aria-invalid", "true");
        else el.removeAttribute("aria-invalid");
      });
      if (bad.length) field(bad[0])?.focus();
    }

    /* Contrôle rapide côté navigateur, pour répondre sans attendre. Le serveur
       refait le même contrôle : c'est lui qui fait foi. */
    function checkForm(a) {
      const bad = [];
      if (a.name.length < 2) bad.push("name");
      if (a.email.length < 6 || !EMAIL_RE.test(a.email) || a.email.includes("/")) bad.push("email");
      if (a.line1.length < 3) bad.push("line1");
      if (a.zip.length < 2) bad.push("zip");
      if (!a.city) bad.push("city");
      if (STATE_COUNTRIES.includes(a.country) && !/^[A-Za-z]{2,3}$/.test(a.state)) bad.push("state");
      if (!a.country) bad.push("country");
      if (a.phone && !/^[+0-9 ().-]{6,25}$/.test(a.phone)) bad.push("phone");
      return bad;
    }

    /* ---------- Échanges avec le serveur ---------- */
    const cartItems = () => getCart().map(l => ({ variantId: l.id, quantity: l.qty }));

    async function api(path, body) {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, status: res.status, data };
    }

    function explain(status, data) {
      const e = data && data.error;
      let text =
        e === "variant_unavailable" ? t("shop.unavailable") :
        e === "invalid_address" ? t("shop.err_fields") :
        e === "shipping_unavailable" ? t("shop.err_shipping") :
        e === "total_changed" ? t("shop.err_total") :
        e === "cart_too_large" ? t("shop.err_large") :
        e === "cgv_required" ? t("shop.cgv_required") :
        e === "empty_cart" ? t("shop.cart_empty") :
        (e === "rate_limited" || status === 429) ? t("shop.err_rate") :
        t("shop.checkout_error");
      // En aperçu, on montre aussi la cause technique : c'est ce qui permet de
      // savoir quel réglage manque sans avoir accès aux journaux du serveur.
      if (PREVIEW && e) text += ` (${e}${data.detail ? " : " + data.detail : ""})`;
      return text;
    }

    /* Un article a disparu du catalogue : on recharge, le panier se nettoie. */
    async function dropUnavailable() {
      setStep("cart", { focus: false });
      await loadCatalog();
    }

    /* ---------- Récapitulatif ---------- */
    const selectedShip = () => quote.shipping.find(o => o.id === shipId) || quote.shipping[0];
    const totalCents = () => quote.subtotalCents + selectedShip().cents;
    const euros = (cents) => money(cents / 100, quote.currency);

    const shipName = (o) =>
      (o.id === "STANDARD" || o.id === "FLAT" || !o.name)
        ? t("shop.ship_standard")
        : (o.name.replace(/\s*\(.*$/, "").trim() || t("shop.ship_standard"));
    const shipDelay = (o) =>
      (o.minDays && o.maxDays && o.maxDays > o.minDays)
        ? t("shop.ship_days").replace("{min}", o.minDays).replace("{max}", o.maxDays)
        : "";

    function renderTotals() {
      document.getElementById("revSubtotal").textContent = euros(quote.subtotalCents);
      document.getElementById("revShipping").textContent = euros(selectedShip().cents);
      document.getElementById("revTotal").textContent = euros(totalCents());
    }

    function renderReview() {
      if (!quote) return;
      const a = readForm();

      document.getElementById("reviewItems").innerHTML = quote.lines.map(l => {
        const v = variantById.get(l.variantId);
        const nom = v ? `${v.productName} · ${v.size}` : l.variantId;
        return `<li><span>${l.quantity} × ${esc(nom)}</span><span>${euros(l.unitCents * l.quantity)}</span></li>`;
      }).join("");

      const lignes = [
        a.name, a.line1, a.line2,
        [a.zip, a.city].filter(Boolean).join(" "),
        [a.state, countryName(a.country)].filter(Boolean).join(", "),
        a.email
      ].filter(Boolean);
      document.getElementById("reviewAddress").innerHTML = lignes.map(esc).join("<br>");

      const seul = quote.shipping.length === 1;
      const box = document.getElementById("shipOptions");
      box.innerHTML = quote.shipping.map(o => `
        <label class="ship${o.id === shipId ? " is-checked" : ""}${seul ? " ship--single" : ""}">
          <input type="radio" name="ship" value="${esc(o.id)}"${o.id === shipId ? " checked" : ""}${seul ? " hidden" : ""}>
          <span class="ship__name">${esc(shipName(o))}${shipDelay(o) ? `<small>${esc(shipDelay(o))}</small>` : ""}</span>
          <span class="ship__price">${euros(o.cents)}</span>
        </label>`).join("");
      box.querySelectorAll('input[name="ship"]').forEach(radio => {
        radio.addEventListener("change", () => {
          shipId = radio.value;
          box.querySelectorAll(".ship").forEach(l => l.classList.toggle("is-checked", l.contains(radio)));
          renderTotals();
        });
      });

      renderTotals();
    }

    function applyQuote(q) {
      quote = q;
      if (!q.shipping.some(o => o.id === shipId)) shipId = q.shipping[0].id;
      renderReview();
    }

    /* « J'ai lu et j'accepte les {cgv}. » : le lien est construit élément par
       élément, jamais par concaténation de HTML. */
    function renderCgv() {
      const el = document.getElementById("cgvText");
      const [avant, apres = ""] = t("shop.cgv_accept").split("{cgv}");
      const lien = document.createElement("a");
      lien.href = "cgv.html";
      lien.target = "_blank";
      lien.rel = "noopener";
      lien.textContent = t("shop.cgv_link");
      el.replaceChildren(avant, lien, apres);
    }

    /* ---------- Les deux actions qui appellent le serveur ---------- */
    async function askQuote() {
      const a = readForm();
      const bad = checkForm(a);
      markFields(bad);
      if (bad.length) { say(t("shop.err_fields")); return; }
      saveForm();

      const { ok, status, data } = await api("/api/shipping-quote", { items: cartItems(), address: a });
      if (ok && Array.isArray(data.shipping) && data.shipping.length) {
        applyQuote(data);
        setStep("review");
        return;
      }
      if (data.error === "invalid_address" && Array.isArray(data.fields)) markFields(data.fields);
      if (data.error === "variant_unavailable") await dropUnavailable();
      say(explain(status, data));
    }

    /** Renvoie true si le navigateur part vers la page de paiement. */
    async function pay() {
      if (!cgvBox.checked) { say(t("shop.cgv_required")); cgvBox.focus(); return false; }

      const { ok, status, data } = await api("/api/create-checkout", {
        items: cartItems(),
        address: readForm(),
        shippingId: shipId,
        // Le montant que le client a sous les yeux : le serveur refuse de
        // créer le paiement s'il ne retrouve pas exactement le même.
        expectedTotalCents: totalCents(),
        cgv: true,
        lang: I18nEngine.current
      });

      if (ok && typeof data.url === "string" && data.url.startsWith("https://")) {
        // SumUp ne ramène pas le client sur le site de lui-même : on note la
        // commande en cours pour vider le panier à sa prochaine visite.
        try { localStorage.setItem(PENDING_KEY, JSON.stringify({ ref: data.reference, at: Date.now() })); } catch {}
        // La langue dans laquelle on commande est mémorisée : au retour du
        // paiement, la page de remerciement s'ouvre dans cette langue.
        I18nEngine.remember(I18nEngine.current);
        window.location.href = data.url;
        return true;
      }

      if (data.error === "total_changed" && data.quote?.shipping?.length) applyQuote(data.quote);
      else if (data.error === "invalid_address") { setStep("address"); markFields(data.fields || []); }
      else if (data.error === "variant_unavailable") await dropUnavailable();
      say(explain(status, data));
      return false;
    }

    async function advance() {
      if (busy) return;
      if (!getCart().length) { setStep("cart"); say(t("shop.cart_empty")); return; }
      if (step === "cart") { setStep("address"); return; }

      setBusy(true);
      say("");
      let parti = false;
      try {
        if (step === "address") await askQuote();
        else parti = await pay();
      } catch {
        say(t("shop.checkout_error"));
      }
      if (!parti) setBusy(false);   // en route vers SumUp, le bouton reste inactif
    }

    /* ---------- Événements ---------- */
    fab.addEventListener("click", () => {
      if (!getCart().length) setStep("cart", { focus: false });
      open();
    });
    overlay.addEventListener("click", close);
    document.getElementById("cartClose")?.addEventListener("click", close);
    backBtn.addEventListener("click", () => setStep(step === "review" ? "address" : "cart"));
    document.getElementById("reviewEdit")?.addEventListener("click", () => setStep("address"));
    checkout.addEventListener("click", advance);

    form.addEventListener("submit", e => { e.preventDefault(); advance(); });
    form.addEventListener("keydown", e => {
      if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); advance(); }
    });
    form.addEventListener("input", e => {
      e.target.closest(".field")?.classList.remove("field--err");
      e.target.removeAttribute?.("aria-invalid");
      // Dernier champ corrigé : le message d'erreur n'a plus lieu d'être.
      if (!form.querySelector(".field--err")) say("");
      saveForm();
    });
    field("country").addEventListener("change", () => { toggleState(); saveForm(); });
    cgvBox.addEventListener("change", () => { if (cgvBox.checked) say(""); });

    itemsEl.addEventListener("click", e => {
      if (e.target.closest("#cartContinue")) { close(); return; }
      const btn = e.target.closest("[data-act]");
      if (!btn) return;
      const c = getCart();
      const line = c.find(l => l.id === btn.dataset.id);
      if (!line) return;
      if (btn.dataset.act === "inc") line.qty = clamp(line.qty + 1);
      else if (btn.dataset.act === "dec") line.qty--;
      else if (btn.dataset.act === "rm") line.qty = 0;
      saveCart(c.filter(l => l.qty > 0));
      renderCart();
      say("");
    });

    /* Retour arrière depuis la page de paiement : le navigateur peut ressortir
       la page telle qu'il l'avait laissée, bouton inactif compris. */
    window.addEventListener("pageshow", e => {
      if (!e.persisted) return;
      setBusy(false);
      checkPendingOrder();
    });

    fillCountries(restoreForm());
    renderCgv();
    setStep("cart", { focus: false });

    cartUI = {
      /* Catalogue (re)chargé ou langue changée : pays, libellés et montants. */
      refresh() {
        fillCountries();
        renderCgv();
        if (!getCart().length && step !== "cart") setStep("cart", { focus: false });
        if (step === "review") renderReview();
      }
    };
  }

  /* ---------------- Commande partie au paiement ----------------
     Après un paiement, SumUp affiche sa propre page de succès : le client
     n'est pas ramené ici automatiquement. À sa visite suivante, on demande
     donc au serveur où en est sa dernière commande, et on vide le panier si
     elle est payée. */
  async function checkPendingOrder() {
    let p = null;
    try { p = JSON.parse(localStorage.getItem(PENDING_KEY)); } catch {}
    const oublier = () => { try { localStorage.removeItem(PENDING_KEY); } catch {} };
    if (!p || !REF_RE.test(p.ref || "")) { if (p) oublier(); return; }

    try {
      const res = await fetch("/api/order-status?ref=" + encodeURIComponent(p.ref));
      const data = await res.json();
      if (data.status === "paid") {
        oublier();
        try { localStorage.removeItem(CART_KEY); sessionStorage.removeItem(CHECKOUT_KEY); } catch {}
        renderCart();
        cartUI?.refresh();
        toast(t("shop.order_confirmed").replace("{ref}", p.ref), 7000);
      } else if (data.status === "unknown" || Date.now() - (Number(p.at) || 0) > 2 * 60 * 60 * 1000) {
        // La page de paiement a expiré depuis longtemps : plus rien à suivre.
        oublier();
      }
    } catch { /* réseau indisponible : on réessaiera à la prochaine visite */ }
  }

  /* ---------------- Démarrage ---------------- */
  initProductModal();
  initCartUI();
  loadCatalog().then(checkPendingOrder);
  document.addEventListener("langchange", () => {
    if (!CATALOG.length) return;
    renderProducts();
    renderCart();
    cartUI?.refresh();
  });
})();
