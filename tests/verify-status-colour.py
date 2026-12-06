#!/usr/bin/env python3
"""Status colour, measured in WebKit: the hue a state paints, in both themes,
with colour on (the default) and inside data-cm-chroma="off".

WHY THIS FILE EXISTS. tests/run.mjs proves the CSS is written right: every
state rule reads `var(--tone, <grey>)`, every setter lists its state, the
token hexes are AA. None of that proves a browser resolves it. A setter that
loses a specificity fight, a `--tone` that is inherited from the wrong
ancestor, or an `initial` that a browser does not treat as invalid would all
pass the suite and paint the wrong colour.

So the specimen in #chroma (surfaces page) is measured: two columns of the
same markup, the first at the default and the second inside
data-cm-chroma="off". For each probe the computed colour of the painted part
must be the theme's --chroma-<role> in the first column and must NOT be any
hue in the second (it must equal the grey the same probe paints without any
tone). Text probes are also checked for 4.5:1 against the background they
actually sit on.

WHY IT LOOPS OVER STYLES. A style is a second axis on top of the theme: the
page names the ones it has on <html data-cm-styles>, a returning visitor's
choice arrives in localStorage under `cm-style`, and the guard writes the
winner to <html data-cm-style>. The axes are independent, so the sweep is
every style the page names times every theme. The style is seeded the way the
guard reads it (localStorage, before any page script) and then read back off
the element the guard writes, so a style that never lands fails here instead
of showing up as a whole sweep measured in the wrong palette.

A page that names no styles has exactly one, `void`. Nothing is seeded for
it and every check is named for the theme alone, which is why this harness's
output on a build with no style support is byte-for-byte the single-style run
it always was. A page that names styles names the style in every check, so a
failure says which style broke rather than leaving two runs with identical
check names.

Usage: verify-status-colour.py [URL]   (or OEM_UI_URL)
"""
import os
import re
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('OEM_UI_URL', 'http://127.0.0.1:4321/')
URL = BASE.rstrip('/') + '/f/surfaces/'
fails = []
passed = 0

# The page's own list, read once from a document with no style seeded: empty
# when the attribute is absent or empty (a build with no styles at all), the
# listed names in the page's order otherwise.
STYLES_JS = "() => { const v = document.documentElement.getAttribute('data-cm-styles'); return v ? v.split(',').map(s => s.trim()).filter(Boolean) : []; }"
# What the guard leaves behind: the value it applied, or the default's own
# name when it wrote nothing (dark is left unwritten for the same reason).
APPLIED_JS = "() => document.documentElement.getAttribute('data-cm-style') || 'void'"


def check(name, ok, detail=''):
    global passed
    print(('ok    ' if ok else 'FAIL  ') + name + ('' if ok else '  :: ' + str(detail)))
    if ok:
        passed += 1
    else:
        fails.append(name)


# selector inside a column, role, property, is it text (needs 4.5:1)
PROBES = [
    ('.cm-chip--ok', 'ok', 'color', True),
    ('.cm-chip--warn', 'warn', 'color', True),
    ('.cm-chip--err', 'err', 'color', True),
    ('.cm-chip--info', 'info', 'color', True),
    ('.cm-alert--err', 'err', 'border-left-color', False),
    ('.cm-alert--warn', 'warn', 'border-left-color', False),
    ('.cm-alert--ok', 'ok', 'border-left-color', False),
    ('.cm-alert--info', 'info', 'border-left-color', False),
    ('.cm-status-code--ok', 'ok', 'color', True),
    ('.cm-status-code--warn', 'warn', 'color', True),
    ('.cm-status-code--err', 'err', 'color', True),
    ('.cm-method--delete', 'err', 'color', True),
    ('.cm-btn--danger', 'err', 'border-top-color', False),
    ('.cm-field__error', 'err', 'color', True),
    ('.cm-stat.cm-tone--ok', 'ok', 'border-top-color', False),
    ('.cm-dot.cm-tone--err', 'err', 'background-color', False, 'selected-bg'),
]

