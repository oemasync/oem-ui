#!/usr/bin/env python3
"""WebKit proof for batch 13: the date picker (composition over the
existing popover + calendar machinery) and the scroll area.

WHY THIS FILE WAITS ON SIGNALS AND NOT ON A SLEEP
------------------------------------------------
Every step used to end in `wait_for_timeout(120..200)` and then measure.
MEASURED on this host (2026-12-03, load average 60-170 on 16 cores) that read
the CLOSED panel about one run in three and reported it as a product defect:

    FAIL the panel anchors to the field ... expanded: None
    FAIL the trigger reports aria-expanded while the panel is open

The click was never lost and the panel was never broken. What the probe caught
was the platform's own event ordering: `showPopover()` makes the panel
`:popover-open` synchronously, but the `toggle` event - and therefore the two
things this library hangs off it, `pinPopover()` (the 4px anchor) and the
`aria-expanded` write in `onPopoverToggle` - fires in a LATER task. Under load
that gap was measured at 3.4 s (beforetoggle at 52804 ms, toggle at 56239 ms).
A 150 ms sleep sits inside that window, so the probe measured a panel that was
open, unanchored and not yet announced, and blamed the runtime.

So each interaction now waits for the state it is about to assert: an opening
step waits for BOTH `:popover-open` and `aria-expanded="true"` - the second is
what proves the toggle task ran, which is what places the anchor - and a
closing step waits for `:popover-open` to go false. No step waits on a clock.

A mutation that breaks the datepicker still fails this file; the teeth are
proven by tests/mutate-datepicker.py, which must stay green.
"""
import os
import sys
from playwright.sync_api import sync_playwright
from harness_wait import nav_timeout

URL = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('OEM_UI_URL', 'http://192.168.1.68:4321/')
results = []

OPEN = "() => document.getElementById('dp-panel').matches(':popover-open')"
# Open AND announced: onPopoverToggle writes aria-expanded in the same task
# that calls pinPopover(), so this is the state the two checks below measure.
OPENED = (OPEN + " && document.getElementById('dp-input')"
          ".getAttribute('aria-expanded') === 'true'")
CLOSED = "() => !document.getElementById('dp-panel').matches(':popover-open')"
# ...and the close has been ANNOUNCED. The panel goes :popover-open=false
# synchronously, but the `toggle` task that writes aria-expanded="false" runs
# later; a reopen clicked inside that window races the pending close task and
# can be swallowed (MEASURED: one run in 20 at load 240 lost the reopen that
# way and every later step cascaded). Waiting for the announcement is what
# makes the next open deterministic.
SETTLED_CLOSED = (CLOSED + " && document.getElementById('dp-input')"
                  ".getAttribute('aria-expanded') === 'false'")
# The field's value and the panel's closed state are two facts, so each wait
# spells out both rather than splicing one predicate into the other.
PICKED = ("() => document.getElementById('dp-input').value === '2026-10-14'"
          " && !document.getElementById('dp-panel').matches(':popover-open')"
          " && document.getElementById('dp-input').getAttribute('aria-expanded') === 'false'")
DESELECTED = ("() => document.getElementById('dp-input').value === ''"
              " && !document.getElementById('dp-panel').matches(':popover-open')"
              " && document.getElementById('dp-input').getAttribute('aria-expanded') === 'false'")
# Paging: the grid moved AND the panel is still open. The open half matters -
# after a pick the grid already reads the NEXT month, so a title-only wait
# would pass before the click did anything.
TURNED = ("(m) => document.getElementById('dp-panel').matches(':popover-open')"
          " && document.querySelector('#dp-panel [data-cm-cal-title]').textContent === m")


def check(name, ok, detail=None):
    results.append((name, bool(ok)))
    print(('ok   ' if ok else 'FAIL ') + name + ('' if ok and detail is None else f'  -> {detail}'))


