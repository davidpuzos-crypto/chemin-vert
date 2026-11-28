/* ==========================================================================
   Rattrapage des commandes — fonction PLANIFIÉE (toutes les 10 minutes)
   --------------------------------------------------------------------------
   Netlify l'exécute tout seul ; personne ne l'appelle.

   Pourquoi : après un paiement, SumUp affiche sa propre page de succès. Le
   client n'est PAS ramené automatiquement sur le site, et le webhook de SumUp
   peut se perdre. Sans ce passage régulier, un paiement encaissé pourrait ne
   jamais devenir une commande. Ici, on repasse sur chaque commande en attente
   et on redemande à SumUp où elle en est.

   Elle fait aussi le ménage : le site ne garde pas indéfiniment des paniers
   abandonnés, qui contiennent un nom et une adresse.
   ========================================================================== */

import {
  listerReferences, lireCommande, supprimerCommande, verifierEtTransmettre,
  relancerConfirmation, MAX_TENTATIVES
} from "../lib/commande.mjs";
import { rattraperRetractations } from "../lib/retractation.mjs";
import { sumupConfigured } from "../lib/sumup.mjs";

const MIN = 60 * 1000;
const HEURE = 60 * MIN;
const JOUR = 24 * HEURE;

// Une fonction planifiée est coupée à 30 secondes : on s'arrête avant, le
// passage suivant reprendra.
const BUDGET_MS = 20 * 1000;

// La page de paiement SumUp expire au bout de 30 minutes. Passé 90 minutes,
// une commande impayée ne le sera plus : inutile d'interroger SumUp en boucle.
const SURVEILLANCE_MS = 90 * MIN;
// Panier abandonné : effacé au bout d'un jour, après un dernier contrôle.
const CONSERVATION_IMPAYEE_MS = JOUR;
// Commande transmise : il n'en reste qu'une trace sans donnée personnelle
// (référence, montants), gardée un mois pour le suivi et le dédoublonnage.
const CONSERVATION_TRANSMISE_MS = 30 * JOUR;

export default async () => {
  const fin = new Response(null, { status: 204 });

  // Les rétractations d'abord, et même sans SumUp : un accusé de réception
  // en attente ne doit pas dépendre de l'état du paiement en ligne.
  try {
    const r = await rattraperRetractations();
    if (r.relancees || r.effacees) console.log("rattrapage rétractations:", JSON.stringify(r));
  } catch (err) {
    console.error("rattrapage: rétractations illisibles —", err.message);
  }

  if (!sumupConfigured()) return fin;

  const debut = Date.now();
  let refs;
  try {
    refs = await listerReferences();
  } catch (err) {
    console.error("rattrapage: liste des commandes illisible —", err.message);
    return fin;
  }

  const bilan = { commandes: refs.length, verifiees: 0, effacees: 0 };

  for (const ref of refs) {
    if (Date.now() - debut > BUDGET_MS) break;
    try {
      const cmd = await lireCommande(ref);
      if (!cmd) continue;
      const maintenant = Date.now();
      const age = maintenant - cmd.creeLe;

      if (cmd.etat === "transmise") {
        if (maintenant - (cmd.transmiseLe || cmd.creeLe) > CONSERVATION_TRANSMISE_MS) {
          await supprimerCommande(cmd);
          bilan.effacees++;
        } else if (cmd.adresse) {
          // Confirmation au client pas encore partie : nouvel essai, puis
          // effacement de ses coordonnées.
          await relancerConfirmation(ref);
        }
        continue;
      }

      // Encaissée mais mise de côté : jamais effacée, jamais traitée seule.
      if (cmd.etat === "anomalie") continue;

      // Payée, pas encore chez Printful : on réessaie, dans la limite prévue.
      if (cmd.etat === "payee") {
        if ((cmd.tentatives || 0) < MAX_TENTATIVES) {
          await verifierEtTransmettre(ref, "rattrapage");
          bilan.verifiees++;
        }
        continue;
      }

      // En attente de paiement.
      if (age < 2 * MIN) continue; // on laisse d'abord le webhook faire son travail
      if (age < SURVEILLANCE_MS) {
        await verifierEtTransmettre(ref, "rattrapage");
        bilan.verifiees++;
      } else if (age > CONSERVATION_IMPAYEE_MS) {
        // Dernier contrôle avant d'effacer : on ne supprime jamais une
        // commande dont on n'a pas pu vérifier qu'elle est restée impayée.
        const r = await verifierEtTransmettre(ref, "menage");
        bilan.verifiees++;
        if (!r.reessayer && ["attente", "echec", "expiree"].includes(r.etat)) {
          await supprimerCommande(cmd);
          bilan.effacees++;
        }
      }
    } catch (err) {
      console.error(`rattrapage ${ref}:`, err.message);
    }
  }

  if (bilan.verifiees || bilan.effacees) console.log("rattrapage:", JSON.stringify(bilan));
  return fin;
};

export const config = { schedule: "*/10 * * * *" };
