#!/usr/bin/env python3
"""Browser harness for the model-picker studio kit component.

Drives the showcase page (OEM_UI_URL) through the keyboard path and the
click path for every action, asserts each event and its detail, that
activating a missing model emits fetch and not select, that a prevented
event leaves state unchanged, the attribute state, forced-colors
emulation, widths 1280 and 390, both themes, and every style present on
this branch. Styles and themes are read from the page itself, never
assumed: the page declares its styles, the guard writes the attribute.
"""

import os
import sys

from playwright.sync_api import sync_playwright

URL = os.environ.get("OEM_UI_URL")
if not URL:
    print("FAIL OEM_UI_URL is not set")
    sys.exit(1)

PASS = 0
FAILURES = []


def check(name, cond, extra=""):
    global PASS
    if cond:
        PASS += 1
        print(f"ok - {name}")
    else:
        FAILURES.append(name + (f" :: {extra}" if extra else ""))
        print(f"not ok - {name}" + (f" :: {extra}" if extra else ""))


def events_text(page):
    return page.locator('[data-testid="model-picker.events"]').inner_text()


def row(page, testid, model_id):
    return page.locator(f'[data-testid="{testid}"] .cm-model-picker__row[data-id="{model_id}"]')


def new_context(browser, theme=None, style=None, forced=False):
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 900},
        forced_colors="active" if forced else "none",
    )
    if theme is not None:
        ctx.add_init_script(f"try {{ localStorage.setItem('cm-theme', {theme!r}); }} catch (e) {{}}")
    if style is not None:
        ctx.add_init_script(f"try {{ localStorage.setItem('cm-style', {style!r}); }} catch (e) {{}}")
    return ctx


def open_page(ctx):
    page = ctx.new_page()
    page.goto(URL, wait_until="load")
    page.wait_for_function("() => !!window.cliMono && !!window.cliMono.studio && !!window.cliMono.studio.modelPicker")
    return page


def declared_styles(page):
    raw = page.evaluate("() => document.documentElement.getAttribute('data-cm-styles') || ''")
    return [s.strip() for s in raw.split(",") if s.strip()]


