/* ==========================================================================
   POST /api/sumup-webhook
   SumUp appelle cette adresse (de serveur à serveur) quand l'état d'un
   paiement change. Le message ne contient qu'un identifiant :

     { "event_type": "CHECKOUT_STATUS_CHANGED", "id": "<id du paiement>" }

   ⚠️  Ce message n'est PAS signé : n'importe qui peut l'envoyer. Il ne prouve
   donc rien. On s'en sert comme d'un simple signal « va vérifier », et la
   vérification se fait en interrogeant SumUp (voir verifierEtTransmettre).
   Un faux message ne peut, au pire, que déclencher une vérification inutile.

   Réponse : SumUp attend un 2xx au corps vide. Toute autre réponse lui fait
   réessayer après 1 min, 5 min, 20 min puis 2 h, ce qui nous arrange quand
   Printful ou SumUp est momentanément injoignable.
   ========================================================================== */

import { referenceDuCheckout, verifierEtTransmettre } from "../lib/commande.mjs";

const vide = (status) => new Response(null, { status });

export default async (req) => {
  if (req.method !== "POST") return vide(405);

  let body;
  try { body = await req.json(); } catch { body = null; }

  const id = String(body?.id ?? "");
  // SumUp demande d'ignorer en silence les événements inconnus.
  if (body?.event_type !== "CHECKOUT_STATUS_CHANGED" || !/^[A-Za-z0-9-]{8,64}$/.test(id)) {
    return vide(200);
  }

  try {
    // Paiement inconnu de ce site : rien à faire, et inutile de faire réessayer.
    const ref = await referenceDuCheckout(id);
    if (!ref) return vide(200);

    const r = await verifierEtTransmettre(ref, "webhook");
    return vide(r.reessayer ? 500 : 200);
  } catch (err) {
    console.error("sumup-webhook:", err.message);
    return vide(500);
  }
};
