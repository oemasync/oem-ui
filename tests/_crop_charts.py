#!/root/.venvs/mau/bin/python
"""Before/after crops of #charts pie + radial, both themes, desktop+mobile."""
import os
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1]
OUT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)
SEL = '#charts'


def shoot(browser, theme, w, h, tag):
    page = browser.new_page(viewport={'width': w, 'height': h})
    if theme == 'light':
        page.add_init_script("try{localStorage.setItem('cm-theme','light')}catch(e){}")
    page.goto(URL, wait_until='load', timeout=180000)
    page.wait_for_function("() => window.cliMono && document.querySelector('#cmc-pie svg')", timeout=60000)
    page.wait_for_timeout(400)
    pie = page.query_selector('#cmc-pie')
    rad = page.query_selector('#cmc-radial')
    pie.screenshot(path=os.path.join(OUT, '%s-pie.png' % tag))
    rad.screenshot(path=os.path.join(OUT, '%s-radial.png' % tag))
    page.close()


with sync_playwright() as p:
    b = p.webkit.launch()
    for theme in ('dark', 'light'):
        for (w, h) in ((1440, 900), (390, 844)):
            shoot(b, theme, w, h, '%s-%dx%d' % (theme, w, h))
    b.close()
print('crops written to', OUT)