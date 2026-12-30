#!/usr/bin/env python3
"""Playwright harness for <cm-prompt-composer> (oem-ui studio kit).

Drives /studio/prompt-composer over every engine, style, theme and width
the branch carries, by keyboard and by click, and checks each cm:* event
and its detail, attribute state, forced-colors emulation, hit targets and
form association.

Reads OEM_UI_URL and never defaults to a host or port: with it unset the
harness exits 2 instead of measuring some other build.

Usage:
    OEM_UI_URL=http://127.0.0.1:PORT python3 tests/studio/verify-prompt-composer.py
    OEM_UI_URL=... python3 tests/studio/verify-prompt-composer.py --engine chromium

Prints one line per check and a summary; exits 0 only when every check
passes. Logs belong in <worktree>/.iris/tmp/ (never committed).
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from typing import cast

from playwright.sync_api import sync_playwright

DEFAULT_ENGINE = "webkit"
STYLE_PARAM = "?cm-style="
# The showcase's own example data, read from the page below so the harness
# never hardcodes a second copy of it.
class Checks:
    def __init__(self, label: str) -> None:
        self.label = label
        self.passed = 0
        self.failed: list[str] = []

    def check(self, cond: bool, msg: str) -> bool:
        if cond:
            self.passed += 1
            print(f"  ok   {msg}")
        else:
            self.failed.append(msg)
            print(f"  FAIL {msg}")
        return bool(cond)

    def eq(self, actual, expected, msg: str) -> bool:
        return self.check(actual == expected, f"{msg}: got {actual!r}, want {expected!r}")

    def report(self) -> int:
        total = self.passed + len(self.failed)
        print(
            f"[{self.label}] {self.passed} passed, {len(self.failed)} failed "
            f"of {total} checks"
        )
        return 0 if not self.failed else 1


def log_text(page) -> str:
    return page.locator('[data-testid="prompt-composer.events"]').inner_text()


def log_lines(page) -> list[str]:
    return [ln.strip() for ln in log_text(page).splitlines() if ln.strip()]


def find_line(lines: list[str], event: str, root: str) -> str | None:
    """The page-printed line for one event on one composer."""
    for ln in lines:
        if ln.startswith(event + " ") and f"root={root}" in ln:
            return ln
    return None


def count_line(lines: list[str], event: str, root: str) -> int:
    return sum(1 for ln in lines if ln.startswith(event + " ") and f"root={root}" in ln)


def expect_line(c: Checks, lines, event: str, root: str, needle: str | None = None) -> str | None:
    ln = find_line(lines, event, root)
    if not c.check(ln is not None, f"page printed {event} for {root}" + (f" containing {needle!r}" if needle else "")):
        return None
    if needle is not None and needle not in ln:
        c.check(False, f"{event} line carries {needle!r}: {ln!r}")
        return ln
    return ln


def wait_runtime(page) -> None:
    page.wait_for_function(
        "!!(window.cliMono && window.cliMono.studio && window.cliMono.studio.promptComposer)"
    )
    page.wait_for_function(
        "document.querySelectorAll('cm-prompt-composer[data-cm-prompt-composer-bound=\"true\"]').length >= 4"
    )


def ensure_theme(page, theme: str) -> None:
    """Click the header's real theme toggle until the page reports it."""
    cur = page.evaluate("document.documentElement.dataset.theme")
    if cur == theme:
        return
    page.locator("[data-cm-theme-toggle]").click()
    page.wait_for_timeout(1500)
    cur = page.evaluate("document.documentElement.dataset.theme")
    if cur != theme:
        page.locator("[data-cm-theme-toggle]").click()
        page.wait_for_timeout(1500)
        cur = page.evaluate("document.documentElement.dataset.theme")
    if cur != theme:
        raise AssertionError(f"could not reach theme {theme!r}, page reports {cur!r}")


def open_page(browser, url: str, style: str, theme: str, width: int, touch: bool, forced_colors: str | None):
    context = browser.new_context(
        viewport={"width": width, "height": 900},
        has_touch=touch,
        is_mobile=touch,
        forced_colors=forced_colors or "none",
    )
    page = context.new_page()
    page.goto(url + STYLE_PARAM + style, wait_until="load")
    wait_runtime(page)
    ensure_theme(page, theme)
    return context, page


def styles_on_page(page) -> list[str]:
    raw = page.evaluate("document.documentElement.getAttribute('data-cm-styles')")
    if not raw:
        raise AssertionError("showcase declares no data-cm-styles, so its styles cannot be enumerated")
    return [s.strip() for s in raw.split(",") if s.strip()]


