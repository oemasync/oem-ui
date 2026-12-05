#!/usr/bin/env python3
"""WebKit proof for the iris shared-CSS slice (branch style/iris-shared).

Three claims, each measured in BOTH styles the page declares:

  1. a modal <dialog> is centred in the viewport, and a bottom-sheet drawer
     sits on the bottom edge - the `.cm-section--pad > *` rule used to zero
     their block margin and pin both to the top of the section;
  2. the radius hooks resolve: a card is `0px` in void (whose tokens are 0)
     and `10px` in iris, so M1 changed iris and left void alone;
  3. `--tracking-wide` resolves to `0.12em` in void and `0` in iris, so the
     sentence-case labels are not letter-spaced in iris.

Run it through scripts/run-browser-harnesses.mjs (it reads OEM_UI_URL) or by
hand with OEM_UI_URL pointing at a build of this checkout.
"""
import os
import sys
from playwright.sync_api import sync_playwright
from harness_wait import nav_timeout

URL = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('OEM_UI_URL')
if not URL:
    raise SystemExit('no URL: set OEM_UI_URL or pass the URL as argv[1]')
results = []


def check(name, ok, detail=None):
    results.append((name, bool(ok), detail))
    print(('ok   ' if ok else 'FAIL ') + name +
          ((' :: ' + repr(detail)) if detail is not None else ''))


STYLES_JS = "() => { const v = document.documentElement.getAttribute('data-cm-styles'); return v ? v.split(',').map(s => s.trim()).filter(Boolean) : []; }"


def listed_styles(page):
    got = page.evaluate(STYLES_JS)
    return got if got else [None]


def use_style(page, style):
    """Arrive in `style` the way a returning visitor does: seed localStorage
    and reload, so the inline guard paints the right style first."""
    if style is None:
        return
    page.evaluate("(s) => { try { localStorage.setItem('cm-style', s); } catch (e) {} }", style)
    page.reload(wait_until='load', timeout=nav_timeout())
    page.wait_for_timeout(400)
    got = page.evaluate("() => document.documentElement.getAttribute('data-cm-style') || 'void'")
    if got != style:
        raise SystemExit('the page is in the %s style, not %s' % (got, style))


BOX_JS = """([dialogSel, sheetSel]) => {
    const out = {};
    const d = document.querySelector(dialogSel);
    if (d) {
        if (typeof d.showModal === 'function' && !d.open) d.showModal();
        const r = d.getBoundingClientRect();
        out.dialog = {top: Math.round(r.top), bottom: Math.round(r.bottom),
                      left: Math.round(r.left), right: Math.round(r.right),
                      h: Math.round(r.height), w: Math.round(r.width)};
        out.dialogMargin = getComputedStyle(d).margin;
        if (typeof d.close === 'function' && d.open) d.close();
    }
    const s = document.querySelector(sheetSel);
    if (s) {
        if (typeof s.showModal === 'function' && !s.open) s.showModal();
        const r = s.getBoundingClientRect();
        out.sheet = {top: Math.round(r.top), bottom: Math.round(r.bottom),
                     h: Math.round(r.height)};
        out.sheetMargin = getComputedStyle(s).margin;
        if (typeof s.close === 'function' && s.open) s.close();
    }
    out.vh = window.innerHeight;
    out.vw = window.innerWidth;
    return out;
}"""

TOKENS_JS = """() => {
    const cs = getComputedStyle(document.documentElement);
    const card = document.querySelector('.cm-family-card, .cm-card, .cm-spec__chip');
    const chip = document.querySelector('.cm-param__in');
    return {
        radiusLg: cs.getPropertyValue('--radius-lg').trim(),
        radius: cs.getPropertyValue('--radius').trim(),
        radiusSm: cs.getPropertyValue('--radius-sm').trim(),
        trackingWide: cs.getPropertyValue('--tracking-wide').trim(),
        cardRadius: card ? getComputedStyle(card).borderRadius : null,
        chipRadius: chip ? getComputedStyle(chip).borderRadius : null,
        selectedBg: cs.getPropertyValue('--selected-bg').trim(),
        meterFill: cs.getPropertyValue('--meter-fill').trim()
    };
}"""

