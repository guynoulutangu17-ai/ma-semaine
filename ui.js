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

/* menu du bas : glisser le doigt d'un onglet à l'autre (suivi 1:1, projection de l'élan) */
(function () {
  var bar = document.getElementById("tablist"), pill = document.getElementById("pill");
  if (!bar || !pill || !window.PointerEvent) return;
  var tabs = [].slice.call(bar.querySelectorAll(".tab"));
  var down = null, hist = [], drag = false;
  function nearest(x) {
    var best = 0, d = 1e9;
    tabs.forEach(function (t, i) { var c = t.offsetLeft + t.offsetWidth / 2, k = Math.abs(c - x); if (k < d) { d = k; best = i; } });
    return best;
  }
  function local(e) { return e.clientX - bar.getBoundingClientRect().left; }
  bar.addEventListener("pointerdown", function (e) {
    if (e.button > 0) return;
    down = { x: e.clientX, id: e.pointerId }; hist = [{ x: e.clientX, t: e.timeStamp }]; drag = false;
  });
  bar.addEventListener("pointermove", function (e) {
    if (!down || e.pointerId !== down.id) return;
    hist.push({ x: e.clientX, t: e.timeStamp }); if (hist.length > 5) hist.shift();
    if (!drag) {
      if (Math.abs(e.clientX - down.x) < 10) return;
      drag = true; bar.setPointerCapture(e.pointerId); bar.classList.add("scrub"); pill.classList.add("drag");
    }
    var w = pill.offsetWidth, min = tabs[0].offsetLeft, max = tabs[tabs.length - 1].offsetLeft;
    var x = local(e) - w / 2;
    if (x < min) x = min - Math.min(24, (min - x) * 0.35);
    if (x > max) x = max + Math.min(24, (x - max) * 0.35);
    pill.style.transform = "translateX(" + x + "px)";
  });
  function end(e) {
    if (!down || (e && e.pointerId !== down.id)) return;
    var was = drag; down = null;
    if (!was) return;
    var a = hist[0], b = hist[hist.length - 1], v = b.t > a.t ? (b.x - a.x) / (b.t - a.t) * 1000 : 0;
    var proj = (b.x - bar.getBoundingClientRect().left) + (v / 1000) * 0.998 / (1 - 0.998) * 0.12; /* projection de l'élan, amortie */
    var i = nearest(proj), t = tabs[i];
    bar.classList.remove("scrub"); pill.classList.remove("drag");
    pill.style.width = t.offsetWidth + "px"; pill.style.transform = "translateX(" + t.offsetLeft + "px)";
    if (t.getAttribute("aria-selected") !== "true") t.click();
    var kill = function (ev) { ev.stopPropagation(); ev.preventDefault(); bar.removeEventListener("click", kill, true); };
    bar.addEventListener("click", kill, true); setTimeout(function () { bar.removeEventListener("click", kill, true); }, 60);
  }
  bar.addEventListener("pointerup", end);
  bar.addEventListener("pointercancel", end);
})();
