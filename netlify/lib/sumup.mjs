/* ==========================================================================
   Chemin Vert — accès à l'API SumUp (côté SERVEUR uniquement)
   --------------------------------------------------------------------------
   ⚠️  Ce fichier ne doit JAMAIS être importé par le navigateur : il utilise
       la clé secrète SUMUP_API_KEY, disponible seulement côté serveur.

   On utilise le « Hosted Checkout » : le site crée un paiement, SumUp renvoie
   l'adresse d'une page de paiement hébergée chez lui, et le client y saisit
   sa carte. Aucun numéro de carte ne passe par ce site.

   Documentation : https://developer.sumup.com/online-payments/checkouts/hosted-checkout
   ========================================================================== */

const API = "https://api.sumup.com";
const DELAI_MS = 9000;

const cle = () => (process.env.SUMUP_API_KEY || "").trim();

/** true si la clé SumUp est renseignée dans Netlify. */
export const sumupConfigured = () => Boolean(cle());

/** Nature de la clé collée dans Netlify. SumUp en délivre deux : la secrète
 *  (sup_sk_…), seule capable de créer un paiement, et la publique (sup_pk_…),
 *  affichée par défaut dans le tableau de bord et inutilisable ici. Les
 *  confondre est l'erreur la plus probable : autant la nommer clairement. */
export function sumupKeyKind() {
  const k = cle();
  if (!k) return "missing";
  if (k.startsWith("sup_pk_")) return "public";
  return k.startsWith("sup_sk_") ? "secret" : "unknown";
}

/** Appel générique. Lève une erreur enrichie (status, code) si non-2xx. */
async function sumup(chemin, { method = "GET", body } = {}) {
  const res = await fetch(API + chemin, {
    method,
    headers: {
      Authorization: `Bearer ${cle()}`,
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(DELAI_MS)
  });

  let payload = null;
  try { payload = await res.json(); } catch { /* réponse vide */ }

  if (!res.ok) {
    // SumUp a trois formats d'erreur selon l'étage qui répond :
    //   { message, error_code, param }            validation
    //   { error_message, error_code, status_code } refus d'autorisation (403)
    //   { title, detail, status, type }            passerelle (401)
    const err = new Error(
      payload?.message || payload?.error_message || payload?.detail ||
      payload?.title || `SumUp ${res.status}`
    );
    err.status = res.status;
    err.code = payload?.error_code || null;
    err.raison = payload?.error_message || payload?.message || null;
    err.param = payload?.param || null;
    throw err;
  }
  return payload;
}

/* -------------------------------------------------------------------------
   Identifiant marchand
   -------------------------------------------------------------------------
   SumUp l'exige à chaque création de paiement. S'il est renseigné dans
   Netlify (SUMUP_MERCHANT_CODE), on l'utilise tel quel. Sinon on le demande à
   SumUp : une clé rattachée à un seul compte marchand suffit à le retrouver.
   ------------------------------------------------------------------------- */
let marchandRetrouve = null;

/** Comptes marchands auxquels la clé donne accès. */
export async function listMerchantCodes() {
  const r = await sumup("/v0.1/memberships?kind=merchant&limit=25");
  const codes = (r?.items || [])
    .filter(m => (m.type || m.resource?.type) === "merchant" && (m.status || "accepted") === "accepted")
    .map(m => m.resource_id || m.resource?.id)
    .filter(Boolean);
  return [...new Set(codes)];
}

export async function merchantCode() {
  const fixe = (process.env.SUMUP_MERCHANT_CODE || "").trim();
  if (fixe) return fixe;
  if (marchandRetrouve) return marchandRetrouve;

  const codes = await listMerchantCodes();
  if (codes.length !== 1) {
    const err = new Error(codes.length
      ? "plusieurs comptes marchands : renseignez SUMUP_MERCHANT_CODE"
      : "aucun compte marchand trouvé pour cette clé");
    err.status = 503;
    err.code = codes.length ? "MERCHANT_AMBIGUOUS" : "MERCHANT_UNKNOWN";
    throw err;
  }
  return (marchandRetrouve = codes[0]);
}

/** Moyens de paiement en ligne ouverts sur le compte, pour un montant donné.
 *  Une liste vide signifie que SumUp n'a pas activé le paiement en ligne. */
export async function paymentMethods(code, cents = 500, currency = "EUR") {
  const r = await sumup(
    `/v0.1/merchants/${encodeURIComponent(code)}/payment-methods?amount=${cents / 100}&currency=${currency}`
  );
  return (r?.available_payment_methods || []).map(m => m.id).filter(Boolean);
}

/**
 * Crée un paiement avec page hébergée.
 * `cents` est un entier ; SumUp attend un montant en unités (12.34).
 *
 * @returns {Promise<{id:string, url:string}>}
 */
export async function createCheckout({ reference, cents, currency, description, returnUrl, redirectUrl }) {
  const co = await sumup("/v0.1/checkouts", {
    method: "POST",
    body: {
      checkout_reference: reference,
      amount: cents / 100,
      currency,
      merchant_code: await merchantCode(),
      description,
      // Adresse que SumUp appelle (de serveur à serveur) à chaque changement
      // d'état du paiement : c'est notre webhook.
      return_url: returnUrl,
      // Adresse du bouton « retour au site » de la page de succès SumUp.
      redirect_url: redirectUrl,
      hosted_checkout: { enabled: true }
    }
  });

  // On n'envoie un client que vers une page réellement hébergée par SumUp.
  let hote = "";
  try {
    const u = new URL(co?.hosted_checkout_url);
    if (u.protocol === "https:") hote = u.hostname;
  } catch { /* adresse absente ou invalide */ }
  if (!co?.id || !(hote === "sumup.com" || hote.endsWith(".sumup.com"))) {
    const err = new Error("SumUp n'a pas renvoyé de page de paiement hébergée");
    err.status = 502;
    err.code = "HOSTED_CHECKOUT_UNAVAILABLE";
    throw err;
  }
  return { id: co.id, url: co.hosted_checkout_url };
}

/** État réel d'un paiement. C'est la SEULE source de vérité : ni la page de
 *  retour du navigateur, ni le contenu d'un webhook ne prouvent un paiement. */
export const getCheckout = (id) => sumup(`/v0.1/checkouts/${encodeURIComponent(id)}`);

/** Désactive un paiement qui n'a pas encore été réglé. */
export const deactivateCheckout = (id) =>
  sumup(`/v0.1/checkouts/${encodeURIComponent(id)}`, { method: "DELETE" });
