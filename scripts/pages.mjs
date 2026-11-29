#!/usr/bin/env node
/* ==========================================================================
   Chemin Vert — préparation des pages
   --------------------------------------------------------------------------
   Ce script écrit dans le HTML ce que le navigateur devait jusqu'ici
   reconstruire à chaque visite :

     - le texte de chaque page, dans chacune des sept langues ;
     - l'en-tête, le pied de page et la liste des quinze valeurs ;
     - tout ce que lisent Google et les réseaux sociaux : titre, description,
       adresse de référence, traductions (hreflang), aperçu de partage,
       données structurées ;
     - le plan du site (sitemap.xml).

   UNE ADRESSE PAR LANGUE
     accueil.html        français (les adresses d'origine ne changent pas)
     en/accueil.html     anglais
     es/ it/ de/ tr/ ar/ …

   LES FICHIERS À LA RACINE SONT À LA FOIS LE MODÈLE ET LA VERSION FRANÇAISE.
   On y modifie la structure d'une page (accueil.html, charte.html…). Les
   dossiers de langue, eux, sont entièrement réécrits à chaque passage : ne
   jamais les modifier à la main.

   LES TEXTES RESTENT DANS js/i18n.js. Après en avoir modifié un :

       node scripts/pages.mjs

   Sur Netlify, ce script tourne tout seul à chaque mise en ligne
   (netlify.toml) : le site publié est donc toujours à jour, même si l'on a
   oublié de le lancer.

       node scripts/pages.mjs --check    signale les fichiers qui ne sont plus à jour
       node scripts/pages.mjs --deploy   ne fait jamais échouer une mise en ligne

   Pour savoir si la préparation s'est bien passée lors de la dernière mise en
   ligne, ouvrez https://cheminvert.org/assets/pages-etat.txt : ce petit
   fichier, écrit à chaque mise en ligne, le dit en une ligne.

   Aucune dépendance : Node 18 ou plus récent suffit.
   ========================================================================== */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://cheminvert.org";
const DEFAUT = "fr";                       // la langue des adresses sans dossier
const MODE = process.argv.includes("--check") ? "check"
           : process.argv.includes("--deploy") ? "deploy" : "write";

/* --------------------------------------------------------------------------
   Titres et descriptions lus par Google et les réseaux sociaux
   --------------------------------------------------------------------------
   En français, ce sont des textes écrits pour cet usage (colonne « fr »).
   Dans les autres langues, ils reprennent des textes déjà traduits dans
   js/i18n.js : rien n'est inventé ici.

     titre       : (textes, marque) => titre de l'onglet et des résultats
     partage     : (textes, marque) => titre de l'aperçu de partage, s'il diffère
     description : clé de js/i18n.js
     fil         : clé du nom de la page dans le fil d'Ariane (données structurées)
     indexable   : false pour une page de service, absente du plan du site
   -------------------------------------------------------------------------- */