PROBE_IN = r"""([sel, prop, token]) => {
  const el = document.querySelector(sel);
  if (!el) return null;
  const sp = document.createElement('span');
  sp.style.color = 'var(--' + token + ')';
  el.appendChild(sp);
  const c = getComputedStyle(sp).color;
  sp.remove();
  return c;
}"""

READ = r"""([sel, prop]) => {
  const cols = [...document.querySelectorAll('#chroma .cm-surface.cm-surface--flat.cm-stack')];
  return cols.map((c) => {
    const el = c.querySelector(sel);
    if (!el) return null;
    const v = getComputedStyle(el).getPropertyValue(prop);
    // the opaque background the element actually sits on
    let bg = null;
    for (let a = el; a; a = a.parentElement) {
      const b = getComputedStyle(a).backgroundColor;
      const m = /rgba?\(([^)]+)\)/.exec(b);
      if (m) { const p = m[1].split(',').map(Number); if (p.length < 4 || p[3] > 0) { bg = b; if (p.length < 4 || p[3] >= 1) break; } }
    }
    return {v, bg, off: c.getAttribute('data-cm-chroma')};
  });
}"""

TOKENS = r"""() => {
  const s = getComputedStyle(document.querySelector('#chroma .cm-surface.cm-surface--flat.cm-stack'));
  const o = {};
  for (const r of ['ok', 'warn', 'err', 'info']) o[r] = s.getPropertyValue('--chroma-' + r).trim();
  return o;
}"""


def rgb(v):
    m = re.search(r'rgba?\(([^)]+)\)', v or '')
    if m:
        p = [float(x) for x in m.group(1).replace('/', ',').split(',') if x.strip()]
        return tuple(int(round(x)) for x in p[:3]), (p[3] if len(p) > 3 else 1.0)
    m = re.fullmatch(r'#([0-9a-fA-F]{6})', (v or '').strip())
    if m:
        h = m.group(1)
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)), 1.0
    return None, None