def settle_anchor(page):
    """Scroll the target into view and wait until the panel stops moving.

    The panel is `position: fixed` and re-anchors to its trigger on every
    scroll, so a scroll that lands BETWEEN pointerdown and pointerup moves the
    day out from under the pointer; the click then fires on the tbody instead
    of the button and the pick is silently lost (MEASURED: 19 of 20 picks lost
    that way, click target TBODY). Playwright's own click scrolls the target
    into view, which is exactly that scroll. So scroll first, wait for the
    anchor to settle, and click at coordinates - no scroll inside the gesture.

    The wait is on POSITIONS, not on a clock: two consecutive frames with the
    panel in the same place.
    """
    page.eval_on_selector(
        '.cm-datepicker, #dp-panel',
        "el => el.scrollIntoView({block: 'nearest'})")
    page.wait_for_function("""() => {
        const pan = document.getElementById('dp-panel');
        if (!pan || !pan.matches(':popover-open')) return true;
        const a = pan.getBoundingClientRect();
        return new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => {
            const b = pan.getBoundingClientRect();
            res(Math.abs(a.top - b.top) < 0.5 && Math.abs(a.left - b.left) < 0.5);
        })));
    }""", timeout=nav_timeout())


def press(page, target, opened, why, arg=None):
    """Click, then wait for the state the click is supposed to produce.

    The wait comes AFTER the gesture: a wait armed before the click can time
    out first under load, and the click that follows then toggles a panel the
    wait already gave up on.

    The click is BOUNDED and non-fatal. A click Playwright cannot land (the
    node it names was re-rendered away, or the panel it lives in closed) waits
    its full 30s default and then raises - which used to abort the run and hide
    every later assertion. Here it becomes a FAIL line and the next step still
    runs, so one broken interaction cannot erase the rest of the report.
    """
    try:
        settle_anchor(page)
        box = page.eval_on_selector(
            target,
            "el => { const r = el.getBoundingClientRect();"
            " return {x: r.left + r.width / 2, y: r.top + r.height / 2}; }")
        page.mouse.click(box['x'], box['y'])
    except Exception as e:
        check(f'{why} (the click never landed)', False, str(e).splitlines()[0])
        return page
    return settle(page, opened, why, arg)


def settle(page, expr, why, arg=None):
    """Wait for `expr` before the step that measures it, and say so if it never comes.

    A timeout is its own FAIL line rather than a traceback, so the log still
    names the assertion that could not be evaluated.
    """
    try:
        page.wait_for_function(expr, arg=arg, timeout=nav_timeout())
    except Exception as e:
        check(f'{why} (the state never arrived)', False, str(e).splitlines()[0])
    return page