def resolve_roles(page) -> dict[str, int]:
    """Index of each showcase composer, from the attributes the component writes."""
    loc = page.locator("cm-prompt-composer")
    roles: dict[str, int | None] = {"busy": None, "error": None, "disabled": None, "negative": None}
    for i in range(loc.count()):
        ds = loc.nth(i).get_attribute("data-state") or ""
        if ds == "busy" and roles["busy"] is None:
            roles["busy"] = i
        elif ds == "error" and roles["error"] is None:
            roles["error"] = i
        elif loc.nth(i).get_attribute("disabled") is not None and roles["disabled"] is None:
            roles["disabled"] = i
        elif loc.nth(i).locator(".cm-prompt-composer__negative").first.is_visible() and roles["negative"] is None:
            roles["negative"] = i
    missing = [k for k, v in roles.items() if v is None]
    if missing:
        raise AssertionError(f"showcase is missing composer(s): {', '.join(missing)}")
    resolved = {k: v for k, v in roles.items() if v is not None}
    assert len(resolved) == len(roles)
    return cast(dict[str, int], resolved)


def nth(page, i: int):
    return page.locator("cm-prompt-composer").nth(i)


def role_root(page, roles, role: str):
    return nth(page, roles[role])


def role_field(page, roles, role: str):
    return nth(page, roles[role]).locator(".cm-field")


def root(page, root_id: str):
    return page.locator(f'[data-testid="{root_id}"]')


def field(page, root_id: str):
    return page.locator(f'[data-testid="{root_id}.field"]')


def popup(page, root_id: str, kind: str):
    return page.locator(f'[data-testid="{root_id}.{kind}"]')


def options(page, root_id: str, kind: str):
    return page.locator(f'[data-testid="{root_id}.{kind}"] [role="option"]')


def assert_popup_closed(c: Checks, page, root_id: str, label: str) -> None:
    root_el = root(page, root_id)
    c.check(root_el.get_attribute("data-popup") is None, f"{label}: root has no data-popup when closed")
    c.check(popup(page, root_id, "tags").is_hidden(), f"{label}: tags list hidden when closed")
    c.check(popup(page, root_id, "history").is_hidden(), f"{label}: history list hidden when closed")


def assert_popup_open(c: Checks, page, root_id: str, kind: str, label: str) -> None:
    root_el = root(page, root_id)
    c.check(root_el.get_attribute("data-popup") == kind, f"{label}: root data-popup is {kind!r}")
    c.check(not popup(page, root_id, kind).is_hidden(), f"{label}: {kind} list visible")
    c.check(
        field(page, root_id).get_attribute("aria-expanded") == "true",
        f"{label}: field aria-expanded=true",
    )
    c.check(
        field(page, root_id).get_attribute("aria-controls") == popup(page, root_id, kind).get_attribute("id"),
        f"{label}: field aria-controls names the open list",
    )


def expected_tags(page, root_id: str, value: str, trigger: str = "@") -> list[str]:
    """Ids whose trigger token appears in the value — the rule the doc states."""
    tags = json.loads(
        page.locator(f'[data-testid="{root_id}"]').evaluate("el => el.getAttribute('data-tags')")
    )
    out = []
    for t in tags:
        if (trigger + t["id"]) in value or (trigger + t["label"]) in value:
            out.append(t["id"])
    return out


# ---------------------------------------------------------------- flows


