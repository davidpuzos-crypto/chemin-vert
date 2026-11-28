/* ==========================================================================
   Chemin Vert — logique d'une commande (côté SERVEUR uniquement)
   --------------------------------------------------------------------------
   SumUp encaisse, mais ne connaît ni le panier ni l'adresse de livraison :
   c'est donc ce fichier qui

     1. valide le panier et relit les PRIX dans Printful (jamais ceux envoyés
        par le navigateur) ;
     2. valide l'adresse de livraison saisie sur le site ;
     3. demande à Printful les frais de port pour cette adresse ;
     4. garde la commande en attente tant que le paiement n'est pas confirmé ;
     5. une fois le paiement CONFIRMÉ PAR SUMUP, transmet la commande à
        Printful, une seule fois.

   Le point 5 est appelé par trois chemins (webhook SumUp, page de retour,
   passage régulier de rattrapage). Les trois font exactement la même chose :
   interroger SumUp. Aucun ne fait confiance à ce qu'on lui envoie.
   ========================================================================== */

import { randomInt, randomUUID } from "node:crypto";
import { emailValid, normalizeEmail } from "./guard.mjs";
import {
  pf, getCatalog, indexVariants, shippingRates, buildRecipient, PAYS_AVEC_ETAT
} from "./printful.mjs";
import { getCheckout } from "./sumup.mjs";
import { lire, ecrire, effacer, lister, utiliserMagasinDeTest } from "./magasin.mjs";
import { mailConfigured, envoyer, boiteVendeur } from "./courriel.mjs";
import { courrielConfirmation, courrielNouvelleCommande, courrielAlerte } from "./messages.mjs";

export { utiliserMagasinDeTest };

export const MAX_QTY_PER_LINE = 20;
export const MAX_LINES = 10;
// 20 × 10 permettrait 200 articles, or Printful durcit fortement son quota de
// frais de port au-delà de 100. On plafonne donc le total du panier.
export const MAX_TOTAL_ITEMS = 60;
const MAX_OPTIONS_LIVRAISON = 3;

/* Réglages que les tests raccourcissent. */
export const reglages = {
  // Attente entre la pose du verrou et sa relecture (voir prendreVerrou).
  pauseVerrouMs: 250
};

/* -------------------------------------------------------------------------
   Stockage : voir magasin.mjs
   ------------------------------------------------------------------------- */
export const lireCommande = (ref) => lire(`orders/${ref}`);
export const ecrireCommande = (cmd) => ecrire(`orders/${cmd.ref}`, cmd);
export const referenceDuCheckout = async (id) => (await lire(`checkouts/${id}`))?.ref || null;

export async function enregistrerCommande(cmd) {
  await ecrireCommande(cmd);
  await ecrire(`checkouts/${cmd.checkoutId}`, { ref: cmd.ref, at: cmd.creeLe });
}

export async function supprimerCommande(cmd) {
  await effacer(`orders/${cmd.ref}`);
  if (cmd.checkoutId) await effacer(`checkouts/${cmd.checkoutId}`);
  await effacer(`locks/${cmd.ref}`);
}

export const listerReferences = () => lister("orders/");

/* -------------------------------------------------------------------------
   Référence de commande
   -------------------------------------------------------------------------
   Lisible au téléphone (ni 0/O, ni 1/I), et impossible à deviner : 32^10
   combinaisons. Elle sert d'identifiant chez SumUp (checkout_reference) et
   chez Printful (external_id) : les deux tableaux de bord se recoupent donc
   à l'œil, sans outil.
   ------------------------------------------------------------------------- */
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const REF_RE = /^CV-[2-9A-HJ-NP-Z]{10}$/;

