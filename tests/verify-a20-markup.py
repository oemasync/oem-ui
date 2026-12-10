#!/usr/bin/env python3
"""Audit 2026-11-20, lane markup: the semantics fixes, measured in WebKit.

tests/run.mjs proves the markup is WRITTEN right. This proves a browser and
an accessibility engine READ it right, in both themes:

  - axe-core, scoped to each fixed section, reports 0 violations of the
    rule the audit found there (aria-required-children/parent,
    nested-interactive, label, listitem, definition-list/dlitem,
    label-content-name-mismatch, scrollable-region-focusable, landmark
    rules).
  - behaviour a rule engine cannot see: the guide takes focus and the
    arrow keys pan it; the disclosure action sits on the summary row, does
    not overlap the title, and clicking it does not toggle the panel; the
    whole kv row is the link's hit area; the follow log has no blank rows;
    no two tabs share an id.

axe comes from env OEM_UI_AXE (a path to axe.min.js), else
node_modules/axe-core/axe.min.js. When neither exists the axe checks are
SKIPPED with a printed SKIP line and the behaviour checks still run.

Usage: verify-a20-markup.py [URL]   (or OEM_UI_URL)
"""
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness_wait import boot_timeout  # noqa: E402

BASE = (sys.argv[1] if len(sys.argv) > 1 else os.environ.get('OEM_UI_URL', 'http://127.0.0.1:4321/')).rstrip('/') + '/'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AXE = os.environ.get('OEM_UI_AXE') or os.path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js')
HAVE_AXE = os.path.isfile(AXE)

passed = 0
fails = []


def check(name, ok, detail=''):
    global passed
    print(('ok    ' if ok else 'FAIL  ') + name + ('' if ok else '  :: ' + str(detail)))
    if ok:
        passed += 1
    else:
        fails.append(name)


# family page, the CSS scope axe runs in, the rules that must report 0
AXE_CASES = [
    ('content', '#guide', ['aria-required-children', 'aria-required-parent', 'scrollable-region-focusable']),
    ('panels', '#choice', ['nested-interactive']),
    ('tables', '#switch', ['label']),
    ('layout', '#layout', ['definition-list', 'dlitem']),
    ('layout', '#scrollarea', ['scrollable-region-focusable']),
    ('layout', '#utilities', ['scrollable-region-focusable']),
    ('composed', '#dropzone', ['label-content-name-mismatch']),
    ('foundation', '.cm-header__brand', ['label-content-name-mismatch']),
    ('composed', '#msglist', ['label-content-name-mismatch', 'scrollable-region-focusable']),
    ('surfaces', '#badge', ['label-content-name-mismatch']),
    ('foundation', '#crumbs', ['aria-required-parent', 'listitem']),
    ('foundation', '#sidebar', ['landmark-main-is-top-level', 'landmark-no-duplicate-main']),
    ('panels', '#keys-pages-people', ['landmark-unique']),
    ('content', '#term', ['scrollable-region-focusable']),
    ('prose', '#prose pre', ['scrollable-region-focusable']),
    ('reference', '#readme', ['scrollable-region-focusable']),
]
# page-level rules: one <main>, and no h1 -> h3 jump into the first section
PAGE_RULES = ['landmark-no-duplicate-main', 'landmark-main-is-top-level', 'heading-order']

AXE_RUN = r"""async ([scope, rules]) => {
  const ctx = scope ? { include: [[scope]] } : document;
  const r = await axe.run(ctx, { runOnly: { type: 'rule', values: rules }, resultTypes: ['violations'] });
  return r.violations.map(v => v.id + ' x' + v.nodes.length + ' ' + v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | '));
}"""


def open_page(ctx, fam, width):
    page = ctx.new_page()
    page.set_viewport_size({'width': width, 'height': 900})
    page.goto(BASE + f'f/{fam}/', wait_until='load', timeout=120000)
    page.wait_for_function('() => !!window.cliMono', timeout=boot_timeout())
    return page


def theme_ok(page, theme):
    light = page.evaluate("() => document.documentElement.getAttribute('data-theme')") == 'light'
    return light if theme == 'light' else not light


