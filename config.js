/* ==========================================================================
   Chemin Vert — Configuration Firebase
   --------------------------------------------------------------------------
   Ces clés sont CONÇUES pour être publiques (comme la clé anon de Supabase) :
   la sécurité est assurée par les règles Firestore (console Firebase →
   Firestore → Règles). Ne mettez ici que la config « Web app ».

   Tant que Firebase n'est pas joignable (ex. clés absentes), le site
   fonctionne en mode DÉMO : signature simulée, compteur local.
   ========================================================================== */

window.CHEMIN_VERT_CONFIG = {
  firebase: {
    apiKey: "AIzaSyCyCSybDEioondme6KD8DbN4EXP1xntZ80",
    authDomain: "chemin-vert-848b6.firebaseapp.com",
    projectId: "chemin-vert-848b6",
    storageBucket: "chemin-vert-848b6.firebasestorage.app",
    messagingSenderId: "514840713080",
    appId: "1:514840713080:web:214a3910adc26415105a8d",
    measurementId: "G-X7V86Q13BP"
  },

  // Chiffre affiché si le document stats/counter n'existe pas encore.
  FALLBACK_COUNT: 0,

  /* Boutique. À true : le lien « Boutique » apparaît dans le menu, et les liens
     « Conditions générales de vente » et « Renoncer au contrat ici » dans le
     pied de page. Ce dernier est exigé par la loi dès que le site vend en
     ligne : ne pas le retirer tant que la boutique est ouverte.

     À false : ces liens disparaissent, et la page affiche « la boutique ouvre
     bientôt » sans charger le catalogue Printful. La boutique reste alors
     utilisable à l'adresse boutique.html?apercu=1, pour essayer un paiement
     sans l'annoncer.

     Pour refermer la boutique en urgence : passer la valeur à false.

     Avant d'annoncer la boutique au public : clé Brevo en place (e-mail de
     confirmation et accusé de rétractation obligatoires), capital social,
     téléphone et médiateur renseignés dans les pages légales, et
     /api/shop-check qui répond « ready: true ». Voir BOUTIQUE-SETUP.md. */
  SHOP_ENABLED: true
};
