#!/usr/bin/env python3
"""WebKit proof for the 2026-11-20 audit, lane js (runtime behaviour).

Each block drives the BUILT showcase the way a reader does - keys, wheel,
typing - and reads the result back from the DOM. Every check names the
behaviour it pins; tests/mutate-a20-js.mjs reverts each fix and expects at
least one of these (or a suite check) to fail.

  1. init() with no argument throws nothing, is idempotent, and still binds
     markup that arrives late (a binder AFTER the one that used to throw).
  2. cm-term follow stays engaged on load and on termAppend; a script or
     layout scroll does not pause it; the reader's scroll up does, the body
     stays a scroll box while paused, and scrolling to the bottom re-engages.
  3. navmenu: ArrowDown on an open word moves into its panel; the panel's
     walk reaches the nested sub-bar's words (menuitems in a group); ArrowDown
     on an open nested word steps ONCE; a spied bar carries
     data-cm-navmenu-bound.
  4. cm-quiz: letters typed into the free answer are text, not shortcuts.
  5. data table: the "no results" row shows when the filter matches nothing.
  6. search: the clear button follows the value.
  7. datepicker: opening by keyboard lands on the roving day.
  8. scroller: data-cm-scroller-bound is set.
  9. command palette: div listbox of div groups, focusable, and the active row
     is published on the listbox too.

usage: python3 tests/verify-a20-js.py [URL]   (or OEM_UI_URL=...)
"""
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness_wait import wait_boot  # noqa: E402

URL = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('OEM_UI_URL', 'http://127.0.0.1:4321/')
if not URL.endswith('/'):
    URL += '/'
# Set by tests/mutate-a20-js.mjs: the text served in place of the built
# runtime chunk, so a runtime mutant is measured without rebuilding.
JS_OVERRIDE = os.environ.get('A20_JS_OVERRIDE_FILE')

passed = 0
failed = []


def check(name, ok, detail=None):
    global passed
    if ok:
        passed += 1
        print('  ok  ' + name)
    else:
        failed.append(name)
        print('FAIL  ' + name + ('\n        ' + repr(detail)[:400] if detail is not None else ''))


# Capture-phase on document: cm-term:follow does not bubble, but a capture
# listener on an ancestor still sees it.
EVENTS = r"""(() => {
  window.__a20 = { follow: [] };
  document.addEventListener('cm-term:follow', (e) => {
    window.__a20.follow.push({ following: e.detail && e.detail.following, t: Math.round(performance.now()) });
  }, true);
})();"""


def open_page(ctx, path, errors):
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(path + ': ' + str(e)[:200]))
    page.goto(URL + path, wait_until='load', timeout=120000)
    ok, _ = wait_boot(page)
    check('boot: the runtime is up on /' + path, ok)
    theme = page.evaluate("() => document.documentElement.getAttribute('data-theme')")
    check('theme: /%s renders dark (no data-theme)' % path, theme is None, theme)
    return page


