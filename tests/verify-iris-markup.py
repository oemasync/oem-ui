#!/usr/bin/env python3
"""
Verify the iris markup audit fixes on the BUILT showcase, in WebKit.

Each check reads the RENDERED page (computed style / rendered text), not the
CSS source, and is written so it FAILS on master's build and PASSES on the
branch build:

  M6  terminal furniture is gone in iris, unchanged in void:
      - endpoint row `$`  (a ::before components.css paints)
      - command palette `>` prompt
      - code bar `[ ]` brackets
      - post head `··· ···.md` decorations
      - list footer `$ cat ` prompt
  M7  the foundation type + shape specimens print the CURRENT style's values
  L6  /compare/<family>/ takes ?cm-style=iris on its chrome, copy not stale
  B3  the sidebar inset text has padding (not flush against its border)
  B4  the two ratio frames carry a visible caption
  B6  the artwork placeholder SVGs use a system font + theme-neutral fills

Run: OEM_UI_URL=http://localhost:4321/ python tests/verify-iris-markup.py
"""
import os
import sys
import json

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else os.environ.get(
    'OEM_UI_URL', 'http://localhost:4321/').strip()
if not URL:
    sys.exit('OEM_UI_URL required')


def open_page(browser, url, style, theme='dark', width=1440):
    page = browser.new_page(viewport={"width": width, "height": 900})
    page.add_init_script(
        "try { localStorage.setItem('cm-theme', %s); } catch(e){}" % repr(theme))
    sep = '&' if '?' in url else '?'
    page.goto(url + sep + 'cm-style=' + style, wait_until='load', timeout=180000)
    page.wait_for_function("document.fonts.status === 'loaded'", timeout=60000)
    page.wait_for_timeout(400)
    return page


