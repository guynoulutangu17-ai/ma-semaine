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

  /* ---- date de prise de vue écrite dans la photo (EXIF) ; rien si la photo n'en a pas ---- */
  function readExif(buf) {
    var v = new DataView(buf), p = 2;
    if (v.byteLength < 12 || v.getUint16(0) !== 0xFFD8) return null;
    while (p + 10 < v.byteLength) {
      var marker = v.getUint16(p), size = v.getUint16(p + 2);
      if (marker === 0xFFE1 && v.getUint32(p + 4) === 0x45786966) {
        var t = p + 10, le = v.getUint16(t) === 0x4949;
        var u16 = function (o) { return v.getUint16(t + o, le); }, u32 = function (o) { return v.getUint32(t + o, le); };
        var find = function (dir, tag) {
          for (var i = 0, n = u16(dir); i < n; i++) if (u16(dir + 2 + i * 12) === tag) return dir + 2 + i * 12;
          return 0;
        };
        var ptr = find(u32(4), 0x8769);
        if (!ptr) return null;
        var entry = find(u32(ptr + 8), 0x9003);
        if (!entry) return null;
        var at = u32(entry + 8), s = "";
        for (var k = 0; k < 19; k++) s += String.fromCharCode(v.getUint8(t + at + k));
        var m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(s);
        return m && +m[1] > 1990 ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : null;
      }
      if ((marker & 0xFF00) !== 0xFF00 || marker === 0xFFDA || size < 2) return null;
      p += 2 + size;
    }
    return null;
  }
  function shotDate(file) {
    return new Promise(function (res) {
      try {
        var r = new FileReader();
        r.onload = function () { try { res(readExif(r.result)); } catch (e) { res(null); } };
        r.onerror = function () { res(null); };
        r.readAsArrayBuffer(file.slice(0, 196608));
      } catch (e) { res(null); }
    });
  }
  function fullDate(ts) {
    var d = new Date(ts);
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) + " à " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  }

  /* ---- vignette : évite de décoder les grandes photos à chaque affichage de la liste ---- */
  function makeThumb(blob) {
    return new Promise(function (res, rej) {
      var img = new Image(), url = URL.createObjectURL(blob);
      img.onload = function () {
        var k = Math.min(1, 160 / Math.min(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? res(b) : rej(new Error("thumb")); }, "image/jpeg", 0.75);
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error("thumb")); };
      img.src = url;
    });
  }
  function getThumb(id) {
    return getPhoto("t:" + id).then(function (t) {
      if (t) return t;
      return getPhoto(id).then(function (full) {
        if (!full) return null;
        return makeThumb(full).then(function (small) { return putPhoto("t:" + id, small).then(function () { return small; }, function () { return small; }); }, function () { return full; });
      });
    });
  }

  /* ---- photo en plein écran (toucher la photo pour agrandir) ---- */
  var viewer = null, viewImg = null, viewClose = null;
  function openViewer() {
    if (!imgEl.getAttribute("src")) return;
    if (!viewer) {
      viewImg = h("img", { alt: "Photo du cours en plein écran" });
      viewClose = h("button", { type: "button", class: "btn cours-view-close", text: "Fermer la photo" });
      viewer = h("div", { id: "cours-view", role: "dialog", "aria-modal": "true", "aria-label": "Photo en plein écran", hidden: "" }, [h("div", { class: "cours-view-area" }, [viewImg]), viewClose]);
      document.body.appendChild(viewer);
      viewClose.addEventListener("click", closeViewer);
      viewImg.addEventListener("click", function () { viewer.classList.toggle("zoom"); });
    }
    viewImg.src = imgEl.src; viewer.classList.remove("zoom"); viewer.hidden = false; viewClose.focus();
  }
  function closeViewer() { if (viewer) { viewer.hidden = true; viewImg.removeAttribute("src"); } }

  /* ---- partager (ou télécharger si le navigateur ne sait pas partager) ---- */
  function sharePhoto() {
    if (!current || !current.blob) return;
    var name = "cours-" + plainName(subName(subSel.value)) + "-" + (current.day || "photo") + ".jpg", file = null;
    try { file = new File([current.blob], name, { type: "image/jpeg" }); } catch (e) {}
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: "Photo de cours" }).catch(function (e) { if (!e || e.name !== "AbortError") download(current.blob, name); });
    } else download(current.blob, name);
  }
  function download(blob, name) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    statusEl.textContent = "Photo enregistrée dans les téléchargements.";
  }
  function plainName(s) { return (s.normalize ? s.normalize("NFD").replace(/[\u0300-\u036f]/g, "") : s).toLowerCase().replace(/[^a-z0-9]+/g, "-"); }

  /* ---- image : réduite pour la lecture et le stockage ---- */
  function shrink(file) {
    return new Promise(function (res, rej) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, 2200 / Math.max(img.width, img.height)), c = document.createElement("canvas");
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
  /* Prétraitement : gris, contraste étiré, tableau sombre inversé, puis binarisation locale (ombres, éclairage inégal). */
  function grayOf(canvas) {
    var w = canvas.width, h = canvas.height, d = canvas.getContext("2d").getImageData(0, 0, w, h).data, g = new Uint8ClampedArray(w * h), i, sum = 0;
    for (i = 0; i < g.length; i++) { g[i] = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000; sum += g[i]; }
    return { g: g, w: w, h: h, mean: sum / g.length };
  }
  function stretch(g) {
    var hist = new Uint32Array(256), i, n = g.length, lo = 0, hi = 255, acc = 0;
    for (i = 0; i < n; i++) hist[g[i]]++;
    for (i = 0; i < 256; i++) { acc += hist[i]; if (acc > n * 0.02) { lo = i; break; } }
    acc = 0; for (i = 255; i >= 0; i--) { acc += hist[i]; if (acc > n * 0.02) { hi = i; break; } }
    if (hi - lo < 30) return g;
    var out = new Uint8ClampedArray(n), k = 255 / (hi - lo);
    for (i = 0; i < n; i++) out[i] = (g[i] - lo) * k;
    return out;
  }
  function toCanvas(g, w, h) {
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    var ctx = c.getContext("2d"), im = ctx.createImageData(w, h), i;
    for (i = 0; i < g.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = g[i]; im.data[i * 4 + 3] = 255; }
    ctx.putImageData(im, 0, 0); return c;
  }
  function binarize(g, w, h) {
    var ii = new Uint32Array((w + 1) * (h + 1)), x, y, row;
    for (y = 1; y <= h; y++) { row = 0; for (x = 1; x <= w; x++) { row += g[(y - 1) * w + (x - 1)]; ii[y * (w + 1) + x] = ii[(y - 1) * (w + 1) + x] + row; } }
    var r = Math.max(12, Math.round(Math.min(w, h) / 32)), out = new Uint8ClampedArray(w * h);
    for (y = 0; y < h; y++) {
      var y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
      for (x = 0; x < w; x++) {
        var x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r), cnt = (x1 - x0 + 1) * (y1 - y0 + 1);
        var sum = ii[(y1 + 1) * (w + 1) + x1 + 1] - ii[y0 * (w + 1) + x1 + 1] - ii[(y1 + 1) * (w + 1) + x0] + ii[y0 * (w + 1) + x0];
        out[y * w + x] = g[y * w + x] * cnt < sum * 0.88 ? 0 : 255;
      }
    }
    return out;
  }
  /* flip : true = prendre l'inverse du choix automatique (fond sombre ou clair) */
  function variants(canvas, flip) {
    var o = grayOf(canvas), g = o.g, i, dark = o.mean < 115;
    if (flip) dark = !dark;
    if (dark) { g = new Uint8ClampedArray(g); for (i = 0; i < g.length; i++) g[i] = 255 - g[i]; }
    g = stretch(g);
    return [toCanvas(binarize(g, o.w, o.h), o.w, o.h), toCanvas(g, o.w, o.h)];
  }
  function clean(t) {
    return t.split("\n").filter(function (l) {
      var s = l.trim(); if (!s) return true;
      var good = (s.match(/[A-Za-zÀ-ÿ0-9]/g) || []).length;
      return !(s.length < 4 && good < 2) && good / s.length > 0.3;
    }).join("\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  function read(canvas, onStatus, flip) {
    onStatus("Chargement du lecteur (environ 5 Mo la première fois)…");
    return loadTess().then(function (T) {
      var base = new URL("vendor/tesseract/", location.href).href, step = "";
      return T.createWorker("fra", 1, {
        workerPath: base + "worker.min.js", corePath: base, langPath: base + "lang",
        logger: function (m) { if (m.status === "recognizing text") onStatus("Lecture du texte" + step + "… " + Math.round(m.progress * 100) + " %"); }
      }).then(function (w) {
        onStatus("Amélioration de l'image…");
        var v = variants(canvas, flip), best = null;
        return w.setParameters({ preserve_interword_spaces: "1", user_defined_dpi: "300" }).then(function () {
          step = " (1/2)"; return w.recognize(v[0]);
        }).then(function (r1) {
          best = r1.data; step = " (2/2)"; return w.recognize(v[1]);
        }).then(function (r2) {
          if (r2.data.confidence > best.confidence) best = r2.data;
          return w.terminate().then(function () { return clean(best.text || ""); });
        }, function (e) { w.terminate(); throw e; });
      });
    });
  }
  function rotate(canvas) {
    var c = document.createElement("canvas"); c.width = canvas.height; c.height = canvas.width;
    var x = c.getContext("2d"); x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(canvas, 0, 0); return c;
  }

  /* ---- fenêtre de lecture / modification ---- */
  var dateEl, viewBtn, shareBtn, sheet, imgEl, statusEl, subSel, textEl, saveBtn, delBtn, copyBtn, closeBtn, rotBtn, flipBtn, retryRow, titleEl, current = null, objUrl = null, lastFocus = null;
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
    rotBtn = h("button", { type: "button", class: "btn", text: "Pivoter la photo" });
    flipBtn = h("button", { type: "button", class: "btn", text: "Relire autrement" });
    retryRow = h("div", { class: "cours-retry" }, [rotBtn, flipBtn]);
    dateEl = h("p", { class: "imp-warn", id: "cours-date" });
    viewBtn = h("button", { type: "button", class: "btn", id: "cours-full", text: "Plein écran" });
    shareBtn = h("button", { type: "button", class: "btn", id: "cours-share", text: "Partager" });
    var photoRow = h("div", { class: "cours-retry cours-photo-row" }, [viewBtn, shareBtn]);
    var box = h("div", { class: "imp-box" }, [
      titleEl, dateEl, imgEl, photoRow, statusEl, retryRow,
      h("label", { class: "lbl", for: "cours-sheet-sub", text: "Matière" }), subSel,
      h("label", { class: "lbl", for: "cours-text", text: "Texte" }), textEl,
      saveBtn, copyBtn, delBtn, closeBtn
    ]);
    sheet = h("div", { class: "imp", id: "cours-sheet", role: "dialog", "aria-modal": "true", "aria-labelledby": "cours-title", hidden: "" }, [box]);
    document.body.appendChild(sheet);
    closeBtn.addEventListener("click", closeSheet);
    viewBtn.addEventListener("click", openViewer);
    imgEl.addEventListener("click", openViewer);
    shareBtn.addEventListener("click", sharePhoto);
    sheet.addEventListener("click", function (e) { if (e.target === sheet) closeSheet(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !sheet.hidden) { e.preventDefault(); e.stopImmediatePropagation(); if (viewer && !viewer.hidden) closeViewer(); else closeSheet(); } }, true);
    saveBtn.addEventListener("click", onSave);
    rotBtn.addEventListener("click", function () { if (current && current.isNew && !current.busy) { current.canvas = rotate(current.canvas); current.flip = false; reread(); } });
    flipBtn.addEventListener("click", function () { if (current && current.isNew && !current.busy) { current.flip = !current.flip; reread(); } });
    delBtn.addEventListener("click", onDelete);
    copyBtn.addEventListener("click", function () {
      var t = textEl.value;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { statusEl.textContent = "Texte copié."; }, function () { textEl.select(); statusEl.textContent = "Sélectionne le texte pour le copier."; });
      else { textEl.select(); statusEl.textContent = "Sélectionne le texte pour le copier."; }
    });
  }
  function openSheet() { lastFocus = document.activeElement; sheet.hidden = false; setTimeout(function () { (current && current.isNew ? subSel : saveBtn).focus(); }, 50); }
  function closeSheet() {
    disarm(); closeViewer();
    sheet.hidden = true; current = null;
    if (objUrl) { URL.revokeObjectURL(objUrl); objUrl = null; }
    imgEl.removeAttribute("src");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function showImage(blob) { if (objUrl) URL.revokeObjectURL(objUrl); objUrl = URL.createObjectURL(blob); imgEl.src = objUrl; imgEl.alt = "Photo du cours"; if (current) current.blob = blob; photoButtons(true); }
  function photoButtons(on) { viewBtn.hidden = shareBtn.hidden = !on; }

  function onSave() {
    if (!current) return;
    var list = load(), k = subSel.value, text = textEl.value.trim();
    setLastSub(k);
    var done = function (photoOk) {
      if (current.isNew) { var entry = { id: current.id, sub: k, ts: Date.now(), text: text, photo: !!photoOk }; if (current.shot) entry.shot = current.shot; list.unshift(entry); }
      else list.forEach(function (e) { if (e.id === current.id) { e.sub = k; e.text = text; } });
      if (!save(list)) { statusEl.textContent = "Enregistrement impossible : l'espace du téléphone est plein."; return; }
      closeSheet(); render();
    };
    if (current.isNew) {
      if (current.busy) { statusEl.textContent = "Patiente : la lecture est en cours."; return; }
      putPhoto(current.id, current.blob).then(function () { done(true); }, function () { done(false); });
    } else done(null);
  }
  var armed = false, armTimer = null;
  /* La confirmation ne vaut que pour la photo ouverte : fermer la fenêtre l'annule. */
  function disarm() { clearTimeout(armTimer); if (armed) delBtn.textContent = "Supprimer"; armed = false; }
  function onDelete() {
    if (!current) return;
    if (current.isNew) { closeSheet(); return; }
    if (!armed) { armed = true; delBtn.textContent = "Confirmer la suppression"; armTimer = setTimeout(disarm, 4000); return; }
    disarm();
    var id = current.id;
    save(load().filter(function (e) { return e.id !== id; }));
    delPhoto(id).catch(function () {});
    delPhoto("t:" + id).catch(function () {});
    closeSheet(); render();
  }

  function reread() {
    var me = current;
    me.busy = true; retryRow.hidden = true; copyBtn.hidden = true;
    me.canvas.toBlob(function (b) { if (b && current === me) { me.blob = b; showImage(b); } }, "image/jpeg", 0.82);
    return read(me.canvas, function (m) { if (current === me) statusEl.textContent = m; }, me.flip).then(function (t) {
      if (current !== me) return;
      me.busy = false; textEl.value = t; retryRow.hidden = false; copyBtn.hidden = false;
      statusEl.textContent = t ? "Lecture terminée. Vérifie le texte avec la photo. Si c'est mal lu : photo à l'envers ? « Pivoter ». Tableau sombre ou clair ? « Relire autrement »." : "Aucun texte lu. Essaie « Pivoter la photo » ou « Relire autrement », ou écris le texte toi-même.";
    }, function (err) {
      if (current !== me) return;
      me.busy = false; retryRow.hidden = false; copyBtn.hidden = false;
      statusEl.textContent = err && err.message === "net" ? "Lecteur indisponible ici (pas d'Internet au premier usage). Tu peux enregistrer la photo et écrire le texte toi-même." : "La lecture a échoué. Tu peux enregistrer la photo et écrire le texte toi-même.";
    });
  }
  function newPhoto(file) {
    var id = "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    current = { id: id, isNew: true, busy: true, blob: null, canvas: null, flip: false };
    titleEl.textContent = "Nouvelle photo de cours";
    subSel.value = lastSub(); textEl.value = ""; imgEl.removeAttribute("src"); delBtn.textContent = "Annuler"; copyBtn.hidden = true; retryRow.hidden = true;
    statusEl.textContent = "Préparation de l'image…";
    disarm(); dateEl.textContent = ""; photoButtons(false);
    openSheet();
    var me = current;
    shotDate(file).then(function (ts) { if (ts && current === me) { me.shot = ts; dateEl.textContent = "Prise le " + fullDate(ts); } });
    shrink(file).then(function (r) {
      if (current !== me) return;
      me.canvas = r.canvas; me.blob = r.blob; showImage(r.blob); reread();
    }, function () { if (current === me) { me.busy = false; statusEl.textContent = "Cette image ne peut pas être ouverte. Essaie une autre photo."; } });
  }

  function openEntry(e) {
    disarm();
    var taken = new Date(e.shot || e.ts);
    current = { id: e.id, isNew: false, day: taken.getFullYear() + "-" + ("0" + (taken.getMonth() + 1)).slice(-2) + "-" + ("0" + taken.getDate()).slice(-2) };
    titleEl.textContent = "Photo de cours";
    dateEl.textContent = e.shot ? "Prise le " + fullDate(e.shot) : "Ajoutée le " + fullDate(e.ts);
    photoButtons(false);
    subSel.value = e.sub; textEl.value = e.text || ""; imgEl.removeAttribute("src"); statusEl.textContent = ""; delBtn.textContent = "Supprimer"; copyBtn.hidden = false; retryRow.hidden = true;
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
        var d = new Date(e.shot || e.ts).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
        var snippet = (e.text || "").replace(/\s+/g, " ").slice(0, 90) || "Photo sans texte";
        var b = h("button", { type: "button", class: "cours-item s-" + (s[0] || "none") }, [thumb, h("span", { class: "cours-meta" }, [h("b", { text: d }), h("span", { text: snippet })])]);
        b.addEventListener("click", function () { openEntry(e); });
        listEl.appendChild(b);
        if (e.photo) getThumb(e.id).then(function (blob) { if (blob) { var u = URL.createObjectURL(blob); thumbUrls.push(u); thumb.style.backgroundImage = "url(" + u + ")"; } }, function () {});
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
