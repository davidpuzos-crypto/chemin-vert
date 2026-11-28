/* ==========================================================================
   Chemin Vert — texte des e-mails
   --------------------------------------------------------------------------
   Chaque fonction renvoie { subject, text, html }. Aucune ne fait d'envoi.

   Les valeurs saisies par un client (nom, adresse, précisions) sont toujours
   échappées avant d'entrer dans le HTML : un nom contenant du code ne doit
   jamais devenir du code dans un message.

   Les messages au client existent en français et en anglais. Les messages au
   vendeur sont en français.
   ========================================================================== */

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const euros = (cents, devise = "EUR", langue = "fr") =>
  new Intl.NumberFormat(langue === "fr" ? "fr-FR" : "en-GB", { style: "currency", currency: devise })
    .format(cents / 100);

/** Date et heure à Paris, écrites en toutes lettres. */
export const dateHeure = (ms, langue = "fr") =>
  new Intl.DateTimeFormat(langue === "fr" ? "fr-FR" : "en-GB", {
    dateStyle: "long", timeStyle: "long", timeZone: "Europe/Paris"
  }).format(new Date(ms));

const VENDEUR = "AS-SADIK, 20 rue des Quatre Frères Peignot, 75015 Paris, France";

/* Gabarit commun : sobre, lisible sans images, sans style distant. */
function page(titre, blocs) {
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f7fff8;font-family:Arial,Helvetica,sans-serif;color:#003322;line-height:1.5">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #c9ecd6;border-radius:12px;padding:28px">
<p style="margin:0 0 4px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#007044">Chemin Vert</p>
<h1 style="margin:0 0 18px;font-size:22px;color:#00482f">${esc(titre)}</h1>
${blocs.join("\n")}
</div></body></html>`;
}
const p = (html) => `<p style="margin:0 0 14px">${html}</p>`;
const lien = (url, texte) => `<a href="${esc(url)}" style="color:#008651">${esc(texte)}</a>`;

function lignesAdresse(a) {
  return [
    a.name, a.line1, a.line2,
    [a.zip, a.city].filter(Boolean).join(" "),
    [a.state, a.country].filter(Boolean).join(", ")
  ].filter(Boolean);
}

/* -------------------------------------------------------------------------
   Confirmation de commande (au client)
   ------------------------------------------------------------------------- */
const TEXTES = {
  fr: {
    sujet: (ref) => `Votre commande ${ref} est confirmée`,
    titre: "Merci pour votre commande",
    intro: (ref) => `Nous avons bien reçu votre paiement. Votre commande ${ref} part en fabrication, puis sera expédiée à l'adresse ci-dessous.`,
    numero: "Numéro de commande",
    articles: "Articles",
    sousTotal: "Sous-total",
    livraison: "Livraison",
    total: "Total payé, TVA incluse",
    adresse: "Adresse de livraison",
    delai: "Chaque article est fabriqué à la demande : comptez en général 2 à 5 jours ouvrés de fabrication, puis le délai du transporteur. La livraison intervient au plus tard 30 jours après le paiement.",
    retractationTitre: "Votre droit de rétractation",
    retractation: "Vous disposez de 14 jours après la réception de votre colis pour renoncer à votre commande, sans avoir à vous justifier. Les frais de renvoi sont à votre charge ; nous vous remboursons la commande et les frais de livraison standard sous 14 jours.",
    retractationLien: "Renoncer au contrat ici",
    retractationAutre: "Vous pouvez aussi nous écrire à contact@cheminvert.org, ou utiliser le modèle de formulaire qui figure à la fin de nos conditions générales de vente.",
    cgv: "Conditions générales de vente",
    garanties: "Vos articles bénéficient de la garantie légale de conformité (2 ans) et de la garantie des vices cachés.",
    contact: "Une question ? Répondez simplement à ce message, en rappelant votre numéro de commande.",
    vendeur: "Vendeur"
  },
  en: {
    sujet: (ref) => `Your order ${ref} is confirmed`,
    titre: "Thank you for your order",
    intro: (ref) => `We have received your payment. Your order ${ref} is now going into production and will then be shipped to the address below.`,
    numero: "Order number",
    articles: "Items",
    sousTotal: "Subtotal",
    livraison: "Shipping",
    total: "Total paid, VAT included",
    adresse: "Delivery address",
    delai: "Each item is made to order: allow 2 to 5 working days of production as a rule, plus the carrier's delivery time. Delivery takes place no later than 30 days after payment.",
    retractationTitre: "Your right of withdrawal",
    retractation: "You have 14 days after receiving your parcel to withdraw from your order, with no need to give a reason. Return costs are yours to pay; we refund the order and standard shipping within 14 days.",
    retractationLien: "Withdraw from contract here",
    retractationAutre: "You can also write to contact@cheminvert.org, or use the model form at the end of our terms and conditions of sale (in French).",
    cgv: "Terms and conditions of sale",
    garanties: "Your items are covered by the legal guarantee of conformity (2 years) and the guarantee against hidden defects.",
    contact: "Any question? Simply reply to this message, quoting your order number.",
    vendeur: "Seller"
  }
};