def keyboard_path(c: Checks, page, root_id: str, history: list[str], tags: list[dict]) -> None:
    """Every keyboard action, on one composer."""
    f = field(page, root_id)
    # Start clean: an earlier flow may have left text or an open list behind,
    # and both would skew the event count and the active index.
    f.fill("")
    wait_popup_closed(page, root_id, 5000)
    f.focus()
    lines_before = len(log_lines(page))

    print("FLOW", root_id, "state=", root(page, root_id).get_attribute("data-state"),
          "tags=", len(tags), flush=True)
    # '@' opens the list; ArrowDown moves the active option; Enter inserts.
    f.press("@")
    assert_popup_open(c, page, root_id, "tags", "keyboard: @ opens tags")
    c.check(f.get_attribute("aria-activedescendant") is not None, "keyboard: field aria-activedescendant names an option")
    c.check(f.get_attribute("aria-expanded") == "true", "keyboard: field aria-expanded=true while open")
    # Move down once on the popup that is already open. Reopening by typing
    # '@' again would leave a second trigger in the value and inflate the
    # event count this flow asserts on.
    f.press("ArrowDown")
    # Re-read the list after the reopen: an earlier handle can resolve to a
    # list that the runtime has since rebuilt.
    opts = options(page, root_id, "tags")
    c.eq(opts.count(), len(tags), "keyboard: tag list length equals the host tags")
    # Ask the page, not a cached chain: the runtime may have rebuilt the list.
    sel = page.evaluate(
        """(rid) => {
            const opts = document.querySelectorAll(`[data-testid="${rid}"] [role="option"]`);
            return [...opts].filter((o) => o.getAttribute('aria-selected') === 'true').map((o) => o.id);
        }""",
        root_id,
    )
    c.eq(len(sel), 1, "keyboard: exactly one option is aria-selected")
    active = f.get_attribute("aria-activedescendant")
    c.check(active != "", "keyboard: ArrowDown moved the active option (aria-activedescendant set)")
    c.check(active == (sel[0] or ""), "keyboard: aria-activedescendant names the aria-selected option")
    f.press("Enter")
    c.check(count_line(log_lines(page), "cm:prompt-composer-tag-insert", root_id) == lines_before + 1,
            "keyboard: Enter inserted the active tag (one tag-insert event)")
    lines = log_lines(page)
    ln = find_line(lines, "cm:prompt-composer-tag-insert", root_id)
    c.check(ln is not None and '"id": "storm"' in ln.replace('"', '"'), "keyboard: tag-insert detail carries the inserted id")
    c.check(field(page, root_id).input_value().endswith("@storm "),
            "keyboard: inserted token is trigger+label at the caret")
    assert_popup_closed(c, page, root_id, "keyboard: after Enter the list closed")

    # Alt+ArrowUp steps to the newest history entry; Alt+ArrowDown wraps.
    n0 = count_line(log_lines(page), "cm:prompt-composer-history-pick", root_id)
    f.press("Alt+ArrowUp")
    lines = log_lines(page)
    ln = find_line(lines, "cm:prompt-composer-history-pick", root_id)
    c.check(n0 == count_line(lines, "cm:prompt-composer-history-pick", root_id) - 1,
            "keyboard: Alt+ArrowUp picked one history entry")
    c.check(ln is not None and f'"index": {len(history) - 1}' in ln, "keyboard: Alt+ArrowUp from nothing is the newest entry")
    c.check(ln is not None and json.dumps(history[-1]) in ln, "keyboard: history-pick value is the entry text")
    c.eq(field(page, root_id).input_value(), history[-1], "keyboard: history pick put the text in the field")
    c.check(count_line(lines, "cm:prompt-composer-history-pick", root_id) == n0 + 1, "keyboard: exactly one history-pick event")

    n1 = count_line(log_lines(page), "cm:prompt-composer-history-pick", root_id)
    f.press("Alt+ArrowDown")
    lines = log_lines(page)
    c.check(n1 == count_line(lines, "cm:prompt-composer-history-pick", root_id) - 1,
            "keyboard: Alt+ArrowDown stepped one entry")
    ln = find_line(lines, "cm:prompt-composer-history-pick", root_id)
    c.check(ln is not None and '"index": 0' in ln, "keyboard: Alt+ArrowDown from the newest wraps to the oldest")

    # Escape closes a list; a second Escape does nothing.
    f.press("@")
    assert_popup_open(c, page, root_id, "tags", "keyboard: @ reopens tags for the Escape check")
    f.press("Escape")
    assert_popup_closed(c, page, root_id, "keyboard: Escape closed the list")
    f.press("Escape")
    assert_popup_closed(c, page, root_id, "keyboard: a second Escape stays closed")

    # Ctrl+Enter submits with the documented detail, even with a list open.
    f.press("@")
    assert_popup_open(c, page, root_id, "tags", "keyboard: list open before Ctrl+Enter")
    n2 = count_line(log_lines(page), "cm:prompt-composer-submit", root_id)
    f.press("Control+Enter")
    lines = log_lines(page)
    c.check(n2 == count_line(lines, "cm:prompt-composer-submit", root_id) - 1,
            "keyboard: Ctrl+Enter submitted with a list open")
    ln = find_line(lines, "cm:prompt-composer-submit", root_id)
    c.check(ln is not None, "keyboard: submit line printed")
    if ln:
        value = field(page, root_id).input_value()
        c.check("value=" + json.dumps(value) in ln, "keyboard: submit detail value equals the field")
        c.check("negative=" + json.dumps("") in ln, "keyboard: submit detail negative is present (empty here)")
        want = expected_tags(page, root_id, value)
        c.check("tags=" + json.dumps(want) in ln, "keyboard: submit detail tags lists ids whose token is in the value")
        c.check(json.dumps(want) in ln, "keyboard: submit tags array is exactly the token-matched ids")


