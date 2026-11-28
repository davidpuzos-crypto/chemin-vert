/* ==========================================================================
   POST /api/shipping-quote
   Calcule ce que le client va payer : sous-total relu dans Printful, et
   frais de port pour SON adresse. Rien n'est créé, rien n'est enregistré.

   Corps attendu :
     { items: [{ variantId, quantity }], address: { name, email, phone?,
       line1, line2?, zip, city, state?, country } }
   ========================================================================== */

import { etablirDevis } from "../lib/commande.mjs";
import { clientIp, underRateLimit } from "../lib/guard.mjs";

export default async (req) => {
  if (req.method !== "POST") {
    return Response.json({ error: "method_not_allowed" }, { status: 405 });
  }
  // Un client corrige volontiers son adresse plusieurs fois : seuil large.
  if (!(await underRateLimit(`devis:${clientIp(req)}`, { limite: 30, fenetreMs: 5 * 60 * 1000 }))) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }

  let body;
  try { body = await req.json(); } catch { body = null; }

  const d = await etablirDevis(body);
  if (!d.ok) return Response.json(d.corps, { status: d.status });

  return Response.json(d.devis, { headers: { "Cache-Control": "no-store" } });
};
