#!/usr/bin/env python3
"""Coarse-pointer tap floors, measured in WebKit (audit 2026-11-20, lane tap).

Every family page is loaded on a phone (390 and 320 wide, has_touch +
is_mobile, so `(pointer: coarse)` matches) in both themes, and each control
the audit measured under 44px is measured again.

Two numbers per element, because they answer different questions:

  box  getBoundingClientRect - the element's own layout box
  hit  how far `elementFromPoint` keeps resolving to the element (or a
       descendant) along its two centre lines. This is what a finger gets,
       and it is the only measure that sees a transparent ::before hit-area
       extension, which is how a control whose PAINT stays small (a 9px
       resize seam, a 20px chip remove, a 17px table checkbox) still takes
       a 44px target.

The assertion is on `hit`, both axes, >= 44 - EPS. Every selector must match
at least one rendered element across the pages, so a renamed class cannot
pass vacuously. Each page is also checked for sideways scroll.

Usage: verify-a20-tap.py [URL]   (or OEM_UI_URL; default http://127.0.0.1:4321/)
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else os.environ.get("OEM_UI_URL", "http://127.0.0.1:4321/"))
if not BASE.endswith("/"):
    BASE += "/"

FAMILIES = ["foundation", "surfaces", "tables", "panels", "content",
            "prose", "layout", "composed", "reference"]
WIDTHS = [390, 320]
THEMES = ["dark", "light"]
TAP = 44
EPS = 0.5

# selector -> plain-sentence name. Each must match >= 1 visible element.
TARGETS = [
    (".cm-chip__x", "a chip's remove button"),
    (".cm-resize__handle", "the resize handle"),
    (".cm-toolbar__view", "a toolbar view button"),
    (".cm-bell", "the notification bell"),
    (".cm-toast__close", "a toast / dialog close button"),
    (".cm-command .cm-command__item", "a command palette option"),
    ("span.cm-inline[tabindex]", "an edit-in-place value"),
    ("[data-cm-ctx]", "a context-menu trigger"),
    (".cm-msg__action", "a message footer action"),
    (".cm-msglist__reaction", "a message reaction"),
    (".cm-table__pages .cm-btn", "a pager prev/next button"),
    (".cm-switch", "a switch"),
    (".cm-table__check input[type='checkbox']", "a data-table row/header checkbox"),
    (".cm-audio audio", "the audio player controls"),
    (".cm-menubar__trigger", "a menubar trigger word"),
]

# The sidebar is display:none under 768px, so it is measured at a coarse
# TABLET width, where the panel is visible. Same rule, same floor.
SIDEBAR_TARGETS = [
    (".cm-sidebar__grouplabel", "a sidebar group label"),
    (".cm-sidebar__groupaction", "a sidebar group action"),
    (".cm-sidebar__action", "a sidebar row action"),
]

# Selectors held to the floor on their own BOX, not only on the hit walk.
# A transparent ::before extension is invisible to a box measurement (and to
# WCAG 2.5.8 target-size audits, which read the element's box): the chip's
# remove, the resize seam, a menubar word and a table row checkbox must each
# *be* tap-sized under a coarse pointer, with the paint kept small instead
# (negative margins, a centred ::before).
BOX_TARGETS = {".cm-chip__x", ".cm-resize__handle", ".cm-menubar__trigger",
               ".cm-table__check input[type='checkbox']"}

STYLES = ["void", "iris"]

# (path, selector) pairs re-measured in BOTH styles at 390 coarse: the three
# controls whose paint stays small while the box takes the floor. The main
# sweep above runs the page's default style only, so a style whose typeface
# shrinks a word (iris "file" measured 42.3px) would sail past it.
STYLE_SWEEP = [
    ("", ".cm-chip__x", "a chip's remove button"),
    ("f/layout/", ".cm-resize__handle", "the resize handle"),
    ("f/panels/", ".cm-menubar__trigger", "a menubar trigger word"),
]

# Measure every reachable element of `sel`: scroll each to the middle of
# the viewport (INSTANT - base.css sets `scroll-behavior: smooth`, and a
# smooth scroll is still moving when the probe runs), then walk the two
# centre lines outwards a pixel at a time.
HIT_JS = r"""
(sel) => {
  const els = [...document.querySelectorAll(sel)].filter((el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden') return false;
    return !el.closest('[hidden], dialog:not([open]), [popover]:not(:popover-open)');
  });
  return els.map((el) => {
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const mine = (x, y) => {
      const t = document.elementFromPoint(x, y);
      return !!t && (t === el || el.contains(t));
    };
    // Distance from the centre to the hit edge, sampled every 1/4px out
    // to 40px. WebKit snaps a hit-test point to the pixel grid, so a
    // walk in whole pixels from a fractional centre reads an exact 44px
    // target anywhere from 42.7 to 44; a quarter-pixel walk does not.
    const STEP = 0.25;
    const reach = (dx, dy) => {
      let n = 0;
      for (let s = STEP; s <= 40; s += STEP) {
        const x = cx + dx * s, y = cy + dy * s;
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) break;
        if (!mine(x, y)) break;
        n = s;
      }
      return n + STEP / 2;
    };
    // A disabled control (`.cm-btn[disabled]` is pointer-events: none) is
    // not hit-testable at all, so its target is its box: the floor still
    // has to hold for the moment it is enabled again.
    if (getComputedStyle(el).pointerEvents === 'none') {
      return { boxW: r.width, boxH: r.height, centre: true, label: 'disabled',
        hitW: r.width, hitH: r.height, over: '', edge: '', y: r.top,
        section: (el.closest('section[id]') || {}).id || '' };
    }
    const centre = mine(cx, cy);
    const t = document.elementFromPoint(cx, cy);
    const label = (el.getAttribute('aria-label') || el.textContent || el.tagName)
      .trim().replace(/\s+/g, ' ').slice(0, 30);
    const name = (n) => (n ? n.tagName.toLowerCase() + [...n.classList].map((c) => '.' + c).join('') : '-');
    const up = reach(0, -1), down = reach(0, 1), left = reach(-1, 0), right = reach(1, 0);
    // What ends the target on each side, so a failure names its cause.
    const edge = centre ? [
      name(document.elementFromPoint(cx, cy - up - STEP)),
      name(document.elementFromPoint(cx, cy + down + STEP)),
      name(document.elementFromPoint(cx - left - STEP, cy)),
      name(document.elementFromPoint(cx + right + STEP, cy)),
    ].join(' | ') : '';
    return {
      boxW: r.width, boxH: r.height, centre, label, edge, y: r.top,
      hitW: centre ? left + right : 0,
      hitH: centre ? up + down : 0,
      over: centre || !t ? '' : (t.tagName.toLowerCase() + '.' + [...t.classList].join('.')),
      section: (el.closest('section[id]') || {}).id || '',
    };
  });
}
"""

passed = 0
failed = 0
fails = []


def ok(cond, msg):
    global passed, failed
    if cond:
        passed += 1
    else:
        failed += 1
        fails.append(msg)
        print("  FAIL " + msg)


# The command palette is a closed modal <dialog> until opened. It is opened
# only while its own options are measured: an open modal makes the rest of
# the page inert behind a ::backdrop, so every other elementFromPoint would
# land on the backdrop and fail for the wrong reason.
OPEN = {
    ".cm-command .cm-command__item":
        "() => { for (const d of document.querySelectorAll('dialog.cm-command')) if (!d.open) d.showModal(); }",
}
CLOSE = {
    ".cm-command .cm-command__item":
        "() => { for (const d of document.querySelectorAll('dialog.cm-command')) if (d.open) d.close(); }",
}


def measure(page, targets, seen, tag):
    for sel, name in targets:
        if sel in OPEN:
            page.evaluate(OPEN[sel])
        for i, m in enumerate(page.evaluate(HIT_JS, sel)):
            seen.add(sel)
            good = m["centre"] and m["hitW"] >= TAP - EPS and m["hitH"] >= TAP - EPS
            ok(good, f"{tag} {name} ({sel}) #{i} '{m['label']}' in #{m['section']}: "
                     f"hit {m['hitW']:.1f}x{m['hitH']:.1f}, box {m['boxW']:.1f}x{m['boxH']:.1f}"
                     + (f", top at y={m['y']:.1f}, ends at [up|down|left|right] {m['edge']}" if m["centre"]
                        else f", centre covered by {m['over']}"))
            # The box floor: for BOX_TARGETS the element itself must be
            # tap-sized, not just its ::before halo. A hit walk alone passed a
            # 20px chip remove and a 9px seam for years (audit 2026-12-10).
            if sel in BOX_TARGETS:
                ok(m["boxW"] >= TAP - EPS and m["boxH"] >= TAP - EPS,
                   f"{tag} {name} ({sel}) #{i} '{m['label']}' in #{m['section']}: "
                   f"box {m['boxW']:.1f}x{m['boxH']:.1f} under the {TAP}px floor")
        # A grown box must not swallow its neighbour: no two chip removes'
        # boxes may intersect (the chip row is the one place the extended
        # hit area could steal a neighbouring control's taps).
        if sel == ".cm-chip__x":
            boxes = page.evaluate("""() => [...document.querySelectorAll('.cm-chip__x')]
                .map((el) => { const r = el.getBoundingClientRect();
                    return [r.left, r.top, r.right, r.bottom]; })
                .filter((b) => b[2] > b[0] && b[3] > b[1])""")
            clash = any(a[0] < b[2] - EPS and b[0] < a[2] - EPS and
                        a[1] < b[3] - EPS and b[1] < a[3] - EPS
                        for i, a in enumerate(boxes) for b in boxes[i + 1:])
            ok(not clash, f"{tag} chip remove boxes do not overlap a neighbour's")
        if sel in CLOSE:
            page.evaluate(CLOSE[sel])


with sync_playwright() as p:
    browser = p.webkit.launch()
    seen = set()
    seen_sidebar = set()
    seen_style = set()
    for theme in THEMES:
        for w in WIDTHS:
            ctx = browser.new_context(viewport={"width": w, "height": 844},
                                      has_touch=True, is_mobile=True,
                                      device_scale_factor=2)
            ctx.add_init_script(f"localStorage.setItem('cm-theme', '{theme}')")
            page = ctx.new_page()
            for fam in FAMILIES:
                url = f"{BASE}f/{fam}/"
                tag = f"[{theme} {w} {fam}]"
                page.goto(url, wait_until="load")
                page.wait_for_timeout(120)
                got = page.evaluate("document.documentElement.getAttribute('data-theme')")
                ok(got == ("light" if theme == "light" else None),
                   f"{tag} theme applied (data-theme={got!r})")
                coarse = page.evaluate("matchMedia('(pointer: coarse)').matches")
                ok(coarse, f"{tag} (pointer: coarse) matches")
                sw = page.evaluate("[document.documentElement.scrollWidth, innerWidth]")
                ok(sw[0] <= sw[1], f"{tag} no sideways scroll (scrollWidth {sw[0]} > {sw[1]})")
                measure(page, TARGETS, seen, tag)
            ctx.close()
    # A coarse tablet: the sidebar is a visible panel from 768px.
    for theme in THEMES:
        ctx = browser.new_context(viewport={"width": 1024, "height": 900},
                                  has_touch=True, is_mobile=True)
        ctx.add_init_script(f"localStorage.setItem('cm-theme', '{theme}')")
        page = ctx.new_page()
        for fam in FAMILIES:
            url = f"{BASE}f/{fam}/"
            tag = f"[{theme} 1024-coarse {fam}]"
            page.goto(url, wait_until="load")
            page.wait_for_timeout(120)
            # The per-row action is revealed on hover/focus-within; a touch
            # user reaches it by focusing the row, so reveal it the same way.
            page.evaluate("""() => { for (const a of document.querySelectorAll('.cm-sidebar__action'))
                a.style.visibility = 'visible'; }""")
            measure(page, SIDEBAR_TARGETS, seen_sidebar, tag)
        ctx.close()
    # The style sweep: the three small-paint controls re-measured at 390
    # coarse in BOTH styles and both themes. The main sweep runs the page's
    # default style, where iris's narrower type never gets measured.
    for style in STYLES:
        for theme in THEMES:
            ctx = browser.new_context(viewport={"width": 390, "height": 844},
                                      has_touch=True, is_mobile=True,
                                      device_scale_factor=2)
            ctx.add_init_script(
                f"localStorage.setItem('cm-theme', '{theme}'); "
                f"localStorage.setItem('cm-style', '{style}')")
            page = ctx.new_page()
            for path, sel, name in STYLE_SWEEP:
                tag = f"[{style} {theme} 390 {path or '/'}]"
                page.goto(BASE + path, wait_until="load")
                page.wait_for_timeout(120)
                got = page.evaluate("document.documentElement.getAttribute('data-cm-style')")
                ok(got == style, f"{tag} style applied (data-cm-style={got!r})")
                before = len(fails)
                measure(page, [(sel, name)], seen_style, tag)
                seen_style.add(sel)
                if len(fails) > before:
                    seen_style.discard(sel)
            ctx.close()
    browser.close()

for sel, name in TARGETS:
    ok(sel in seen, f"selector {sel} ({name}) matched at least one rendered element")
for sel, name in SIDEBAR_TARGETS:
    ok(sel in seen_sidebar, f"selector {sel} ({name}) matched at least one rendered element")

print(f"{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
