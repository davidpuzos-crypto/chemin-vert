/* ==========================================================================
   Chemin Vert — déclarations de rétractation (côté SERVEUR uniquement)
   --------------------------------------------------------------------------
   Depuis le 19 juin 2026 (articles L. 221-21 et D. 221-5 du code de la
   consommation), un site qui vend en ligne doit permettre de se rétracter en
   ligne, et envoyer au client un ACCUSÉ DE RÉCEPTION qui reprend le contenu
   de sa déclaration ainsi que la date et l'heure de son envoi.

   Une déclaration est enregistrée, puis deux messages partent : l'accusé de
   réception au client, et une copie au vendeur. Si l'envoi échoue, la
   déclaration reste enregistrée et l'envoi est retenté par le passage de
   rattrapage : une rétractation ne doit jamais se perdre.
   ========================================================================== */

import { randomInt } from "node:crypto";
import { emailValid, normalizeEmail } from "./guard.mjs";
import { lire, ecrire, effacer, lister } from "./magasin.mjs";
import { mailConfigured, envoyer, boiteVendeur } from "./courriel.mjs";
import { courrielAccuseRetractation, courrielRetractationVendeur } from "./messages.mjs";

const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const net = (v) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();

function nouvelIdentifiant() {
  let s = "RT-";
  for (let i = 0; i < 8; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

/** Valide la déclaration saisie. Renvoie les champs fautifs le cas échéant. */
export function lireDeclaration(brut) {
  const d = {
    name: net(brut?.name),
    order: net(brut?.order),
    email: normalizeEmail(brut?.email),
    details: net(brut?.details),
    lang: /^[a-z]{2}$/.test(String(brut?.lang || "")) ? brut.lang : "fr"
  };
  const fautifs = [];
  if (d.name.length < 2 || d.name.length > 80) fautifs.push("name");
  // Numéro de commande, ou à défaut sa date : le client n'a pas forcément le
  // numéro sous la main, et la loi interdit de lui compliquer la tâche.
  if (d.order.length < 3 || d.order.length > 60) fautifs.push("order");
  if (!emailValid(d.email)) fautifs.push("email");
  if (d.details.length > 600) fautifs.push("details");
  if (fautifs.length) return { ok: false, fields: fautifs };
  if (!d.details) delete d.details;
  return { ok: true, declaration: d };
}

/** Envoie ce qui n'est pas encore parti. Renvoie true si quelque chose a changé. */
export async function envoyerMessages(d) {
  if (!mailConfigured()) return false;
  let change = false;
  if (!d.accuse) {
    try {
      await envoyer({ to: d.email, toName: d.name, ...courrielAccuseRetractation(d) });
      d.accuse = true;
      change = true;
    } catch (err) {
      console.error(`rétractation ${d.id}: accusé de réception non envoyé —`, err.message);
    }
  }
  if (!d.avis) {
    try {
      await envoyer({ to: boiteVendeur(), replyTo: d.email, ...courrielRetractationVendeur(d) });
      d.avis = true;
      change = true;
    } catch (err) {
      console.error(`[ALERTE RÉTRACTATION] ${d.id}: le vendeur n'a pas pu être prévenu —`, err.message);
    }
  }
  return change;
}

/**
 * Enregistre une déclaration et envoie les deux messages.
 * @returns {Promise<{enregistree:boolean, declaration:object}>}
 */
export async function recevoirDeclaration(valide) {
  const d = { ...valide, id: nouvelIdentifiant(), at: Date.now(), accuse: false, avis: false };

  let enregistree = false;
  try {
    await ecrire(`retractations/${d.id}`, d);
    enregistree = true;
  } catch (err) {
    console.error(`[ALERTE RÉTRACTATION] ${d.id}: enregistrement impossible —`, err.message);
  }

  if (await envoyerMessages(d)) {
    try { await ecrire(`retractations/${d.id}`, d); } catch { /* déjà journalisé */ }
  }

  // Trace minimale dans les journaux, sans donnée personnelle.
  console.log(`rétractation ${d.id}: reçue | accusé: ${d.accuse} | vendeur prévenu: ${d.avis} | enregistrée: ${enregistree}`);
  return { enregistree, declaration: d };
}

/* Passage de rattrapage : renvoyer ce qui n'est pas parti, puis faire le
   ménage. Une déclaration est gardée 90 jours, le temps de traiter le retour
   et le remboursement ; les messages envoyés en restent la trace durable. */
const CONSERVATION_MS = 90 * 24 * 60 * 60 * 1000;

export async function rattraperRetractations() {
  const bilan = { relancees: 0, effacees: 0 };
  for (const id of await lister("retractations/")) {
    try {
      const d = await lire(`retractations/${id}`);
      if (!d) continue;
      if (Date.now() - d.at > CONSERVATION_MS) {
        await effacer(`retractations/${id}`);
        bilan.effacees++;
      } else if ((!d.accuse || !d.avis) && await envoyerMessages(d)) {
        await ecrire(`retractations/${id}`, d);
        bilan.relancees++;
      }
    } catch (err) {
      console.error(`rattrapage rétractation ${id}:`, err.message);
    }
  }
  return bilan;
}
