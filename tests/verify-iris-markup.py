#!/usr/bin/env python3
"""
Verify the iris markup audit fixes on the BUILT showcase, in WebKit.

Each check reads the RENDERED page (computed style / rendered text), not the
CSS source, and is written so it FAILS on master's build and PASSES on the
branch build. Every check runs in BOTH themes (dark, light) at BOTH widths
(1440, 390):

  M6  terminal furniture is gone in iris, unchanged in void:
      - endpoint row `$`  (a ::before components.css paints)
      - command palette `>` prompt
      - code bar `[ ]` brackets
      - post head `··· ···.md` decorations
      - list footer `$ cat ` prompt
      every [data-cm-deco] is aria-hidden; the void text is unchanged.
  M7  the foundation type + shape specimens print the CURRENT style's values,
      and the swap runs live on cm:style (cliMono.applyStyle), not only on
      ?cm-style= at load.
  L6  /compare/<family>/ takes ?cm-style=iris on its chrome (a computed
      difference, not only the attribute) and its copy is not stale.
  B3  the sidebar inset text has padding (not flush against its border)
  B4  the two ratio frames carry a visible caption (figure/figcaption)
  B6  the artwork placeholder SVGs use a system font + theme-neutral fills,
      and no old dark fill survives.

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

THEMES = ('dark', 'light')
WIDTHS = (1440, 390)


def open_page(browser, url, style, theme='dark', width=1440):
    page = browser.new_page(viewport={"width": width, "height": 900})
    page.add_init_script(
        "try { localStorage.setItem('cm-theme', %s); } catch(e){}" % repr(theme))
    sep = '&' if '?' in url else '?'
    page.goto(url + sep + 'cm-style=' + style, wait_until='load', timeout=180000)
    page.wait_for_function("document.fonts.status === 'loaded'", timeout=60000)
    page.wait_for_timeout(400)
    return page


def check_m6(browser, bad):
    # (selector, pseudo, name, void-text-must-contain)
    deco = [
        ('.cm-endpoint', '::before', 'endpoint $', None),
        ('.cm-command__bar > span', None, 'command palette >', None),
        ('.cm-codebar__lang [data-cm-deco]', None, 'code bar [ ]', None),
        ('.cm-post-head h1 [data-cm-deco]', None, 'post head ··· ···.md', None),
        ('.cm-list-more [data-cm-deco]', None, 'list footer $ cat', None),
    ]
    for theme in THEMES:
        for width in WIDTHS:
            for style, want in (('void', True), ('iris', False)):
                page = open_page(browser, URL, style, theme, width)
                for sel, pseudo, name, _ in deco:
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
                    tag = 'M6 %s [%s %d]' % (name, theme, width)
                    if not vis.get('found'):
                        bad.append('%s: no element for %s in %s' % (tag, sel, style))
                    elif vis['shown'] != want:
                        bad.append('%s: shown=%s in %s, wanted %s'
                                   % (tag, vis['shown'], style, want))
                # every [data-cm-deco] is aria-hidden
                n_noaria = page.evaluate(
                    """() => [...document.querySelectorAll('[data-cm-deco]')]
                        .filter((e) => e.getAttribute('aria-hidden') !== 'true').length""")
                if n_noaria:
                    bad.append('M6 [%s %d]: %d [data-cm-deco] lack aria-hidden="true"'
                               % (theme, width, n_noaria))
                # void text unchanged
                if style == 'void':
                    txt = page.evaluate(
                        """() => ({
                            code: (document.querySelector('.cm-codebar__lang')||{}).innerText || '',
                            h1: (document.querySelector('.cm-post-head h1')||{}).innerText || '',
                            more: (document.querySelector('.cm-list-more a')||{}).innerText || '',
                        })""")
                    if '[bash]' not in txt['code'].lower():
                        bad.append('M6 void [%s %d]: code bar label %r is not [bash]'
                                   % (theme, width, txt['code']))
                    if not (txt['h1'].startswith('··· ') and txt['h1'].endswith(' ···.md')):
                        bad.append('M6 void [%s %d]: post head h1 %r lost its ··· ···.md'
                                   % (theme, width, txt['h1']))
                    if '$ cat all →' not in txt['more']:
                        bad.append('M6 void [%s %d]: list footer %r is not $ cat all →'
                                   % (theme, width, txt['more']))
                page.close()


def m7_read(page):
    return page.evaluate(
        """() => {
            const rows = [...document.querySelectorAll('[data-cm-type-row]')];
            const find = (label) => rows.find(
                (r) => r.querySelector('.cm-spec__label code').textContent === label);
            const val = (r) => r ? r.querySelector('.cm-spec__val code').textContent : null;
            const rrows = [...document.querySelectorAll('[data-cm-radius-row]')];
            return {
                h1: val(find('h1')), h2: val(find('h2')),
                h3: val(find('h3')), body: val(find('body')),
                r0: val(rrows[0]), r1: val(rrows[1]),
            };
        }""")


def check_m7(browser, bad):
    # (h1px, h2px, h3px, bodypx, r0, r1) per style; h2/h3 are equal in both.
    want = {
        'iris': (24.0, 20.0, 21.6, 14.0, '7px · rounded', '5px · rounded'),
        'void': (32.0, 20.0, 21.6, 16.0, '0px · sharp', '0px · sharp'),
    }
    for theme in THEMES:
        for width in WIDTHS:
            page = open_page(browser, URL, 'void', theme, width)
            for style in ('iris', 'void'):
                page.evaluate("window.cliMono.applyStyle('%s')" % style)
                page.wait_for_timeout(300)
                got = m7_read(page)
                h1, h2, h3, body, r0, r1 = want[style]
                tag = 'M7 %s [%s %d]' % (style, theme, width)
                for key, px in (('h1', h1), ('h2', h2), ('h3', h3), ('body', body)):
                    if not got.get(key):
                        bad.append('%s: no %s type specimen row' % (tag, key))
                    elif ('%gpx' % px) not in got[key]:
                        bad.append('%s: %s specimen reads %r, wanted %spx'
                                   % (tag, key, got[key], px))
                for key, exp in (('r0', r0), ('r1', r1)):
                    if got.get(key) != exp:
                        bad.append('%s: %s radius specimen reads %r, wanted %r'
                                   % (tag, key, got.get(key), exp))
            page.close()


def check_l6(browser, bad):
    cmpurl = URL.rstrip('/') + '/compare/foundation/'
    for theme in THEMES:
        for width in WIDTHS:
            pv = open_page(browser, cmpurl, 'void', theme, width)
            pi = open_page(browser, cmpurl, 'iris', theme, width)
            cmp = pi.evaluate(
                """() => ({
                    style: document.documentElement.getAttribute('data-cm-style'),
                    styles: document.documentElement.getAttribute('data-cm-styles'),
                    stale: document.body.innerText.includes('both frames render'),
                })""")
            tag = 'L6 [%s %d]' % (theme, width)
            if cmp.get('style') != 'iris':
                bad.append('%s: compare <html> data-cm-style=%r, wanted iris'
                           % (tag, cmp.get('style')))
            if 'iris' not in (cmp.get('styles') or ''):
                bad.append('%s: compare <html> data-cm-styles=%r, wanted it to list iris'
                           % (tag, cmp.get('styles')))
            if cmp.get('stale'):
                bad.append('%s: compare page still says "both frames render void"' % tag)
            probe = """() => {
                const btn = document.querySelector('.cm-btn');
                const body = getComputedStyle(document.body);
                return {
                    font: body.fontFamily,
                    radius: btn ? getComputedStyle(btn).borderTopLeftRadius : null,
                };
            }"""
            a = pv.evaluate(probe)
            b = pi.evaluate(probe)
            if a == b:
                bad.append('%s: compare chrome is identical in void and iris '
                           '(font=%r radius=%r) - iris layers not applied'
                           % (tag, a.get('font'), a.get('radius')))
            pv.close()
            pi.close()


def check_b3(browser, bad):
    for theme in THEMES:
        for width in WIDTHS:
            page = open_page(browser, URL, 'iris', theme, width)
            b3 = page.evaluate(
                """() => {
                    const body = document.querySelector('.cm-sidebar__inset .cm-card__body');
                    if (!body) return {body:false};
                    return {body:true, pad: parseFloat(getComputedStyle(body).paddingLeft)};
                }""")
            if not b3.get('body') or b3.get('pad', 0) <= 0:
                bad.append('B3 [%s %d]: sidebar inset text has no padding (pad=%s)'
                           % (theme, width, b3.get('pad')))
            page.close()


def check_b4(browser, bad):
    for theme in THEMES:
        for width in WIDTHS:
            page = open_page(browser, URL, 'iris', theme, width)
            b4 = page.evaluate(
                """() => [...document.querySelectorAll('.cm-ratio')].map((b) => {
                    const cap = b.parentElement.querySelector('figcaption');
                    return {
                        labelledby: b.getAttribute('aria-labelledby'),
                        caption: cap ? cap.innerText.trim() : null,
                        capId: cap ? cap.id : null,
                    };
                })""")
            tag = 'B4 [%s %d]' % (theme, width)
            if len(b4) < 2:
                bad.append('%s: expected two .cm-ratio frames, found %d' % (tag, len(b4)))
            for b in b4:
                if not b['caption']:
                    bad.append('%s: ratio frame has no visible figcaption' % tag)
                elif b['labelledby'] != b['capId']:
                    bad.append('%s: ratio frame aria-labelledby=%r != figcaption id=%r'
                               % (tag, b['labelledby'], b['capId']))
            page.close()


def check_b6(browser, bad):
    # old dark fills that must be gone, and the neutral set that is allowed
    old_fills = ('#242424', '#2a2a2a', '#1e1e1e', '#555555', '#6a6a6a', '#666')
    neutral = ('#6e6e6e', '#8a8a8a', '#9a9a9a', '#262626', '#444444', '#f2f2f2')
    for theme in THEMES:
        for width in WIDTHS:
            page = open_page(browser, URL, 'iris', theme, width)
            svgs = page.evaluate(
                """() => [...document.querySelectorAll('.cm-artwork__img')]
                    .map((i) => decodeURIComponent(i.getAttribute('src')))""")
            tag = 'B6 [%s %d]' % (theme, width)
            for i, src in enumerate(svgs):
                fills = [f for f in old_fills if f in src]
                if fills:
                    bad.append('%s: artwork svg %d still uses a dark fill %s'
                               % (tag, i, fills))
                if '<text' in src and 'font-family' not in src:
                    bad.append('%s: artwork svg %d has <text> but no font-family' % (tag, i))
                # every rect/circle fill must be in the neutral set
                import re
                used = re.findall(r"fill='(%23[0-9a-fA-F]{6})'", src)
                for u in used:
                    if ('#' + u[3:]) not in neutral:
                        bad.append('%s: artwork svg %d uses non-neutral fill %s'
                                   % (tag, i, u))
            page.close()


def main() -> int:
    bad = []
    with sync_playwright() as p:
        browser = p.webkit.launch()
        check_m6(browser, bad)
        check_m7(browser, bad)
        check_l6(browser, bad)
        check_b3(browser, bad)
        check_b4(browser, bad)
        check_b6(browser, bad)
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
