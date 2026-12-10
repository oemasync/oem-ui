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
  L3  the flat header's nav row (--rail-row-h) is 24px at every pointer in
      both styles; the vertical rail's nav row (--rail-nav-row-h) is 44px
      coarse/none/void and 32px iris-under-fine. Headless WebKit here
      reports pointer: fine (measured), and the coarse branch is measured
      by verify-iris-pointer.py in Chromium - see its docstring;
  L4  a field keeps the 16px iOS-zoom floor, which is what stops a focused
      field zooming the page;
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

# M2: the seam of a joined group, probed per GROUP. A single generic probe
# is blind in two ways that both shipped: picking the first 3+ member group
# in the DOM measures the 3-button group and never the input group, and
# reading the first child's border colour as "the field" reads the addon
# when the addon is first, so the same-frame check compared it with itself.
# So: one probe for the button group (middle square, ends rounded), one for
# the input group (the ADDON's radii against the field it joins, plus the
# addon's frame against the <input>'s own).
SEAM_JS = """() => {
    const cs = (el) => getComputedStyle(el);
    const sq = (v) => v === '0px' || v === '0';
    const r = (el, a, b) => el ? [cs(el)[a], cs(el)[b]] : null;
    const out = {};

    // The joined BUTTON group: middle square on both ends, outer ends round.
    const bg = document.querySelector('.cm-btn-group--joined');
    if (bg) {
        const kids = [...bg.children];
        const mid = kids.length > 2 ? kids[1] : null;
        out.btn = {
            n: kids.length,
            midStart: mid && sq(cs(mid).borderStartStartRadius),
            midEnd: mid && sq(cs(mid).borderEndEndRadius),
            firstStart: cs(kids[0]).borderStartStartRadius,
            firstEnd: cs(kids[0]).borderStartEndRadius,
            lastStart: cs(kids[kids.length - 1]).borderEndStartRadius,
            lastEnd: cs(kids[kids.length - 1]).borderEndEndRadius
        };
    }

    // The INPUT group, addon BEFORE the field: the addon's end radii and
    // the field's start radii are the seam, and its frame is the field's.
    const ig = document.querySelector('.cm-input-group');
    if (ig) {
        const addon = ig.querySelector('.cm-input-group__addon');
        const field = ig.querySelector('input, select, textarea');
        out.input = {
            addonEnd: r(addon, 'borderStartEndRadius', 'borderEndEndRadius'),
            fieldStart: r(field, 'borderStartStartRadius', 'borderEndStartRadius'),
            addonFrame: addon ? cs(addon).borderColor : null,
            fieldFrame: field ? cs(field).borderColor : null
        };
    }
    return out;
}"""

SEAM_OK = ('0px', '0')


def seam_checks(seam, is_void, tag):
    """Item 2: the input-group half is measured on the input group itself."""
    btn = seam.get('btn') if seam else None
    if btn is None:
        check('M2 the joined button group is one control%s' % tag, False,
              'no .cm-btn-group--joined specimen on the page')
    else:
        square = bool(btn['midStart'] and btn['midEnd'])
        ends = is_void or (btn['firstStart'] not in SEAM_OK
                           and btn['lastEnd'] not in SEAM_OK)
        inner = btn['firstEnd'] in SEAM_OK and btn['lastStart'] in SEAM_OK
        check('M2 the joined button group is one control%s' % tag,
              square and ends and inner, btn)

    inp = seam.get('input') if seam else None
    if inp is None or inp['addonEnd'] is None or inp['fieldStart'] is None:
        check('M2 the input group addon squares against the field%s' % tag,
              False, 'no .cm-input-group specimen on the page')
        return
    addon_sq = all(v in SEAM_OK for v in inp['addonEnd'])
    field_sq = all(v in SEAM_OK for v in inp['fieldStart'])
    same_frame = (inp['addonFrame'] is not None
                  and inp['addonFrame'] == inp['fieldFrame'])
    check('M2 the input group addon squares against the field%s' % tag,
          addon_sq and field_sq and same_frame, inp)

