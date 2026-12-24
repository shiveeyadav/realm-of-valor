import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        for tag,vp,mob in [('desk',{'width':1280,'height':800},False),('phone',{'width':390,'height':844},True)]:
            ctx=await b.new_context(viewport=vp,is_mobile=mob,has_touch=mob); pg=await ctx.new_page(); await pg.add_init_script("localStorage.setItem('rov_tour','1')"); errs=[]
            pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
            await pg.goto('http://localhost:3951/'); await pg.fill('#u','boss'+tag); await pg.fill('#p','boss1234'); await pg.fill('#em','u'+str(__import__('random').randint(1,10**9))+'@t.io'); await pg.click('button[data-mode=register]'); await pg.wait_for_timeout(1200)
            while await pg.locator('#modal:not(.hidden) #mOk').count(): await pg.click('#mOk'); await pg.wait_for_timeout(500)
            await pg.screenshot(path=f'/tmp/b_{tag}_campaign.png')
            await pg.click('nav [data-tab=heroes]'); await pg.wait_for_timeout(400); await pg.click('#view .hero >> nth=0'); await pg.wait_for_timeout(500); await pg.screenshot(path=f'/tmp/b_{tag}_profile.png')
            await pg.click('#pfLvl'); await pg.wait_for_timeout(700); await pg.screenshot(path=f'/tmp/b_{tag}_profile2.png'); await pg.click('#mOk')
            await pg.click('nav [data-tab=campaign]'); await pg.wait_for_timeout(300)
            await pg.click('#autoBtn') if False else None
            await pg.click('#fight'); await pg.wait_for_timeout(1800); await pg.screenshot(path=f'/tmp/b_{tag}_boss.png')
            ok = await pg.locator('canvas').count() > 0; print(tag, 'PASS campaign battle opens' if ok else 'FAIL campaign battle did not open')
            errs=[e for e in errs if 'TUNNEL' not in e]; print(tag, 'PASS no page errors' if not errs else 'FAIL errors')
            print(tag,'errors',errs[:5]) if errs else None; await ctx.close()
        await b.close()
asyncio.run(main())
