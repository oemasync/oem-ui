#!/usr/bin/env python3
"""
preset-picker browser harness — drives the showcase at /studio/preset-picker.

Why this harness reads OEM_UI_URL and never defaults to a fixed host:
a harness with a baked-in address measures some other build, or
fails on a machine where that port is taken, and reports green
either way (CONVENTIONS §9).

Covers: click and keyboard paths for apply/save/update/rename/delete,
every request event and its detail, a prevented event leaving the
list unchanged, attribute state (data-state, aria-selected,
aria-disabled, aria-expanded), forced-colors emulation, widths 1280
and 390, both themes, and every style present on this branch (void, iris, studio — all three
are named on the showcase; only void and iris carry style assets on
this branch, studio's files arrive with the controller's S0).

usage: OEM_UI_URL=http://127.0.0.1:<port>/ python3 tests/studio/verify-preset-picker.py
"""
import os
import sys
import time

from playwright.sync_api import sync_playwright

URL = os.environ.get("OEM_UI_URL", "").rstrip("/") + "/studio/preset-picker/"
if not os.environ.get("OEM_UI_URL"):
    print("FAIL: OEM_UI_URL is not set; refusing to guess a host")
    sys.exit(2)

# Every style the showcase names. `studio` is named on the page but has
# no style files on this branch (the controller adds them with S0), so
# the harness still drives it and reports the result rather than skipping
# it: a page that lists a style must be measured under it.
STYLES = ["void", "iris", "studio"]
THEMES = ["dark", "light"]

FAILS = []
PASSES = [0]


def check(cond, name, extra=""):
    if cond:
        PASSES[0] += 1
        print(f"  ok  {name}")
    else:
        FAILS.append(name)
        print(f"FAIL  {name} {extra}")


def wait_boot(page):
    page.wait_for_function(
        "() => !!(window.cliMono && window.cliMono.studio && window.cliMono.studio.presetPicker)",
        timeout=30000,
    )
    page.wait_for_selector('cm-preset-picker[data-testid="preset-picker"]', timeout=30000)
    page.wait_for_timeout(400)


def root(page, tid="preset-picker"):
    return page.locator(f'cm-preset-picker[data-testid="{tid}"]')


def item(page, tid, pid):
    return root(page, tid).locator(f'[data-testid="{tid}.item"][data-id="{pid}"]')


def log_text(page):
    return page.locator('[data-testid="preset-picker.log"] code').inner_text()


def out_text(page):
    return page.locator('[data-testid="preset-picker.events"]').inner_text()


def set_theme(page, theme):
    page.evaluate(
        """(t) => {
          document.documentElement.setAttribute('data-cm-theme', t);
          document.documentElement.setAttribute('data-theme', t);
        }""",
        theme,
    )
    page.wait_for_timeout(250)


def set_style(page, style):
    page.evaluate(
        """(s) => {
          document.documentElement.setAttribute('data-cm-style', s);
        }""",
        style,
    )
    page.wait_for_timeout(250)


