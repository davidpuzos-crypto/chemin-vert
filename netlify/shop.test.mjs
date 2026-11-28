/* ==========================================================================
   Chemin Vert — tests de la boutique (SumUp + Printful)
   --------------------------------------------------------------------------
   Ces fonctions manipulent de l'argent : leur comportement doit être éprouvé,
   pas relu. Les tests ne contactent ni SumUp ni Printful : les deux sont
   remplacés par des doublures qui répondent comme le décrivent leurs
   documentations, et le stockage Netlify par un magasin en mémoire.

   Ce qu'ils garantissent, entre autres :
     · un prix trafiqué par le navigateur n'a aucun effet ;
     · personne ne paie un montant différent de celui qu'il a vu ;
     · un faux « paiement réussi » ne déclenche aucune commande ;
     · un paiement réel déclenche UNE commande Printful, jamais deux ;
     · un paiement encaissé n'est jamais perdu si Printful est en panne ;
     · le client reçoit UNE confirmation, et ses coordonnées sont effacées
       du site dès qu'elles ne servent plus ;
     · une rétractation en ligne n'est jamais perdue, même si l'e-mail tombe.

   Pour les exécuter (aucun émulateur nécessaire) :
     npm ci && node netlify/shop.test.mjs
   ========================================================================== */

process.env.PRINTFUL_API_KEY = "pf_test";
process.env.SUMUP_API_KEY = "sup_sk_test";
process.env.SUMUP_MERCHANT_CODE = "MTEST123";
process.env.ALLOWED_COUNTRIES = "FR,BE,US";
delete process.env.SITE_URL;
delete process.env.SHIPPING_MARKUP_PERCENT;
delete process.env.SHIPPING_FLAT_CENTS;
delete process.env.PRINTFUL_AUTO_CONFIRM;
delete process.env.BREVO_API_KEY;
delete process.env.MAIL_FROM;
delete process.env.MAIL_ADMIN;

/* ---------------------------------------------------------------- Magasin */
const attendre = (ms) => new Promise(r => setTimeout(r, ms));
const magasin = {
  donnees: new Map(),
  enPanne: false,
  // Une latence réelle, pour que deux traitements simultanés s'entrecroisent
  // comme ils le feraient en production.
  async _lat() { await attendre(1 + Math.random() * 3); if (this.enPanne) throw new Error("stockage en panne"); },
  async get(cle, opts) {
    await this._lat();
    const v = this.donnees.get(cle);
    if (v === undefined) return null;
    return opts?.type === "json" ? JSON.parse(v) : v;
  },
  async setJSON(cle, valeur) { await this._lat(); this.donnees.set(cle, JSON.stringify(valeur)); },
  async set(cle, valeur) { await this._lat(); this.donnees.set(cle, String(valeur)); },
  async delete(cle) { await this._lat(); this.donnees.delete(cle); },
  async list({ prefix = "" } = {}) {
    await this._lat();
    return { blobs: [...this.donnees.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })) };
  }
};
const lireBrut = (cle) => { const v = magasin.donnees.get(cle); return v ? JSON.parse(v) : null; };
const commandes = () => [...magasin.donnees.keys()].filter(k => k.startsWith("orders/")).map(lireBrut);

/* ------------------------------------------------- Doublures SumUp/Printful */
const sumup = {
  paiements: new Map(),   // id -> paiement
  creations: [],          // corps reçus à la création
  desactives: [],
  lectures: 0,
  refus: null,            // { status, corps } pour faire échouer la création
  enPanne: false,
  marchands: ["MTEST123"],
  sansPageHebergee: false
};
const printful = {
  commandes: [],          // corps reçus
  appelsCommande: 0,
  appelsTarifs: [],
  panneCommandes: 0,      // nombre d'échecs à simuler
  erreurTarifs: null,     // status à renvoyer
  tarifs: [
    { id: "STANDARD", name: "Flat Rate (Estimated delivery: Dec 5–10) ", rate: "3.99", currency: "EUR", minDeliveryDays: 5, maxDeliveryDays: 10 },
    { id: "PRINTFUL_FAST", name: "Express (Estimated delivery: Dec 2–4) ", rate: "9.50", currency: "EUR", minDeliveryDays: 2, maxDeliveryDays: 4 }
  ],
  catalogue: {
    431: { name: "Autocollant chemin vert", variants: [
      { id: 5001, variant_id: 10163, name: "Autocollant chemin vert / 3″×3″", size: "3″×3″", retail_price: "3.00", currency: "EUR" },
      { id: 5002, variant_id: 10164, name: "Autocollant chemin vert / 4″×4″", size: "4″×4″", retail_price: "3.50", currency: "EUR" }
    ] },
    432: { name: "Tote bag", variants: [
      { id: 6001, variant_id: 10458, name: "Tote bag / Unique", size: "Unique", retail_price: "17.00", currency: "EUR" }
    ] }
  }
};

const brevo = {
  envois: [],          // messages acceptés
  enPanne: false,
  refus: null,         // { status, corps } : simule un refus de Brevo, clé valide ou non
  expediteurs: [{ email: "contact@cheminvert.org", active: true }]
};

const json = (status, corps) => new Response(corps === null ? null : JSON.stringify(corps), {
  status, headers: { "Content-Type": "application/json" }
});
let compteurPaiement = 0;

globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  const methode = (init.method || "GET").toUpperCase();
  const corps = init.body ? JSON.parse(init.body) : null;
  const auth = init.headers?.Authorization || "";

  if (u.hostname === "api.printful.com") {
    if (auth !== "Bearer pf_test") return json(401, { code: 401, result: "Unauthorized", error: { reason: "Unauthorized", message: "Unauthorized" } });
    if (methode === "GET" && u.pathname === "/store/products") {
      return json(200, { code: 200, result: Object.entries(printful.catalogue).map(([id, p]) => ({ id: Number(id), name: p.name })) });
    }
    const m = u.pathname.match(/^\/store\/products\/(\d+)$/);
    if (methode === "GET" && m) {
      const p = printful.catalogue[m[1]];
      return json(200, { code: 200, result: {
        sync_product: { id: Number(m[1]), name: p.name, thumbnail_url: "https://files.cdn.printful.com/t.png" },
        sync_variants: p.variants.map(v => ({ ...v, availability_status: "active", files: [{ type: "preview", preview_url: "https://files.cdn.printful.com/p.png" }] }))
      } });
    }
    if (methode === "POST" && u.pathname === "/shipping/rates") {
      printful.appelsTarifs.push(corps);
      if (printful.erreurTarifs) {
        return json(printful.erreurTarifs, { code: printful.erreurTarifs, result: "Erreur simulée", error: { reason: "BadRequest", message: "Erreur simulée" } });
      }
      return json(200, { code: 200, result: printful.tarifs });
    }
    if (methode === "POST" && u.pathname === "/orders") {
      printful.appelsCommande++;
      if (printful.panneCommandes > 0) {
        printful.panneCommandes--;
        return json(500, { code: 500, result: "Internal error", error: { reason: "InternalError", message: "Internal error" } });
      }
      await attendre(5);
      if (printful.commandes.some(c => c.external_id === corps.external_id)) {
        return json(400, { code: 400, result: "Order with this External ID already exists!", error: { reason: "BadRequest", message: "Order with this External ID already exists!" } });
      }
      printful.commandes.push({ ...corps, _confirm: u.searchParams.get("confirm") });
      return json(200, { code: 200, result: { id: 900000 + printful.commandes.length, external_id: corps.external_id, status: "draft" } });
    }
    return json(404, { code: 404, result: "Not found" });
  }

  if (u.hostname === "api.brevo.com") {
    if (brevo.enPanne) return json(503, { code: "unavailable", message: "Service indisponible" });
    if (brevo.refus) return json(brevo.refus.status, brevo.refus.corps);
    if (init.headers?.["api-key"] !== "xkeysib-test") return json(401, { code: "unauthorized", message: "Key not found" });
    if (methode === "GET" && u.pathname === "/v3/senders") return json(200, { senders: brevo.expediteurs });
    if (methode === "POST" && u.pathname === "/v3/smtp/email") {
      brevo.envois.push(corps);
      return json(201, { messageId: `<${brevo.envois.length}@test>` });
    }
    return json(404, { code: "not_found" });
  }

  if (u.hostname === "api.sumup.com") {
    if (sumup.enPanne) throw new Error("SumUp injoignable");
    if (auth !== "Bearer sup_sk_test") return json(401, { title: "Unauthorized", status: 401, detail: "Unauthorized." });
    if (methode === "GET" && u.pathname === "/v0.1/memberships") {
      return json(200, { items: sumup.marchands.map(id => ({ resource_id: id, type: "merchant", status: "accepted", resource: { id, type: "merchant" } })), total_count: sumup.marchands.length });
    }
    if (methode === "POST" && u.pathname === "/v0.1/checkouts") {
      sumup.creations.push(corps);
      if (sumup.refus) return json(sumup.refus.status, sumup.refus.corps);
      const id = `0000aaaa-bbbb-cccc-dddd-${String(++compteurPaiement).padStart(12, "0")}`;
      const paiement = {
        id, status: "PENDING", amount: corps.amount, currency: corps.currency,
        checkout_reference: corps.checkout_reference, merchant_code: corps.merchant_code,
        hosted_checkout: { enabled: true }, transactions: []
      };
      if (!sumup.sansPageHebergee) paiement.hosted_checkout_url = `https://checkout.sumup.com/pay/${id}`;
      sumup.paiements.set(id, paiement);
      return json(201, paiement);
    }
    const m = u.pathname.match(/^\/v0\.1\/checkouts\/([^/]+)$/);
    if (m && methode === "GET") {
      sumup.lectures++;
      const p = sumup.paiements.get(m[1]);
      return p ? json(200, p) : json(404, { message: "Resource not found", error_code: "NOT_FOUND" });
    }
    if (m && methode === "DELETE") {
      sumup.desactives.push(m[1]);
      return json(200, { ...sumup.paiements.get(m[1]), status: "EXPIRED" });
    }
    return json(404, { message: "Resource not found", error_code: "NOT_FOUND" });
  }

  throw new Error(`appel réseau inattendu : ${methode} ${url}`);
};

/* Le client paie sur la page SumUp. */
const payer = (id, surcharge = {}) => {
  const p = sumup.paiements.get(id);
  Object.assign(p, { status: "PAID", transaction_code: "TTEST1234", transaction_id: "tx-1" }, surcharge);
};

/* --------------------------------------------------------------- Fonctions */
const lib = await import("./lib/commande.mjs");
lib.utiliserMagasinDeTest(magasin);
lib.reglages.pauseVerrouMs = 25;

const { default: devis } = await import("./functions/shipping-quote.mjs");
const { default: creer } = await import("./functions/create-checkout.mjs");
const { default: webhook } = await import("./functions/sumup-webhook.mjs");
const { default: suivi } = await import("./functions/order-status.mjs");
const { default: rattrapage } = await import("./functions/reconcile-orders.mjs");
const { default: produits } = await import("./functions/get-products.mjs");
const { default: retractation } = await import("./functions/withdraw.mjs");
const { siteOrigin } = await import("./lib/site.mjs");
const { etatCourriel } = await import("./lib/courriel.mjs");

let pass = 0, fail = 0;
function check(label, obtenu, attendu) {
  const ok = JSON.stringify(obtenu) === JSON.stringify(attendu);
  console.log(`  ${ok ? "✓" : "✗"} ${label}${ok ? "" : `  →  obtenu ${JSON.stringify(obtenu)}, attendu ${JSON.stringify(attendu)}`}`);
  ok ? pass++ : fail++;
}

const SITE = "https://cheminvert.org";
const poster = async (fn, corps, base = SITE) => {
  const res = await fn(new Request(`${base}/api/x`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-nf-client-connection-ip": "203.0.113.7" },
    body: typeof corps === "string" ? corps : JSON.stringify(corps)
  }));
  const texte = await res.text();
  let donnees = {};
  try { donnees = texte ? JSON.parse(texte) : {}; } catch { donnees = { _texte: texte }; }
  return { code: res.status, ...donnees };
};
const lireSuivi = async (ref) => {
  const res = await suivi(new Request(`${SITE}/api/order-status?ref=${encodeURIComponent(ref)}`));
  return { code: res.status, ...(await res.json()) };
};
const signaler = (id, type = "CHECKOUT_STATUS_CHANGED") => poster(webhook, { event_type: type, id });

const ADRESSE = {
  name: "Camille Martin", email: "Camille@Exemple.fr", phone: "+33 6 12 34 56 78",
  line1: "12 rue des Lilas", line2: "Bât. B", zip: "75015", city: "Paris", country: "FR"
};
const PANIER = [{ variantId: "5001", quantity: 2 }, { variantId: "6001", quantity: 1 }];
// 2 × 3,00 + 17,00 = 23,00 € ; port 3,99 € majoré de 20 % = 4,79 €
const SOUS_TOTAL = 2300, PORT = 479, TOTAL = SOUS_TOTAL + PORT;

const commander = (surcharge = {}) => poster(creer, {
  items: PANIER, address: ADRESSE, shippingId: "STANDARD",
  expectedTotalCents: TOTAL, cgv: true, lang: "fr", ...surcharge
});
const remiseAZero = () => {
  magasin.donnees.clear(); magasin.enPanne = false;
  sumup.paiements.clear(); sumup.creations.length = 0; sumup.desactives.length = 0;
  sumup.lectures = 0; sumup.refus = null; sumup.enPanne = false; sumup.sansPageHebergee = false;
  printful.commandes.length = 0; printful.appelsCommande = 0; printful.appelsTarifs.length = 0;
  printful.panneCommandes = 0; printful.erreurTarifs = null;
  brevo.envois.length = 0; brevo.enPanne = false; brevo.refus = null;
  brevo.expediteurs = [{ email: "contact@cheminvert.org", active: true }];
};

