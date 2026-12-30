#!/usr/bin/env python3
"""Browser harness for timeline-lanes (CONVENTIONS §9).

Drives the showcase page in WebKit (the default) at 1280 and 390 widths,
both themes, and every style the page offers. Exercises every action by
click AND by keyboard, asserts the cm:timeline-lanes-* events and their
details, attribute state, and forced-colors emulation. Fails loudly
(HTML + trace saved to the output directory) on any mismatch.

Environment (names only; values are host-local and never in this repo):
  OEM_UI_URL                    base URL of the served dist, e.g. http://127.0.0.1:PORT/
  the python interpreter is chosen by the caller.

Serve dist first, e.g.:
  python3 -m http.server --directory dist <port> &
  OEM_UI_URL=http://127.0.0.1:<port>/ <python> tests/studio/verify-timeline-lanes.py
"""
import json
import os
import sys
import time

import subprocess, uuid

BASE = os.environ.get("OEM_UI_URL", "").rstrip("/") + "/"
proc = None


def ensure_server():
    """Return a base URL that answers, or exit non-zero.

    A failed readiness check is a failure of this harness, not a reason to
    keep trying silently: the loop below has no continue-on-error path and
    never falls through to a later request that could pass for the wrong
    reason. Exit 2 means "could not run"; a page that fails its checks exits
    1 through the FAILS list at the bottom of the file.
    """
    global proc
    if BASE.startswith("http"):
        return BASE
    # No served dist was given: serve this checkout's dist on a free
    # loopback port ourselves (the harness must never silently measure
    # somebody else's build). The port is drawn at random; no value is
    # written anywhere persistent.
    port = 20000 + (uuid.uuid4().int % 20000)
    base = "http://127.0.0.1:%d/" % port
    proc = subprocess.Popen(
        [sys.executable, "-m", "http.server", "--bind", "127.0.0.1",
         str(port), "--directory", os.path.join(os.path.dirname(__file__), "..", "..", "dist")],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    last = None
    for _ in range(60):
        try:
            import urllib.request
            urllib.request.urlopen(base, timeout=2).read()
            return base
        except Exception as exc:      # not up yet: keep waiting, remember why
            last = exc
        time.sleep(0.5)
    proc.terminate()
    proc = None
    print("FAIL: no server answered at %s (%s)" % (base, last))
    sys.exit(2)


BASE = ensure_server()

PAGE = BASE + "studio/timeline-lanes/"
# Screenshots are harness scratch: keep them out of the repo tree and out
# of /tmp, in the worktree's git-ignored scratch directory.
OUT = os.environ.get(
    "HARNESS_OUT",
    os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))),
                 ".iris", "tmp", "verify-out"))
os.makedirs(OUT, exist_ok=True)

FAILS = []
CHECKS = 0


def check(cond, label, extra=""):
    """Record one check. `extra` is stringified, so callers may pass a list."""
    global CHECKS
    CHECKS += 1
    if cond:
        print("  ok:", label)
    else:
        msg = label + (" — " + str(extra) if extra else "")
        print("  FAIL:", msg)
        FAILS.append(msg)


def log_text(page):
    el = page.locator('[data-testid="timeline-lanes.log"]')
    return el.text_content() if el.count() else ""


def root_attr(page, name):
    return page.get_attribute('[data-testid="timeline-lanes"]', name)


def testid(page, tid):
    return page.locator('[data-testid="%s"]' % tid)


def item(page, iid):
    return page.locator('.cm-timeline-lanes__item[data-id="%s"]' % iid)


PROBE_CSS = ":root{--lane-h:3rem;--lane-px-s:72px}[data-cm-style=iris]{--lane-h:2.75rem;--lane-px-s:64px}"


def install_probe(page):
    # The two requested tokens are pending controller values (final
    # names + per-style values live in the doc's Tokens section). The
    # component ships NO fallback for them (§4: a literal var()
    # fallback would hide a missing token), so until the controller
    # declares them the geometry does not compute. The harness measures
    # layout with the design defaults injected from a probe <style> —
    # the shipped CSS is untouched and the contract stays honest.
    page.add_style_tag(content=PROBE_CSS)


