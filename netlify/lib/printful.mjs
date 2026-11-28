/* ==========================================================================
   Chemin Vert — accès à l'API Printful (côté SERVEUR uniquement)
   --------------------------------------------------------------------------
   ⚠️  Ce fichier ne doit JAMAIS être importé par le navigateur : il utilise
       la clé privée PRINTFUL_API_KEY, disponible seulement côté serveur.

   API v1 (https://api.printful.com) : c'est la seule version qui expose les
   produits synchronisés de la boutique et les `sync_variant_id`.
   ========================================================================== */

import { getStore } from "@netlify/blobs";

const API = "https://api.printful.com";
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
// Une fonction Netlify est coupée au bout de quelques secondes : mieux vaut
// abandonner un appel qui traîne et répondre proprement que subir la coupure.
const DELAI_MS = 9000;

/** Appel générique à l'API Printful. Lève une erreur enrichie si non-2xx. */
export async function pf(path, { method = "GET", body, token } = {}) {
  const key = token || process.env.PRINTFUL_API_KEY;
  if (!key) throw Object.assign(new Error("PRINTFUL_API_KEY manquante"), { status: 500 });

  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json"
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(DELAI_MS)
  });

  let payload = {};
  try { payload = await res.json(); } catch { /* réponse vide */ }

  if (!res.ok) {
    // `result` peut être une chaîne explicative comme un objet : on ne garde
    // une chaîne que si c'en est une, sinon le message devient « [object Object] ».
    const detail =
      payload?.error?.message ||
      (typeof payload?.result === "string" ? payload.result : null) ||
      `Printful ${res.status}`;
    const err = new Error(detail);
    err.status = res.status;
    err.printfulCode = payload?.error?.reason || payload?.code;
    err.payload = payload;
    throw err;
  }
  return payload.result;
}

/** Récupère le catalogue complet (produits + variantes) depuis Printful. */
export async function fetchCatalog() {
  const list = await pf("/store/products");
  const products = [];

  for (const p of list) {
    if (p.is_ignored) continue;
    const detail = await pf(`/store/products/${p.id}`);
    const sp = detail.sync_product || {};

    const variants = (detail.sync_variants || [])
      .filter(v => !v.is_ignored && v.availability_status === "active")
      .map(v => ({
        id: String(v.id),                       // sync_variant_id
        // Identifiant catalogue : c'est celui qu'attend /shipping/rates,
        // qui ne connaît pas les variantes synchronisées.
        catalogVariantId: v.variant_id,
        name: v.name,
        // "chemin vert / 3″×3″" -> "3″×3″"
        size: v.size || (v.name.includes(" / ") ? v.name.split(" / ").pop() : v.name),
        price: v.retail_price,                   // chaîne, ex. "3.00"
        currency: v.currency || "EUR",
        image:
          (v.files || []).find(f => f.type === "preview")?.preview_url ||
          sp.thumbnail_url ||
          null
      }));

    if (variants.length) {
      products.push({
        id: String(p.id),
        name: sp.name || p.name,
        thumbnail: sp.thumbnail_url || null,
        variants
      });
    }
  }
  return products;
}

/* -------------------------------------------------------------------------
   Cache du catalogue (Netlify Blobs)
   Évite de saturer le quota Printful (120 requêtes / 60 s) et permet de
   continuer à afficher la boutique si Printful est momentanément indisponible.
   ------------------------------------------------------------------------- */
function blobStore() {
  try { return getStore("chemin-vert-shop"); } catch { return null; }
}

export async function getCatalog({ force = false } = {}) {
  const store = blobStore();
  // Les Blobs survivent aux déploiements : on marque le cache avec l'identifiant
  // du déploiement pour qu'un redéploiement Netlify force bien un rafraîchissement
  // immédiat du catalogue (« Trigger deploy » = bouton d'actualisation manuelle).
  const deploy = process.env.DEPLOY_ID || "local";
  let cached = null;

  if (store) {
    try { cached = await store.get("catalog", { type: "json" }); } catch { /* ignore */ }
    const fresh =
      !force &&
      cached &&
      cached.deploy === deploy &&
      Date.now() - cached.fetchedAt < CACHE_TTL_MS;
    if (fresh) return { products: cached.products, stale: false };
  }

  try {
    const products = await fetchCatalog();
    if (store) {
      try { await store.setJSON("catalog", { fetchedAt: Date.now(), deploy, products }); } catch { /* ignore */ }
    }
    return { products, stale: false };
  } catch (err) {
    // Printful KO : on sert la dernière version connue — même issue d'un
    // déploiement précédent — plutôt qu'une boutique vide.
    if (cached?.products?.length) return { products: cached.products, stale: true };
    throw err;
  }
}

/**
 * Frais de port réels calculés par Printful pour un panier et une adresse.
 *
 * Printful documente que ces tarifs doivent être demandés juste avant la
 * commande : ils dépendent du contenu du panier et peuvent changer d'une heure
 * à l'autre. On ne les met donc jamais en cache.
 *
 * Seul le pays est obligatoire, mais Printful précise que le code postal et
 * la ville donnent un tarif plus juste : on transmet donc l'adresse saisie.
 *
 * @param {{recipient: object, items: Array<{variant_id:number, quantity:number}>, currency?: string}} p
 * @returns {Promise<Array<{id:string, name:string, cents:number, minDays?:number, maxDays?:number}>>}
 */
export async function shippingRates({ recipient, items, currency = "EUR" }) {
  const result = await pf("/shipping/rates", {
    method: "POST",
    body: { recipient, items, currency }
  });

  return (result || [])
    .map(r => ({
      id: String(r.id || ""),
      name: String(r.name || ""),
      cents: Math.round(parseFloat(r.rate) * 100),
      minDays: Number.isFinite(r.minDeliveryDays) ? r.minDeliveryDays : undefined,
      maxDays: Number.isFinite(r.maxDeliveryDays) ? r.maxDeliveryDays : undefined
    }))
    .filter(r => r.id && Number.isFinite(r.cents) && r.cents >= 0);
}

/** Table { sync_variant_id -> variante } pour valider les paniers côté serveur. */
export function indexVariants(products) {
  const map = new Map();
  for (const p of products) {
    for (const v of p.variants) map.set(v.id, { ...v, productName: p.name });
  }
  return map;
}

/** Pays pour lesquels Printful exige un code d'État ou de province. */
export const PAYS_AVEC_ETAT = ["US", "CA", "AU"];

/**
 * Construit le destinataire Printful depuis l'adresse validée par le site
 * (voir lireAdresse dans commande.mjs).
 * `state_code` n'est envoyé QUE pour les pays qui l'exigent : l'envoyer
 * (même vide) pour la France met la commande en attente chez Printful.
 */
export function buildRecipient(a) {
  const r = {
    name: a.name,
    address1: a.line1,
    city: a.city,
    country_code: a.country,
    zip: a.zip
  };
  if (a.line2) r.address2 = a.line2;
  if (a.email) r.email = a.email;
  if (a.phone) r.phone = a.phone;
  if (PAYS_AVEC_ETAT.includes(a.country) && a.state) r.state_code = a.state;
  return r;
}