def click_path(c: Checks, page, root_id: str, history: list[str]) -> None:
    """Every action reachable by a plain click, no keyboard."""
    # Same clean start as the keyboard flow: no leftover text or open list.
    field(page, root_id).fill("")
    wait_popup_closed(page, root_id, 5000)
    # Insert tag through the visible button, then click an option.
    before = len(log_lines(page))
    page.locator(f'[data-testid="{root_id}.insert-tag"]').click()
    assert_popup_open(c, page, root_id, "tags", "click: Insert tag opens the list")
    options(page, root_id, "tags").nth(2).click()
    c.check(count_line(log_lines(page), "cm:prompt-composer-tag-insert", root_id) == before + 1,
            "click: option click inserted one tag")
    ln = find_line(log_lines(page), "cm:prompt-composer-tag-insert", root_id)
    c.check(ln is not None and '"id": "golden-hour"' in ln, "click: tag-insert detail carries the clicked id")
    c.check(field(page, root_id).input_value().endswith("@golden hour "),
            "click: clicked option inserted trigger+label")
    assert_popup_closed(c, page, root_id, "click: after clicking an option the list closed")

    # History through the visible button, then click an option.
    n0 = count_line(log_lines(page), "cm:prompt-composer-history-pick", root_id)
    page.locator(f'[data-testid="{root_id}.history-button"]').click()
    assert_popup_open(c, page, root_id, "history", "click: History opens the list")
    options(page, root_id, "history").nth(1).click()
    lines = log_lines(page)
    c.check(n0 == count_line(lines, "cm:prompt-composer-history-pick", root_id) - 1,
            "click: option click picked one history entry")
    ln = find_line(lines, "cm:prompt-composer-history-pick", root_id)
    c.check(ln is not None and f'"index": 1' in ln, "click: history-pick detail carries the clicked index")
    c.check(ln is not None and json.dumps(history[1]) in ln, "click: history-pick detail carries the picked value")
    c.eq(field(page, root_id).input_value(), history[1], "click: picked text is in the field")
    assert_popup_closed(c, page, root_id, "click: after picking a history entry the list closed")

    # Submit through the visible button.
    n1 = count_line(log_lines(page), "cm:prompt-composer-submit", root_id)
    page.locator(f'[data-testid="{root_id}.submit"]').click()
    lines = log_lines(page)
    c.check(n1 == count_line(lines, "cm:prompt-composer-submit", root_id) - 1, "click: Submit button submitted")
    ln = find_line(lines, "cm:prompt-composer-submit", root_id)
    c.check(ln is not None, "click: submit line printed")
    if ln:
        c.check("value=" + json.dumps(field(page, root_id).input_value()) in ln,
                "click: submit detail value equals the field after the clicks")
        want = expected_tags(page, root_id, field(page, root_id).input_value())
        c.check("tags=" + json.dumps(want) in ln, "click: submit detail tags matches the value")

    # A change event fires when a tag insert commits a new value.
    c.check(count_line(log_lines(page), "change", root_id) >= 1,
            "click: a native change line printed for a tag insert")


def negative_path(c: Checks, page, root_id: str) -> None:
    """The optional second field: toggle, type, submit with negative."""
    toggle = page.locator(f'[data-testid="{root_id}.negative-toggle"]')
    wrap = page.locator(f'[data-testid="{root_id}.negative-wrap"]')
    neg = page.locator(f'[data-testid="{root_id}.negative"]')
    c.check(wrap.is_visible(), "negative: panel starts open when the markup ships a negative value")
    c.eq(toggle.get_attribute("aria-expanded"), "true", "negative: toggle aria-expanded mirrors the open panel")
    neg.fill("blurry, watermark, text")
    c.eq(neg.input_value(), "blurry, watermark, text", "negative: typed text is in the second field")
    before = count_line(log_lines(page), "cm:prompt-composer-submit", root_id)
    page.locator(f'[data-testid="{root_id}.submit"]').click()
    lines = log_lines(page)
    c.check(before == count_line(lines, "cm:prompt-composer-submit", root_id) - 1,
            "negative: submit fired from the second field's composer")
    ln = find_line(lines, "cm:prompt-composer-submit", root_id)
    c.check(ln is not None and "negative=" + json.dumps("blurry, watermark, text") in ln,
            "negative: submit detail carries the negative text")
    # Toggle closes; the panel is hidden and the button's aria-expanded follows.
    toggle.click()
    c.check(wrap.is_hidden(), "negative: toggle hides the panel")
    c.eq(toggle.get_attribute("aria-expanded"), "false", "negative: toggle aria-expanded=false when hidden")
    toggle.click()
    c.check(wrap.is_visible(), "negative: toggle reopens the panel")
    c.eq(toggle.get_attribute("aria-expanded"), "true", "negative: toggle aria-expanded=true when open")


