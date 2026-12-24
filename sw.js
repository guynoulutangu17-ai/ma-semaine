/* Mode hors connexion : les fichiers de l'application sont gardés sur le téléphone.
   Réseau d'abord (nouvelle version tout de suite), copie locale si le réseau est absent ou trop lent.
   Pour publier une nouvelle version, changez le numéro ci-dessous. */
var CACHE = "ma-semaine-v30";
/* Gros fichiers du lecteur de photos et de Firebase (dossier vendor/) : gardés à part, conservés d'une version à l'autre.
   IMPORTANT : changez ce numéro seulement si un fichier de vendor/ change (et supprimez alors la reprise ci-dessous). */
var VENDOR = "ma-semaine-lecteur-1";
var CORE = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png",
            "icon-maskable-512.png", "apple-touch-icon.png", "firebase-config.js", "sync-core.js", "sync.js", "account.js", "ui.css", "ui.js", "splash.css", "cours.js", "perso.js"];

self.addEventListener("install", function (e) {
  /* cache: "reload" : ne jamais remplir la nouvelle copie avec des fichiers encore gardés par le navigateur (10 min sur GitHub Pages) */
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(CORE.map(function (u) { return new Request(u, { cache: "reload" }); }));
  }).then(function () { return self.skipWaiting(); }));
});

function keepVendor(name) {
  if (name.indexOf("ma-semaine-v") !== 0) return Promise.resolve();
  return caches.open(name).then(function (from) {
    return from.keys().then(function (reqs) {
      var files = reqs.filter(function (r) { return new URL(r.url).pathname.indexOf("/vendor/") > -1; });
      if (!files.length) return;
      return caches.open(VENDOR).then(function (to) {
        return files.reduce(function (p, req) {
          return p.then(function () { return from.match(req); }).then(function (res) { if (res) return to.put(req, res); });
        }, Promise.resolve());
      });
    });
  });
}

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    var old = keys.filter(function (k) { return k !== CACHE && k !== VENDOR; });
    /* reprend les fichiers vendor/ déjà téléchargés par une ancienne version avant de l'effacer */
    return Promise.all(old.map(function (k) {
      return keepVendor(k).catch(function () {}).then(function () { return caches.delete(k); });
    }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  var ok = url.origin === location.origin || url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (!ok) return;
  if (url.pathname.indexOf("/vendor/") > -1) {
    /* gros fichiers qui ne changent jamais : copie locale d'abord, réseau sans délai limite */
    e.respondWith(caches.open(VENDOR).then(function (cache) {
      return cache.match(req).then(function (hit) {
        return hit || fetch(req).then(function (res) { if (res && res.ok) cache.put(req, res.clone()); return res; });
      });
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(function (cache) {
    var fromCache = function () {
      return cache.match(req, { ignoreSearch: true }).then(function (hit) {
        return hit || (req.mode === "navigate" ? cache.match("index.html") : Response.error());
      });
    };
    var net = new Promise(function (resolve, reject) {
      var done = false, timer = setTimeout(function () { if (!done) reject(new Error("lent")); }, 3000);
      fetch(req, { cache: "no-cache" }).then(function (res) {
        done = true; clearTimeout(timer);
        if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
        resolve(res);
      }, function (err) { done = true; clearTimeout(timer); reject(err); });
    });
    return net.catch(fromCache);
  }));
});
