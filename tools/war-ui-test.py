# Needs: DATA_DIR=/tmp/rui PORT=3940 node server.js (fresh data dir), then run tools/social-ui-test.py first (it makes the 'tourist' player)
from playwright.sync_api import sync_playwright
import json,urllib.request
U='http://localhost:3940'
def call(p,b,t):
  r=urllib.request.urlopen(urllib.request.Request(U+'/api/'+p,data=json.dumps(b).encode(),headers={'Content-Type':'application/json','Authorization':'Bearer '+t})); return json.load(r)
tok=call('login',{'username':'tourist','password':'secret1'},'')['token']
for _ in range(4):  # a few campaign wins pay for the 5,000-gold guild
  try: b_=call('battle/start',{},tok); call('battle/finish',{'battleId':b_['battleId'],'casts':[]},tok)
  except urllib.error.HTTPError: break
try: call('guild/create',{'name':'Tour Guild'},tok)
except urllib.error.HTTPError as e: print('guild create:', e.read()[:120])
ok=lambda c,m: print(('PASS ' if c else 'FAIL ')+m)
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page(viewport={'width':430,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.route('**/*', lambda r: r.abort() if ('fonts.g' in r.request.url or 'shipvolta' in r.request.url) else r.continue_())
  pg.goto(U); pg.evaluate(f"localStorage.setItem('rov_token','{tok}');localStorage.setItem('rov_mode','war')"); pg.goto(U); pg.wait_for_timeout(1200)
  pg.click('nav [data-tab=tower]'); pg.wait_for_selector('.wartargets'); ok(pg.locator('.wt').count()>=3,'war targets shown'); pg.screenshot(path='/tmp/s_war.png')
  pg.click('[data-wt] >> nth=0'); pg.wait_for_selector('#skipBtn',timeout=20000); pg.click('#skipBtn'); pg.wait_for_selector('#modal:not(.hidden)',timeout=20000); pg.wait_for_timeout(400)
  t=pg.inner_text('#modalCard'); ok('Victory' in t or 'Defeat' in t,'war battle result: '+t.replace('\n',' ')[:80]); pg.click('#mOk'); pg.wait_for_timeout(900)
  ok('1/2 attacks left' in pg.inner_text('#view'),'one attack used')
  pg.click('[data-mode2=guild]'); pg.wait_for_selector('#rGo'); pg.click('#rGo'); pg.wait_for_selector('#skipBtn',timeout=20000); pg.click('#skipBtn'); pg.wait_for_selector('#modal:not(.hidden)',timeout=20000); pg.click('#mOk'); pg.wait_for_timeout(600)
  pg.click('nav [data-tab=ranks]'); pg.wait_for_timeout(400); pg.click('[data-rk=hof]'); pg.wait_for_timeout(800); ok('tourist' in pg.inner_text('#view'),'raid damage shows in Hall of Fame'); pg.screenshot(path='/tmp/s_hof.png')
  pg.click('nav [data-tab=tower]'); pg.wait_for_timeout(300); pg.click('[data-mode2=pass]'); pg.wait_for_selector('.passrows'); ok('20/100 XP' in pg.inner_text('#view') or 'XP' in pg.inner_text('.passhead'),'pass XP after battles: '+pg.inner_text('.passhead small')[:40])
  print('errs',errs)
