# Boutique Chemin Vert : guide de configuration

Ce guide explique, étape par étape, comment mettre la boutique en ligne.
Aucune ligne de code à écrire : tout se fait dans quatre interfaces web
(**Printful**, **SumUp**, **Brevo**, **Netlify**).

| Qui | Fait quoi |
|---|---|
| **Printful** | fabrique les articles à la demande et les expédie |
| **SumUp** | encaisse le paiement par carte |
| **Brevo** | envoie les e-mails (confirmation, accusé de rétractation, alertes) |
| **Netlify** | héberge le site et fait le lien entre les trois |

Comptez **une heure** la première fois.

---

## 0. À lire en premier : la sécurité des clés

Trois clés secrètes font fonctionner la boutique : celle de Printful, celle de
SumUp et celle de Brevo. Qui les possède peut commander à vos frais, voir vos
encaissements ou écrire au nom de la boutique.

| ❌ Jamais | ✅ Toujours |
|---|---|
| Une clé dans un fichier `.html`, `.js` ou `config.js` | La clé dans les *Environment variables* de Netlify |
| Une clé dans un message, une capture d'écran, un ticket | La case **Contains secret values** cochée |
| Une clé dans un commit Git (même supprimé ensuite) | Une clé **révoquée immédiatement** si elle a fuité |

Tout ce qui part sur GitHub est public et permanent. Les fonctions serveur
(dossier `netlify/functions/`) sont le **seul** endroit qui voit les clés :
leur code s'exécute sur les serveurs de Netlify, jamais dans le navigateur du
visiteur.

---

## 1. Structure des fichiers

```
chemin-vert/
│
├── netlify.toml                  ← configuration Netlify (redirections /api/*)
├── package.json                  ← dépendances des fonctions
├── .env.example                  ← MODÈLE des variables (aucun secret réel)
│
├── netlify/
│   ├── lib/                      ← 🔒 code SERVEUR uniquement
│   │   ├── printful.mjs          ← catalogue, frais de port, commandes
│   │   ├── sumup.mjs             ← création et vérification des paiements
│   │   ├── courriel.mjs          ← envoi des e-mails (Brevo)
│   │   ├── messages.mjs          ← texte des e-mails
│   │   ├── commande.mjs          ← le cœur : valider, vérifier, transmettre
│   │   ├── retractation.mjs      ← déclarations de rétractation
│   │   ├── magasin.mjs           ← stockage des commandes en attente
│   │   ├── site.mjs              ← adresse publique du site
│   │   └── guard.mjs             ← validation et limites d'appels
│   ├── functions/
│   │   ├── get-products.mjs      ← GET  /api/get-products     catalogue
│   │   ├── shipping-quote.mjs    ← POST /api/shipping-quote   frais de port
│   │   ├── create-checkout.mjs   ← POST /api/create-checkout  paiement SumUp
│   │   ├── sumup-webhook.mjs     ← POST /api/sumup-webhook    signal de SumUp
│   │   ├── order-status.mjs      ← GET  /api/order-status     page de retour
│   │   ├── reconcile-orders.mjs  ← planifiée, toutes les 10 minutes
│   │   ├── withdraw.mjs          ← POST /api/withdraw         rétractation
│   │   └── shop-check.mjs        ← GET  /api/shop-check       tout est prêt ?
│   └── shop.test.mjs             ← tests de la boutique
│
├── boutique.html + js/shop.js    ← catalogue, panier, adresse, récapitulatif
├── merci.html + js/merci.js      ← page de retour après paiement
├── cgv.html                      ← conditions générales de vente
└── retractation.html             ← « Renoncer au contrat ici »
```

### Le trajet d'une commande

