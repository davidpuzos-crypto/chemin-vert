/* ==========================================================================
   Chemin Vert — envoi d'e-mails (côté SERVEUR uniquement)
   --------------------------------------------------------------------------
   Le site n'a pas de boîte d'envoi : il confie ses messages à Brevo, un
   service français d'e-mails transactionnels, par son API.

   Trois messages partent d'ici :
     · la confirmation de commande au client (obligatoire : le client doit
       recevoir, sur un support qu'il peut conserver, le détail de son achat
       et les conditions de rétractation) ;
     · l'accusé de réception d'une rétractation en ligne (obligatoire depuis
       le 19 juin 2026) ;
     · les messages au vendeur : nouvelle commande, rétractation, alerte.

   Sans la variable BREVO_API_KEY, aucun message ne part. Les fonctions qui
   s'en servent le prévoient : une commande payée est transmise à Printful
   quoi qu'il arrive, l'e-mail ne la bloque jamais.

   Documentation : https://developers.brevo.com/reference/sendtransacemail
   ========================================================================== */

const API = "https://api.brevo.com/v3/smtp/email";
const DELAI_MS = 9000;

const cle = () => (process.env.BREVO_API_KEY || "").trim();

/** true si le service d'envoi est configuré dans Netlify. */
export const mailConfigured = () => Boolean(cle());

/** Adresse d'expédition : elle doit être validée dans Brevo. */
export const expediteur = () => (process.env.MAIL_FROM || "contact@cheminvert.org").trim();

/** Adresse qui reçoit les messages destinés au vendeur. */
export const boiteVendeur = () => (process.env.MAIL_ADMIN || expediteur()).trim();

/**
 * Envoie un message. Lève une erreur si l'envoi échoue : c'est à l'appelant
 * de décider si cet échec est grave.
 */
export async function envoyer({ to, toName, subject, text, html, replyTo }) {
  if (!mailConfigured()) {
    const err = new Error("BREVO_API_KEY manquante");
    err.code = "MAIL_NOT_CONFIGURED";
    throw err;
  }

  const res = await fetch(API, {
    method: "POST",
    headers: {
      "api-key": cle(),
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify({
      sender: { name: "Chemin Vert", email: expediteur() },
      to: [{ email: to, ...(toName ? { name: toName } : {}) }],
      replyTo: { email: replyTo || boiteVendeur() },
      subject,
      textContent: text,
      htmlContent: html
    }),
    signal: AbortSignal.timeout(DELAI_MS)
  });

  if (!res.ok) {
    let detail = "";
    try { const p = await res.json(); detail = p?.message || p?.code || ""; } catch { /* réponse vide */ }
    const err = new Error(`Brevo ${res.status} ${detail}`.trim());
    err.status = res.status;
    throw err;
  }
  return true;
}

/**
 * Le service d'envoi est-il réellement utilisable ? Sert à la page de contrôle.
 * Une clé présente ne suffit pas : Brevo refuse tout message dont l'adresse
 * d'expédition n'a pas été validée.
 *
 * @returns {Promise<"ok"|"missing"|"refused"|"sender_not_validated"|"sender_unknown"|"unknown">}
 */
export async function etatCourriel() {
  if (!mailConfigured()) return "missing";
  try {
    const res = await fetch("https://api.brevo.com/v3/senders", {
      headers: { "api-key": cle(), Accept: "application/json" },
      signal: AbortSignal.timeout(DELAI_MS)
    });
    if (res.status === 401 || res.status === 403) return "refused";
    if (!res.ok) return "unknown";
    const { senders = [] } = await res.json();
    const moi = senders.find(x => String(x.email || "").toLowerCase() === expediteur().toLowerCase());
    if (!moi) return "sender_unknown";
    return moi.active === false ? "sender_not_validated" : "ok";
  } catch {
    return "unknown";
  }
}

