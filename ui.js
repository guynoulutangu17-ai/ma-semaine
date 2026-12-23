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

/* feuilles : glisser vers le bas pour fermer (suivi 1:1, élan projeté, retour en ressort) */
(function () {
  var box = null, y0 = 0, dy = 0, hist = [], on = false;
  function overlay() { return box && box.closest(".imp"); }
  document.addEventListener("touchstart", function (e) {
    var b = e.target.closest && e.target.closest(".imp-box");
    if (!b || e.touches.length !== 1 || b.scrollTop > 0) { box = null; return; }
    var r = b.getBoundingClientRect(), t = e.touches[0];
    if (t.clientY - r.top > 56) { box = null; return; } /* on attrape la feuille par le haut */
    box = b; y0 = t.clientY; dy = 0; on = false; hist = [{ y: t.clientY, t: e.timeStamp }];
  }, { passive: true });
  document.addEventListener("touchmove", function (e) {
    if (!box) return;
    var t = e.touches[0]; dy = t.clientY - y0;
    hist.push({ y: t.clientY, t: e.timeStamp }); if (hist.length > 5) hist.shift();
    if (!on) { if (dy < 10) return; on = true; box.style.animation = "none"; box.style.transition = "none"; }
    e.preventDefault();
    var m = dy > 0 ? dy : -Math.min(20, -dy * 0.3);
    box.style.transform = "translateY(" + m + "px)";
    var o = overlay(); if (o) o.style.opacity = String(Math.max(0.2, 1 - m / (box.offsetHeight * 1.2)));
  }, { passive: false });
  function end() {
    if (!box || !on) { box = null; return; }
    var b = box, o = overlay(); box = null; on = false;
    var a = hist[0], z = hist[hist.length - 1], v = z.t > a.t ? (z.y - a.y) / (z.t - a.t) * 1000 : 0;
    var proj = dy + (v / 1000) * 0.998 / (1 - 0.998) * 0.12;
    function reset() { b.style.transition = b.style.transform = b.style.animation = ""; if (o) o.style.opacity = ""; }
    if (proj > b.offsetHeight * 0.4) {
      b.style.transition = "transform .3s cubic-bezier(.32,.72,0,1)"; b.style.transform = "translateY(105%)";
      setTimeout(function () {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        setTimeout(reset, 50);
      }, 220);
    } else {
      b.style.transition = "transform .45s cubic-bezier(.32,.72,0,1)"; b.style.transform = "";
      if (o) o.style.opacity = "";
      setTimeout(reset, 460);
    }
  }
  document.addEventListener("touchend", end); document.addEventListener("touchcancel", end);
  /* Actions au clavier (flèches, [ ], T, 1 2 3) : pas d'animation de changement de jour ou d'onglet.
     La classe est posée avant que l'application réagisse (phase de capture) et retirée au prochain toucher/clic. */
  var kbdTimer;
  document.addEventListener("keydown", function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var k = e.key;
    if (k === "ArrowLeft" || k === "ArrowRight" || k === "[" || k === "]" || k === "t" || k === "T" || k === "1" || k === "2" || k === "3" || k === "Home" || k === "End") {
      document.documentElement.classList.add("kbd-nav");
      clearTimeout(kbdTimer);
      kbdTimer = setTimeout(function () { document.documentElement.classList.remove("kbd-nav"); }, 600);
    }
  }, true);
  document.addEventListener("pointerdown", function () { document.documentElement.classList.remove("kbd-nav"); }, true);

  /* Compte à rebours : les secondes ne s'affichent que dans les 10 dernières minutes.
     Avant, le grand chiffre bouge toutes les secondes pour rien. On lit les valeurs déjà affichées par l'application. */
  var count = document.getElementById("count");
  function secsVisibility() {
    if (!count) return;
    var n = function (id) { var el = document.getElementById(id); return el ? parseInt(el.textContent, 10) || 0 : 0; };
    var soon = n("c-d") === 0 && n("c-h") === 0 && n("c-m") < 10;
    if (count.classList.contains("no-secs") === soon) count.classList.toggle("no-secs", !soon);
  }
  if (count) {
    count.classList.add("no-secs");
    if (window.MutationObserver) new MutationObserver(secsVisibility).observe(count, { childList: true, characterData: true, subtree: true });
    secsVisibility();
  }

})();

/* menu du bas : sa hauteur réelle (grande police, barre système) réserve la place en fin de page */
(function () {
  "use strict";
  var bar = document.querySelector(".tabs");
  if (!bar) return;
  function measure() { if (bar.offsetHeight) document.documentElement.style.setProperty("--nav-h", bar.offsetHeight + "px"); }
  measure();
  if (window.ResizeObserver) new ResizeObserver(measure).observe(bar);
  else window.addEventListener("resize", measure);
})();

/* Minuteur en marche : le temps restant s'affiche sur l'onglet Étude, visible depuis les autres écrans.
   Aucun second minuteur : on recopie le temps affiché par l'application. */
(function () {
  "use strict";
  var time = document.getElementById("ftime"), go = document.getElementById("fgo"), tab = document.getElementById("t-etude");
  var label = tab && tab.querySelector("span");
  if (!time || !go || !label || !window.MutationObserver) return;
  var name = label.textContent;
  function sync() {
    var on = go.getAttribute("aria-label") === "Mettre en pause";
    var text = on ? time.textContent : name;
    if (label.textContent !== text) label.textContent = text;
    tab.classList.toggle("timing", on);
    if (on) tab.setAttribute("aria-label", name + ", minuteur en marche, " + time.textContent);
    else tab.removeAttribute("aria-label");
  }
  new MutationObserver(sync).observe(time, { childList: true, characterData: true, subtree: true });
  new MutationObserver(sync).observe(go, { attributes: true, attributeFilter: ["aria-label"] });
  sync();
})();
