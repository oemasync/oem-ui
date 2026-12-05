#!/usr/bin/env python3
"""The D1 visual defects, MEASURED in WebKit at 1440 and 390, both themes.

WHY THIS FILE EXISTS. Every check the contract suite added for the D1 batch
is a SOURCE check: it reads components.css and asserts a declaration. That
is the right shape for a token or a cascade rule, and it is provably not
enough for these seven. Three of them shipped anyway with a green suite:

  * `.cm-grad-text` kept a rule that painted nothing while the suite
    asserted the fallback was `currentColor` - a value the same rule sets to
    `transparent`. A declaration is not a paint.
  * The closed sheet/lightbox previews were `height: auto` in source and
    still floated over the prose, because the property that decides it is
    POSITION and the UA sheet is `position: fixed`.
  * The unread badge's offset was a percentage, which resolves against the
    44px item and not against the badge - so the assertion that pinned
    `calc(-50%` pinned the bug.

So each defect is measured on the real page, in the engine, at both widths
and in both themes: the gradient's computed background-image has to be a
gradient with two different, non-transparent stops; a closed preview's
computed position has to be static and its bottom has to be at or above the
next sibling's top; the badge's rect has to miss the monogram, the item
above and the rail's clip rect; the trace icon's right edge has to clear the
title's first ink; the "me" bubble's right edge has to equal its body's; and
the toast × has to centre on the title line.

A check that measures nothing fails loudly rather than passing: every probe
asserts its own selector resolved to a non-empty rect first, because a
vacuous probe is how a harness reports green on a page that never rendered
the component.

Usage: verify-visual-d1.py [URL]   (or OEM_UI_URL)
"""
import os
import re
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('OEM_UI_URL', 'http://127.0.0.1:4321/')
ROOT = BASE.rstrip('/')

fails = []
passed = 0


def check(name, ok, detail=''):
    global passed
    print(('ok    ' if ok else 'FAIL  ') + name + ('' if ok else '  :: ' + str(detail)))
    if ok:
        passed += 1
    else:
        fails.append(name)


# (a) the gradient: two stops, both opaque, and different from each other.
GRAD_JS = r"""
() => {
  const out = [];
  for (const el of document.querySelectorAll('.cm-grad-text')) {
    const cs = getComputedStyle(el);
    const parent = getComputedStyle(el.parentElement);
    out.push({
      text: (el.textContent || '').trim().slice(0, 30),
      bg: cs.backgroundImage,
      color: cs.color,
      from: cs.getPropertyValue('--cm-grad-from').trim(),
      to: cs.getPropertyValue('--cm-grad-to').trim(),
      angle: cs.getPropertyValue('--cm-grad-angle').trim(),
      parentFrom: parent.getPropertyValue('--cm-grad-from').trim(),
      parentTo: parent.getPropertyValue('--cm-grad-to').trim(),
      supports: CSS.supports('background-clip', 'text') || CSS.supports('-webkit-background-clip', 'text'),
    });
  }
  return out;
}
"""

# (b) a closed preview: position static, and in flow before the next sibling.
PREVIEW_JS = r"""
(sel) => {
  const out = [];
  // The next sibling a closed preview can actually collide with is the next
  // one RENDERED IN FLOW. The lightbox preview is followed by the live
  // `.cm-lightbox` (a closed <dialog>, display:none, zero rect at top 0), so a
  // raw nextElementSibling check compares against a box that is not there;
  // walk to the next flow sibling instead.
  const nextFlow = (el) => {
    let n = el.nextElementSibling;
    while (n) {
      const cs = getComputedStyle(n);
      const r = n.getBoundingClientRect();
      if (cs.display !== 'none' && cs.position !== 'fixed' && cs.position !== 'absolute' && r.height > 0) {
        return n;
      }
      n = n.nextElementSibling;
    }
    return null;
  };
  for (const el of document.querySelectorAll(sel)) {
    const b = el.getBoundingClientRect();
    const next = nextFlow(el);
    const nb = next ? next.getBoundingClientRect() : null;
    const cs = getComputedStyle(el);
    out.push({
      pos: cs.position, height: cs.height, width: cs.width, maxWidth: cs.maxWidth,
      box: { y: b.y, bottom: b.bottom, h: b.height, w: b.width },
      nextTag: next ? (next.className || next.tagName) : null,
      nextTop: nb ? nb.y : null,
      // An out-of-flow box is not in the flow at all, so its bottom says
      // nothing about the sibling. Both facts are needed.
      inFlow: cs.position === 'static',
    });
  }
  return out;
}
"""