/* ====================================================================== */
console.log("\n— Catalogue —");
{
  const res = await produits(new Request(`${SITE}/api/get-products`));
  const d = await res.json();
  check("le catalogue liste les produits", d.products.map(p => p.name), ["Autocollant chemin vert", "Tote bag"]);
  check("et les pays de livraison ouverts", d.countries, ["FR", "BE", "US"]);
}

console.log("\n— Devis de livraison —");
{
  const d = await poster(devis, { items: PANIER, address: ADRESSE });
  check("devis accepté", d.code, 200);
  check("sous-total relu dans Printful", d.subtotalCents, SOUS_TOTAL);
  check("port Printful majoré de 20 % (TVA)", d.shipping.map(o => [o.id, o.cents]), [["STANDARD", 479], ["PRINTFUL_FAST", 1140]]);
  check("délais transmis", [d.shipping[0].minDays, d.shipping[0].maxDays], [5, 10]);
  check("Printful reçoit l'adresse, pas seulement le pays", printful.appelsTarifs.at(-1).recipient,
    { country_code: "FR", zip: "75015", city: "Paris", address1: "12 rue des Lilas" });
  check("et les identifiants catalogue", printful.appelsTarifs.at(-1).items,
    [{ variant_id: 10163, quantity: 2 }, { variant_id: 10458, quantity: 1 }]);
  check("le devis ne renvoie aucune donnée personnelle", Object.keys(d).sort(), ["code", "currency", "lines", "shipping", "subtotalCents"]);

  const triche = await poster(devis, { items: [{ variantId: "6001", quantity: 1, price: 0.01, unitCents: 1 }], address: ADRESSE });
  check("un prix glissé dans la requête est ignoré", triche.subtotalCents, 1700);

  check("panier vide refusé", (await poster(devis, { items: [], address: ADRESSE })).error, "empty_cart");
  check("article inconnu refusé", (await poster(devis, { items: [{ variantId: "9999", quantity: 1 }], address: ADRESSE })).error, "variant_unavailable");
  check("corps illisible refusé", (await poster(devis, "{pas du json")).error, "empty_cart");

  const fusion = await poster(devis, { items: [{ variantId: "5001", quantity: 3 }, { variantId: "5001", quantity: 4 }], address: ADRESSE });
  check("deux lignes du même article sont fusionnées", fusion.lines, [{ variantId: "5001", quantity: 7, unitCents: 300 }]);
  const borne = await poster(devis, { items: [{ variantId: "5001", quantity: 5000 }], address: ADRESSE });
  check("quantité plafonnée à 20 par article", borne.lines[0].quantity, 20);
  const negatif = await poster(devis, { items: [{ variantId: "5001", quantity: -3 }], address: ADRESSE });
  check("quantité négative ramenée à 1", negatif.lines[0].quantity, 1);

  process.env.SHIPPING_MARKUP_PERCENT = "0";
  check("majoration réglable (0 = tarif Printful tel quel)", (await poster(devis, { items: PANIER, address: ADRESSE })).shipping[0].cents, 399);
  delete process.env.SHIPPING_MARKUP_PERCENT;
}

console.log("\n— Adresses —");
{
  const champs = async (surcharge) => (await poster(devis, { items: PANIER, address: { ...ADRESSE, ...surcharge } })).fields;
  check("pays non ouvert à la vente", await champs({ country: "DE" }), ["country"]);
  check("e-mail invalide", await champs({ email: "pasunemail" }), ["email"]);
  check("nom manquant", await champs({ name: " " }), ["name"]);
  check("adresse trop courte", await champs({ line1: "x" }), ["line1"]);
  check("code postal fantaisiste", await champs({ zip: "!!" }), ["zip"]);
  check("téléphone fantaisiste", await champs({ phone: "appelez-moi" }), ["phone"]);
  check("plusieurs erreurs listées ensemble", await champs({ name: "", city: "" }), ["name", "city"]);
  check("adresse absente", (await poster(devis, { items: PANIER })).error, "invalid_address");
  check("États-Unis : État exigé", await champs({ country: "US", zip: "91311" }), ["state"]);
  const us = await poster(devis, { items: PANIER, address: { ...ADRESSE, country: "US", zip: "91311", state: "ca" } });
  check("États-Unis : État transmis à Printful", printful.appelsTarifs.at(-1).recipient.state_code, "CA");
  check("téléphone et complément facultatifs", (await poster(devis, { items: PANIER, address: { ...ADRESSE, phone: "", line2: "" } })).code, 200);
  check("caractères de contrôle retirés de l'adresse", (await poster(devis, { items: PANIER, address: { ...ADRESSE, line1: "12 rue\u0000 des\n Lilas" } })).code, 200);
  check("… et l'adresse nettoyée part chez Printful", printful.appelsTarifs.at(-1).recipient.address1, "12 rue des Lilas");
  void us;
}

console.log("\n— Livraison impossible ou Printful en panne —");
{
  printful.erreurTarifs = 400;
  const refuse = await poster(devis, { items: PANIER, address: ADRESSE });
  check("destination refusée par Printful : on le dit, sans facturer", [refuse.code, refuse.error], [422, "shipping_unavailable"]);
  printful.erreurTarifs = 503;
  const secours = await poster(devis, { items: PANIER, address: ADRESSE });
  check("Printful en panne : forfait de secours", secours.shipping, [{ id: "FLAT", name: "", cents: 450 }]);
  printful.erreurTarifs = null;
  const vide = printful.tarifs; printful.tarifs = [];
  check("aucun mode de livraison : refus", (await poster(devis, { items: PANIER, address: ADRESSE })).error, "shipping_unavailable");
  printful.tarifs = vide;
}