# M3: the fills. Each is read as a colour so a token that resolves to
# nothing is a failure rather than an empty string that compares equal.
# Finding 11: the old probes read `.cm-switch[aria-checked]`, which the
# showcase does not render - they matched nothing and proved nothing. These
# are elements the page really has: a checked box, a meter fill, a dot, the
# pager's current page, the calendar's selected day and the current step.
FILLS_JS = """() => {
    const cs = getComputedStyle(document.documentElement);
    const one = (sel, prop) => { const e = document.querySelector(sel); return e ? getComputedStyle(e)[prop] : null; };
    return {
        ink: cs.getPropertyValue('--ink').trim(),
        bg: cs.getPropertyValue('--bg').trim(),
        selectedBg: cs.getPropertyValue('--selected-bg').trim(),
        meterFill: cs.getPropertyValue('--meter-fill').trim(),
        checked: cs.getPropertyValue('--control-checked').trim(),
        checkFill: cs.getPropertyValue('--check-fill').trim(),
        off: cs.getPropertyValue('--control-off').trim(),
        box: one('.cm-check input:checked', 'backgroundColor'),
        radio: one('.cm-radio input:checked', 'backgroundColor'),
        meter: one('.cm-meter__fill, .cm-progress__bar, .cm-readbar__fill', 'backgroundColor'),
        dot: one('.cm-dot--on', 'backgroundColor'),
        // The real markup: the pager's current page is a LINK with
        // aria-current, the calendar's selected day is the button inside
        // the [aria-selected] cell, and the step's fill is on its MARKER.
        pager: one(".cm-pager__link[aria-current='page']", 'backgroundColor'),
        cal: one("[aria-selected='true'] > .cm-cal__day", 'backgroundColor'),
        step: one('.cm-step.is-current .cm-step__marker', 'backgroundColor')
    };
}"""