# (c) the guide: one row per channel on desktop, no overlap at 390.
GUIDE_JS = r"""
() => {
  const g = document.querySelector('.cm-guide');
  if (!g) return null;
  const chans = document.querySelectorAll('.cm-guide__channel-label').length;
  const rows = getComputedStyle(g).gridTemplateRows.split(' ').filter(Boolean).length;
  const progs = [...document.querySelectorAll('.cm-guide__program')].map((p) => {
    const b = p.getBoundingClientRect();
    return { x: b.x, y: b.y, right: b.right, bottom: b.bottom, w: b.width, h: b.height };
  });
  const now = g.querySelector('.cm-guide__now-line');
  return { chans, rows, progs, nowDisplay: now ? getComputedStyle(now).display : null,
    nowPos: now ? getComputedStyle(now).position : null,
    guidePos: getComputedStyle(g).position, scrollW: g.scrollWidth, clientW: g.clientWidth };
}
"""

# (d) the trace icon clears the title's first ink.
TRACE_JS = r"""
() => {
  const out = [];
  for (const item of document.querySelectorAll('.cm-trace__item')) {
    const icon = item.querySelector('.cm-trace__icon');
    const title = item.querySelector('.cm-trace__title');
    if (!icon || !title) continue;
    const ib = icon.getBoundingClientRect();
    const r = document.createRange(); r.selectNodeContents(title);
    const tb = r.getBoundingClientRect();
    out.push({ iconRight: ib.right, inkLeft: tb.left, iconW: ib.width, inkTop: tb.top, iconTop: ib.top });
  }
  return out;
}
"""

# (e) the "me" bubble's right edge equals its body's right edge.
ME_JS = r"""
() => {
  const out = [];
  for (const b of document.querySelectorAll('.cm-msg--end .cm-msg__body > .cm-bubble')) {
    const body = b.parentElement;
    const bb = b.getBoundingClientRect();
    const pb = body.getBoundingClientRect();
    out.push({ bubbleRight: bb.right, bodyRight: pb.right, align: getComputedStyle(b).alignSelf });
  }
  return out;
}
"""

# (f) the guildrail badge clears the monogram, the item above and the clip.
BADGE_JS = r"""
() => {
  const rail = document.querySelector('.cm-guildrail');
  if (!rail) return null;
  const rb = rail.getBoundingClientRect();
  // overflow-y: auto clips at the PADDING box, not the border box, so the
  // clip rect is inset by the rail's own border widths.
  const rcs = getComputedStyle(rail);
  const clipTop = rb.y + parseFloat(rcs.borderTopWidth || 0);
  const clipRight = rb.right - parseFloat(rcs.borderRightWidth || 0);
  const clipBottom = rb.bottom - parseFloat(rcs.borderBottomWidth || 0);
  const clipLeft = rb.x + parseFloat(rcs.borderLeftWidth || 0);
  const gap = parseFloat(getComputedStyle(rail).rowGap) || 0;
  const out = [];
  for (const item of document.querySelectorAll('.cm-guildrail__item')) {
    const badge = item.querySelector('.cm-guildrail__badge');
    if (!badge) continue;
    const icon = item.querySelector('.cm-guildrail__icon');
    const ib = icon ? icon.getBoundingClientRect() : null;
    const bb = badge.getBoundingClientRect();
    const it = item.getBoundingClientRect();
    // Each item is the FIRST child of its own .cm-tooltip wrapper, so
    // item.previousElementSibling is always null and the old probe measured
    // nothing (hit(bb, null) is false, so "misses the item above" passed on
    // any geometry). The previous thing the badge can actually collide with
    // is the previous .cm-guildrail__item OR the .cm-guildrail__sep, taken in
    // DOCUMENT ORDER across the whole rail.
    const sibs = [...rail.querySelectorAll('.cm-guildrail__item, .cm-guildrail__sep')];
    const prev = sibs[sibs.indexOf(item) - 1] || null;
    const pb = prev ? prev.getBoundingClientRect() : null;
    const hit = (a, b) => !!b && !(a.right <= b.x || a.x >= b.right || a.bottom <= b.y || a.y >= b.bottom);
    const r = (x) => ({ x: x.x, y: x.y, right: x.right, bottom: x.bottom, w: x.width, h: x.height });
    out.push({
      label: item.getAttribute('aria-label'), badge: r(bb), icon: ib ? r(ib) : null, item: r(it),
      prev: pb ? r(pb) : null, gap,
      // The badge hangs off the item's corner, so it is MEANT to overlap the
      // item's own 1px border; only the icon's rect decides whether it covers
      // the monogram.
      overlapIcon: hit(bb, ib), overlapItem: hit(bb, it), overlapPrev: hit(bb, pb),
      insideRail: bb.y >= clipTop - 0.5 && bb.right <= clipRight + 0.5
                  && bb.bottom <= clipBottom + 0.5 && bb.x >= clipLeft - 0.5,
      railTop: clipTop, railRight: clipRight, railBottom: clipBottom, railLeft: clipLeft,
      clipped: bb.y < clipTop - 0.5 || bb.x < clipLeft - 0.5
               || bb.right > clipRight + 0.5 || bb.bottom > clipBottom + 0.5,
    });
  }
  return out;
}
"""

