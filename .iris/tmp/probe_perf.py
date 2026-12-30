import asyncio, os
from playwright.async_api import async_playwright

PAGE = os.environ['OEM_UI_URL'].rstrip('/') + '/studio/storyboard-grid/'

async def main():
    async with async_playwright() as p:
        b = await p.webkit.launch()
        ctx = await b.new_context(viewport={'width': 1280, 'height': 900})
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(PAGE, wait_until='load')
        await pg.wait_for_timeout(600)
        result = await pg.evaluate("""() => new Promise((resolve) => {
            const h = document.querySelector('[data-testid="storyboard-grid.main"]');
            const scenes = [];
            for (let s = 0; s < 12; s++) {
                const panels = [];
                for (let i = 0; i < 40; i++) {
                    panels.push({ id: 'big-' + s + '-' + i, caption: 'Scene ' + (s+1) + ' panel ' + (i+1),
                        length_s: 60 + (i % 90), status: i % 7 === 0 ? 'keyframed' : 'planned' });
                }
                scenes.push({ id: 'big-s' + s, label: 'Scene ' + (s+1), panels });
            }
            const t0 = performance.now();
            let n = 0;
            const iv = setInterval(() => {
                n = h.querySelectorAll('.cm-storyboard-grid__panel').length;
                if (n === 480) { clearInterval(iv); resolve({ms: Math.round(performance.now()-t0), n, errs: window.__errs}); }
                else if (performance.now() - t0 > 20000) { clearInterval(iv); resolve({ms: Math.round(performance.now()-t0), n, errs: window.__errs}); }
            }, 250);
            try { h.scenes = scenes; } catch (e) { resolve({threw: String(e)}); }
        })""")
        print('RESULT', result, 'pageerrors', errs[:3], flush=True)
        await ctx.close()
        await b.close()

asyncio.run(main())
