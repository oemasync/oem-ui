import asyncio, os
from playwright.async_api import async_playwright

PAGE = os.environ['OEM_UI_URL'].rstrip('/') + '/studio/storyboard-grid/'

async def main():
    async with async_playwright() as p:
        b = await p.webkit.launch()
        ctx = await b.new_context(viewport={'width': 1280, 'height': 900})
        pg = await ctx.new_page()
        await pg.goto(PAGE, wait_until='load')
        await pg.wait_for_timeout(600)
        r = await pg.evaluate("""() => new Promise((resolve) => {
            const host = document.createElement('div');
            document.body.appendChild(host);
            const t0 = performance.now();
            for (let i = 0; i < 480; i++) {
                const d = document.createElement('div');
                d.textContent = 'panel ' + i;
                host.appendChild(d);
            }
            resolve({plain: Math.round(performance.now() - t0)});
        })""")
        print('PLAIN 480 DIVS (ms):', r, flush=True)
        await ctx.close()
        await b.close()

asyncio.run(main())