def run_layout(ctx, errors):
    page = open_page(ctx, 'f/layout/', errors)
    # ---- 1. init() with no argument
    r = page.evaluate("""() => {
      const out = [];
      for (let i = 0; i < 3; i++) {
        try { window.cliMono.init(); out.push('ok'); } catch (e) { out.push(String(e)); }
      }
      return out;
    }""")
    check('init() with no argument throws nothing (three calls)', r == ['ok', 'ok', 'ok'], r)
    # A binder that runs AFTER cmInitResize (where the throw used to be)
    # must reach late markup through the bare call.
    r = page.evaluate("""() => {
      const host = document.createElement('div');
      host.innerHTML = '<dialog class="cm-command" id="a20-late-cmd"><input class="cm-command__input"></dialog>'
        + '<div class="cm-scroller" data-cm-scroller id="a20-late-scroller"><div class="cm-scroller__viewport"></div></div>';
      document.body.appendChild(host);
      let err = null;
      try { window.cliMono.init(); } catch (e) { err = String(e); }
      const cmd = document.getElementById('a20-late-cmd');
      const sc = document.getElementById('a20-late-scroller');
      const res = { err, cmd: cmd.dataset.cmCmdBound || null, scroller: sc.getAttribute('data-cm-scroller-bound') };
      host.remove();
      return res;
    }""")
    check('init() with no argument binds late markup through the last binders', r['err'] is None and r['cmd'] == '1', r)
    # ---- 8. scroller guard attribute
    check('a late scroller carries data-cm-scroller-bound after init()', r['scroller'] == '1', r)

    # ---- 7. datepicker opens on the day
    page.evaluate("() => document.querySelector('.cm-datepicker').scrollIntoView({ block: 'center', behavior: 'instant' })")
    page.focus('.cm-datepicker .cm-icon-btn')
    page.keyboard.press('Enter')
    page.wait_for_function("() => document.getElementById('dp-panel').matches(':popover-open')", timeout=10000)
    page.wait_for_timeout(150)
    r = page.evaluate("""() => {
      const a = document.activeElement;
      const stop = document.querySelector('#dp-panel .cm-cal__day[tabindex="0"]');
      return { cls: a && a.className, day: a && a.getAttribute('data-cm-day'),
               label: a && a.getAttribute('aria-label'), isStop: !!stop && a === stop };
    }""")
    check('datepicker: opening by keyboard focuses the roving day, not "previous month"',
          r['isStop'] and r['day'] is not None, r)
    page.keyboard.press('ArrowRight')
    page.keyboard.press('Enter')
    page.wait_for_timeout(200)
    r = page.evaluate("""() => ({ value: document.getElementById('dp-input').value,
      open: document.getElementById('dp-panel').matches(':popover-open') })""")
    check('datepicker: ArrowRight + Enter from the opened panel picks a day and closes it',
          r['value'] != '' and r['open'] is False, r)
    # Focus now starts on a day, and the grid's own Escape (clear the
    # selection) must not swallow the popover's: Escape still closes.
    page.focus('.cm-datepicker .cm-icon-btn')
    page.keyboard.press('Enter')
    page.wait_for_function("() => document.getElementById('dp-panel').matches(':popover-open')", timeout=10000)
    page.wait_for_timeout(150)
    page.keyboard.press('Escape')
    page.wait_for_timeout(200)
    r = page.evaluate("""() => ({ open: document.getElementById('dp-panel').matches(':popover-open'),
      value: document.getElementById('dp-input').value,
      back: document.activeElement === document.querySelector('.cm-datepicker .cm-icon-btn') })""")
    check('datepicker: Escape from the focused day closes the panel and keeps the value',
          r['open'] is False and r['value'] != '', r)
    page.close()


def run_term(ctx, errors):
    page = open_page(ctx, 'f/content/', errors)
    page.evaluate("() => document.querySelector('[data-cm-term-body]').scrollIntoView({ block: 'center', behavior: 'instant' })")
    page.wait_for_timeout(2500)
    st = """() => {
      const b = document.querySelector('[data-cm-term-body]');
      const t = b.closest('.cm-term');
      const s = getComputedStyle(b);
      return {
        bound: b.getAttribute('data-cm-term-bound'),
        pressed: t.querySelector('[data-cm-follow-toggle]').getAttribute('aria-pressed'),
        status: (t.querySelector('.cm-term__status') || {}).textContent,
        following: b.classList.contains('cm-term__body--following'),
        gap: Math.round(b.scrollHeight - b.scrollTop - b.clientHeight),
        overflowY: s.overflowY, maxH: s.maxHeight,
        paused: window.__a20.follow.filter(e => e.following === false).length,
        events: window.__a20.follow.slice(),
      };
    }"""
    r = page.evaluate(st)
    check('term: the body carries data-cm-term-bound', r['bound'] == '1', r)
    check('term: after load with no input, follow is still on (aria-pressed=true)',
          r['pressed'] == 'true' and r['following'], r)
    check('term: no "Follow paused" was announced or dispatched on load',
          r['paused'] == 0 and 'paused' not in (r['status'] or '').lower(), r)
    # Fill well past the 25rem box so there is history to scroll back to.
    for i in range(6):
        page.evaluate("(i) => { for (let k = 0; k < 8; k++) window.cliMono.termAppend('[INFO] a20 line ' + i + '.' + k, 'info'); }", i)
        page.wait_for_timeout(80)
    page.wait_for_timeout(600)
    r = page.evaluate(st)
    check('term: termAppend while following stays following, at the tail',
          r['pressed'] == 'true' and r['paused'] == 0 and r['gap'] < 4, r)
    # A scroll the reader did not make - app code, a layout clamp - is not
    # "scrolled up".
    page.evaluate("() => { document.querySelector('[data-cm-term-body]').scrollTop = 0; }")
    page.wait_for_timeout(400)
    r = page.evaluate(st)
    check('term: a script scroll away from the tail does not pause follow',
          r['pressed'] == 'true' and r['paused'] == 0, r)
    check('term: ...and follow puts the body back at the tail', r['gap'] < 4, r)
    # The reader's own scroll up.
    box = page.evaluate("""() => { const r = document.querySelector('[data-cm-term-body]').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }""")
    page.mouse.move(box['x'], box['y'])
    page.mouse.wheel(0, -400)
    page.wait_for_timeout(600)
    r = page.evaluate(st)
    check('term: the reader scrolling up pauses follow', r['pressed'] == 'false' and r['paused'] >= 1, r)
    check('term: the paused status is announced', 'paused' in (r['status'] or '').lower(), r)
    check('term: the paused body is still a scroll box',
          r['overflowY'] in ('auto', 'scroll') and r['maxH'] != 'none' and r['gap'] > 4, r)
    page.evaluate("() => window.cliMono.termAppend('[INFO] while paused', 'info')")
    page.wait_for_timeout(200)
    r2 = page.evaluate(st)
    check('term: an append while paused does not yank the reader to the tail', r2['gap'] > 4, r2)
    page.mouse.move(box['x'], box['y'])
    for _ in range(6):
        page.mouse.wheel(0, 2000)
        page.wait_for_timeout(120)
    page.wait_for_timeout(600)
    r = page.evaluate(st)
    check('term: scrolling back to the bottom re-engages follow',
          r['pressed'] == 'true' and r['following'] and 'following' in (r['status'] or '').lower(), r)
    page.close()


