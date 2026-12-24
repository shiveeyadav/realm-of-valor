import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--autoplay-policy=no-user-gesture-required'])
        pg=await (await b.new_context(viewport={'width':1280,'height':800})).new_page(); await pg.add_init_script("localStorage.setItem('rov_tour','1')"); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.goto('http://localhost:3941/'); await pg.fill('#u','clash2'); await pg.fill('#p','uitest1'); await pg.fill('#em','u'+str(__import__('random').randint(1,10**9))+'@t.io'); await pg.click('button[data-mode=register]'); await pg.wait_for_timeout(1200)
        await pg.click('#mOk'); await pg.wait_for_timeout(400)
        await pg.click('#solo'); await pg.wait_for_timeout(300); print('heroes:', await pg.eval_on_selector_all('.hpick [data-k]','e=>e.map(x=>x.dataset.k)'))
        await pg.click('.hpick [data-k] >> nth=0'); await pg.click('#mOk'); await pg.click('#fight'); await pg.wait_for_timeout(2000); await pg.click('#advAuto')
        shot=0; last=0
        for i in range(400):
            await pg.wait_for_timeout(100)
            c=await pg.evaluate('window.__rovClash||0')
            if c>last and shot<3: await pg.wait_for_timeout(0); await pg.screenshot(path=f'/tmp/clash_{shot}.png'); shot+=1
            last=c
            if await pg.evaluate("document.querySelector('#adv').classList.contains('hidden')"): break
        print('clashes', last, 'errors', errs[:5]); await b.close()
asyncio.run(main())