```
Client                    Netlify (serveur)                 Printful / SumUp
   │
   │ ouvre la boutique
   ├── GET /api/get-products ──────►  lit le catalogue ──────► Printful
   │
   │ remplit son adresse
   ├── POST /api/shipping-quote ───►  relit les prix,
   │◄── sous-total + frais de port ─  demande le port ───────► Printful
   │
   │ accepte les CGV, clique « Commander et payer »
   ├── POST /api/create-checkout ──►  recalcule TOUT,
   │                                  crée le paiement ──────► SumUp
   │◄── adresse de la page SumUp ───  garde la commande en attente
   │
   ├── paie sur la page de SumUp ────────────────────────────► SumUp
   │                                                             │
   │                                  /api/sumup-webhook ◄── « ça a changé »
   │                                  redemande à SumUp : payé ? ──► SumUp
   │                                  si oui : e-mail au client,
   │                                  commande ──────────────► Printful
   │◄── bouton « retour au site » → merci.html
```

Trois points à retenir :

1. **Le navigateur n'envoie jamais de prix.** Il envoie des identifiants, des
   quantités et une adresse. Les montants sont recalculés sur le serveur.
2. **Une commande ne part chez Printful qu'après un paiement vérifié auprès de
   SumUp.** Le message que SumUp envoie au site n'est pas signé : il ne prouve
   rien. Le site s'en sert comme d'un signal et va lui-même demander à SumUp si
   le paiement est encaissé, pour quel montant et pour quelle commande.
3. **Rien ne repose sur le retour du client.** Après le paiement, SumUp affiche
   sa propre page de succès et ne ramène pas le client sur le site. Trois
   chemins déclenchent donc la même vérification : le signal de SumUp, la page
   de retour, et un passage automatique toutes les 10 minutes. Un paiement
   encaissé finit toujours par devenir une commande.

---

## 2. Créer un jeton privé Printful

1. Allez sur **https://developers.printful.com/tokens**
2. **Add token** :
   - **Name** : `chemin-vert-netlify`
   - **Access level** : **Store**, puis sélectionnez votre boutique
   - **Scopes** : `Orders` en **Read & Write**, `Sync products` en **Read**
   - **Expiration** : la plus longue proposée
3. Copiez le jeton (il commence par `smk_`). **Il n'est affiché qu'une fois.**

> ℹ️ Les jetons Printful **expirent**. Notez la date dans votre agenda : le
> jour où la boutique affichera « la boutique ouvre bientôt » sans raison,
> c'est probablement le jeton.

Dans Printful, vérifiez aussi :

- **Stores** : vos produits sont synchronisés, avec un **prix de vente**.
  C'est ce prix, TVA comprise, que le site affiche et encaisse ;
- **Billing** : un moyen de paiement est enregistré, sinon aucune commande ne
  part en fabrication, et le numéro de TVA de la société est renseigné.

---

## 3. Créer la clé SumUp

1. Connectez-vous à SumUp, puis ouvrez **https://me.sumup.com/settings/api-keys**
   (dans les menus : *Paramètres*, rubrique *Développeurs*, *Clés API*).
2. Cliquez sur **Créer**, donnez un nom à la clé (`chemin-vert`), validez.
3. Copiez la clé. **Elle n'est affichée qu'une fois.**

> ⚠️ La bonne clé commence par **`sup_sk_`** (clé secrète). La page affiche par
> défaut une clé publique, en `sup_pk_` : elle ne permet pas d'encaisser. Les
> confondre est l'erreur la plus fréquente.

**Identifiant marchand** : un code du type `MXXXXXXX`, visible dans votre profil
SumUp. Il est facultatif si votre clé ne donne accès qu'à un seul compte : le
site le retrouve alors tout seul.

**Paiement en ligne** : certains comptes SumUp n'acceptent que les paiements par
terminal. La page de contrôle (étape 9) vous le dira. Si c'est le cas, demandez
au support SumUp d'activer les paiements en ligne.

---

## 4. Créer le compte Brevo

Sans service d'envoi, le site ne peut écrire à personne. Or deux e-mails sont
obligatoires : la **confirmation de commande**, et l'**accusé de réception** d'une
rétractation faite en ligne (obligation en vigueur depuis le 19 juin 2026).

