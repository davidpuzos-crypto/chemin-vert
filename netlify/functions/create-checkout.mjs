/* ==========================================================================
   POST /api/create-checkout
   Crée un paiement SumUp (page hébergée) et renvoie son adresse.

   🔒 SÉCURITÉ — le navigateur n'envoie QUE des identifiants de variante, des
   quantités et une adresse. Les PRIX et les FRAIS DE PORT sont recalculés ici,
   depuis Printful : un client qui trafiquerait un montant dans la requête n'a
   aucun effet. Le total recalculé est comparé à celui que le client a vu
   (expectedTotalCents) : s'ils diffèrent, on ne crée rien et on lui montre le
   nouveau montant. Personne ne paie une somme qu'il n'a pas eue sous les yeux.

   Corps attendu :
     { items, address, shippingId, expectedTotalCents, cgv: true, lang? }
   ========================================================================== */

import {
  etablirDevis, nouvelleReference, enregistrerCommande
} from "../lib/commande.mjs";
import { clientIp, underRateLimit } from "../lib/guard.mjs";
import { sumupConfigured, sumupKeyKind, createCheckout, deactivateCheckout } from "../lib/sumup.mjs";
import { siteOrigin } from "../lib/site.mjs";

export default async (req) => {
  if (req.method !== "POST") {
    return Response.json({ error: "method_not_allowed" }, { status: 405 });
  }
  if (!sumupConfigured() || !process.env.PRINTFUL_API_KEY) {
    console.error("create-checkout: SUMUP_API_KEY ou PRINTFUL_API_KEY manquante");
    return Response.json({ error: "shop_not_configured" }, { status: 503 });
  }
  if (sumupKeyKind() === "public") {
    console.error("create-checkout: SUMUP_API_KEY contient la clé PUBLIQUE (sup_pk_…) ; il faut la clé secrète (sup_sk_…)");
    return Response.json({ error: "shop_not_configured", detail: "public_key" }, { status: 503 });
  }
  if (!(await underRateLimit(`paiement:${clientIp(req)}`, { limite: 12, fenetreMs: 10 * 60 * 1000 }))) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }

  let body;
  try { body = await req.json(); } catch { body = null; }

  // L'accord sur les conditions générales de vente fait partie de la commande :
  // sans lui, pas de contrat, donc pas de paiement.
  if (body?.cgv !== true) {
    return Response.json({ error: "cgv_required" }, { status: 400 });
  }

  // --- 1. Tout relire, tout recalculer ------------------------------------
  const d = await etablirDevis(body);
  if (!d.ok) return Response.json(d.corps, { status: d.status });

  // --- 2. Le client paie-t-il bien ce qu'il a vu ? -------------------------
  const livraison = d.options.find(o => o.id === String(body?.shippingId ?? ""));
  const totalCents = livraison ? d.panier.sousTotalCents + livraison.cents : NaN;
  if (!livraison || Number(body?.expectedTotalCents) !== totalCents) {
    return Response.json({ error: "total_changed", quote: d.devis }, { status: 409 });
  }

  // --- 3. Création du paiement chez SumUp ----------------------------------
  const ref = nouvelleReference();
  const origine = siteOrigin(req);

  let paiement;
  try {
    paiement = await createCheckout({
      reference: ref,
      cents: totalCents,
      currency: d.panier.devise,
      description: `Chemin Vert, commande ${ref}`,
      returnUrl: `${origine}/api/sumup-webhook`,
      redirectUrl: `${origine}/merci.html?ref=${ref}`
    });
  } catch (err) {
    console.error("create-checkout: SumUp —", err.status, err.code, err.raison || err.message, err.param || "");
    // Le compte SumUp existe mais n'a pas (encore) le paiement en ligne.
    // `detail` nomme la cause sans rien révéler de secret. Le site ne l'affiche
    // qu'en mode aperçu : c'est ce qui permet de diagnostiquer un réglage
    // manquant sans avoir accès aux journaux de Netlify.
    const brut =
      err.status === 401 ? "unauthorized" :
      err.status === 403 ? (err.raison || "forbidden") :
      String(err.code || "").startsWith("MERCHANT_") ? "merchant_code" :
      err.param ? `invalid_${err.param}` : "unavailable";
    const detail = String(brut).toLowerCase().replace(/[^a-z0-9_.]/g, "_").slice(0, 60);
    return Response.json({ error: "payment_unavailable", detail }, { status: 502 });
  }

  // --- 4. La commande attend son paiement ----------------------------------
  // SumUp ne garde ni le panier ni l'adresse : sans cet enregistrement, un
  // paiement réussi ne pourrait pas devenir une commande. On ne donne donc
  // l'adresse de paiement au client qu'une fois la commande bien enregistrée.
  try {
    await enregistrerCommande({
      v: 1,
      ref,
      checkoutId: paiement.id,
      etat: "attente",
      creeLe: Date.now(),
      devise: d.panier.devise,
      lignes: d.panier.lignes.map(l => ({ id: l.id, q: l.q, cents: l.cents, nom: l.nom })),
      sousTotalCents: d.panier.sousTotalCents,
      livraison: { id: livraison.id, cents: livraison.cents },
      totalCents,
      adresse: d.adresse,
      langue: /^[a-z]{2}$/.test(String(body?.lang || "")) ? body.lang : "fr",
      site: origine // pour les liens de l'e-mail de confirmation
    });
  } catch (err) {
    console.error("create-checkout: enregistrement impossible —", err.message);
    try { await deactivateCheckout(paiement.id); } catch { /* il expirera seul en 30 minutes */ }
    return Response.json({ error: "payment_unavailable", detail: "storage" }, { status: 503 });
  }

  return Response.json(
    { url: paiement.url, reference: ref },
    { headers: { "Cache-Control": "no-store" } }
  );
};
