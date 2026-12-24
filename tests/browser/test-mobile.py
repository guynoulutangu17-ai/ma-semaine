# Phase 1 mobile : menu du bas, minuteur, semaines (dimanche compris), minuit, cibles tactiles.
# Navigateur simulé (Chrome sans écran), pas un vrai téléphone.
# Lancer : S=<dossier contenant www/ma-semaine> python3 tests/browser/test-mobile.py
import os, sys, functools, http.server, socketserver, threading, datetime
from playwright.sync_api import sync_playwright

S = os.environ['S']
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=S + '/www')
H.log_message = lambda *a, **k: None
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H)
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/ma-semaine/' % srv.server_address[1]
res = []


def ok(name, cond, detail=''):
    res.append(bool(cond))
    print('PASS' if cond else 'FAIL', name, '' if cond else detail)


def ouvrir(b, quand, w=360, h=640):
    c = b.new_context(viewport={'width': w, 'height': h}, service_workers='block',
                      timezone_id='Africa/Kinshasa', reduced_motion='reduce', has_touch=True, is_mobile=True)
    pg = c.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.clock.install(time=quand)
    pg.goto(URL)
    pg.wait_for_selector('#hero')
    pg.evaluate('localStorage.setItem("ma-semaine-cls","B")')
    pg.reload()
    pg.wait_for_selector('#hero')
    pg.wait_for_timeout(700)
    return c, pg, errs


def onglet(pg, t):
    pg.click('#t-' + t)
    pg.wait_for_timeout(250)


def texte(pg, i):
    return pg.text_content('#' + i).strip()


# bas du dernier élément visible d'un onglet, une fois la page tout en bas, comparé au haut du menu
BAS = '''t => { document.documentElement.style.scrollBehavior='auto'; window.scrollTo(0, 1e6);
  const nav = document.querySelector('.tabs').getBoundingClientRect().top;
  let bas = 0, qui = '';
  document.querySelectorAll('#p-' + t + ' button, #p-' + t + ' input, #p-' + t + ' textarea, #p-' + t + ' select, #p-' + t + ' article')
    .forEach(e => { if (!e.offsetParent || e.closest('.dc:not(.open) .dc-body')) return;
      const r = e.getBoundingClientRect(); if (r.height && r.bottom > bas) { bas = r.bottom; qui = e.id || e.className || e.tagName; } });
  return { nav: Math.round(nav), bas: Math.round(bas), qui, deborde: document.documentElement.scrollWidth - innerWidth }; }'''