with sync_playwright() as pw:
    browser = pw.webkit.launch(headless=True)

    # ---- discover styles and themes from the page itself ----
    probe = open_page(new_context(browser))
    styles = declared_styles(probe)
    check("page declares at least one style", len(styles) >= 1, f"declared={styles}")
    check("no studio style ships on this branch yet", "studio" not in styles, f"declared={styles}")
    probe.close()

    # ============================================================
    # main behaviour pass (dark theme, default style)
    # ============================================================
    page = open_page(new_context(browser, theme="dark"))

    check("runtime bound: cliMono.studio.modelPicker exists",
          page.evaluate("() => typeof window.cliMono.studio.modelPicker === 'object'"))
    check("custom element registered",
          page.evaluate("() => !!customElements.get('cm-model-picker')"))
    check("default sections render",
          page.locator('[data-testid="model-picker"]').count() == 1
          and page.locator('[data-testid="model-picker-states"]').count() == 1
          and page.locator('[data-testid="model-picker-compact"]').count() == 1)

    root_state = page.get_attribute('[data-testid="model-picker"]', "data-state")
    check("root data-state is idle with rows", root_state == "idle", root_state or "")
    check("rows are grouped by family",
          page.locator('[data-testid="model-picker"] .cm-model-picker__group').count() == 2)
    check("current row carries aria-selected=true",
          row(page, "model-picker", "example-video-a").get_attribute("aria-selected") == "true")
    check("other rows carry aria-selected=false",
          page.locator('[data-testid="model-picker"] .cm-model-picker__row[aria-selected="false"]').count() >= 5)
    check("row data-status/data-fit present",
          row(page, "model-picker", "example-video-c").get_attribute("data-status") == "missing"
          and row(page, "model-picker", "example-video-c").get_attribute("data-fit") == "no")
    check("downloading row carries aria-busy=true",
          row(page, "model-picker", "example-video-d").get_attribute("aria-busy") == "true")
    check("downloading row has progressbar with aria-valuenow",
          row(page, "model-picker", "example-video-d")
          .locator('[data-testid="model-picker.row.progress"]').get_attribute("aria-valuenow") == "42")
    check("error row shows the reason",
          "server closed" in row(page, "model-picker", "example-video-e").inner_text())
    check("badge renders its label",
          "experimental" in row(page, "model-picker", "example-video-a").inner_text())
    check("fit words are words, not colour alone",
          "does not fit" in row(page, "model-picker", "example-video-c").inner_text()
          and "tight" in row(page, "model-picker", "example-video-b").inner_text()
          and "fits" in row(page, "model-picker", "example-video-a").inner_text())
    check("missing row offers Download, not Select",
          row(page, "model-picker", "example-video-c").locator('[data-testid="model-picker.row.download"]').count() == 1
          and row(page, "model-picker", "example-video-c").locator('[data-testid="model-picker.row.select"]').count() == 0)
    check("unknown status renders as unknown with a word",
          row(page, "model-picker-states", "state-unknown").get_attribute("data-status") == "unknown"
          and "unknown" in row(page, "model-picker-states", "state-unknown").inner_text())
    check("indeterminate download has no aria-valuenow",
          row(page, "model-picker-states", "state-downloading-unknown")
          .locator('[data-testid="model-picker-states.row.progress"]').get_attribute("aria-valuenow") is None)
    check("empty picker is data-state=empty",
          page.get_attribute('[data-testid="model-picker-empty"]', "data-state") == "empty")
    check("malformed picker is data-state=error",
          page.get_attribute('[data-testid="model-picker-error"]', "data-state") == "error")
    check("operation filter lists only serving models",
          page.locator('[data-testid="model-picker-operation"] .cm-model-picker__row').count() == 2)

    # ---- click path: select a ready model ----
    row(page, "model-picker", "example-video-b").locator('[data-testid="model-picker.row.select"]').click()
    log = events_text(page)
    check("click Select emits cm:model-picker-select {id}",
          'cm:model-picker-select {"id":"example-video-b"}' in log, log[:200])
    check("host answer moves aria-selected",
          row(page, "model-picker", "example-video-b").get_attribute("aria-selected") == "true")
    check("summary follows the selection",
          "Example Video B" in page.locator('[data-testid="model-picker.summary"]').inner_text())

    # ---- click path: a missing model emits fetch, never select ----
    row(page, "model-picker", "example-video-c").locator('[data-testid="model-picker.row.download"]').click()
    log = events_text(page)
    check("click Download emits cm:model-picker-fetch {id}",
          'cm:model-picker-fetch {"id":"example-video-c"}' in log, log[:200])
    check("fetch did not also emit select for that id",
          'cm:model-picker-select {"id":"example-video-c"}' not in log)
    check("missing row became downloading after fetch",
          row(page, "model-picker", "example-video-c").get_attribute("data-status") == "downloading")

    # ---- download advances only by button press ----
    before = row(page, "model-picker", "example-video-d").locator('[data-testid="model-picker.row.progress"]').get_attribute("aria-valuenow")
    page.wait_for_timeout(400)
    after_wait = row(page, "model-picker", "example-video-d").locator('[data-testid="model-picker.row.progress"]').get_attribute("aria-valuenow")
    check("download does not advance on a timer", before == after_wait == "42", f"{before}->{after_wait}")
    page.locator("#advance-download").click()
    check("Advance button moves the download",
          row(page, "model-picker", "example-video-d").locator('[data-testid="model-picker.row.progress"]').get_attribute("aria-valuenow") == "67")
    page.locator("#finish-download").click()
    check("Finish button completes the download to ready",
          row(page, "model-picker", "example-video-d").get_attribute("data-status") == "ready")

    # ---- click path: retry an errored model ----
    row(page, "model-picker", "example-video-e").locator('[data-testid="model-picker.row.retry"]').click()
    log = events_text(page)
    check("click Retry emits cm:model-picker-retry {id}",
          'cm:model-picker-retry {"id":"example-video-e"}' in log, log[:200])
    check("error row became downloading after retry",
          row(page, "model-picker", "example-video-e").get_attribute("data-status") == "downloading")

    # ---- click path: details ----
    row(page, "model-picker", "example-audio-a").locator('[data-testid="model-picker.row.details"]').click()
    log = events_text(page)
    check("click Details emits cm:model-picker-details {id}",
          'cm:model-picker-details {"id":"example-audio-a"}' in log, log[:200])

    # ---- prevented select leaves state unchanged ----
    before_current = page.evaluate("() => document.querySelector('[data-testid=\"model-picker\"]').current")
    page.locator("#prevent-select").check()
    row(page, "model-picker", "example-audio-b").locator('[data-testid="model-picker.row.select"]').click()
    after_current = page.evaluate("() => document.querySelector('[data-testid=\"model-picker\"]').current")
    log = events_text(page)
    check("prevented select leaves current unchanged", before_current == after_current,
          f"{before_current} -> {after_current}")
    check("prevented select was still emitted and logged as prevented",
          'cm:model-picker-select {"id":"example-audio-b"}' in log and "prevented cm:model-picker-select" in log)
    check("prevented row did not take aria-selected",
          row(page, "model-picker", "example-audio-b").get_attribute("aria-selected") == "false")

    page.locator("#reset-host").click()

    # ---- keyboard path ----
    first_row = row(page, "model-picker", "example-video-a")
    first_row.focus()
    check("row receives focus with tabindex 0", first_row.get_attribute("tabindex") == "0")
    page.keyboard.press("ArrowDown")
    focused = page.evaluate("() => document.activeElement && document.activeElement.getAttribute('data-id')")
    check("ArrowDown moves to the next row", focused == "example-video-b", focused or "")
    page.keyboard.press("ArrowDown")
    focused = page.evaluate("() => document.activeElement && document.activeElement.getAttribute('data-id')")
    check("ArrowDown again moves to the missing row", focused == "example-video-c", focused or "")
    page.keyboard.press("Enter")
    log = events_text(page)
    check("Enter on a missing row emits fetch, not select",
          'cm:model-picker-fetch {"id":"example-video-c"}' in log
          and 'cm:model-picker-select {"id":"example-video-c"}' not in log, log[:240])
    page.keyboard.press("Home")
    focused = page.evaluate("() => document.activeElement && document.activeElement.getAttribute('data-id')")
    check("Home jumps to the first row", focused == "example-video-a", focused or "")
    page.keyboard.press("End")
    focused = page.evaluate("() => document.activeElement && document.activeElement.getAttribute('data-id')")
    check("End jumps to the last row", focused == "example-audio-b", focused or "")
    page.keyboard.press("ArrowUp")
    focused = page.evaluate("() => document.activeElement && document.activeElement.getAttribute('data-id')")
    check("ArrowUp moves back", focused == "example-audio-a", focused or "")
    page.keyboard.press("d")
    log = events_text(page)
    check("d key requests details",
          'cm:model-picker-details {"id":"example-audio-a"}' in log, log[:240])
    page.keyboard.press("Enter")
    log = events_text(page)
    check("Enter on a missing row still emits fetch",
          'cm:model-picker-fetch {"id":"example-audio-a"}' in log, log[:240])
    page.keyboard.press("U")
    focused = page.evaluate("() => document.activeElement && document.activeElement.getAttribute('data-id')")
    check("unmapped key leaves focus put", focused == "example-audio-a", focused or "")
    page.keyboard.press("ArrowUp")
    page.keyboard.press("ArrowUp")
    page.keyboard.press("ArrowUp")
    focused = page.evaluate("() => document.activeElement && document.activeElement.getAttribute('data-id')")
    check("ArrowUp x3 from audio-a reaches example-video-c", focused == "example-video-c", focused or "")
    page.keyboard.press("Home")
    for _ in range(4):
        page.keyboard.press("ArrowDown")
    page.keyboard.press("r")
    log = events_text(page)
    check("r on an error row emits retry", 'cm:model-picker-retry {"id":"example-video-e"}' in log, log[:240])
    row(page, "model-picker", "example-video-a").focus()
    page.locator('[data-testid="model-picker.search"]').fill("audio")
    check("search filters rows to the matching family",
          page.locator('[data-testid="model-picker"] .cm-model-picker__row').count() == 2
          and row(page, "model-picker", "example-audio-a").count() == 1
          and row(page, "model-picker", "example-audio-b").count() == 1
          and row(page, "model-picker", "example-video-a").count() == 0)
    page.locator('[data-testid="model-picker.search"]').fill("zzz-no-match")
    check("no-match search is data-state=empty",
          page.get_attribute('[data-testid="model-picker"]', "data-state") == "empty")
    page.locator('[data-testid="model-picker.search"]').fill("")
    page.locator("#reset-host").click()
    check("clearing search restores rows",
          page.locator('[data-testid="model-picker"] .cm-model-picker__row').count() == 7)

    # ---- compact mode ----
    check("compact toggle hidden in non-compact picker",
          page.locator('[data-testid="model-picker.toggle"]').is_hidden())
    check("compact toggle visible in compact picker",
          page.locator('[data-testid="model-picker-compact.toggle"]').is_visible())
    check("compact trigger names the current model",
          "Compact Example A" in page.locator('[data-testid="model-picker-compact.toggle"]').inner_text())
    check("compact panel is a popover",
          page.locator('[data-testid="model-picker-compact.panel"]').get_attribute("popover") == "auto")
    page.locator('[data-testid="model-picker-compact.toggle"]').click()
    check("compact panel opens on toggle",
          page.evaluate("() => { const p = document.querySelector('[data-testid=\"model-picker-compact.panel\"]'); return p.matches(':popover-open') || !p.hidden; }"))
    check("compact list shows its rows",
          page.locator('[data-testid="model-picker-compact"] .cm-model-picker__row').count() == 3)
    page.locator('[data-testid="model-picker-compact"] .cm-model-picker__row[data-id="compact-a"]').evaluate("el => el.click()")
    log = events_text(page)
    check("compact select emits select", 'cm:model-picker-select {"id":"compact-a"}' in log, log[:240])
    check("compact panel is closed after select",
          page.evaluate("() => { const p = document.querySelector('[data-testid=\"model-picker-compact.panel\"]'); return !p.matches(':popover-open'); }"))

    # ---- strings contract ----
    warns = page.evaluate("""() => {
        window.__warns = [];
        return true;
    }""")
    check("strings property overrides the search label and status word",
          page.evaluate("""() => { const el = document.querySelector('[data-testid="model-picker"]');
              el.removeAttribute('data-strings');
              el.strings = { searchLabel: 'REPLACED_SEARCH', statusReady: 'READYWORD' };
              const search = el.querySelector('.cm-model-picker__search-input').getAttribute('aria-label') === 'REPLACED_SEARCH';
              const word = el.textContent.includes('READYWORD');
              return search && word; }"""))
    check("data-strings attribute overrides a key the property omits",
          page.evaluate("""() => { const el = document.querySelector('[data-testid="model-picker"]');
              el.setAttribute('data-strings', JSON.stringify({ listLabel: 'ATTR_LIST' }));
              return el.querySelector('.cm-model-picker__list').getAttribute('aria-label') === 'ATTR_LIST'; }"""))
    check("missing key falls back to English and warns",
          page.evaluate("""() => { const el = document.querySelector('[data-testid="model-picker"]');
              window.__warns = [];
              const orig = console.warn;
              console.warn = (...a) => window.__warns.push(a.map(String).join(' '));
              el.strings = { nope: 'x' }; el.refresh();
              console.warn = orig;
              const warned = window.__warns.some(w => w.includes('missing string'));
              const search = el.querySelector('.cm-model-picker__search-input');
              return warned && search.placeholder === 'Search models'; }"""))
    check("malformed data-strings ignored with a warning, no throw",
          page.evaluate("""() => { const el = document.querySelector('[data-testid="model-picker"]');
              window.__warns = [];
              const orig = console.warn;
              console.warn = (...a) => window.__warns.push(a.map(String).join(' '));
              el.removeAttribute('data-strings');
              el.setAttribute('data-strings', '{broken');
              console.warn = orig;
              const warned = window.__warns.some(w => w.includes('data-strings'));
              const len = el.querySelector('.cm-model-picker__list').getAttribute('aria-label');
              return warned && len === 'Models'; }"""))
    check("interpolation fills {query} in the no-matches body",
          page.evaluate("""() => { const el = document.querySelector('[data-testid="model-picker"]');
              el.strings = { noMatchesBody: 'Nothing for {query}' };
              const inp = el.querySelector('.cm-model-picker__search-input');
              inp.value = 'zzz-nomatch'; inp.dispatchEvent(new InputEvent('input', { bubbles: true }));
              const hit = el.querySelector('.cm-model-picker__state-body').textContent === 'Nothing for zzz-nomatch';
              inp.value = ''; inp.dispatchEvent(new InputEvent('input', { bubbles: true }));
              return hit; }"""))
    # restore clean state for later passes
    page.evaluate("""() => { const el = document.querySelector('[data-testid="model-picker"]');
        el.removeAttribute('data-strings'); el.strings = {}; el.refresh(); }""")

    page.close()

    # ============================================================
    # themes and styles
    # ============================================================
    for theme in ("dark", "light"):
        themed = open_page(new_context(browser, theme=theme))
        got_theme = themed.evaluate("() => document.documentElement.getAttribute('data-theme') || 'dark'")
        ink = themed.evaluate("() => getComputedStyle(document.querySelector('[data-testid=\"model-picker\"]')).color")
        check(f"theme {theme} applies and the picker renders", got_theme == theme and bool(ink),
              f"theme={got_theme} ink={ink}")
        check(f"theme {theme}: rows visible",
              themed.locator('[data-testid="model-picker"] .cm-model-picker__row').count() >= 5)
        themed.close()

    for style in styles:
        styled = open_page(new_context(browser, theme="dark", style=style))
        got_style = styled.evaluate("() => document.documentElement.getAttribute('data-cm-style') || 'void'")
        check(f"style {style} applies", got_style == style, f"got {got_style}")
        check(f"style {style}: rows visible and fit word present",
              styled.locator('[data-testid="model-picker"] .cm-model-picker__row').count() >= 5
              and "does not fit" in row(styled, "model-picker", "example-video-c").inner_text())
        styled.close()

    # ============================================================
    # forced colors
    # ============================================================
    fcp = open_page(new_context(browser, theme="dark", forced=True))
    fc_match = fcp.evaluate("() => matchMedia('(forced-colors: active)').matches")
    check("forced colors media is active in this context", fc_match)
    sel_bg = fcp.evaluate(
        "() => { const r = document.querySelector('[data-testid=\"model-picker\"] .cm-model-picker__row[aria-selected=\"true\"]');"
        " return r ? getComputedStyle(r).backgroundColor : 'none'; }"
    )
    check("forced colors: selected row highlights", sel_bg != "rgba(0, 0, 0, 0)", sel_bg or "")
    fill_bg = fcp.evaluate(
        "() => { const f = document.querySelector('[data-testid=\"model-picker\"] .cm-model-picker__progress-fill');"
        " return f ? getComputedStyle(f).backgroundColor : 'none'; }"
    )
    check("forced colors: progress fill is painted", fill_bg != "rgba(0, 0, 0, 0)", fill_bg or "")
    check("forced colors: status word still present",
          "ready" in row(fcp, "model-picker", "example-video-a").inner_text())
    check("forced colors: fit word still present",
          "does not fit" in row(fcp, "model-picker", "example-video-c").inner_text())
    primary_bg = fcp.evaluate(
        "() => { const b = document.querySelector('[data-testid=\"model-picker\"] .cm-model-picker__row[data-id=\"example-video-a\"] .cm-model-picker__action--primary');"
        " return b ? getComputedStyle(b).backgroundColor : 'none'; }"
    )
    check("forced colors: primary action keeps a fill", primary_bg != "rgba(0, 0, 0, 0)", primary_bg or "")
    panel_bg = fcp.evaluate(
        "() => { const p = document.querySelector('[data-testid=\"model-picker-compact.panel\"]');"
        " return p ? getComputedStyle(p).backgroundColor : 'none'; }"
    )
    check("forced colors: compact panel is painted", panel_bg != "rgba(0, 0, 0, 0)", panel_bg or "")
    fcp.close()

    # ============================================================
    # widths
    # ============================================================
    for width in (1280, 390):
        wp = open_page(new_context(browser, theme="dark"))
        wp.set_viewport_size({"width": width, "height": 900})
        overflows = wp.evaluate(
            "() => { const el = document.querySelector('[data-testid=\"model-picker\"]');"
            " return el ? (el.scrollWidth - el.clientWidth) : -1; }"
        )
        check(f"width {width}: no horizontal overflow in picker", overflows <= 1, f"overflow={overflows}")
        check(f"width {width}: rows still visible",
              wp.locator('[data-testid="model-picker"] .cm-model-picker__row').count() >= 5)
        title_visible = wp.evaluate(
            "() => { const n = document.querySelector('[data-testid=\"model-picker\"] .cm-model-picker__row[data-id=\"example-video-a\"] .cm-model-picker__name');"
            " return n ? n.getBoundingClientRect().height > 0 : false; }"
        )
        check(f"width {width}: title renders (never truncated away)", title_visible)
        wp.close()

    browser.close()

print("")
print(f"{PASS} passed, {len(FAILURES)} failed")
for failure in FAILURES:
    print("  - " + failure)
sys.exit(1 if FAILURES else 0)
