# 🌱 Chemin Vert

Site du mouvement humaniste **Chemin Vert** : une charte de valeurs universelles
que chacun peut **signer** (une simple adresse e-mail), un **compteur** public de
signataires, et une **boutique** vitrine.

Le site est **multilingue** (7 langues, dont l'arabe en RTL) : chaque page existe
dans chaque langue, à sa propre adresse. Un design vert « nature » et des
animations soignées (fonds animés, transparences, révélations au scroll).

> Site 100 % statique (HTML / CSS / JavaScript). Une seule étape de
> préparation, automatique à chaque mise en ligne : l'écriture des pages de
> chaque langue (voir « Langues » plus bas).
> Les signatures sont stockées dans **Firebase / Firestore** (offre gratuite),
> et **écrites uniquement depuis le serveur** : les règles refusent toute
> écriture venant d'un navigateur → voir [`BOUTIQUE-SETUP.md`](BOUTIQUE-SETUP.md) § 11.
> La boutique est alimentée par **Printful** et encaissée par **SumUp**, via
> des fonctions serverless **Netlify** → voir [`BOUTIQUE-SETUP.md`](BOUTIQUE-SETUP.md).

---

## 🗂️ Structure

```
.
├── index.html            Pré-page : choix de la langue (la « fleur »)
├── accueil.html          Accueil (hero, ruban des valeurs, bandeau compteur, cartes)
├── charte.html           La Charte (préambule, 15 valeurs, téléchargement PDF)
├── adherer.html          Adhérer (grand compteur + formulaire de signature)
├── boutique.html         Boutique (catalogue Printful chargé automatiquement)
├── merci.html            Page de retour après paiement (vérifie qu'il est encaissé)
├── cgv.html              Conditions générales de vente
├── retractation.html     « Renoncer au contrat ici » (rétractation en ligne)
├── mentions-legales.html Mentions légales
├── confidentialite.html  Politique de confidentialité
├── charte-print.html     Gabarit servant à générer les PDF de la charte
├── en/ es/ it/ de/ tr/ ar/   Les mêmes pages dans chaque langue (écrites par
│                         scripts/pages.mjs : ne pas les modifier à la main)
├── sitemap.xml           Plan du site (écrit par scripts/pages.mjs)
├── robots.txt            Consignes pour les moteurs de recherche
├── favicon.ico / .svg, apple-touch-icon.png, site.webmanifest   Icônes du site
├── config.js             ⚙️  Votre config Firebase (déjà renseignée)
├── css/style.css         Polices, styles, animations, RTL, responsive
├── js/
│   ├── i18n.js           Traductions des 7 langues + moteur i18n
│   ├── lang.js           Ramène un visiteur à la langue qu'il a choisie
│   ├── welcome.js        Logique de la pré-page « fleur » (choix de langue)
│   ├── layout.js         Gabarits partagés : en-tête, pied de page, liste des valeurs
│   ├── signatures.js     Lit le compteur ; signature/désinscription via /api
│   ├── shop.js           Boutique : catalogue, panier, adresse, paiement SumUp
│   ├── art.js            🎨 Dessins : pictogrammes des 15 valeurs, éventail, rosace
│   ├── app.js            Interactions communes à toutes les pages
│   └── fx.js             Effets décoratifs : éventail, couronne de feuilles, chemin
├── netlify/
│   ├── lib/                    🔒 Code serveur : Printful, SumUp, e-mails, commandes
│   └── functions/
│       ├── get-products.mjs    GET  /api/get-products    (catalogue)
│       ├── shipping-quote.mjs  POST /api/shipping-quote  (frais de port)
│       ├── create-checkout.mjs POST /api/create-checkout (paiement SumUp)
│       ├── sumup-webhook.mjs   POST /api/sumup-webhook   (signal de paiement)
│       ├── order-status.mjs    GET  /api/order-status    (page de retour)
│       ├── reconcile-orders.mjs  planifiée : rattrapage toutes les 10 minutes
│       ├── withdraw.mjs        POST /api/withdraw        (rétractation)
│       ├── shop-check.mjs      GET  /api/shop-check      (tout est prêt ?)
│       ├── sign.mjs            POST /api/sign            (signer)
│       └── unsubscribe.mjs     POST /api/unsubscribe     (se retirer)
├── netlify.toml          Configuration Netlify (redirections /api/*)
├── .env.example          Modèle des variables d'environnement (sans secret)
├── BOUTIQUE-SETUP.md     📖 Guide pas à pas Printful + SumUp + Brevo + Netlify
├── scripts/
│   ├── pages.mjs         📄 Écrit les pages de chaque langue, les balises de
│   │                     référencement et le plan du site
│   ├── images.mjs        Fabrique les images d'aperçu de partage et les icônes
│   ├── partage.html      Gabarit de l'image d'aperçu de partage
│   └── backup-signatures.mjs   Sauvegarde des signatures
├── assets/
│   ├── logo.png          ⚠️  Pas encore ajouté — voir section « Logo »
│   ├── charte/           PDF de la charte, un par langue (A4)
│   ├── fonts/            Polices du site (servies par le site lui-même)
│   ├── partage/          Image d'aperçu de partage, une par langue
│   └── icones/           Icônes de l'écran d'accueil du téléphone, logo carré
├── firebase/firestore.rules  Règles de sécurité Firestore
└── .github/workflows/    Déploiement automatique GitHub Pages
```

> **Régénérer les PDF de la charte** (après modification du texte dans `i18n.js`) :
> servir le dossier en local puis imprimer `charte-print.html?lang=xx` en PDF
> pour chaque langue vers `assets/charte/charte-xx.pdf`.

---

## 🚀 Mise en ligne

**Pour un site avec boutique : utilisez Netlify.** GitHub Pages ne sait pas
exécuter de code serveur, donc les fonctions `/api/*` (Printful, SumUp) n'y
fonctionnent pas — la boutique y reste en mode vitrine
(« la boutique ouvre bientôt »), le reste du site est parfaitement normal.

Marche à suivre complète : [`BOUTIQUE-SETUP.md`](BOUTIQUE-SETUP.md) (étape 4).
En résumé : Netlify → *Import from GitHub*. Rien à saisir : la commande de
préparation et le dossier publié sont déjà décrits dans `netlify.toml`.

### Variante sans boutique (GitHub Pages)

1. Sur GitHub : **Settings → Pages**.
2. Section *Build and deployment*, choisir **Source : GitHub Actions**.
3. Fusionner cette branche dans `main` (ou pousser sur `main`).
   Le workflow `.github/workflows/deploy.yml` publie le site automatiquement.
4. L'URL apparaît dans **Settings → Pages** (ex. `https://<compte>.github.io/chemin-vert/`).

> Nom de domaine personnalisé (ex. `chemin-vert.org`) : ajoutez-le dans
> **Settings → Pages → Custom domain**.

Le site fonctionne **immédiatement en mode démo** (le formulaire et le compteur
tournent en local) tant que Firebase n'est pas joignable.

---

## 🔗 Activer les signatures réelles (Firebase / Firestore — gratuit)

1. Créez un projet sur **https://console.firebase.google.com**.
2. **Build → Firestore Database → Créer** (mode *Production*, région proche).
3. **Firestore → onglet Règles** : collez le contenu de
   [`firebase/firestore.rules`](firebase/firestore.rules) puis **Publier**.
4. Créez le document du compteur : collection `stats`, document `counter`,
   champ `count` de type **int64** = `0`.
5. **Paramètres du projet → Vos applications → Web `</>`** : copiez l'objet
   `firebaseConfig` et collez-le dans [`config.js`](config.js).
6. **Paramètres du projet → Comptes de service → Générer une nouvelle clé
   privée**, puis collez le JSON intégral dans la variable d'environnement
   Netlify `FIREBASE_SERVICE_ACCOUNT`. Sans elle, les signatures restent
   simulées. Voir [`BOUTIQUE-SETUP.md`](BOUTIQUE-SETUP.md) § 11.
7. Redéployez : le compteur devient réel. ✅

### 🔒 Confidentialité (important)

- Les clés Firebase sont **conçues** pour être publiques. La sécurité ne vient
  donc pas du secret de la clé, mais de deux choses : les **règles Firestore**
  ([`firebase/firestore.rules`](firebase/firestore.rules)) et le fait que les
  écritures passent par le serveur.
- **Aucune écriture n'est possible depuis un navigateur.** Signature et
  désinscription passent par `/api/sign` et `/api/unsubscribe`, qui
  s'authentifient avec une clé de service. Un script qui s'adresserait
  directement à la base est refusé.
- **Personne ne peut lire ni lister les e-mails.** Seule reste publique la
  lecture de `stats/counter` : un document, un entier, aucune donnée
  personnelle.
- Pour consulter/exporter les e-mails, utilisez la **console Firebase**
  (Firestore Database), accessible à vous seul.

---

## 🌍 Langues

Français · English · Español · Italiano · Deutsch · Türkçe · العربية (RTL).

Textes et traductions centralisés dans [`js/i18n.js`](js/i18n.js)
(objet `I18N`). Pour ajuster un texte, modifiez la valeur correspondante.

**Chaque page a une adresse par langue.** Le français garde les adresses
d'origine (`charte.html`) ; les autres langues ont leur dossier
(`en/charte.html`, `ar/charte.html`…). Ces pages sont écrites par
[`scripts/pages.mjs`](scripts/pages.mjs) à partir des textes de `i18n.js` :
le texte est donc dans le HTML lui-même, lisible par les moteurs de recherche
et affiché dès la première image.

- **Sur Netlify, rien à faire** : le script tourne à chaque mise en ligne. Un
  texte modifié dans `i18n.js` est publié dans toutes les pages.
- Pour mettre aussi le dépôt à jour (ou pour un hébergement sans étape de
  préparation), lancez `node scripts/pages.mjs`. Il ne demande aucune
  installation, seulement Node.
- Les fichiers à la racine (`accueil.html`, `charte.html`…) sont à la fois le
  modèle et la version française : c'est là que l'on modifie la structure
  d'une page. Les dossiers de langue sont entièrement réécrits à chaque
  passage : **ne les modifiez jamais à la main.**

La langue d'une page est celle de son adresse. Le site ne mémorise une langue
que si le visiteur la choisit (sur la fleur, dans le menu, en signant ou en
commandant) : il est alors ramené à sa langue quand il arrive par une adresse
en français. La langue du navigateur ne sert plus qu'à présélectionner un
pétale de la fleur.

---

## 🔎 Référencement et partage

Ce que lisent Google et les réseaux sociaux est écrit dans chaque page par
[`scripts/pages.mjs`](scripts/pages.mjs) :

- **titre et description**, dans la langue de la page. En français, ce sont
  des textes écrits pour cet usage, dans la table en haut du script. Dans les
  autres langues, ils reprennent des textes déjà traduits dans `i18n.js` ;
- **les traductions de la page** (`hreflang`) : Google propose ainsi à chacun
  la page dans sa langue. La fleur (`/`) est la page proposée quand aucune
  langue ne correspond ;
- **l'aperçu de partage** (Facebook, WhatsApp, LinkedIn, X…) : titre,
  description et image dans la langue de la page. Les images, une par langue,
  sont dans `assets/partage/` ;
- **les données structurées** (le mouvement, le site, la page, le fil
  d'Ariane) et **le plan du site** (`sitemap.xml`), où la date d'une page
  n'avance que si elle a réellement changé.

Les images d'aperçu et les icônes sont fabriquées par
[`scripts/images.mjs`](scripts/images.mjs). Il n'est à relancer que si le
slogan (`footer.tagline`) ou la sphère change, et il a besoin de Playwright
(indiqué en tête du script).

**À faire une fois, après la mise en ligne** (cela ne peut se faire que depuis
vos comptes) :

1. Dans [Google Search Console](https://search.google.com/search-console),
   ajoutez `cheminvert.org`, puis **Sitemaps** → `sitemap.xml`.
2. Même chose dans [Bing Webmaster Tools](https://www.bing.com/webmasters)
   (il peut reprendre le réglage de Google en un clic).
3. Les réseaux gardent l'ancien aperçu en mémoire. Pour le rafraîchir :
   [outil de Facebook](https://developers.facebook.com/tools/debug/) et
   [outil de LinkedIn](https://www.linkedin.com/post-inspector/), en y collant
   l'adresse de la page puis en demandant une nouvelle lecture.

---

## 🎨 Illustrations

Tout est dessiné en SVG, directement dans le code : aucune image à héberger,
rien qui pèse au chargement, et tout suit les couleurs du site.

- **Les polices** (Fraunces, Jost, Inter, Tajawal) sont dans `assets/fonts/` et
  servies par le site lui-même : aucun appel à un service extérieur.
- **La fleur des langues** (pré-page) est dessinée en CSS, dans [`css/style.css`](css/style.css) ;
  [`js/welcome.js`](js/welcome.js) en construit les pétales et gère le choix de la langue.
- **Les pictogrammes des quinze valeurs**, l'éventail et la rosace sont dans
  [`js/art.js`](js/art.js) : un tracé par valeur, dans le même ordre que la
  charte. Pour en changer un, il suffit de remplacer son tracé.
- **Les scènes des cartes** de l'accueil sont dans [`accueil.html`](accueil.html),
  **le paysage** du pied de page dans [`js/layout.js`](js/layout.js).
- **Les effets** (éventail relié à la liste, couronne de feuilles de la page
  Adhérer, chemin qui se dessine au défilement) sont dans [`js/fx.js`](js/fx.js).

`art.js` et `fx.js` ne portent aucun texte et rien d'essentiel : sans eux, le
site reste lisible et fonctionne. Les animations s'effacent d'elles-mêmes pour
les visiteurs qui ont demandé à leur appareil de réduire les mouvements.

Sous Windows, les emoji-drapeaux n'existent pas : le site le détecte et affiche
à la place le code de la langue (FR, EN…) dans une petite pastille.

---

## 🖼️ Logo

En attendant votre logo définitif, le site affiche une forme organique
abstraite en dégradé vert (animée en CSS pur, aucune image requise).

Pour l'installer, déposez simplement votre fichier ici :

```
assets/logo.png
```

Il apparaîtra dans l'en-tête et le pied de page à la mise en ligne suivante,
sans modification de code : `scripts/pages.mjs` remarque sa présence quand il
prépare les pages. (Format carré, fond transparent recommandé.)

---

## 🛍️ Boutique (Printful + SumUp)

Le catalogue est **chargé automatiquement** depuis Printful : un produit
synchronisé dans Printful apparaît sur le site dans les 10 minutes, sans
toucher au code.

Le client saisit son adresse dans le panier, voit les frais de port réels et le
total, accepte les conditions générales de vente, puis paie sur la page
hébergée par **SumUp**. La commande n'est transmise à Printful qu'une fois le
paiement **vérifié auprès de SumUp**, pour le bon montant. Le client reçoit une
confirmation par e-mail, et peut renoncer à sa commande en ligne pendant
14 jours.

🔒 **Aucune clé ne se trouve dans ce dépôt.** Les clés Printful, SumUp et Brevo
sont lues par le serveur dans les variables d'environnement de Netlify. Ne les
collez jamais dans un fichier HTML ou JS, ni dans un commit.

Tant que `SHOP_ENABLED` vaut `false` dans `config.js`, la boutique est absente
du menu, mais utilisable à l'adresse `boutique.html?apercu=1` pour l'essayer.
La page `/api/shop-check` indique ce qui reste à configurer.

👉 Configuration détaillée, commande d'essai, ouverture au public :
**[`BOUTIQUE-SETUP.md`](BOUTIQUE-SETUP.md)**.

---

## 🧪 Aperçu en local

```bash
# depuis la racine du projet
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

Pour tester **aussi les fonctions de la boutique** (nécessite un fichier `.env`
local, jamais commité — cf. `.env.example`) :

```bash
npm install -g netlify-cli
netlify dev        # sert le site ET les fonctions /api/*
```

---

*Fait avec soin, en partenariat avec la Zawia.*