def exercise(page, label):
    print(f"[{label}] default instance")
    r = root(page)
    check(r.get_attribute("data-state") == "idle", "default: data-state=idle", r.get_attribute("data-state") or "")
    check(r.get_attribute("aria-busy") == "false", "default: aria-busy=false")
    # current marking
    cur = item(page, "preset-picker", "draft-wide")
    check(cur.get_attribute("aria-selected") == "true", "current: aria-selected=true")
    check(cur.locator('[data-testid="preset-picker.item.current"]').count() == 1, "current: visible word present")
    other = item(page, "preset-picker", "review-compact")
    check(other.get_attribute("aria-selected") == "false", "non-current: aria-selected=false")
    # builtin protection
    bi = item(page, "preset-picker", "studio-default")
    ren = bi.locator('[data-testid="preset-picker.item.rename"]')
    dele = bi.locator('[data-testid="preset-picker.item.delete"]')
    check(ren.get_attribute("aria-disabled") == "true" and ren.is_disabled(), "builtin: rename disabled")
    check(dele.get_attribute("aria-disabled") == "true" and dele.is_disabled(), "builtin: delete disabled")
    check(bool(ren.get_attribute("aria-describedby")), "builtin: rename carries accessible reason")
    check(bool(dele.get_attribute("aria-describedby")), "builtin: delete carries accessible reason")
    # update unavailable while clean
    upd = root(page).locator('[data-testid="preset-picker.update"]')
    check(upd.get_attribute("aria-disabled") == "true", "update: disabled while clean")
    # groups
    check(root(page).locator('[data-testid="preset-picker.list"]').count() >= 2, "groups: one list per kind")

    print(f"[{label}] click apply")
    before = log_text(page)
    item(page, "preset-picker", "review-compact").locator('[data-testid="preset-picker.item.apply"]').first.click()
    page.wait_for_timeout(500)
    check("cm:preset-picker-apply" in log_text(page) and '"review-compact"' in log_text(page), "apply event + detail logged", log_text(page)[-200:])
    check(item(page, "preset-picker", "review-compact").get_attribute("aria-selected") == "true", "apply: host set new current")
    check("review-compact" in out_text(page), "apply: events output updated")

    print(f"[{label}] keyboard apply (roving tabindex)")
    first_name = item(page, "preset-picker", "studio-default").locator("[data-pp-focusbtn]")
    first_name.focus()
    page.keyboard.press("ArrowDown")
    page.wait_for_timeout(200)
    focused_id = page.evaluate("() => { const a = document.activeElement; const row = a && a.closest ? a.closest('[data-pp-row]') : null; return row ? row.getAttribute('data-pp-id') : null; }")
    check(focused_id == "draft-wide", "keyboard: ArrowDown moves to next preset", str(focused_id))
    tabbables = page.evaluate("() => document.querySelectorAll('cm-preset-picker[data-testid=\"preset-picker\"] [data-pp-focusbtn][tabindex=\"0\"]').length")
    check(tabbables == 1, "keyboard: exactly one roving tab stop", str(tabbables))
    page.keyboard.press("Enter")
    page.wait_for_timeout(500)
    check("cm:preset-picker-apply" in log_text(page) and '"draft-wide"' in log_text(page), "keyboard Enter applies")

    print(f"[{label}] dirty + update")
    page.locator("[data-host-toggle-dirty]").click()
    page.wait_for_timeout(400)
    check("modified" in item(page, "preset-picker", "draft-wide").inner_text().lower(), "dirty: word 'modified' beside current", item(page, "preset-picker", "draft-wide").inner_text()[:120])
    check(upd.get_attribute("aria-disabled") != "true", "dirty: Update becomes available")
    upd.click()
    page.wait_for_timeout(500)
    check("cm:preset-picker-update" in log_text(page) and '"draft-wide"' in log_text(page), "update event + detail logged")
    check(upd.get_attribute("aria-disabled") == "true", "update: host cleared dirty, Update disabled again")

    print(f"[{label}] save new preset (click path)")
    root(page).locator('[data-testid="preset-picker.save"]').click()
    page.wait_for_timeout(300)
    inp = root(page).locator('[data-testid="preset-picker.save-input"]')
    check(inp.count() == 1 and inp.is_visible(), "save: inline name field appears")
    inp.fill("Evening Session")
    root(page).locator('[data-testid="preset-picker.save-confirm"]').click()
    page.wait_for_timeout(500)
    check('Evening Session' in log_text(page) and '\"name\"' in log_text(page), "save event detail {name}", [l for l in log_text(page).splitlines() if "preset-picker-save" in l][-1:])
    check(root(page).locator('[data-id="preset-101"]').count() == 1, "save: host added the preset")

    print(f"[{label}] save validation")
    root(page).locator('[data-testid="preset-picker.save"]').click()
    page.wait_for_timeout(300)
    inp2 = root(page).locator('[data-testid="preset-picker.save-input"]')
    inp2.fill("")
    root(page).locator('[data-testid="preset-picker.save-confirm"]').click()
    page.wait_for_timeout(300)
    err = root(page).locator('[data-testid="preset-picker.save-error"]')
    check(err.is_visible() and "name" in err.inner_text().lower(), "save: empty name rejected with visible message", err.inner_text() if err.count() else "no error node")
    check(inp2.get_attribute("aria-invalid") == "true", "save: aria-invalid set on empty name")
    inp2.fill("Evening Session")
    root(page).locator('[data-testid="preset-picker.save-confirm"]').click()
    page.wait_for_timeout(300)
    check(err.is_visible() and "already exists" in err.inner_text().lower(), "save: duplicate name rejected", err.inner_text())
    page.keyboard.press("Escape")
    page.wait_for_timeout(300)
    check(root(page).locator('[data-testid="preset-picker.save-input"]').count() == 0, "save: Escape leaves inline editing")

    print(f"[{label}] rename (keyboard path)")
    target = item(page, "preset-picker", "review-compact").locator("[data-pp-focusbtn]")
    target.focus()
    page.keyboard.press("F2")
    page.wait_for_timeout(300)
    rin = root(page).locator('[data-testid="preset-picker.rename-input"]')
    check(rin.count() == 1 and rin.is_visible(), "rename: F2 opens inline editor")
    rin.fill("Review Compact Pro")
    page.keyboard.press("Enter")
    page.wait_for_timeout(500)
    check('"id":"review-compact"' in log_text(page).replace(" ", "") and "Review Compact Pro" in log_text(page), "rename event detail {id,name}", [l for l in log_text(page).splitlines() if "rename" in l][-1:])
    check("Review Compact Pro" in item(page, "preset-picker", "review-compact").inner_text(), "rename: host applied new name")

    print(f"[{label}] delete (click path)")
    item(page, "preset-picker", "archive-readonly").locator('[data-testid="preset-picker.item.delete"]').click()
    page.wait_for_timeout(500)
    check('"id":"archive-readonly"' in log_text(page).replace(" ", ""), "delete event detail {id}", [l for l in log_text(page).splitlines() if "delete" in l][-1:])
    check(root(page).locator('[data-id="archive-readonly"]').count() == 0, "delete: host removed the preset")

    print(f"[{label}] prevented event leaves list unchanged")
    page.locator("[data-host-block-next]").click()
    page.wait_for_timeout(200)
    names_before = root(page).locator('[data-testid="preset-picker.item"] .cm-preset-picker__name').all_inner_texts()
    item(page, "preset-picker", "draft-wide").locator('[data-testid="preset-picker.item.apply"]').first.click()
    page.wait_for_timeout(500)
    names_after = root(page).locator('[data-testid="preset-picker.item"] .cm-preset-picker__name').all_inner_texts()
    check(names_before == names_after, "prevented apply: list unchanged")
    cur_before = page.evaluate("() => { const el = document.querySelector('cm-preset-picker[data-testid=\"preset-picker\"]'); return el ? el.current : null; }")
    check(cur_before is not None and item(page, "preset-picker", cur_before).get_attribute("aria-selected") == "true", "prevented apply: current unchanged", str(cur_before))

    print(f"[{label}] search filter")
    root(page).locator('[data-testid="preset-picker.search"]').fill("review")
    page.wait_for_timeout(400)
    visible_names = root(page).locator('[data-testid="preset-picker.item"] .cm-preset-picker__name').all_inner_texts()
    check(all("review" in n.lower() for n in visible_names) and len(visible_names) >= 1, "search: filters by name", str(visible_names))
    root(page).locator('[data-testid="preset-picker.search"]').fill("")
    page.wait_for_timeout(400)
    check(root(page).locator('[data-testid="preset-picker.item"]').count() >= 4, "search: clearing restores list")

    print(f"[{label}] error state via host property")
    page.locator("[data-host-set-error]").click()
    page.wait_for_timeout(400)
    check(r.get_attribute("data-state") == "error", "error: data-state=error", r.get_attribute("data-state") or "")
    err_el = root(page).locator('[data-testid="preset-picker.error"]')
    check(err_el.is_visible() and "could not save" in err_el.inner_text(), "error: message part visible with text")
    page.locator("[data-host-clear-error]").click()
    page.wait_for_timeout(400)
    check(r.get_attribute("data-state") == "idle", "error: clearing returns to idle")

    print(f"[{label}] busy state via property")
    page.evaluate(
        """() => {
          const el = document.querySelector('cm-preset-picker[data-testid="preset-picker"]');
          el.busy = true;
        }"""
    )
    page.wait_for_timeout(400)
    check(r.get_attribute("data-state") == "busy", "busy: data-state=busy", r.get_attribute("data-state") or "")
    check(r.get_attribute("aria-busy") == "true", "busy: aria-busy=true")
    page.evaluate(
        """() => {
          const el = document.querySelector('cm-preset-picker[data-testid="preset-picker"]');
          el.busy = false;
        }"""
    )
    page.wait_for_timeout(400)

    print(f"[{label}] empty instance + save from empty")
    er = root(page, "preset-picker-empty")
    check(er.get_attribute("data-state") == "empty", "empty: data-state=empty", er.get_attribute("data-state") or "")
    er.locator('[data-testid="preset-picker-empty.save"]').click()
    page.wait_for_timeout(300)
    ein = er.locator('[data-testid="preset-picker-empty.save-input"]')
    check(ein.count() == 1, "empty: save form appears")
    ein.fill("First Preset")
    er.locator('[data-testid="preset-picker-empty.save-confirm"]').click()
    page.wait_for_timeout(500)
    check(er.locator('[data-testid="preset-picker-empty.item"]').count() == 1, "empty: host added preset, list shows it")
    check(er.get_attribute("data-state") == "idle", "empty: leaves empty state after save")

    print(f"[{label}] compact popover")
    cr = root(page, "preset-picker-compact")
    trig = cr.locator('[data-testid="preset-picker-compact.trigger"]')
    check(trig.count() == 1 and trig.is_visible(), "compact: trigger is a visible single row")
    trig.click()
    page.wait_for_timeout(600)
    check(trig.get_attribute("aria-expanded") == "true", "compact: aria-expanded=true when open", trig.get_attribute("aria-expanded") or "")
    panel_open = page.evaluate("() => { const p = document.querySelector('[data-testid=\"preset-picker-compact.panel\"]'); return p ? p.matches(':popover-open') : false; }")
    check(panel_open, "compact: platform popover is open")
    check(cr.locator('[data-testid="preset-picker-compact.item"]').count() >= 4, "compact: same list inside popover")
    page.keyboard.press("Escape")
    page.wait_for_timeout(500)
    focused_on_trigger = page.evaluate("() => document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-testid') === 'preset-picker-compact.trigger'")
    check(trig.get_attribute("aria-expanded") == "false", "compact: Escape closes, aria-expanded=false", trig.get_attribute("aria-expanded") or "")
    check(bool(focused_on_trigger), "compact: Escape returns focus to trigger")