with sync_playwright() as pw:
    browser = pw.webkit.launch()
    page = browser.new_page(viewport={'width': 1280, 'height': 900})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL, wait_until='networkidle', timeout=nav_timeout())
    # Boot is a PRECONDITION, not an assertion: on this host a load spike can
    # push the runtime's boot past any ceiling (tests/harness_wait.py), and a
    # traceback here used to abort the run and erase all 17 real checks. It is
    # reported as its own FAIL line and the run continues, so a boot timeout
    # costs one line instead of the whole report.
    booted = True
    try:
        page.wait_for_function("() => document.documentElement.classList.contains('cm-js')",
                               timeout=nav_timeout())
    except Exception as e:
        booted = False
        check('the runtime booted (cm-js)', False, str(e).splitlines()[0])
    page.add_style_tag(content='html { scroll-behavior: auto !important; }')

    # ------------------------------------------------ specimen shape ----
    shape = page.evaluate("""() => {
        const wrap = document.querySelector('.cm-datepicker');
        const input = document.querySelector('#dp-input');
        const panel = document.getElementById('dp-panel');
        const cal = panel && panel.querySelector('[data-cm-cal]');
        return {
            wrap: !!wrap,
            readonly: input ? input.readOnly : null,
            haspopup: input ? input.getAttribute('aria-haspopup') : null,
            target: input ? input.getAttribute('popovertarget') : null,
            panelPopover: panel ? panel.hasAttribute('popover') : null,
            frame: panel ? panel.classList.contains('cm-popover') : null,
            mode: cal ? cal.getAttribute('data-cm-cal-mode') : null,
            preValue: input ? input.value : null
        };
    }""")
    check('the specimen is a field, a caret, and a [popover] panel in the popover frame',
          shape['wrap'] and shape['readonly'] and shape['haspopup'] == 'dialog'
          and shape['target'] == 'dp-panel' and shape['panelPopover'] and shape['frame']
          and shape['mode'] == 'single' and shape['preValue'] == '', shape)

    # ------------------------------------------------ the FIELD opens ----
    press(page, '#dp-input', OPENED, 'pressing the FIELD opens the panel')
    a = page.evaluate("""() => {
        const open = document.getElementById('dp-panel').matches(':popover-open');
        const pan = document.getElementById('dp-panel').getBoundingClientRect();
        const inp = document.getElementById('dp-input').getBoundingClientRect();
        return {
            open,
            aboveGap: Math.round(pan.bottom - inp.top),
            belowGap: Math.round(pan.top - inp.bottom),
            right: Math.round(pan.right),
            left: Math.round(pan.left),
            vw: innerWidth,
            expanded: document.getElementById('dp-input').getAttribute('aria-expanded')
        };
    }""")
    check('pressing the FIELD opens the panel (the UA only invokes from activatable elements)',
          a['open'], a)
    # Adjacency: a 4px seam on whichever side fits, and inside the viewport.
    # The two sides are NOT interchangeable: `aboveGap` is NEGATIVE when the
    # panel sits above the field, and a predicate that ORs a one-sided
    # tolerance (`abs(above + 4) <= 2 or abs(below - 4) <= 2`) is satisfied by
    # ANY panel above the field at all - a 40px-offset mutant survived exactly
    # that way. Name the side, then demand the seam on it: below the field the
    # seam is `belowGap`, above it the seam is `aboveGap` (which is negative).
    above = a['aboveGap'] < 0
    seam = abs(a['aboveGap'] + 4) <= 2 if above else abs(a['belowGap'] - 4) <= 2
    check('the panel anchors to the field (a 4px seam on whichever side fits)',
          seam and 8 <= a['left'] and a['right'] <= a['vw'] - 8, a)
    check('the trigger reports aria-expanded while the panel is open',
          a['expanded'] == 'true', a)

    # ------------------------------------------------ light dismiss -----
    page.mouse.click(60, 300)
    settle(page, SETTLED_CLOSED, 'a press OUTSIDE closes the panel')
    closed = page.evaluate("() => document.getElementById('dp-panel').matches(':popover-open')")
    check('a press OUTSIDE closes the panel (the auto popover owns light dismiss)',
          not closed, {'open': closed})

    # ------------------------------------------------ the CARET opens ---
    press(page, '#dp-input + .cm-icon-btn', OPENED, 'the caret button opens the panel')
    check('the caret button opens the same panel (declarative popovertarget)',
          page.evaluate("() => document.getElementById('dp-panel').matches(':popover-open')"))

    # ------------------------------------------------ pick --------------
    press(page, '#dp-panel .cm-cal__day[data-cm-day="2026-10-14"]', PICKED,
          'a pick writes the day and closes the panel')
    pick = page.evaluate("""() => ({
        val: document.getElementById('dp-input').value,
        open: document.getElementById('dp-panel').matches(':popover-open'),
        active: document.activeElement ? document.activeElement.className : null
    })
""")
    check('a pick writes the ISO day into the input', pick['val'] == '2026-10-14', pick)
    check('and a completed pick closes the panel', not pick['open'], pick)
    check('focus returns to the invoker, not to <body>', 'cm-icon-btn' in (pick['active'] or '')
          or pick['active'] == 'cm-input', pick)

    # ------------------------------------------------ persistence -------
    press(page, '#dp-input + .cm-icon-btn', OPENED, 'the panel reopens on the picked day')
    persisted = page.evaluate("""() => {
        const cal = document.querySelector('#dp-panel [data-cm-cal]');
        const cell = cal.querySelector('[aria-selected="true"] > .cm-cal__day');
        return {
            open: document.getElementById('dp-panel').matches(':popover-open'),
            sel: cal.getAttribute('data-cm-cal-selected'),
            cell: cell ? cell.getAttribute('data-cm-day') : null
        };
    }""")
    check('the reopened panel still shows the picked day',
          persisted['open'] and persisted['sel'] == '2026-10-14'
          and persisted['cell'] == '2026-10-14', persisted)

    # ------------------------------------------------ month nav ---------
    press(page, '#dp-panel [data-cm-cal-next]', TURNED, 'paging the month moves the grid',
          'november 2026')
    nav = page.evaluate("""() => ({
        open: document.getElementById('dp-panel').matches(':popover-open'),
        title: document.querySelector('#dp-panel [data-cm-cal-title]').textContent
    })
""")
    check('paging the month keeps the panel open (navigation is not a choice)',
          nav['open'] and nav['title'] == 'november 2026', nav)
    press(page, '#dp-panel [data-cm-cal-prev]', TURNED, 'paging back restores the month',
          'october 2026')

    # ------------------------------------------------ deselect ----------
    press(page, '#dp-panel .cm-cal__day[data-cm-day="2026-10-14"]', DESELECTED,
          're-picking the selected day clears the field')
    deselect = page.evaluate("""() => ({
        val: document.getElementById('dp-input').value,
        open: document.getElementById('dp-panel').matches(':popover-open')
    })
""")
    check('re-picking the selected day clears the input (the value is read back, not rewritten)',
          deselect['val'] == '' and not deselect['open'], deselect)

    # ------------------------------------------------ Escape ------------
    press(page, '#dp-input', OPENED, 'the field reopens the panel')
    page.keyboard.press('Escape')
    settle(page, SETTLED_CLOSED, 'Escape closes the panel')
    esc = page.evaluate("() => document.getElementById('dp-panel').matches(':popover-open')")
    check('Escape closes the panel', not esc, {'open': esc})

    # ------------------------------------------------ scroll area -------
    sa = page.evaluate("""() => {
        const box = document.querySelector('.cm-scrollarea');
        if (!box) return null;
        const s = getComputedStyle(box);
        box.scrollTop = 60;
        const st = box.scrollTop;
        box.scrollTop = 0;
        return {
            overflowY: s.overflowY,
            maxH: s.maxHeight,
            scroll: box.scrollHeight > box.clientHeight + 4,
            scrolled: st >= 59,
            contain: s.overscrollBehaviorY
        };
    }""")
    check('the scrollarea is a real scrollport (capped, overflow-y auto, scrolls its own content)',
          sa and sa['overflowY'] == 'auto' and sa['scroll'] and sa['scrolled']
          and sa['maxH'] == '224px' and sa['contain'] == 'contain', sa)

    # ------------------------------------------------ 320px -------------
    tiny = browser.new_page(viewport={'width': 320, 'height': 667})
    tiny.goto(URL, wait_until='networkidle', timeout=nav_timeout())
    try:
        tiny.wait_for_function("() => document.documentElement.classList.contains('cm-js')",
                               timeout=nav_timeout())
    except Exception:
        # Same precondition rule as the desktop page: a load spike past the
        # boot ceiling is reported by the checks that follow (they wait on
        # the panel), not raised as a traceback that erases them.
        pass
    tiny.add_style_tag(content='html { scroll-behavior: auto !important; }')
    press(tiny, '#dp-input', OPENED, 'the field opens the panel at 320px')
    t = tiny.evaluate("""() => {
        const pan = document.getElementById('dp-panel').getBoundingClientRect();
        return {left: Math.round(pan.left), right: Math.round(pan.right), vw: innerWidth};
    }""")
    check('the panel stays inside a 320px viewport', 8 <= t['left'] and t['right'] <= t['vw'] - 8, t)
    tiny.keyboard.press('Escape')
    settle(tiny, SETTLED_CLOSED, 'Escape closes the panel at 320px')
    t2 = tiny.evaluate("""() => {
        const box = document.querySelector('.cm-scrollarea');
        box.scrollTop = 40;
        return {scrolled: box.scrollTop >= 39};
    }""")
    check('and the scrollarea scrolls at 320px too', t2['scrolled'], t2)

    check('no page JS errors', not errors, errors[:3])
    browser.close()

failed = [n for n, ok in results if not ok]
print(f'\n{len(results) - len(failed)} passed, {len(failed)} failed')
for n in failed:
    print('FAIL ' + n)
sys.exit(1 if failed else 0)