export function nouvelleReference() {
  let s = "CV-";
  for (let i = 0; i < 10; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

/* -------------------------------------------------------------------------
   Pays de livraison
   ------------------------------------------------------------------------- */
export function paysAutorises() {
  const liste = (process.env.ALLOWED_COUNTRIES || "FR")
    .split(",").map(c => c.trim().toUpperCase()).filter(c => /^[A-Z]{2}$/.test(c));
  return liste.length ? [...new Set(liste)] : ["FR"];
}

/* -------------------------------------------------------------------------
   Panier
   ------------------------------------------------------------------------- */
/**
 * Valide le panier envoyé par le navigateur et relit chaque prix dans le
 * catalogue Printful. Le navigateur n'envoie que des identifiants et des
 * quantités : un prix trafiqué dans la requête n'a aucun effet.
 */
export function lirePanier(items, variants) {
  const demandes = Array.isArray(items) ? items.slice(0, MAX_LINES) : [];
  if (!demandes.length) return { ok: false, status: 400, corps: { error: "empty_cart" } };

  const parId = new Map();
  for (const item of demandes) {
    const id = String(item?.variantId ?? "");
    const v = variants.get(id);
    if (!v) return { ok: false, status: 409, corps: { error: "variant_unavailable", variantId: id } };

    const cents = Math.round(parseFloat(v.price) * 100);
    if (!Number.isFinite(cents) || cents <= 0) {
      return { ok: false, status: 500, corps: { error: "invalid_price", variantId: id } };
    }
    const q = Math.max(1, Math.min(MAX_QTY_PER_LINE, Math.floor(Number(item?.quantity) || 1)));
    const deja = parId.get(id);
    if (deja) deja.q = Math.min(MAX_QTY_PER_LINE, deja.q + q);
    else parId.set(id, {
      id, q, cents,
      devise: String(v.currency || "EUR").toUpperCase(),
      nom: v.productName ? `${v.productName} — ${v.size}` : v.name,
      catalogVariantId: v.catalogVariantId
    });
  }

  const lignes = [...parId.values()];
  // Un seul paiement, donc une seule devise.
  const devise = lignes[0].devise;
  if (lignes.some(l => l.devise !== devise)) {
    return { ok: false, status: 500, corps: { error: "invalid_price" } };
  }

  // Au-delà de 100 articles, Printful abaisse le quota de calcul des frais de
  // port à 5 requêtes par minute : quelques paniers volumineux suffiraient à
  // priver les vrais clients du tarif réel. Ces commandes se traitent à la main.
  const nbArticles = lignes.reduce((n, l) => n + l.q, 0);
  if (nbArticles > MAX_TOTAL_ITEMS) {
    return { ok: false, status: 400, corps: { error: "cart_too_large", max: MAX_TOTAL_ITEMS } };
  }

  return {
    ok: true,
    lignes,
    devise,
    sousTotalCents: lignes.reduce((s, l) => s + l.cents * l.q, 0)
  };
}

/* -------------------------------------------------------------------------
   Adresse de livraison
   ------------------------------------------------------------------------- */
/* Caractères de contrôle retirés, espaces réduits : une adresse est collée
   telle quelle sur un colis, elle ne doit rien contenir d'invisible. */
const net = (v) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();

/**
 * Valide l'adresse saisie. Renvoie la liste des champs fautifs plutôt qu'un
 * simple refus : le formulaire peut ainsi montrer au client quoi corriger.
 */
export function lireAdresse(brut, pays = paysAutorises()) {
  const a = {
    name: net(brut?.name),
    email: normalizeEmail(brut?.email),
    phone: net(brut?.phone),
    line1: net(brut?.line1),
    line2: net(brut?.line2),
    zip: net(brut?.zip).toUpperCase(),
    city: net(brut?.city),
    state: net(brut?.state).toUpperCase(),
    country: net(brut?.country).toUpperCase()
  };

  const fautifs = [];
  const entre = (v, min, max) => v.length >= min && v.length <= max;

  if (!entre(a.name, 2, 80)) fautifs.push("name");
  if (!emailValid(a.email)) fautifs.push("email");
  if (a.phone && !/^[+0-9 ().-]{6,25}$/.test(a.phone)) fautifs.push("phone");
  if (!entre(a.line1, 3, 100)) fautifs.push("line1");
  if (a.line2.length > 100) fautifs.push("line2");
  if (!/^[A-Z0-9][A-Z0-9 -]{1,11}$/.test(a.zip)) fautifs.push("zip");
  if (!entre(a.city, 1, 80)) fautifs.push("city");
  if (!pays.includes(a.country)) fautifs.push("country");
  if (PAYS_AVEC_ETAT.includes(a.country)) {
    if (!/^[A-Z]{2,3}$/.test(a.state)) fautifs.push("state");
  } else {
    a.state = "";
  }

  if (fautifs.length) {
    return { ok: false, status: 400, corps: { error: "invalid_address", fields: fautifs } };
  }
  // On ne garde que les champs renseignés.
  for (const k of ["phone", "line2", "state"]) if (!a[k]) delete a[k];
  return { ok: true, adresse: a };
}

/* -------------------------------------------------------------------------
   Frais de port
   ------------------------------------------------------------------------- */
/* Majoration appliquée au tarif Printful. Printful facture le transport hors
   taxes ; la société, elle, reverse 20 % de TVA sur ce qu'elle encaisse du
   client. Sans majoration, chaque colis coûterait donc un sixième de son port.
   La valeur par défaut (20) rend l'opération neutre. Mettre 0 pour refacturer
   le tarif Printful tel quel. */
function majorationPourcent() {
  const brut = process.env.SHIPPING_MARKUP_PERCENT;
  if (brut === undefined || String(brut).trim() === "") return 20;
  const p = Number(brut);
  return Number.isFinite(p) && p >= 0 && p <= 100 ? p : 20;
}

/**
 * Modes de livraison proposés pour ce panier et cette adresse, du moins cher
 * au plus cher.
 *
 * Deux échecs bien distincts :
 *   · Printful REFUSE la demande (400/422) : cette adresse ou ce panier ne
 *     peut pas être livré. On le dit au client, on ne facture rien.
 *   · Printful est INJOIGNABLE (panne, quota, délai) : on retombe sur le
 *     forfait SHIPPING_FLAT_CENTS. Une panne passagère du calcul ne doit pas
 *     fermer la boutique.
 */
export async function optionsLivraison({ lignes, adresse }) {
  const forfait = Math.max(0, parseInt(process.env.SHIPPING_FLAT_CENTS ?? "450", 10) || 0);
  const secours = { ok: true, secours: true, options: [{ id: "FLAT", name: "", cents: forfait }] };

  const items = lignes.map(l => ({ variant_id: l.catalogVariantId, quantity: l.q }));
  // Catalogue mis en cache par une version antérieure : identifiants absents.
  if (items.some(i => !i.variant_id)) return secours;

  const recipient = { country_code: adresse.country, zip: adresse.zip, city: adresse.city, address1: adresse.line1 };
  if (adresse.state) recipient.state_code = adresse.state;

  let tarifs;
  try {
    tarifs = await shippingRates({ recipient, items, currency: lignes[0].devise });
  } catch (err) {
    if (err.status === 400 || err.status === 422) {
      console.warn("livraison: Printful refuse cette destination —", err.message);
      return { ok: false, status: 422, corps: { error: "shipping_unavailable" } };
    }
    console.error("livraison: Printful injoignable, forfait appliqué —", err.status, err.message);
    return secours;
  }
  if (!tarifs.length) return { ok: false, status: 422, corps: { error: "shipping_unavailable" } };

  const facteur = 1 + majorationPourcent() / 100;
  const options = tarifs
    .map(t => ({
      id: t.id,
      name: t.name,
      cents: Math.round(t.cents * facteur),
      ...(t.minDays ? { minDays: t.minDays } : {}),
      ...(t.maxDays ? { maxDays: t.maxDays } : {})
    }))
    .sort((a, b) => a.cents - b.cents)
    .slice(0, MAX_OPTIONS_LIVRAISON);

  return { ok: true, secours: false, options };
}

/**
 * Étape commune au devis et à la création du paiement : tout relire, tout
 * recalculer. Renvoie soit { ok:false, status, corps } prêt à être renvoyé au
 * navigateur, soit le panier, l'adresse et les modes de livraison validés.
 */
export async function etablirDevis(body) {
  let variants;
  try {
    const { products } = await getCatalog();
    variants = indexVariants(products);
  } catch (err) {
    console.error("devis: catalogue indisponible —", err.message);
    return { ok: false, status: 503, corps: { error: "catalog_unavailable" } };
  }

  const panier = lirePanier(body?.items, variants);
  if (!panier.ok) return panier;

  const adr = lireAdresse(body?.address);
  if (!adr.ok) return adr;

  const livraison = await optionsLivraison({ lignes: panier.lignes, adresse: adr.adresse });
  if (!livraison.ok) return livraison;

  return {
    ok: true,
    panier,
    adresse: adr.adresse,
    options: livraison.options,
    // Ce que voit le navigateur : des montants, rien de plus.
    devis: {
      currency: panier.devise,
      subtotalCents: panier.sousTotalCents,
      lines: panier.lignes.map(l => ({ variantId: l.id, quantity: l.q, unitCents: l.cents })),
      shipping: livraison.options
    }
  };
}

/* -------------------------------------------------------------------------
   Verrou
   -------------------------------------------------------------------------
   Le webhook, la page de retour et le passage de rattrapage peuvent arriver
   à la même seconde. La bibliothèque de stockage n'offre pas d'écriture
   conditionnelle : on pose donc un jeton, on patiente un instant, on relit.
   Celui qui retrouve son propre jeton continue ; l'autre s'efface.

   Ce verrou réduit la fenêtre de course, il ne la ferme pas à lui seul. La
   garantie finale est chez Printful : deux commandes ne peuvent pas porter le
   même external_id, et le second envoi est reconnu comme un doublon.
   ------------------------------------------------------------------------- */
const VERROU_PERIME_MS = 90 * 1000;
const pause = (ms) => (ms > 0 ? new Promise(r => setTimeout(r, ms)) : Promise.resolve());

async function prendreVerrou(ref) {
  const cle = `locks/${ref}`;
  const existant = await lire(cle);
  if (existant && Date.now() - existant.at < VERROU_PERIME_MS) return false;

  const jeton = randomUUID();
  await ecrire(cle, { jeton, at: Date.now() });
  await pause(reglages.pauseVerrouMs);
  return (await lire(cle))?.jeton === jeton;
}
const lacherVerrou = (ref) => effacer(`locks/${ref}`).catch(() => {});

/* -------------------------------------------------------------------------
   Transmission à Printful
   ------------------------------------------------------------------------- */
/* Un doublon, c'est UNIQUEMENT Printful qui refuse un external_id DÉJÀ
   UTILISÉ : la commande existe donc réellement. Le message doit porter les
   deux idées à la fois — mentionner « external id » ne suffit pas, sans quoi
   un refus de format passerait pour un succès et le paiement resterait sans
   commande. */
function estDoublon(err) {
  const msg = err?.message || "";
  return err?.printfulCode === "EXTERNAL_ID_IN_USE" ||
    (/external[_ ]id/i.test(msg) && /(already|exist|in use|duplicat|taken)/i.test(msg));
}

async function transmettreAPrintful(cmd) {
  // Par défaut en BROUILLON : rien n'est imprimé ni débité tant que vous
  // n'avez pas confirmé dans Printful. PRINTFUL_AUTO_CONFIRM=true automatise.
  const autoConfirm = String(process.env.PRINTFUL_AUTO_CONFIRM).toLowerCase() === "true";

  const body = {
    external_id: cmd.ref, // dédoublonnage côté Printful
    recipient: buildRecipient(cmd.adresse),
    items: cmd.lignes.map(l => ({
      sync_variant_id: Number(l.id),
      quantity: l.q,
      retail_price: (l.cents / 100).toFixed(2)
    })),
    retail_costs: {
      currency: cmd.devise,
      shipping: (cmd.livraison.cents / 100).toFixed(2)
    }
  };
  // Sans précision, Printful expédie en STANDARD : on ne nomme le mode que
  // si le client en a choisi un autre.
  if (cmd.livraison.id && !["STANDARD", "FLAT"].includes(cmd.livraison.id)) {
    body.shipping = cmd.livraison.id;
  }

  try {
    const order = await pf(`/orders${autoConfirm ? "?confirm=1" : ""}`, { method: "POST", body });
    return { id: order?.id ?? null, doublon: false, brouillon: !autoConfirm };
  } catch (err) {
    if (estDoublon(err)) return { id: null, doublon: true, brouillon: !autoConfirm };
    throw err;
  }
}

/* -------------------------------------------------------------------------
   E-mails
   -------------------------------------------------------------------------
   `courriel` sur la commande :
     "envoye"  la confirmation est partie chez le client ;
     "du"      elle n'a pas pu partir : on réessaiera, et on garde l'adresse
               du client tant que c'est le cas (au plus 48 heures) ;
     "sans"    aucun service d'envoi n'est configuré.
   Un e-mail qui ne part pas ne bloque JAMAIS une commande.
   ------------------------------------------------------------------------- */
async function assurerConfirmation(cmd) {
  if (cmd.courriel === "envoye" || !cmd.adresse) return;
  if (!mailConfigured()) { cmd.courriel = "sans"; return; }
  try {
    await envoyer({ to: cmd.adresse.email, toName: cmd.adresse.name, ...courrielConfirmation(cmd) });
    cmd.courriel = "envoye";
  } catch (err) {
    cmd.courriel = "du";
    console.error(`commande ${cmd.ref}: confirmation au client non envoyée —`, err.message);
  }
}

/** Message au vendeur. Sans importance pour le client : on n'insiste pas. */
async function ecrireAuVendeur(message, repondreA) {
  if (!mailConfigured()) return;
  try {
    await envoyer({ to: boiteVendeur(), replyTo: repondreA, ...message });
  } catch (err) {
    console.error("message au vendeur non envoyé —", err.message);
  }
}

/* Délai au-delà duquel on efface l'adresse d'un client même si sa
   confirmation n'a pas pu partir : on ne garde pas des coordonnées sans fin. */
const CONFIRMATION_MAX_MS = 48 * 60 * 60 * 1000;

/**
 * Commande déjà transmise dont la confirmation n'était pas partie : on
 * réessaie, puis on efface les coordonnées du client. Appelée par le
 * passage de rattrapage.
 */
export async function relancerConfirmation(ref) {
  const cmd = await lireCommande(ref);
  if (!cmd || cmd.etat !== "transmise" || !cmd.adresse) return;
  await assurerConfirmation(cmd);
  const tropTard = Date.now() - (cmd.transmiseLe || cmd.creeLe) > CONFIRMATION_MAX_MS;
  if (cmd.courriel !== "du" || tropTard) delete cmd.adresse;
  await ecrireCommande(cmd);
}

/* -------------------------------------------------------------------------
   Le cœur : vérifier le paiement, puis transmettre
   ------------------------------------------------------------------------- */
/* Au-delà, on cesse de réessayer tout seul : une commande payée que Printful
   refuse depuis une demi-journée demande un regard humain (adresse refusée,
   carte Printful rejetée, produit retiré). Elle reste enregistrée. */
export const MAX_TENTATIVES = 72;

/**
 * Vérifie auprès de SumUp qu'une commande est payée et, si oui, la transmet à
 * Printful. Sans effet si c'est déjà fait : on peut l'appeler autant de fois
 * que nécessaire.
 *
 * @returns {Promise<{etat:"inconnue"|"attente"|"echec"|"expiree"|"payee"|"anomalie", reessayer?:boolean}>}
 */
export async function verifierEtTransmettre(ref, source = "?") {
  const cmd = await lireCommande(ref);
  if (!cmd) return { etat: "inconnue" };
  if (cmd.etat === "transmise") return { etat: "payee" };
  if (cmd.etat === "anomalie") return { etat: "anomalie" };

  // --- 1. Le paiement, demandé à SumUp ------------------------------------
  let co;
  try {
    co = await getCheckout(cmd.checkoutId);
  } catch (err) {
    console.error(`commande ${ref} [${source}]: SumUp injoignable —`, err.status, err.message);
    // Déjà constatée payée lors d'un passage précédent : elle le reste.
    return { etat: cmd.etat === "payee" ? "payee" : "attente", reessayer: true };
  }

  if (co?.status !== "PAID") {
    if (cmd.etat === "payee") return { etat: "payee", reessayer: true };
    const etat = co?.status === "FAILED" ? "echec" : co?.status === "EXPIRED" ? "expiree" : "attente";
    return { etat };
  }

  // --- 2. Est-ce bien CETTE commande, pour CE montant ? -------------------
  const coherent =
    Math.round(Number(co.amount) * 100) === cmd.totalCents &&
    String(co.currency || "").toUpperCase() === cmd.devise &&
    co.checkout_reference === cmd.ref;
  if (!coherent) {
    console.error(
      `[ALERTE COMMANDE] ${ref}: paiement SumUp incohérent, commande NON transmise —`,
      "reçu:", co.amount, co.currency, co.checkout_reference,
      "| attendu:", cmd.totalCents / 100, cmd.devise, cmd.ref
    );
    await ecrireCommande({ ...cmd, etat: "anomalie", payeeLe: Date.now() });
    await ecrireAuVendeur(
      courrielAlerte(cmd, `le paiement SumUp ne correspond pas à la commande (reçu ${co.amount} ${co.currency}, attendu ${cmd.totalCents / 100} ${cmd.devise}).`),
      cmd.adresse?.email
    );
    return { etat: "anomalie" };
  }

  // --- 3. On note le paiement avant toute chose ---------------------------
  if (cmd.etat !== "payee") {
    cmd.etat = "payee";
    cmd.payeeLe = Date.now();
    cmd.transaction = co.transaction_code || co.transaction_id || null;
    await ecrireCommande(cmd);
  }

  if ((cmd.tentatives || 0) >= MAX_TENTATIVES) return { etat: "payee" };

  // --- 4. Un seul passage à la fois ---------------------------------------
  if (!(await prendreVerrou(ref))) return { etat: "payee" };

  // Copie de travail : c'est elle qu'on enregistre, y compris en cas d'échec.
  let frais = cmd;
  try {
    // Relecture sous verrou : un autre passage a pu finir entre-temps.
    frais = (await lireCommande(ref)) || cmd;
    if (frais.etat === "transmise") return { etat: "payee" };

    // Le client est prévenu dès que son paiement est acquis, que Printful
    // réponde ou non. On note l'envoi aussitôt, pour ne jamais l'envoyer deux fois.
    if (frais.courriel !== "envoye") {
      await assurerConfirmation(frais);
      await ecrireCommande(frais);
    }

    const envoi = await transmettreAPrintful(frais);
    const fini = {
      ...frais,
      etat: "transmise",
      transmiseLe: Date.now(),
      printfulId: envoi.id,
      brouillon: envoi.brouillon
    };
    delete fini.derniereErreur;

    if (!envoi.doublon) {
      await ecrireAuVendeur(courrielNouvelleCommande(fini, { brouillon: envoi.brouillon }), fini.adresse?.email);
    }

    // La commande est chez Printful : le site n'a plus aucune raison de
    // conserver le nom, l'adresse, l'e-mail et le téléphone du client. Seule
    // exception : une confirmation qui n'a pas encore pu partir.
    if (fini.courriel !== "du") delete fini.adresse;
    await ecrireCommande(fini);

    console.log(
      `commande ${ref} [${source}]: transmise à Printful`,
      envoi.doublon ? "(déjà créée lors d'un passage précédent)" : `(n° ${envoi.id})`,
      envoi.brouillon ? "— en BROUILLON, à confirmer dans Printful" : "— confirmée",
      "| transaction SumUp:", frais.transaction
    );
    return { etat: "payee" };
  } catch (err) {
    const tentatives = (frais.tentatives || 0) + 1;
    const motif = `${err.status || ""} ${err.printfulCode || ""} ${err.message || ""}`.trim().slice(0, 300);
    // Un paiement encaissé sans commande ne doit jamais rester invisible.
    console.error(
      `[ALERTE COMMANDE] ${ref} [${source}]: PAYÉE mais refusée par Printful`,
      `(tentative ${tentatives}/${MAX_TENTATIVES}) —`,
      "status:", err.status, "| code:", err.printfulCode, "| message:", err.message
    );
    try {
      await ecrireCommande({ ...frais, tentatives, derniereErreur: motif });
    } catch { /* la journalisation ne doit pas masquer l'erreur d'origine */ }
    // Le vendeur est prévenu quand l'échec s'installe, puis quand on renonce.
    if (tentatives === 3 || tentatives === MAX_TENTATIVES) {
      await ecrireAuVendeur(
        courrielAlerte(frais, tentatives === MAX_TENTATIVES
          ? `Printful refuse toujours la commande (${motif}). Les essais automatiques sont arrêtés.`
          : `Printful refuse la commande (${motif}). De nouveaux essais sont faits toutes les 10 minutes.`),
        frais.adresse?.email
      );
    }
    return { etat: "payee", reessayer: true };
  } finally {
    await lacherVerrou(ref);
  }
}
