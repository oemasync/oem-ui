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
            const times = [];
            let k = 0;
            const iv = setInterval(() => {
                h.scenes = scenes;
                const t0 = performance.now();
                const tick = setInterval(() => {
                    const n = h.querySelectorAll('.cm-storyboard-grid__panel').length;
                    if (n === 480) {
                        clearInterval(tick);
                        times.push(Math.round(performance.now() - t0));
                        if (++k === 3) { clearInterval(iv); resolve(times); }
                    } else if (performance.now() - t0 > 20000) {
                        clearInterval(tick); clearInterval(iv); resolve(times.concat(-1));
                    }
                }, 200);
            }, 400);
        })""")
        print('PASSES (ms):', r, flush=True)
        # responsiveness after render: a select click should land quickly
        t0 = await pg.evaluate("""() => new Promise((resolve) => {
            const h = document.querySelector('[data-testid="storyboard-grid.main"]');
            const t0 = performance.now();
            h.dispatchEvent(new CustomEvent('x', {bubbles: true}));
            const p = new Promise((res) => {
                h.addEventListener('cm:storyboard-grid-select', () => res(performance.now() - t0), {once: true});
                setTimeout(() => res(-1), 5000);
            });
            const el = h.querySelector('.cm-storyboard-grid__panel[data-id="big-0-5"]');
            el.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}));
            p.then((ms) => resolve({eventMs: Math.round(ms), panels: h.querySelectorAll('.cm-storyboard-grid__panel').length}));
        })""")
        print('AFTER RENDER:', r, flush=True)
        await ctx.close()
        await b.close()

asyncio.run(main())