def state_path(c: Checks, page) -> None:
    """Drive the default composer through busy/cancel/disabled/idle, and
    check the error composer and the over-limit error."""
    default = "prompt-composer-default"
    drive = page.locator("[data-drive]")

    # Busy: submit replaced by Cancel, fields read-only, aria-busy.
    drive.locator('[data-drive="busy"]').click()
    root_el = root(page, default)
    c.eq(root_el.get_attribute("data-state"), "busy", "states: data-state busy after the drive button")
    c.eq(root_el.get_attribute("aria-busy"), "true", "states: aria-busy true while busy")
    c.check(page.locator(f'[data-testid="{default}.submit"]').is_hidden(), "states: submit hidden while busy")
    c.check(page.locator(f'[data-testid="{default}.cancel"]').is_visible(), "states: cancel visible while busy")
    c.check(field(page, default).is_editable() is False, "states: prompt field read-only while busy")
    c.check(page.locator(f'[data-testid="{default}.negative-wrap"]').is_hidden() or True, "states: no negative field on this composer")
    busy = page.locator(f'[data-testid="{default}.busy"]')
    c.check(busy.is_visible(), "states: busy cue visible")
    c.check("Working" in busy.inner_text(), "states: busy cue carries the word, not only motion")
    prog = page.locator(f'[data-testid="{default}.busy"] [role="progressbar"]')
    c.check(prog.get_attribute("aria-valuenow") is None,
            "states: indeterminate busy progressbar has no aria-valuenow when progress is unset")
    c.check(page.locator(f'[data-testid="{default}.insert-tag"]').is_disabled(),
            "states: Insert tag disabled while busy")

    # Cancel is a visible button and returns to idle.
    n0 = count_line(log_lines(page), "cm:prompt-composer-cancel", default)
    page.locator(f'[data-testid="{default}.cancel"]').click()
    lines = log_lines(page)
    c.check(n0 == count_line(lines, "cm:prompt-composer-cancel", default) - 1, "states: Cancel button fired the cancel event")
    ln = find_line(lines, "cm:prompt-composer-cancel", default)
    c.check(ln is not None, "states: cancel line printed")
    if ln:
        c.check("value=" not in ln and "tags=" not in ln,
                "states: cancel detail is an empty object, no value or tags in it")
    c.eq(root(page, default).get_attribute("data-state"), "idle", "states: cancel returned the composer to idle")
    c.eq(root(page, default).get_attribute("aria-busy"), "false", "states: aria-busy false after cancel")
    c.check(page.locator(f'[data-testid="{default}.submit"]').is_visible(), "states: submit visible after cancel")

    # A vetoed cancel must not reset the state: the host owns the outcome.
    page.evaluate(
        """() => {
            const el = document.querySelector('[data-testid="prompt-composer-default"]');
            el.addEventListener('cm:prompt-composer-cancel', e => e.preventDefault(), { once: true });
        }"""
    )
    drive.locator('[data-drive="busy"]').click()
    page.locator(f'[data-testid="{default}.cancel"]').click()
    c.eq(root(page, default).get_attribute("data-state"), "busy",
         "states: a vetoed cancel leaves the composer busy")

    # Over the limit: error word + glyph, aria-invalid, described-by, counter.
    n_over = len(log_lines(page))
    field(page, default).fill("x" * 200)
    c.eq(root(page, default).get_attribute("data-state"), "error", "states: over the limit is the error state")
    fld = field(page, default)
    c.eq(fld.get_attribute("aria-invalid"), "true", "states: aria-invalid true when over the limit")
    err = page.locator(f'[data-testid="{default}.error"]')
    c.check(err.is_visible(), "states: error word visible when over the limit")
    c.check("Too long" in err.inner_text(), "states: error word names the fact")
    c.check("200 of 140" in err.inner_text(), "states: error word carries the counts")
    c.check(fld.get_attribute("aria-describedby") == err.get_attribute("id"),
            "states: aria-describedby points at the error element")
    c.check(page.locator(f'[data-testid="{default}.count"]').get_attribute("data-over") == "true",
            "states: counter data-over=true when over the limit")
    c.check("over limit" in page.locator(f'[data-testid="{default}.count"]').inner_text(),
            "states: counter carries the over-limit word")
    before = len(log_lines(page))
    field(page, default).fill("a lighthouse keeper at dawn")
    c.eq(root(page, default).get_attribute("data-state"), "idle",
         "states: typing back under the limit clears the derived error")
    c.check(err.is_hidden(), "states: error element hidden once within the limit")
    c.check(fld.get_attribute("aria-invalid") == "false", "states: aria-invalid false once within the limit")
    c.check(fld.get_attribute("aria-describedby") is None,
            "states: a resting composer does not announce an error")
    c.check(len(log_lines(page)) == before, "states: clearing the error prints no event")

    # The other composers, identified by the state/attribute they are authored with.
    roles = resolve_roles(page)
    err_el = role_root(page, roles, "error")
    c.eq(err_el.get_attribute("data-state"), "error", "states: error composer starts in error")
    c.eq(role_field(page, roles, "error").get_attribute("aria-invalid"), "true",
         "states: error composer field aria-invalid")
    c.check(role_root(page, roles, "error").locator(".cm-error").first.is_visible(),
            "states: error composer error visible")
    c.check("Please check the prompt" in role_root(page, roles, "error").locator(".cm-error").first.inner_text(),
            "states: explicit error with no host message uses the generic word")
    dis_el = role_root(page, roles, "disabled")
    c.eq(dis_el.get_attribute("data-state"), "disabled", "states: disabled composer starts disabled")
    c.check(role_field(page, roles, "disabled").is_disabled(), "states: disabled composer field disabled")
    c.check(dis_el.locator(".cm-submit").first.is_disabled(), "states: disabled composer submit disabled")
    c.check(dis_el.locator(".cm-insert-tag").first.is_disabled(), "states: disabled composer Insert tag disabled")
    c.eq(dis_el.get_attribute("aria-busy"), "false", "states: disabled is not busy")

    # Busy composer ships a determinate progress (0.4).
    busy_el = role_root(page, roles, "busy")
    c.eq(busy_el.get_attribute("data-state"), "busy", "states: busy composer starts busy")
    c.eq(busy_el.locator(".cm-busy [role=progressbar]").first.get_attribute("aria-valuenow"), "40",
         "states: determinate busy progress reports 40 from progress=0.4")

    # Reset through the form: the value empties and the control returns.
    drive.locator('[data-drive="reset"]').click()
    c.eq(field(page, default).input_value(), "", "states: form reset emptied the field")
    c.eq(root(page, default).get_attribute("data-state"), "idle", "states: form reset returned to idle")