PETITES = '''() => [...document.querySelectorAll('button, select, a[href], input[type=text], input[type=time]')]
  .filter(e => e.offsetParent && !e.closest('.dc:not(.open) .dc-body')).map(e => [e.id || e.className || e.tagName, e.getBoundingClientRect()])
  .filter(([n, r]) => r.width && r.height && (r.height < 43.5 || r.width < 43.5))
  .map(([n, r]) => n + ' ' + Math.round(r.width) + 'x' + Math.round(r.height))'''

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])

    for w, h in [(360, 640), (390, 780), (412, 840), (768, 1000)]:
        c, pg, errs = ouvrir(b, datetime.datetime(2026, 12, 10, 10, 0), w, h)
        for t in ['horaire', 'etude', 'questions']:
            onglet(pg, t)
            r = pg.evaluate(BAS, t)
            ok('%d px, %s : le bas est visible au-dessus du menu' % (w, t), r['bas'] <= r['nav'], r)
            ok('%d px, %s : pas de défilement horizontal' % (w, t), r['deborde'] <= 0, r)
            petites = pg.evaluate(PETITES)
            ok('%d px, %s : cibles tactiles d\'au moins 44 px' % (w, t), not petites, petites)
        ok('%d px : aucune erreur JS' % w, not errs, errs)
        c.close()

    # rappels : ajouter, cocher, supprimer, annuler la suppression, retrouver après rechargement
    c, pg, errs = ouvrir(b, datetime.datetime(2026, 12, 24, 10, 0))
    pg.fill('#reminput', 'Devoir de MTU')
    pg.press('#reminput', 'Enter')
    ok('rappel ajouté', 'Devoir de MTU' in pg.text_content('#remlist'))
    pg.locator('#remlist label.task').first.click()
    ok('rappel coché', pg.locator('#remlist input[type=checkbox]').first.is_checked())
    pg.locator('#remlist button.rem-del').first.click()
    ok('rappel supprimé', 'Devoir de MTU' not in pg.text_content('#remlist'))
    pg.click('#toast button')
    ok('suppression annulée : le rappel revient', 'Devoir de MTU' in pg.text_content('#remlist'))
    pg.reload()
    pg.wait_for_selector('#hero')
    pg.wait_for_timeout(700)
    ok('rappel conservé après rechargement', 'Devoir de MTU' in pg.text_content('#remlist') and not errs, errs)
    c.close()

    # pastille du menu (avec les animations) : alignée sur l'onglet choisi, menu jamais élargi
    c = b.new_context(viewport={'width': 360, 'height': 764}, service_workers='block',
                      timezone_id='Africa/Kinshasa', has_touch=True, is_mobile=True)
    pg = c.new_page()
    pg.goto(URL)
    pg.wait_for_selector('#hero')
    pg.wait_for_timeout(1500)
    pg.evaluate("window.largeurs=[];const n=document.querySelector('.tabs');new ResizeObserver(()=>largeurs.push(n.offsetWidth)).observe(n)")
    for t in ['etude', 'questions', 'horaire', 'questions']:
        pg.tap('#t-' + t)
        pg.wait_for_timeout(900)
        r = pg.evaluate("""()=>{const t=document.querySelector('.tab[aria-selected=true]').getBoundingClientRect(),
            p=document.getElementById('pill').getBoundingClientRect();return [Math.round(p.left-t.left),Math.round(p.width-t.width)]}""")
        ok('pastille alignée sur ' + t, abs(r[0]) <= 1 and abs(r[1]) <= 1, r)
    largeurs = pg.evaluate('largeurs')
    ok('le menu garde la même largeur pendant les transitions', len(set(largeurs)) == 1, largeurs)
    c.close()

    # marge de sécurité et menu agrandi : la place réservée suit la hauteur réelle du menu
    c, pg, errs = ouvrir(b, datetime.datetime(2026, 12, 10, 10, 0))
    pg.add_style_tag(content='.tab{min-height:90px!important}')
    pg.wait_for_timeout(300)
    r = pg.evaluate(BAS, 'horaire')
    ok('menu plus haut (grande police) : le bas reste visible', r['bas'] <= r['nav'], r)

    # minuteur
    onglet(pg, 'etude')
    ok('minuteur : placé dans le flux, avant la liste des séances', pg.evaluate(
        'getComputedStyle(document.getElementById("fwrap")).position === "static" && '
        '!!(document.getElementById("fwrap").compareDocumentPosition(document.getElementById("study")) & 4)'))
    ok('minuteur à l\'arrêt : l\'onglet s\'appelle Étude', pg.text_content('#t-etude span') == 'Étude')
    pg.click('#fcfg')
    ok('réglages du minuteur : panneau sous le minuteur', pg.evaluate(
        'document.getElementById("fpanel").getBoundingClientRect().top >= document.getElementById("focus").getBoundingClientRect().bottom'))
    pg.click('#fcfg')
    pg.click('#fgo')
    pg.clock.run_for(3000)
    onglet(pg, 'horaire')
    a = pg.text_content('#t-etude span')
    pg.clock.run_for(5000)
    z = pg.text_content('#t-etude span')
    ok('minuteur en marche : le temps restant est sur l\'onglet Étude', a.startswith('24:') and z < a, (a, z))
    onglet(pg, 'etude')
    ok('retour sur Étude : le même minuteur continue', pg.text_content('#ftime') <= z and pg.locator('#ftime').count() == 1)
    pg.click('#fgo')
    ok('minuteur en pause : le nom de l\'onglet revient', pg.text_content('#t-etude span') == 'Étude')
    c.close()

    # dimanche : cours = semaine à venir, révision = semaine qui contient aujourd'hui
    c, pg, errs = ouvrir(b, datetime.datetime(2026, 12, 13, 10, 0))
    ok('dimanche : en-tête à la date du jour', texte(pg, 'date') == 'Dimanche 13 décembre', texte(pg, 'date'))
    ok('dimanche, Horaire : semaine 2 à venir', texte(pg, 'wtitle') == 'Semaine 2, à venir' and texte(pg, 'wrange') == 'Cours du 14 au 19 décembre', texte(pg, 'wtitle'))
    onglet(pg, 'etude')
    ok('dimanche, Étude : semaine 1 en cours, du 7 au 13', texte(pg, 'wtitle') == 'Semaine 1, en cours' and texte(pg, 'wrange') == 'Révision du 7 au 13 décembre', (texte(pg, 'wtitle'), texte(pg, 'wrange')))
    ok('dimanche, Étude : la carte du dimanche 13 est « aujourd\'hui » et ouverte', pg.evaluate(
        'const d=document.getElementById("d-dim"); d.classList.contains("open") && d.textContent.includes("13 déc.") && d.querySelector(".dc-head").textContent.includes("aujourd")'))
    ok('dimanche : pas de bouton Aujourd\'hui sur la semaine du jour', pg.is_hidden('#wtoday'))
    pg.locator('#d-dim label.task').first.click()
    ok('séance cochée enregistrée sur la semaine 1', pg.evaluate('!!JSON.parse(localStorage.getItem("l1b-planner-v2")).done["0:dim-0"]'))
    onglet(pg, 'horaire')
    ok('dimanche, retour Horaire : semaine 2', texte(pg, 'wtitle') == 'Semaine 2, à venir')
    pg.click('#gostudy')
    pg.wait_for_timeout(250)
    ok('« Étude de ce jour » garde la semaine du jour consulté', texte(pg, 'wtitle') == 'Semaine 2, à venir' and texte(pg, 'wrange').startswith('Révision du 14'), texte(pg, 'wrange'))
    pg.click('#wtoday')
    ok('« Aujourd\'hui » sur Étude : revient à la semaine 1', texte(pg, 'wtitle') == 'Semaine 1, en cours')
    pg.click('#wnext')
    pg.click('#wnext')
    onglet(pg, 'horaire')
    ok('semaine choisie à la main : conservée au changement d\'onglet', texte(pg, 'wtitle') == 'Semaine 3', texte(pg, 'wtitle'))
    ok('dimanche : aucune erreur JS', not errs, errs)
    c.close()

    # appli restée ouverte à minuit
    c, pg, errs = ouvrir(b, datetime.datetime(2026, 12, 13, 23, 59, 50))
    pg.clock.run_for(20000)
    ok('minuit dimanche → lundi : date, semaine et jour mis à jour',
       texte(pg, 'date') == 'Lundi 14 décembre' and texte(pg, 'wtitle') == 'Semaine 2, en cours' and texte(pg, 'dayname') == 'Lundi 14 décembre',
       (texte(pg, 'date'), texte(pg, 'wtitle'), texte(pg, 'dayname')))
    ok('minuit : aucune erreur JS', not errs, errs)
    c.close()

    # après la dernière semaine prévue : rien n'est annoncé « en cours » à tort
    c, pg, errs = ouvrir(b, datetime.datetime(2027, 5, 10, 10, 0))
    ok('après la semaine 20 : ni « en cours » ni « aujourd\'hui »', texte(pg, 'wtitle') == 'Semaine 20' and pg.locator('#study .dc-head:has-text("aujourd")').count() == 0, texte(pg, 'wtitle'))
    c.close()
    b.close()

print('RESULT', sum(res), '/', len(res))
sys.exit(0 if all(res) else 1)
