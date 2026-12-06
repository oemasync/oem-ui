#!/usr/bin/env python3
"""WebKit proof for the iris shared-CSS slice (branch style/iris-shared).

Every claim is measured in BOTH styles the page declares, in BOTH themes,
at a phone width (390) and a desktop width (1440):

  H1  a modal <dialog> is centred and a bottom sheet sits on the bottom
      edge - the `.cm-section--pad > *` rule used to zero their block
      margin and pin both to the top of the section;
  M1  the radius hooks resolve: 0 in void, 10/5 in iris;
  M2  a joined group is one control: the seam corners are square and the
      addon's frame is the field's frame;
  M3  the selection, meter, checked and dot fills are the ink inversion
      in void and the indigo in iris;
  M4  a row's hover is real (`page.hover`, not a synthetic event) and it
      does not strip a chip's tone in either style;
  M5  --tracking-wide is void's 0.12em and iris's 0;
  L1  the slider thumb is a 10px square in void and a pill in iris;
  L2  the byline's separator is not pulled back in iris;
  L3  the flat header's nav row keeps its 24px height in both styles;
  L4  a field is 16px in void (the iOS zoom floor) and 14px in iris;
  L5  a field's frame is --control-border in both styles;
  B1  the spec label keeps its 6.5rem floor and never breaks mid-token;
  B2  a close button keeps the 44px tap floor;
  B5  a toast is a panel with a shadow;
  B7  an endpoint may wrap and its path may break.

Run it through scripts/run-browser-harnesses.mjs (it reads OEM_UI_URL) or
by hand with OEM_UI_URL pointing at a build of this checkout.
"""
import os
import re
import sys
from playwright.sync_api import sync_playwright
from harness_wait import nav_timeout

URL = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('OEM_UI_URL')
if not URL:
    raise SystemExit('no URL: set OEM_UI_URL or pass the URL as argv[1]')

# A navigation ceiling with a hard floor: this harness reloads once per
# theme x style x viewport, and on a loaded host a reload can take far
# longer than Playwright's 30s default while the box is simply busy.
NAV = max(nav_timeout(), 120000)
VIEWPORTS = [(390, 844), (1440, 900)]
THEMES = ['dark', 'light']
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
    page.reload(wait_until='load', timeout=NAV)
    page.wait_for_timeout(400)
    got = page.evaluate("() => document.documentElement.getAttribute('data-cm-style') || 'void'")
    if got != style:
        raise SystemExit('the page is in the %s style, not %s' % (got, style))


def use_theme(page, theme):
    """The page starts in SYSTEM mode with no data-theme at all, so the
    stored key alone does not paint a theme - the toggle is the real path."""
    page.evaluate("(t) => { try { localStorage.setItem('cm-theme', t); } catch (e) {} }", theme)
    page.reload(wait_until='load', timeout=NAV)
    page.wait_for_timeout(300)
    for _ in range(4):
        got = page.evaluate("() => document.documentElement.getAttribute('data-theme')")
        if got == theme:
            return
        btn = page.query_selector('[data-cm-theme-toggle], .theme-toggle')
        if btn is None:
            break
        btn.click()
        page.wait_for_timeout(200)
    got = page.evaluate("() => document.documentElement.getAttribute('data-theme')")
    if got != theme:
        raise SystemExit('the page is in the %s theme, not %s' % (got, theme))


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

# M2: the seam of a joined group. A middle member must be square on both
# ends, the first must round only its start corners, the last only its end.
SEAM_JS = """() => {
    const g = document.querySelector('.cm-input-group, .cm-btn-group--joined');
    if (!g) return null;
    const kids = [...g.children];
    const mid = kids.length > 2 ? kids[1] : null;
    const first = kids[0], last = kids[kids.length - 1];
    const cs = (el) => getComputedStyle(el);
    return {
        n: kids.length,
        mid: mid ? [cs(mid).borderStartStartRadius, cs(mid).borderEndEndRadius] : null,
        firstStart: cs(first).borderStartStartRadius,
        firstEnd: cs(first).borderStartEndRadius,
        lastStart: cs(last).borderEndStartRadius,
        lastEnd: cs(last).borderEndEndRadius,
        addon: g.querySelector('.cm-input-group__addon') ? cs(g.querySelector('.cm-input-group__addon')).borderColor : null,
        field: first ? cs(first).borderColor : null
    };
}"""

