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

  /* Boutique. À false : le lien « Boutique » disparaît du menu et du pied de
     page, et la page affiche « la boutique ouvre bientôt » sans charger le
     catalogue Printful.

     Même fermée, elle reste utilisable à l'adresse boutique.html?apercu=1 :
     c'est le moyen d'essayer un vrai paiement avant d'ouvrir au public.

     À passer à true le jour de l'ouverture, une fois vérifié que
     /api/shop-check répond « ready: true » et qu'une commande d'essai est
     bien arrivée dans Printful. Voir BOUTIQUE-SETUP.md. */
  SHOP_ENABLED: false
};
