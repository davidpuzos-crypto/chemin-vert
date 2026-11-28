/* ==========================================================================
   Chemin Vert — rétractation en ligne
   --------------------------------------------------------------------------
   Le client indique son nom, sa commande et une adresse e-mail, puis confirme.
   Le serveur enregistre la déclaration et lui envoie un accusé de réception
   avec la date et l'heure.

   Si cet e-mail ne peut pas partir, la page le dit et propose au client
   d'envoyer lui-même le message : on ne lui laisse jamais croire qu'il a une
   preuve qu'il n'a pas.
   ========================================================================== */

(function () {
  "use strict";

  const form = document.getElementById("wdForm");
  if (!form) return;

  const done = document.getElementById("wdDone");
  const msg = document.getElementById("wdMsg");
  const submit = document.getElementById("wdSubmit");
  const FIELDS = ["name", "order", "email", "details"];
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;   // même règle que le serveur

  const t = (k) => (typeof I18nEngine !== "undefined" ? I18nEngine.get(k) : k);
  const field = (name) => form.elements[name];
  const lire = () => Object.fromEntries(FIELDS.map(f => [f, (field(f).value || "").trim()]));

  // Arrivée depuis l'e-mail de confirmation : la commande est déjà indiquée.
  const ref = (new URLSearchParams(location.search).get("ref") || "").trim().toUpperCase();
  if (/^CV-[2-9A-HJ-NP-Z]{10}$/.test(ref)) field("order").value = ref;

  function marquer(fautifs) {
    FIELDS.forEach(f => {
      const el = field(f);
      const ko = fautifs.includes(f);
      el.closest(".field")?.classList.toggle("field--err", ko);
      if (ko) el.setAttribute("aria-invalid", "true");
      else el.removeAttribute("aria-invalid");
    });
    if (fautifs.length) field(fautifs[0]).focus();
  }

  function verifier(d) {
    const fautifs = [];
    if (d.name.length < 2) fautifs.push("name");
    if (d.order.length < 3) fautifs.push("order");
    if (d.email.length < 6 || !EMAIL_RE.test(d.email) || d.email.includes("/")) fautifs.push("email");
    return fautifs;
  }

  const dateHeure = (ms) => {
    try {
      return new Intl.DateTimeFormat(I18nEngine.current, { dateStyle: "long", timeStyle: "medium" }).format(new Date(ms));
    } catch { return new Date(ms).toLocaleString(); }
  };

  let recu = null;   // { d, id, at, envoye } une fois la déclaration reçue

  /* Rendu de la confirmation. Rejoué à chaque changement de langue. */
  function afficherRecu() {
    if (!recu) return;
    const { d, id, at, envoye } = recu;
    document.getElementById("wdDoneText").textContent =
      envoye ? t("wd.done_d").replace("{email}", d.email) : t("wd.nomail_d");
    document.getElementById("wdRef").textContent = id;
    document.getElementById("wdDate").textContent = dateHeure(at);

    // Pas d'accusé par e-mail : le client envoie lui-même sa déclaration, ce
    // qui lui en laisse une copie datée dans sa propre messagerie.
    const lien = document.getElementById("wdMailto");
    lien.hidden = envoye;
    if (!envoye) {
      const corps = [
        "Je vous notifie par la présente ma rétractation du contrat portant sur la commande ci-dessous.",
        "",
        `Commande : ${d.order}`,
        `Nom : ${d.name}`,
        `Adresse e-mail : ${d.email}`,
        ...(d.details ? [`Précisions : ${d.details}`] : []),
        `Référence de la demande en ligne : ${id}`,
        `Date : ${new Date(at).toISOString()}`
      ].join("\n");
      lien.href = "mailto:contact@cheminvert.org?subject=" +
        encodeURIComponent(`Rétractation, commande ${d.order}`) + "&body=" + encodeURIComponent(corps);
    }
  }

  form.addEventListener("input", e => {
    e.target.closest(".field")?.classList.remove("field--err");
    e.target.removeAttribute("aria-invalid");
    // Dernier champ corrigé : le message d'erreur n'a plus lieu d'être.
    if (!form.querySelector(".field--err")) msg.textContent = "";
  });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (submit.disabled) return;

    const d = lire();
    const fautifs = verifier(d);
    marquer(fautifs);
    if (fautifs.length) { msg.textContent = t("wd.err"); return; }

    submit.disabled = true;
    submit.classList.add("is-loading");
    msg.textContent = "";
    try {
      const res = await fetch("/api/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...d, lang: I18nEngine.current })
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.id) {
        recu = { d, id: data.id, at: Number(data.at) || Date.now(), envoye: data.status === "sent" };
        afficherRecu();
        form.hidden = true;
        done.hidden = false;
        done.classList.add("in");
        done.focus();
        return;
      }
      if (data.error === "invalid" && Array.isArray(data.fields)) {
        marquer(data.fields);
        msg.textContent = t("wd.err");
      } else {
        msg.textContent = res.status === 429 ? t("shop.err_rate") : t("wd.fail");
      }
    } catch {
      msg.textContent = t("wd.fail");
    }
    submit.disabled = false;
    submit.classList.remove("is-loading");
  });

  document.addEventListener("langchange", afficherRecu);
})();