const PAGES = [
  {
    fichier: "accueil.html",
    titre: t => t["meta.title"],
    partage: (t, marque) => `${marque} — ${t["hero.title"]}`,
    description: "meta.desc",
    fr: {
      description: "Une charte de quinze valeurs humaines universelles, que chacun peut signer d'une simple adresse e-mail. Un compteur public, sept langues, aucune publicité."
    }
  },
  {
    fichier: "charte.html",
    titre: (t, marque) => `${t["nav.charter"]} — ${marque}`,
    description: "charter.intro",
    fil: "nav.charter",
    fr: {
      titrePartage: "La charte du Chemin Vert",
      description: "Quinze valeurs humaines universelles : légalité et éthique, amour, respect et fraternité. À lire, à télécharger en PDF, à afficher et à partager librement."
    }
  },
  {
    fichier: "adherer.html",
    titre: (t, marque) => `${t["hero.cta_sign"]} — ${marque}`,
    description: "join.text",
    fil: "nav.join",
    fr: {
      titrePartage: "Signez la charte du Chemin Vert",
      description: "Affichez votre adhésion aux valeurs du Chemin Vert. Une adresse e-mail suffit, rien d'autre n'est demandé, et vous pouvez vous retirer à tout moment."
    }
  },
  {
    fichier: "boutique.html",
    titre: (t, marque) => `${t["nav.shop"]} — ${marque}`,
    description: "shop.text",
    fil: "nav.shop",
    fr: {
      titrePartage: "La boutique du Chemin Vert",
      description: "Autocollants, badges et objets pour afficher votre engagement. Impression à la demande, aucun stock, aucun gaspillage."
    }
  },
  {
    fichier: "merci.html",
    indexable: false,                      // page de retour après paiement
    titre: (t, marque) => `${t["nav.shop"]} — ${marque}`,
    description: "shop.text",
    fr: {
      description: "Suivi de votre commande dans la boutique du Chemin Vert."
    }
  },
  {
    fichier: "cgv.html",
    titre: (t, marque) => `${t["legal.cgv"]} — ${marque}`,
    description: "cgv.sum_1",
    fil: "legal.cgv",
    fr: {
      description: "Conditions générales de vente de la boutique du Chemin Vert : prix, livraison, droit de rétractation de 14 jours, garanties légales.",
      descriptionPartage: "Prix, livraison, droit de rétractation de 14 jours et garanties légales de la boutique du Chemin Vert."
    }
  },
  {
    fichier: "retractation.html",
    titre: (t, marque) => `${t["wd.title"]} — ${marque}`,
    description: "wd.intro",
    fil: "wd.title",
    fr: {
      description: "Renoncer à une commande passée dans la boutique du Chemin Vert : droit de rétractation de 14 jours, en ligne, avec accusé de réception."
    }
  },
  {
    fichier: "mentions-legales.html",
    titre: (t, marque) => `${t["legal.mentions"]} — ${marque}`,
    description: "legal.fr_only",
    fil: "legal.mentions",
    fr: {
      description: "Éditeur, hébergement, propriété intellectuelle et informations légales du site cheminvert.org."
    }
  },
  {
    fichier: "confidentialite.html",
    titre: (t, marque) => `${t["legal.privacy"]} — ${marque}`,
    description: "priv.sum_1",
    fil: "legal.privacy",
    fr: {
      description: "Quelles données sont collectées lors de la signature, pourquoi, pendant combien de temps, et comment exercer vos droits."
    }
  }
];

/* La pré-page (la fleur) : une seule adresse pour toutes les langues. C'est
   elle que les moteurs proposent quand aucune langue ne correspond
   (hreflang « x-default »). Son contenu reste écrit à la main dans
   index.html ; seul son en-tête est tenu à jour ici. */
const FLEUR = {
  fichier: "index.html",
  fleur: true,
  titre: t => t["meta.title"],
  description: "meta.desc",
  fr: {
    description: "Une charte de valeurs universelles que chacun peut signer. Rejoignez un mouvement qui refuse l'injustice et la violence, en sept langues."
  }
};

/* Présentation du mouvement dans les données structurées, en français. */
const ORGANISATION_FR =
  "Un mouvement humaniste réuni autour d'une charte de quinze valeurs universelles : légalité et éthique, amour, respect et fraternité.";
const SITE_FR = "Une charte de quinze valeurs humaines universelles, que chacun peut signer.";

/* Langue et pays annoncés aux réseaux sociaux (Open Graph). */
const LOCALES = { fr: "fr_FR", en: "en_GB", es: "es_ES", it: "it_IT", de: "de_DE", tr: "tr_TR", ar: "ar_AR" };

/* Polices dont la page a besoin dès la première image : le navigateur les
   demande tout de suite, sans attendre d'avoir lu la feuille de style. */
const POLICES = {
  latin: ["fraunces-latin.woff2", "jost-latin.woff2"],
  ar: ["tajawal-500-arabic.woff2", "tajawal-400-arabic.woff2"]
};