console.log("\n— Création du paiement —");
remiseAZero();
{
  check("sans accord sur les CGV, pas de paiement", (await commander({ cgv: false })).error, "cgv_required");
  check("… même avec une valeur approchante", (await commander({ cgv: "true" })).error, "cgv_required");
  check("aucun paiement créé chez SumUp", sumup.creations.length, 0);

  const ecart = await commander({ expectedTotalCents: 100 });
  check("total attendu différent du total réel : rien n'est créé", [ecart.code, ecart.error], [409, "total_changed"]);
  check("… et le vrai montant est renvoyé", [ecart.quote.subtotalCents, ecart.quote.shipping[0].cents], [SOUS_TOTAL, PORT]);
  check("mode de livraison inconnu : rien n'est créé", (await commander({ shippingId: "GRATUIT" })).error, "total_changed");
  check("toujours aucun paiement chez SumUp", sumup.creations.length, 0);

  const ok = await commander();
  check("commande valide acceptée", ok.code, 200);
  check("adresse de paiement hébergée chez SumUp", ok.url.startsWith("https://checkout.sumup.com/pay/"), true);
  check("référence lisible", lib.REF_RE.test(ok.reference), true);

  const envoi = sumup.creations.at(-1);
  check("montant = articles + port, en euros", envoi.amount, 27.79);
  check("devise et marchand", [envoi.currency, envoi.merchant_code], ["EUR", "MTEST123"]);
  check("référence transmise à SumUp", envoi.checkout_reference, ok.reference);
  check("page hébergée demandée", envoi.hosted_checkout, { enabled: true });
  check("webhook sur le domaine du site", envoi.return_url, "https://cheminvert.org/api/sumup-webhook");
  check("retour vers la page de remerciement", envoi.redirect_url, `https://cheminvert.org/merci.html?ref=${ok.reference}`);

  const cmd = lireBrut(`orders/${ok.reference}`);
  check("commande enregistrée en attente", [cmd.etat, cmd.totalCents, cmd.livraison], ["attente", TOTAL, { id: "STANDARD", cents: PORT }]);
  check("avec les prix relus, pas ceux du navigateur", cmd.lignes.map(l => [l.id, l.q, l.cents]), [["5001", 2, 300], ["6001", 1, 1700]]);
  check("e-mail normalisé", cmd.adresse.email, "camille@exemple.fr");
  check("lien paiement → commande posé", lireBrut(`checkouts/${cmd.checkoutId}`).ref, ok.reference);
  check("aucune commande Printful avant paiement", printful.appelsCommande, 0);

  const express = await commander({ shippingId: "PRINTFUL_FAST", expectedTotalCents: SOUS_TOTAL + 1140 });
  check("livraison express : montant correspondant", [express.code, sumup.creations.at(-1).amount], [200, 34.4]);
}

console.log("\n— Création du paiement : cas d'échec —");
remiseAZero();
{
  sumup.refus = { status: 403, corps: { error_message: "checkout_payments_not_allowed", error_code: "FORBIDDEN", status_code: "403" } };
  const r = await commander();
  check("paiement en ligne non activé chez SumUp : cause nommée", [r.code, r.error, r.detail], [502, "payment_unavailable", "checkout_payments_not_allowed"]);
  check("aucune commande enregistrée", commandes().length, 0);

  sumup.refus = { status: 401, corps: { title: "Unauthorized", status: 401, detail: "Unauthorized." } };
  check("clé refusée : cause nommée", (await commander()).detail, "unauthorized");
  sumup.refus = { status: 400, corps: { message: "Validation error", error_code: "INVALID", param: "merchant_code" } };
  check("marchand invalide : cause nommée", (await commander()).detail, "invalid_merchant_code");
  sumup.refus = null;

  sumup.sansPageHebergee = true;
  check("SumUp ne renvoie pas de page de paiement : refus", (await commander()).error, "payment_unavailable");
  sumup.sansPageHebergee = false;
  check("toujours aucune commande enregistrée", commandes().length, 0);

  magasin.enPanne = true;
  const panne = await commander();
  magasin.enPanne = false;
  check("stockage en panne : le client n'obtient pas d'adresse de paiement", [panne.code, panne.url], [503, undefined]);
  check("… et le paiement créé est désactivé", sumup.desactives.length, 1);

  process.env.SUMUP_API_KEY = "sup_pk_publique";
  const pub = await commander();
  check("clé publique collée par erreur : refus explicite", [pub.code, pub.detail], [503, "public_key"]);
  process.env.SUMUP_API_KEY = "sup_sk_test";

  const cle = process.env.SUMUP_API_KEY; delete process.env.SUMUP_API_KEY;
  check("clé absente : boutique non configurée", (await commander()).error, "shop_not_configured");
  process.env.SUMUP_API_KEY = cle;

  const res = await creer(new Request(`${SITE}/api/create-checkout`));
  check("GET refusé", res.status, 405);
}

console.log("\n— Identifiant marchand retrouvé tout seul —");
remiseAZero();
{
  delete process.env.SUMUP_MERCHANT_CODE;
  sumup.marchands = ["MAUTO999"];
  const ok = await commander();
  check("un seul compte : utilisé sans variable", [ok.code, sumup.creations.at(-1).merchant_code], [200, "MAUTO999"]);
  process.env.SUMUP_MERCHANT_CODE = "MTEST123";
  sumup.marchands = ["MTEST123"];
}

console.log("\n— Adresse du site —");
{
  const o = (url) => siteOrigin(new Request(url));
  check("sans SITE_URL : domaine de la requête", o("https://cheminvert.org/api/create-checkout"), "https://cheminvert.org");
  process.env.SITE_URL = "https://cheminvert.org/";
  check("SITE_URL prioritaire en production", o("https://cheminvert1.netlify.app/api/create-checkout"), "https://cheminvert.org");
  check("aperçu de pull request : on reste sur l'aperçu", o("https://deploy-preview-39--cheminvert1.netlify.app/api/x"), "https://deploy-preview-39--cheminvert1.netlify.app");
  process.env.SITE_URL = "javascript:alert(1)";
  check("SITE_URL fantaisiste ignorée", o("https://cheminvert.org/api/x"), "https://cheminvert.org");
  delete process.env.SITE_URL;
}