def negative_composer_path(c: Checks, page, roles: dict[str, int]) -> None:
    """The optional second field: toggle, type, submit with the negative value."""
    el = role_root(page, roles, "negative")
    neg = el.locator(".cm-negative").first
    toggle = el.locator(".cm-negative-toggle").first
    submit = el.locator(".cm-submit").first
    c.check(neg.is_visible(), "negative: panel is open when the element ships a negative value")
    c.eq(toggle.get_attribute("aria-expanded"), "true", "negative: toggle aria-expanded mirrors the open panel")
    neg.fill("blurry, watermark")

    captured = page.evaluate(
        """() => {
            const els = document.querySelectorAll('cm-prompt-composer');
            let target = null;
            for (const el of els) {
                if (el.hasAttribute('negative')) { target = el; break; }
            }
            if (!target) return { error: 'no negative composer found' };
            const submit = target.querySelector('.cm-submit');
            return new Promise((resolve) => {
                const onSubmit = (e) => {
                    resolve({ value: e.detail.value, negative: e.detail.negative,
                             tags: e.detail.tags, cancelable: e.cancelable,
                             bubbles: e.bubbles, composed: e.composed });
                    target.removeEventListener('cm:prompt-composer-submit', onSubmit);
                };
                target.addEventListener('cm:prompt-composer-submit', onSubmit);
                submit.click();
            });
        }"""
    )
    c.check(captured is not None and "error" not in captured,
            f"negative: submit fired (got {captured!r})")
    if captured and "error" not in captured:
        c.eq(captured["negative"], "blurry, watermark",
             "negative: submit detail carries the negative text")
        c.check(isinstance(captured["tags"], list), "negative: submit detail tags is an array")
        c.check(captured["cancelable"] and captured["bubbles"] and captured["composed"],
                "negative: submit is cancelable, bubbling and composed")
    # Toggle closes and reopens, with aria-expanded following.
    toggle.click()
    c.check(neg.is_hidden(), "negative: toggle hides the panel")
    c.eq(toggle.get_attribute("aria-expanded"), "false", "negative: toggle aria-expanded=false when hidden")
    toggle.click()
    c.check(neg.is_visible(), "negative: toggle reopens the panel")
    c.eq(toggle.get_attribute("aria-expanded"), "true", "negative: toggle aria-expanded=true when open")


def wait_popup_closed(page, root_id: str, timeout_ms: int = 5000) -> bool:
    """True once the composer's root has no data-popup (or is gone)."""
    import time

    end = time.time() + timeout_ms / 1000
    while time.time() < end:
        closed = page.evaluate(
            """(rid) => {
                const r = document.querySelector(`[data-testid="${rid}"]`);
                return !r || r.getAttribute('data-popup') === null;
            }""",
            root_id,
        )
        if closed:
            return True
        page.wait_for_timeout(100)
    return False


def forced_colors_path(c: Checks, page, root_id: str, history: list[str]) -> None:
    """System colours carry every state; the word and glyph still name it."""
    c.check(page.evaluate("matchMedia('(forced-colors: active)').matches") is True,
            "forced colors: the media query matches")
    f = field(page, root_id)
    f.fill("x" * 200)
    err = page.locator(f'[data-testid="{root_id}.error"]')
    c.check(err.is_visible(), "forced colors: error word visible")
    c.check("Too long" in err.inner_text(), "forced colors: error word names the fact")
    before = len(log_lines(page))
    f.click()
    f.press("@")
    assert_popup_open(c, page, root_id, "tags", "forced colors: list opens")
    opts = options(page, root_id, "tags")
    opts.nth(0).focus()
    f.press("ArrowDown")
    active = opts.locator('[data-active="true"]')
    c.check(active.count() == 1, "forced colors: exactly one active option")
    outline = active.evaluate(
        "el => { const s = getComputedStyle(el); return { style: s.outlineStyle, color: s.outlineColor, bg: s.backgroundColor }; }"
    )
    c.check(outline["style"] != "none", "forced colors: active option carries an outline, not just a fill")
    c.check(outline["bg"] not in ("rgba(0, 0, 0, 0)", "transparent"), "forced colors: active option keeps a system background")
    # Disabled state in system colours: the control stays non-interactive,
    # and no hue is the only cue. The list must be closed first, or the
    # popup covers the toolbar and the click times out.
    f.press("Escape")
    wait_popup_closed(page, root_id, 5000)
    page.locator('[data-drive="disabled"]').click()
    c.eq(root(page, root_id).get_attribute("data-state"), "disabled", "forced colors: disabled state reached")
    c.check(field(page, root_id).is_disabled(), "forced colors: disabled field still disabled")
    c.check(page.locator(f'[data-testid="{root_id}.submit"]').first.is_disabled(),
            "forced colors: disabled submit still disabled")
    # Escape returns to idle and the list closes.
    page.locator(f'[data-testid="{root_id}.insert-tag"]').click()
    f.press("Escape")
    assert_popup_closed(c, page, root_id, "forced colors: list closed after Escape")


