# Phase 2 : notes par matière, rappels détaillés, photos de cours, anciennes données, hors connexion.
# Navigateur simulé (Chrome sans écran, taille d'un petit Android), pas un vrai téléphone.
# Lancer depuis le dépôt : python3 tests/browser/test-perso.py
import os, sys, io, json, tempfile, functools, http.server, socketserver, threading, datetime
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
site = tempfile.mkdtemp()
os.symlink(REPO, os.path.join(site, 'ma-semaine'))
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=site)
H.log_message = lambda *a, **k: None
socketserver.ThreadingTCPServer.daemon_threads = True
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/ma-semaine/' % srv.server_address[1]
res = []
SHOTS = os.environ.get('SHOTS')


def ok(name, cond, detail=''):
    res.append(bool(cond))
    print('PASS' if cond else 'FAIL', name, '' if cond else detail)


def shot(pg, name):
    if SHOTS:
        pg.screenshot(path=os.path.join(SHOTS, name + '.png'))


JOUR = '2026-12-15'  # un mardi de la 2e semaine
OLD = {"done": {"0:lun-0": True}, "q": {}, "note": "Ancienne note : revoir les limites", "eoe": "", "theme": "auto",
       "rem": {JOUR: [{"id": "vieux1", "t": "Ancien rappel TP", "done": False}, {"id": "vieux2", "t": "Ancien rappel fait", "done": True}]},
       "off": {}, "offDay": {}, "plan": {}, "icsRem": 0, "tm": {"p": "classic", "w": 25, "r": 5}}

# photo d'essai avec la date de prise de vue écrite dedans (EXIF), et une sans
tmp = tempfile.mkdtemp()
img = Image.new('RGB', (900, 600), 'white')
ImageDraw.Draw(img).text((60, 60), 'LIMITE ET CONTINUITE', fill='black', font_size=60)
ex = Image.Exif()
ex.get_ifd(0x8769)[0x9003] = '2026:12:10 09:15:00'
img.save(tmp + '/tableau.jpg', exif=ex)
img.save(tmp + '/sans-date.jpg')


def note_list(pg):
    return json.loads(pg.evaluate('localStorage.getItem("ma-semaine-notes")||"[]"'))


def planner(pg):
    return json.loads(pg.evaluate('localStorage.getItem("l1b-planner-v2")'))


def infos(pg):
    return json.loads(pg.evaluate('localStorage.getItem("ma-semaine-rappels-infos")||"{}"'))


def no_overflow(pg):
    return pg.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth')


