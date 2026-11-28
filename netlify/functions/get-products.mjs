/* ==========================================================================
   GET /api/get-products
   Renvoie le catalogue Printful au navigateur, SANS jamais exposer la clé.
   Tout nouveau produit ajouté dans Printful apparaît automatiquement.
   ========================================================================== */

import { getCatalog } from "../lib/printful.mjs";
import { paysAutorises } from "../lib/commande.mjs";

export default async (req) => {
  if (req.method !== "GET") {
    return Response.json({ error: "method_not_allowed" }, { status: 405 });
  }

  try {
    const { products, stale } = await getCatalog();
    return Response.json(
      // `countries` : pays proposés dans le formulaire de livraison. Le
      // serveur revérifie de toute façon le pays au moment du devis.
      { products, stale, countries: paysAutorises() },
      {
        headers: {
          // 60 s côté navigateur/CDN : c'est le cache serveur (10 min, dans
          // printful.mjs) qui protège le quota Printful. Garder cette valeur
          // basse évite qu'un visiteur voie un prix périmé après une mise à jour.
          "Cache-Control": "public, max-age=60, stale-while-revalidate=86400"
        }
      }
    );
  } catch (err) {
    console.error("get-products:", err.status, err.message);
    // On ne renvoie jamais le détail de l'erreur Printful au navigateur.
    return Response.json(
      { error: "catalog_unavailable", products: [] },
      { status: 503 }
    );
  }
};