def run_navmenu(ctx, errors):
    page = open_page(ctx, 'f/composed/', errors)
    # The per-bar binding is the section spy (keys are delegated at the
    # document), so the guard marks a bar whose spy bound - one whose links
    # point at sections on this page.
    r = page.evaluate("""() => [...document.querySelectorAll('[data-cm-navmenu]')].map(b => b.getAttribute('data-cm-navmenu-bound'))""")
    check('navmenu: a spied bar carries data-cm-navmenu-bound', r.count('1') >= 1, r)
    r2 = page.evaluate("""() => { window.cliMono.init(); return [...document.querySelectorAll('[data-cm-navmenu]')].map(b => b.getAttribute('data-cm-navmenu-bound')); }""")
    check('navmenu: a second init() leaves the guard as it was', r2 == r, [r, r2])
    # ---- structure: a role=menu panel owns only items and groups of items
    r = page.evaluate("""() => {
      const panel = document.getElementById('nav-product');
      const bad = [];
      const walk = (el) => {
        for (const c of el.children) {
          if (c.tagName === 'TEMPLATE') continue;
          const role = c.getAttribute('role');
          if (role && /^menuitem/.test(role)) continue;
          if (role === 'group') { walk(c); continue; }
          if (c.hasAttribute('popover')) continue;      // a separate menu of its own
          if (role === 'navigation' || role === 'menu' || role === 'listbox') { bad.push(c.tagName + '/' + role); continue; }
          if (c.matches('a[href], button')) { bad.push(c.tagName + ' (no menuitem role) ' + c.textContent.trim()); continue; }
          walk(c);
        }
      };
      walk(panel);
      const sub = panel.querySelector('[data-cm-navmenu-sub]');
      return { role: panel.getAttribute('role'), bad,
               subRole: sub && sub.getAttribute('role'),
               subWords: sub ? [...sub.querySelectorAll(':scope > .cm-navmenu__trigger')].map(t => t.getAttribute('role')) : [] };
    }""")
    check('navmenu: the role=menu panel owns only menuitems and groups (no nested navigation)',
          r['role'] == 'menu' and not r['bad'] and r['subRole'] == 'group', r)
    check('navmenu: the nested sub-bar words are menuitems',
          len(r['subWords']) >= 2 and all(x == 'menuitem' for x in r['subWords']), r)
    # ---- ArrowDown on an open word moves INTO the panel
    page.evaluate("() => document.querySelector('[popovertarget=\"nav-product\"]').scrollIntoView({ block: 'center', behavior: 'instant' })")
    page.focus('[popovertarget="nav-product"]')
    page.keyboard.press('Enter')
    page.wait_for_function("() => document.getElementById('nav-product').matches(':popover-open')", timeout=10000)
    page.wait_for_timeout(150)
    page.keyboard.press('ArrowDown')
    page.wait_for_timeout(100)
    label = """() => { const a = document.activeElement; if (!a) return null;
      const l = a.querySelector('.cm-navmenu__label'); return (l ? l.textContent : a.textContent).trim().replace(/\\s+/g, ' '); }"""
    first = page.evaluate(label)
    inside = page.evaluate("() => document.getElementById('nav-product').contains(document.activeElement)")
    check('navmenu: ArrowDown on an open word moves focus into its panel', inside and first == 'foundations', first)
    seq = []
    for _ in range(5):
        page.keyboard.press('ArrowDown')
        page.wait_for_timeout(60)
        seq.append(page.evaluate(label))
    check('navmenu: the panel walk reaches the nested sub-bar words and wraps',
          seq == ['utilities', 'conversation', 'deep dive', 'guides', 'foundations'], seq)
    # ---- one press, one step: an open nested word is walked by the panel
    page.focus('[data-cm-navmenu-content="#nav-sub-tpl-depth"]')
    page.keyboard.press('Enter')
    page.wait_for_function("() => document.getElementById('nav-sub-viewport').matches(':popover-open')", timeout=10000)
    page.wait_for_timeout(150)
    page.keyboard.press('ArrowDown')
    page.wait_for_timeout(100)
    r = page.evaluate(label)
    check('navmenu: ArrowDown on an open nested word steps once, to the next word', r == 'guides', r)
    page.keyboard.press('Escape')
    page.keyboard.press('Escape')
    # ---- scroller guard on the shipped specimen
    r = page.evaluate("() => [...document.querySelectorAll('[data-cm-scroller]')].map(f => f.getAttribute('data-cm-scroller-bound'))")
    check('scroller: every shipped frame carries data-cm-scroller-bound', len(r) >= 1 and all(x == '1' for x in r), r)
    page.close()