def go(pg, tab):
    pg.click('#t-' + tab)
    pg.wait_for_timeout(100)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    c = b.new_context(viewport={'width': 360, 'height': 764}, timezone_id='Africa/Kinshasa', locale='fr-FR',
                      reduced_motion='reduce', has_touch=True, is_mobile=True, accept_downloads=True)
    pg = c.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.clock.install(time=datetime.datetime(2026, 12, 15, 9, 0))
    pg.goto(URL)
    pg.wait_for_selector('#hero')
    pg.evaluate('(s)=>{localStorage.setItem("ma-semaine-cls","B");localStorage.setItem("l1b-planner-v2",JSON.stringify(s));'
                'localStorage.setItem("ma-semaine-cours",JSON.stringify([{id:"ancienne",sub:"alg",ts:Date.parse("2026-12-08T10:00:00"),text:"Ancienne fiche",photo:false}]))}', OLD)
    pg.reload()
    pg.wait_for_selector('#hero')

    # ---------- anciennes données ----------
    go(pg, 'questions')
    ok('N1 titre « Mes notes personnelles »', 'Mes notes personnelles' in pg.text_content('#p-questions') and 'première semaine' not in pg.text_content('#p-questions'))
    ok('N2 ancienne note affichée et intacte', pg.input_value('#note') == OLD['note'] and planner(pg)['note'] == OLD['note'])

    # ---------- notes ----------
    def new_note(sub, text):
        pg.click('#perso-new')
        pg.wait_for_selector('#perso-note:not([hidden])')
        pg.select_option('#perso-sub', sub)
        pg.fill('#perso-text', text)
        pg.click('#perso-note button:text-is("Terminé")')

    pg.click('#perso-new')
    pg.click('#perso-note button:text-is("Terminé")')
    ok('N3 note vide non enregistrée', note_list(pg) == [])
    new_note('ana', 'Limites\nVoir le livre page 12')
    new_note('alg', 'Boucles\nTant que et Pour')
    n = note_list(pg)
    ok('N4 plusieurs notes créées, classées par matière', len(n) == 2 and {x['sub'] for x in n} == {'ana', 'alg'}
       and 'Analyse infinitésimale (1)' in pg.text_content('#perso-list') and 'Algorithmique (1)' in pg.text_content('#perso-list'))
    shot(pg, 'notes')
    pg.click('#perso-list .perso-item:has-text("Limites")')
    pg.fill('#perso-text', 'Limites et continuité\nVoir le livre page 14')
    pg.clock.run_for(600)
    ok('N5 enregistrement automatique sans toucher de bouton', any('page 14' in x['text'] for x in note_list(pg)) and len(note_list(pg)) == 2)
    pg.fill('#perso-text', 'Limites et continuité\nFermeture brusque')
    pg.evaluate('window.dispatchEvent(new Event("pagehide"))')  # avant la fin du délai d'enregistrement
    pg.reload()
    pg.wait_for_selector('#hero')
    go(pg, 'questions')
    ok('N6 texte gardé si l’application est fermée aussitôt', any('Fermeture brusque' in x['text'] for x in note_list(pg)))
    ok('N7 notes toujours là après réouverture, ancienne note intacte', 'Limites et continuité' in pg.text_content('#perso-list') and pg.input_value('#note') == OLD['note'])
    pg.fill('#perso-search', 'continuite')
    ok('N8 recherche (sans accents)', pg.locator('.perso-item').count() == 1 and 'Limites' in pg.text_content('#perso-list'))
    pg.fill('#perso-search', 'zzzz')
    ok('N9 recherche sans résultat : message', 'Aucune note ne contient' in pg.text_content('#perso-list'))
    pg.fill('#perso-search', '')
    pg.click('#perso-list .perso-item:has-text("Boucles")')
    pg.click('#perso-note button:text-is("Supprimer")')
    ok('N10 suppression : une confirmation est demandée', len(note_list(pg)) == 2 and pg.is_visible('#perso-note button:text-is("Confirmer la suppression")'))
    pg.click('#perso-note button:text-is("Confirmer la suppression")')
    ok('N11 note supprimée après confirmation, l’autre gardée', [x['sub'] for x in note_list(pg)] == ['ana'] and pg.is_hidden('#perso-note'))
    pg.evaluate('''()=>{const real=Storage.prototype.setItem;window.__real=real;Storage.prototype.setItem=function(k,v){if(k==="ma-semaine-notes")throw new DOMException("plein","QuotaExceededError");return real.apply(this,arguments)}}''')
    pg.click('#perso-new')
    pg.fill('#perso-text', 'Texte impossible à enregistrer')
    pg.click('#perso-note button:text-is("Terminé")')
    ok('N12 stockage plein : message clair et le texte reste à l’écran', pg.is_visible('#perso-note') and 'stockage' in pg.text_content('#perso-note .imp-status')
       and pg.input_value('#perso-text') == 'Texte impossible à enregistrer')
    pg.click('#perso-note button:text-is("Terminé")')
    pg.evaluate('()=>{Storage.prototype.setItem=window.__real}')
    ok('N13 largeur sans débordement (Notes)', no_overflow(pg))

    # ---------- rappels ----------
    go(pg, 'horaire')
    pg.click('#d-none') if pg.locator('#d-none').count() else None
    if pg.locator('#v-day').get_attribute('aria-pressed') != 'true':
        pg.click('#v-day')
    rows = pg.locator('#remlist .rem-item')
    ok('R1 anciens rappels affichés avec leur état', rows.count() == 2 and 'Ancien rappel TP' in pg.text_content('#remlist')
       and pg.locator('#remlist input').nth(1).is_checked(), pg.text_content('#remlist'))
    ok('R2 anciens rappels : format inchangé à l’ouverture', planner(pg)['rem'] == OLD['rem'], planner(pg)['rem'])
    pg.click('#remlist .rem-edit >> nth=0')
    pg.wait_for_selector('#rem-edit-sheet:not([hidden])')
    ok('R3 formulaire prérempli', pg.input_value('#rem-f-text') == 'Ancien rappel TP' and pg.input_value('#rem-f-date') == JOUR and pg.input_value('#rem-f-time') == '')
    pg.fill('#rem-f-text', 'Rendre le TP de MTU')
    pg.select_option('#rem-f-cat', 'devoir')
    pg.fill('#rem-f-time', '10:30')
    shot(pg, 'rappel-modifier')
    pg.click('#rem-f-save')
    r = planner(pg)['rem'][JOUR]
    ok('R4 modification : même identifiant, texte changé, format {id,t,done}', r[0] == {"id": "vieux1", "t": "Rendre le TP de MTU", "done": False} and len(r) == 2, r)
    ok('R5 catégorie et heure affichées sous le rappel', 'Devoir · 10h30' in pg.text_content('#remlist') and infos(pg)['vieux1'] == {"c": "devoir", "h": "10:30"})
    shot(pg, 'rappels-jour')

    pg.click('#remlist .rem-edit >> nth=0')
    pg.fill('#rem-f-date', '2026-12-17')
    pg.click('#rem-f-save')
    r = planner(pg)['rem']
    ok('R6 changement de date : le rappel change de jour', [x['id'] for x in r[JOUR]] == ['vieux2'] and [x['id'] for x in r['2026-12-17']] == ['vieux1'], r)

    pg.click('#rem-all')
    pg.click('#rem-new')
    pg.fill('#rem-f-text', 'Acheter le livre d’algorithmique')
    pg.select_option('#rem-f-cat', 'livre')
    pg.click('#rem-f-nodate')
    pg.click('#rem-f-save')
    r = planner(pg)['rem']
    ok('R7 rappel sans date ni heure', len(r.get('sans-date', [])) == 1 and 'Sans date' in pg.text_content('#rem-all-list'), r)
    for cat, label in [('interro', 'Interrogation'), ('materiel', 'Matériel'), ('', 'Autre')]:
        pg.click('#rem-new')
        pg.fill('#rem-f-text', 'Essai ' + label)
        pg.select_option('#rem-f-cat', cat)
        pg.click('#rem-f-save')
    ok('R8 cinq catégories proposées', pg.eval_on_selector_all('#rem-f-cat option', 'o=>o.map(x=>x.textContent)') == ['Devoir', 'Interrogation', 'Livre', 'Matériel', 'Autre']
       and 'Interrogation' in pg.text_content('#rem-all-list') and 'Matériel' in pg.text_content('#rem-all-list'))
    shot(pg, 'rappels-tous')
    pg.locator('#rem-all-list .rem-item:has-text("Acheter le livre") label.task').click()
    ok('R9 marquer comme terminé depuis la liste complète', planner(pg)['rem']['sans-date'][0]['done'] is True and 'Faits' in pg.text_content('#rem-all-list'))
    pg.click('#rem-all-list .rem-item:has-text("Essai Matériel") .rem-edit')
    pg.click('#rem-f-del')
    ok('R10 suppression : une confirmation est demandée', 'Essai Matériel' in pg.text_content('#rem-all-list'))
    pg.click('#rem-f-del')
    ok('R11 rappel supprimé après confirmation', 'Essai Matériel' not in pg.text_content('#rem-all-list') and pg.is_hidden('#rem-edit-sheet'))
    pg.keyboard.press('Escape')
    ok('R12 fermeture de la liste', pg.is_hidden('#rem-sheet'))
    pg.reload()
    pg.wait_for_selector('#hero')
    r = planner(pg)['rem']
    pg.click('#rem-all')
    t = pg.text_content('#rem-all-list')
    ok('R13 tout est conservé après fermeture et réouverture', 'Rendre le TP de MTU' in t and 'Acheter le livre' in t and 'Essai Interrogation' in t and '10h30' in t and r['sans-date'][0]['done'], t)
    pg.keyboard.press('Escape')
    ok('R14 compteur « à faire »', '(3 à faire)' in pg.text_content('#rem-all'), pg.text_content('#rem-all'))
    # suppression rapide (croix) puis « Annuler » : la catégorie revient avec le rappel
    pg.locator('#remlist .rem-item:has-text("Essai Autre") .rem-del').click()
    pg.click('#toast button')
    ok('R15 croix puis « Annuler » : le rappel revient avec son bouton Modifier', pg.locator('#remlist .rem-item:has-text("Essai Autre") .rem-edit').count() == 1)
    ok('R16 largeur sans débordement (Horaire)', no_overflow(pg))

    # ---------- photos ----------
    go(pg, 'questions')
    pg.click('#cours-list .cours-item')
    ok('P1 ancienne fiche : date « Ajoutée le », pas de boutons photo', 'Ajoutée le 8 décembre 2026' in pg.text_content('#cours-date') and pg.is_hidden('#cours-full'))
    pg.keyboard.press('Escape')

    def add_photo(path, sub):
        pg.set_input_files('#cours-file', path)
        pg.wait_for_selector('#cours-sheet:not([hidden])')
        for _ in range(360):
            if 'Lecture terminée' in pg.text_content('#cours-sheet .imp-status') or 'Aucun texte' in pg.text_content('#cours-sheet .imp-status') or 'échoué' in pg.text_content('#cours-sheet .imp-status'):
                break
            pg.wait_for_timeout(250)
        pg.select_option('#cours-sheet-sub', sub)
        pg.click('#cours-sheet button:text-is("Enregistrer")')
        pg.wait_for_selector('#cours-sheet', state='hidden')

    add_photo(tmp + '/tableau.jpg', 'ana')
    add_photo(tmp + '/sans-date.jpg', 'mtu')
    cours = json.loads(pg.evaluate('localStorage.getItem("ma-semaine-cours")'))
    dated = [e for e in cours if e['sub'] == 'ana'][0]
    ok('P2 date de prise de vue lue dans la photo', 'shot' in dated and 'shot' not in [e for e in cours if e['sub'] == 'mtu'][0], cours)
    ok('P3 classement par matière conservé', all(x in pg.text_content('#cours-list') for x in ['Analyse infinitésimale (1)', 'MTU (1)', 'Algorithmique (1)']))
    pg.click('#cours-list .cours-item.s-ana')
    pg.wait_for_selector('#cours-share', state='visible')
    ok('P4 « Prise le … » affiché', 'Prise le 10 décembre 2026 à 09:15' in pg.text_content('#cours-date'), pg.text_content('#cours-date'))
    shot(pg, 'photo')
    pg.click('#cours-full')
    ok('P5 plein écran', pg.is_visible('#cours-view') and pg.evaluate('document.querySelector("#cours-view img").getBoundingClientRect().width') > 300)
    pg.click('#cours-view img')
    ok('P6 toucher la photo l’agrandit', pg.evaluate('document.querySelector("#cours-view img").getBoundingClientRect().width') > 700)
    pg.keyboard.press('Escape')
    ok('P7 Échap ferme la photo sans fermer la fiche', pg.is_hidden('#cours-view') and pg.is_visible('#cours-sheet'))
    pg.evaluate('()=>{window.__shared=null;navigator.canShare=()=>true;navigator.share=(d)=>{window.__shared=[d.files[0].name,d.files[0].type,d.files[0].size];return Promise.resolve()}}')
    pg.click('#cours-share')
    s = pg.evaluate('window.__shared')
    ok('P8 partage du fichier photo', s and s[0] == 'cours-analyse-infinitesimale-2026-12-10.jpg' and s[1] == 'image/jpeg' and s[2] > 1000, s)
    pg.evaluate('()=>{navigator.canShare=undefined}')
    with pg.expect_download() as dl:
        pg.click('#cours-share')
    ok('P9 sans partage disponible : la photo est téléchargée', dl.value.suggested_filename.endswith('.jpg'))
    pg.click('#cours-sheet .cours-del')
    pg.click('#cours-sheet button:text-is("Fermer")')
    pg.click('#cours-list .cours-item.s-mtu')
    pg.click('#cours-sheet .cours-del')
    ok('P10 confirmation non reportée sur une autre photo', pg.is_visible('#cours-sheet') and len(json.loads(pg.evaluate('localStorage.getItem("ma-semaine-cours")'))) == 3)
    pg.click('#cours-sheet button:text-is("Fermer")')
    keys = '''()=>new Promise(ok=>{const r=indexedDB.open("ma-semaine-photos");r.onsuccess=()=>{const q=r.result.transaction("photos").objectStore("photos").getAllKeys();q.onsuccess=()=>ok(q.result)}})'''
    pg.wait_for_timeout(1500)
    k = pg.evaluate(keys)
    ok('P11 vignettes légères créées à côté des photos', 't:' + dated['id'] in k and dated['id'] in k, k)
    pg.click('#cours-list .cours-item.s-ana')
    pg.click('#cours-sheet .cours-del')
    pg.click('#cours-sheet .cours-del')
    pg.wait_for_timeout(500)
    k = pg.evaluate(keys)
    ok('P12 suppression confirmée : photo et vignette effacées, les autres gardées', dated['id'] not in k and 't:' + dated['id'] not in k and len(k) >= 1
       and len(json.loads(pg.evaluate('localStorage.getItem("ma-semaine-cours")'))) == 2, k)

    # ---------- semaines ----------
    go(pg, 'horaire')
    ok('C1 les 20 semaines sont toujours là', pg.locator('#wstrip .wk').count() == 20)
    ok('C2 séance déjà cochée toujours enregistrée sous le même identifiant', planner(pg)['done'].get('0:lun-0') is True)
    ok('E1 aucune erreur JavaScript', not errs, errs)
    c.close()

    # ---------- hors connexion (avec service worker) ----------
    c = b.new_context(viewport={'width': 360, 'height': 764}, timezone_id='Africa/Kinshasa', locale='fr-FR', reduced_motion='reduce')
    pg = c.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL)
    pg.wait_for_selector('#hero')
    pg.evaluate('navigator.serviceWorker.ready.then(()=>1)')
    pg.wait_for_timeout(1500)
    pg.reload()
    pg.wait_for_selector('#hero')
    c.set_offline(True)
    pg.reload()
    pg.wait_for_selector('#hero')
    go(pg, 'questions')
    pg.click('#perso-new')
    pg.fill('#perso-text', 'Note écrite hors ligne')
    pg.click('#perso-note button:text-is("Terminé")')
    go(pg, 'horaire')
    pg.click('#rem-all')
    pg.click('#rem-new')
    pg.fill('#rem-f-text', 'Rappel hors ligne')
    pg.click('#rem-f-save')
    pg.reload()
    pg.wait_for_selector('#hero')
    go(pg, 'questions')
    note = 'Note écrite hors ligne' in pg.text_content('#perso-list')
    go(pg, 'horaire')
    pg.click('#rem-all')
    ok('O1 hors connexion : note et rappel créés puis retrouvés', note and 'Rappel hors ligne' in pg.text_content('#rem-all-list') and not errs, errs)
    b.close()
print('RESULT', sum(res), '/', len(res))
sys.exit(0 if all(res) else 1)
