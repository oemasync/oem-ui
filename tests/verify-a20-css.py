#!/usr/bin/env python3
"""a20 lane css, measured in WebKit: the paint fixes a CSS-text check cannot see.

tests/run.mjs proves each rule is WRITTEN right. This file proves the browser
paints what the rule promises, in both themes:

  shimmer      ink pixels at five frames of the sweep, against the same text
               with the sweep switched off; and the sweep visibly moves on
               the specimens whose own rule sets a colour (marker content,
               the composer's typing marker, an uploading attachment title).
  grad-text    the #hero headlines paint ink, both when the stops are unset
               and when they are declared on the parent heading.
  boundaries   every text control's edge (and the composer, dropzone, inline
               editor, set chip, accent tag) clears 3:1 against what it sits
               on; the inline editor keeps its own frame.
  sidebar      a closed sheet at 390 and a collapsed off-canvas panel at 1280
               are out of the Tab order; opened, Tab lands inside.
  term         the jump-to-tail button sits inside its terminal.
  scroll-fade  a table that does not overflow has no mask; under reduced
               motion the end column is unmasked at the scroll end; an
               overflowing table at rest still fades its end (control).
  prose table  `.cm-prose-table` inside `.cm-prose` stays a table.
  hint         every `.cm-hint` clears 4.5:1.
  findbar      a non-current hit carries a 3:1 underline.
  dropdown     the danger item keeps its underline on hover and focus.
  cues         combobox / mention active rows, calendar range and preview,
               an invalid quiz item - each mark clears 3:1.
  forced       with forced colours emulated, every new rule in the block
               matches its element (WebKit applies the block but does not
               repaint, so a changed computed value is the evidence).

Usage: verify-a20-css.py [URL]   (or OEM_UI_URL; default http://127.0.0.1:4321/)
"""
import io
import os
import sys
import time

from PIL import Image
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness_wait import boot_timeout  # noqa: E402

BASE = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('OEM_UI_URL', 'http://127.0.0.1:4321/')
URL = BASE.rstrip('/') + '/'
fails = []
passed = 0


def check(name, ok, detail=''):
    global passed
    print(('ok    ' if ok else 'FAIL  ') + name + ('' if ok else '  :: ' + str(detail)))
    if ok:
        passed += 1
    else:
        fails.append(name)


# Colour maths in the page: computed colour, the opaque surface behind an
# element (alpha composited up the ancestor chain), and the WCAG ratio.
HELPERS = r"""
window.__a20 = (() => {
  const parse = (s) => {
    const m = /rgba?\(([^)]+)\)/.exec(s || '');
    if (!m) return null;
    const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  };
  const over = (top, under) => {
    const a = top[3];
    return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1);
  };
  const bgOf = (el) => {
    const stack = [];
    for (let a = el; a; a = a.parentElement) {
      const c = parse(getComputedStyle(a).backgroundColor);
      if (c && c[3] > 0) { stack.push(c); if (c[3] >= 1) break; }
    }
    let col = [255, 255, 255, 1];
    if (stack.length && stack[stack.length - 1][3] >= 1) col = stack.pop();
    else {
      const root = parse(getComputedStyle(document.documentElement).backgroundColor);
      if (root && root[3] > 0) col = root;
    }
    while (stack.length) col = over(stack.pop(), col);
    return col;
  };
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const ratio = (a, b) => {
    const x = lum(a), y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const vs = (el, colour, bgEl) => {
    const bg = bgOf(bgEl || el);
    let c = parse(colour);
    if (!c) return 0;
    if (c[3] < 1) c = over(c, bg);
    return Math.round(ratio(c, bg) * 100) / 100;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
  };
  const opacity = (el) => {
    let o = 1;
    for (let a = el; a; a = a.parentElement) o *= Number(getComputedStyle(a).opacity);
    return o;
  };
  return { parse, bgOf, ratio, vs, visible, opacity };
})();
"""


def settle(sec=0.08):
    time.sleep(sec)