def run_reference(ctx, errors):
    page = open_page(ctx, 'f/reference/', errors)
    # ---- 4. quiz: typing is text
    q = page.locator('[data-cm-quiz] input[name="direction_other"]')
    q.scroll_into_view_if_needed()
    q.click()
    page.keyboard.type('bd')
    r = page.evaluate("""() => { const f = document.querySelector('[data-cm-quiz]');
      return { bound: f.getAttribute('data-cm-quiz-bound'),
               typed: f.querySelector('input[name="direction_other"]').value,
               checked: [...f.querySelectorAll('.cm-quiz__item:not([hidden]) input[type=radio]:checked')].map(i => i.value) }; }""")
    check('quiz: the form carries data-cm-quiz-bound', r['bound'] == '1', r)
    check('quiz: typing "bd" in the free answer checks no choice', r['typed'] == 'bd' and r['checked'] == [], r)
    # control: the shortcuts are still live outside a text field
    page.evaluate("""() => document.querySelector('[data-cm-quiz] .cm-quiz__item:not([hidden]) input[type=radio]').focus()""")
    page.keyboard.press('b')
    r = page.evaluate("""() => [...document.querySelectorAll('[data-cm-quiz] .cm-quiz__item:not([hidden]) .cm-quiz__choice')]
      .filter(l => l.querySelector('input').checked).map(l => l.getAttribute('data-shortcut'))""")
    check('quiz: control - a letter on a choice still picks by shortcut', r == ['b'], r)

    # ---- 6. search clear follows the value
    shown = """(id) => { const b = document.getElementById(id).closest('.cm-search').querySelector('.cm-search__clear');
      return b ? { exists: true, hidden: b.hidden, display: getComputedStyle(b).display } : { exists: false }; }"""
    r = page.evaluate(shown, 'q-empty')
    check('search: an empty field shows no clear button', r['exists'] and r['display'] == 'none', r)
    page.locator('#q-empty').scroll_into_view_if_needed()
    page.click('#q-empty')
    page.keyboard.type('abc')
    r = page.evaluate(shown, 'q-empty')
    check('search: typing into an empty field shows the clear button', r['exists'] and r['display'] != 'none', r)
    page.click('#q-empty ~ .cm-search__clear')
    page.wait_for_timeout(100)
    r = page.evaluate(shown, 'q-empty')
    v = page.evaluate("() => document.getElementById('q-empty').value")
    check('search: clearing empties the field and hides the button again', v == '' and r['display'] == 'none', [v, r])
    r = page.evaluate(shown, 'q-filled')
    check('search: a field rendered with a value shows its clear button', r['display'] != 'none', r)
    page.click('#q-filled')
    page.keyboard.press('Control+a')
    page.keyboard.press('Backspace')
    r = page.evaluate(shown, 'q-filled')
    check('search: deleting the value by hand hides the button', r['display'] == 'none', r)
    page.close()


