#!/usr/bin/env python3
"""Chromium proof that iris retunes field and rail-nav sizing ONLY under a
fine pointer, and that void keeps master's values at both pointers.

Measured in the headless engines this suite runs (quote, not memory):
WebKit (Playwright, this checkout's build) reports fine=True,
coarse=False, none=False - so the fine path CAN be measured in WebKit;
Chromium's default context reports the same; a Chromium context with
has_touch/is_mobile reports fine=False, coarse=True. This harness drives
Chromium because the coarse context is a real context there, not a media
override: headless Chromium reports `pointer: fine` whatever
`Emulation.setEmulatedMedia` says. Both branches are exercised here
(fine = default context, coarse = touch context), so neither is dead.

  fine   iris --field-font 14px, --rail-row-h 24px, --rail-nav-row-h 32px
         void --field-font 16px, --rail-row-h 24px, --rail-nav-row-h 44px
  coarse iris 16px, --rail-row-h 24px, --rail-nav-row-h 44px
         void 16px, --rail-row-h 24px, --rail-nav-row-h 44px

The flat header row (--rail-row-h) is 1.5rem at every pointer in both
styles; only the vertical rail's nav row (--rail-nav-row-h) is
pointer-sized, and only in iris.

Run it through scripts/run-browser-harnesses.mjs (it reads OEM_UI_URL) or by
hand with OEM_UI_URL set.
"""
import os
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('OEM_UI_URL')
if not URL:
    raise SystemExit('no URL: set OEM_UI_URL or pass the URL as argv[1]')

results = []


def check(name, ok, detail=None):
    results.append((name, bool(ok), detail))
    print(('ok   ' if ok else 'FAIL ') + name +
          ((' :: ' + repr(detail)) if detail is not None else ''))


# The four values, read off the document element and off a real field.
PROBE = """() => {
    const cs = getComputedStyle(document.documentElement);
    const field = document.querySelector('.cm-input');
    const head = document.querySelector('.cm-header__link');
    return {
        fieldFont: field ? getComputedStyle(field).fontSize : null,
        fieldFontToken: cs.getPropertyValue('--field-font').trim(),
        railRowH: cs.getPropertyValue('--rail-row-h').trim(),
        railNavRowH: cs.getPropertyValue('--rail-nav-row-h').trim(),
        headH: head ? getComputedStyle(head).minHeight : null,
        pointerFine: matchMedia('(pointer: fine)').matches,
        pointerCoarse: matchMedia('(pointer: coarse)').matches
    };
}"""

# (style, pointer, want_field, want_rail, want_nav)
CASES = [
    ('iris', 'fine', '14px', '1.5rem', '2rem'),
    ('void', 'fine', '16px', '1.5rem', '44px'),
    ('iris', 'coarse', '16px', '1.5rem', '44px'),
    ('void', 'coarse', '16px', '1.5rem', '44px'),
]


def run(browser, style, pointer):
    # A context, not a media override: headless Chromium reports
    # `pointer: fine` whatever `Emulation.setEmulatedMedia` says, but a
    # context created with `has_touch` really does match `(pointer: coarse)`.
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900},
                              has_touch=(pointer == 'coarse'),
                              is_mobile=(pointer == 'coarse'))
    page = ctx.new_page()
    page.add_init_script(
        "try { localStorage.setItem('cm-style', %s); } catch (e) {}"
        % ('"%s"' % style if style else 'null'))
    page.goto(URL, wait_until='load', timeout=180000)
    page.wait_for_timeout(500)
    got = page.evaluate(
        "() => document.documentElement.getAttribute('data-cm-style') || 'void'")
    if got != style:
        raise SystemExit('the page is in the %s style, not %s' % (got, style))
    p = page.evaluate(PROBE)
    ctx.close()
    return p


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for style, pointer, want_field, want_rail, want_nav in CASES:
        p = run(browser, style, pointer)
        tag = ' [%s/%s]' % (style, pointer)
        # A headless Chromium may report the capability we asked for, or may
        # not; assert what we asked for so a silent no-op cannot pass.
        want_fine = pointer == 'fine'
        check('the engine reports pointer: %s%s' % (pointer, tag),
              p['pointerFine'] == want_fine, p)
        check('iris/void field type under %s%s' % (pointer, tag),
              p['fieldFont'] == want_field,
              {'fieldFont': p['fieldFont'], 'want': want_field,
               'token': p['fieldFontToken']})
        check('the rail row under %s%s' % (pointer, tag),
              p['railRowH'] == want_rail,
              {'railRowH': p['railRowH'], 'want': want_rail})
        check('the rail nav row under %s%s' % (pointer, tag),
              p['railNavRowH'] == want_nav,
              {'railNavRowH': p['railNavRowH'], 'want': want_nav})
    browser.close()

failed = [r for r in results if not r[1]]
print('\n%d passed, %d failed' % (len(results) - len(failed), len(failed)))
sys.exit(1 if failed else 0)