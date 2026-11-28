/* ==========================================================================
   Chemin Vert — adresse publique du site, vue depuis une fonction
   ========================================================================== */

/**
 * Origine à utiliser pour les adresses confiées à SumUp (webhook, bouton de
 * retour).
 *
 * En production, c'est SITE_URL si elle est renseignée, sinon le domaine par
 * lequel la requête est arrivée.
 *
 * Sur un déploiement d'aperçu (l'adresse en « xxx--site.netlify.app » que
 * Netlify crée pour chaque pull request), on reste TOUJOURS sur l'aperçu :
 * c'est ce qui permet d'essayer un paiement de bout en bout avant de fusionner.
 * Sans cela, SumUp préviendrait le site en production, qui ne connaît ni la
 * commande ni, tant que rien n'est fusionné, le code pour la traiter.
 */
export function siteOrigin(req) {
  const demande = new URL(req.url);
  const local = demande.hostname === "localhost" || demande.hostname === "127.0.0.1";
  const origine = local ? demande.origin : `https://${demande.host}`;

  if (demande.hostname.includes("--")) return origine; // déploiement d'aperçu

  const fixe = (process.env.SITE_URL || "").trim().replace(/\/+$/, "");
  return /^https:\/\/[^/\s]+$/.test(fixe) ? fixe : origine;
}
