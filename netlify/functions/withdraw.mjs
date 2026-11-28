/* ==========================================================================
   POST /api/withdraw
   Reçoit une déclaration de rétractation saisie sur retractation.html.

   C'est la « fonctionnalité de rétractation » que la loi impose à tout site
   de vente en ligne depuis le 19 juin 2026. Elle doit rester simple : un
   nom, de quoi retrouver la commande, une adresse e-mail, une confirmation.
   Aucune justification n'est demandée, aucune vérification ne peut servir de
   prétexte à un refus : la déclaration est enregistrée telle qu'elle arrive.

   Corps attendu : { name, order, email, details?, lang? }
   Réponse :
     { status: "sent",     id, at }   accusé de réception envoyé par e-mail
     { status: "recorded", id, at }   enregistrée, mais l'e-mail n'est pas
                                      parti : la page propose alors au client
                                      d'écrire lui-même au vendeur.
   ========================================================================== */

import { clientIp, underRateLimit } from "../lib/guard.mjs";
import { lireDeclaration, recevoirDeclaration } from "../lib/retractation.mjs";

const repondre = (corps, status = 200) =>
  Response.json(corps, { status, headers: { "Cache-Control": "no-store" } });

export default async (req) => {
  if (req.method !== "POST") return repondre({ error: "method_not_allowed" }, 405);

  if (!(await underRateLimit(`retractation:${clientIp(req)}`, { limite: 6, fenetreMs: 10 * 60 * 1000 }))) {
    return repondre({ error: "rate_limited" }, 429);
  }

  let body;
  try { body = await req.json(); } catch { body = null; }

  const lu = lireDeclaration(body);
  if (!lu.ok) return repondre({ error: "invalid", fields: lu.fields }, 400);

  const { enregistree, declaration: d } = await recevoirDeclaration(lu.declaration);

  // Ni enregistrée, ni envoyée : rien ne prouve que la demande est arrivée.
  // On le dit franchement, pour que le client utilise un autre moyen.
  if (!enregistree && !d.accuse && !d.avis) return repondre({ error: "unavailable" }, 503);

  return repondre({ status: d.accuse ? "sent" : "recorded", id: d.id, at: d.at });
};