def main() -> int:
    bad = []
    with sync_playwright() as p:
        browser = p.webkit.launch()

        # ---------- M6: decorations hidden in iris, shown in void ----------
        # (selector, void-expected-visible, iris-expected-visible)
        deco = [
            ('.cm-endpoint', '::before', 'endpoint $'),
            ('.cm-command__bar > span', None, 'command palette >'),
            ('.cm-codebar__lang [data-cm-deco]', None, 'code bar [ ]'),
            ('.cm-post-head h1 [data-cm-deco]', None, 'post head ··· ···.md'),
            ('.cm-list-more [data-cm-deco]', None, 'list footer $ cat'),
        ]
        for style, want in (('void', True), ('iris', False)):
            page = open_page(browser, URL, style)
            for sel, pseudo, name in deco:
                vis = page.evaluate(
                    """([sel, pseudo]) => {
                        const el = document.querySelector(sel);
                        if (!el) return {found:false};
                        const cs = getComputedStyle(el, pseudo || null);
                        if (pseudo) {
                            const c = cs.content;
                            return {found:true, shown: c && c !== 'none' && c !== 'normal'};
                        }
                        return {found:true, shown: cs.display !== 'none' && cs.visibility !== 'hidden'};
                    }""", [sel, pseudo])
                if not vis.get('found'):
                    bad.append('M6 %s: no element for %s in %s' % (name, sel, style))
                elif vis['shown'] != want:
                    bad.append('M6 %s: shown=%s in %s, wanted %s'
                               % (name, vis['shown'], style, want))
            page.close()

        # ---------- M7: foundation specimens print the current style ----------
        for style, h1px, bodypx, radius in (
                ('void', 32.0, 16.0, 0.0), ('iris', 24.0, 14.0, 7.0)):
            page = open_page(browser, URL, style)
            got = page.evaluate(
                """() => {
                    const rows = [...document.querySelectorAll('[data-cm-type-row]')];
                    const find = (label) => rows.find(
                        (r) => r.querySelector('.cm-spec__label code').textContent === label);
                    const val = (r) => r.querySelector('.cm-spec__val code').textContent;
                    const rrow = document.querySelector('[data-cm-radius-row]');
                    return {
                        h1: find('h1') ? val(find('h1')) : null,
                        body: find('body') ? val(find('body')) : null,
                        radius: rrow ? val(rrow) : null,
                    };
                }""")
            if not got.get('h1'):
                bad.append('M7 %s: no h1 type specimen row' % style)
            else:
                if ('%gpx' % h1px) not in got['h1']:
                    bad.append('M7 %s: h1 specimen reads %r, wanted %spx'
                               % (style, got['h1'], h1px))
                if ('%gpx' % bodypx) not in got['body']:
                    bad.append('M7 %s: body specimen reads %r, wanted %spx'
                               % (style, got['body'], bodypx))
                want_r = '0px · sharp' if radius == 0 else '%gpx' % radius
                if got['radius'] != want_r:
                    bad.append('M7 %s: radius specimen reads %r, wanted %r'
                               % (style, got['radius'], want_r))
            page.close()

        # ---------- L6: compare chrome takes iris, copy not stale ----------
        page = open_page(browser, URL.rstrip('/') + '/compare/foundation/', 'iris')
        cmp = page.evaluate(
            """() => ({
                style: document.documentElement.getAttribute('data-cm-style'),
                styles: document.documentElement.getAttribute('data-cm-styles'),
                stale: document.body.innerText.includes('both frames render'),
            })""")
        if cmp.get('style') != 'iris':
            bad.append('L6: compare <html> data-cm-style=%r, wanted iris' % cmp.get('style'))
        if 'iris' not in (cmp.get('styles') or ''):
            bad.append('L6: compare <html> data-cm-styles=%r, wanted it to list iris'
                       % cmp.get('styles'))
        if cmp.get('stale'):
            bad.append('L6: compare page still says "both frames render void"')
        page.close()

        # ---------- B3: sidebar inset text has padding ----------
        page = open_page(browser, URL, 'iris')
        b3 = page.evaluate(
            """() => {
                const body = document.querySelector('.cm-sidebar__inset .cm-card__body');
                const card = document.querySelector('.cm-sidebar__inset .cm-card');
                if (!body) return {body:false};
                return {body:true, pad: parseFloat(getComputedStyle(body).paddingLeft),
                        cardPad: card ? parseFloat(getComputedStyle(card).paddingLeft) : 0};
            }""")
        if not b3.get('body') or (b3.get('pad', 0) <= 0 and b3.get('cardPad', 0) <= 0):
            bad.append('B3: sidebar inset text has no padding (body=%s pad=%s cardPad=%s)'
                       % (b3.get('body'), b3.get('pad'), b3.get('cardPad')))
        page.close()

        # ---------- B4: ratio frames carry a visible caption ----------
        page = open_page(browser, URL, 'iris')
        b4 = page.evaluate(
            """() => {
                const boxes = [...document.querySelectorAll('.cm-ratio')];
                return boxes.map((b) => {
                    const t = b.parentElement.innerText.trim();
                    return {label: b.getAttribute('aria-label'), caption: t};
                });
            }""")
        if len(b4) < 2:
            bad.append('B4: expected two .cm-ratio frames, found %d' % len(b4))
        for b in b4:
            if not b['caption']:
                bad.append('B4: ratio frame %r has no visible caption' % b['label'])
        page.close()

        # ---------- B6: artwork SVGs use a system font + neutral fills ----------
        page = open_page(browser, URL, 'iris')
        b6 = page.evaluate(
            """() => [...document.querySelectorAll('.cm-artwork__img')]
                .map((i) => decodeURIComponent(i.getAttribute('src')))""")
        for i, src in enumerate(b6):
            if 'poster' in src or 'backdrop' in src:
                if 'font-family' not in src:
                    bad.append('B6: artwork svg %d has no font-family' % i)
                if '%23242424' in src or '%23666' in src:
                    bad.append('B6: artwork svg %d still uses a hardcoded dark fill' % i)
        page.close()

        browser.close()

    print(json.dumps({'checks': 'M6 M7 L6 B3 B4 B6', 'url': URL}, indent=2))
    print()
    if bad:
        for b in bad:
            print('FAIL', b)
        return 1
    print('PASS iris markup audit: M6 M7 L6 B3 B4 B6')
    return 0


if __name__ == '__main__':
    sys.exit(main())