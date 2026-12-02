/* Ma semaine : compléments d'interface de la refonte (ui.css). N'altère aucune donnée.
   - sépare la ligne « date / professeur » de la carte du prochain cours (pour y mettre des icônes) ;
   - raccourci « Mes rappels » de la cloche. */
(function () {
  "use strict";
  var hs = document.getElementById("hs");
  function split() {
    if (!hs || hs.childNodes.length !== 1 || hs.firstChild.nodeType !== 3) return;
    var t = hs.textContent, i = t.indexOf(" avec ");
    if (i < 0) return;
    var d = document.createElement("span"), w = document.createElement("span");
    d.className = "hs-date"; w.className = "hs-who";
    d.textContent = t.slice(0, i); w.textContent = t.slice(i + 6);
    hs.textContent = "";
    hs.appendChild(d); hs.appendChild(w);
    /* heure de début affichée en filigrane dans la carte (décoratif) */
    var hero = document.getElementById("hero"), m = /(\d{1,2}h\d{2}) à \d{1,2}h\d{2}/.exec(d.textContent);
    if (hero) { if (m) hero.setAttribute("data-start", m[1]); else hero.removeAttribute("data-start"); }
  }
  if (hs && window.MutationObserver) { new MutationObserver(split).observe(hs, { childList: true }); split(); }

  /* Cours déjà terminés aujourd'hui : classe « past » (le cours en cours garde « now », posé par l'application). */
  var blocks = document.getElementById("blocks");
  function markPast() {
    if (!blocks) return;
    var t = new Date(), midnight = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime(), now = t.getTime();
    Array.prototype.forEach.call(blocks.querySelectorAll(".block"), function (b) {
      var day = Number(b.getAttribute("data-date")), end = Number(b.getAttribute("data-e"));
      b.classList.toggle("past", day === midnight && isFinite(end) && now >= day + end * 60000);
    });
  }
  if (blocks && window.MutationObserver) { new MutationObserver(markPast).observe(blocks, { childList: true }); markPast(); setInterval(markPast, 30000); }

  var bell = document.getElementById("bell");
  if (bell) bell.addEventListener("click", function () {
    var tab = document.getElementById("t-horaire");
    if (tab && tab.getAttribute("aria-selected") !== "true") tab.click();
    var v = document.getElementById("v-day");
    if (v && v.getAttribute("aria-pressed") !== "true") v.click();
    setTimeout(function () {
      var c = document.getElementById("remcard");
      if (c) { c.scrollIntoView({ behavior: "smooth", block: "center" }); var i = document.getElementById("reminput"); if (i) i.focus({ preventScroll: true }); }
    }, 120);
  });
})();
