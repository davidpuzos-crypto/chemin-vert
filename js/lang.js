/* ==========================================================================
   Chemin Vert — retrouver sa langue
   --------------------------------------------------------------------------
   Chaque page existe à une adresse par langue (accueil.html en français,
   en/accueil.html en anglais…). Les adresses sans dossier de langue sont
   celles que l'on partage le plus, et celles qui existaient avant.

   Un visiteur qui a CHOISI une autre langue (sur la fleur ou dans le menu) et
   qui arrive par l'une de ces adresses est conduit à la même page dans sa
   langue, avant même qu'elle ne s'affiche.

   Rien d'autre ne déclenche ce renvoi : ni la langue du navigateur, ni une
   simple visite. Un moteur de recherche, qui ne mémorise rien, lit donc
   toujours chaque adresse dans sa propre langue.

   Chargé dans l'en-tête des pages en français uniquement. Fichier séparé :
   la politique de sécurité du site interdit les scripts écrits dans la page.
   ========================================================================== */

(function () {
  try {
    var html = document.documentElement;
    var ici = html.getAttribute("lang");
    var voulue = localStorage.getItem("cv_lang");
    if (!voulue || voulue === ici || !/^[a-z]{2}$/.test(voulue)) return;

    var de = document.querySelector('link[rel="alternate"][hreflang="' + ici + '"]');
    var vers = document.querySelector('link[rel="alternate"][hreflang="' + voulue + '"]');
    if (!de || !vers) return;   // pas de version dans cette langue : on reste ici

    // Chemin relatif entre les deux adresses : le renvoi fonctionne ainsi
    // sur n'importe quel domaine (site en ligne, aperçu, essai en local).
    var a = new URL(de.href).pathname.split("/");
    var b = new URL(vers.href).pathname.split("/");
    a.pop();
    var fichier = b.pop();
    var i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    var chemin = new Array(a.length - i + 1).join("../") + b.slice(i).concat(fichier).join("/");

    html.style.visibility = "hidden";   // pas d'éclair de français avant le renvoi
    location.replace(chemin + location.search + location.hash);
  } catch (e) { /* stockage indisponible : la page s'affiche telle quelle */ }
})();
