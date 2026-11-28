/* ==========================================================================
   GET /api/shop-check
   La boutique est-elle prête à encaisser ? Une page de contrôle, lisible dans
   un navigateur, qui dit QUEL réglage manque sans jamais montrer un secret.

   Elle ne crée rien et ne modifie rien : elle interroge SumUp et Printful en
   lecture seule, et vérifie que le stockage des commandes répond.

   Réponse type :
     { ready: true,
       sumup:    { key: "ok", merchant: "ok", onlinePayments: "ok" },
       printful: { key: "ok", products: 2, shipping: "ok" },
       storage:  "ok",
       mail:     "ok",        // voir etatCourriel() dans courriel.mjs
       countries: ["FR"], autoConfirm: false }
   ========================================================================== */

import { getStore } from "@netlify/blobs";
import { clientIp, underRateLimit } from "../lib/guard.mjs";
import { getCatalog, shippingRates } from "../lib/printful.mjs";
import { paysAutorises } from "../lib/commande.mjs";
import { sumupKeyKind, listMerchantCodes, merchantCode, paymentMethods } from "../lib/sumup.mjs";
import { etatCourriel } from "../lib/courriel.mjs";

async function controleSumup() {
  const nature = sumupKeyKind();
  if (nature === "missing") return { key: "missing" };
  if (nature === "public") return { key: "public_key" };

  const fixe = (process.env.SUMUP_MERCHANT_CODE || "").trim();
  const r = { key: "ok" };

  // Sans identifiant marchand dans Netlify, on le demande à SumUp.
  if (!fixe) {
    let codes;
    try {
      codes = await listMerchantCodes();
    } catch (err) {
      return { key: err.status === 401 ? "refused" : "unreachable", merchant: "missing" };
    }
    r.merchant = codes.length === 1 ? "ok_auto" : codes.length ? "ambiguous" : "missing";
    if (r.merchant !== "ok_auto") return r;
  }

  // Les moyens de paiement en ligne du compte : cette lecture valide à la fois
  // la clé, l'identifiant marchand et l'activation du paiement en ligne.
  try {
    const moyens = await paymentMethods(await merchantCode());
    r.merchant = r.merchant || "ok";
    r.onlinePayments = moyens.length ? "ok" : "none";
    r.methods = moyens.slice(0, 12);
  } catch (err) {
    if (err.status === 401) return { key: "refused" };
    if (err.status === 403 || err.status === 404) r.merchant = fixe ? "mismatch" : r.merchant;
    r.onlinePayments = err.status === 403 || err.status === 404 ? "refused" : "unknown";
  }
  return r;
}

async function controlePrintful() {
  if (!process.env.PRINTFUL_API_KEY) return { key: "missing" };
  let r;
  try {
    const { products, stale } = await getCatalog();
    r = { key: stale ? "unreachable" : "ok", products: products.length };
    if (r.key !== "ok" || !products.length) return r;

    // Le calcul du port répond-il ? S'il échoue, les commandes passent quand
    // même, au forfait de secours : autant le savoir.
    const variante = products[0].variants[0];
    try {
      const tarifs = await shippingRates({
        recipient: { country_code: paysAutorises()[0] },
        items: [{ variant_id: variante.catalogVariantId, quantity: 1 }],
        currency: variante.currency || "EUR"
      });
      r.shipping = tarifs.length ? "ok" : "none";
    } catch (err) {
      r.shipping = [400, 401, 403, 422].includes(err.status) ? "refused" : "unreachable";
    }
    return r;
  } catch (err) {
    return { key: err.status === 401 || err.status === 403 ? "refused" : "unreachable" };
  }
}

async function controleStockage() {
  try {
    const store = getStore({ name: "chemin-vert-shop", consistency: "strong" });
    const temoin = String(Date.now());
    await store.set("controle", temoin);
    return (await store.get("controle")) === temoin ? "ok" : "stale";
  } catch (err) {
    return err?.name === "BlobsConsistencyError" ? "eventual_only" : "ko";
  }
}

export default async (req) => {
  if (req.method !== "GET") {
    return Response.json({ error: "method_not_allowed" }, { status: 405 });
  }
  if (!(await underRateLimit(`controle:${clientIp(req)}`, { limite: 6, fenetreMs: 5 * 60 * 1000 }))) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }

  const [sumup, printful, storage, mail] = await Promise.all([
    controleSumup(), controlePrintful(), controleStockage(), etatCourriel()
  ]);

  const ready =
    sumup.key === "ok" &&
    String(sumup.merchant || "").startsWith("ok") &&
    sumup.onlinePayments !== "none" && sumup.onlinePayments !== "refused" &&
    printful.key === "ok" && printful.products > 0 &&
    (storage === "ok" || storage === "eventual_only") &&
    // Sans e-mails, ni confirmation de commande ni accusé de réception de
    // rétractation : la boutique encaisserait, mais hors des clous.
    // "unknown" (Brevo n'a pas répondu au contrôle) ne bloque pas.
    (mail === "ok" || mail === "unknown");

  return Response.json(
    {
      ready,
      sumup,
      printful,
      storage,
      mail,
      countries: paysAutorises(),
      autoConfirm: String(process.env.PRINTFUL_AUTO_CONFIRM).toLowerCase() === "true"
    },
    { headers: { "Cache-Control": "no-store" } }
  );
};
