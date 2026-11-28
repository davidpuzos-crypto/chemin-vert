/* ==========================================================================
   GET /api/order-status?ref=CV-XXXXXXXXXX
   Où en est cette commande ? Appelée par la page de retour après paiement.

   Elle ne se contente pas de lire : elle interroge SumUp et, si le paiement
   est confirmé, transmet la commande à Printful. La page de retour sert donc
   aussi de filet de sécurité si le webhook de SumUp tardait.

   Ne renvoie AUCUNE donnée personnelle : un état, et rien d'autre. Connaître
   une référence ne donne accès ni au nom, ni à l'adresse, ni au contenu.
   ========================================================================== */

import { REF_RE, verifierEtTransmettre } from "../lib/commande.mjs";
import { clientIp, underRateLimit } from "../lib/guard.mjs";
import { sumupConfigured } from "../lib/sumup.mjs";

const ETATS = {
  inconnue: "unknown",
  attente: "pending",
  echec: "failed",
  expiree: "expired",
  payee: "paid",
  // Encaissée mais mise de côté pour vérification : pour le client, c'est payé.
  anomalie: "paid"
};

const repondre = (corps, status = 200) =>
  Response.json(corps, { status, headers: { "Cache-Control": "no-store" } });

export default async (req) => {
  if (req.method !== "GET") return repondre({ error: "method_not_allowed" }, 405);

  const ref = String(new URL(req.url).searchParams.get("ref") || "").trim().toUpperCase();
  if (!REF_RE.test(ref)) return repondre({ status: "unknown" }, 400);

  if (!(await underRateLimit(`suivi:${clientIp(req)}`, { limite: 60, fenetreMs: 5 * 60 * 1000 }))) {
    return repondre({ error: "rate_limited" }, 429);
  }
  if (!sumupConfigured()) return repondre({ error: "shop_not_configured" }, 503);

  try {
    const r = await verifierEtTransmettre(ref, "retour");
    return repondre({ status: ETATS[r.etat] || "pending", reference: ref });
  } catch (err) {
    console.error("order-status:", err.message);
    return repondre({ status: "pending", reference: ref });
  }
};