console.log("\n— Webhook : un signal, jamais une preuve —");
remiseAZero();
{
  const { reference: ref } = await commander();
  const id = lireBrut(`orders/${ref}`).checkoutId;

  check("événement inconnu ignoré en silence", (await signaler(id, "AUTRE_CHOSE")).code, 200);
  check("identifiant inconnu ignoré", (await signaler("ffffffff-0000-0000-0000-000000000000")).code, 200);
  check("identifiant fantaisiste ignoré", (await signaler("../../etc/passwd")).code, 200);
  check("corps illisible ignoré", (await poster(webhook, "pas du json")).code, 200);
  check("aucun de ces appels n'a interrogé SumUp", sumup.lectures, 0);

  const faux = await signaler(id);
  check("faux « paiement réussi » (rien n'est payé) : 200", faux.code, 200);
  check("… SumUp a été interrogé", sumup.lectures, 1);
  check("… et aucune commande n'est partie", printful.appelsCommande, 0);
  check("la commande reste en attente", lireBrut(`orders/${ref}`).etat, "attente");
  check("réponse au corps vide, comme l'exige SumUp", faux._texte, undefined);

  payer(id);
  check("paiement réel signalé : 200", (await signaler(id)).code, 200);
  check("UNE commande Printful créée", printful.commandes.length, 1);

  const envoi = printful.commandes[0];
  check("référence = external_id (recoupement SumUp/Printful)", envoi.external_id, ref);
  check("articles et prix de vente", envoi.items, [
    { sync_variant_id: 5001, quantity: 2, retail_price: "3.00" },
    { sync_variant_id: 6001, quantity: 1, retail_price: "17.00" }
  ]);
  check("destinataire", envoi.recipient, {
    name: "Camille Martin", address1: "12 rue des Lilas", city: "Paris", country_code: "FR", zip: "75015",
    address2: "Bât. B", email: "camille@exemple.fr", phone: "+33 6 12 34 56 78"
  });
  check("pas de code d'État pour la France", "state_code" in envoi.recipient, false);
  check("port facturé reporté", envoi.retail_costs, { currency: "EUR", shipping: "4.79" });
  check("livraison standard : mode non précisé", "shipping" in envoi, false);
  check("créée en brouillon par défaut", envoi._confirm, null);

  const fini = lireBrut(`orders/${ref}`);
  check("commande marquée transmise", [fini.etat, fini.printfulId, fini.transaction], ["transmise", 900001, "TTEST1234"]);
  check("nom, adresse, e-mail et téléphone effacés du site", "adresse" in fini, false);
  check("plus aucune donnée personnelle dans le stockage", /camille|lilas|75015|\+33/i.test(JSON.stringify([...magasin.donnees.values()])), false);

  check("webhook rejoué : 200", (await signaler(id)).code, 200);
  check("… toujours UNE seule commande Printful", [printful.commandes.length, printful.appelsCommande], [1, 1]);
}

console.log("\n— Montant ou référence incohérents —");
remiseAZero();
{
  const { reference: ref } = await commander();
  const id = lireBrut(`orders/${ref}`).checkoutId;
  payer(id, { amount: 1 });
  check("payé, mais pas le bon montant : 200", (await signaler(id)).code, 200);
  check("… aucune commande ne part", printful.appelsCommande, 0);
  check("… commande mise de côté", lireBrut(`orders/${ref}`).etat, "anomalie");
  check("… l'adresse est conservée pour un traitement à la main", lireBrut(`orders/${ref}`).adresse.city, "Paris");
  check("… et elle ne repart jamais toute seule", [(await signaler(id)).code, printful.appelsCommande], [200, 0]);

  const b = await commander();
  const idB = lireBrut(`orders/${b.reference}`).checkoutId;
  payer(idB, { checkout_reference: "CV-AUTRECHOSE" });
  await signaler(idB);
  check("payé, mais autre référence : mise de côté", [lireBrut(`orders/${b.reference}`).etat, printful.appelsCommande], ["anomalie", 0]);

  const c = await commander();
  const idC = lireBrut(`orders/${c.reference}`).checkoutId;
  payer(idC, { currency: "USD" });
  await signaler(idC);
  check("payé, mais autre devise : mise de côté", lireBrut(`orders/${c.reference}`).etat, "anomalie");
}

console.log("\n— Printful en panne après un paiement —");
remiseAZero();
{
  const { reference: ref } = await commander();
  const id = lireBrut(`orders/${ref}`).checkoutId;
  payer(id);
  printful.panneCommandes = 2;

  check("Printful refuse : 500, SumUp réessaiera", (await signaler(id)).code, 500);
  let cmd = lireBrut(`orders/${ref}`);
  check("le paiement est noté, rien n'est perdu", [cmd.etat, cmd.tentatives, cmd.adresse.city], ["payee", 1, "Paris"]);
  check("pour le client, la commande est payée", (await lireSuivi(ref)).status, "paid");
  cmd = lireBrut(`orders/${ref}`);
  check("la page de retour a réessayé (2e échec)", cmd.tentatives, 2);
  check("nouvel essai : la commande part", [(await signaler(id)).code, printful.commandes.length], [200, 1]);
  check("… et l'erreur est effacée", [lireBrut(`orders/${ref}`).etat, "derniereErreur" in lireBrut(`orders/${ref}`)], ["transmise", false]);
}

console.log("\n— Commande déjà créée chez Printful (réponse perdue) —");
remiseAZero();
{
  const { reference: ref } = await commander();
  const id = lireBrut(`orders/${ref}`).checkoutId;
  payer(id);
  // Printful a bien créé la commande, mais sa réponse ne nous est jamais parvenue.
  printful.commandes.push({ external_id: ref });
  check("doublon reconnu : 200", (await signaler(id)).code, 200);
  check("… pas de seconde commande", printful.commandes.length, 1);
  check("… commande marquée transmise", lireBrut(`orders/${ref}`).etat, "transmise");
}

console.log("\n— Trois déclencheurs à la même seconde —");
remiseAZero();
{
  const { reference: ref } = await commander();
  const id = lireBrut(`orders/${ref}`).checkoutId;
  payer(id);
  const [w, s] = await Promise.all([signaler(id), lireSuivi(ref), rattrapage()]);
  check("webhook et page de retour répondent", [w.code, s.status], [200, "paid"]);
  check("UNE seule commande Printful", printful.commandes.length, 1);
  check("commande transmise, verrou relâché", [lireBrut(`orders/${ref}`).etat, lireBrut(`locks/${ref}`)], ["transmise", null]);
}

console.log("\n— Page de retour —");
remiseAZero();
{
  const res = await suivi(new Request(`${SITE}/api/order-status?ref=nimporte`));
  check("référence mal formée refusée", [res.status, (await res.json()).status], [400, "unknown"]);
  check("référence inconnue", (await lireSuivi("CV-ZZZZZZZZZZ")).status, "unknown");

  const { reference: ref } = await commander();
  const id = lireBrut(`orders/${ref}`).checkoutId;
  check("pas encore payée", (await lireSuivi(ref)).status, "pending");
  sumup.paiements.get(id).status = "FAILED";
  check("paiement refusé par la banque", (await lireSuivi(ref)).status, "failed");
  sumup.paiements.get(id).status = "EXPIRED";
  check("page de paiement expirée", (await lireSuivi(ref)).status, "expired");
  check("aucune commande dans ces trois cas", printful.appelsCommande, 0);

  sumup.enPanne = true;
  check("SumUp injoignable : on patiente, on n'invente rien", (await lireSuivi(ref)).status, "pending");
  sumup.enPanne = false;

  payer(id);
  const paye = await lireSuivi(ref.toLowerCase());
  check("payée (référence acceptée en minuscules)", paye.status, "paid");
  check("la page de retour suffit à faire partir la commande", printful.commandes.length, 1);
  check("la réponse ne contient aucune donnée personnelle", Object.keys(paye).sort(), ["code", "reference", "status"]);

  const res2 = await suivi(new Request(`${SITE}/api/order-status?ref=${ref}`, { method: "POST" }));
  check("POST refusé", res2.status, 405);
}