export function courrielConfirmation(cmd) {
  const langue = cmd.langue === "fr" ? "fr" : "en";
  const T = TEXTES[langue];
  const m = (c) => euros(c, cmd.devise, langue);
  const site = cmd.site || "https://cheminvert.org";
  const adr = lignesAdresse(cmd.adresse);
  const urlRetractation = `${site}/retractation.html?ref=${encodeURIComponent(cmd.ref)}`;
  const urlCgv = `${site}/cgv.html`;

  const text = [
    T.titre, "",
    T.intro(cmd.ref), "",
    `${T.numero} : ${cmd.ref}`, "",
    `${T.articles} :`,
    ...cmd.lignes.map(l => `  ${l.q} x ${l.nom} : ${m(l.cents * l.q)}`),
    `${T.sousTotal} : ${m(cmd.sousTotalCents)}`,
    `${T.livraison} : ${m(cmd.livraison.cents)}`,
    `${T.total} : ${m(cmd.totalCents)}`, "",
    `${T.adresse} :`,
    ...adr.map(l => `  ${l}`), "",
    T.delai, "",
    T.retractationTitre,
    T.retractation,
    `${T.retractationLien} : ${urlRetractation}`,
    T.retractationAutre, "",
    T.garanties,
    `${T.cgv} : ${urlCgv}`, "",
    T.contact, "",
    `${T.vendeur} : ${VENDEUR}`
  ].join("\n");

  const cellule = "padding:6px 0;border-bottom:1px solid #e6f6ec";
  const html = page(T.titre, [
    p(esc(T.intro(cmd.ref))),
    p(`<strong>${esc(T.numero)} :</strong> ${esc(cmd.ref)}`),
    `<table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 16px;font-size:15px">
${cmd.lignes.map(l => `<tr><td style="${cellule}">${l.q} × ${esc(l.nom)}</td><td style="${cellule};text-align:right;white-space:nowrap">${esc(m(l.cents * l.q))}</td></tr>`).join("\n")}
<tr><td style="${cellule}">${esc(T.sousTotal)}</td><td style="${cellule};text-align:right">${esc(m(cmd.sousTotalCents))}</td></tr>
<tr><td style="${cellule}">${esc(T.livraison)}</td><td style="${cellule};text-align:right">${esc(m(cmd.livraison.cents))}</td></tr>
<tr><td style="padding:8px 0"><strong>${esc(T.total)}</strong></td><td style="padding:8px 0;text-align:right"><strong>${esc(m(cmd.totalCents))}</strong></td></tr>
</table>`,
    p(`<strong>${esc(T.adresse)}</strong><br>${adr.map(esc).join("<br>")}`),
    p(esc(T.delai)),
    p(`<strong>${esc(T.retractationTitre)}</strong><br>${esc(T.retractation)}`),
    p(lien(urlRetractation, T.retractationLien)),
    p(esc(T.retractationAutre)),
    p(`${esc(T.garanties)}<br>${lien(urlCgv, T.cgv)}`),
    p(esc(T.contact)),
    `<p style="margin:18px 0 0;font-size:12px;color:#007044">${esc(T.vendeur)} : ${esc(VENDEUR)}</p>`
  ]);

  return { subject: T.sujet(cmd.ref), text, html };
}

/* -------------------------------------------------------------------------
   Nouvelle commande (au vendeur)
   ------------------------------------------------------------------------- */
export function courrielNouvelleCommande(cmd, { brouillon } = {}) {
  const m = (c) => euros(c, cmd.devise);
  const suite = brouillon === false
    ? "Elle a été confirmée automatiquement chez Printful : rien à faire."
    : "Elle attend chez Printful en BROUILLON : ouvrez Printful, vérifiez-la et confirmez-la pour lancer la fabrication.";
  const lignes = [
    `Commande ${cmd.ref}, payée ${m(cmd.totalCents)} (dont ${m(cmd.livraison.cents)} de port).`,
    "",
    ...cmd.lignes.map(l => `  ${l.q} x ${l.nom} : ${m(l.cents * l.q)}`),
    "",
    "Livraison :",
    ...lignesAdresse(cmd.adresse).map(l => `  ${l}`),
    `  ${cmd.adresse.email}${cmd.adresse.phone ? " / " + cmd.adresse.phone : ""}`,
    "",
    suite,
    `Transaction SumUp : ${cmd.transaction || "voir le tableau de bord SumUp"}`,
    `La référence ${cmd.ref} est la même chez SumUp et chez Printful.`
  ];
  return {
    subject: `Nouvelle commande ${cmd.ref} (${m(cmd.totalCents)})`,
    text: lignes.join("\n"),
    html: page(`Nouvelle commande ${cmd.ref}`, lignes.filter(Boolean).map(l => p(esc(l))))
  };
}

/* -------------------------------------------------------------------------
   Alerte (au vendeur) : une commande payée demande un regard humain
   ------------------------------------------------------------------------- */