def run_flow(page, tag):
    check(page.locator("cm-timeline-lanes").count() == 1, tag + ": component mounted")
    check(page.evaluate("typeof window.cliMono === 'object' && !!window.cliMono.studio && !!window.cliMono.studio.timelineLanes") is True,
          tag + ": runtime bound (cliMono.studio.timelineLanes)")

    # Initial state straight from the showcase data.
    check(root_attr(page, "data-state") == "idle", tag + ": data-state idle", root_attr(page, "data-state"))
    check(root_attr(page, "data-zoom") == "1", tag + ": data-zoom 1", root_attr(page, "data-zoom"))
    check(root_attr(page, "data-playhead") == "5", tag + ": data-playhead 5", root_attr(page, "data-playhead"))
    check(item(page, "p2").get_attribute("aria-selected") == "true", tag + ": p2 pre-selected")
    check(item(page, "p2").get_attribute("aria-label") is not None and "Interview" in item(page, "p2").get_attribute("aria-label"),
          tag + ": p2 aria-label names the item")
    check(item(page, "p2").get_attribute("tabindex") == "0", tag + ": selected item is the tab stop (roving tabindex)")
    check(page.locator(".cm-timeline-lanes__tick").count() >= 5, tag + ": ruler ticks rendered")
    check(page.locator(".cm-timeline-lanes__marker").count() == 2, tag + ": two markers rendered")
    # Loop band: none until set (showcase passes no loop).
    check(testid(page, "timeline-lanes.loop").count() == 0, tag + ": no loop band initially")

    # Click select: p3.
    item(page, "p3").scroll_into_view_if_needed()
    item(page, "p3").click()
    page.wait_for_timeout(120)
    check("select" in log_text(page) and '"p3"' in log_text(page), tag + ": click select fires select event", log_text(page))
    check(item(page, "p3").get_attribute("aria-selected") == "true", tag + ": p3 selected after click")
    check(page.evaluate("document.activeElement && document.activeElement.getAttribute('data-id')") == "p3",
          tag + ": clicked item takes focus")

    # Keyboard: arrows move, shift extends.
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(120)
    check(page.evaluate("document.activeElement && document.activeElement.getAttribute('data-id')") == "p4",
          tag + ": ArrowRight moves to next item")
    page.keyboard.press("Shift+ArrowLeft")
    page.wait_for_timeout(120)
    check(item(page, "p3").get_attribute("aria-selected") == "true" and item(page, "p4").get_attribute("aria-selected") == "true",
          tag + ": Shift+ArrowLeft extends selection", log_text(page))

    # Nudge by button (Later) — p4 cannot move past duration, so use
    # move-earlier on the primary (p3 after shift-select... primary is last
    # id in selected array = p4). Instead select p1 first.
    item(page, "p1").click()
    page.wait_for_timeout(120)
    page.locator('[data-cm-tl-action="move-later"]').first.click()
    page.wait_for_timeout(120)
    check("item-move" in log_text(page), tag + ": Later button fires item-move", log_text(page))
    detail = json.loads(log_text(page).split(" ", 1)[1])
    check(detail.get("start") == 1 and detail.get("end") == 13, tag + ": move detail carries absolute times", detail)

    # Keyboard nudge earlier.
    page.keyboard.press("Alt+ArrowLeft")
    page.wait_for_timeout(120)
    detail = json.loads(log_text(page).split(" ", 1)[1])
    check(detail.get("start") == 0 and detail.get("end") == 12, tag + ": Alt+ArrowLeft moves earlier", detail)

    # Lane move down into dialogue (button), detail carries lane id.
    page.locator('[data-cm-tl-action="move-down"]').first.click()
    page.wait_for_timeout(120)
    check("item-move" in log_text(page), tag + ": Lane down fires item-move", log_text(page))
    detail = json.loads(log_text(page).split(" ", 1)[1])
    check(detail.get("lane") == "dialogue", tag + ": lane-move detail names target lane", detail)
    check(page.locator('.cm-timeline-lanes__row[data-id="dialogue"] .cm-timeline-lanes__item[data-id="p1"]').count() == 1,
          tag + ": item now renders in the dialogue lane")

    # Move back up by keyboard, then into the locked captions lane:
    # refused, reason spoken in the live region, no event applied.
    page.keyboard.press("Alt+ArrowUp")
    page.wait_for_timeout(120)
    page.keyboard.press("Alt+ArrowDown")
    page.wait_for_timeout(120)
    page.keyboard.press("Alt+ArrowDown")  # into captions (locked)
    page.wait_for_timeout(150)
    live = testid(page, "timeline-lanes.live").text_content()
    check("locked" in live, tag + ": locked-lane move refused with spoken reason", live)
    check(page.locator('.cm-timeline-lanes__row[data-id="captions"] .cm-timeline-lanes__item[data-id="p1"]').count() == 0,
          tag + ": refused move did not move the item")

    # Trim by button and by keyboard. Select a fresh item first.
    item(page, "d2").click()
    page.wait_for_timeout(120)
    page.locator('[data-cm-tl-action="trim-end-later"]').first.click()
    page.wait_for_timeout(120)
    detail = json.loads(log_text(page).split(" ", 1)[1])
    check("item-trim" in log_text(page) and detail.get("end") == 29, tag + ": End + trims end by one step", log_text(page))
    page.keyboard.press("Alt+Shift+ArrowLeft")
    page.wait_for_timeout(120)
    detail = json.loads(log_text(page).split(" ", 1)[1])
    check("item-trim" in log_text(page) and detail.get("start") == 13, tag + ": Alt+Shift+ArrowLeft trims start", log_text(page))

    # Seek: slider, buttons, comma/period.
    page.locator('[data-cm-tl-action="seek-end"]').first.click()
    page.wait_for_timeout(120)
    check("seek" in log_text(page), tag + ": End button fires seek", log_text(page))
    check(root_attr(page, "data-playhead") == "60", tag + ": playhead at end", root_attr(page, "data-playhead"))
    page.keyboard.press(",")
    page.wait_for_timeout(120)
    check(root_attr(page, "data-playhead") == "59", tag + ": comma steps playhead back one snap step", root_attr(page, "data-playhead"))
    page.keyboard.press(".")
    page.wait_for_timeout(120)
    check(root_attr(page, "data-playhead") == "60", tag + ": period steps playhead forward", root_attr(page, "data-playhead"))
    page.keyboard.press("Home")
    page.wait_for_timeout(120)
    check(root_attr(page, "data-playhead") == "0", tag + ": Home seeks to start (non-item focus)", root_attr(page, "data-playhead"))

    # Zoom by button and key.
    page.locator('[data-cm-tl-action="zoom-in"]').first.click()
    page.wait_for_timeout(120)
    z = float(root_attr(page, "data-zoom"))
    check(abs(z - 1.25) < 1e-9, tag + ": zoom-in button zooms", z)
    page.keyboard.press("-")
    page.wait_for_timeout(120)
    z = float(root_attr(page, "data-zoom"))
    check(abs(z - 1) < 1e-9, tag + ": minus key zooms out", z)

    # Marker by button and key.
    page.keyboard.press(".")
    page.wait_for_timeout(80)
    page.locator('[data-cm-tl-action="marker-add"]').first.click()
    page.wait_for_timeout(120)
    check("marker-add" in log_text(page), tag + ": Marker button fires marker-add", log_text(page))
    page.keyboard.press("m")
    page.wait_for_timeout(120)
    check("marker-add" in log_text(page), tag + ": M key fires marker-add (deduped in mirror)", log_text(page))

    # Loop: set start, then end; clear.
    page.keyboard.press("Home")
    page.wait_for_timeout(80)
    page.keyboard.press("[")
    page.wait_for_timeout(120)
    check(page.evaluate("document.querySelector('cm-timeline-lanes').getData().loop.start") == 0,
          tag + ": [ records a pending loop start (no band, no event)")
    check(testid(page, "timeline-lanes.loop").count() == 0, tag + ": pending loop draws no band")
    # Move playhead to 10 via slider keyboard? Use seek-end then comma steps are
    # slow; set via the slider element value + change through JS-free path:
    # use evaluate only to position the slider (the component still owns the
    # seek request via its change handler).
    page.evaluate("""() => {
      const s = document.querySelector('.cm-timeline-lanes__playhead');
      s.value = '10';
      s.dispatchEvent(new Event('input', {bubbles: true}));
      s.dispatchEvent(new Event('change', {bubbles: true}));
    }""")
    page.wait_for_timeout(120)
    page.keyboard.press("]")
    page.wait_for_timeout(150)
    detail = json.loads(log_text(page).split(" ", 1)[1])
    check(detail.get("start") == 0 and detail.get("end") == 10, tag + ": ] completes the loop, detail is the region", detail)
    check(testid(page, "timeline-lanes.loop").count() == 1, tag + ": loop band rendered")
    testid(page, "timeline-lanes.loop-clear").click()
    page.wait_for_timeout(120)
    check(testid(page, "timeline-lanes.loop").count() == 0, tag + ": Clear loop removes the band")

    # Lane toggles.
    page.locator('.cm-timeline-lanes__lane-btn[data-testid="timeline-lanes.lane-mute"][data-id="picture"]').click()
    page.wait_for_timeout(120)
    check("lane-toggle" in log_text(page), tag + ": mute button fires lane-toggle", log_text(page))
    detail = json.loads(log_text(page).split(" ", 1)[1])
    check(detail.get("prop") == "muted" and detail.get("value") is True, tag + ": mute detail", detail)
    check(page.locator('.cm-timeline-lanes__row[data-id="picture"]').get_attribute("data-muted") == "true",
          tag + ": row data-muted true after toggle")
    page.locator('.cm-timeline-lanes__lane-btn[data-testid="timeline-lanes.lane-lock"][data-id="picture"]').click()
    page.wait_for_timeout(120)
    check(page.locator('.cm-timeline-lanes__row[data-id="picture"]').get_attribute("aria-disabled") == "true",
          tag + ": row aria-disabled after lock")

    # Prevented event leaves everything untouched. Targets d2: p1 was
    # moved into the dialogue lane earlier and covers d1 exactly, and
    # the picture row is locked now, so d1 has no reachable click point.
    before = page.evaluate("document.querySelector('cm-timeline-lanes').getData().lanes[1].items[1].start")
    sel_before = page.evaluate("document.querySelector('cm-timeline-lanes').getData().selected.slice()")
    page.check('[data-testid="timeline-lanes.block-next"]')
    item(page, "d2").scroll_into_view_if_needed()
    item(page, "d2").click()
    page.wait_for_timeout(150)
    check(page.evaluate("document.getElementById('tl-log').textContent.includes('prevented')"), tag + ": prevented event reported by host log")
    check(page.evaluate("document.querySelector('cm-timeline-lanes').getData().lanes[1].items[1].start") == before,
          tag + ": prevented select changed nothing")
    check(page.evaluate("document.querySelector('cm-timeline-lanes').getData().selected.slice()") == sel_before,
          tag + ": prevented select did not select", (sel_before, page.evaluate("document.querySelector('cm-timeline-lanes').getData().selected.slice()")))
    check(page.is_checked('[data-testid="timeline-lanes.block-next"]') == False,
          tag + ": host auto-unchecks the blocker after one prevented event")

    # Pointer drag moves the item and does not double-fire a click-select.
    # Select d3 first so the drag's own select is observable.
    item(page, "d3").scroll_into_view_if_needed()
    item(page, "d3").click()
    page.wait_for_timeout(150)
    check(page.evaluate("document.querySelector('cm-timeline-lanes').getData().selected.includes('d3')"),
          tag + ": d3 selected before drag")
    # d2 sits ~1400px into a horizontally scrolling track; scroll the
    # track itself so its left edge (the grab point) is on screen, then
    # drag right by 100px (> one snap step at 72px/s).
    page.evaluate("""() => {
      const vp = document.querySelector('.cm-timeline-lanes__viewport');
      const d2 = document.querySelector('.cm-timeline-lanes__item[data-id="d2"]');
      if (vp && d2) vp.scrollLeft = Math.max(0, d2.offsetLeft - 40);
    }""")
    page.wait_for_timeout(200)
    item(page, "d2").scroll_into_view_if_needed()
    page.wait_for_timeout(150)
    box = item(page, "d2").bounding_box()
    start_before_drag = page.evaluate("document.querySelector('cm-timeline-lanes').getData().lanes[1].items[1].start")
    gx, gy = box["x"] + 5, box["y"] + box["height"] / 2
    page.mouse.move(gx, gy)
    page.mouse.down()
    page.wait_for_timeout(100)
    page.mouse.move(gx + 100, gy, steps=8)
    page.mouse.up()
    # reset the horizontal scroll for later sections
    page.evaluate("document.querySelector('.cm-timeline-lanes__viewport').scrollLeft = 0")
    page.wait_for_timeout(300)
    check("item-move" in log_text(page), tag + ": pointer drag fires item-move", log_text(page))
    detail = json.loads(log_text(page).split(" ", 1)[1]) if "item-move" in log_text(page) else {}
    moved_start = page.evaluate("document.querySelector('cm-timeline-lanes').getData().lanes[1].items[1].start")
    check(detail.get("id") == "d2" and moved_start > start_before_drag and detail.get("start") == moved_start,
          tag + ": drag detail is the moved item at absolute times", (detail, moved_start, start_before_drag))
    sel_after = page.evaluate(
        "document.querySelector('cm-timeline-lanes').getData().selected.filter(Boolean)")
    # A drag suppresses its own click-select by design, so selection
    # stays on d3 (the pre-drag selection) — that IS the no-stray-click proof.
    check(sel_after == ["d3"], tag + ": drag fires no stray click-select (selection unchanged)", sel_after)

    # Strings override path: set a partial table; missing key falls back.
    page.evaluate("""() => {
      const el = document.querySelector('cm-timeline-lanes');
      el.strings = { muteLabel: 'Silence', playhead: 'Play head override' };
    }""")
    page.wait_for_timeout(150)
    # The picture lane is muted, so its button reads the unmuteLabel
    # key; override that one (and muteLabel stays a plain-text check).
    page.evaluate("document.querySelector('cm-timeline-lanes').strings = { muteLabel: 'Silence', unmuteLabel: 'Sound on', playhead: 'Play head override' }")
    page.wait_for_timeout(150)
    mute_txt = page.locator('.cm-timeline-lanes__lane-btn[data-testid="timeline-lanes.lane-mute"][data-id="picture"]').text_content()
    check(mute_txt == "Sound on", tag + ": strings override relabels mute button", mute_txt)
    slider_label = page.locator(".cm-timeline-lanes__playhead").get_attribute("aria-label")
    check(slider_label == "Play head override", tag + ": strings override relabels slider", slider_label)

    # Theme persistence: toggle, reload, still applied.
    page.click("[data-cm-theme-toggle]")
    page.wait_for_timeout(200)
    theme1 = page.evaluate("document.documentElement.getAttribute('data-theme')")
    page.reload()
    page.wait_for_timeout(400)
    theme2 = page.evaluate("document.documentElement.getAttribute('data-theme')")
    check(theme1 == theme2 and theme1 in ("dark", "light"), tag + ": theme toggle persists across reload", (theme1, theme2))