def open_page(browser, theme):
    """ONE page per theme, reused by every check: on a loaded host each
    navigation of the showcase costs tens of seconds, and `load` can take
    longer than any sane goto timeout. Navigate to `commit`, then poll a
    runtime mark on our own deadline."""
    ctx = browser.new_context(viewport={'width': 1280, 'height': 900})
    ctx.add_init_script("try { localStorage.setItem('cm-theme', %r); } catch (e) {}" % theme)
    page = ctx.new_page()
    page.goto(URL, wait_until='commit', timeout=120000)
    deadline = time.time() + boot_timeout(180000) / 1000
    ready = False
    while time.time() < deadline:
        try:
            ready = page.evaluate("document.readyState === 'complete' && !!document.querySelector('.cm-shimmer') && !!window.cliMono")
        except Exception:
            ready = False
        if ready:
            break
        time.sleep(0.25)
    if not ready:
        print('FAIL  the showcase did not finish loading (infrastructure, not product)')
        sys.exit(2)
    page.evaluate("document.fonts.ready.then(() => 1)")
    page.evaluate(HELPERS)
    applied = page.evaluate("document.documentElement.getAttribute('data-theme')")
    want = 'light' if theme == 'light' else None
    if applied != want:
        print('FAIL  theme %s did not apply (data-theme=%r)' % (theme, applied))
        sys.exit(2)
    return ctx, page


def configure(page, width=1280, height=900, reduced=False, forced=False):
    page.set_viewport_size({'width': width, 'height': height})
    page.emulate_media(reduced_motion='reduce' if reduced else 'no-preference',
                       forced_colors='active' if forced else 'none')
    settle(0.4)


def shot(page, box):
    png = page.screenshot(clip=box, animations='allow')
    return Image.open(io.BytesIO(png)).convert('RGB')