# (g) the toast × centres on the title line.
#
# The probe reads the LIVE toast, not the static `--ok/--warn/...` specimens:
# the specimens are `.cm-toast` in a `.cm-spec__sample` (deliberately not a
# fixed region, and they render at a different width), while the live one is
# created by the demo button into `.cm-toast-region`, which is the markup the
# component is specified for. Measuring the specimens reported a -4.3px delta
# on a toast whose live twin is -1.05px.
TOAST_JS = r"""
() => {
  const out = [];
  for (const t of document.querySelectorAll('.cm-toast-region .cm-toast')) {
    const title = t.querySelector('.cm-toast__title');
    const close = t.querySelector('.cm-toast__close');
    if (!title || !close) continue;
    const tr = document.createRange(); tr.selectNodeContents(title);
    const cr = document.createRange(); cr.selectNodeContents(close);
    const tb = tr.getBoundingClientRect();
    const cb = cr.getBoundingClientRect();
    const b = close.getBoundingClientRect();
    out.push({
      title: (title.textContent || '').trim().slice(0, 24),
      glyphCenter: cb.y + cb.height / 2, titleCenter: tb.y + tb.height / 2,
      box: { w: b.width, h: b.height, y: b.y },
      scroll: [close.scrollWidth, close.clientWidth],
      onScreen: b.y >= 0 && b.y + b.height <= innerHeight + 0.5,
      regionPos: getComputedStyle(t.parentElement).position,
    });
  }
  return out;
}
"""


# (h) the dialog-head close control is not pulled into the head's top padding.
#
# The same `.cm-toast__close` control is reused in `.cm-dialog__head`. The
# toast's pull (`margin-block-start: calc(0px - var(--space-3))`) is scoped
# to `.cm-toast` so it cannot leak into a dialog head, which is a
# baseline-aligned flex row in a --space-4-padded head. This measures the
# LIVE open dialog: the close box's top must be at or below the head's
# content-box top, which is exactly what the scoped pull guarantees and the
# old unconditional pull violated (it lifted the box 12px into the padding).
DIALOG_JS = r"""
() => {
  const out = [];
  for (const head of document.querySelectorAll('dialog[open] .cm-dialog__head')) {
    const close = head.querySelector('.cm-toast__close');
    if (!close) continue;
    const title = head.querySelector('.cm-dialog__title');
    const hb = head.getBoundingClientRect();
    const hcs = getComputedStyle(head);
    const contentTop = hb.y + parseFloat(hcs.borderTopWidth || 0) + parseFloat(hcs.paddingTop || 0);
    const cb = close.getBoundingClientRect();
    const cr = document.createRange(); cr.selectNodeContents(close);
    const gb = cr.getBoundingClientRect();
    out.push({
      label: title ? (title.textContent || '').trim().slice(0, 24) : '(no title)',
      box: { y: cb.y, bottom: cb.bottom, h: cb.height, w: cb.width },
      contentTop,
      glyphCenter: gb.y + gb.height / 2,
      onScreen: cb.y >= 0 && cb.bottom <= innerHeight + 0.5,
      scroll: [close.scrollWidth, close.clientWidth],
    });
  }
  return out;
}
"""