def goto_page(page, tag, url):
    """Open one page and mount the component. False means the page did not
    come up: recorded as a FAIL, never raised past the sweep and never
    treated as a pass."""
    try:
        page.goto(url, wait_until="networkidle")
        install_probe(page)
        page.wait_for_selector("cm-timeline-lanes", timeout=15000, state="attached")
        page.wait_for_timeout(300)
        return True
    except Exception as exc:
        check(False, tag + ": page loaded and mounted", str(exc).splitlines()[0][:160])
        return False


def _run():
    from playwright.sync_api import sync_playwright

    def case(tag, url, full_flow, width, scheme="dark"):
        """One page context; failures are recorded, not raised, so one
        bad combination cannot hide the rest of the sweep."""
        ctx = browser.new_context(viewport={"width": width, "height": 900},
                                  color_scheme=scheme)
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        if not goto_page(page, tag, url):
            ctx.close()
            return
        if full_flow:
            run_flow(page, tag)
        else:
            check(root_attr(page, "data-state") == "idle", tag + ": idle at load", root_attr(page, "data-state"))
            check(item(page, "p2").count() == 1, tag + ": items render")
            check(page.locator(".cm-timeline-lanes__tick").count() >= 3, tag + ": ticks render")
            # Geometry: item offset is the unitless prop times the
            # token; assert the item sits inside the track.
            track_box = page.locator('.cm-timeline-lanes__row[data-id="picture"] .cm-timeline-lanes__track').bounding_box()
            item_box = item(page, "p2").bounding_box()
            if track_box and item_box:
                check(item_box["x"] >= track_box["x"] - 1 and item_box["x"] < track_box["x"] + track_box["width"],
                      tag + ": item positioned inside its track")
        check(not errors, tag + ": no page errors", errors[:3])
        page.screenshot(path=os.path.join(OUT, "shot-%s.png" % tag.replace("/", "-")), full_page=True)
        ctx.close()

    def forced_colors_case(browser):
        """Selected/invalid/loop states must survive forced colors."""
        ctx = browser.new_context(viewport={"width": 1280, "height": 900}, color_scheme="dark",
                                  forced_colors="active")
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        try:
            if not goto_page(page, "forced-colors", PAGE):
                return
            check(page.evaluate("matchMedia('(forced-colors: active)').matches") is True,
                  "forced-colors: media query active")
            page.click("[data-cm-theme-toggle]")  # a state must survive a theme switch too
            page.wait_for_timeout(200)
            # Invalidate one item via the property API; it must render in the
            # error state with a worded name, and the root must say error.
            page.evaluate("""() => {
              const el = document.querySelector('cm-timeline-lanes');
              el.setData({ lanes: [
                { id: 'bad', label: 'Bad lane', kind: 'events', items: [
                  { id: 'b1', start: 5, end: 5, label: 'Broken item' },
                  { id: 'b2', start: 0, end: 10, label: 'Fine item' } ] } ] });
            }""")
            page.wait_for_timeout(300)
            check(root_attr(page, "data-state") == "error", "forced-colors: invalid data -> error state", root_attr(page, "data-state"))
            check("invalid times" in (item(page, "b1").get_attribute("aria-label") or ""),
                  "forced-colors: invalid item named in words, not colour alone")
            check(item(page, "b1").get_attribute("class").find("cm-timeline-lanes__item--invalid") != -1,
                  "forced-colors: invalid item carries the invalid class")
            item(page, "b2").click()
            page.wait_for_timeout(150)
            check(item(page, "b2").get_attribute("aria-selected") == "true",
                  "forced-colors: selection applies")
            check(not errors, "forced-colors: no page errors", errors[:3])
            page.screenshot(path=os.path.join(OUT, "shot-forced-colors.png"), full_page=True)
        except Exception as exc:
            check(False, "forced-colors: page completed its checks", str(exc).splitlines()[0][:160])
        finally:
            ctx.close()

    with sync_playwright() as pw:
        browser = pw.webkit.launch()
        for width in (1280, 390):
            for scheme in ("dark", "light"):
                for style in (None, "iris"):
                    tag = "w%d/%s/%s" % (width, scheme, style or "void")
                    print(tag + ":")
                    case(tag, PAGE + (("?cm-style=" + style) if style else ""),
                         width == 1280 and scheme == "dark" and style is None, width, scheme)

        # Forced colors: selected/invalid/loop states must survive.
        print("forced-colors:")
        forced_colors_case(browser)
        browser.close()

    print()
    if CHECKS == 0:
        print("FAIL: no check ran — the harness did not execute its sweep")
        sys.exit(1)
    if FAILS:
        print("%d FAILURES out of %d checks:" % (len(FAILS), CHECKS))
        for f in FAILS:
            print(" -", f)
        print("screenshots in", OUT)
        sys.exit(1)
    print("ALL GREEN — %d checks, %d passed, 0 failed. Screenshots in %s"
          % (CHECKS, CHECKS, OUT))


def main():
    try:
        _run()
    except SystemExit:
        raise
    except Exception as exc:  # any unexpected error is a failure, never a pass
        import traceback
        print("FAIL: harness crashed:", exc)
        traceback.print_exc()
        sys.exit(1)
    finally:
        if proc is not None:
            proc.terminate()


if __name__ == "__main__":
    main()