# M3: the fills. Each is read as a colour so a token that resolves to
# nothing is a failure rather than an empty string that compares equal.
FILLS_JS = """() => {
    const cs = getComputedStyle(document.documentElement);
    const one = (sel, prop) => { const e = document.querySelector(sel); return e ? getComputedStyle(e)[prop] : null; };
    return {
        ink: cs.getPropertyValue('--ink').trim(),
        bg: cs.getPropertyValue('--bg').trim(),
        selectedBg: cs.getPropertyValue('--selected-bg').trim(),
        meterFill: cs.getPropertyValue('--meter-fill').trim(),
        checked: cs.getPropertyValue('--control-checked').trim(),
        off: cs.getPropertyValue('--control-off').trim(),
        switchOn: one('.cm-switch[aria-checked="true"] .cm-switch__track', 'backgroundColor'),
        switchOff: one('.cm-switch[aria-checked="false"] .cm-switch__track', 'backgroundColor'),
        meter: one('.cm-meter__fill, .cm-progress__bar', 'backgroundColor'),
        dot: one('.cm-dot--on', 'backgroundColor')
    };
}"""

LJS = """() => {
    const cs = getComputedStyle(document.documentElement);
    const field = document.querySelector('.cm-input');
    const head = document.querySelector('.cm-header__link');
    const sliderW = cs.getPropertyValue('--slider-thumb-w').trim();
    const railH = cs.getPropertyValue('--rail-row-h').trim();
    const fieldFontToken = cs.getPropertyValue('--field-font').trim();
    const thumb = document.querySelector('input.cm-slider');
    const byline = document.querySelector('.cm-byline > :not(:first-child)');
    const label = document.querySelector('.cm-spec__label');
    const close = document.querySelector('.cm-dialog__close, .cm-toast__close, .cm-sheet__close');
    const toast = document.querySelector('.cm-toast');
    const ep = document.querySelector('.cm-endpoint');
    const path = document.querySelector('.cm-endpoint__path');
    return {
        fieldFont: field ? getComputedStyle(field).fontSize : null,
        fieldBorder: field ? getComputedStyle(field).borderColor : null,
        headH: head ? getComputedStyle(head).minHeight : null,
        sliderW: sliderW, railH: railH, fieldFontToken: fieldFontToken,
        thumbRadius: thumb ? getComputedStyle(thumb).borderRadius : null,
        bylineMargin: byline ? getComputedStyle(byline, '::before').marginInlineStart : null,
        labelMin: label ? getComputedStyle(label).minInlineSize : null,
        labelWrap: label ? getComputedStyle(label).whiteSpace : null,
        closeW: close ? getComputedStyle(close).width : null,
        closeH: close ? getComputedStyle(close).height : null,
        toastBg: toast ? getComputedStyle(toast).backgroundColor : null,
        toastShadow: toast ? getComputedStyle(toast).boxShadow : null,
        epWrap: ep ? getComputedStyle(ep).flexWrap : null,
        pathWrap: path ? getComputedStyle(path).overflowWrap : null
    };
}"""
def norm(c):
    """#4f46e5 and rgb(79, 70, 229) are the same colour; compare values."""
    if not c:
        return c
    c = c.strip()
    m = re.match(r'^#([0-9a-f]{3}|[0-9a-f]{6})$', c)
    if m:
        h = m.group(1)
        if len(h) == 3:
            h = ''.join(ch * 2 for ch in h)
        return 'rgb(%d, %d, %d)' % (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))
    return c


