# 🌱 Chemin Vert

Site du mouvement humaniste **Chemin Vert** : une charte de valeurs universelles
que chacun peut **signer** (une simple adresse e-mail), un **compteur** public de
signataires, et une **boutique** vitrine.

Le site est **multilingue** (7 langues, dont l'arabe en RTL), avec détection
automatique de la langue du navigateur, un design vert « nature » et des
animations soignées (fonds animés, transparences, révélations au scroll).

> Site 100 % statique (HTML / CSS / JavaScript, sans étape de build).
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
├── config.js             ⚙️  Votre config Firebase (déjà renseignée)
├── css/style.css         Styles, animations, RTL, responsive
├── js/
│   ├── i18n.js           Traductions des 7 langues + moteur i18n
│   ├── welcome.js        Logique de la pré-page « fleur » (choix de langue)
│   ├── layout.js         En-tête + pied de page partagés (injectés), paysage du pied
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
├── assets/
│   ├── logo.png          ⚠️  Pas encore ajouté — voir section « Logo »
│   └── charte/           PDF de la charte, un par langue (A4)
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
En résumé : Netlify → *Import from GitHub* → aucune commande de build →
*Publish directory* `.`.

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

---

## 🎨 Illustrations

Tout est dessiné en SVG, directement dans le code : aucune image à héberger,
rien qui pèse au chargement, et tout suit les couleurs du site.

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

Il apparaîtra automatiquement dans l'en-tête et le pied de page — aucune
modification de code n'est nécessaire. (Format carré, fond transparent
recommandé.)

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