def lum(c):
    def ch(x):
        x /= 255
        return x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4
    r, g, b = (ch(x) for x in c)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def ratio(a, b):
    la, lb = lum(a), lum(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


def is_grey(c):
    return max(c) - min(c) <= 12


def sweep(browser, style, theme):
    """Every probe, once, in one style x theme. `style` None = the page names none."""
    # One label for the whole run: the theme alone when the page names no
    # styles (so today's output is unchanged), the style and theme otherwise,
    # so two styles in one run never produce two identical check names.
    label = theme if style is None else f'{style}/{theme}'
    ctx = browser.new_context(viewport={'width': 1280, 'height': 900})
    ctx.add_init_script(f"try {{ localStorage.setItem('cm-theme', '{theme}'); }} catch (e) {{}}")
    # Seeded the way a returning visitor's choice arrives, and only when the
    # page says it has styles: on a build with no style support the key is one
    # nothing reads, and writing it would make this a different run.
    if style is not None:
        ctx.add_init_script(f"try {{ localStorage.setItem('cm-style', '{style}'); }} catch (e) {{}}")
    pg = ctx.new_page()
    pg.goto(URL, wait_until='load', timeout=240000)
    # The guard sets data-theme="light" and leaves dark as the default.
    got_theme = pg.evaluate("document.documentElement.getAttribute('data-theme') || 'dark'")
    check(f'{label}: the page is in the {theme} theme', got_theme == theme, got_theme)
    # ... and it writes the style it applied, so a style that never landed is
    # named here rather than showing up as a palette that measures wrong.
    if style is not None:
        got_style = pg.evaluate(APPLIED_JS)
        check(f'{label}: the page is in the {style} style', got_style == style, got_style)
    cols = pg.evaluate("document.querySelectorAll('#chroma .cm-surface.cm-surface--flat.cm-stack').length")
    check(f'{label}: the #chroma specimen has two columns', cols == 2, cols)
    offs = pg.evaluate("[...document.querySelectorAll('#chroma .cm-surface.cm-surface--flat.cm-stack')].map(c => c.getAttribute('data-cm-chroma'))")
    check(f'{label}: only the second column is off', offs == [None, 'off'], offs)
    tok = {k: rgb(v)[0] for k, v in pg.evaluate(TOKENS).items()}
    check(f'{label}: the four tokens resolve to colours', all(tok.values()), tok)
    for probe in PROBES:
        sel, role, prop, text = probe[:4]
        plain = probe[4] if len(probe) > 4 else None
        on, off = pg.evaluate(READ, [sel, prop])
        if not on or not off:
            check(f'{label}: {sel} is in both columns', False, (on, off))
            continue
        c_on, _ = rgb(on['v'])
        c_off, _ = rgb(off['v'])
        check(f'{label}: {sel} {prop} is --chroma-{role} by default', c_on == tok[role], f"{on['v']} vs {tok[role]}")
        if plain:
            # The dot's fallback is the SELECTION fill, because that is what
            # the untoned `.cm-dot--on` paints: grey in void, indigo in iris.
            # The claim is unchanged - without chroma the element is exactly
            # the colour it would have been - so it is measured against that
            # token rather than against a literal grey.
            # Read the token where the DOT lives: the flat swatch column is
            # not the subtree the token is declared on, so the column's own
            # computed value is empty for --selected-bg in one theme.
            raw = pg.evaluate(PROBE_IN, [sel, prop, plain])
            c_plain = rgb(raw)[0] if raw else None
            check(f'{label}: {sel} {prop} is the plain colour with data-cm-chroma="off"',
                  c_off is not None and c_plain is not None and c_off == c_plain,
                  f"{off['v']} vs plain {raw}")
            # Finding 10: VOID's untoned dot is GREY - that is master's
            # behaviour and a pinned claim, not a side effect of the token
            # names. The comparison above would pass a chromatic plain
            # colour that happened to match; this says the colour is grey.
            if style is None or style == 'void':
                check(f'{label}: {sel} {prop} is grey in void with data-cm-chroma="off"',
                      c_off is not None and is_grey(c_off), off['v'])
        else:
            check(f'{label}: {sel} {prop} is grey with data-cm-chroma="off"', c_off is not None and is_grey(c_off), off['v'])
        if text and on['bg']:
            bg_c, _ = rgb(on['bg'])
            r = ratio(c_on, bg_c)
            check(f'{label}: {sel} text is AA on its background ({r:.2f}:1)', r >= 4.5, f"{on['v']} on {on['bg']}")
    # The danger button's hover fill, through a real pointer.
    btn = pg.locator('#chroma .cm-surface.cm-surface--flat.cm-stack').nth(0).locator('.cm-btn--danger')
    btn.scroll_into_view_if_needed()
    btn.hover()
    pg.wait_for_timeout(400)
    hv = btn.evaluate("e => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]")
    fill, ink = rgb(hv[0])[0], rgb(hv[1])[0]
    check(f'{label}: a hovered danger button fills with --chroma-err', fill == tok['err'], hv)
    if fill and ink:
        check(f'{label}: its label is AA on the fill ({ratio(fill, ink):.2f}:1)', ratio(fill, ink) >= 4.5, hv)
    ctx.close()


with sync_playwright() as p:
    b = p.webkit.launch()
    probe = b.new_context(viewport={'width': 1280, 'height': 900})
    probe_page = probe.new_page()
    probe_page.goto(URL, wait_until='load', timeout=240000)
    listed = probe_page.evaluate(STYLES_JS)
    probe.close()
    for style in (listed or [None]):
        for theme in ('dark', 'light'):
            sweep(b, style, theme)
    b.close()

print(f'\n{passed} passed, {len(fails)} failed')
sys.exit(1 if fails else 0)
