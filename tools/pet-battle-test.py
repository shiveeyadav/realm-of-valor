# Pets show up in battle next to their hero. Server: DATA_DIR=/tmp/rpb PORT=3945 node server.js
from playwright.sync_api import sync_playwright
import random
U='http://localhost:3945/'; ok=lambda c,m: print(('PASS ' if c else 'FAIL ')+m)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for tag,vp in [('desk',{'width':1280,'height':800}),('phone',{'width':390,'height':844})]:
        pg=br.new_page(viewport=vp); pg.add_init_script("localStorage.setItem('rov_tour','1')"); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.route('https://fonts.googleapis.com/**',lambda r:r.fulfill(status=200,content_type='text/css',body=''))
        pg.goto(U); pg.fill('#u','pb'+tag+str(random.randint(100,999))); pg.fill('#p','uitest1'); pg.fill('#em','u'+str(__import__('random').randint(1,10**9))+'@t.io'); pg.click('button[data-mode=register]'); pg.wait_for_selector('#mOk'); pg.click('#mOk')
        team=pg.evaluate("(async()=>{const t=localStorage.getItem('rov_token'),h={'Content-Type':'application/json',Authorization:'Bearer '+t},P=(u,b)=>fetch('/api/'+u,{method:'POST',headers:h,body:JSON.stringify(b)}).then(r=>r.json());const e=await P('pets/egg',{count:1});const k=Object.keys(e.got)[0];await P('pets/unlock',{key:k});const me=await fetch('/api/me',{headers:h}).then(r=>r.json());await P('pets/patron',{key:k,hero:me.state.team[0]});return me.state.team[0]})()")
        pg.click('nav [data-tab=campaign]'); pg.click('nav [data-tab=arena]'); pg.wait_for_selector('[data-opp]')
        ok(pg.evaluate("Object.keys(window.RovPets||{}).length")==1,tag+' battle knows the team pet')
        pg.click('[data-opp] >> nth=0'); pg.wait_for_timeout(3500); pg.screenshot(path=f'/tmp/pb_{tag}_1.png'); pg.wait_for_timeout(3000); pg.screenshot(path=f'/tmp/pb_{tag}_2.png')
        pg.click('#skipBtn'); pg.wait_for_selector('#modal:not(.hidden) #mOk',timeout=30000); ok(True,tag+' fight finished')
        ok(not errs,tag+' no errors '+str(errs[:2])); pg.close()
    br.close()