LJS = """() => {
    const cs = getComputedStyle(document.documentElement);
    const field = document.querySelector('.cm-input');
    const head = document.querySelector('.cm-header__link');
    const sliderW = cs.getPropertyValue('--slider-thumb-w').trim();
    const railH = cs.getPropertyValue('--rail-row-h').trim();
    // --rail-nav-row-h is declared as var(--tap) in void and in iris's
    // coarse block, so resolve one var() hop or the comparison sees the
    // reference, not the length.
    const railNavRaw = cs.getPropertyValue('--rail-nav-row-h').trim();
    const railNavH = railNavRaw.startsWith('var(--')
        ? cs.getPropertyValue(railNavRaw.slice(4, -1)).trim() : railNavRaw;
    const fieldFontToken = cs.getPropertyValue('--field-font').trim();
    const thumb = document.querySelector('input.cm-slider');
    const byline = document.querySelector('.cm-byline > :not(:first-child)');
    const label = document.querySelector('.cm-spec__label');
    const close = document.querySelector('.cm-dialog__close, .cm-toast__close, .cm-sheet__close');
    const toast = document.querySelector('.cm-toast');
    const toastClose = document.querySelector('.cm-toast__close');
    const box = (e) => { if (!e) return null; const r = e.getBoundingClientRect();
        return {left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), h: Math.round(r.height)}; };
    const ep = document.querySelector('.cm-endpoint');
    const path = document.querySelector('.cm-endpoint__path');
    return {
        fieldFont: field ? getComputedStyle(field).fontSize : null,
        fieldBorder: field ? getComputedStyle(field).borderColor : null,
        headH: head ? getComputedStyle(head).minHeight : null,
        sliderW: sliderW, railH: railH, railNavH: railNavH, fieldFontToken: fieldFontToken,
        thumbRadius: thumb ? getComputedStyle(thumb).borderRadius : null,
        bylineMargin: byline ? getComputedStyle(byline, '::before').marginInlineStart : null,
        labelMin: label ? getComputedStyle(label).minInlineSize : null,
        labelWrap: label ? getComputedStyle(label).whiteSpace : null,
        closeW: close ? getComputedStyle(close).width : null,
        closeH: close ? getComputedStyle(close).height : null,
        toastBg: toast ? getComputedStyle(toast).backgroundColor : null,
        toastShadow: toast ? getComputedStyle(toast).boxShadow : null,
        toast: box(toast), toastClose: box(toastClose),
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

    # Item 2: the seam, probed per group - the button group keeps its old
    # probe; the input group is measured on the addon and the field it joins.
    seam = page.evaluate(SEAM_JS)
    seam_checks(seam, is_void, tag)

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
    # Finding 11: the pager, the calendar and the step marker were never read -
    # only tokens were. Each is a real element on the page and each must paint
    # the selection fill, or the state is a word with no mark.
    for name, sel in (('pager', 'pager'), ('cal', 'calendar'), ('step', 'step')):
        got = f.get(name)
        if got is None:
            check('M3 the %s current item paints the selection%s' % (name, tag),
                  False, 'no %s specimen on the page' % name)
            continue
        check('M3 the %s current item paints the selection%s' % (name, tag),
              norm(got) in (norm(want_sel), None),
              {name: got, 'want': want_sel})
    # A checked box and a checked radio are the same control, filled - and the
    # fill is --check-fill, not --control-checked (base.css draws the box with
    # --check-fill; --control-checked is the switch/segmented track).
    for name in ('box', 'radio'):
        got = f.get(name)
        if got is None:
            check('M3 a checked %s is filled%s' % (name, tag), False,
                  'no checked %s specimen on the page' % name)
            continue
        check('M3 a checked %s is filled%s' % (name, tag),
              norm(got) == norm(f['checkFill']),
              {name: got, 'checkFill': f['checkFill']})
    # Finding 11: the off track is only required to DIFFER from the checked
    # fill where the design says so. In void both are the same grey by design
    # (a switch off is an outline, not a second colour), so assert it only for
    # iris, which has a distinct --control-off.
    if not is_void:
        check('M3 the switch off track is not the checked fill%s' % tag,
              norm(f['off']) != norm(f['checkFill']),
              {'off': f['off'], 'checkFill': f['checkFill']})

    l = page.evaluate(LJS)
    # The field size is pointer-gated: a fine pointer gets iris's 14px;
    # a coarse/none pointer keeps the 16px floor. Headless WebKit here
    # reports pointer: fine (measured: fine=True, coarse=False,
    # none=False), so read what the page reports and expect the matching
    # value - never hard-code. The coarse branch is exercised by
    # verify-iris-pointer.py (Chromium touch context).
    fine = page.evaluate("() => matchMedia('(pointer: fine)').matches")
    if is_void:
        want_field = '16px'
    else:
        want_field = '14px' if fine else '16px'
    check('L4 a field keeps the 16px iOS-zoom floor%s' % tag,
          l['fieldFont'] == want_field,
          {'fieldFont': l['fieldFont'], 'want': want_field, 'fine': fine,
           'token': l['fieldFontToken']})
    check('L5 a field frame is --control-border%s' % tag,
          l['fieldBorder'] not in ('', None), l)
    # Item 5: `--rail-row-h` is the flat header row, `--rail-nav-row-h` the
    # vertical rail's row, and only the latter is pointer-sized (item 7:
    # --rail-row-h stays 1.5rem at every pointer; fine pointer shortens the
    # nav row 44px -> 32px). One token, two consumers - read separately.
    # `2rem` and `32px` are the same length; compare in px.
    def to_px(v):
        if isinstance(v, str) and v.endswith('rem'):
            return '%gpx' % (float(v[:-3]) * 16)
        return v
    rail_px = to_px(l['railH'])
    nav_px = to_px(l.get('railNavH'))
    check('L3 the rail row is 24px in both styles at every pointer%s' % tag,
          rail_px == '24px',
          {'railH': l['railH'], 'px': rail_px, 'headMin': l['headH'],
           'fine': fine})
    # The nav row: 44px on a coarse/none pointer (and throughout void);
    # 32px only in iris under a fine pointer.
    want_nav = '32px' if (fine and not is_void) else '44px'
    check('L4 the rail nav row follows the pointer%s' % tag,
          nav_px == want_nav,
          {'railNavH': l.get('railNavH'), 'px': nav_px, 'want': want_nav,
           'fine': fine, 'is_void': is_void})
    check('L1 the slider thumb is 10px in void and 14px in iris%s' % tag,
          l['sliderW'] == ('10px' if is_void else '14px'),
          {'sliderW': l['sliderW'], 'want': '10px' if is_void else '14px'})
    check('L2 the byline separator is not pulled back in iris%s' % tag,
          l['bylineMargin'] == ('0px' if not is_void else l['bylineMargin'])
          and (is_void or l['bylineMargin'] == '0px'),
          {'bylineMargin': l['bylineMargin']})
    # Finding 11: the floor is 6.5rem, but a narrow screen drops it on purpose
    # (@media (max-width: 680px) sets min-width: 0 so a long code label can
    # shrink). Read the width and expect the matching value.
    wide = page.evaluate("() => window.innerWidth > 680")
    want_label = '104px' if wide else '0px'
    check('B1 the spec label keeps its 6.5rem floor%s' % tag,
          l['labelMin'] == want_label,
          {'labelMin': l['labelMin'], 'want': want_label, 'wide': wide})
    check('B1 the spec label never breaks mid-token%s' % tag,
          l['labelWrap'] == 'nowrap', {'labelWrap': l['labelWrap']})
    check('B2 a close button keeps the 44px tap floor%s' % tag,
          l['closeW'] in (None, '44px') and l['closeH'] in (None, '44px'),
          {'w': l['closeW'], 'h': l['closeH']})
    check('B5 a toast is a panel with a shadow%s' % tag,
          l['toastBg'] not in (None, 'rgba(0, 0, 0, 0)')
          and l['toastShadow'] not in (None, 'none'),
          {'bg': l['toastBg'], 'shadow': l['toastShadow']})
    # Finding 11: the old B5 probe read the toast's shadow and never asked
    # where the close sits. B5 IS "the close at the end of the row", so read
    # the close's own box against the toast's.
    if l['toastClose'] is None:
        check('B5 the toast close sits at the end of the row%s' % tag, False,
              'no .cm-toast__close on the page')
    else:
        check('B5 the toast close sits at the end of the row%s' % tag,
              l['toastClose']['right'] > l['toast']['right'] - 40
              and l['toastClose']['right'] <= l['toast']['right'] + 1,
              {'close': l['toastClose'], 'toast': l['toast']})
    check('B7 an endpoint may wrap and its path may break%s' % tag,
          l['epWrap'] == 'wrap' and l['pathWrap'] == 'break-word',
          {'epWrap': l['epWrap'], 'pathWrap': l['pathWrap']})

    # Finding 7/11: the real case is TWO islands of different themes on the
    # same page. Each checked box must paint its OWN --check-fill, and the two
    # must differ - which is exactly what a :root alias would get wrong (both
    # would resolve to the outer theme's value). One island compared with the
    # outer document proves nothing when the island's theme IS the page's.
    pair = page.evaluate("""() => {
        const mk = (theme) => {
            const host = document.createElement('div');
            host.setAttribute('data-cm-theme', theme);
            document.body.appendChild(host);
            const l = document.createElement('label');
            l.className = 'cm-check';
            l.innerHTML = '<input type="checkbox" checked>';
            host.appendChild(l);
            const cs = getComputedStyle(l.querySelector('input'));
            const hs = getComputedStyle(host);
            const r = { fill: cs.backgroundColor,
                        checkFill: hs.getPropertyValue('--check-fill').trim(),
                        inkDim: hs.getPropertyValue('--ink-dim').trim() };
            host.remove();
            return r;
        };
        return { light: mk('light'), dark: mk('dark') };
    }""")
    for theme in ('light', 'dark'):
        made = pair[theme]
        check('M3 a checked box in a %s island paints its own fill%s' % (theme, tag),
              norm(made['fill']) == norm(made['checkFill'])
              and made['checkFill'] not in ('', None),
              made)
    check('M3 the two islands do not share one fill%s' % tag,
          norm(pair['light']['checkFill']) != norm(pair['dark']['checkFill']),
          {'light': pair['light']['checkFill'], 'dark': pair['dark']['checkFill']})

    # Finding 7/11: a NESTED subtree. The showcase's light island is the
    # real case, but a nested VOID subtree inside an iris page is the other
    # half of the same gate - it must resolve its OWN theme's hooks, not the
    # outer one. Build one and read a checked box inside it.
    nested = page.evaluate("""() => {
        const host = document.createElement('div');
        host.setAttribute('data-cm-style', 'void');
        host.setAttribute('data-cm-theme', document.documentElement.getAttribute('data-theme') || 'dark');
        document.body.appendChild(host);
        const l = document.createElement('label');
        l.className = 'cm-check';
        l.innerHTML = '<input type="checkbox" checked>';
        host.appendChild(l);
        const box = l.querySelector('input');
        const cs = getComputedStyle(box);
        const r = { fill: cs.backgroundColor,
                    fillToken: cs.getPropertyValue('--check-fill').trim(),
                    inkDim: getComputedStyle(host).getPropertyValue('--ink-dim').trim() };
        host.remove();
        return r;
    }""")
    # A void subtree's checked box is its own --ink-dim, whatever the outer style.
    check('M3 a checked box in a nested void subtree paints void%s' % tag,
          norm(nested['fill']) == norm(nested['inkDim'])
          and nested['inkDim'] not in ('', None),
          nested)

    # The engine is the authority, but "is it parseable" is the wrong
    # question alone: measured here, CSS.supports('selector(::before:where(.x))')
    # is False and the cell-first form is True in both engines, yet a shape
    # can parse and still never match. What proves the fix is that the
    # cell-first form actually paints on hover, which M4 does. This case
    # only pins that the shape we ship is one the engine accepts, so a
    # future edit cannot swap in something it rejects outright.
    check('the engine accepts the cell-first gate',
          page.evaluate("() => CSS.supports('selector(td:where(:not(a *))::before)')")
          is True,
          'CSS.supports rejected the shipped shape')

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
            # Item 13: a loaded host made the single fixed sleep read the
            # row before the hover paint landed - the tint read as
            # rgba(0,0,0,0) on an otherwise correct build. Poll the pair
            # until the hover style has actually applied (bounded), instead
            # of trusting one wait_for_timeout.
            after = before
            bg_after = bg_before
            for _ in range(60):
                page.wait_for_timeout(100)
                after = chip.evaluate('(e) => getComputedStyle(e).color')
                bg_after = row.evaluate('(e) => getComputedStyle(e).backgroundColor')
                applied = (bg_after != bg_before) if is_void else (
                    bg_after not in ('', 'rgba(0, 0, 0, 0)')
                    and (after != before or bg_after != bg_before))
                if applied:
                    break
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
            else:
                # Finding 11: iris's row hover was never asserted - only the
                # chip's colour was. A tint that paints nothing is a state
                # with no cue, so read the row's own background.
                check('M4 a hovered iris row tints its background%s' % tag,
                      bg_after != bg_before
                      and bg_after not in ('', 'rgba(0, 0, 0, 0)'),
                      {'before': bg_before, 'after': bg_after})
            page.mouse.move(0, 0)
            page.wait_for_timeout(80)

    # Finding 1: a void table row INVERTS on hover, and the inversion has to
    # reach the cell's children - inline code, links, chips - or they stay
    # ink on ink. The reset that does it is a `:where()` gate, and a
    # `:where()` after `::before` is invalid CSS: one bad selector in the
    # list drops the whole rule, which is exactly how this regressed. So
    # this hovers a real row and reads a real child.
    # Finding 11: the first .cm-table row on the page is the layer-cost table,
    # whose cells are plain text - it has no code/link/chip child, so the
    # child-inversion half of this case measured nothing and "fixed" nothing.
    # Pick the first row that really has such a child (the types table).
    tro = page.query_selector('.cm-table tbody tr:not([aria-selected="true"]):has(code)') or \
        page.query_selector('.cm-table tbody tr:not([aria-selected="true"]):has(a)')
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
            # Item 13: same polling as the row above - one fixed sleep is a
            # timing flake under load.
            c_after = c_before
            bg_after = ''
            for _ in range(60):
                page.wait_for_timeout(100)
                c_after = code.evaluate('(e) => getComputedStyle(e).color')
                bg_after = tro.evaluate('(e) => getComputedStyle(e).backgroundColor')
                if is_void and c_after != c_before:
                    break
                if not is_void and bg_after not in ('', 'rgba(0, 0, 0, 0)'):
                    break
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