/* ==========================================================================
   Lecture des textes et des gabarits du site
   ========================================================================== */

const lire = f => fs.readFileSync(path.join(RACINE, f), "utf8");
const existe = f => fs.existsSync(path.join(RACINE, f));

/* config.js, js/i18n.js, js/art.js et js/layout.js sont des scripts de
   navigateur. On les exécute tels quels, dans un bac à sable : les pages
   préparées ici sortent ainsi du même code que celui du site. */
function chargerLeSite() {
  const bac = vm.createContext({ window: {}, console });
  for (const f of ["config.js", "js/i18n.js", "js/art.js", "js/layout.js"]) {
    vm.runInContext(lire(f), bac, { filename: f });
  }
  return vm.runInContext("({ I18N, Layout, config: window.CHEMIN_VERT_CONFIG || {} })", bac);
}

/* ==========================================================================
   Petits outils HTML
   ========================================================================== */

const texte = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const attribut = s => texte(s).replace(/"/g, "&quot;");

/* Commentaires et scripts sont mis de côté pendant les remplacements : une
   balise citée dans un commentaire ne doit pas être prise pour une vraie. */
function masquer(html) {
  const coffre = [];
  const masque = html.replace(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi, m => {
    coffre.push(m);
    return `\u0000${coffre.length - 1}\u0000`;
  });
  return { masque, rendre: s => s.replace(/\u0000(\d+)\u0000/g, (_, i) => coffre[Number(i)]) };
}

/* Position de la balise fermante qui correspond à une balise ouvrante. */
function fermeture(html, balise, depuis) {
  const re = new RegExp(`<(/?)${balise}\\b[^>]*>`, "gi");
  re.lastIndex = depuis;
  let profondeur = 1, m;
  while ((m = re.exec(html))) {
    if (m[1]) { if (--profondeur === 0) return m.index; }
    else if (!m[0].endsWith("/>")) profondeur++;
  }
  throw new Error(`balise <${balise}> jamais refermée`);
}

/* Pour chaque élément dont la balise ouvrante correspond à `re` (son premier
   groupe est le nom de la balise) : `fn(ouvrante, contenu, m)` renvoie
   { ouvrante, contenu } pour le réécrire, ou rien pour le laisser. */
function chaqueElement(html, re, fn) {
  let sortie = "", pos = 0, m;
  re.lastIndex = 0;
  while ((m = re.exec(html))) {
    const debut = m.index + m[0].length;
    const fin = fermeture(html, m[1], debut);
    const r = fn(m[0], html.slice(debut, fin), m) || {};
    sortie += html.slice(pos, m.index) + (r.ouvrante ?? m[0]) + (r.contenu ?? html.slice(debut, fin));
    pos = fin;
    re.lastIndex = fin;
  }
  return sortie + html.slice(pos);
}

/* Pose ou remplace un attribut dans une balise ouvrante. */
function poser(ouvrante, nom, valeur) {
  const re = new RegExp(`\\s${nom}(?:="[^"]*")?(?=[\\s/>])`);
  const neuf = ` ${nom}="${attribut(valeur)}"`;
  if (re.test(ouvrante)) return ouvrante.replace(re, () => neuf);
  return ouvrante.replace(/\s*\/?>$/, fin => neuf + fin.trimStart());
}

/* Ajoute une classe à une balise ouvrante. */
function classe(ouvrante, nom) {
  const m = ouvrante.match(/\sclass="([^"]*)"/);
  if (!m) return ouvrante.replace(/^<(\w+)/, `<$1 class="${nom}"`);
  if (m[1].split(/\s+/).includes(nom)) return ouvrante;
  return ouvrante.replace(m[0], ` class="${nom} ${m[1]}"`);
}

/* ==========================================================================
   Adresses
   ========================================================================== */