def run_theme(browser, theme):
    ctx = browser.new_context()
    ctx.add_init_script(f"localStorage.setItem('cm-theme', '{theme}')")
    pages = {}

    def get(fam, width=1280):
        key = (fam, width)
        if key not in pages:
            p = open_page(ctx, fam, width)
            check(f'[{theme}] {fam}@{width}: the theme applied before measuring', theme_ok(p, theme))
            if HAVE_AXE:
                p.add_script_tag(path=AXE)
            pages[key] = p
        return pages[key]

    if HAVE_AXE:
        for fam, scope, rules in AXE_CASES:
            for width in (1280, 390):
                page = get(fam, width)
                if not page.query_selector(scope):
                    check(f'[{theme}] {fam}@{width} {scope}: the section exists', False, 'missing')
                    continue
                v = page.evaluate(AXE_RUN, [scope, rules])
                check(f'[{theme}] {fam}@{width} {scope}: axe {",".join(rules)} = 0', not v, v)
        for fam in ('foundation', 'layout', 'content', 'tables', 'composed', 'reference'):
            v = get(fam).evaluate(AXE_RUN, [None, PAGE_RULES])
            check(f'[{theme}] {fam}: axe page rules {",".join(PAGE_RULES)} = 0', not v, v)

    # ---- guide: one tab stop, and the arrow keys pan it
    page = get('content')
    g = page.evaluate("""() => { const g = document.querySelector('#guide .cm-guide');
        g.scrollLeft = 0; g.focus(); return { focused: document.activeElement === g,
        overflow: g.scrollWidth > g.clientWidth, role: g.getAttribute('role'),
        rows: g.querySelectorAll(':scope > [role=row]').length,
        rowDisplay: getComputedStyle(g.querySelector('.cm-guide__row')).display }; }""")
    check(f'[{theme}] guide is focusable and is a table of {g["rows"]} rows', g['focused'] and g['role'] == 'table' and g['rows'] == 4, g)
    check(f'[{theme}] guide rows are display: contents (cells stay in the one grid)', g['rowDisplay'] == 'contents', g)
    lines = page.evaluate("""() => { const g = document.querySelector('#guide .cm-guide');
        const cells = [...g.querySelectorAll('.cm-guide__program')].map(c => c.getBoundingClientRect());
        const labels = [...g.querySelectorAll('.cm-guide__channel-label')].map(c => c.getBoundingClientRect());
        return { cellsTop: cells.map(c => Math.round(c.top)), labelsTop: labels.map(c => Math.round(c.top)) }; }""")
    rows_ok = all(any(abs(t - l) <= 1 for l in lines['labelsTop']) for t in lines['cellsTop'])
    check(f'[{theme}] every programme shares a line with a channel label (the row wrapper broke no grid row)', rows_ok, lines)
    # Four hours fit a desktop column, so the specimen does not overflow on
    # its own; a consumer's 24-hour guide does. Narrow the box (still the
    # grid layout, the breakpoint is the viewport's) so there is a pan to
    # make, then drive the real keys.
    pan = page.evaluate("() => { const g = document.querySelector('#guide .cm-guide'); g.style.maxWidth = '20rem'; g.scrollLeft = 0; g.scrollIntoView({block: 'center', behavior: 'instant'}); g.focus(); return [g.scrollWidth, g.clientWidth, document.activeElement === g]; }")
    # The fixed 600ms wait below raced the press under load: the two keyboard
    # presses alone took 788ms of wall clock in the probe (scrollLeft reached
    # its final 92 only ~130ms after they landed), so the read could still see
    # 0 while nothing was wrong. Poll until the pan lands, bounded - a guide
    # that never pans still fails, just after the full timeout.
    page.wait_for_function("() => document.activeElement === document.querySelector('#guide .cm-guide')", timeout=5000)
    page.keyboard.press('ArrowRight')
    page.keyboard.press('ArrowRight')
    sl = 0
    try:
        page.wait_for_function("() => document.querySelector('#guide .cm-guide').scrollLeft > 0", timeout=5000)
        sl = page.evaluate("() => document.querySelector('#guide .cm-guide').scrollLeft")
    except Exception:
        sl = page.evaluate("() => document.querySelector('#guide .cm-guide').scrollLeft")
    page.evaluate("() => { const g = document.querySelector('#guide .cm-guide'); g.style.maxWidth = ''; g.scrollLeft = 0; }")
    check(f'[{theme}] ArrowRight on the focused guide pans it (scrollLeft {sl}, box {pan})', pan[0] > pan[1] and pan[2] and sl > 0, [sl, pan])
    now = page.evaluate("""() => [...document.querySelectorAll('#guide .cm-guide__program--now')].map(n => [n.getAttribute('aria-current'), n.textContent.trim()])""")
    check(f'[{theme}] the programmes on air say "on now" and carry aria-current=time', now and all(a == 'time' and t.endswith('on now') for a, t in now), now)

    # ---- disclosure action: outside the summary, on its row, inert to the toggle
    for width in (1280, 390):
        page = get('panels', width)
        d = page.evaluate("""() => { const w = document.querySelector('#choice .cm-disclosure-wrap');
            w.scrollIntoView({ block: 'center', behavior: 'instant' });
            const det = w.querySelector('details'), s = det.querySelector('summary'),
                  b = w.querySelector(':scope > .cm-disclosure__action'), t = s.querySelector('.cm-disclosure__title'),
                  chip = s.querySelector('.cm-chip');
            const R = e => e.getBoundingClientRect();
            const rb = R(b), rs = R(s), rt = R(t), rc = R(chip);
            const inSummary = !!s.querySelector('button');
            const before = det.open; b.click(); const after = det.open;
            const hit = document.elementFromPoint(rb.left + rb.width / 2, rb.top + rb.height / 2);
            return { inSummary, before, after, hitIsButton: hit === b || b.contains(hit),
              withinRow: rb.top >= rs.top - 0.5 && rb.bottom <= rs.bottom + 0.5 && rb.right <= rs.right + 0.5,
              centred: Math.abs((rb.top + rb.bottom) / 2 - (rt.top + rt.bottom) / 2),
              clearOfText: Math.max(rt.right, rc.right) <= rb.left + 0.5,
              docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
              w: rb.width, h: rb.height }; }""")
        check(f'[{theme}] @{width}: no button inside the summary', not d['inSummary'], d)
        check(f'[{theme}] @{width}: clicking the action does not toggle the panel', d['before'] == d['after'], d)
        check(f'[{theme}] @{width}: the action sits on the summary row at its end, centred on the title line (off by {d["centred"]:.1f}px)',
              d['withinRow'] and d['centred'] <= 2 and d['hitIsButton'], d)
        check(f'[{theme}] @{width}: the title and chip never run under the action', d['clearOfText'], d)
        check(f'[{theme}] @{width}: the page does not scroll sideways', d['docOverflow'] <= 0, d)
        page.evaluate("() => { const s = document.querySelector('#choice .cm-disclosure-wrap summary'); const o = s.parentElement.open; s.click(); window.__discToggled = s.parentElement.open !== o; s.click(); }")
        check(f'[{theme}] @{width}: the summary still toggles the panel', page.evaluate('() => window.__discToggled'))

    # ---- kv link: valid list, whole row is the target
    page = get('layout')
    k = page.evaluate("""() => [...document.querySelectorAll('.cm-kv--link > div')].slice(0, 6).map(row => {
        const dt = row.querySelector('dt'), dd = row.querySelector('dd'), a = row.querySelector('dt > a');
        const r = row.getBoundingClientRect(); row.scrollIntoView({ block: 'center', behavior: 'instant' });
        const r2 = row.getBoundingClientRect(), t = dt.getBoundingClientRect(), v = dd.getBoundingClientRect();
        const gx = (t.right + v.left) / 2, gy = r2.top + r2.height / 2;
        const hit = document.elementFromPoint(gx, gy);
        return { h: Math.round(r.height), validParent: row.parentElement.tagName === 'DL' && !dt.closest('a'),
                 gapHit: !!hit && (hit === a || a.contains(hit)), hit: hit && hit.tagName }; })""")
    check(f'[{theme}] kv-link rows are dl > div > dt/dd with the link in the dt', k and all(r['validParent'] for r in k), k)
    check(f'[{theme}] kv-link rows reach the 44px floor', all(r['h'] >= 44 for r in k), k)
    check(f'[{theme}] the gap between term and value is the link', all(r['gapHit'] for r in k), k)

    # ---- follow log: no blank rows between the lines
    page = get('content')
    t = page.evaluate("""() => { const ls = [...document.querySelectorAll('#term [data-cm-term-body] .cm-term__line')];
        const tops = ls.map(l => l.getBoundingClientRect().top), hs = ls.map(l => l.getBoundingClientRect().height);
        const gaps = tops.slice(1).map((v, i) => v - tops[i] - hs[i]);
        const b = document.querySelector('#term [data-cm-term-body]');
        return { n: ls.length, maxGap: Math.max(...gaps), overflowY: b.scrollHeight > b.clientHeight }; }""")
    check(f'[{theme}] the follow log stacks its {t["n"]} lines with no blank rows (max gap {t["maxGap"]:.1f}px)', t['maxGap'] <= 1, t)
    check(f'[{theme}] the follow log overflows its box, so follow mode has something to follow', t['overflowY'], t)

    # ---- tabs: no shared ids on the page that renders <Tabs>
    page = get('panels')
    ids = page.evaluate("() => [...document.querySelectorAll('[role=tab]')].map(t => t.id).filter(Boolean)")
    controls = page.evaluate("() => [...document.querySelectorAll('[role=tab][aria-controls]')].every(t => { const p = document.getElementById(t.getAttribute('aria-controls')); return p && p.getAttribute('aria-labelledby') === t.id; })")
    check(f'[{theme}] {len(ids)} tabs, no shared id', len(ids) == len(set(ids)), ids)
    check(f'[{theme}] every tab controls the panel that names it back', controls)

    ctx.close()


with sync_playwright() as p:
    browser = p.webkit.launch()
    if not HAVE_AXE:
        print(f'SKIP  axe checks: no axe-core at {AXE} (set OEM_UI_AXE to axe.min.js)')
    for theme in ('dark', 'light'):
        run_theme(browser, theme)
    browser.close()

print(f'\n{passed} passed, {len(fails)} failed')
sys.exit(1 if fails else 0)
