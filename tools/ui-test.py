import asyncio, sys
from playwright.async_api import async_playwright
async def run(vp, tag, mobile):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx=await b.new_context(viewport=vp, is_mobile=mobile, has_touch=mobile, device_scale_factor=1)
        pg=await ctx.new_page(); await pg.add_init_script("localStorage.setItem('rov_tour','1')"); errs=[]
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
        pg.on('response', lambda r: errs.append(f'HTTP {r.status} {r.url}') if r.status>=400 else None)
        await pg.goto('http://localhost:3941/'); await pg.screenshot(path=f'/tmp/ui_{tag}_0login.png')
        await pg.fill('#u','ui'+tag); await pg.fill('#p','uitest1'); await pg.fill('#em','u'+str(__import__('random').randint(1,10**9))+'@t.io'); await pg.click('button[data-mode=register]'); await pg.wait_for_timeout(1200)
        await pg.screenshot(path=f'/tmp/ui_{tag}_1welcome.png')
        await pg.click('#mOk'); await pg.wait_for_timeout(400); await pg.screenshot(path=f'/tmp/ui_{tag}_2campaign.png')
        for t in ['heroes','team','summon','tower','arena','gifts','ranks']:
            await pg.click(f'nav [data-tab={t}]'); await pg.wait_for_timeout(500); await pg.screenshot(path=f'/tmp/ui_{tag}_tab_{t}.png')
        await pg.click('nav [data-tab=arena]'); await pg.wait_for_timeout(800)
        await pg.click('[data-opp] >> nth=0'); await pg.wait_for_timeout(2500); await pg.screenshot(path=f'/tmp/ui_{tag}_arena_fight.png')
        await pg.click('#skipBtn'); await pg.wait_for_selector('#modal:not(.hidden)', timeout=15000); await pg.wait_for_timeout(300); print(tag,'modal:',(await pg.inner_text('#modalCard'))[:200].replace(chr(10),' ')); await pg.screenshot(path=f'/tmp/ui_{tag}_arena_result.png'); await pg.click('#mOk'); await pg.wait_for_timeout(600)
        await pg.click('nav [data-tab=campaign]'); await pg.wait_for_timeout(400)
        await pg.click('#solo'); await pg.wait_for_timeout(300); await pg.click('.hpick [data-k] >> nth=0'); await pg.click('#mOk')
        await pg.click('#fight'); await pg.wait_for_timeout(2500)  # adventure: one hero runs the stage
        await pg.click('#advR'); await pg.wait_for_timeout(200); await pg.click('#advAtk'); await pg.click('#advDash'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path=f'/tmp/ui_{tag}_3solo.png'); await pg.click('#advAuto')
        await pg.wait_for_function("document.querySelector('#adv').classList.contains('hidden')", timeout=90000); await pg.wait_for_timeout(600)
        await pg.screenshot(path=f'/tmp/ui_{tag}_5result.png')
        print(tag, 'errors:', errs[:8]); await b.close()
async def main():
    await run({'width':1280,'height':800},'desk',False)
    await run({'width':390,'height':844},'phone',True)
asyncio.run(main())