console.log("\n— Rattrapage automatique —");
remiseAZero();
{
  const MIN = 60 * 1000, HEURE = 60 * MIN;
  const vieillir = (ref, ms, champ = "creeLe") => {
    const c = lireBrut(`orders/${ref}`); c[champ] = Date.now() - ms;
    magasin.donnees.set(`orders/${ref}`, JSON.stringify(c));
  };
  const nouvelle = async (ageMs) => {
    const { reference } = await commander();
    vieillir(reference, ageMs);
    return { ref: reference, id: lireBrut(`orders/${reference}`).checkoutId };
  };

  // Le webhook s'est perdu et le client n'a pas cliqué sur « retour au site ».
  const perdue = await nouvelle(6 * MIN);
  payer(perdue.id);
  const fraiche = await nouvelle(30 * 1000);       // trop récente : on laisse le webhook travailler
  payer(fraiche.id);
  const abandon = await nouvelle(25 * HEURE);      // panier abandonné depuis plus d'un jour
  const tardive = await nouvelle(25 * HEURE);      // payée, jamais signalée : ne doit PAS être effacée
  payer(tardive.id);
  const dormante = await nouvelle(5 * HEURE);      // impayée, plus surveillée, pas encore effacée

  const avant = sumup.lectures;
  check("la fonction planifiée répond", (await rattrapage()).status, 204);
  check("paiement dont le webhook s'est perdu : commande transmise", lireBrut(`orders/${perdue.ref}`).etat, "transmise");
  check("commande toute récente : laissée au webhook", lireBrut(`orders/${fraiche.ref}`).etat, "attente");
  check("panier abandonné : effacé, lien compris", [lireBrut(`orders/${abandon.ref}`), lireBrut(`checkouts/${abandon.id}`)], [null, null]);
  check("payée mais jamais signalée : transmise, pas effacée", lireBrut(`orders/${tardive.ref}`).etat, "transmise");
  check("impayée de 5 h : ni interrogée ni effacée", lireBrut(`orders/${dormante.ref}`).etat, "attente");
  check("SumUp interrogé pour 3 commandes seulement", sumup.lectures - avant, 3);
  check("deux commandes Printful, pas plus", printful.commandes.length, 2);

  // SumUp injoignable au moment du ménage : on n'efface rien à l'aveugle.
  const douteuse = await nouvelle(25 * HEURE);
  sumup.enPanne = true;
  await rattrapage();
  sumup.enPanne = false;
  check("SumUp injoignable : panier conservé", lireBrut(`orders/${douteuse.ref}`).etat, "attente");

  // Trace d'une commande transmise : effacée au bout d'un mois.
  vieillir(perdue.ref, 31 * 24 * HEURE, "transmiseLe");
  await rattrapage();
  check("trace d'une commande transmise effacée après 30 jours", lireBrut(`orders/${perdue.ref}`), null);
  check("… une plus récente est conservée", lireBrut(`orders/${tardive.ref}`).etat, "transmise");

  // Payée, Printful en panne durable : on réessaie, puis on s'arrête.
  remiseAZero();
  const bloquee = await nouvelle(10 * MIN);
  payer(bloquee.id);
  printful.panneCommandes = 1000;
  await rattrapage(); await rattrapage();
  check("payée et bloquée : réessayée à chaque passage", lireBrut(`orders/${bloquee.ref}`).tentatives, 2);
  const c = lireBrut(`orders/${bloquee.ref}`); c.tentatives = lib.MAX_TENTATIVES;
  magasin.donnees.set(`orders/${bloquee.ref}`, JSON.stringify(c));
  const appels = printful.appelsCommande;
  await rattrapage();
  check("au-delà de la limite : plus d'essai automatique", printful.appelsCommande, appels);
  vieillir(bloquee.ref, 40 * 24 * HEURE);
  await rattrapage();
  check("… mais jamais effacée : elle attend un regard humain", lireBrut(`orders/${bloquee.ref}`).etat, "payee");
  printful.panneCommandes = 0;

  const cle = process.env.SUMUP_API_KEY; delete process.env.SUMUP_API_KEY;
  check("sans clé SumUp, le rattrapage ne fait rien", (await rattrapage()).status, 204);
  process.env.SUMUP_API_KEY = cle;
}

console.log("\n— Confirmation automatique —");
remiseAZero();
{
  process.env.PRINTFUL_AUTO_CONFIRM = "true";
  const { reference: ref } = await commander({ shippingId: "PRINTFUL_FAST", expectedTotalCents: SOUS_TOTAL + 1140 });
  const id = lireBrut(`orders/${ref}`).checkoutId;
  payer(id);
  await signaler(id);
  check("PRINTFUL_AUTO_CONFIRM=true : commande confirmée", printful.commandes[0]._confirm, "1");
  check("mode de livraison express transmis", printful.commandes[0].shipping, "PRINTFUL_FAST");
  delete process.env.PRINTFUL_AUTO_CONFIRM;
}

console.log("\n— E-mail de confirmation —");
remiseAZero();
process.env.BREVO_API_KEY = "xkeysib-test";
{
  const pourClient = () => brevo.envois.filter(m => m.to[0].email === "camille@exemple.fr");
  const pourVendeur = () => brevo.envois.filter(m => m.to[0].email === "contact@cheminvert.org");

  const { reference: ref } = await commander();
  const id = lireBrut(`orders/${ref}`).checkoutId;
  check("aucun e-mail tant que rien n'est payé", brevo.envois.length, 0);
  await signaler(id);
  check("… ni sur un faux signal de paiement", brevo.envois.length, 0);

  payer(id);
  await signaler(id);
  const m = pourClient()[0];
  check("une confirmation part chez le client", [pourClient().length, m.to[0].name], [1, "Camille Martin"]);
  check("expéditeur et adresse de réponse", [m.sender.email, m.replyTo.email], ["contact@cheminvert.org", "contact@cheminvert.org"]);
  check("objet avec le numéro de commande", m.subject, `Votre commande ${ref} est confirmée`);
  check("détail des articles et total payé", [/2 x Autocollant chemin vert — 3″×3″ : 6,00\s€/.test(m.textContent), /Total payé, TVA incluse : 27,79\s€/.test(m.textContent)], [true, true]);
  check("adresse de livraison rappelée", /12 rue des Lilas[\s\S]*75015 Paris/.test(m.textContent), true);
  check("lien « Renoncer au contrat ici » vers la page de rétractation", m.textContent.includes(`Renoncer au contrat ici : https://cheminvert.org/retractation.html?ref=${ref}`), true);
  check("lien vers les CGV", m.textContent.includes("https://cheminvert.org/cgv.html"), true);
  check("version HTML jointe, avec le même lien", m.htmlContent.includes(`https://cheminvert.org/retractation.html?ref=${ref}`), true);

  const v = pourVendeur()[0];
  check("le vendeur est prévenu, une fois", [pourVendeur().length, v.subject.startsWith(`Nouvelle commande ${ref}`)], [1, true]);
  check("… avec de quoi répondre au client", v.replyTo.email, "camille@exemple.fr");
  check("… et la consigne de confirmer le brouillon", /BROUILLON/.test(v.textContent), true);

  const fini = lireBrut(`orders/${ref}`);
  check("envoi noté, coordonnées effacées", [fini.courriel, "adresse" in fini], ["envoye", false]);
  await signaler(id); await lireSuivi(ref); await rattrapage();
  check("webhook rejoué, page de retour, rattrapage : aucun e-mail en plus", brevo.envois.length, 2);
}