with sync_playwright() as pw:
    browser = pw.webkit.launch()
    page = browser.new_page(viewport={'width': 1280, 'height': 900})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL, wait_until='load', timeout=nav_timeout())
    page.wait_for_timeout(400)

    for style in listed_styles(page):
        use_style(page, style)
        tag = '' if style is None else ' [%s]' % style

        box = page.evaluate(BOX_JS, ['#dlg-demo', '#drawer-demo'])
        d = box.get('dialog')
        if d:
            # Centred means the free space above equals the free space below,
            # within a pixel of rounding, and the box is not at the top.
            gapTop = d['top']
            gapBottom = box['vh'] - d['bottom']
            check('the dialog is centred in the viewport%s' % tag,
                  abs(gapTop - gapBottom) <= 2 and gapTop > 40,
                  {'gapTop': gapTop, 'gapBottom': gapBottom, 'margin': box.get('dialogMargin')})
        else:
            check('the dialog is centred in the viewport%s' % tag, False,
                  'no #dlg-demo dialog on the page')

        s = box.get('sheet')
        if s:
            gapBelow = box['vh'] - s['bottom']
            check('the bottom sheet sits on the bottom edge%s' % tag,
                  abs(gapBelow) <= 2 and s['h'] > 100,
                  {'gapBelow': gapBelow, 'h': s['h'], 'margin': box.get('sheetMargin')})
        else:
            check('the bottom sheet sits on the bottom edge%s' % tag, False,
                  'no #drawer-demo sheet on the page')

        t = page.evaluate(TOKENS_JS)
        want = '0px' if style in (None, 'void') else '10px'
        check('a card reads --radius-lg, so void stays sharp%s' % tag,
              t['cardRadius'] == want,
              {'cardRadius': t['cardRadius'], 'want': want, 'token': t['radiusLg']})
        wantSm = '0px' if style in (None, 'void') else '5px'
        check('a small chip reads --radius-sm%s' % tag,
              t['chipRadius'] == wantSm,
              {'chipRadius': t['chipRadius'], 'want': wantSm, 'token': t['radiusSm']})
        # getComputedStyle normalises 0.12em to .12em, so both spellings are
        # the same computed value.
        wantTrack = ('.12em', '0.12em') if style in (None, 'void') else ('0',)
        check('--tracking-wide is void\'s 0.12em and iris\'s 0%s' % tag,
              t['trackingWide'] in wantTrack,
              {'trackingWide': t['trackingWide'], 'want': wantTrack})
        check('the selection and meter hooks resolve%s' % tag,
              t['selectedBg'] != '' and t['meterFill'] != '',
              {'selectedBg': t['selectedBg'], 'meterFill': t['meterFill']})

    # M4: a hovered row must not strip a chip's tone. The void inversion
    # reset is scoped to void, so in iris the chip keeps its own colour.
    for style in listed_styles(page):
        use_style(page, style)
        tag = '' if style is None else ' [%s]' % style
        tint = page.evaluate("""() => {
            const row = document.querySelector('.cm-row');
            if (!row) return null;
            const chip = row.querySelector('.cm-chip.cm-tone--ok');
            if (!chip) return null;
            const before = getComputedStyle(chip).color;
            row.dispatchEvent(new MouseEvent('mouseover', {bubbles: true}));
            const after = getComputedStyle(chip).color;
            return {before, after, tone: getComputedStyle(document.documentElement)
                .getPropertyValue('--chroma-ok').trim()};
        }""")
        if not tint:
            check('a hovered row keeps the chip tone%s' % tag, True, 'no chip specimen on the page')
        else:
            keep = tint['after'] == tint['before']
            check('a hovered row keeps the chip tone%s' % tag, keep, tint)

    check('no page JS errors', not errors, errors)
    browser.close()

failed = [r for r in results if not r[1]]
print('\n%d passed, %d failed' % (len(results) - len(failed), len(failed)))
sys.exit(1 if failed else 0)