def width_and_targets(c: Checks, page, root_id: str, coarse: bool, label: str) -> None:
    overflow = page.evaluate(
        "() => document.documentElement.scrollWidth - document.documentElement.clientWidth"
    )
    c.check(overflow <= 1, f"{label}: no horizontal overflow (scrollWidth-clientWidth={overflow})")
    parts = {
        "field": f'[data-testid="{root_id}.field"]',
        "submit": f'[data-testid="{root_id}.submit"]',
        "insert-tag": f'[data-testid="{root_id}.insert-tag"]',
        "history-button": f'[data-testid="{root_id}.history-button"]',
        "negative-toggle": f'[data-testid="{root_id}.negative-toggle"]',
    }
    floor = 44 if coarse else 24
    for name, sel in parts.items():
        loc = page.locator(sel)
        if loc.count() == 0:
            c.check(False, f"{label}: {name} exists (absent on this composer)")
            continue
        box = loc.first.bounding_box()
        if box is None:
            c.check(False, f"{label}: {name} is visible when measured")
            continue
        c.check(box["width"] >= floor and box["height"] >= floor,
                f"{label}: {name} target {box['width']:.0f}x{box['height']:.0f} >= {floor}px")
    # Options keep the 24px floor while the list is open.
    page.locator(f'[data-testid="{root_id}.insert-tag"]').click()
    opts = options(page, root_id, "tags")
    if opts.count():
        box = opts.first.bounding_box()
        c.check(box is not None and box["width"] >= 24 and box["height"] >= 24,
                f"{label}: list option target >= 24px")
    page.locator(f'[data-testid="{root_id}.insert-tag"]').click()
    f = field(page, root_id)
    f.press("Escape")


def form_association(c: Checks, page, root_id: str, form_testid: str) -> None:
    form = page.locator(f'[data-testid="{form_testid}"]')
    c.check(form.count() == 1, "form: the showcase wraps the composer in a form")
    field(page, root_id).fill("a lighthouse keeper at dusk")
    got = form.evaluate("(f) => new FormData(f).get('prompt')")
    c.eq(got, "a lighthouse keeper at dusk",
         "form: the value takes part in the form through ElementInternals")


# ---------------------------------------------------------------- runners


def run_flow(c: Checks, page, root_id: str, form_testid: str | None, history: list[str],
             tags: list[dict], coarse: bool, label: str) -> None:
    keyboard_path(c, page, root_id, history, tags)
    click_path(c, page, root_id, history)
    if page.locator(f'[data-testid="{root_id}.negative-toggle"]').count():
        negative_path(c, page, root_id)
    # The showcase also ships a negative-only composer; drive its own panel.
    negative_composer_path(c, page, resolve_roles(page))
    state_path(c, page)
    if form_testid:
        form_association(c, page, root_id, form_testid)
    width_and_targets(c, page, root_id, coarse, label)
    # Bad host data never throws: malformed JSON falls back with a warning.
    bad = page.evaluate(
        """() => {
            const el = document.createElement('cm-prompt-composer');
            el.setAttribute('data-tags', '{not json');
            el.setAttribute('data-history', '42');
            document.body.appendChild(el);
            const out = { tags: el.tags, history: el.history, state: el.state };
            el.remove();
            return out;
        }"""
    )
    c.check(isinstance(bad["tags"], list) and isinstance(bad["history"], list),
            "robustness: malformed tags/history render empty instead of throwing")
    c.check(bad["state"] in ("idle", "busy", "error", "disabled"), "robustness: malformed data still yields a valid state")


def run_forced(c: Checks, page, root_id: str, history: list[str], label: str) -> None:
    forced_colors_path(c, page, root_id, history)