export function courrielAlerte(cmd, motif) {
  const lignes = [
    `La commande ${cmd.ref} a été PAYÉE (${euros(cmd.totalCents, cmd.devise)}) mais n'est pas partie chez Printful.`,
    `Motif : ${motif}`,
    "",
    "Que faire :",
    "1. Ouvrez Printful et cherchez cette référence. Si la commande y figure, tout va bien.",
    "2. Sinon, vérifiez votre moyen de paiement Printful et que le produit existe toujours.",
    "3. Créez la commande à la main dans Printful, ou remboursez le client depuis SumUp.",
    "",
    "Client :",
    ...(cmd.adresse ? [...lignesAdresse(cmd.adresse), cmd.adresse.email] : ["(coordonnées déjà effacées)"]).map(l => `  ${l}`),
    "",
    ...cmd.lignes.map(l => `  ${l.q} x ${l.nom}`)
  ];
  return {
    subject: `[À TRAITER] Commande ${cmd.ref} payée mais non transmise`,
    text: lignes.join("\n"),
    html: page(`Commande ${cmd.ref} à traiter`, lignes.filter(Boolean).map(l => p(esc(l))))
  };
}

/* -------------------------------------------------------------------------
   Rétractation : accusé de réception (au client) et copie (au vendeur)
   ------------------------------------------------------------------------- */
const RETRACTATION = {
  fr: {
    sujet: (id) => `Accusé de réception de votre rétractation (${id})`,
    titre: "Nous avons bien reçu votre rétractation",
    intro: "Ce message confirme la réception de votre déclaration de rétractation. Conservez-le : il fait foi de la date de votre demande.",
    contenu: "Contenu de votre déclaration",
    nom: "Nom et prénom", commande: "Commande", email: "Adresse e-mail", precisions: "Précisions",
    date: "Date et heure d'envoi", reference: "Référence de la demande",
    suite: "Nous vous écrirons très vite pour vous indiquer l'adresse de retour. Le remboursement intervient au plus tard 14 jours après votre demande ; nous pouvons l'effectuer à la réception des articles ou sur preuve de leur expédition."
  },
  en: {
    sujet: (id) => `Acknowledgement of your withdrawal (${id})`,
    titre: "We have received your withdrawal",
    intro: "This message confirms that we have received your withdrawal statement. Please keep it: it is proof of the date of your request.",
    contenu: "Content of your statement",
    nom: "Full name", commande: "Order", email: "Email address", precisions: "Details",
    date: "Date and time sent", reference: "Request reference",
    suite: "We will write to you shortly with the return address. The refund is made no later than 14 days after your request; we may make it on receipt of the items or on proof that they have been sent."
  }
};

export function courrielAccuseRetractation(d) {
  const langue = d.lang === "fr" ? "fr" : "en";
  const T = RETRACTATION[langue];
  const champs = [
    [T.reference, d.id],
    [T.date, dateHeure(d.at, langue)],
    [T.nom, d.name],
    [T.commande, d.order],
    [T.email, d.email],
    ...(d.details ? [[T.precisions, d.details]] : [])
  ];
  return {
    subject: T.sujet(d.id),
    text: [T.titre, "", T.intro, "", `${T.contenu} :`, ...champs.map(([k, v]) => `  ${k} : ${v}`), "", T.suite, "", VENDEUR].join("\n"),
    html: page(T.titre, [
      p(esc(T.intro)),
      p(`<strong>${esc(T.contenu)}</strong>`),
      ...champs.map(([k, v]) => p(`${esc(k)} : <strong>${esc(v)}</strong>`)),
      p(esc(T.suite)),
      `<p style="margin:18px 0 0;font-size:12px;color:#007044">${esc(VENDEUR)}</p>`
    ])
  };
}

export function courrielRetractationVendeur(d) {
  const lignes = [
    `Un client renonce à sa commande (droit de rétractation de 14 jours).`,
    "",
    `Référence de la demande : ${d.id}`,
    `Reçue le : ${dateHeure(d.at)}`,
    `Nom : ${d.name}`,
    `Commande : ${d.order}`,
    `E-mail : ${d.email}`,
    ...(d.details ? [`Précisions : ${d.details}`] : []),
    "",
    "Que faire :",
    "1. Répondez au client (il suffit de répondre à ce message) pour lui indiquer l'adresse de retour.",
    "2. Remboursez-le depuis SumUp, commande et frais de livraison standard compris, au plus tard 14 jours après sa demande. Vous pouvez attendre le retour des articles ou une preuve d'expédition.",
    d.accuse ? "Un accusé de réception lui a été envoyé automatiquement." : "ATTENTION : l'accusé de réception n'a pas pu lui être envoyé. Confirmez-lui par écrit la réception de sa demande."
  ];
  return {
    subject: `Rétractation reçue : commande ${d.order}`,
    text: lignes.join("\n"),
    html: page("Rétractation reçue", lignes.filter(Boolean).map(l => p(esc(l))))
  };
}