console.log("\n— E-mail : un nom piégé reste du texte —");
remiseAZero();
{
  const piege = `Zoé <img src=x onerror=alert(1)> & "Cie"`;
  const { reference: ref } = await commander({ address: { ...ADRESSE, name: piege } });
  const id = lireBrut(`orders/${ref}`).checkoutId;
  payer(id);
  await signaler(id);
  const m = brevo.envois.find(x => x.to[0].email === "camille@exemple.fr");
  check("aucune balise injectée dans le HTML", /<img/i.test(m.htmlContent), false);
  check("le nom apparaît échappé", m.htmlContent.includes("Zoé &lt;img src=x onerror=alert(1)&gt; &amp; &quot;Cie&quot;"), true);
}

console.log("\n— E-mail : client non francophone —");
remiseAZero();
{
  const { reference: ref } = await commander({ lang: "de" });
  const id = lireBrut(`orders/${ref}`).checkoutId;
  payer(id);
  await signaler(id);
  const m = brevo.envois.find(x => x.to[0].email === "camille@exemple.fr");
  check("confirmation en anglais", m.subject, `Your order ${ref} is confirmed`);
  check("avec le libellé anglais de la rétractation", m.textContent.includes("Withdraw from contract here"), true);
}

console.log("\n— E-mail en panne : la commande part quand même —");
remiseAZero();
{
  const HEURE = 60 * 60 * 1000;
  const { reference: ref } = await commander();
  const id = lireBrut(`orders/${ref}`).checkoutId;
  payer(id);
  brevo.enPanne = true;
  check("webhook : 200 malgré l'e-mail en panne", (await signaler(id)).code, 200);
  check("la commande est bien chez Printful", printful.commandes.length, 1);
  let cmd = lireBrut(`orders/${ref}`);
  check("confirmation due : l'adresse est gardée pour réessayer", [cmd.etat, cmd.courriel, cmd.adresse.email], ["transmise", "du", "camille@exemple.fr"]);

  brevo.enPanne = false;
  await rattrapage();
  cmd = lireBrut(`orders/${ref}`);
  check("au passage suivant, la confirmation part", brevo.envois.filter(m => m.to[0].email === "camille@exemple.fr").length, 1);
  check("… puis les coordonnées sont effacées", [cmd.courriel, "adresse" in cmd], ["envoye", false]);
  check("… sans seconde commande Printful", printful.commandes.length, 1);

  // Panne durable : on n'attend pas indéfiniment avec une adresse en stock.
  const b = await commander();
  const idB = lireBrut(`orders/${b.reference}`).checkoutId;
  payer(idB);
  brevo.enPanne = true;
  await signaler(idB);
  const vieux = lireBrut(`orders/${b.reference}`); vieux.transmiseLe = Date.now() - 49 * HEURE;
  magasin.donnees.set(`orders/${b.reference}`, JSON.stringify(vieux));
  await rattrapage();
  check("après 48 h d'échec, les coordonnées sont effacées quand même", "adresse" in lireBrut(`orders/${b.reference}`), false);
  brevo.enPanne = false;
}

console.log("\n— Alerte au vendeur —");
remiseAZero();
{
  const alertes = () => brevo.envois.filter(m => m.subject.startsWith("[À TRAITER]"));
  const { reference: ref } = await commander();
  const id = lireBrut(`orders/${ref}`).checkoutId;
  payer(id);
  printful.panneCommandes = 1000;
  await signaler(id); await signaler(id);
  check("deux échecs Printful : pas encore d'alerte", alertes().length, 0);
  check("le client, lui, a déjà sa confirmation (une seule)", brevo.envois.filter(m => m.to[0].email === "camille@exemple.fr").length, 1);
  await signaler(id);
  check("troisième échec : le vendeur est alerté", [alertes().length, alertes()[0].to[0].email], [1, "contact@cheminvert.org"]);
  check("… avec la référence et les coordonnées du client", [alertes()[0].subject.includes(ref), /camille@exemple\.fr/.test(alertes()[0].textContent)], [true, true]);
  await signaler(id); await signaler(id);
  check("les échecs suivants ne le noient pas de messages", alertes().length, 1);
  printful.panneCommandes = 0;

  const b = await commander();
  const idB = lireBrut(`orders/${b.reference}`).checkoutId;
  payer(idB, { amount: 1 });
  await signaler(idB);
  check("paiement incohérent : le vendeur est alerté", alertes().some(m => m.subject.includes(b.reference)), true);
}