def goto(page, path):
    """Navigate, and say so if the page never loaded.

    A navigation timeout is a HOST result, not a verdict about the component:
    MEASURED on a loaded pve (load ~200) the index page took 30s to fire
    `load` while the same page took 4s idle. A bare `page.goto` raises and
    takes the whole harness down with it, which reads as "the harness is
    broken" rather than "the host is busy", so the wait is generous and the
    failure names the page. `domcontentloaded` is enough for every probe here
    (each one measures layout after its own settle) and does not wait on
    subresources the probes never read.
    """
    try:
        page.goto(ROOT + path, wait_until='domcontentloaded', timeout=120000)
    except Exception as exc:  # noqa: BLE001 - the message is the evidence
        check(f'{path} loaded', False, f'{type(exc).__name__}: {str(exc)[:120]}')
        raise


def run(theme, width, height, style='void'):
    tag = f'{width}x{height} {theme}/{style}'
    with sync_playwright() as p:
        b = p.webkit.launch()
        ctx = b.new_context(viewport={'width': width, 'height': height})
        # Seeded the way a returning visitor's choice arrives: the guard
        # reads it before any page script and writes the winner to <html>.
        ctx.add_init_script(f"try {{ localStorage.setItem('cm-theme', '{theme}'); }} catch (e) {{}}")
        # The style axis, seeded the same way and for the same reason: the
        # style guard writes data-cm-style before first paint, so a probe
        # that set the attribute itself would measure a page that painted
        # void and then flipped - a frame the assertions never see.
        ctx.add_init_script(f"try {{ localStorage.setItem('cm-style', '{style}'); }} catch (e) {{}}")
        page = ctx.new_page()

        # ---- (a) gradient, on the hero specimen that sets stops on the parent
        goto(page, '/f/content/')
        page.wait_for_timeout(400)
        grads = page.evaluate(GRAD_JS)
        check(f'{tag} (a) the hero renders a gradient headline at all', len(grads) >= 1,
              f'found {len(grads)} .cm-grad-text on the content page')
        paired = [g for g in grads if g['parentFrom'] or g['parentTo']]
        check(f'{tag} (a) a specimen sets the stops on the PARENT', len(paired) >= 1,
              'no .cm-grad-text has a parent-declared stop, so the parent-set case is untested')
        for g in grads:
            if not (g['parentFrom'] or g['parentTo']):
                continue
            # Parse the color functions, not a comma split: the computed
            # background-image is `linear-gradient(120deg, rgb(122, 75, 208)
            # 0%, rgb(46, 163, 199) 100%)`, so splitting on "," yields
            # 'rgb(122' and '75' - and a fully transparent or flat gradient
            # then reads as "two opaque stops" and passes. The regex keeps
            # each `rgb(...)`/`rgba(...)` whole.
            stops = re.findall(r'rgba?\([^)]*\)', g['bg'])
            opaque = [s for s in stops if s.replace(' ', '') != 'rgba(0,0,0,0)']
            check(f'{tag} (a) gradient "{g["text"]}" paints two stops', len(opaque) == 2,
                  f'background-image is {g["bg"][:80]!r} with from={g["from"]!r} to={g["to"]!r}')
            check(f'{tag} (a) gradient "{g["text"]}" is not one flat colour',
                  len(set(opaque)) == 2, f'both stops are {opaque[:1]}')
            check(f'{tag} (a) gradient "{g["text"]}" keeps the text transparent (the clip is live)',
                  g['color'] == 'rgba(0, 0, 0, 0)', f'color is {g["color"]!r}')
            check(f'{tag} (a) gradient "{g["text"]}" inherits the parent stops, not element ones',
                  g['from'] in ('', g['parentFrom']) and g['to'] in ('', g['parentTo']),
                  f'element from={g["from"]!r} to={g["to"]!r} vs parent {g["parentFrom"]!r}/{g["parentTo"]!r}')

        # ---- (b) closed previews
        goto(page, '/f/panels/')
        page.wait_for_timeout(400)
        sheets = page.evaluate(PREVIEW_JS, 'dialog.cm-dialog--spec:not([open])')
        check(f'{tag} (b) the sheet preview exists', len(sheets) >= 1, f'found {len(sheets)}')
        for s in sheets:
            check(f'{tag} (b) sheet preview is position {s["pos"]}', s['inFlow'],
                  f'position is {s["pos"]}, so the UA fixed positioning floats it over the prose')
            if s['nextTop'] is not None:
                check(f'{tag} (b) sheet preview bottom {s["box"]["bottom"]:.0f} is above the next top {s["nextTop"]:.0f}',
                      s['box']['bottom'] <= s['nextTop'] + 0.5,
                      f'bottom {s["box"]["bottom"]:.1f} > next top {s["nextTop"]:.1f} ({s["nextTag"]})')

        # ---- (b) the dialog-head close control stays out of the head's padding
        page.click('button[data-cm-open="dlg-demo"]')
        page.wait_for_timeout(300)
        dh = page.evaluate(DIALOG_JS)
        check(f'{tag} (b) a dialog with a head close control renders', len(dh) >= 1, f'found {len(dh)}')
        for d in dh:
            check(f'{tag} (b) dialog head close "{d["label"]}" fits its own box',
                  d['scroll'][0] <= d['scroll'][1], f'scrollWidth {d["scroll"][0]} > clientWidth {d["scroll"][1]}')
            check(f'{tag} (b) dialog head close "{d["label"]}" stays out of the head top padding (top {d["box"]["y"]:.1f} vs content {d["contentTop"]:.1f})',
                  d['box']['y'] >= d['contentTop'] - 0.5,
                  f'close top {d["box"]["y"]:.1f} is above the content top {d["contentTop"]:.1f} - the toast pull is leaking into the dialog head')
            check(f'{tag} (b) dialog head close "{d["label"]}" is on screen', d['onScreen'],
                  f'box y={d["box"]["y"]:.1f}')

        goto(page, '/f/surfaces/')
        page.wait_for_timeout(400)
        lbs = page.evaluate(PREVIEW_JS, 'dialog.cm-lightbox--spec:not([open])')
        check(f'{tag} (b) the lightbox preview exists', len(lbs) >= 1, f'found {len(lbs)}')
        for s in lbs:
            check(f'{tag} (b) lightbox preview is position {s["pos"]}', s['inFlow'],
                  f'position is {s["pos"]}, so the UA absolute positioning floats it over the page')
            check(f'{tag} (b) lightbox preview is a column frame, not the viewport',
                  s['box']['w'] <= 400 and s['box']['h'] < height,
                  f'{s["box"]["w"]:.0f}x{s["box"]["h"]:.0f} at {width}x{height}')
            if s['nextTop'] is not None:
                check(f'{tag} (b) lightbox preview bottom {s["box"]["bottom"]:.0f} is above the next top {s["nextTop"]:.0f}',
                      s['box']['bottom'] <= s['nextTop'] + 0.5,
                      f'bottom {s["box"]["bottom"]:.1f} > next top {s["nextTop"]:.1f} ({s["nextTag"]})')

        # ---- (c) the guide
        goto(page, '/f/content/')
        page.wait_for_timeout(400)
        gd = page.evaluate(GUIDE_JS)
        check(f'{tag} (c) the guide renders', gd is not None, 'no .cm-guide on the content page')
        if gd:
            if width >= 1000:
                check(f'{tag} (c) the guide has one row per channel ({gd["rows"]} rows / {gd["chans"]} channels)',
                      gd['rows'] == gd['chans'], f'{gd["rows"]} rows for {gd["chans"]} channels')
            else:
                # At 390 the now-line is display: none and the programs
                # stack: no two program boxes may share vertical space.
                bad = []
                for i, a in enumerate(gd['progs']):
                    for j, c in enumerate(gd['progs']):
                        if j <= i:
                            continue
                        if not (a['bottom'] <= c['y'] + 0.5 or c['bottom'] <= a['y'] + 0.5):
                            bad.append((i, j))
                check(f'{tag} (c) no two programs overlap at {width}', not bad,
                      f'{len(bad)} overlapping pair(s): {bad[:4]}')
                check(f'{tag} (c) the now-line is hidden at {width}',
                      gd['nowDisplay'] == 'none', f'display is {gd["nowDisplay"]}')

        # ---- (d) trace icon clears the title ink
        tr = page.evaluate(TRACE_JS)
        check(f'{tag} (d) the trace items render', len(tr) >= 1, f'found {len(tr)}')
        for t in tr:
            check(f'{tag} (d) trace icon right {t["iconRight"]:.1f} clears the title ink at {t["inkLeft"]:.1f}',
                  t['iconRight'] <= t['inkLeft'] + 0.5,
                  f'icon covers the first {t["inkLeft"] - t["iconRight"]:.1f}px of the title')

        # ---- (e) the me bubble
        goto(page, '/f/composed/')
        page.wait_for_timeout(400)
        me = page.evaluate(ME_JS)
        check(f'{tag} (e) a "me" bubble renders', len(me) >= 1, f'found {len(me)}')
        for m in me:
            check(f'{tag} (e) the me bubble right {m["bubbleRight"]:.1f} equals the body right {m["bodyRight"]:.1f}',
                  abs(m['bubbleRight'] - m['bodyRight']) <= 0.5,
                  f'align-self is {m["align"]}, bubble is {m["bodyRight"] - m["bubbleRight"]:.1f}px short')

        # ---- (f) the guildrail badge
        bd = page.evaluate(BADGE_JS)
        check(f'{tag} (f) the guildrail renders', bd is not None, 'no .cm-guildrail on the composed page')
        for x in (bd or []):
            check(f'{tag} (f) badge "{x["label"]}" misses the monogram',
                  not x['overlapIcon'], f'badge {x["badge"]} overlaps icon {x["icon"]}')
            # The badge's containing block is the item's PADDING box (an
            # absolutely positioned child is placed against it), 1px inside
            # the border box. The badge is MEANT to overlap the item's own
            # 1px border at the corner - that is what "hangs off the corner"
            # means - and it is MEANT to start left of the monogram's right
            # edge, because it sits above the monogram rather than beside it.
            # So the three things it must NOT do are measured instead: cover
            # the monogram's ink, touch the item above, or leave the rail's
            # clip rect. Those are the three checks below.
            check(f'{tag} (f) badge "{x["label"]}" has a non-zero box',
                  x['badge']['w'] > 0 and x['badge']['h'] > 0, f'badge {x["badge"]}')
            # The discriminator. A badge that clears its own item entirely is
            # the B3 defect: MEASURED on 639b93e the badge sat 6px above the
            # item's border box (inset -23px, from the percentage that resolved
            # against the 44px item), so it touched nothing it belonged to and
            # read as a speck floating in the gap. The fixed offset overlaps the
            # item's corner by 1px, so this is exactly the property that
            # separates the two trees at both widths and in both themes.
            check(f'{tag} (f) badge "{x["label"]}" is anchored to its own item corner',
                  x['overlapItem'],
                  f'badge {x["badge"]} does not touch item {x["item"]}')
            check(f'{tag} (f) badge "{x["label"]}" misses the item above',
                  not x['overlapPrev'], f'badge {x["badge"]} overlaps {x["prev"]}')
            check(f'{tag} (f) badge "{x["label"]}" is inside the rail clip rect',
                  x['insideRail'] and not x['clipped'],
                  f'badge y={x["badge"]["y"]:.1f} vs rail top {x["railTop"]:.1f}')

        # ---- (g) the toast × (the live region and its demo buttons are on the index page)
        goto(page, '/')
        page.wait_for_timeout(400)
        page.click('button[data-cm-toast-demo="ok"]')
        page.wait_for_timeout(300)
        ts = page.evaluate(TOAST_JS)
        check(f'{tag} (g) a toast with a close control renders', len(ts) >= 1, f'found {len(ts)}')
        for t in ts:
            check(f'{tag} (g) toast × is on screen after the probe scrolled it',
                  t['onScreen'], f'box y={t["box"]["y"]:.1f}, region position {t["regionPos"]}')
            check(f'{tag} (g) toast × centres on the title line (delta {t["glyphCenter"] - t["titleCenter"]:+.1f}px)',
                  abs(t['glyphCenter'] - t['titleCenter']) <= 3.0,
                  f'glyph centre {t["glyphCenter"]:.1f} vs title centre {t["titleCenter"]:.1f}')
            check(f'{tag} (g) toast × glyph fits its own box',
                  t['scroll'][0] <= t['scroll'][1], f'scrollWidth {t["scroll"][0]} > clientWidth {t["scroll"][1]}')

        ctx.close()
        b.close()


# Both styles, both themes, both widths. A style is a second LOOK, so every
# measurement here is style-dependent by construction: a gradient's stops,
# a radius, a face. void is the baseline the harness was written against;
# iris is the same assertions against the dashboard palette.
for st in ('void', 'iris'):
    for th in ('dark', 'light'):
        run(th, 1440, 900, st)
for st in ('void', 'iris'):
    for th in ('dark', 'light'):
        run(th, 390, 844, st)

print()
print(f'{passed} passed, {len(fails)} failed')
if fails:
    for f in fails:
        print('  FAIL ' + f)
    sys.exit(1)