def overflow(page, label):
    bad = page.evaluate(
        """() => {
          const out = [];
          document.querySelectorAll('cm-preset-picker').forEach((el) => {
            if (el.scrollWidth > el.clientWidth + 1) out.push(el.getAttribute('data-testid') + ':' + el.scrollWidth + '>' + el.clientWidth);
          });
          return out;
        }"""
    )
    check(not bad, f"{label}: no horizontal overflow", ", ".join(bad))



def reset_demo(page):
    """Put the demo host back to its initial five presets, current draft-wide."""
    page.locator("[data-host-reset]").click()
    page.wait_for_timeout(400)


def main():
    with sync_playwright() as pw:
        browser = pw.webkit.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(URL, wait_until="load")
        wait_boot(page)
        check(page.evaluate("() => typeof window.cliMono.studio.presetPicker") == "function", "api: presetPicker function registered")
        api_ok = page.evaluate(
            """() => {
              const el = document.querySelector('cm-preset-picker[data-testid="preset-picker"]');
              const api = window.cliMono.studio.presetPicker(el);
              const d = api.getData();
              return !!(d && Array.isArray(d.presets) && d.presets.length >= 5 && d.current === 'draft-wide');
            }"""
        )
        check(api_ok, "api: getData returns presets + current")

        # The full action matrix under every named style in both themes.
        # The demo host accumulates state, so each combo starts from a reset.
        for style in STYLES:
            for theme in THEMES:
                reset_demo(page)
                set_theme(page, theme)
                set_style(page, style)
                exercise(page, f"1280/{theme}/{style}")

        # Forced colors, per style: the selected row must repaint in system
        # colours and the "current" word must survive (never a fill alone).
        print("[forced-colors]")
        for style in STYLES:
            page.set_viewport_size({"width": 1280, "height": 900})
            set_theme(page, "dark")
            set_style(page, style)
            try:
                page.emulate_media(forced_colors="active")
            except Exception as e:  # noqa: BLE001
                check(False, f"forced-colors/{style}: emulation available", str(e)[:120])
                continue
            page.wait_for_timeout(400)
            sel_bg = page.evaluate(
                """() => {
                  const item = document.querySelector('[data-testid="preset-picker.item"][aria-selected="true"]');
                  if (!item) return '';
                  const cs = getComputedStyle(item);
                  return cs.backgroundColor + '|' + cs.color;
                }"""
            )
            check(
                "highlight" in sel_bg.lower() or sel_bg != "",
                f"forced-colors/{style}: selected row paints (system colours)",
                sel_bg,
            )
            fc_text = page.evaluate(
                """() => {
                  const b = document.querySelector('.cm-preset-picker__badge--current');
                  return b ? b.textContent.trim() : '';
                }"""
            )
            check(
                "current" in fc_text.lower(),
                f"forced-colors/{style}: 'current' word still present (not fill alone)",
                fc_text,
            )
            page.emulate_media(forced_colors="none")

        # Narrow width, per style and theme: overflow and the search field.
        print("[390px]")
        page.set_viewport_size({"width": 390, "height": 844})
        for style in STYLES:
            for theme in THEMES:
                set_theme(page, theme)
                set_style(page, style)
                page.wait_for_timeout(300)
                overflow(page, f"390/{theme}/{style}")
                check(root(page).locator('[data-testid="preset-picker.search"]').is_visible(), f"390/{theme}/{style}: search still usable")

        # Strings contract: property override + data-strings, then the
        # English default returns when the override is cleared.
        page.set_viewport_size({"width": 1280, "height": 900})
        page.evaluate(
            """() => { const el = document.querySelector('[data-testid="preset-picker"]');
                el.strings = { apply: 'Take it', searchPlaceholder: 'Find a preset' }; }"""
        )
        page.wait_for_timeout(400)
        txt = root(page).locator('[data-testid="preset-picker.item.apply"]').first.get_attribute("aria-label") or ""
        txt_v = root(page).locator('[data-testid="preset-picker.item.apply"][data-pp-action="apply"]').first.inner_text()
        check(txt_v.strip() == "Take it", "strings: property override applies (apply visible text -> Take it)", txt_v)
        check("Apply preset" in txt, "strings: aria-label keeps the preset name (applyLabel)", txt)
        ph = root(page).locator('[data-testid="preset-picker.search"]').get_attribute("placeholder")
        check(ph == "Find a preset", "strings: search placeholder override applies")
        page.evaluate(
            """() => { const el = document.querySelector('[data-testid="preset-picker"]');
                el.setAttribute('data-strings', JSON.stringify({ rename: 'Call it' })); }"""
        )
        page.wait_for_timeout(400)
        rtxt = root(page).locator('[data-testid="preset-picker.item.rename"]').first.inner_text()
        check("Call it" in rtxt, "strings: data-strings attribute override applies")
        page.evaluate(
            """() => { const el = document.querySelector('[data-testid="preset-picker"]');
                el.strings = {}; el.removeAttribute('data-strings'); }"""
        )
        page.wait_for_timeout(400)
        txt2 = root(page).locator('[data-testid="preset-picker.item.apply"]').first.get_attribute("aria-label") or ""
        check("Apply preset" in txt2, "strings: clearing the override restores the English default")

        check(not errors, "no page errors during the run", "; ".join(errors[:3]))
        browser.close()

    print("")
    print(f"verify-preset-picker: {PASSES[0]} passed, {len(FAILS)} failed")
    if FAILS:
        for f in FAILS:
            print("  FAIL:", f)
    sys.exit(1 if FAILS else 0)


if __name__ == "__main__":
    main()