const dossier = lang => (lang === DEFAUT ? "" : `${lang}/`);
const adresse = (page, lang) => (page.fleur ? `${SITE}/` : `${SITE}/${dossier(lang)}${page.fichier}`);

/* Chemin relatif d'une langue vers la même page dans une autre. */
function versLangue(page, de, vers) {
  const monter = de === DEFAUT ? "" : "../";
  return monter + dossier(vers) + page.fichier;
}

/* ==========================================================================
   L'en-tête <head> d'une page
   ========================================================================== */

function construire(site) {
  const { I18N, Layout, config } = site;
  const LANGUES = Object.keys(I18N.languages);
  const ACCUEIL = PAGES[0];
  const boutique = config.SHOP_ENABLED !== false;
  const logo = existe("assets/logo.png");
  const annee = new Date().getFullYear();

  const marqueDe = lang => I18N.t[lang]["meta.title"].split(" — ")[0];

  /* Image de partage : une par langue quand elle existe. */
  const image = lang => {
    for (const f of [`assets/partage/chemin-vert-${lang}.jpg`, `assets/partage/chemin-vert-${DEFAUT}.jpg`]) {
      if (existe(f)) return { url: `${SITE}/${f}`, type: "image/jpeg" };
    }
    return { url: `${SITE}/assets/og-image.png`, type: "image/png" };
  };

  function referencement(page, lang) {
    const t = I18N.t[lang];
    const marque = marqueDe(lang);
    const propre = (lang === DEFAUT && page.fr) || {};
    const titre = propre.titre || page.titre(t, marque);
    const description = propre.description || t[page.description];
    return {
      titre,
      description,
      titrePartage: propre.titrePartage || (page.partage ? page.partage(t, marque) : titre),
      descriptionPartage: propre.descriptionPartage || description,
      legende: `${marque} — ${t["hero.title"]}`
    };
  }

  /* Les traductions d'une page, telles que les moteurs les attendent. La
     fleur est la page proposée quand aucune langue ne correspond ; pour les
     autres pages, c'est la version française. */
  function traductions(page) {
    const cible = page.fleur ? ACCUEIL : page;
    const liste = LANGUES.map(l => [l, adresse(cible, l)]);
    const parDefaut = page.fleur || page === ACCUEIL ? `${SITE}/` : adresse(page, DEFAUT);
    return [...liste, ["x-default", parDefaut]];
  }

  function donneesStructurees(page, lang, seo, url, img) {
    const t = I18N.t[lang];
    const organisation = {
      "@type": "Organization",
      "@id": `${SITE}/#org`,
      name: "Chemin Vert",
      alternateName: ["Mouvement Chemin Vert", marqueDe("ar")],
      url: `${SITE}/`,
      logo: existe("assets/icones/icone-512.png")
        ? { "@type": "ImageObject", url: `${SITE}/assets/icones/icone-512.png`, width: 512, height: 512 }
        : img.url,
      image: img.url,
      email: "contact@cheminvert.org",
      description: lang === DEFAUT ? ORGANISATION_FR : t["meta.desc"]
    };
    const siteWeb = {
      "@type": "WebSite",
      "@id": `${SITE}/#site`,
      url: `${SITE}/`,
      name: "Chemin Vert",
      description: lang === DEFAUT ? SITE_FR : t["meta.desc"],
      inLanguage: LANGUES,
      publisher: { "@id": `${SITE}/#org` }
    };
    const pageWeb = {
      "@type": "WebPage",
      "@id": `${url}#page`,
      url,
      name: seo.titre,
      description: seo.description,
      inLanguage: page.fleur ? LANGUES : lang,
      isPartOf: { "@id": `${SITE}/#site` },
      about: { "@id": `${SITE}/#org` },
      primaryImageOfPage: { "@type": "ImageObject", url: img.url, width: 1200, height: 630 }
    };
    const graphe = [siteWeb, organisation, pageWeb];
    if (page.fil) {
      pageWeb.breadcrumb = { "@id": `${url}#fil` };
      graphe.push({
        "@type": "BreadcrumbList",
        "@id": `${url}#fil`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: t["nav.home"], item: adresse(ACCUEIL, lang) },
          { "@type": "ListItem", position: 2, name: t[page.fil], item: url }
        ]
      });
    }
    return JSON.stringify({ "@context": "https://schema.org", "@graph": graphe }).replace(/</g, "\\u003c");
  }

  function enTete(page, lang) {
    const racine = page.fleur || lang === DEFAUT ? "" : "../";
    const seo = referencement(page, lang);
    const url = adresse(page, lang);
    const img = image(lang);
    const indexable = page.indexable !== false;
    const polices = POLICES[lang] || POLICES.latin;
    const l = [];

    l.push(`<meta charset="UTF-8" />`);
    l.push(`<meta name="viewport" content="width=device-width, initial-scale=1.0" />`);
    l.push(`<title>${texte(seo.titre)}</title>`);
    l.push(`<meta name="description" content="${attribut(seo.description)}" />`);
    l.push(indexable
      ? `<meta name="robots" content="max-image-preview:large" />`
      : `<meta name="robots" content="noindex, follow" />`);
    l.push(`<meta name="theme-color" content="#14713c" />`);

    l.push(`<!-- Icônes : onglet du navigateur, résultats de recherche, écran d'accueil du téléphone -->`);
    if (existe("favicon.ico")) l.push(`<link rel="icon" href="${racine}favicon.ico" sizes="48x48" />`);
    if (existe("favicon.svg")) l.push(`<link rel="icon" href="${racine}favicon.svg" type="image/svg+xml" />`);
    if (existe("apple-touch-icon.png")) l.push(`<link rel="apple-touch-icon" href="${racine}apple-touch-icon.png" />`);
    if (existe("site.webmanifest")) l.push(`<link rel="manifest" href="${racine}site.webmanifest" />`);

    for (const f of polices) {
      if (existe(`assets/fonts/${f}`)) {
        l.push(`<link rel="preload" href="${racine}assets/fonts/${f}" as="font" type="font/woff2" crossorigin />`);
      }
    }

    // Le compteur de signatures est lu dans Firestore : la connexion s'ouvre
    // pendant que la page se dessine, le chiffre arrive plus tôt.
    if (!page.fleur) l.push(`<link rel="preconnect" href="https://firestore.googleapis.com" crossorigin />`);

    l.push(`<!-- Adresse de référence de cette page, et la même page dans chaque langue -->`);
    l.push(`<link rel="canonical" href="${url}" />`);
    for (const [code, href] of traductions(page)) {
      l.push(`<link rel="alternate" hreflang="${code}" href="${href}" />`);
    }

    l.push(`<!-- Aperçu affiché quand la page est partagée (Facebook, WhatsApp, LinkedIn, X…) -->`);
    l.push(`<meta property="og:type" content="website" />`);
    l.push(`<meta property="og:site_name" content="Chemin Vert" />`);
    // Une adresse = une langue : pas de « og:locale:alternate », qui annoncerait
    // au contraire que cette même adresse existe dans d'autres langues.
    l.push(`<meta property="og:locale" content="${LOCALES[lang]}" />`);
    l.push(`<meta property="og:url" content="${url}" />`);
    l.push(`<meta property="og:title" content="${attribut(seo.titrePartage)}" />`);
    l.push(`<meta property="og:description" content="${attribut(seo.descriptionPartage)}" />`);
    l.push(`<meta property="og:image" content="${img.url}" />`);
    l.push(`<meta property="og:image:type" content="${img.type}" />`);
    l.push(`<meta property="og:image:width" content="1200" />`);
    l.push(`<meta property="og:image:height" content="630" />`);
    l.push(`<meta property="og:image:alt" content="${attribut(seo.legende)}" />`);
    l.push(`<meta name="twitter:card" content="summary_large_image" />`);
    l.push(`<meta name="twitter:title" content="${attribut(seo.titrePartage)}" />`);
    l.push(`<meta name="twitter:description" content="${attribut(seo.descriptionPartage)}" />`);
    l.push(`<meta name="twitter:image" content="${img.url}" />`);
    l.push(`<meta name="twitter:image:alt" content="${attribut(seo.legende)}" />`);

    l.push(`<!-- Données structurées : décrivent le site et la page aux moteurs de recherche.
       Ce n'est pas du script exécutable, la politique de sécurité le laisse passer. -->`);
    l.push(`<script type="application/ld+json">${donneesStructurees(page, lang, seo, url, img)}</script>`);

    // Un visiteur qui a choisi une autre langue est conduit vers elle (pages
    // en français uniquement, voir js/lang.js). « async » : le script part en
    // même temps que la feuille de style et s'exécute dès son arrivée, donc
    // avant l'affichage en pratique, mais sans jamais le retenir.
    if (!page.fleur && lang === DEFAUT) l.push(`<script src="js/lang.js" async></script>`);

    l.push(`<link rel="stylesheet" href="${racine}css/style.css" />`);
    // Sans JavaScript : rien n'attend d'être révélé au défilement, et le menu
    // des langues s'ouvre au survol ou au clavier.
    l.push(`<noscript><style>.reveal, .value { opacity: 1 !important; transform: none !important; } ` +
           `.lang:hover .lang__menu, .lang:focus-within .lang__menu { opacity: 1; visibility: visible; transform: none; }</style></noscript>`);

    return `<head>\n  <!-- En-tête écrit par scripts/pages.mjs : toute modification faite ici à la main\n       sera écrasée. Les titres et descriptions se règlent dans ce script. -->\n  ${l.join("\n  ")}\n</head>`;
  }

  /* ========================================================================
     Le corps d'une page, dans une langue
     ======================================================================== */

  function page(modele, p, lang) {
    const meta = I18N.languages[lang];
    const t = I18N.t[lang];
    const racine = lang === DEFAUT ? "" : "../";
    const { masque, rendre } = masquer(modele);
    let html = masque;

    const corps = html.match(/<body\b[^>]*>/);
    if (!corps) throw new Error(`${p.fichier} : pas de <body>`);
    const active = (corps[0].match(/\sdata-page="([^"]*)"/) || [])[1] || "";

    // <html lang dir> ; dans un dossier de langue, le chemin vers la racine
    html = html.replace(/<html\b[^>]*>/, () =>
      `<html lang="${lang}" dir="${meta.dir}"${racine ? ` data-root="${racine}"` : ""}>`);
    if (meta.dir === "rtl") html = html.replace(/<body\b[^>]*>/, m => classe(m, "rtl"));

    // En-tête et pied de page, sortis des gabarits de js/layout.js
    const liens = {};
    for (const l of LANGUES) liens[l] = versLangue(p, lang, l);
    const contexte = { page: active, lang, shop: boutique, logo, root: racine, links: liens, year: annee };
    const marque = Layout.stamp(contexte);
    const blocs = { "site-header": Layout.header(contexte), "site-footer": Layout.footer(contexte) };
    html = chaqueElement(html, /<(div)\b[^>]*\sid="(site-header|site-footer)"[^>]*>/g, (ouvrante, _, m) => ({
      ouvrante: poser(ouvrante, "data-static", marque),
      contenu: blocs[m[2]] + "\n  "
    }));

    // Les quinze valeurs
    const valeurs = { valuesHome: Layout.valuesHome(lang), valuesGrid: Layout.valuesGrid(lang) };
    html = chaqueElement(html, /<(div)\b[^>]*\sid="(valuesHome|valuesGrid)"[^>]*>/g, (ouvrante, _, m) => ({
      ouvrante: poser(ouvrante, "data-lang", lang),
      contenu: valeurs[m[2]]
    }));

    // Boutique ouverte : la place du catalogue est réservée dès la première image.
    html = chaqueElement(html, /<(div)\b[^>]*\sid="shopGrid"[^>]*>/g, ouvrante => (boutique
      ? { ouvrante: poser(ouvrante, "aria-busy", "true"), contenu: Layout.skeletons(3) + "\n        " }
      : { ouvrante: ouvrante.replace(/\saria-busy="[^"]*"/, ""), contenu: "" }));

    // Textes : le moteur i18n écrit du texte brut, jamais du HTML. Ici aussi.
    html = chaqueElement(html, /<([a-zA-Z][a-zA-Z0-9]*)\b[^>]*?\sdata-i18n="([^"]+)"[^>]*>/g, (ouvrante, contenu, m) => {
      const valeur = t[m[2]];
      if (valeur === undefined) return null;          // pas de traduction : le texte du modèle reste
      if (/<[a-zA-Z]/.test(contenu)) {
        throw new Error(`${p.fichier} : l'élément data-i18n="${m[2]}" contient des balises, le moteur i18n les effacerait`);
      }
      return { contenu: texte(valeur) };
    });

    // Attributs traduits : data-i18n-attr="placeholder:cle,aria-label:cle"
    html = html.replace(/<[a-zA-Z][^>]*\sdata-i18n-attr="([^"]+)"[^>]*>/g, (ouvrante, liste) => {
      for (const paire of liste.split(",")) {
        const [nom, cle] = paire.split(":");
        if (t[cle] !== undefined) ouvrante = poser(ouvrante, nom.trim(), t[cle]);
      }
      return ouvrante;
    });

    // La charte en PDF, dans la langue de la page
    html = html.replace(/<a\b[^>]*\sid="downloadCharter"[^>]*>/, a =>
      poser(poser(a, "href", `assets/charte/charte-${lang}.pdf`), "download", `charte-chemin-vert-${lang}.pdf`));

    html = rendre(html);

    // Dans un dossier de langue, styles, scripts et images sont un cran plus haut.
    if (racine) {
      html = html.replace(/\b(src|href)="((?:css|js|assets)\/[^"]*|config\.js)"/g, (_, a, u) => `${a}="${racine}${u}"`);
    }

    // L'en-tête <head>, en dernier : il n'est pas touché par ce qui précède.
    return html.replace(/<head>[\s\S]*?<\/head>/, () => enTete(p, lang));
  }

  /* ========================================================================
     Tout le site
     ======================================================================== */

  const fichiers = new Map();      // chemin → contenu
  const adresses = [];             // pour le plan du site

  for (const p of PAGES) {
    const modele = lire(p.fichier);
    for (const lang of LANGUES) {
      const chemin = dossier(lang) + p.fichier;
      try {
        fichiers.set(chemin, page(modele, p, lang));
      } catch (erreur) {
        // Le nom de la page fautive vaut mieux qu'une erreur anonyme.
        if (!String(erreur.message).startsWith(p.fichier)) erreur.message = `${p.fichier} : ${erreur.message}`;
        throw erreur;
      }
      if (p.indexable !== false) adresses.push({ url: adresse(p, lang), chemin, alternatives: traductions(p) });
    }
  }

  // La fleur : son en-tête seulement
  const fleur = lire(FLEUR.fichier).replace(/<head>[\s\S]*?<\/head>/, () => enTete(FLEUR, DEFAUT));
  fichiers.set(FLEUR.fichier, fleur);
  adresses.unshift({ url: `${SITE}/`, chemin: FLEUR.fichier, alternatives: traductions(FLEUR) });

  return { fichiers, adresses };
}