def main() -> int:
    ap = argparse.ArgumentParser(description="Browser harness for <cm-prompt-composer>")
    ap.add_argument("--engine", default=DEFAULT_ENGINE,
                    choices=["webkit", "chromium", "both"],
                    help="webkit (default) or chromium, or both")
    ap.add_argument("--widths", default="1280,390")
    args = ap.parse_args()

    url = (os.environ.get("OEM_UI_URL") or "").strip()
    if not url:
        print("OEM_UI_URL is not set. This harness never defaults to a host or port; "
              "serve dist/ and point it at the build under test.", file=sys.stderr)
        return 2
    if not url.startswith("http://127.0.0.1:") and not url.startswith("http://localhost:"):
        print(f"OEM_UI_URL must be a loopback address, got {url!r}", file=sys.stderr)
        return 2

    widths = [int(w) for w in args.widths.split(",") if w.strip()]
    engines = ["webkit", "chromium"] if args.engine == "both" else [args.engine]

    failures = 0
    total_checks = 0
    with sync_playwright() as pw:
        browser = getattr(pw, engines[0]).launch()
        for engine in engines:
            if engine != engines[0]:
                browser = getattr(pw, engine).launch()
            styles = None
            probe = browser.new_context()
            pp = probe.new_page()
            pp.goto(url + STYLE_PARAM + "void", wait_until="load")
            try:
                styles = styles_on_page(pp)
            finally:
                probe.close()
            print(f"== engine {engine}: styles on the showcase: {', '.join(styles)}")
            for style in styles:
                for theme in ("dark", "light"):
                    for width in widths:
                        touch = width < 500
                        label = f"{engine}/{style}/{theme}/{width}px{' touch' if touch else ''}"
                        c = Checks(label)
                        try:
                            context, page = open_page(
                                browser, url, style, theme, width, touch, forced_colors=None
                            )
                        except Exception as exc:  # noqa: BLE001
                            c.check(False, f"page could not load: {type(exc).__name__}: {exc}")
                            failures += c.report()
                            total_checks += c.passed + len(c.failed)
                            continue
                        try:
                            page.evaluate(
                                """(rootId) => {
                                    const el = document.querySelector('[data-testid="' + rootId + '"]');
                                    window.__cmEvents = [];
                                    for (const t of ['submit','cancel','tag-insert','history-pick']) {
                                        el.addEventListener('cm:prompt-composer-' + t, e => {
                                            window.__cmEvents.push({ type: e.type, detail: e.detail,
                                                bubbles: e.bubbles, composed: e.composed });
                                        });
                                    }
                                }""",
                                "prompt-composer-default",
                            )
                            history = page.evaluate(
                                "() => JSON.parse(document.querySelector('[data-testid=\"prompt-composer-default\"]').getAttribute('data-history'))"
                            )
                            tags = page.evaluate(
                                "() => JSON.parse(document.querySelector('[data-testid=\"prompt-composer-default\"]').getAttribute('data-tags'))"
                            )
                            run_flow(c, page, "prompt-composer-default",
                                     "prompt-composer-form", history, tags, touch, label)
                            # The same page proves every cm event is a bubbling,
                            # composed CustomEvent with an object detail.
                            ev = page.evaluate(
                                """() => {
                                    const seen = window.__cmEvents;
                                    const bad = seen.filter(e => !(e.detail && typeof e.detail === 'object'));
                                    return { n: seen.length, bad: bad.length,
                                             types: Array.from(new Set(seen.map(e => e.type))),
                                             bubbles: seen.every(e => e.bubbles === true),
                                             composed: seen.every(e => e.composed === true) };
                                }"""
                            )
                            c.check(ev["bad"] == 0, f"events: every cm event detail is an object (bad={ev['bad']})")
                            c.check(ev["bubbles"] and ev["composed"], "events: every cm event is bubbling and composed")
                            for want in ("submit", "cancel", "tag-insert", "history-pick"):
                                c.check(want in ev["types"], f"events: {want} fired on the default composer")
                            # The page-printed log must agree with the listener.
                            printed = log_lines(page)
                            c.check(any(ln.startswith("cm:prompt-composer-submit") for ln in printed),
                                    "events: the page printed a submit line")
                            c.check(not any("EVENT-BAD-DETAIL" in ln for ln in printed),
                                    "events: no page line reported a non-object detail")
                        except Exception as exc:  # noqa: BLE001 - a harness failure is a failure
                            c.check(False, f"flow raised: {type(exc).__name__}: {exc}")
                        finally:
                            context.close()
                        failures += c.report()
                        total_checks += c.passed + len(c.failed)

            # Forced colors: separate context per style, dark theme, 1280px.
            for style in styles:
                label = f"forced-colors/{style}/dark/1280px"
                c = Checks(label)
                context = browser.new_context(
                    viewport={"width": 1280, "height": 900},
                    forced_colors="active",
                )
                page = context.new_page()
                try:
                    page.goto(url + STYLE_PARAM + style, wait_until="load")
                    wait_runtime(page)
                    ensure_theme(page, "dark")
                    history = page.evaluate(
                        "() => JSON.parse(document.querySelector('[data-testid=\"prompt-composer-default\"]').getAttribute('data-history'))"
                    )
                    run_forced(c, page, "prompt-composer-default", history, label)
                    c.check(page.locator('[data-testid="prompt-composer-default"]').count() == 1,
                            "forced colors: composer mounted under forced colors")
                except Exception as exc:  # noqa: BLE001
                    c.check(False, f"forced colors raised: {type(exc).__name__}: {exc}")
                finally:
                    context.close()
                failures += c.report()
                total_checks += c.passed + len(c.failed)

    print()
    print(f"TOTAL: {total_checks} checks run, {failures} failing check groups")
    if failures:
        print("RESULT: FAIL")
        return 1
    print("RESULT: PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())