1. Créez un compte gratuit sur **https://www.brevo.com** (300 e-mails par jour).
2. **Expéditeurs, domaines et IP dédiées**, onglet **Expéditeurs**, **Ajouter un
   expéditeur** : nom `Chemin Vert`, adresse `contact@cheminvert.org`. Validez le
   code reçu par e-mail.
3. **SMTP et API**, onglet **Clés API**, **Générer une nouvelle clé**. Copiez-la :
   elle commence par `xkeysib-`.

Recommandé ensuite, pour que les messages n'arrivent pas en indésirables : dans
le même écran, onglet **Domaines**, ajoutez `cheminvert.org`. Brevo affiche
quelques enregistrements à recopier dans la zone DNS du domaine, chez OVH.

---

## 5. Les variables d'environnement dans Netlify ⭐

**C'est l'étape la plus importante.**

> Netlify, votre site, **Environment variables**, **Add a variable**,
> *Add a single variable*

| Clé | Valeur | Obligatoire | Secrète |
|---|---|---|---|
| `PRINTFUL_API_KEY` | le jeton `smk_...` de l'étape 2 | **oui** | oui |
| `SUMUP_API_KEY` | la clé `sup_sk_...` de l'étape 3 | **oui** | oui |
| `BREVO_API_KEY` | la clé `xkeysib-...` de l'étape 4 | **oui** | oui |
| `SUMUP_MERCHANT_CODE` | l'identifiant marchand `M...` | si plusieurs comptes | non |
| `PRINTFUL_AUTO_CONFIRM` | `false` | recommandé | non |
| `ALLOWED_COUNTRIES` | `FR` (ou `FR,BE,LU`) | optionnel | non |
| `SHIPPING_MARKUP_PERCENT` | `20` (voir étape 7) | optionnel | non |
| `SHIPPING_FLAT_CENTS` | `450`, port de secours | optionnel | non |
| `MAIL_FROM` / `MAIL_ADMIN` | `contact@cheminvert.org` par défaut | optionnel | non |
| `SITE_URL` | `https://cheminvert.org` | optionnel | non |

Pour les clés secrètes, cochez **Contains secret values**. Netlify ne renseigne
alors que *Production* et *Deploy Previews* : c'est suffisant, laissez les
autres lignes vides.

⚠️ **Une variable ajoutée ou modifiée n'est prise en compte qu'au déploiement
suivant** : *Deploys*, *Trigger deploy*. Les fonctions ne relisent pas les
variables toutes seules.

---

## 6. Ce que le site vérifie à chaque commande

Au moment du devis, puis une seconde fois au moment du paiement, le serveur :

1. relit chez Printful le **prix** de chaque article, et ignore tout prix
   envoyé par le navigateur ;
2. refuse un article qui n'existe plus, plafonne à 20 exemplaires par article
   et 60 par panier ;
3. vérifie l'**adresse** (champs remplis, pays ouvert à la vente) ;
4. demande à Printful les **frais de port** pour cette adresse ;
5. compare le total recalculé à celui que le client avait sous les yeux. S'ils
   diffèrent, par exemple parce qu'un prix vient de changer, **aucun paiement
   n'est créé** : le client voit le nouveau montant et doit confirmer de nouveau ;
6. exige l'accord sur les **conditions générales de vente**.

Une fois le paiement confirmé par SumUp, pour le bon montant et la bonne
référence :

- le client reçoit sa **confirmation par e-mail** (détail, adresse, délais,
  lien « Renoncer au contrat ici ») ;
- la commande est créée chez **Printful**, une seule fois ;
- vous recevez un e-mail « Nouvelle commande » ;
- le nom, l'adresse, l'e-mail et le téléphone du client sont **effacés du
  site**. Ils restent chez Printful, qui en a besoin pour livrer.

La référence d'une commande (`CV-` suivi de dix caractères) est la même chez
SumUp (colonne référence) et chez Printful (*External ID*) : les deux tableaux
de bord se recoupent à l'œil.

---

## 7. Les frais de port

Ils ne sont pas forfaitaires : le site demande à Printful ses tarifs pour le
panier **et l'adresse** du client, puis les affiche avant le paiement, avec le
délai estimé. Si Printful propose plusieurs modes (standard, express), le client
choisit.

