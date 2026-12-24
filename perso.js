/* Ma semaine : notes personnelles par matière et rappels détaillés.
   Notes : clé "ma-semaine-notes" [{id, sub, text, ts, up}]. L'ancienne note (champ "note" du planning) n'est pas touchée.
   Rappels : ils gardent leur format {id, t, done} ; la catégorie et l'heure sont à part, clé "ma-semaine-rappels-infos" {id: {c, h}}.
   Un rappel sans date est rangé sous le jour "sans-date". Tout fonctionne sans Internet. */
(function () {
  "use strict";
  var NOTES = "ma-semaine-notes", INFOS = "ma-semaine-rappels-infos", NODATE = "sans-date";
  var SUBJECTS = [
    ["ele", "Électricité"], ["alg", "Algorithmique"], ["mtu", "MTU"], ["inf", "Informatique générale"], ["ana", "Analyse infinitésimale"], ["", "Autre"]
  ];
  var CATS = [["devoir", "Devoir"], ["interro", "Interrogation"], ["livre", "Livre"], ["materiel", "Matériel"], ["", "Autre"]];
  var FULL = "Impossible d'enregistrer : le stockage du téléphone est plein ou bloqué.";

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") el.textContent = attrs[k]; else if (k === "class") el.className = attrs[k]; else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }
  function options(select, list) { list.forEach(function (o) { select.appendChild(h("option", { value: o[0], text: o[1] })); }); }
  function label(list, key) { for (var i = 0; i < list.length; i++) if (list[i][0] === key) return list[i][1]; return "Autre"; }
  function newId(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function plain(s) { s = String(s || "").toLowerCase(); return s.normalize ? s.normalize("NFD").replace(/[\u0300-\u036f]/g, "") : s; }
  function stored(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }
  function write(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch (e) { return false; } }
  /* Une valeur illisible n'est jamais écrasée sans copie. */
  function protect(key, ok) {
    try {
      var raw = localStorage.getItem(key);
      if (raw != null && !ok(stored(key))) localStorage.setItem(key + "-illisible-" + Date.now().toString(36), raw);
    } catch (e) {}
  }
  protect(NOTES, Array.isArray);
  protect(INFOS, function (v) { return v && typeof v === "object" && !Array.isArray(v); });

  /* ---------- fenêtres (même style que les autres feuilles de l'application) ---------- */
  var open = [];
  function makeSheet(id, title, beforeClose) {
    var head = h("h2", { id: id + "-title", text: title });
    var box = h("div", { class: "imp-box" }, [head]);
    var el = h("div", { class: "imp perso-sheet", id: id, role: "dialog", "aria-modal": "true", "aria-labelledby": id + "-title", hidden: "" }, [box]);
    document.body.appendChild(el);
    var lastFocus = null;
    var sheet = {
      el: el, box: box, head: head,
      show: function () { lastFocus = document.activeElement; el.hidden = false; open.push(sheet); },
      close: function (force) {
        if (el.hidden || (!force && beforeClose && beforeClose() === false)) return;
        el.hidden = true; open = open.filter(function (s) { return s !== sheet; });
        if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
      }
    };
    el.addEventListener("click", function (e) { if (e.target === el) sheet.close(); });
    return sheet;
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && open.length) { e.preventDefault(); e.stopImmediatePropagation(); open[open.length - 1].close(); }
  }, true);

  function twoTaps(btn, text, action) {
    var timer = null;
    function reset() { clearTimeout(timer); timer = null; btn.textContent = text; }
    btn.addEventListener("click", function () {
      if (!timer) { btn.textContent = "Confirmer la suppression"; timer = setTimeout(reset, 4000); return; }
      reset(); action();
    });
    return reset;
  }

  /* ============ notes par matière ============ */
  (function () {
    var old = document.getElementById("note");
    var card = old && old.closest(".card");
    if (!card) return;

    var search = h("input", { type: "search", class: "perso-field", id: "perso-search", placeholder: "Chercher une note", "aria-label": "Chercher une note", autocomplete: "off" });
    var add = h("button", { type: "button", class: "btn primary perso-add", id: "perso-new", text: "Nouvelle note" });
    var listEl = h("div", { id: "perso-list" });
    card.appendChild(h("div", { id: "perso-notes" }, [
      h("h4", { class: "perso-h", text: "Notes par matière" }),
      h("p", { class: "cours-hint", text: "Elles s'enregistrent toutes seules et restent sur ce téléphone." }),
      add, search, listEl
    ]));

    function load() { var v = stored(NOTES); return Array.isArray(v) ? v.filter(function (n) { return n && n.id; }) : []; }

    function render() {
      var all = load(), q = plain(search.value.trim());
      search.hidden = all.length < 2 && !q;
      listEl.textContent = "";
      if (!all.length) { listEl.appendChild(h("p", { class: "cours-empty", text: "Aucune note par matière pour l'instant." })); return; }
      var list = all.filter(function (n) { return !q || plain(label(SUBJECTS, n.sub || "") + " " + n.text).indexOf(q) >= 0; });
      if (!list.length) { listEl.appendChild(h("p", { class: "cours-empty", text: "Aucune note ne contient « " + search.value.trim() + " »." })); return; }
      list.sort(function (a, b) { return (b.up || b.ts || 0) - (a.up || a.ts || 0); });
      var known = SUBJECTS.map(function (s) { return s[0]; });
      SUBJECTS.forEach(function (s) {
        var items = list.filter(function (n) { var k = known.indexOf(n.sub || "") < 0 ? "" : n.sub || ""; return k === s[0]; });
        if (!items.length) return;
        listEl.appendChild(h("h4", { class: "cours-sub s-" + (s[0] || "none"), text: s[1] + " (" + items.length + ")" }));
        items.forEach(function (n) {
          var lines = String(n.text || "").trim().split("\n");
          var d = new Date(n.up || n.ts).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
          var rest = lines.slice(1).join(" ").trim();
          var b = h("button", { type: "button", class: "cours-item perso-item s-" + (s[0] || "none") }, [
            h("span", { class: "cours-meta" }, [h("b", { text: lines[0].slice(0, 70) || "Note vide" }), h("span", { text: d + (rest ? " · " + rest.slice(0, 90) : "") })])
          ]);
          b.addEventListener("click", function () { edit(n); });
          listEl.appendChild(b);
        });
      });
    }

    var current = null, timer = null, failed = false;
    var sheet = makeSheet("perso-note", "Note", function () {
      /* première fermeture après un échec : on garde la fenêtre ouverte pour que le texte puisse être copié */
      if (!commit() && !failed) { failed = true; return false; }
      current = null; render(); return true;
    });
    var sub = h("select", { id: "perso-sub" });
    options(sub, SUBJECTS);
    var text = h("textarea", { id: "perso-text", placeholder: "Écris ta note ici. La première ligne sert de titre." });
    var status = h("p", { class: "imp-status", role: "status", "aria-live": "polite" });
    var done = h("button", { type: "button", class: "btn primary", text: "Terminé" });
    var del = h("button", { type: "button", class: "btn cours-del", text: "Supprimer" });
    [h("label", { class: "lbl", for: "perso-sub", text: "Matière" }), sub, h("label", { class: "lbl", for: "perso-text", text: "Note" }), text, status, done, del]
      .forEach(function (n) { sheet.box.appendChild(n); });
    var resetDel = twoTaps(del, "Supprimer", function () {
      var id = current && current.id;
      clearTimeout(timer); timer = null;
      if (id && !write(NOTES, load().filter(function (n) { return n.id !== id; }))) { status.textContent = FULL; return; }
      current = null; sheet.close(true); render();
    });

    /* Enregistre la note ouverte. Rend false seulement si l'écriture a échoué. */
    function commit() {
      clearTimeout(timer); timer = null;
      if (!current) return true;
      var list = load(), i = -1;
      list.forEach(function (n, k) { if (n.id === current.id) i = k; });
      if (i < 0 && !text.value.trim()) return true;
      if (i >= 0 && list[i].text === text.value && (list[i].sub || "") === sub.value) return true;
      var now = Date.now();
      if (i < 0) list.unshift({ id: current.id, sub: sub.value, text: text.value, ts: now, up: now });
      else { list[i].sub = sub.value; list[i].text = text.value; list[i].up = now; }
      if (!write(NOTES, list)) { status.textContent = FULL + " Copie ton texte avant de fermer."; return false; }
      failed = false; status.textContent = "Enregistré";
      return true;
    }
    function later() { status.textContent = ""; clearTimeout(timer); timer = setTimeout(commit, 400); }
    text.addEventListener("input", later);
    sub.addEventListener("change", commit);
    done.addEventListener("click", function () { sheet.close(); });

    function edit(n) {
      var all = load();
      current = n || { id: newId("n") };
      failed = false; resetDel(); status.textContent = "";
      sheet.head.textContent = n ? "Modifier la note" : "Nouvelle note";
      sub.value = n ? n.sub || "" : (all[0] ? all[0].sub || "" : "");
      if (sub.selectedIndex < 0) sub.value = "";
      text.value = n ? n.text || "" : "";
      del.hidden = !n;
      sheet.show();
      setTimeout(function () { (n ? done : text).focus(); }, 60);
    }
    add.addEventListener("click", function () { edit(null); });
    search.addEventListener("input", render);

    /* application fermée ou mise en arrière-plan : on écrit tout de suite */
    var oldDirty = false, oldTimer = null;
    old.addEventListener("input", function () {
      oldDirty = true; clearTimeout(oldTimer);
      oldTimer = setTimeout(function () { oldDirty = false; }, 700); /* l'application l'a alors déjà enregistrée elle-même */
    });
    function flush() {
      if (current) commit();
      if (oldDirty && window.MSApp) { window.MSApp.flush(); oldDirty = false; }
    }
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") flush(); });
    window.addEventListener("ms-device-data", render);
    render();
  })();

  /* ============ rappels ============ */
  (function () {
    var App = window.MSApp, listEl = document.getElementById("remlist"), remCard = document.getElementById("remcard");
    if (!App || !listEl || !remCard) return;

    function infos() { var v = stored(INFOS); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }
    function parseDay(k) { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(k); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; }
    function dayText(k) { var d = parseDay(k); return d ? d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }) : k === NODATE ? "Sans date" : k; }
    function meta(info, day) {
      var out = [];
      if (info && info.c) out.push(label(CATS, info.c));
      if (day) out.push(dayText(day));
      if (info && info.h) out.push(info.h.replace(":", "h"));
      return out.join(" · ");
    }
    function all() {
      var rem = App.rem(), inf = infos(), out = [];
      Object.keys(rem).forEach(function (day) {
        (Array.isArray(rem[day]) ? rem[day] : []).forEach(function (item) { if (item) out.push({ day: day, item: item, info: inf[item.id] || {} }); });
      });
      return out;
    }
    var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';
    function editButton(day, item) {
      var b = h("button", { type: "button", class: "rem-edit", "aria-label": "Modifier ce rappel : " + (item.t || "") });
      b.innerHTML = ICON;
      b.addEventListener("click", function () { edit(day, item); });
      return b;
    }

    /* ---- liste du jour : catégorie, heure et bouton Modifier ajoutés à chaque ligne ---- */
    var more = h("button", { type: "button", class: "btn perso-allbtn", id: "rem-all" });
    remCard.appendChild(more);
    function count() {
      var n = all().filter(function (r) { return !r.item.done; }).length;
      more.textContent = "Tous mes rappels" + (n ? " (" + n + " à faire)" : "");
    }
    function decorate() {
      var day = App.day(), items = App.rem()[day] || [], inf = infos();
      Array.prototype.forEach.call(listEl.querySelectorAll(".rem-item"), function (row, i) {
        var item = items[i];
        if (!item || row.querySelector(".rem-edit")) return;
        var m = meta(inf[item.id]);
        if (m) row.querySelector(".tx").appendChild(h("span", { class: "rem-meta", text: m }));
        row.insertBefore(editButton(day, item), row.querySelector(".rem-del"));
      });
      count();
    }
    new MutationObserver(decorate).observe(listEl, { childList: true });
    listEl.addEventListener("change", function () { setTimeout(count, 0); });

    /* ---- tous les rappels ---- */
    var allSheet = makeSheet("rem-sheet", "Tous mes rappels");
    var addBtn = h("button", { type: "button", class: "btn primary", id: "rem-new", text: "Nouveau rappel" });
    var body = h("div", { id: "rem-all-list" });
    var closeAll = h("button", { type: "button", class: "btn", text: "Fermer" });
    [addBtn, body, closeAll].forEach(function (n) { allSheet.box.appendChild(n); });
    closeAll.addEventListener("click", function () { allSheet.close(); });
    addBtn.addEventListener("click", function () { edit(App.day(), null); });
    more.addEventListener("click", function () { renderAll(); allSheet.show(); });

    function renderAll() {
      body.textContent = "";
      var list = all();
      if (!list.length) { body.appendChild(h("p", { class: "rem-empty", text: "Aucun rappel." })); return; }
      function key(r) { return (r.day === NODATE ? "" : r.day) + " " + (r.info.h || ""); }
      list.sort(function (a, b) { return key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0; });
      [["Sans date", function (r) { return !r.item.done && r.day === NODATE; }],
       ["Avec une date", function (r) { return !r.item.done && r.day !== NODATE; }],
       ["Faits", function (r) { return r.item.done; }]].forEach(function (group) {
        var rows = list.filter(group[1]);
        if (!rows.length) return;
        body.appendChild(h("h4", { class: "perso-h", text: group[0] }));
        rows.forEach(function (r) {
          var box = h("input", { type: "checkbox" });
          box.checked = !!r.item.done;
          var mark = h("span", { class: "box" });
          mark.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';
          var m = meta(r.info, r.day === NODATE ? "" : r.day);
          var row = h("div", { class: "rem-item" }, [
            h("label", { class: "task" }, [box, mark, h("span", { class: "tx" }, [h("span", { class: "what", text: r.item.t || "" }), m ? h("span", { class: "rem-meta", text: m }) : null])]),
            editButton(r.day, r.item)
          ]);
          box.addEventListener("change", function () { r.item.done = box.checked; App.save(); renderAll(); });
          body.appendChild(row);
        });
      });
    }

    /* ---- créer ou modifier ---- */
    var editing = null;
    var form = makeSheet("rem-edit-sheet", "Rappel");
    var tx = h("input", { type: "text", id: "rem-f-text", maxlength: "120", autocomplete: "off" });
    var cat = h("select", { id: "rem-f-cat" });
    options(cat, CATS);
    var date = h("input", { type: "date", class: "perso-field", id: "rem-f-date" });
    var noDate = h("button", { type: "button", class: "btn", id: "rem-f-nodate", text: "Sans date" });
    var time = h("input", { type: "time", class: "perso-field", id: "rem-f-time" });
    var msg = h("p", { class: "imp-err", role: "alert" });
    var ok = h("button", { type: "button", class: "btn primary", id: "rem-f-save", text: "Enregistrer" });
    var del = h("button", { type: "button", class: "btn cours-del", id: "rem-f-del", text: "Supprimer" });
    var cancel = h("button", { type: "button", class: "btn", text: "Annuler" });
    [h("label", { class: "lbl", for: "rem-f-text", text: "Rappel" }), tx,
     h("label", { class: "lbl", for: "rem-f-cat", text: "Catégorie" }), cat,
     h("label", { class: "lbl", for: "rem-f-date", text: "Date (facultative)" }), h("div", { class: "perso-row" }, [date, noDate]),
     h("label", { class: "lbl", for: "rem-f-time", text: "Heure (facultative)" }), time,
     h("p", { class: "imp-warn", text: "L'heure est indiquée à côté du rappel. L'application n'envoie pas de notification." }),
     msg, ok, del, cancel].forEach(function (n) { form.box.appendChild(n); });
    noDate.addEventListener("click", function () { date.value = ""; });
    cancel.addEventListener("click", function () { form.close(); });
    ok.addEventListener("click", save);
    tx.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); save(); } });
    var resetDel = twoTaps(del, "Supprimer", function () {
      if (!editing || !editing.item) return;
      take(editing.day, editing.item);
      finish();
    });

    function edit(day, item) {
      editing = { day: day, item: item };
      var info = item ? infos()[item.id] || {} : {};
      form.head.textContent = item ? "Modifier le rappel" : "Nouveau rappel";
      tx.value = item ? item.t || "" : "";
      cat.value = info.c || "";
      if (cat.selectedIndex < 0) cat.value = "";
      date.value = parseDay(day) ? day : "";
      time.value = info.h || "";
      msg.textContent = ""; del.hidden = !item; resetDel();
      form.show();
      if (!item) setTimeout(function () { tx.focus(); }, 60);
    }
    function take(day, item) {
      var rem = App.rem(), list = rem[day] || [], i = list.indexOf(item);
      if (i >= 0) list.splice(i, 1);
      if (!list.length) delete rem[day];
    }
    function save() {
      var t = tx.value.trim();
      if (!t) { msg.textContent = "Écris le texte du rappel."; tx.focus(); return; }
      var rem = App.rem(), day = parseDay(date.value) ? date.value : NODATE, item = editing.item, inf = infos();
      var id = item && item.id ? item.id : newId("");
      if (cat.value || time.value) { inf[id] = {}; if (cat.value) inf[id].c = cat.value; if (time.value) inf[id].h = time.value; }
      else delete inf[id];
      if (!write(INFOS, inf)) { msg.textContent = FULL; return; }
      if (!item) (rem[day] = rem[day] || []).push({ id: id, t: t, done: false });
      else {
        item.id = id; item.t = t;
        if (day !== editing.day) { take(editing.day, item); (rem[day] = rem[day] || []).push(item); }
      }
      finish();
    }
    function finish() {
      editing = null;
      form.close(true);
      App.save(); /* écrit le planning puis redessine la liste du jour et le bandeau des jours */
      if (!allSheet.el.hidden) renderAll();
    }
    window.addEventListener("ms-device-data", function () { listEl.querySelectorAll(".rem-edit,.rem-meta").forEach(function (n) { n.remove(); }); decorate(); });
    decorate();
  })();
})();
