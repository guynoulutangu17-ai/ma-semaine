# Mise à jour d'un téléphone déjà utilisé : ancienne version (celle en ligne) puis version de la branche,
# sur la même adresse, avec service worker et l'en-tête de cache de GitHub Pages (max-age=600).
# Vérifie que les données restent identiques et que la copie hors ligne contient bien les nouveaux fichiers.
# Navigateur simulé. Lancer depuis le dépôt : python3 tests/browser/test-upgrade.py  (OLD_REF=<commit> au besoin)
import os, sys, io, json, tarfile, shutil, tempfile, subprocess, functools, http.server, socketserver, threading, datetime
from playwright.sync_api import sync_playwright

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OLD_REF = os.environ.get('OLD_REF', '9e959d6')
tmp = tempfile.mkdtemp()
old = os.path.join(tmp, 'old')
os.makedirs(old)
tarfile.open(fileobj=io.BytesIO(subprocess.check_output(['git', '-C', REPO, 'archive', OLD_REF]))).extractall(old, filter='data')
site = os.path.join(tmp, 'www')
os.makedirs(site)
link = os.path.join(site, 'ma-semaine')
os.symlink(old, link)


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'max-age=600')
        super().end_headers()


socketserver.ThreadingTCPServer.daemon_threads = True
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(H, directory=site))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/ma-semaine/' % srv.server_address[1]
res = []


def ok(name, cond, detail=''):
    res.append(bool(cond))
    print('PASS' if cond else 'FAIL', name, '' if cond else detail)


# instantané des données enregistrées (stockage local + photos)
SNAP = '''async () => {
  const ls = {}; Object.keys(localStorage).sort().forEach(k => ls[k] = localStorage.getItem(k));
  const photos = await new Promise((ok, ko) => { const r = indexedDB.open('ma-semaine-photos');
    r.onerror = ko; r.onsuccess = () => { const db = r.result;
      if (!db.objectStoreNames.contains('photos')) { db.close(); return ok([]); }
      const s = db.transaction('photos').objectStore('photos'); const k = s.getAllKeys(), v = s.getAll();
      s.transaction.oncomplete = () => { db.close(); ok(k.result.map((id, i) => [id, v.result[i].size])); }; }; });
  return { ls, photos };
}'''
CACHED = '''async () => { const names = await caches.keys(); const out = { names, files: {} };
  for (const n of names) { const c = await caches.open(n);
    for (const q of await c.keys()) { const p = new URL(q.url).pathname;
      if (p.includes('/vendor/')) continue;
      const b = new Uint8Array(await (await c.match(q)).arrayBuffer());
      const h = await crypto.subtle.digest('SHA-256', b);
      out.files[p] = [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join(''); } }
  return out; }'''


def attendre(pg, js, secondes=60):
    for _ in range(secondes * 4):
        if pg.evaluate(js):
            return True
        pg.wait_for_timeout(250)
    return False


def sha(path):
    import hashlib
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()


with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    c = b.new_context(viewport={'width': 360, 'height': 764}, timezone_id='Africa/Kinshasa', reduced_motion='reduce')
    pg = c.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.clock.install(time=datetime.datetime(2026, 12, 22, 17, 4))

    # 1. ancienne version : on crée de vraies données avec son interface
    pg.goto(URL)
    pg.wait_for_selector('#hero')
    pg.evaluate('localStorage.setItem("ma-semaine-cls","B")')
    pg.reload()
    pg.wait_for_selector('#hero')
    attendre(pg, '!!navigator.serviceWorker.controller')
    pg.fill('#reminput', 'Interrogation d’analyse')
    pg.press('#reminput', 'Enter')
    pg.locator('#blocks .mini').first.click()
    pg.click('#t-etude')
    pg.locator('#d-mar label.task').first.click()
    pg.click('#t-questions')
    pg.locator('#qlist label.task').nth(1).click()
    pg.fill('#note', 'Matière difficile : analyse. Livre conseillé à demander.')
    pg.evaluate('''() => new Promise((ok) => {
      localStorage.setItem("ma-semaine-profile", JSON.stringify({universite:"UPN", promotion:"L1"}));
      localStorage.setItem("ma-semaine-cours", JSON.stringify([{id:"essai1",sub:"ana",ts:1766000000000,text:"Limites et continuité",photo:true}]));
      const r = indexedDB.open("ma-semaine-photos", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("photos");
      r.onsuccess = () => { const t = r.result.transaction("photos","readwrite"); t.objectStore("photos").put(new Blob([new Uint8Array(2048)],{type:"image/jpeg"}),"essai1");
        t.oncomplete = () => { r.result.close(); ok(); }; }; })''')
    pg.clock.run_for(2000)
    before = pg.evaluate(SNAP)
    v = pg.evaluate(CACHED)
    ok('ancienne version installée (cache v28)', v['names'] == ['ma-semaine-v28'], v['names'])
    planner = json.loads(before['ls']['l1b-planner-v2'])
    ok('données de départ créées', planner['done'] and planner['rem'] and planner['off'] and planner['note'] and planner['q'], planner)

    # 2. « publication » de la nouvelle version à la même adresse, moins de 10 minutes après la visite
    os.remove(link)
    os.symlink(REPO, link)
    pg.reload()
    pg.wait_for_selector('#hero')
    attendre(pg, 'caches.keys().then(k => !k.includes("ma-semaine-v28") && k.some(n => n.startsWith("ma-semaine-v")))')
    pg.reload()
    pg.wait_for_selector('#hero')
    pg.wait_for_timeout(1000)
    ok('première recharge : nouvelle interface (minuteur en haut d’Étude)', pg.evaluate('!!(document.getElementById("fwrap").compareDocumentPosition(document.getElementById("study")) & 4)'))
    after = pg.evaluate(SNAP)
    for k, val in before['ls'].items():
        ok('donnée inchangée après mise à jour : ' + k, after['ls'].get(k) == val, (val, after['ls'].get(k)))
    ok('photos conservées', after['photos'] == before['photos'] and after['photos'], (before['photos'], after['photos']))
    ok('rappel affiché', 'Interrogation d’analyse' in pg.text_content('#remlist'))
    ok('cours annulé toujours annulé', pg.locator('#blocks .block.off').count() == 1)
    pg.click('#t-etude')
    ok('séance cochée toujours cochée', pg.locator('#d-mar input[type=checkbox]').first.is_checked())
    pg.click('#t-questions')
    ok('notes affichées', 'Livre conseillé' in pg.input_value('#note'))
    ok('texte de photo de cours affiché', 'Limites et continuité' in pg.text_content('#cours-card'))

    # 3. la copie hors ligne doit être faite des nouveaux fichiers, pas d'anciens restés en cache
    v = pg.evaluate(CACHED)
    stale = [n for n, h in v['files'].items()
             if h != sha(os.path.join(REPO, n.replace('/ma-semaine/', '') or 'index.html'))]
    ok('nouveau cache seul, sans ancien fichier', len([n for n in v['names'] if n != 'ma-semaine-lecteur-1']) == 1 and v['files'] and not stale, (v['names'], stale))

    # 4. hors connexion
    c.set_offline(True)
    pg.reload()
    pg.wait_for_selector('#hero', timeout=20000)
    ok('hors connexion : la nouvelle version s’ouvre avec les données', pg.evaluate('getComputedStyle(document.getElementById("fwrap")).position') == 'static'
       and 'Interrogation d’analyse' in pg.text_content('#remlist'))
    ok('aucune erreur JS', not errs, errs)
    b.close()

shutil.rmtree(tmp)
print('RESULT', sum(res), '/', len(res))
sys.exit(0 if all(res) else 1)
