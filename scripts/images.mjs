#!/usr/bin/env node
/* ==========================================================================
   Chemin Vert — images d'aperçu de partage et icônes
   --------------------------------------------------------------------------
   Fabrique, à partir des couleurs, des polices et des textes du site :

     assets/partage/chemin-vert-xx.jpg   l'image affichée quand une page est
                                         partagée (Facebook, WhatsApp,
                                         LinkedIn, X…), une par langue, avec
                                         le slogan traduit
     favicon.svg, favicon.ico            l'icône de l'onglet et des résultats
                                         de recherche
     apple-touch-icon.png                l'icône de l'écran d'accueil (iPhone)
     assets/icones/                      les icônes de l'écran d'accueil
                                         (Android) et le logo carré

   À relancer seulement si le slogan (« footer.tagline » dans js/i18n.js) ou
   la sphère du mouvement change :

       node scripts/images.mjs

   Contrairement à scripts/pages.mjs, ce script a besoin d'un navigateur :
   il utilise Playwright (npm install --no-save playwright, puis
   npx playwright install chromium). Les images produites sont enregistrées
   dans le dépôt : Netlify n'a pas à les refaire.
   ========================================================================== */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const RACINE = path.resolve(ICI, "..");

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)("playwright"));
} catch {
  console.error("Playwright est introuvable. Installez-le :\n  npm install --no-save playwright\n  npx playwright install chromium");
  process.exit(1);
}

// Les textes du site
const bac = vm.createContext({ window: {} });
vm.runInContext(fs.readFileSync(path.join(RACINE, "js/i18n.js"), "utf8"), bac);
const I18N = vm.runInContext("I18N", bac);

/* La sphère du mouvement : même dessin que l'emblème du site. */
const SPHERE =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">` +
  `<defs><radialGradient id="g" cx="38%" cy="30%" r="78%">` +
  `<stop offset="0" stop-color="#c9ffd6"/><stop offset=".34" stop-color="#17d978"/>` +
  `<stop offset=".78" stop-color="#008651"/><stop offset="1" stop-color="#00382a"/>` +
  `</radialGradient></defs>` +
  `<circle cx="16" cy="16" r="15.5" fill="url(#g)"/>` +
  `<ellipse cx="11.5" cy="9.5" rx="4.4" ry="2.8" fill="#fff" fill-opacity=".75" transform="rotate(-24 11.5 9.5)"/>` +
  `</svg>`;

const ecrire = (f, contenu) => {
  const cible = path.join(RACINE, f);
  fs.mkdirSync(path.dirname(cible), { recursive: true });
  fs.writeFileSync(cible, contenu);
  console.log(`  ${f}  (${Math.round(fs.statSync(cible).size / 1024)} Ko)`);
};

/* Un fichier .ico n'est qu'une enveloppe : un petit sommaire, puis des images
   PNG telles quelles. */
function ico(images) {
  const sommaire = Buffer.alloc(6 + 16 * images.length);
  sommaire.writeUInt16LE(0, 0); sommaire.writeUInt16LE(1, 2); sommaire.writeUInt16LE(images.length, 4);
  let position = sommaire.length;
  images.forEach(({ taille, png }, i) => {
    const o = 6 + 16 * i;
    sommaire.writeUInt8(taille === 256 ? 0 : taille, o);
    sommaire.writeUInt8(taille === 256 ? 0 : taille, o + 1);
    sommaire.writeUInt16LE(1, o + 4);          // plans
    sommaire.writeUInt16LE(32, o + 6);         // bits par pixel
    sommaire.writeUInt32LE(png.length, o + 8);
    sommaire.writeUInt32LE(position, o + 12);
    position += png.length;
  });
  return Buffer.concat([sommaire, ...images.map(i => i.png)]);
}

const navigateur = await chromium.launch();

/* ---------- Images d'aperçu de partage ---------- */
console.log("Images d'aperçu de partage :");
{
  const page = await navigateur.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  for (const [lang, meta] of Object.entries(I18N.languages)) {
    await page.goto(pathToFileURL(path.join(ICI, "partage.html")).href);
    await page.evaluate(({ lang, dir, slogan }) => {
      document.documentElement.lang = lang;
      const s = document.getElementById("slogan");
      s.textContent = slogan;
      s.dir = dir;
    }, { lang, dir: meta.dir, slogan: I18N.t[lang]["footer.tagline"] });
    await page.evaluate(() => document.fonts.ready);
    // Le slogan tient sur une ligne quand il le peut ; sinon il se pose sur
    // deux lignes équilibrées, et l'adresse descend d'autant.
    await page.evaluate(async () => {
      const s = document.getElementById("slogan");
      let taille = parseFloat(getComputedStyle(s).fontSize);
      const depart = taille;
      const lignes = () => Math.round(s.getBoundingClientRect().height / (taille * 1.3));
      while (lignes() > 1 && taille > depart - 6) { taille -= 1; s.style.fontSize = taille + "px"; }
      if (lignes() > 1) {
        taille = depart - 4; s.style.fontSize = taille + "px"; s.style.top = "366px";
        document.querySelector(".adresse").style.top = "494px";
      }
      await document.fonts.ready;
    });
    await page.waitForTimeout(150);
    ecrire(`assets/partage/chemin-vert-${lang}.jpg`, await page.screenshot({ type: "jpeg", quality: 90 }));
  }
  await page.close();
}

/* ---------- Icônes ---------- */
console.log("Icônes :");
{
  const page = await navigateur.newPage({ deviceScaleFactor: 1 });
  /* `marge` : part de l'image laissée vide autour de la sphère.
     `fond`  : couleur de fond, ou rien pour un fond transparent. */
  const rendre = async (taille, { marge = 0, fond = null } = {}) => {
    await page.setViewportSize({ width: taille, height: taille });
    const cote = Math.round(taille * (1 - 2 * marge));
    await page.setContent(
      `<body style="margin:0;width:${taille}px;height:${taille}px;display:grid;place-items:center;` +
      `background:${fond || "transparent"}"><div style="width:${cote}px;height:${cote}px">${SPHERE}</div></body>`);
    return page.screenshot({ type: "png", omitBackground: !fond });
  };

  ecrire("favicon.svg", SPHERE + "\n");
  const pngs = [];
  for (const taille of [16, 32, 48]) pngs.push({ taille, png: await rendre(taille) });
  ecrire("favicon.ico", ico(pngs));

  const clair = "radial-gradient(circle at 50% 40%, #ffffff, #e2ffe8)";
  ecrire("apple-touch-icon.png", await rendre(180, { marge: 0.13, fond: clair }));
  ecrire("assets/icones/icone-192.png", await rendre(192));
  ecrire("assets/icones/icone-512.png", await rendre(512));
  // Icône « adaptative » d'Android : le système la découpe en rond ou en
  // carré arrondi, la sphère reste donc dans la zone toujours visible.
  ecrire("assets/icones/icone-adaptative-512.png", await rendre(512, { marge: 0.2, fond: clair }));
  await page.close();
}

await navigateur.close();
console.log("Terminé. Relancez ensuite : node scripts/pages.mjs");