**La majoration de 20 %.** Printful vous facture le transport hors taxes. Vous,
vous reversez 20 % de TVA sur ce que vous encaissez du client. Sans rien
ajouter, chaque colis vous coûterait donc un sixième de son port. Par défaut, le
site ajoute 20 % au tarif Printful, ce qui rend l'opération neutre. Pour
refacturer le tarif Printful tel quel, mettez `SHIPPING_MARKUP_PERCENT` à `0`.

**Si Printful est injoignable**, le forfait `SHIPPING_FLAT_CENTS` (4,50 € par
défaut) prend le relais : une panne passagère du calcul ne ferme pas la
boutique. **Si Printful refuse la destination**, le client est prévenu que la
livraison n'est pas possible, et rien n'est facturé.

---

## 8. Le catalogue se met à jour tout seul

Il n'y a **rien à modifier dans le code** pour ajouter ou changer un produit :

1. vous créez, modifiez ou synchronisez le produit dans Printful ;
2. vous vérifiez qu'il a bien un prix de vente ;
3. le site se met à jour **en 10 minutes maximum**.

| Ce que vous changez dans Printful | Effet sur le site |
|---|---|
| Nouveau produit synchronisé | il apparaît dans la grille |
| Prix de vente modifié | nouveau prix affiché **et encaissé** |
| Nouvelle taille ou variante | elle apparaît dans le sélecteur |
| Visuel du produit changé | nouvelle image |
| Produit supprimé ou *ignored* | il disparaît de la boutique |

Le **nom** du produit s'affiche tel qu'il est écrit dans Printful, pour tous
les visiteurs : il n'est pas traduit dans les 7 langues du site.

**Forcer un rafraîchissement immédiat** : *Deploys*, *Trigger deploy* dans
Netlify. Chaque déploiement repart d'un catalogue neuf.

Si le catalogue est vide ou injoignable et qu'aucune version connue n'existe,
la page affiche « La boutique ouvre bientôt » au lieu d'une page cassée.

---

## 9. Essayer, puis ouvrir

### a. La page de contrôle

Ouvrez **`https://cheminvert.org/api/shop-check`**. Elle dit, sans montrer aucun
secret, ce qui est prêt :

```json
{ "ready": true,
  "sumup":    { "key": "ok", "merchant": "ok", "onlinePayments": "ok" },
  "printful": { "key": "ok", "products": 2, "shipping": "ok" },
  "storage":  "ok",
  "mail":     "ok" }
```

