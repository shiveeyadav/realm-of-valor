# Pets / Airship / Shop / Grand Arena UI as a brand-new player. Server: DATA_DIR=/tmp/rxu PORT=3944 node server.js
from playwright.sync_api import sync_playwright
import random
U='http://localhost:3944/'; ok=lambda c,m: print(('PASS ' if c else 'FAIL ')+m)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for tag,vp,mob in [('desk',{'width':1280,'height':860},False),('phone',{'width':390,'height':844},True)]:
        ctx=br.new_context(viewport=vp,is_mobile=mob,has_touch=mob); pg=ctx.new_page(); pg.add_init_script("localStorage.setItem('rov_tour','1')"); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.route('https://fonts.googleapis.com/**',lambda r:r.fulfill(status=200,content_type='text/css',body=''))
        pg.goto(U); pg.fill('#u','x'+tag+str(random.randint(100,999))); pg.fill('#p','uitest1'); pg.fill('#em','u'+str(__import__('random').randint(1,10**9))+'@t.io'); pg.click('button[data-mode=register]'); pg.wait_for_selector('#mOk'); pg.click('#mOk')
        pg.click('nav [data-tab=tower]'); pg.wait_for_selector('[data-mode2=pets]'); pg.click('[data-mode2=pets]'); pg.wait_for_selector('.pet')
        ok(pg.locator('.pet').count()==6,tag+' pets page: 6 pets')
        pg.click('[data-egg="1"]'); pg.wait_for_selector('.hatch'); ok('Hatched' in pg.inner_text('#modalCard'),tag+' free egg hatches'); pg.screenshot(path=f'/tmp/x_{tag}_egg.png'); pg.click('#mOk')
        pg.click('[data-pun]:not([disabled])'); pg.wait_for_selector('[data-pat]'); pg.click('[data-pat]'); pg.click('[data-ph] >> nth=0'); pg.wait_for_selector('.patron b')
        ok('Patron of' in pg.inner_text('.pet:not(.locked)'),tag+' pet guards a hero'); pg.screenshot(path=f'/tmp/x_{tag}_pets.png',full_page=True)
        pg.click('[data-mode2=airship]'); pg.wait_for_selector('.mission'); ok(pg.locator('.mission').count()==5,tag+' airship: 5 missions')
        pg.click('[data-asend] >> nth=0'); pg.wait_for_selector('#sGo'); en=pg.is_enabled('#sGo')
        if not en: pg.click('#mX'); pg.click('[data-asend] >> nth=1'); pg.wait_for_selector('#sGo'); en=pg.is_enabled('#sGo')
        ok(en,tag+' auto pick reaches the power needed'); pg.click('#sGo'); pg.wait_for_selector('[data-aru]'); ok(True,tag+' heroes flying with timer')
        pg.click('[data-aru]'); pg.wait_for_selector('[data-acl]'); pg.click('[data-acl]'); pg.wait_for_selector('.chestwrap'); ok('Expedition back' in pg.inner_text('#modalCard'),tag+' rush + collect'); pg.click('#mOk'); pg.wait_for_timeout(300)
        pg.screenshot(path=f'/tmp/x_{tag}_air.png',full_page=True)
        pg.click('[data-mode2=shop]'); pg.wait_for_selector('.offer'); ok(pg.locator('.offer').count()==6,tag+' merchant 6 offers')
        b=pg.locator('[data-buy]:not([disabled])').first; b.click(); pg.wait_for_timeout(600); ok(pg.locator('.offer.sold').count()>=1,tag+' bought an offer')
        pg.click('[data-ss=arena]'); pg.wait_for_selector('[data-abuy]'); ok(pg.locator('[data-abuy]').count()>=10,tag+' arena shop'); pg.screenshot(path=f'/tmp/x_{tag}_shop.png',full_page=True)
        pg.click('nav [data-tab=arena]'); pg.wait_for_selector('[data-am=grand]'); pg.click('[data-am=grand]'); pg.wait_for_selector('.gteam'); ok(pg.locator('.gteam').count()==3,tag+' grand arena: 3 teams')
        pg.click('#gEdit'); pg.wait_for_selector('#gSave'); pg.click('#gAuto'); pg.click('#gSave'); pg.wait_for_timeout(600)
        pg.click('[data-gopp] >> nth=0'); n=0
        for i in range(3):
            pg.wait_for_selector('#skipBtn',state='visible',timeout=20000); pg.click('#skipBtn'); pg.wait_for_selector('#modal:not(.hidden) #mOk',timeout=20000); pg.wait_for_timeout(300); n+=1
            t=pg.inner_text('#modalCard')
            if 'Next battle' in t: pg.click('#mOk'); continue
            break
        ok(('Grand victory' in t or 'Defeat' in t) and 'points' in t, tag+f' best of 3 match finished after {n} battles: '+t.replace(chr(10),' ')[:90]); pg.screenshot(path=f'/tmp/x_{tag}_grand.png'); pg.click('#mOk'); pg.wait_for_timeout(500)
        pg.click('[data-am=arena]'); pg.wait_for_selector('[data-opp]'); ok(True,tag+' back to normal arena')
        ok(not errs,tag+' no page errors '+str(errs[:2])); ctx.close()
    br.close()
