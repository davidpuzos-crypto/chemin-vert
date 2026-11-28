/* ==========================================================================
   Chemin Vert — stockage de la boutique (Netlify Blobs)
   --------------------------------------------------------------------------
   orders/<référence>        une commande
   checkouts/<id SumUp>      → référence (le webhook ne donne que l'id SumUp)
   locks/<référence>         verrou pendant la transmission à Printful
   retractations/<id>        une déclaration de rétractation
   catalog                   cache du catalogue Printful (voir printful.mjs)
   ========================================================================== */

import { getStore } from "@netlify/blobs";

const MAGASIN = "chemin-vert-shop";
let magasinDeTest = null;

/** Réservé aux tests : remplace Netlify Blobs par un magasin en mémoire. */
export function utiliserMagasinDeTest(m) { magasinDeTest = m; }

function magasin(consistency) {
  if (magasinDeTest) return magasinDeTest;
  return consistency ? getStore({ name: MAGASIN, consistency }) : getStore(MAGASIN);
}

/* Lecture « forte » : par défaut, Netlify Blobs peut servir une valeur vieille
   de plusieurs dizaines de secondes. Pour une commande, lire un état périmé
   ferait transmettre deux fois la même commande. */
export async function lire(cle) {
  try {
    return await magasin("strong").get(cle, { type: "json" });
  } catch (err) {
    if (err?.name !== "BlobsConsistencyError") throw err;
    return await magasin().get(cle, { type: "json" });
  }
}
export const ecrire = (cle, valeur) => magasin().setJSON(cle, valeur);
export const effacer = (cle) => magasin().delete(cle);

/** Identifiants rangés sous un préfixe (« orders/ » → liste des références). */
export async function lister(prefixe) {
  const { blobs } = await magasin().list({ prefix: prefixe });
  return (blobs || []).map(b => b.key.slice(prefixe.length)).filter(Boolean);
}