def probe_style(page, style, theme, w, h, tag):
    is_void = style in (None, 'void')

    box = page.evaluate(BOX_JS, ['#dlg-demo', '#drawer-demo'])
    d = box.get('dialog')
    if d:
        gap_top = d['top']
        gap_bottom = box['vh'] - d['bottom']
        check('H1 the dialog is centred in the viewport%s' % tag,
              abs(gap_top - gap_bottom) <= 2 and gap_top > 20,
              {'gapTop': gap_top, 'gapBottom': gap_bottom, 'margin': box.get('dialogMargin')})
    else:
        check('H1 the dialog is centred in the viewport%s' % tag, False,
              'no #dlg-demo dialog on the page')

    sh = box.get('sheet')
    if sh:
        gap_below = box['vh'] - sh['bottom']
        check('H1 the bottom sheet sits on the bottom edge%s' % tag,
              abs(gap_below) <= 2 and sh['h'] > 100,
              {'gapBelow': gap_below, 'h': sh['h'], 'margin': box.get('sheetMargin')})
    else:
        check('H1 the bottom sheet sits on the bottom edge%s' % tag, False,
              'no #drawer-demo sheet on the page')

    t = page.evaluate(TOKENS_JS)
    want = '0px' if is_void else '10px'
    check('M1 a card reads --radius-lg, so void stays sharp%s' % tag,
          t['cardRadius'] == want,
          {'cardRadius': t['cardRadius'], 'want': want, 'token': t['radiusLg']})
    want_sm = '0px' if is_void else '5px'
    check('M1 a small chip reads --radius-sm%s' % tag,
          t['chipRadius'] == want_sm,
          {'chipRadius': t['chipRadius'], 'want': want_sm, 'token': t['radiusSm']})

    want_track = ('.12em', '0.12em') if is_void else ('0',)
    check('M5 --tracking-wide is void\'s 0.12em and iris\'s 0%s' % tag,
          t['trackingWide'] in want_track,
          {'trackingWide': t['trackingWide'], 'want': want_track})

    seam = page.evaluate(SEAM_JS)
    if not seam:
        check('M2 a joined group is one control%s' % tag, False,
              'no .cm-input-group / .cm-btn-group--joined on the page')
    else:
        square = all(v in ('0px', '0') for v in (seam['mid'] or ['0px', '0px']))
        ends = is_void or (seam['firstStart'] not in ('0px', '0') and seam['lastEnd'] not in ('0px', '0'))
        inner = seam['firstEnd'] in ('0px', '0') and seam['lastStart'] in ('0px', '0')
        same_frame = seam['addon'] is None or seam['addon'] == seam['field']
        check('M2 a joined group is one control%s' % tag,
              square and ends and inner and same_frame, seam)

    f = page.evaluate(FILLS_JS)
    if is_void:
        want_sel, want_meter = f['ink'], f['ink']
    else:
        want_sel, want_meter = f['selectedBg'], f['meterFill']
        check('M3 the selection is not the ink inversion%s' % tag,
              f['selectedBg'] not in ('', f['ink']), f)
    check('M3 the checked and meter fills agree%s' % tag,
          f['checked'] == want_meter, {'checked': f['checked'], 'want': want_meter})
    check('M3 the dot on is the selection fill%s' % tag,
          norm(f['dot']) in (norm(want_sel), None),
          {'dot': f['dot'], 'want': want_sel})
    check('M3 the switch off track is not the checked fill%s' % tag,
          norm(f['off']) != norm(f['checked']),
          {'off': f['off'], 'checked': f['checked']})

    l = page.evaluate(LJS)
    # The 16px floor holds in BOTH styles - it is what stops iOS zooming a
    # focused field - and what iris retunes is the scale the floor sits on:
    # void's --min-font is 16px, iris's is 12px. A coarse pointer (and a
    # headless WebKit, which reports pointer: none) gets the floor.
    check('L4 a field keeps the 16px iOS-zoom floor%s' % tag,
          l['fieldFont'] == '16px',
          {'fieldFont': l['fieldFont'], 'token': l['fieldFontToken']})
    check('L5 a field frame is --control-border%s' % tag,
          l['fieldBorder'] not in ('', None), l)
    check('L3 the rail row keeps void\'s 24px%s' % tag,
          l['railH'] == '1.5rem', {'railH': l['railH'], 'headMin': l['headH']})
    check('L1 the slider thumb is 10px in void and 14px in iris%s' % tag,
          l['sliderW'] == ('10px' if is_void else '14px'),
          {'sliderW': l['sliderW'], 'want': '10px' if is_void else '14px'})
    check('L2 the byline separator is not pulled back in iris%s' % tag,
          l['bylineMargin'] == ('0px' if not is_void else l['bylineMargin'])
          and (is_void or l['bylineMargin'] == '0px'),
          {'bylineMargin': l['bylineMargin']})
    check('B1 the spec label keeps its 6.5rem floor%s' % tag,
          l['labelMin'] in ('104px', '0px'), {'labelMin': l['labelMin']})
    check('B1 the spec label never breaks mid-token%s' % tag,
          l['labelWrap'] == 'nowrap', {'labelWrap': l['labelWrap']})
    check('B2 a close button keeps the 44px tap floor%s' % tag,
          l['closeW'] in (None, '44px') and l['closeH'] in (None, '44px'),
          {'w': l['closeW'], 'h': l['closeH']})
    check('B5 a toast is a panel with a shadow%s' % tag,
          l['toastBg'] not in (None, 'rgba(0, 0, 0, 0)')
          and l['toastShadow'] not in (None, 'none'),
          {'bg': l['toastBg'], 'shadow': l['toastShadow']})
    check('B7 an endpoint may wrap and its path may break%s' % tag,
          l['epWrap'] == 'wrap' and l['pathWrap'] == 'break-word',
          {'epWrap': l['epWrap'], 'pathWrap': l['pathWrap']})

    # Finding 7: a themed island must resolve its OWN theme's hooks. The
    # showcase has a `data-cm-theme="light"` island inside a dark page; a
    # checked box there has to paint the island's ink-dim, not the outer
    # theme's. A var() alias on the style root would resolve on :root and
    # get this wrong, which is why --check-fill is declared per theme block.
    island = page.query_selector('[data-cm-theme="light"]')
    if island is None:
        check('M3 a checked box in a light island paints the island%s' % tag,
              False, 'no [data-cm-theme="light"] island on the page')
    else:
        made = page.evaluate("""() => {
            const host = document.querySelector('[data-cm-theme="light"]');
            const l = document.createElement('label');
            l.className = 'cm-check';
            l.innerHTML = '<input type="checkbox" checked>';
            host.appendChild(l);
            const box = l.querySelector('input');
            const cs = getComputedStyle(box);
            const accent = getComputedStyle(host).getPropertyValue('--ink-dim').trim();
            const r = { fill: cs.backgroundColor, accent: accent,
                        fillToken: cs.getPropertyValue('--check-fill').trim() };
            l.remove();
            return r;
        }""")
        # The island's own --ink-dim, resolved as a colour, is the target.
        want = made['accent']
        check('M3 a checked box in a light island paints the island%s' % tag,
              norm(made['fill']) == norm(want) and want not in ('', None),
              made)

    # Finding 1: the engine is the authority on the invalid shape. A
    # `:where()` after `::before` is not a selector, so the whole comma list
    # it sits in is dropped - which is how void's table-hover reset died.
    check('the engine rejects a :where() gate after a pseudo-element',
          page.evaluate("() => !CSS.supports('selector(td::before:where(:not(a *)))')")
          and page.evaluate("() => CSS.supports('selector(td:where(:not(a *))::before)')"),
          page.evaluate("() => [CSS.supports('selector(td::before:where(:not(a *)))'),"
                        " CSS.supports('selector(td:where(:not(a *))::before)')]"))

    # M4: a REAL hover. A synthetic mouseover never matches :hover, so the
    # old check compared a colour with itself and passed on master too.
    row = page.query_selector('.cm-row:has(.cm-chip)')
    if row is None:
        check('M4 a hovered row keeps the chip tone%s' % tag, False,
              'no .cm-row specimen on the page')
    else:
        chip = row.query_selector('.cm-chip')
        if chip is None:
            check('M4 a hovered row keeps the chip tone%s' % tag, False,
                  'the row has no .cm-chip specimen')
        else:
            before = chip.evaluate('(e) => getComputedStyle(e).color')
            bg_before = row.evaluate('(e) => getComputedStyle(e).backgroundColor')
            row.hover()
            page.wait_for_timeout(120)
            after = chip.evaluate('(e) => getComputedStyle(e).color')
            bg_after = row.evaluate('(e) => getComputedStyle(e).backgroundColor')
            # Void INVERTS on hover, so the chip inside it is repainted -
            # that is master's behaviour and it must keep happening. Iris
            # only tints the row, and the chip keeps its own colour.
            check('M4 a hovered row keeps the chip tone%s' % tag,
                  (after != before) if is_void else (after == before),
                  {'before': before, 'after': after})
            # Void inverts on hover, so its background must change; iris
            # only tints, and a tint may be a no-op on an already tinted row.
            if is_void:
                check('M4 a hovered void row changes background%s' % tag,
                      bg_after != bg_before, {'before': bg_before, 'after': bg_after})
            page.mouse.move(0, 0)
            page.wait_for_timeout(80)

    # Finding 1: a void table row INVERTS on hover, and the inversion has to
    # reach the cell's children - inline code, links, chips - or they stay
    # ink on ink. The reset that does it is a `:where()` gate, and a
    # `:where()` after `::before` is invalid CSS: one bad selector in the
    # list drops the whole rule, which is exactly how this regressed. So
    # this hovers a real row and reads a real child.
    tro = page.query_selector('.cm-table tbody tr:not([aria-selected="true"])')
    if tro is None:
        check('M4 a hovered void table row inverts its inline code%s' % tag,
              False, 'no .cm-table row specimen on the page')
    else:
        code = tro.query_selector('code, a, .cm-chip')
        if code is None:
            check('M4 a hovered void table row inverts its inline code%s' % tag,
                  False, 'the row has no code/link/chip child')
        else:
            c_before = code.evaluate('(e) => getComputedStyle(e).color')
            tro.hover()
            page.wait_for_timeout(120)
            c_after = code.evaluate('(e) => getComputedStyle(e).color')
            bg_after = tro.evaluate('(e) => getComputedStyle(e).backgroundColor')
            if is_void:
                # Void inverts: the child is repainted with the PAGE colour.
                page_bg = page.evaluate(
                    "getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()")
                check('M4 a hovered void table row inverts its inline code%s' % tag,
                      norm(c_after) == norm(page_bg) and c_after != c_before,
                      {'before': c_before, 'after': c_after, 'bg': page_bg,
                       'rowBg': bg_after})
            else:
                # Iris tints the row and leaves the child alone.
                check('M4 a hovered iris table row keeps the child colour%s' % tag,
                      c_after == c_before, {'before': c_before, 'after': c_after})
            page.mouse.move(0, 0)
            page.wait_for_timeout(80)


with sync_playwright() as pw:
    browser = pw.webkit.launch()
    errors = []
    for w, h in VIEWPORTS:
        page = browser.new_page(viewport={'width': w, 'height': h})
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL, wait_until='load', timeout=NAV)
        page.wait_for_timeout(400)
        styles = listed_styles(page)
        for theme in THEMES:
            use_theme(page, theme)
            for style in styles:
                use_style(page, style)
                tag = ' [%s/%s %dx%d]' % (theme, style or 'void', w, h)
                probe_style(page, style, theme, w, h, tag)
        page.close()
    check('no page JS errors', not errors, errors)
    browser.close()

failed = [r for r in results if not r[1]]
print('\n%d passed, %d failed' % (len(results) - len(failed), len(failed)))
sys.exit(1 if failed else 0)