| Ce que vous lisez | Ce que cela veut dire |
|---|---|
| `sumup.key: "missing"` | `SUMUP_API_KEY` absente, ou pas redéployé |
| `sumup.key: "public_key"` | vous avez collé la clé `sup_pk_` au lieu de `sup_sk_` |
| `sumup.key: "refused"` | clé invalide ou révoquée |
| `sumup.merchant: "mismatch"` | `SUMUP_MERCHANT_CODE` ne correspond pas à la clé |
| `sumup.merchant: "ambiguous"` | plusieurs comptes : renseignez `SUMUP_MERCHANT_CODE` |
| `sumup.onlinePayments: "none"` | le paiement en ligne n'est pas activé chez SumUp |
| `printful.key: "refused"` | jeton Printful invalide ou expiré |
| `printful.products: 0` | aucun produit synchronisé avec un prix |
| `mail: "missing"` | `BREVO_API_KEY` absente, ou pas redéployé |
| `mail: "key_invalid"` | Brevo ne reconnaît pas la clé : c'est la clé « SMTP » (`xsmtpsib-`) au lieu de la clé « API » (`xkeysib-`), ou elle a été coupée au copier-coller. Regénérez-la sur https://app.brevo.com/settings/keys/api, onglet *API keys* |
| `mail: "ip_blocked"` | la protection par adresse IP de Brevo bloque Netlify (dont l'adresse change sans cesse). Brevo, votre nom en haut à droite, *Security*, *Authorized IPs* : désactivez le blocage des adresses inconnues. Sans redéploiement |
| `mail: "account_not_activated"` | Brevo n'a pas encore validé le compte : attendez sa validation, ou écrivez à son support |
| `mail: "refused"` | Brevo refuse la clé sans dire pourquoi |
| `mail: "sender_unknown"` | `contact@cheminvert.org` n'est pas déclaré comme expéditeur dans Brevo |
| `mail: "sender_not_validated"` | l'expéditeur existe, mais le code de validation n'a pas été saisi |

### b. Une vraie commande, boutique encore fermée

Tant que `SHOP_ENABLED` vaut `false` dans `config.js`, la boutique est absente
du menu. Elle reste utilisable à l'adresse
**`https://cheminvert.org/boutique.html?apercu=1`** : c'est le mode aperçu, fait
pour essayer avant d'ouvrir. En cas d'échec, il affiche entre parenthèses la
cause technique.

1. Ajoutez un article, remplissez votre propre adresse, vérifiez le total.
2. Payez avec votre carte : c'est un vrai paiement.
3. Vous devez recevoir l'e-mail de confirmation, et l'e-mail « Nouvelle
   commande » sur `contact@cheminvert.org`.
4. Dans **Printful**, *Orders* : une commande en **Draft** porte la même
   référence. Supprimez-la si c'était un simple essai.
5. Dans **SumUp** : le paiement apparaît. Remboursez-le depuis le tableau de
   bord si c'était un simple essai.

Sans dépenser un centime : SumUp propose un **compte bac à sable**
(https://me.sumup.com/settings/developer?tab=sandboxes). Créez-y une clé,
mettez-la dans `SUMUP_API_KEY`, payez avec la carte de test
`4200 0000 0000 0091`. Pensez à remettre la vraie clé ensuite.

Vous pouvez aussi faire cet essai sur l'**aperçu d'une pull request** (l'adresse
en `deploy-preview-...netlify.app` que Netlify crée pour chaque pull request) :
le site y reste en circuit fermé, sans toucher à la production.

### c. Ouvrir au public

Dans `config.js`, passez `SHOP_ENABLED` à `true`. Le lien « Boutique » apparaît
dans le menu, et « Conditions générales de vente » et « Renoncer au contrat
ici » dans le pied de page.

Avant cela, complétez les trois repères jaunes des pages légales : le capital
social, un numéro de téléphone, et le médiateur de la consommation.

### Brouillon ou confirmation automatique ?

- `PRINTFUL_AUTO_CONFIRM=false` (**recommandé au début**) : la commande arrive
  en brouillon dans Printful. Rien n'est fabriqué ni débité tant que vous
  n'avez pas cliqué *Confirm*.
- `PRINTFUL_AUTO_CONFIRM=true` : Printful lance la fabrication et débite votre
  moyen de paiement tout seul. À n'activer qu'après plusieurs commandes réelles
  validées à la main.

---

## 10. Au quotidien, et en cas de problème

**À chaque e-mail « Nouvelle commande »** : ouvrez Printful, vérifiez le
brouillon, cliquez *Confirm*.

**À chaque e-mail « Rétractation reçue »** : répondez au client pour lui donner
l'adresse de retour, puis remboursez-le depuis SumUp, commande et port standard
compris, au plus tard 14 jours après sa demande. Vous pouvez attendre le retour
des articles ou une preuve d'expédition.

**À chaque e-mail « À TRAITER »** : une commande a été payée mais Printful la
refuse. Le message dit pourquoi. Le site réessaie tout seul toutes les
10 minutes pendant une demi-journée, puis s'arrête et vous laisse la main :
créez la commande à la main dans Printful, ou remboursez depuis SumUp.

| Symptôme | Cause la plus probable |
|---|---|
| « La boutique ouvre bientôt » alors qu'il y a des produits | `SHOP_ENABLED` à `false`, ou jeton Printful absent ou expiré |
| Message d'erreur au moment de payer | ouvrez `/api/shop-check`, la cause y est nommée |
| Paiement visible dans SumUp, rien dans Printful après 15 minutes | moyen de paiement manquant dans *Printful, Billing*, ou produit retiré. Consultez l'e-mail « À TRAITER » |
| Le client n'a pas reçu sa confirmation | `mail: "missing"` dans `/api/shop-check`, ou expéditeur non validé dans Brevo |
| Frais de port toujours à 4,50 € | Printful ne répond pas au calcul : `printful.shipping` dans `/api/shop-check` |
| Commande Printful « on hold » | moyen de paiement manquant dans *Printful, Billing* |

Les journaux d'exécution sont dans **Netlify, Logs, Functions**. Les lignes qui
commencent par `[ALERTE COMMANDE]` signalent un paiement encaissé qui n'a pas
pu devenir une commande. Les messages techniques n'apparaissent jamais côté
visiteur.

**Jouer les tests de la boutique** (aucun compte nécessaire, rien ne sort de la
machine) :

```bash
npm ci && node netlify/shop.test.mjs
```

---

## 11. Compteur et signatures : comment la base est protégée

Cette section est celle que référence l'en-tête de `firebase/firestore.rules`.
Elle concerne la base Firestore, pas la boutique, mais c'est elle qui protège
l'argument public du mouvement : le nombre de signataires.

### Le problème de départ

La clé Firebase du site est **publique par conception** : elle est lisible dans
`config.js`, donc dans le code source de chaque page. Ce n'est pas une faille,
c'est le modèle de Firebase.

Mais tant que le navigateur écrivait directement dans la base, **aucune règle
ne pouvait distinguer un visiteur d'un script**. Les règles vérifient la forme
d'une écriture, jamais son origine. Un programme respectant la forme passait
donc aussi bien qu'un signataire. Concrètement, n'importe qui pouvait gonfler
le compteur, le ramener à zéro, créer de fausses signatures, ou supprimer la
signature d'autrui.

La parade prévue par Firebase est **App Check**. Elle s'est révélée
inaccessible : Google a fermé l'enregistrement en reCAPTCHA classique, et son
remplaçant, Fraud Defense, exige d'associer un compte de facturation, même
pour son quota gratuit.

### La solution retenue : écrire côté serveur

Les écritures ne partent plus du navigateur. Elles passent par deux fonctions
serverless, sur la même infrastructure Netlify que la boutique :

| Fonction | Rôle |
|---|---|
| `POST /api/sign` | Enregistre une signature et incrémente le compteur |
| `POST /api/unsubscribe` | Retire une signature et décrémente le compteur |

Ces fonctions s'authentifient avec une **clé de service**, qui ne quitte jamais
le serveur. Les règles Firestore, elles, refusent désormais toute écriture : le
SDK Admin les ignore, donc les fonctions travaillent, et tout le reste est
refusé.

C'est **plus protecteur qu'App Check** : App Check vérifiait que l'appel venait
du bon navigateur ; ici, plus aucun navigateur n'est autorisé à écrire.

### Ce que cela règle

- Le compteur ne peut plus être gonflé ni vidé.
- Aucune fausse signature ne peut être créée en masse.
- La signature d'autrui ne peut plus être supprimée depuis le web.
- **La dérive du compteur disparaît.** Auparavant, Firestore acceptait la
  suppression d'un document inexistant : une adresse jamais inscrite faisait
  baisser le compteur sans rien supprimer. L'écart d'une unité constaté le
  16 octobre 2026 venait très probablement de là. L'existence est maintenant
  vérifiée dans la transaction.
- Signature et compteur bougent dans une **seule transaction** : les deux
  aboutissent, ou aucun des deux.

### Ce qui reste ouvert, et pourquoi

**Connaître une adresse suffit encore pour retirer la signature
correspondante.** La fermer demande un lien de confirmation envoyé par e-mail,
donc un service d'envoi que le projet n'a pas : l'offre MX Plan d'OVH ne
fournit que des redirections, pas de boîte permettant d'émettre.

En attendant, un **quota par adresse IP** empêche de le faire en série : huit
appels par tranche de cinq minutes, volontairement tolérant parce que plusieurs
personnes peuvent partager une même connexion. Un signataire légitime ne le
rencontre jamais.

### Mise en place

**1. Créer la clé de service**

Console Firebase → **Paramètres du projet** → **Comptes de service**
→ **Générer une nouvelle clé privée**. Un fichier JSON est téléchargé.

Cette clé donne un accès total à la base. Elle ne se commite pas, ne s'envoie
pas par e-mail, ne se partage pas.

**2. La déclarer à Netlify**

Netlify → **Variables environnementales** → nom `FIREBASE_SERVICE_ACCOUNT`,
valeur le **contenu JSON intégral** du fichier, sur une seule ligne.

Puis **redéployer** : une variable d'environnement ne prend effet qu'au
déploiement suivant.

**3. Supprimer le fichier téléchargé**, une fois la valeur collée.

Sans cette variable, les deux fonctions répondent `not_configured` et le site
bascule en mode démonstration : les signatures sont simulées en mémoire locale,
rien n'est perdu mais rien n'est enregistré non plus.

### Déployer les règles

Les règles vivent dans `firebase/firestore.rules`, et c'est **la seule source
de vérité**. Ne les modifiez jamais directement dans la console Firebase : le
dépôt et la console dériveraient en silence, et c'est précisément ce qui s'est
produit par le passé, la console portant une version nettement plus permissive.

Le workflow `.github/workflows/firestore-rules.yml` joue les tests puis publie
les règles à chaque fusion sur `main`. Pour qu'il publie, il lui faut un secret :

1. Même clé de service qu'à l'étape 1, ou une nouvelle.
2. GitHub → dépôt → **Settings** → **Secrets and variables** → **Actions**
   → **New repository secret**.
3. Nom : `FIREBASE_SERVICE_ACCOUNT`. Valeur : le contenu JSON intégral.

Sans ce secret, le workflow teste sans publier, et le signale par un
avertissement.

### Jouer les tests en local

```bash
npm install --no-save firebase@12 @firebase/rules-unit-testing@5 \
  firebase-tools@15 firebase-admin@14 @netlify/blobs@8
npx firebase emulators:exec --only firestore --project demo-cv \
  "node firebase/rules.test.mjs && node netlify/functions.test.mjs"
```

`firebase@12` n'est pas un caprice : `@firebase/rules-unit-testing@5` exige
cette version en dépendance de pair, et npm refuse l'installation avec la 13.
C'est ce détail qui faisait échouer le workflow sans message explicite.

Les deux suites tournent sur le même émulateur et jamais contre la vraie base.
`firebase/rules.test.mjs` vérifie que la porte est close ; `netlify/functions.test.mjs`
vérifie le seul chemin qui reste, y compris les cas de bord : doublons,
majuscules, adresses malformées, champs arbitraires, et l'absence de dérive du
compteur.

### Sauvegarder les signatures

Les signatures sont des données personnelles réelles, conservées en un seul
exemplaire.

```bash
npm install --no-save firebase-admin
GOOGLE_APPLICATION_CREDENTIALS=~/chemin-vert-serviceAccount.json \
  node scripts/backup-signatures.mjs
```

Le script écrit un fichier daté dans `backups/`, ignoré par git. Il signale
aussi tout écart entre le compteur public et le nombre réel de signatures.

Pour cette sauvegarde, préférez une clé **en lecture seule** : Console Google
Cloud → **IAM et administration** → **Comptes de service** → créer un compte
avec le seul rôle **Lecteur Cloud Datastore**. Elle ne pourra rien modifier.

Ce fichier contient des adresses e-mail. Il ne se commite pas, ne se partage
pas, et se conserve en lieu sûr.

### Si un jour la facturation est activée

App Check redeviendrait disponible via Fraud Defense. Il ne remplacerait pas
cette architecture, il s'y ajouterait, et permettrait surtout de rouvrir la
lecture du compteur à moindre risque. Ce n'est pas une priorité : la base est
déjà fermée en écriture.