/* ==========================================================================
   Plan du site
   --------------------------------------------------------------------------
   La date de dernière modification n'avance que si la page a réellement
   changé : c'est à cette condition que les moteurs s'y fient. Pour le savoir
   d'un passage à l'autre, l'empreinte de chaque page est gardée dans un
   commentaire à la fin du fichier.
   ========================================================================== */

function planDuSite(fichiers, adresses) {
  const ancien = existe("sitemap.xml") ? lire("sitemap.xml") : "";
  const dates = {};
  for (const m of ancien.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)) dates[m[1]] = m[2];
  let empreintes = {};
  try { empreintes = JSON.parse((ancien.match(/<!-- empreintes (\{.*\}) -->/) || [])[1] || "{}"); } catch { /* fichier d'avant */ }

  const aujourdhui = new Date().toISOString().slice(0, 10);
  const nouvelles = {};
  const urls = adresses.map(a => {
    const empreinte = crypto.createHash("sha1").update(fichiers.get(a.chemin)).digest("hex").slice(0, 12);
    nouvelles[a.url] = empreinte;
    const date = empreintes[a.url] === empreinte && dates[a.url] ? dates[a.url] : aujourdhui;
    const liens = a.alternatives
      .map(([code, href]) => `    <xhtml:link rel="alternate" hreflang="${code}" href="${href}" />`)
      .join("\n");
    return `  <url>\n    <loc>${a.url}</loc>\n    <lastmod>${date}</lastmod>\n${liens}\n  </url>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Plan du site, écrit par scripts/pages.mjs : chaque page, dans chaque langue,
     avec ses traductions. Ne pas modifier à la main. -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join("\n")}
</urlset>
<!-- empreintes ${JSON.stringify(nouvelles)} -->
`;
}

/* ==========================================================================
   Exécution
   ========================================================================== */

function executer() {
  const { fichiers, adresses } = construire(chargerLeSite());
  fichiers.set("sitemap.xml", planDuSite(fichiers, adresses));

  const modifies = [...fichiers].filter(([chemin, contenu]) => !existe(chemin) || lire(chemin) !== contenu);

  if (MODE === "check") {
    if (modifies.length) {
      console.error(`${modifies.length} fichier(s) ne sont plus à jour :`);
      for (const [chemin] of modifies) console.error(`  ${chemin}`);
      console.error("Lancez : node scripts/pages.mjs");
      process.exit(1);
    }
    console.log(`Pages à jour (${fichiers.size} fichiers).`);
    return;
  }

  // Tout est prêt en mémoire avant la première écriture : une erreur en
  // cours de route ne laisse jamais le site à moitié réécrit.
  for (const [chemin, contenu] of modifies) {
    const cible = path.join(RACINE, chemin);
    fs.mkdirSync(path.dirname(cible), { recursive: true });
    fs.writeFileSync(cible, contenu);
  }
  const bilan = `Pages préparées : ${fichiers.size} fichiers, dont ${modifies.length} réécrit(s).`;
  console.log(bilan);
  return bilan;
}

/* Lors d'une mise en ligne, le résultat est noté dans un fichier publié avec
   le site (et jamais enregistré dans le dépôt) : c'est le seul moyen de
   savoir, de l'extérieur, si cette étape a fonctionné. */
function noter(message) {
  try {
    fs.writeFileSync(path.join(RACINE, "assets/pages-etat.txt"), `${new Date().toISOString()}  ${message}\n`);
  } catch { /* sans importance */ }
}

try {
  const bilan = executer();
  if (MODE === "deploy") noter(bilan);
} catch (erreur) {
  if (MODE !== "deploy") throw erreur;
  noter(`ÉCHEC : ${erreur && erreur.message ? erreur.message : erreur}`);
  /* Pendant une mise en ligne, on ne bloque jamais le site : les pages déjà
     présentes dans le dépôt sont publiées telles quelles. Le texte reste
     juste pour les visiteurs, puisque le navigateur l'applique à nouveau. */
  console.error("\n⚠️  Préparation des pages impossible : le site est publié tel qu'il est dans le dépôt.");
  console.error(`    ${erreur && erreur.stack ? erreur.stack : erreur}\n`);
}