def ink_count(img, levels=48):
    """Pixels that differ from the picture's dominant colour (the surface)."""
    px = list(img.get_flattened_data() if hasattr(img, 'get_flattened_data') else img.getdata())
    bg = max(set(px[:: max(1, len(px) // 4000)]), key=px.count)
    return sum(1 for p in px if max(abs(p[i] - bg[i]) for i in range(3)) >= levels)


def diff_count(a, b, levels=3):
    flat = lambda i: list(i.get_flattened_data() if hasattr(i, 'get_flattened_data') else i.getdata())
    pa, pb = flat(a), flat(b)
    return sum(1 for x, y in zip(pa, pb) if max(abs(x[i] - y[i]) for i in range(3)) >= levels)


def box_of(page, handle, pad=2):
    handle.scroll_into_view_if_needed()
    settle(0.06)
    b = handle.bounding_box()
    return {'x': max(0, b['x'] - pad), 'y': max(0, b['y'] - pad),
            'width': b['width'] + 2 * pad, 'height': b['height'] + 2 * pad}


FREEZE = """([el, f]) => {
  for (const a of el.getAnimations()) {
    const d = a.effect.getComputedTiming().duration;
    a.pause(); a.currentTime = f * (typeof d === 'number' ? d : 2000);
  }
}"""


# ---------------------------------------------------------------- shimmer
def shimmer(page, theme):
    sels = [
        ('#utilities code.cm-shimmer:not(.cm-shimmer--none):not(.cm-shimmer--once):not(.cm-shimmer--reverse)', False),
        ('.cm-marker__content.cm-shimmer', True),
        ('.cm-marker.cm-shimmer[role="status"]', True),
        ('.cm-attach__title.cm-shimmer', True),
    ]
    for sel, own_colour in sels:
        el = page.query_selector(sel)
        if not el:
            check('%s shimmer specimen %s exists' % (theme, sel), False, 'missing')
            continue
        box = box_of(page, el)
        frames = []
        for f in (0.0, 0.25, 0.5, 0.75, 0.99):
            page.evaluate(FREEZE, [el, f])
            settle(0.04)
            frames.append(shot(page, box))
        # The control is the same text WITHOUT the shimmer class at all, so
        # it is the component's own ink whatever the shimmer rule does (a
        # `--none` control inherits the shimmer's bug: with `color:
        # transparent` it measured 0 and the comparison meant nothing).
        el.evaluate("e => { e.getAnimations().forEach(a => a.cancel()); e.classList.remove('cm-shimmer'); }")
        settle(0.04)
        plain = ink_count(shot(page, box))
        el.evaluate("e => e.classList.add('cm-shimmer')")
        check('%s shimmer %s: the plain-text control paints real ink' % (theme, sel),
              plain > 20, 'plain %d' % plain)
        counts = [ink_count(fr) for fr in frames]
        check('%s shimmer %s paints ink at every frame (>= 60%% of plain text)' % (theme, sel),
              plain > 20 and min(counts) >= 0.6 * plain, 'frames %s vs plain %d' % (counts, plain))
        if own_colour:
            # The band crosses the glyphs for only part of the cycle on a
            # wide block (an attachment title is the row's width), so the
            # evidence is the LARGEST change from the first frame.
            moved = max(diff_count(frames[0], fr) for fr in frames[1:])
            check('%s shimmer %s: the sweep is visible over the component colour' % (theme, sel),
                  moved >= 6, '%d px changed at most between frames' % moved)


# -------------------------------------------------------------- grad-text
def grad(page, theme):
    spans = page.query_selector_all('#hero .cm-grad-text:not(.cm-grad-text--none)')
    check('%s #hero has two gradient specimens' % theme, len(spans) >= 2, len(spans))
    for i, el in enumerate(spans[:2]):
        bgi = el.evaluate("e => getComputedStyle(e).backgroundImage")
        check('%s grad-text #%d: no transparent stop' % (theme, i + 1),
              'rgba(0, 0, 0, 0)' not in bgi, bgi)
        if i == 1:
            check('%s grad-text #2 takes the stops declared on its heading' % theme,
                  'rgb(122, 75, 208)' in bgi and 'rgb(46, 163, 199)' in bgi, bgi)
        box = box_of(page, el)
        painted = ink_count(shot(page, box))
        el.evaluate("e => e.classList.add('cm-grad-text--none')")
        settle(0.04)
        plain = ink_count(shot(page, box))
        el.evaluate("e => e.classList.remove('cm-grad-text--none')")
        check('%s grad-text #%d: the plain-text control paints real ink' % (theme, i + 1), plain > 50, 'plain %d' % plain)
        check('%s grad-text #%d paints its glyphs (>= 60%% of plain ink)' % (theme, i + 1),
              plain > 50 and painted >= 0.6 * plain, 'painted %d vs plain %d' % (painted, plain))


# ------------------------------------------------------------- boundaries
BOUNDARY = r"""() => {
  const A = window.__a20, out = [];
  const fields = [...document.querySelectorAll(
    "input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden]):not([type=file]):not(.cm-search__input):not(.cm-inline__input), textarea:not(.cm-search__input), select:not(.cm-search__input)")]
    .filter((e) => A.visible(e) && !e.disabled && getComputedStyle(e).borderTopStyle !== 'none'
      && parseFloat(getComputedStyle(e).borderTopWidth) > 0);
  for (const e of fields) out.push(['field ' + (e.className || e.tagName.toLowerCase()) + (e.id ? '#' + e.id : ''),
    A.vs(e.parentElement, getComputedStyle(e).borderTopColor)]);
  const one = (label, sel, prop) => {
    const e = [...document.querySelectorAll(sel)].find(A.visible);
    out.push([label, e ? A.vs(e.parentElement, getComputedStyle(e)[prop]) : null]);
  };
  one('input-group addon', '.cm-input-group__addon', 'borderTopColor');
  one('composer bar', '.cm-composer__bar', 'borderTopColor');
  one('dropzone at rest', '.cm-dropzone:not(.cm-dropzone--err):not(.cm-dropzone--over):not([data-over])', 'borderTopColor');
  one('set chip dashed edge', '.cm-chip--set', 'borderTopColor');
  one('inline rest underline', '.cm-inline', 'borderBottomColor');
  one('accent tag edge', '.cm-tag--accent', 'borderTopColor');
  const kinds = new Set(fields.map((e) => e.className.split(' ')[0] || e.tagName));
  return { out, n: fields.length, kinds: [...kinds] };
}"""


def boundaries(page, theme):
    r = page.evaluate(BOUNDARY)
    check('%s boundary scan read the text controls (>= 10 fields)' % theme, r['n'] >= 10, r['n'])
    bad = [(l, v) for l, v in r['out'] if v is None or v < 3]
    check('%s every text-control boundary clears 3:1 (%d measured)' % (theme, len(r['out'])), not bad, bad)
    inl = page.evaluate("""() => {
      const e = document.querySelector('.cm-inline__input'); const cs = getComputedStyle(e);
      const p = document.createElement('i'); p.style.color = 'var(--ink-dim)'; p.style.background = 'var(--bg)';
      document.body.append(p); const want = getComputedStyle(p); const o = [cs.borderTopColor, want.color, cs.backgroundColor, want.backgroundColor];
      p.remove(); return o; }""")
    check('%s the inline editor keeps its own --ink-dim frame on --bg' % theme,
          inl[0] == inl[1] and inl[2] == inl[3], inl)


# ---------------------------------------------------------------- sidebar
TAB_FROM_BEFORE = r"""() => {
  const panel = document.querySelector('#sidebar-demo');
  let b = document.getElementById('a20-before');
  if (!b) { b = document.createElement('button'); b.id = 'a20-before'; b.textContent = 'before';
    panel.parentElement.insertBefore(b, panel); }
  b.focus();
  return document.activeElement === b;
}"""
WHERE = r"""() => {
  const a = document.activeElement, panel = document.querySelector('#sidebar-demo');
  const r = a.getBoundingClientRect();
  return { inside: panel.contains(a), x: Math.round(r.x), w: Math.round(r.width), vw: innerWidth,
    tag: a.tagName + '.' + a.className, vis: getComputedStyle(panel).visibility };
}"""


def sidebar(page, theme):
    keep = page.evaluate("""() => { const s = document.querySelector('[data-cm-sidebar]');
      return ['data-collapsible', 'data-state', 'data-mobile-open'].map((n) => [n, s.getAttribute(n)]); }""")
    configure(page, 390, 844)
    page.evaluate("document.querySelector('[data-cm-sidebar]').setAttribute('data-mobile-open', 'false')")
    page.evaluate("document.querySelector('#sidebar-demo').scrollIntoView()")
    settle(0.7)
    page.evaluate(TAB_FROM_BEFORE)
    page.keyboard.press('Tab')
    w = page.evaluate(WHERE)
    check('%s 390 closed sheet: Tab does not land inside the off-screen sidebar' % theme,
          not w['inside'], w)
    page.evaluate("document.querySelector('[data-cm-sidebar]').setAttribute('data-mobile-open', 'true')")
    settle(0.7)
    page.evaluate(TAB_FROM_BEFORE)
    page.keyboard.press('Tab')
    w = page.evaluate(WHERE)
    check('%s 390 open sheet: Tab lands on an on-screen sidebar control' % theme,
          w['inside'] and w['x'] >= 0 and w['x'] + w['w'] <= w['vw'], w)
    delay = page.evaluate("""() => { const s = document.querySelector('[data-cm-sidebar]');
      s.setAttribute('data-mobile-open', 'false');
      return getComputedStyle(document.querySelector('#sidebar-demo')).transitionDelay; }""")
    check('%s 390 closing sheet delays the hide until the slide is done' % theme,
          delay.split(',')[-1].strip() not in ('0s', ''), delay)
    configure(page, 1280, 900)
    page.evaluate("""() => { const s = document.querySelector('[data-cm-sidebar]');
      s.setAttribute('data-collapsible', 'offcanvas'); s.setAttribute('data-state', 'collapsed');
      document.querySelector('#sidebar-demo').scrollIntoView(); }""")
    settle(0.7)
    page.evaluate(TAB_FROM_BEFORE)
    page.keyboard.press('Tab')
    w = page.evaluate(WHERE)
    check('%s 1280 collapsed off-canvas: Tab does not land inside the hidden panel' % theme,
          not w['inside'], w)
    page.evaluate("document.querySelector('[data-cm-sidebar]').setAttribute('data-state', 'expanded')")
    settle(0.7)
    page.evaluate(TAB_FROM_BEFORE)
    page.keyboard.press('Tab')
    w = page.evaluate(WHERE)
    check('%s 1280 expanded: Tab lands inside the panel' % theme, w['inside'], w)
    page.evaluate("""(keep) => { const s = document.querySelector('[data-cm-sidebar]');
      for (const [n, v] of keep) { if (v === null) s.removeAttribute(n); else s.setAttribute(n, v); }
      document.getElementById('a20-before')?.remove(); }""", keep)
    settle(0.4)


# ------------------------------------------------------------------- term
def term(page, theme):
    r = page.evaluate("""() => {
      const t = document.querySelector('.cm-term__jump-tail'); if (!t) return null;
      t.setAttribute('aria-hidden', 'false');
      const term = t.closest('.cm-term'); term.scrollIntoView();
      const a = t.getBoundingClientRect(), b = term.getBoundingClientRect();
      t.setAttribute('aria-hidden', 'true');
      return { a: [a.left, a.top, a.right, a.bottom].map(Math.round), b: [b.left, b.top, b.right, b.bottom].map(Math.round) };
    }""")
    ok = r and r['a'][0] >= r['b'][0] and r['a'][1] >= r['b'][1] and r['a'][2] <= r['b'][2] and r['a'][3] <= r['b'][3]
    check('%s the jump-to-tail button sits inside its terminal' % theme, bool(ok), r)


# ------------------------------------------------------------ scroll-fade
def edge_pair(page, wrap, side):
    """The same 40px edge strip with the mask on, then with --none."""
    box = box_of(page, wrap, pad=0)
    strip = dict(box)
    strip['width'] = 40
    if side == 'end':
        strip['x'] = box['x'] + box['width'] - 40
    settle(0.08)
    a = shot(page, strip)
    wrap.evaluate("e => e.classList.add('cm-scroll-fade--none')")
    settle(0.08)
    b = shot(page, strip)
    wrap.evaluate("e => e.classList.remove('cm-scroll-fade--none')")
    settle(0.04)
    return diff_count(a, b)


FIND_WRAP = """(over) => {
  const w = [...document.querySelectorAll('.cm-table-wrap.cm-scroll-fade-x')].find((e) =>
    window.__a20.visible(e) && (over ? e.scrollWidth > e.clientWidth + 40 : e.scrollWidth <= e.clientWidth));
  if (!w) return false; w.setAttribute('data-a20', 'wrap'); return true;
}"""


def scroll_fade(page, theme):
    clear = "document.querySelectorAll('[data-a20=wrap]').forEach((e) => e.removeAttribute('data-a20'))"
    configure(page, 1280, 900)
    page.evaluate(clear)
    if page.evaluate(FIND_WRAP, False):
        d = edge_pair(page, page.query_selector('[data-a20=wrap]'), 'end')
        check('%s 1280 a table that fits has no mask on its end edge' % theme, d == 0, '%d masked px' % d)
    else:
        check('%s 1280 found a non-overflowing faded table' % theme, False, 'none')
    configure(page, 390, 844)
    page.evaluate(clear)
    if page.evaluate(FIND_WRAP, True):
        w = page.query_selector('[data-a20=wrap]')
        w.evaluate("e => { e.scrollLeft = 0; }")
        d = edge_pair(page, w, 'end')
        check('%s 390 control: an overflowing table at rest still fades its end' % theme, d > 0, d)
        configure(page, 390, 844, reduced=True)
        w.evaluate("e => { e.scrollLeft = e.scrollWidth; }")
        settle(0.2)
        d = edge_pair(page, w, 'end')
        check('%s 390 reduced motion: scrolled to the end, the last column is unmasked' % theme,
              d == 0, '%d masked px' % d)
        w.evaluate("e => { e.scrollLeft = 0; }")
    else:
        check('%s 390 found an overflowing faded table' % theme, False, 'none')
    configure(page, 1280, 900)


# ------------------------------------------------------- small computed bits
def computed(page, theme):
    r = page.evaluate("""() => [...document.querySelectorAll('.cm-prose .cm-prose-table')].map((t) =>
      [getComputedStyle(t).display, t.scrollWidth, t.clientWidth])""")
    check('%s a .cm-prose-table inside .cm-prose stays a table that fits' % theme,
          r and all(d == 'table' and sw <= cw + 1 for d, sw, cw in r), r)

    r = page.evaluate("""() => [...document.querySelectorAll('.cm-hint')].filter(window.__a20.visible).map((e) =>
      [e.className, window.__a20.vs(e, getComputedStyle(e).color), window.__a20.opacity(e)])""")
    bad = [x for x in r if x[1] < 4.5 or x[2] < 1]
    check('%s every .cm-hint clears 4.5:1 at full opacity (%d measured)' % (theme, len(r)),
          len(r) >= 3 and not bad and any('cm-head__sub' in x[0] for x in r), bad or r)

    r = page.evaluate("""() => [...document.querySelectorAll('.cm-findbar__hit:not(.cm-findbar__hit--current)')].map((e) => {
      const cs = getComputedStyle(e);
      return [cs.textDecorationLine, window.__a20.vs(e.parentElement, cs.textDecorationColor)]; })""")
    check('%s a non-current find hit carries a 3:1 underline' % theme,
          r and all('underline' in l and v >= 3 for l, v in r), r)

    def cue(label, js):
        v = page.evaluate(js)
        check('%s %s' % (theme, label), v and v[0] and v[1] >= 3, v)

    cue('combobox active option: inline-start edge clears 3:1', """() => {
      const o = document.querySelector('.cm-combobox__option'); o.classList.add('is-active');
      const cs = getComputedStyle(o); const v = [parseFloat(cs.borderLeftWidth) >= 2,
        window.__a20.vs(o.parentElement, cs.borderLeftColor)];
      o.classList.remove('is-active'); return v; }""")
    cue('mention selected option: inline-start edge clears 3:1', """() => {
      const o = document.querySelector(".cm-mention__option[aria-selected='true']") || document.querySelector('.cm-mention__option');
      const was = o.getAttribute('aria-selected'); o.setAttribute('aria-selected', 'true');
      const cs = getComputedStyle(o); const v = [parseFloat(cs.borderLeftWidth) >= 2,
        window.__a20.vs(o.parentElement, cs.borderLeftColor)];
      if (was === null) o.removeAttribute('aria-selected'); else o.setAttribute('aria-selected', was); return v; }""")
    cue('calendar in-range day: a solid 3:1 foot', """() => {
      const d = document.querySelector(".cm-cal__day[data-in-range='true']"); const cs = getComputedStyle(d);
      return [cs.borderBottomStyle === 'solid', window.__a20.vs(d.parentElement, cs.borderBottomColor)]; }""")
    cue('calendar preview day: a dashed 3:1 foot', """() => {
      const d = document.querySelector('.cm-cal__day:not([data-in-range])'); d.setAttribute('data-preview', 'true');
      const cs = getComputedStyle(d); const v = [cs.borderBottomStyle === 'dashed',
        window.__a20.vs(d.parentElement, cs.borderBottomColor)];
      d.removeAttribute('data-preview'); return v; }""")
    cue('invalid quiz item: the choice frames clear 3:1', """() => {
      const it = document.querySelector('.cm-quiz__item'); it.setAttribute('data-invalid', '');
      const c = it.querySelector('.cm-quiz__choice'); const cs = getComputedStyle(c);
      const v = [true, window.__a20.vs(c, cs.borderTopColor)]; it.removeAttribute('data-invalid'); return v; }""")


def dropdown(page, theme):
    page.evaluate("document.getElementById('menu-depth').showPopover()")
    settle(0.15)
    item = page.query_selector('#menu-depth .cm-dropdown__item--danger')
    item.hover()
    settle(0.06)
    hv = item.evaluate("e => [e.matches(':hover'), getComputedStyle(e).textDecorationLine]")
    check('%s danger menu item keeps its underline under the pointer' % theme,
          hv[0] and 'underline' in hv[1], hv)
    page.mouse.move(0, 0)
    page.keyboard.press('Shift')
    item.focus()
    settle(0.06)
    fv = item.evaluate("e => [e.matches(':focus-visible'), getComputedStyle(e).textDecorationLine]")
    check('%s danger menu item keeps its underline when keyboard-focused' % theme,
          fv[0] and 'underline' in fv[1], fv)
    page.evaluate("document.getElementById('menu-depth').hidePopover()")


# ----------------------------------------------------------------- forced
# (label, setup JS returning the element, property, pseudo)
FORCED = [
    ('toolbar pressed view', "document.querySelector(\".cm-toolbar__view[aria-pressed='true']\")", 'backgroundColor', None, None),
    ('combobox active option', "(() => { const o = document.querySelector('.cm-combobox__option'); o.classList.add('is-active'); return o; })()", 'backgroundColor', None, None),
    ('command active item', "(() => { const o = document.querySelector('.cm-command .cm-command__item'); o.classList.add('is-active'); return o; })()", 'backgroundColor', None, None),
    ('calendar range foot', "document.querySelector(\".cm-cal__day[data-in-range='true']\")", 'borderBlockEndColor', None, None),
    ('stacked meter segment', "document.querySelector('.cm-meter__seg')", 'backgroundColor', None, None),
    ('stacked meter seam', "document.querySelector('.cm-meter__seg + .cm-meter__seg')", 'borderLeftColor', None, None),
    ('mention selected option', "(() => { const o = document.querySelector('.cm-mention__option'); o.setAttribute('aria-selected', 'true'); return o; })()", 'backgroundColor', None, None),
    ('danger bubble second rule', "document.querySelector('.cm-bubble--danger')", 'outlineStyle', None, None),
    ('reaction pressed', "document.querySelector(\".cm-msglist__reaction[aria-pressed='true']\")", 'backgroundColor', None, None),
    ('reaction mine edge', "document.querySelector('.cm-msglist__reaction--mine')", 'outlineStyle', None, None),
    ('navmenu indicator', "document.querySelector('.cm-navmenu__indicator')", 'backgroundColor', '::after', None),
    ('sort direction triangle', "document.querySelector(\"th[aria-sort='ascending'] button.cm-table__sort, th[aria-sort='descending'] button.cm-table__sort\")", 'backgroundColor', '::after', None),
    ('find hit underline', "document.querySelector('.cm-findbar__hit:not(.cm-findbar__hit--current)')", 'textDecorationColor', None, None),
    ('find hit current', "document.querySelector('.cm-findbar__hit--current')", 'backgroundColor', None, None),
    ('section on', "(() => { const s = document.querySelector('.cm-section--on') || document.querySelector('.cm-section'); s.classList.add('cm-section--on'); return s; })()", 'backgroundColor', None, None),
    ('spinner moving side', "document.querySelector('.cm-spinner')", 'borderTopColor', None, None),
    ('meter faint fill', "document.querySelector('.cm-meter--faint .cm-meter__fill')", 'outlineStyle', None, None),
    ('skeleton edge', "document.querySelector('.cm-skeleton__line')", 'borderTopColor', None, None),
    # The a20 audit's last three, which the sweep never probed. Forced
    # colors does NOT touch `mask-image`: a fade would survive as
    # system-coloured text dissolving into the canvas, so the a20 rule
    # clears it and the probe reads the mask itself. The switch's checked
    # state is an outline COLOUR (the geometry is the same in both modes,
    # only the colour is the state); a preview day is the range's dashed
    # half and shares the range's foot rule.
    ('scroll-fade mask', "document.querySelector('.cm-scroll-fade-x')", 'maskImage', None, 'none'),
    # The two probes below assert a VALUE, not a difference. A bare
    # off/on difference is satisfied by the UA's own forced-colours
    # repaint, so the a20 rule could be deleted and the probe would
    # still pass; each mutant in mutate-a20-css.mjs is what proves the
    # probe can fail.
    ('switch checked outline', "(() => { const t = document.querySelector('.cm-switch > input:checked ~ .cm-switch__track'); return t; })()", 'outlineColor', None, 'Highlight'),
    # No literal in the selector: the probe SETS the attribute, so a day that
    # already carries it is the wrong specimen and a quote inside the JS
    # string is a syntax error the harness reports as a Playwright failure.
    ('calendar preview foot', "(() => { const d = document.querySelector('.cm-cal__day:not([data-in-range])'); if (!d) return null; d.setAttribute('data-preview', 'true'); return d; })()", 'borderBlockEndColor', None, 'CanvasText'),
]


def forced_values(page, forced):
    configure(page, 1280, 900, forced=forced)
    m = page.evaluate("matchMedia('(forced-colors: active)').matches")
    # A system colour is not a string the computed style returns: WebKit
    # resolves `Highlight` to an rgb() triple. Resolve each keyword the
    # same way, on a throwaway element, so the value probes compare like
    # with like instead of comparing 'Highlight' to 'rgb(0, 0, 0)'.
    refs = page.evaluate("""() => {
      const out = {};
      for (const kw of ['Highlight', 'CanvasText']) {
        const d = document.createElement('div');
        d.style.color = kw;
        document.body.appendChild(d);
        out[kw] = getComputedStyle(d).color;
        d.remove();
      }
      return out;
    }""")
    vals = {}
    for label, js, prop, pseudo, _want in FORCED:
        vals[label] = page.evaluate("""([js, prop, pseudo]) => { const e = eval(js); if (!e) return null;
          return getComputedStyle(e, pseudo || undefined)[prop]; }""", [js, prop, pseudo])
    return m, vals, refs


def forced(page, theme):
    m0, off, refs0 = forced_values(page, False)
    m1, on, refs1 = forced_values(page, True)
    configure(page, 1280, 900)
    check('%s forced-colors emulation flips the media query' % theme, (not m0) and m1, (m0, m1))
    for label, _js, _prop, _pseudo, want in FORCED:
        # A probe with an expected value asserts THAT value: the a20 rule
        # has to produce it. A probe with want=None keeps the weaker
        # off/on difference, which is all a UA-forced colour can show.
        if want is not None:
            target = refs1.get(want, want).lower()
            ok = on[label] is not None and on[label].lower() == target
            check('%s forced colours: %s is %s' % (theme, label, want), ok, (on[label], target))
        else:
            check('%s forced colours: %s rule matches (computed value changes)' % (theme, label),
                  off[label] is not None and on[label] != off[label], (off[label], on[label]))


with sync_playwright() as p:
    browser = p.webkit.launch()
    for theme in ('dark', 'light'):
        ctx, page = open_page(browser, theme)
        shimmer(page, theme)
        grad(page, theme)
        boundaries(page, theme)
        term(page, theme)
        computed(page, theme)
        dropdown(page, theme)
        sidebar(page, theme)
        scroll_fade(page, theme)
        forced(page, theme)   # last: its probes leave states set on specimens
        ctx.close()
    browser.close()

print('\n%d passed, %d failed' % (passed, len(fails)))
sys.exit(1 if fails else 0)