def run_tables(ctx, errors):
    page = open_page(ctx, 'f/tables/', errors)
    page.locator('#data-table [data-cm-filter]').first.scroll_into_view_if_needed()
    page.fill('#data-table [data-cm-filter]', 'zzzz-no-such-row')
    page.wait_for_timeout(150)
    vis = """() => { const e = document.querySelector('#data-table [data-cm-empty]');
      return { hidden: e.hidden, display: getComputedStyle(e).display, h: Math.round(e.getBoundingClientRect().height) }; }"""
    r = page.evaluate(vis)
    check('data table: a filter that matches nothing shows the "no results" row',
          r['hidden'] is False and r['display'] != 'none' and r['h'] > 0, r)
    page.fill('#data-table [data-cm-filter]', '')
    page.wait_for_timeout(150)
    r = page.evaluate(vis)
    check('data table: clearing the filter hides it again', r['display'] == 'none', r)
    page.close()


def run_panels(ctx, errors):
    page = open_page(ctx, 'f/panels/', errors)
    r = page.evaluate("""() => {
      const l = document.getElementById('cmd-list');
      const groups = [...l.children];
      return { tag: l.tagName, role: l.getAttribute('role'), tab: l.getAttribute('tabindex'),
               li: l.querySelectorAll('li').length,
               groups: groups.map(g => ({ tag: g.tagName, role: g.getAttribute('role'),
                 name: (document.getElementById(g.getAttribute('aria-labelledby') || '') || {}).textContent || null,
                 opts: [...g.children].filter(c => c.getAttribute('role') === 'option').length })) };
    }""")
    check('palette: the listbox is a focusable div of div[role=group]s, no li',
          r['tag'] == 'DIV' and r['role'] == 'listbox' and r['tab'] == '0' and r['li'] == 0
          and all(g['tag'] == 'DIV' and g['role'] == 'group' and g['opts'] > 0 for g in r['groups']), r)
    check('palette: each group is named by its visible heading',
          len(r['groups']) >= 2 and all(g['name'] for g in r['groups']), r)
    page.click('button[data-cm-open="cmd-demo"]')
    page.wait_for_function("() => document.getElementById('cmd-demo').open", timeout=10000)
    page.keyboard.press('ArrowDown')
    ad = """() => ({ input: document.querySelector('#cmd-demo .cm-command__input').getAttribute('aria-activedescendant'),
      list: document.getElementById('cmd-list').getAttribute('aria-activedescendant'),
      active: (document.querySelector('#cmd-demo .cm-command__item.is-active') || {}).id,
      focus: document.activeElement && (document.activeElement.id || document.activeElement.className) })"""
    r = page.evaluate(ad)
    check('palette: ArrowDown in the input moves the active row (published on input and list)',
          r['active'] == 'cmd-theme' and r['input'] == 'cmd-theme' and r['list'] == 'cmd-theme', r)
    page.keyboard.press('Tab')
    page.wait_for_timeout(50)
    page.keyboard.press('ArrowDown')
    r = page.evaluate(ad)
    check('palette: the list takes focus and its arrows still move the active row',
          r['focus'] == 'cmd-list' and r['active'] == 'cmd-docs' and r['list'] == 'cmd-docs', r)
    page.keyboard.press('Enter')
    page.wait_for_timeout(150)
    r = page.evaluate("() => document.getElementById('cmd-demo').open")
    check('palette: Enter on the focused list runs the row and closes', r is False, r)
    page.close()


def main():
    errors = []
    with sync_playwright() as p:
        browser = p.webkit.launch()
        ctx = browser.new_context(viewport={'width': 1280, 'height': 900})
        ctx.add_init_script("localStorage.setItem('cm-theme', 'dark');")
        ctx.add_init_script(EVENTS)
        if JS_OVERRIDE:
            body = open(JS_OVERRIDE).read()
            ctx.route('**/_astro/cli-mono.*.js',
                      lambda route: route.fulfill(body=body, content_type='text/javascript'))
        for fn in (run_layout, run_term, run_navmenu, run_reference, run_tables, run_panels):
            try:
                fn(ctx, errors)
            except Exception as e:  # a crash in one block is a failure, not a stop
                check('%s ran to the end' % fn.__name__, False, str(e)[:300])
        check('no page errors', not errors, errors[:3])
        browser.close()
    print('%d passed, %d failed' % (passed, len(failed)))
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
