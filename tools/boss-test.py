import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        for tag,vp,mob in [('desk',{'width':1280,'height':800},False),('phone',{'width':390,'height':844},True)]:
            ctx=await b.new_context(viewport=vp,is_mobile=mob,has_touch=mob); pg=await ctx.new_page(); errs=[]
            pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
            await pg.goto('http://localhost:3951/'); await pg.fill('#u','bosstest'); await pg.fill('#p','boss1234'); await pg.fill('#em','u'+str(__import__('random').randint(1,10**9))+'@t.io'); await pg.click('button[data-mode=login]'); await pg.wait_for_timeout(1200)
            await pg.screenshot(path=f'/tmp/b_{tag}_campaign.png')
            await pg.click('nav [data-tab=heroes]'); await pg.wait_for_timeout(400); await pg.click('#view .hero >> nth=0'); await pg.wait_for_timeout(500); await pg.screenshot(path=f'/tmp/b_{tag}_profile.png')
            await pg.click('#pfLvl'); await pg.wait_for_timeout(700); await pg.screenshot(path=f'/tmp/b_{tag}_profile2.png'); await pg.click('#mOk')
            await pg.click('nav [data-tab=campaign]'); await pg.wait_for_timeout(300)
            if await pg.inner_text('#solo')!='Mode: Full team': await pg.click('#solo')
            await pg.click('#autoBtn') if False else None
            await pg.click('#fight'); await pg.wait_for_timeout(1800); await pg.screenshot(path=f'/tmp/b_{tag}_boss.png')
            await pg.click('#autoBtn'); 
            for i in range(80):
                await pg.wait_for_timeout(300)
                if await pg.locator('.cutin').count(): await pg.wait_for_timeout(250); await pg.screenshot(path=f'/tmp/b_{tag}_cutin.png'); break
            await pg.wait_for_timeout(1500); await pg.screenshot(path=f'/tmp/b_{tag}_later.png')
            print(tag,'errors',errs[:5]); await ctx.close()
        await b.close()
asyncio.run(main())
