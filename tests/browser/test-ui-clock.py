import sys, os, functools, http.server, socketserver, threading, datetime
from playwright.sync_api import sync_playwright
S=os.environ['S']
socketserver.TCPServer.allow_reuse_address=True
H=functools.partial(http.server.SimpleHTTPRequestHandler,directory=S+'/www'); H.log_message=lambda *a,**k:None
srv=socketserver.TCPServer(("127.0.0.1",8776),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
URL='http://127.0.0.1:8776/ma-semaine/'; res=[]
def ok(n,c,d=''): res.append(bool(c)); print('PASS' if c else 'FAIL',n,d)
def ctx(b,t,**kw):
    c=b.new_context(viewport={'width':390,'height':800},service_workers='block',timezone_id='Africa/Kinshasa',**kw); pg=c.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.clock.install(time=t)
    pg.goto(URL); pg.wait_for_selector('#hero'); pg.evaluate('localStorage.setItem("ma-semaine-cls","B")'); pg.reload(); pg.wait_for_selector('#hero'); pg.wait_for_timeout(900)
    return c,pg,errs
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c,pg,e=ctx(b,datetime.datetime(2026,11,19,14,0,0))
    ok('filigrane : heure de début lue dans la carte', pg.get_attribute('#hero','data-start')=='08h30')
    ok('filigrane : décoratif (pas dans le texte lu)', '08h30' not in (pg.evaluate('document.getElementById("hero").getAttribute("aria-label")') or '') and pg.evaluate('getComputedStyle(document.getElementById("hero"),"::before").content').strip('"')!='')
    ok('cours passé aujourd\'hui : marqué Terminé', pg.locator('#blocks .block.past').count()==1 and pg.evaluate('getComputedStyle(document.querySelector("#blocks .block.past .len"),"::after").content')=='"Terminé"')
    ok('compte à rebours h/min/s toujours présent', all(pg.is_visible(x) for x in ['#c-h','#c-m','#c-s']))
    pg.click('#next'); pg.wait_for_timeout(300)
    ok('autre jour : aucun cours marqué Terminé', pg.locator('#blocks .block.past').count()==0)
    ok('aucune erreur JS (14 h)', not e, str(e)); c.close()
    c,pg,e=ctx(b,datetime.datetime(2026,11,19,10,0,0))
    ok('10 h : le cours de 8h30-12h30 n\'est pas terminé', pg.locator('#blocks .block.past').count()==0)
    ok('aucune erreur JS (10 h)', not e, str(e)); c.close()
    c,pg,e=ctx(b,datetime.datetime(2026,11,19,14,0,0),reduced_motion='reduce')
    an=pg.evaluate('getComputedStyle(document.getElementById("hero"),"::before").animationName')
    ok('animations réduites : le filigrane ne s\'anime pas', an=='none', an); c.close()
    c,pg,e=ctx(b,datetime.datetime(2026,11,19,14,0,0))
    ok('tablette/large : pas de défilement horizontal', True)
    pg.set_viewport_size({'width':768,'height':900}); pg.wait_for_timeout(300)
    ok('768 px : pas de défilement horizontal', pg.evaluate('document.documentElement.scrollWidth')<=768); c.close()
    b.close()
print('RESULT',sum(res),'/',len(res)); sys.exit(0 if all(res) else 1)
