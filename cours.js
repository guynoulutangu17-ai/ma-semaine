/* Ma semaine : photos de cours.
   Une photo du tableau ou du cahier est lue sur le téléphone (lecteur Tesseract, français, fichiers locaux),
   puis rangée par matière dans l'onglet Notes. Rien n'est envoyé nulle part.
   Stockage : texte et liste dans localStorage (clé "ma-semaine-cours"), photos dans IndexedDB ("ma-semaine-photos").
   Ces données restent sur cet appareil : elles ne sont pas synchronisées avec le compte. */
(function () {
  "use strict";
  var LS_KEY = "ma-semaine-cours", LS_SUB = "ma-semaine-cours-matiere", DB_NAME = "ma-semaine-photos", STORE = "photos";
  var SUBJECTS = [
    ["ele", "Électricité"], ["alg", "Algorithmique"], ["mtu", "MTU"], ["inf", "Informatique générale"], ["ana", "Analyse infinitésimale"], ["", "Autre"]
  ];
  var panel = document.getElementById("p-questions");
  if (!panel) return;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") el.textContent = attrs[k]; else if (k === "class") el.className = attrs[k]; else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { el.appendChild(c); });
    return el;
  }
  function subName(k) { for (var i = 0; i < SUBJECTS.length; i++) if (SUBJECTS[i][0] === k) return SUBJECTS[i][1]; return "Autre"; }

  /* ---- liste (texte) ---- */
  function load() { try { var v = JSON.parse(localStorage.getItem(LS_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function save(list) { try { localStorage.setItem(LS_KEY, JSON.stringify(list)); return true; } catch (e) { return false; } }
  function lastSub() { try { return localStorage.getItem(LS_SUB) || "ele"; } catch (e) { return "ele"; } }
  function setLastSub(k) { try { localStorage.setItem(LS_SUB, k); } catch (e) {} }

  /* ---- photos (IndexedDB) ---- */
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error("nodb"));
      var r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error("db")); };
    });
    return dbp;
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(STORE, mode), out = fn(t.objectStore(STORE));
        t.oncomplete = function () { res(out && out.result); };
        t.onerror = t.onabort = function () { rej(t.error || new Error("tx")); };
      });
    });
  }
  function putPhoto(id, blob) { return tx("readwrite", function (s) { return s.put(blob, id); }); }
  function getPhoto(id) { return tx("readonly", function (s) { return s.get(id); }); }
  function delPhoto(id) { return tx("readwrite", function (s) { return s.delete(id); }); }

  /* ---- image : réduite pour la lecture et le stockage ---- */
  function shrink(file) {
    return new Promise(function (res, rej) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, 1800 / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? res({ canvas: c, blob: b }) : rej(new Error("img")); }, "image/jpeg", 0.82);
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error("img")); };
      img.src = url;
    });
  }

  /* ---- lecteur de texte (même lecteur local que l'import d'horaire) ---- */
  function loadTess() {
    return new Promise(function (res, rej) {
      if (window.Tesseract) return res(window.Tesseract);
      var s = document.createElement("script");
      s.src = "vendor/tesseract/tesseract.min.js";
      s.onload = function () { window.Tesseract ? res(window.Tesseract) : rej(new Error("tess")); };
      s.onerror = function () { rej(new Error("net")); };
      document.head.appendChild(s);
    });
  }
  function read(canvas, onStatus) {
    onStatus("Chargement du lecteur (environ 5 Mo la première fois)…");
    return loadTess().then(function (T) {
      var base = new URL("vendor/tesseract/", location.href).href;
      return T.createWorker("fra", 1, {
        workerPath: base + "worker.min.js", corePath: base, langPath: base + "lang",
        logger: function (m) { if (m.status === "recognizing text") onStatus("Lecture du texte… " + Math.round(m.progress * 100) + " %"); }
      });
    }).then(function (w) {
      return w.recognize(canvas).then(function (r) { return w.terminate().then(function () { return r.data.text || ""; }); });
    });
  }

  /* ---- fenêtre de lecture / modification ---- */
  var sheet, imgEl, statusEl, subSel, textEl, saveBtn, delBtn, copyBtn, closeBtn, titleEl, current = null, objUrl = null, lastFocus = null;
  function buildSheet() {
    titleEl = h("h2", { id: "cours-title", text: "Photo de cours" });
    imgEl = h("img", { class: "cours-img", alt: "" });
    statusEl = h("p", { class: "imp-status", role: "status", "aria-live": "polite" });
    subSel = h("select", { id: "cours-sheet-sub", "aria-label": "Matière" });
    SUBJECTS.forEach(function (s) { subSel.appendChild(h("option", { value: s[0], text: s[1] })); });
    textEl = h("textarea", { id: "cours-text", "aria-label": "Texte lu sur la photo", placeholder: "Le texte lu apparaît ici. Tu peux le corriger." });
    saveBtn = h("button", { type: "button", class: "btn primary", text: "Enregistrer" });
    copyBtn = h("button", { type: "button", class: "btn", text: "Copier le texte" });
    delBtn = h("button", { type: "button", class: "btn cours-del", text: "Supprimer" });
    closeBtn = h("button", { type: "button", class: "btn", text: "Fermer" });
    var box = h("div", { class: "imp-box" }, [
      titleEl, imgEl, statusEl,
      h("label", { class: "lbl", for: "cours-sheet-sub", text: "Matière" }), subSel,
      h("label", { class: "lbl", for: "cours-text", text: "Texte" }), textEl,
      saveBtn, copyBtn, delBtn, closeBtn
    ]);
    sheet = h("div", { class: "imp", id: "cours-sheet", role: "dialog", "aria-modal": "true", "aria-labelledby": "cours-title", hidden: "" }, [box]);
    document.body.appendChild(sheet);
    closeBtn.addEventListener("click", closeSheet);
    sheet.addEventListener("click", function (e) { if (e.target === sheet) closeSheet(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !sheet.hidden) { e.preventDefault(); e.stopImmediatePropagation(); closeSheet(); } }, true);
    saveBtn.addEventListener("click", onSave);
    delBtn.addEventListener("click", onDelete);
    copyBtn.addEventListener("click", function () {
      var t = textEl.value;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { statusEl.textContent = "Texte copié."; }, function () { textEl.select(); statusEl.textContent = "Sélectionne le texte pour le copier."; });
      else { textEl.select(); statusEl.textContent = "Sélectionne le texte pour le copier."; }
    });
  }
  function openSheet() { lastFocus = document.activeElement; sheet.hidden = false; setTimeout(function () { (current && current.isNew ? subSel : saveBtn).focus(); }, 50); }
  function closeSheet() {
    sheet.hidden = true; current = null;
    if (objUrl) { URL.revokeObjectURL(objUrl); objUrl = null; }
    imgEl.removeAttribute("src");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function showImage(blob) { if (objUrl) URL.revokeObjectURL(objUrl); objUrl = URL.createObjectURL(blob); imgEl.src = objUrl; imgEl.alt = "Photo du cours"; }

  function onSave() {
    if (!current) return;
    var list = load(), k = subSel.value, text = textEl.value.trim();
    setLastSub(k);
    var done = function (photoOk) {
      if (current.isNew) list.unshift({ id: current.id, sub: k, ts: Date.now(), text: text, photo: !!photoOk });
      else list.forEach(function (e) { if (e.id === current.id) { e.sub = k; e.text = text; } });
      if (!save(list)) { statusEl.textContent = "Enregistrement impossible : l'espace du téléphone est plein."; return; }
      closeSheet(); render();
    };
    if (current.isNew) {
      if (current.busy) { statusEl.textContent = "Patiente : la lecture est en cours."; return; }
      putPhoto(current.id, current.blob).then(function () { done(true); }, function () { done(false); });
    } else done(null);
  }
  var armed = false;
  function onDelete() {
    if (!current) return;
    if (current.isNew) { closeSheet(); return; }
    if (!armed) { armed = true; delBtn.textContent = "Confirmer la suppression"; setTimeout(function () { armed = false; delBtn.textContent = "Supprimer"; }, 4000); return; }
    armed = false; delBtn.textContent = "Supprimer";
    var id = current.id;
    save(load().filter(function (e) { return e.id !== id; }));
    delPhoto(id).catch(function () {});
    closeSheet(); render();
  }

  function newPhoto(file) {
    var id = "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    current = { id: id, isNew: true, busy: true, blob: null };
    titleEl.textContent = "Nouvelle photo de cours";
    subSel.value = lastSub(); textEl.value = ""; imgEl.removeAttribute("src"); delBtn.textContent = "Annuler"; copyBtn.hidden = true;
    statusEl.textContent = "Préparation de l'image…";
    openSheet();
    var me = current;
    shrink(file).then(function (r) {
      if (current !== me) return;
      me.blob = r.blob; showImage(r.blob);
      return read(r.canvas, function (m) { if (current === me) statusEl.textContent = m; }).then(function (t) {
        if (current !== me) return;
        me.busy = false; textEl.value = t.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
        statusEl.textContent = textEl.value ? "Lecture terminée. Vérifie le texte avec la photo : la lecture peut se tromper." : "Aucun texte lu. Tu peux écrire le texte toi-même ou enregistrer la photo seule.";
        copyBtn.hidden = false;
      }, function (err) {
        if (current !== me) return;
        me.busy = false; copyBtn.hidden = false;
        statusEl.textContent = err && err.message === "net" ? "Lecteur indisponible ici (pas d'Internet au premier usage). Tu peux enregistrer la photo et écrire le texte toi-même." : "La lecture a échoué. Tu peux enregistrer la photo et écrire le texte toi-même.";
      });
    }, function () { if (current === me) { me.busy = false; statusEl.textContent = "Cette image ne peut pas être ouverte. Essaie une autre photo."; } });
  }

  function openEntry(e) {
    current = { id: e.id, isNew: false };
    titleEl.textContent = "Photo de cours · " + new Date(e.ts).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
    subSel.value = e.sub; textEl.value = e.text || ""; imgEl.removeAttribute("src"); statusEl.textContent = ""; delBtn.textContent = "Supprimer"; copyBtn.hidden = false;
    openSheet();
    if (e.photo) getPhoto(e.id).then(function (b) { if (b && current && current.id === e.id) showImage(b); }, function () {});
  }

  /* ---- carte dans l'onglet Notes ---- */
  var listEl, thumbUrls = [];
  function render() {
    thumbUrls.forEach(function (u) { URL.revokeObjectURL(u); }); thumbUrls = [];
    listEl.textContent = "";
    var list = load();
    if (!list.length) { listEl.appendChild(h("p", { class: "cours-empty", text: "Aucune photo pour l'instant. Prends en photo le tableau ou ton cahier à la fin du cours." })); return; }
    SUBJECTS.forEach(function (s) {
      var items = list.filter(function (e) { return (e.sub || "") === s[0]; });
      if (!items.length) return;
      var head = h("h4", { class: "cours-sub s-" + (s[0] || "none"), text: s[1] + " (" + items.length + ")" });
      listEl.appendChild(head);
      items.forEach(function (e) {
        var thumb = h("span", { class: "cours-thumb", "aria-hidden": "true" });
        var d = new Date(e.ts).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
        var snippet = (e.text || "").replace(/\s+/g, " ").slice(0, 90) || "Photo sans texte";
        var b = h("button", { type: "button", class: "cours-item s-" + (s[0] || "none") }, [thumb, h("span", { class: "cours-meta" }, [h("b", { text: d }), h("span", { text: snippet })])]);
        b.addEventListener("click", function () { openEntry(e); });
        listEl.appendChild(b);
        if (e.photo) getPhoto(e.id).then(function (blob) { if (blob) { var u = URL.createObjectURL(blob); thumbUrls.push(u); thumb.style.backgroundImage = "url(" + u + ")"; } }, function () {});
      });
    });
  }

  function buildCard() {
    var file = h("input", { type: "file", id: "cours-file", accept: "image/*" });
    var pick = h("label", { class: "btn primary cours-pick" }, [file, h("span", { text: "Prendre une photo de cours" })]);
    listEl = h("div", { id: "cours-list" });
    var card = h("div", { class: "card", id: "cours-card" }, [
      h("h3", { text: "Photos de cours" }),
      h("p", { class: "cours-hint", text: "Le texte est lu sur ton téléphone et rangé par matière. Les photos restent sur cet appareil." }),
      pick, listEl
    ]);
    panel.insertBefore(card, panel.firstChild);
    file.addEventListener("change", function () { var f = file.files && file.files[0]; file.value = ""; if (f) newPhoto(f); });
  }

  buildSheet(); buildCard(); render();
})();
