/* ==========================================================================
   Chemin Vert — page de retour après paiement
   --------------------------------------------------------------------------
   Le client arrive ici par le bouton « retour au site » de la page de succès
   de SumUp, avec la référence de sa commande dans l'adresse (?ref=CV-…).

   Arriver sur cette page ne prouve rien : n'importe qui peut en taper
   l'adresse. On demande donc au serveur, qui interroge SumUp, et on n'affiche
   « merci » que si le paiement est confirmé. Cette même demande sert de filet
   de sécurité : elle fait partir la commande chez Printful si le signal
   automatique de SumUp s'était perdu.

   Le panier n'est vidé qu'une fois le paiement confirmé.
   ========================================================================== */

(function () {
  "use strict";

  const REF_RE = /^CV-[2-9A-HJ-NP-Z]{10}$/;
  const CART_KEY = "cv_cart";
  const CHECKOUT_KEY = "cv_checkout";
  const PENDING_KEY = "cv_pending_order";

  // Une confirmation arrive en général en une ou deux secondes ; on insiste
  // une trentaine de secondes avant de rendre la main au client.
  const ESSAIS_MAX = 12;
  const INTERVALLE_MS = 2500;

  const el = (id) => document.getElementById(id);
  const t = (k) => (typeof I18nEngine !== "undefined" ? I18nEngine.get(k) : k);

  const TRACES = {
    wait: '<path d="M12 3a9 9 0 1 0 9 9"/>',
    ok: '<path d="m4 12.5 5.5 5.5L20 7"/>',
    warn: '<path d="M12 7v6"/><path d="M12 17h.01"/>'
  };
  const VUES = {
    wait:    { icone: "wait", titre: "merci.checking_t", texte: "merci.checking_d" },
    paid:    { icone: "ok",   titre: "merci.title",      texte: "merci.text" },
    pending: { icone: "warn", titre: "merci.pending_t",  texte: "merci.pending_d" },
    failed:  { icone: "warn", titre: "merci.failed_t",   texte: "merci.failed_d" },
    none:    { icone: "warn", titre: "merci.none_t",     texte: "merci.none_d" }
  };

  /* data-i18n est mis à jour avec le texte : changer de langue retraduit donc
     l'état affiché, sans qu'il faille réinterroger le serveur. */
  function poser(noeud, cle) {
    if (!noeud) return;
    noeud.dataset.i18n = cle;
    noeud.textContent = t(cle);
  }

  function afficher(etat, ref) {
    const vue = VUES[etat] || VUES.none;
    const icone = el("merciIcon");
    if (icone) {
      icone.className = "merci__check" + (vue.icone === "ok" ? "" : ` merci__check--${vue.icone}`);
      icone.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" ' +
        `stroke-linecap="round" stroke-linejoin="round">${TRACES[vue.icone]}</svg>`;
    }
    poser(el("merciTitle"), vue.titre);
    poser(el("merciText"), vue.texte);

    const paye = etat === "paid";
    if (el("merciRef")) el("merciRef").hidden = !paye;
    if (el("merciKeep")) el("merciKeep").hidden = !paye;
    if (paye && el("merciRefValue")) el("merciRefValue").textContent = ref;
  }

  /* Référence : d'abord celle de l'adresse, sinon celle de la dernière
     commande partie au paiement depuis ce navigateur. */
  let ref = (new URLSearchParams(location.search).get("ref") || "").trim().toUpperCase();
  if (!REF_RE.test(ref)) {
    try { ref = String(JSON.parse(localStorage.getItem(PENDING_KEY))?.ref || ""); } catch { ref = ""; }
  }
  if (!REF_RE.test(ref)) { afficher("none"); return; }

  let essais = 0;

  async function verifier() {
    essais++;
    let etat = "pending";
    try {
      const res = await fetch("/api/order-status?ref=" + encodeURIComponent(ref), { cache: "no-store" });
      const data = await res.json();
      if (typeof data.status === "string") etat = data.status;
    } catch { /* réseau ou serveur indisponible : on réessaie */ }

    if (etat === "paid") {
      try {
        localStorage.removeItem(CART_KEY);
        localStorage.removeItem(PENDING_KEY);
        sessionStorage.removeItem(CHECKOUT_KEY);
      } catch { /* stockage indisponible */ }
      afficher("paid", ref);
      return;
    }
    if (etat === "failed" || etat === "expired") { afficher("failed"); return; }
    if (etat === "unknown") { afficher("none"); return; }

    if (essais >= ESSAIS_MAX) { afficher("pending"); return; }
    setTimeout(verifier, INTERVALLE_MS);
  }

  afficher("wait");
  verifier();
})();
