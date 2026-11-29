/* ==========================================================================
   Chemin Vert — Dessins
   --------------------------------------------------------------------------
   Tout ce qui est dessiné à la main sur le site et réutilisé d'une page à
   l'autre : la feuille, les pictogrammes des quinze valeurs, l'éventail et la
   rosace à quinze pétales.

   Ce fichier ne contient que du tracé (SVG) : aucun texte, aucune donnée.
   Les pages restent lisibles et fonctionnelles sans lui — app.js vérifie
   toujours que `Art` existe avant de s'en servir.
   ========================================================================== */

const Art = (() => {
  "use strict";

  /* ---------- La feuille (fond animé, emblème) ---------- */
  const LEAF =
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path fill="currentColor" d="M4 20C4 10 10 4 20 4c0 10-6 16-16 16z"/>' +
    '<path d="M4.6 19.4 15 9" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.1" stroke-linecap="round"/>' +
    "</svg>";

  /* ---------- Les quinze valeurs, une image chacune ----------
     Même ordre que I18N.values. Grille de 24, trait de 1,6, bouts ronds.
     Classe « f » : aplat pâle sous le trait ; classe « s » : aplat plein.
     Les images sont volontairement naturelles et universelles — une pousse,
     un soleil, un rameau d'olivier — sans aucun symbole religieux ni
     politique, à l'image du mouvement. */
  const GLYPHS = [
    /* 01 le Bien — une pousse : le bien se sème et grandit */
    '<path d="M12 21v-8.5M8 21h8"/>' +
    '<path class="f" d="M12 12.5C12 8.4 15.2 5 19.5 5c0 4.3-3.2 7.5-7.5 7.5z"/>' +
    '<path class="f" d="M12 16.5c0-3.3-2.6-6-6.5-6 0 3.5 2.8 6 6.5 6z"/>',

    /* 02 la Lumière — le soleil */
    '<circle class="f" cx="12" cy="12" r="4.2"/>' +
    '<path d="M12 2.6v2.6M12 18.8v2.6M2.6 12h2.6M18.8 12h2.6M5.35 5.35 7.2 7.2M16.8 16.8l1.85 1.85M5.35 18.65 7.2 16.8M16.8 7.2l1.85-1.85"/>',

    /* 03 la Paix — le rameau d'olivier */
    '<path d="M4.5 19.5C9 17.5 14.5 12 19.5 4.5"/>' +
    '<path class="f" d="M8 17.4Q3.7 15.8 5.2 11.4 9.5 13 8 17.4z"/>' +
    '<path class="f" d="M11.8 14.1Q15.5 11.6 17.8 15.4 14.1 17.9 11.8 14.1z"/>' +
    '<path class="f" d="M13.7 12.1Q9.4 10.9 10.6 6.6 14.9 7.8 13.7 12.1z"/>' +
    '<path class="f" d="M16.8 8.3Q20.2 6.6 21.6 10.2 18.2 11.9 16.8 8.3z"/>',

    /* 04 la Vérité — la boussole : ne pas perdre le nord */
    '<circle cx="12" cy="12" r="9"/>' +
    '<path class="f" d="m15.8 8.2-2.2 5.4-5.4 2.2 2.2-5.4z"/>' +
    '<circle class="s" cx="12" cy="12" r="1"/>',

    /* 05 la Beauté — la fleur */
    '<ellipse class="f" cx="12" cy="6.5" rx="2.7" ry="3.9"/>' +
    '<ellipse class="f" cx="12" cy="6.5" rx="2.7" ry="3.9" transform="rotate(72 12 12)"/>' +
    '<ellipse class="f" cx="12" cy="6.5" rx="2.7" ry="3.9" transform="rotate(144 12 12)"/>' +
    '<ellipse class="f" cx="12" cy="6.5" rx="2.7" ry="3.9" transform="rotate(216 12 12)"/>' +
    '<ellipse class="f" cx="12" cy="6.5" rx="2.7" ry="3.9" transform="rotate(288 12 12)"/>' +
    '<circle class="s" cx="12" cy="12" r="2.1"/>',

    /* 06 le Bonheur — le papillon */
    '<path d="M12 8.5v9.5M12 8.5C11.6 6.6 10.6 5.4 9 5M12 8.5c.4-1.9 1.4-3.1 3-3.5"/>' +
    '<path class="f" d="M12 10.2C9.8 6.6 5.6 5.6 4 8.2 2.6 10.6 5.4 13.6 12 13"/>' +
    '<path class="f" d="M12 10.2c2.2-3.6 6.4-4.6 8-2 1.4 2.4-1.4 5.4-8 4.8"/>' +
    '<path class="f" d="M12 13c-3.2.4-5.2 2-4.6 4.2.6 2 3.2 1.6 4.6-1.6"/>' +
    '<path class="f" d="M12 13c3.2.4 5.2 2 4.6 4.2-.6 2-3.2 1.6-4.6-1.6"/>',

    /* 07 l'Amour — le cœur */
    '<path class="f" d="M12 20.5C6 16.4 3 12.6 3 9.2 3 6.5 5 4.6 7.5 4.6c1.9 0 3.5 1 4.5 2.7 1-1.7 2.6-2.7 4.5-2.7 2.5 0 4.5 1.9 4.5 4.6 0 3.4-3 7.2-9 11.3z"/>',

    /* 08 la Tendresse — la plume */
    '<path class="f" d="M19.5 4.5c.8 5.2-1.2 9.6-5.2 12-2.3 1.4-4.9 1.7-7.3 1.1-.5-2.4-.1-5 1.4-7.3C10.9 6.4 14.6 4.3 19.5 4.5z"/>' +
    '<path d="M4.5 20 16 8.5M9.7 14.8h3.4M12.6 11.9h3.2"/>',

    /* 09 la Santé — la pomme */
    '<path class="f" d="M12 8.2c-1.6-1.3-4.6-1.2-6.1 1-1.6 2.4-.9 6.5 1.2 9 1.3 1.6 3.1 2 4.9 1 1.8 1 3.6.6 4.9-1 2.1-2.5 2.8-6.6 1.2-9-1.5-2.2-4.5-2.3-6.1-1z"/>' +
    '<path d="M12 8.2c0-1.8.6-3.2 2-4.2"/>' +
    '<path class="s" d="M14.4 5.4c1.3-1.5 3-1.9 4.6-1.3-.6 1.7-2.3 2.5-4.6 1.3z"/>',

    /* 10 la Sérénité — le soleil posé sur une eau calme */
    '<path class="f" d="M7 13a5 5 0 0 1 10 0z"/>' +
    '<path d="M3 13h18M4 16.6c1.4-.9 2.6-.9 4 0s2.6.9 4 0 2.6-.9 4 0 2.6.9 4 0M8 20.2c1.4-.9 2.6-.9 4 0s2.6.9 4 0"/>',

    /* 11 le Succès — le sommet atteint */
    '<path class="f" d="M2.5 20 9 9l4 6.4 2.4-3.6L21.5 20z"/>' +
    '<path d="M9 9V3.5"/>' +
    '<path class="s" d="M9 3.5l4.2 1.6L9 6.7z"/>',

    /* 12 la Dignité — l'arbre : droit, enraciné */
    '<path class="f" d="M12 14.5c-3.6 0-6-2.3-6-5.3C6 6.3 8.6 3.5 12 3.5s6 2.8 6 5.7c0 3-2.4 5.3-6 5.3z"/>' +
    '<path d="M12 21V10.5M12 13.2l-2.4-2.4M12 11.2l2.2-2.2M7.5 21h9"/>',

    /* 13 le Respect — deux personnes face à face, d'égal à égal */
    '<circle cx="7" cy="7.6" r="2.4"/><circle cx="17" cy="7.6" r="2.4"/>' +
    '<path d="M2.8 20v-2.6a4.2 4.2 0 0 1 4.2-4.2c1.2 0 2.2.5 3 1.2M21.2 20v-2.6a4.2 4.2 0 0 0-4.2-4.2c-1.2 0-2.2.5-3 1.2"/>' +
    '<path class="f" d="M9.2 17l2.8-1.7 2.8 1.7-2.8 1.7z"/>',

    /* 14 la Fraternité — ensemble */
    '<circle cx="12" cy="7" r="2.6"/>' +
    '<path class="f" d="M7.2 20v-1.8a4.8 4.8 0 0 1 9.6 0V20z"/>' +
    '<circle cx="5" cy="9.6" r="1.9"/><circle cx="19" cy="9.6" r="1.9"/>' +
    '<path d="M1.8 19.5v-1.2A3.3 3.3 0 0 1 5.2 15M22.2 19.5v-1.2a3.3 3.3 0 0 0-3.4-3.3"/>',

    /* 15 la Sincérité — la goutte d'eau : limpide */
    '<path class="f" d="M12 3.2c3.4 3.9 6.2 7.2 6.2 10.6a6.2 6.2 0 0 1-12.4 0C5.8 10.4 8.6 7.1 12 3.2z"/>' +
    '<path d="M9 14.2a3.1 3.1 0 0 0 2.6 3"/>'
  ];

  function glyph(i) {
    const g = GLYPHS[i];
    if (!g) return "";
    return '<svg class="vglyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + g + "</svg>";
  }

  /* ---------- Éventail : quinze pétales en demi-cercle ----------
     L'origine du repère est au pied de l'éventail : chaque pétale est tracé
     vers le haut, puis tourné par l'attribut SVG `transform` de son groupe
     (identique dans tous les navigateurs, contrairement à une rotation CSS
     autour de l'origine du repère). */
  const FAN_PETAL =
    "M0-34C-15-70-27-128-24-176-22-214-8-240 0-252 8-240 22-214 24-176 27-128 15-70 0-34Z";

  function fan(n) {
    const span = 168;                       // ouverture totale, en degrés
    const step = n > 1 ? span / (n - 1) : 0;
    let petals = "";
    for (let i = 0; i < n; i++) {
      const a = -span / 2 + step * i;
      petals += `<g transform="rotate(${a.toFixed(2)})"><path class="fan__petal" data-i="${i}" style="--i:${i}" d="${FAN_PETAL}"/></g>`;
    }
    return (
      '<svg viewBox="-260 -262 520 265" aria-hidden="true" focusable="false">' +
      "<defs>" +
      '<linearGradient id="fanGrad" gradientUnits="userSpaceOnUse" x1="0" y1="-252" x2="0" y2="-34">' +
      '<stop offset="0" stop-color="#c8ffd4"/><stop offset=".5" stop-color="#3fe890"/><stop offset="1" stop-color="#00a05c"/></linearGradient>' +
      '<linearGradient id="fanGradLit" gradientUnits="userSpaceOnUse" x1="0" y1="-252" x2="0" y2="-34">' +
      '<stop offset="0" stop-color="#83ff9b"/><stop offset=".45" stop-color="#00bd66"/><stop offset="1" stop-color="#006841"/></linearGradient>' +
      "</defs>" +
      petals +
      "</svg>" +
      '<span class="fan__sun"></span>'
    );
  }

  /* ---------- Rosace : la fleur entière, en filigrane ---------- */
  const ROS_PETAL =
    "M0-30C-22-74-40-140-36-196-33-238-14-268 0-284 14-268 33-238 36-196 40-140 22-74 0-30Z";

  function rosette(n) {
    const step = 360 / n;
    let back = "", front = "";
    for (let i = 0; i < n; i++) {
      back += `<path class="ros-petal ros-petal--back" transform="rotate(${(step * i + step / 2).toFixed(2)}) scale(1.04)" d="${ROS_PETAL}"/>`;
      front += `<path class="ros-petal" data-i="${i}" transform="rotate(${(step * i).toFixed(2)})" d="${ROS_PETAL}"/>`;
    }
    return (
      '<svg viewBox="-300 -300 600 600" aria-hidden="true" focusable="false">' +
      back + front +
      '<circle class="ros-ring" r="46"/><circle class="ros-ring" r="296"/>' +
      "</svg>"
    );
  }

  /* ---------- Drapeaux ----------
     Windows ne dessine pas les emoji-drapeaux : à la place du drapeau, le
     navigateur écrit deux lettres (« FR », « GB »…). On le détecte en
     dessinant un drapeau dans un canvas : s'il n'en sort aucun pixel coloré,
     ce sont des lettres. Dans ce cas, on affiche le code de la langue dans une
     petite pastille (classe .no-flags sur <html>), plus propre et plus juste
     que deux lettres orphelines. */
  let flagsOk = null;
  function flagsSupported() {
    if (flagsOk !== null) return flagsOk;
    flagsOk = true;
    try {
      const c = document.createElement("canvas");
      c.width = c.height = 20;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.textBaseline = "top";
      ctx.font = '14px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      ctx.fillStyle = "#000";
      ctx.fillText("🇫🇷", 0, 2);   // drapeau français
      const d = ctx.getImageData(0, 0, 20, 20).data;
      let colored = false;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 40 && (Math.abs(d[i] - d[i + 1]) > 40 || Math.abs(d[i + 1] - d[i + 2]) > 40)) { colored = true; break; }
      }
      flagsOk = colored;
    } catch (e) {
      flagsOk = true;   // dans le doute, on laisse les drapeaux
    }
    if (!flagsOk) document.documentElement.classList.add("no-flags");
    return flagsOk;
  }

  /** Le drapeau d'une langue, ou son code si les drapeaux ne s'affichent pas. */
  function flag(code, meta) {
    return flagsSupported() ? meta.flag : code.toUpperCase();
  }

  return { LEAF, glyph, fan, rosette, flag, flagsSupported };
})();