console.log("\n— Rétractation en ligne —");
remiseAZero();
{
  const DEMANDE = { name: "Camille Martin", order: "CV-ABCDEFGH23", email: "Camille@Exemple.fr", details: "Le tote bag seulement", lang: "fr" };
  const declarations = () => [...magasin.donnees.keys()].filter(k => k.startsWith("retractations/")).map(lireBrut);

  const r = await poster(retractation, DEMANDE);
  check("déclaration acceptée, accusé envoyé", [r.code, r.status, /^RT-[2-9A-HJ-NP-Z]{8}$/.test(r.id)], [200, "sent", true]);
  check("horodatage renvoyé", Math.abs(Date.now() - r.at) < 5000, true);

  const accuse = brevo.envois.find(m => m.to[0].email === "camille@exemple.fr");
  check("accusé de réception adressé au client", accuse.subject, `Accusé de réception de votre rétractation (${r.id})`);
  check("il reprend le contenu de la déclaration", ["Camille Martin", "CV-ABCDEFGH23", "camille@exemple.fr", "Le tote bag seulement"].every(x => accuse.textContent.includes(x)), true);
  check("… ainsi que la date et l'heure de l'envoi", /Date et heure d'envoi : \d{1,2}\S* \S+ \d{4} à \d{2}:\d{2}:\d{2}/.test(accuse.textContent), true);

  const copie = brevo.envois.find(m => m.to[0].email === "contact@cheminvert.org");
  check("le vendeur reçoit la demande", copie.subject, "Rétractation reçue : commande CV-ABCDEFGH23");
  check("… et peut répondre directement au client", copie.replyTo.email, "camille@exemple.fr");
  check("déclaration enregistrée", declarations().map(d => [d.id, d.accuse, d.avis]), [[r.id, true, true]]);

  const champs = async (surcharge) => (await poster(retractation, { ...DEMANDE, ...surcharge })).fields;
  check("nom manquant", await champs({ name: "" }), ["name"]);
  check("commande non précisée", await champs({ order: " " }), ["order"]);
  check("e-mail invalide", await champs({ email: "pasunemail" }), ["email"]);
  check("précisions trop longues", await champs({ details: "x".repeat(700) }), ["details"]);
  check("corps illisible", (await poster(retractation, "{")).error, "invalid");
  check("à défaut de numéro, une date de commande suffit", (await poster(retractation, { ...DEMANDE, order: "commande du 3 décembre" })).status, "sent");
  check("aucune justification n'est exigée", (await poster(retractation, { ...DEMANDE, details: "" })).status, "sent");
  check("GET refusé", (await retractation(new Request(`${SITE}/api/withdraw`))).status, 405);

  const piege = await poster(retractation, { ...DEMANDE, name: "<b>Zoé</b>", details: "<script>alert(1)</script>" });
  const dernier = brevo.envois.filter(m => m.to[0].email === "camille@exemple.fr").at(-1);
  check("déclaration piégée : aucune balise dans l'accusé", [piege.status, /<script|<b>/i.test(dernier.htmlContent)], ["sent", false]);

  const en = await poster(retractation, { ...DEMANDE, lang: "it" });
  check("client non francophone : accusé en anglais", brevo.envois.filter(m => m.to[0].email === "camille@exemple.fr").at(-1).subject, `Acknowledgement of your withdrawal (${en.id})`);
}

console.log("\n— Rétractation : l'e-mail tombe, la demande reste —");
remiseAZero();
{
  const JOUR = 24 * 60 * 60 * 1000;
  const DEMANDE = { name: "Camille Martin", order: "CV-ABCDEFGH23", email: "camille@exemple.fr", lang: "fr" };

  brevo.enPanne = true;
  const r = await poster(retractation, DEMANDE);
  check("e-mail en panne : demande enregistrée, et on le dit", [r.code, r.status], [200, "recorded"]);
  check("rien n'est parti", brevo.envois.length, 0);
  brevo.enPanne = false;
  await rattrapage();
  check("au passage suivant, l'accusé et la copie partent", brevo.envois.map(m => m.to[0].email).sort(), ["camille@exemple.fr", "contact@cheminvert.org"]);
  check("… une seule fois", (await rattrapage(), brevo.envois.length), 2);

  magasin.enPanne = true;
  const sansStockage = await poster(retractation, DEMANDE);
  check("stockage en panne mais e-mail parti : la demande est reçue", sansStockage.status, "sent");
  brevo.enPanne = true;
  const rien = await poster(retractation, DEMANDE);
  check("ni stockage ni e-mail : refus franc, le client écrira autrement", [rien.code, rien.error], [503, "unavailable"]);
  magasin.enPanne = false; brevo.enPanne = false;

  const cle = `retractations/${r.id}`;
  const vieille = lireBrut(cle); vieille.at = Date.now() - 91 * JOUR;
  magasin.donnees.set(cle, JSON.stringify(vieille));
  await rattrapage();
  check("déclaration effacée après 90 jours", lireBrut(cle), null);

  delete process.env.BREVO_API_KEY;
  const sans = await poster(retractation, DEMANDE);
  check("aucun service d'e-mail configuré : enregistrée, et on le dit", sans.status, "recorded");
  const cmd = await commander();
  const id = lireBrut(`orders/${cmd.reference}`).checkoutId;
  payer(id); await signaler(id);
  check("… et une commande part quand même, coordonnées effacées", [lireBrut(`orders/${cmd.reference}`).courriel, "adresse" in lireBrut(`orders/${cmd.reference}`)], ["sans", false]);
}

console.log("\n— Page de contrôle : état du service d'e-mail —");
remiseAZero();
{
  const cle = process.env.BREVO_API_KEY;

  delete process.env.BREVO_API_KEY;
  check("aucune clé", await etatCourriel(), "missing");

  process.env.BREVO_API_KEY = "xkeysib-test";
  check("clé valide, expéditeur validé", await etatCourriel(), "ok");

  brevo.expediteurs = [{ email: "autre@exemple.fr", active: true }];
  check("expéditeur inconnu de Brevo (contact@ pas déclaré)", await etatCourriel(), "sender_unknown");
  brevo.expediteurs = [{ email: "Contact@CheminVert.org", active: false }];
  check("expéditeur déclaré mais pas validé", await etatCourriel(), "sender_not_validated");

  process.env.MAIL_FROM = "moi@gmail.com";
  brevo.expediteurs = [{ email: "moi@gmail.com", active: true }];
  check("MAIL_FROM : c'est cette adresse qui est vérifiée", await etatCourriel(), "ok");
  delete process.env.MAIL_FROM;
  brevo.expediteurs = [{ email: "contact@cheminvert.org", active: true }];

  process.env.BREVO_API_KEY = "xsmtpsib-clé-smtp-au-lieu-de-la-clé-api";
  check("mauvaise clé (SMTP au lieu d'API) : « key_invalid »", await etatCourriel(), "key_invalid");
  process.env.BREVO_API_KEY = "xkeysib-test";

  brevo.refus = { status: 401, corps: { code: "unauthorized", message: "We have detected you are using an unrecognised IP address 54.12.34.56. If you performed this action make sure to add the new IP address in this link: https://app.brevo.com/security/authorised_ips" } };
  check("adresse IP bloquée par Brevo : « ip_blocked »", await etatCourriel(), "ip_blocked");

  brevo.refus = { status: 403, corps: { code: "permission_denied", message: "Your account is not yet activated. Please contact our support team." } };
  check("compte pas encore validé : « account_not_activated »", await etatCourriel(), "account_not_activated");
  brevo.refus = { status: 403, corps: { code: "account_under_validation", message: "Account under validation" } };
  check("compte en cours d'examen : « account_not_activated »", await etatCourriel(), "account_not_activated");

  brevo.refus = { status: 403, corps: {} };
  check("refus sans explication : « refused »", await etatCourriel(), "refused");
  brevo.refus = null;

  brevo.enPanne = true;
  check("Brevo en panne : « unknown », qui ne bloque pas l'ouverture", await etatCourriel(), "unknown");
  brevo.enPanne = false;

  check("le résultat est un simple code, jamais un texte de Brevo (pas d'adresse IP)", /^[a-z_]+$/.test(await etatCourriel()), true);
  if (cle === undefined) delete process.env.BREVO_API_KEY; else process.env.BREVO_API_KEY = cle;
}

console.log(`\n${pass} réussis, ${fail} échoués\n`);
process.exit(fail ? 1 : 0);
