import asyncio, os
from playwright.async_api import async_playwright

PAGE = os.environ['OEM_UI_URL'].rstrip('/') + '/studio/storyboard-grid/'
SVG = 'data:image/svg+xml;utf8,' + '%3Csvg xmlns="http://www.w3.org/2000/svg" width="160" height="100"%3E%3Crect width="160" height="100" fill="%23ccc"/%3E%3C/svg%3E'

async def once(browser, with_thumb, label):
    ctx = await browser.new_context(viewport={'width': 1280, 'height': 900})
    pg = await ctx.new_page()
    await pg.goto(PAGE, wait_until='load')
    await pg.wait_for_timeout(300)
    r = await pg.evaluate("""([withThumb]) => new Promise((resolve) => {
        const h = document.querySelector('[data-testid="storyboard-grid.main"]');
        const scenes = [];
        for (let s = 0; s < 12; s++) {
            const panels = [];
            for (let i = 0; i < 40; i++) {
                panels.push({ id: 'big-' + s + '-' + i, caption: 'Scene ' + (s+1) + ' panel ' + (i+1),
                    length_s: 60 + (i % 90), status: i % 7 === 0 ? 'keyframed' : 'planned',
                    thumb: withThumb ? 'data:image/svg+xml;utf8,%3Csvg xmlns="http://www.w3.org/2000/svg" width="160" height="100"%3E%3Crect width="160" height="100" fill="%23ccc"/%3E%3C/svg%3E' : undefined });
            }
            scenes.push({ id: 'big-s' + s, label: 'Scene ' + (s+1), panels });
        }
        const t0 = performance.now();
        h.scenes = scenes;
        const iv = setInterval(() => {
            if (h.querySelectorAll('.cm-storyboard-grid__panel').length === 480) {
                clearInterval(iv); resolve(Math.round(performance.now() - t0));
            } else if (performance.now() - t0 > 20000) { clearInterval(iv); resolve(-1); }
        }, 200);
    })""", [with_thumb])
    print(label, r, flush=True)
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.webkit.launch()
        for i in range(2):
            await once(b, False, f'no thumb run {i+1}:')
            await once(b, True, f'with thumb run {i+1}:')
        await b.close()

asyncio.run(main())
