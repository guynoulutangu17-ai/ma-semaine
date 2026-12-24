# Phase 2 : le lecteur de photos (dossier vendor/) n'est pas re-téléchargé à chaque mise à jour, et reste disponible hors ligne.
# Simule : version phase 1 (OLD_REF) -> version actuelle -> version suivante. Navigateur simulé, pas un vrai téléphone.
# Lancer depuis le dépôt : python3 tests/browser/test-cache.py
import os, sys, io, re, shutil, tarfile, tempfile, hashlib, subprocess, functools, http.server, socketserver, threading
from playwright.sync_api import sync_playwright

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OLD_REF = os.environ.get('OLD_REF', '8dd5d49')
# empreinte de vendor/ pour le cache « ma-semaine-lecteur-1 » : si vendor/ change, changer VENDOR dans sw.js ET cette valeur
VENDOR_NAME, VENDOR_HASH = 'ma-semaine-lecteur-1', 'c15166a44bd69169'
tmp = tempfile.mkdtemp()
old, nxt, site = os.path.join(tmp, 'old'), os.path.join(tmp, 'next'), os.path.join(tmp, 'www')
for d in (old, nxt, site):
    os.makedirs(d)
tarfile.open(fileobj=io.BytesIO(subprocess.check_output(['git', '-C', REPO, 'archive', OLD_REF]))).extractall(old, filter='data')
shutil.copytree(REPO, nxt, dirs_exist_ok=True, ignore=shutil.ignore_patterns('.git'))
sw = open(os.path.join(nxt, 'sw.js'), encoding='utf-8').read()
cur = re.search(r'var CACHE = "ma-semaine-v(\d+)"', sw).group(1)
open(os.path.join(nxt, 'sw.js'), 'w', encoding='utf-8').write(sw.replace('ma-semaine-v%s"' % cur, 'ma-semaine-v%d"' % (int(cur) + 1)))
link = os.path.join(site, 'ma-semaine')
hits = []


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        if '/vendor/tesseract/' in self.path:
            hits.append(self.path)
        super().do_GET()


socketserver.ThreadingTCPServer.daemon_threads = True
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(H, directory=site))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/ma-semaine/' % srv.server_address[1]
res = []


def ok(name, cond, detail=''):
    res.append(bool(cond))
    print('PASS' if cond else 'FAIL', name, '' if cond else detail)


def publish(folder):
    if os.path.lexists(link):
        os.remove(link)
    os.symlink(folder, link)


FILES = ['vendor/tesseract/tesseract.min.js', 'vendor/tesseract/worker.min.js', 'vendor/tesseract/lang/fra.traineddata.gz']
GET = '(f)=>Promise.all(f.map(u=>fetch(u).then(r=>r.arrayBuffer()).then(b=>b.byteLength)))'
NAMES = '()=>caches.keys()'

h = hashlib.sha256()
for root, dirs, files in sorted(os.walk(os.path.join(REPO, 'vendor'))):
    dirs.sort()
    for f in sorted(files):
        h.update(f.encode())
        h.update(open(os.path.join(root, f), 'rb').read())
digest = h.hexdigest()[:16]
ok('V0 vendor/ inchangé depuis le dernier numéro du cache du lecteur', digest == VENDOR_HASH and VENDOR_NAME in open(os.path.join(REPO, 'sw.js'), encoding='utf-8').read(), digest)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    c = b.new_context()
    pg = c.new_page()

    def wait_cache(name):
        for _ in range(80):
            k = pg.evaluate(NAMES)
            if name in k and len([n for n in k if n.startswith('ma-semaine-v')]) == 1:
                return k
            pg.wait_for_timeout(250)
        return pg.evaluate(NAMES)

    publish(old)
    pg.goto(URL)
    pg.wait_for_selector('#hero')
    pg.evaluate('navigator.serviceWorker.ready.then(()=>1)')
    pg.wait_for_timeout(1000)
    pg.reload()
    pg.wait_for_selector('#hero')
    sizes = pg.evaluate(GET, FILES)
    pg.wait_for_timeout(1000)
    n0 = len(hits)
    ok('V1 phase 1 : lecteur téléchargé une première fois', n0 >= 3 and all(sizes), (n0, sizes))

    publish(REPO)
    pg.reload()
    pg.wait_for_selector('#hero')
    k = wait_cache('ma-semaine-v%s' % cur)
    ok('V2 après mise à jour : cache du lecteur à part', VENDOR_NAME in k and 'ma-semaine-v%s' % cur in k and 'ma-semaine-v29' not in k, k)
    pg.reload()
    pg.wait_for_selector('#hero')
    ok('V3 même lecteur, aucun nouveau téléchargement', pg.evaluate(GET, FILES) == sizes and len(hits) == n0, hits[n0:])

    publish(nxt)
    pg.reload()
    pg.wait_for_selector('#hero')
    k = wait_cache('ma-semaine-v%d' % (int(cur) + 1))
    pg.reload()
    pg.wait_for_selector('#hero')
    ok('V4 mise à jour suivante : toujours aucun nouveau téléchargement', VENDOR_NAME in k and pg.evaluate(GET, FILES) == sizes and len(hits) == n0, (k, hits[n0:]))

    c.set_offline(True)
    pg.reload()
    pg.wait_for_selector('#hero')
    ok('V5 hors connexion après deux mises à jour : lecteur disponible', pg.evaluate(GET, FILES) == sizes and len(hits) == n0)
    b.close()
print('RESULT', sum(res), '/', len(res))
sys.exit(0 if all(res) else 1)
