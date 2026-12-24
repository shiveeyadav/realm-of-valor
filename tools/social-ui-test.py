# Needs: DATA_DIR=/tmp/rui PORT=3940 node server.js (fresh data dir)
from playwright.sync_api import sync_playwright
import json,urllib.request
U='http://localhost:3940'
def reg(n):
  r=urllib.request.urlopen(urllib.request.Request(U+'/api/register',data=json.dumps({'username':n,'password':'secret1','email':n+'@x.com'}).encode(),headers={'Content-Type':'application/json'})); return json.load(r)['token']
tok=reg('tourist'); reg('pal')
ok=lambda c,m: print(('PASS ' if c else 'FAIL ')+m)
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page(viewport={'width':430,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.route('**/*', lambda r: r.abort() if ('fonts.g' in r.request.url or 'shipvolta' in r.request.url) else r.continue_())
  pg.goto(U); pg.evaluate(f"localStorage.setItem('rov_token','{tok}')"); pg.goto(U); pg.wait_for_selector('.tourcard',timeout=5000); ok(True,'tour shows for a new player')
  pg.screenshot(path='/tmp/s_tour.png')
  for i in range(6): pg.click('#tNext'); pg.wait_for_timeout(150)
  pg.wait_for_timeout(500); ok(pg.query_selector('.tour') is None,'tour closes')
  pg.reload(); pg.wait_for_timeout(1500); ok(pg.query_selector('.tour') is None,'tour not shown again')
  # modes: war without guild
  pg.click('nav [data-tab=tower]'); pg.wait_for_timeout(500); pg.click('[data-mode2=war]'); pg.wait_for_timeout(800); ok('Join or start a guild' in pg.inner_text('#view'),'war asks to join a guild')
  pg.click('[data-mode2=pass]'); pg.wait_for_selector('.passrows'); ok(pg.locator('.prow').count()==31,'pass shows 30 levels'); pg.screenshot(path='/tmp/s_pass.png')
  # make guild: needs 5000 gold — new players start with 4500? test via api
  pg.click('nav [data-tab=ranks]'); pg.wait_for_timeout(800)
  pg.click('[data-rk=friends]'); pg.wait_for_selector('#fAdd'); pg.fill('#fName','pal'); pg.click('#fAdd button'); pg.wait_for_timeout(600); ok('request sent' in pg.inner_text('#toast').lower(),'friend request from UI')
  pg.click('[data-rk=hof]'); pg.wait_for_timeout(800); ok('Hall of Fame' in pg.inner_text('#view'),'hall of fame screen'); 
  pg.click('[data-rk=settings]'); pg.wait_for_timeout(300); pg.click('#sEn'); pg.wait_for_timeout(500); ok('off' in pg.inner_text('#toast'),'mail setting toggles')
  pg.click('#sTour'); pg.wait_for_selector('.tourcard'); pg.click('#tSkip'); ok(pg.query_selector('.tour') is None,'tour again + skip')
  pg.click('[data-rk=board]'); pg.wait_for_timeout(700); ok('Leaderboard' in pg.inner_text('#view'),'leaderboard still works')
  print('errs',errs)
