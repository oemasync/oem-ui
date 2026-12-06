#!/usr/bin/env python3
"""Dump the computed style of every `.cm-*` element on the built showcase.

WHY THIS EXISTS. Slice S4 replaces literal values in components.css with
`var()` hooks (a font, a radius set, a case, a tracking multiplier, a
leading, a weight, a fill pair). The refactor is only correct if it is
INVISIBLE: the computed style of every component must be byte-identical
before and after, in both themes, at a phone and a desktop width.

A passing build proves nothing about that, and neither does a contract
scan: both read the SOURCE, and the whole risk here is a value that used
to be `0` now resolving to something else at computed-value time. So this
reads the ENGINE instead.

What it records, per page: every element whose class list contains a
`cm-` class, keyed by its position in the document (a stable path of
child indices, so a re-ordered fixture is a diff rather than a silent
match), plus every `::before`/`::after` that actually generates content.
For each one it records the properties S4 can move - font, radius, case,
tracking, leading, weight, fills, borders, geometry - and the custom
properties themselves, so a hook that resolves to a different value is
visible even where no component reads it yet.

Usage:
    OEM_UI_URL=http://127.0.0.1:4321/ python3 tests/dump-computed.py out.json

`OEM_UI_URL` is REQUIRED and is never defaulted: a harness that falls back
to its own URL measures some other build, which is the one failure mode
that makes this file worse than useless.
"""

import json
import os
import sys

from playwright.sync_api import sync_playwright

URL = os.environ.get("OEM_UI_URL", "").strip()

OUT = sys.argv[1] if len(sys.argv) > 1 else "dump-computed.json"
DIFF = sys.argv[2] if len(sys.argv) > 2 else ""

# The style to measure. `void` is today's single-style build: on master the
# showcase declares no style at all, and on a style branch the guard reads
# this key and paints the void look - so one dump is comparable against the
# other. A page that does not know the key ignores it.
STYLE = os.environ.get("OEM_UI_STYLE", "void").strip()

# The properties the hook rename can move. Everything here is a computed
# value, so `0`, `0px` and `var(--radius)` that resolves to `0px` all
# read the same - which is exactly the equivalence being proved.
PROPS = [
    "font-family", "font-size", "font-weight", "font-style", "font-variant-numeric",
    "font-feature-settings", "font-kerning", "letter-spacing", "word-spacing",
    "text-transform", "line-height", "text-indent", "text-align", "text-decoration",
    "white-space", "overflow-wrap", "word-break",
    "color", "background-color", "background-image", "border-top-color",
    "border-top-width", "border-top-style", "border-top-left-radius",
    "border-top-right-radius", "border-bottom-left-radius", "border-bottom-right-radius",
    "border-radius", "outline-color", "outline-width", "outline-style", "outline-offset",
    "box-shadow", "text-shadow", "fill", "stroke", "opacity", "visibility",
    "display", "position", "width", "height", "min-width", "min-height",
    "max-width", "max-height", "margin-top", "margin-right", "margin-bottom",
    "margin-left", "padding-top", "padding-right", "padding-bottom", "padding-left",
    "gap", "row-gap", "column-gap", "flex-direction", "flex-wrap", "align-items",
    "justify-content", "grid-template-columns", "grid-template-rows",
    "vertical-align", "list-style-type", "content", "animation-name",
    "transition-property", "transform",
]

# The hooks S4 introduces, plus the ones it re-values indirectly. Read on
# the element so a subtree that resolves one differently is a diff.
TOKENS = [
    "--font-ui", "--font-mono", "--font-body", "--radius", "--radius-sm",
    "--radius-lg", "--radius-pill", "--label-case", "--control-case",
    "--label-track", "--control-track", "--leading-body", "--head-weight",
    "--font-features", "--primary", "--primary-fg", "--control-hover-bg",
    "--control-hover-fg", "--ink", "--bg",
]

PSEUDO = ["before", "after", "marker", "placeholder", "selection"]


def collect(page):
    return page.evaluate(
        """([props, tokens, pseudo]) => {
  const out = {};

  /* A path of child indices from <html>, so the key is the element's
     POSITION and not its class: two `.cm-row`s stay two entries, and a
     fixture that gains a node shifts the tail instead of colliding. */
  const pathOf = (el) => {
    const parts = [];
    let n = el;
    while (n && n.parentElement) {
      parts.unshift(Array.prototype.indexOf.call(n.parentElement.children, n));
      n = n.parentElement;
    }
    return parts.join('.');
  };

  const all = document.querySelectorAll('*');
  for (const el of all) {
    const cls = el.getAttribute('class');
    if (!cls) continue;
    const cm = cls.split(/\\s+/).filter((c) => c.startsWith('cm-'));
    if (cm.length === 0) continue;

    const cs = getComputedStyle(el);
    /* The text is recorded, not graded: a width is a function of the string
       inside it, so two runs of the SAME build can differ by a few px if a
       demo renders a clock. Having it here makes that visible as content
       drift instead of a phantom style diff. */
    const rec = {
      tag: el.tagName.toLowerCase(),
      cls: cm.join(' '),
      text: (el.textContent || '').trim(),
      p: {},
      t: {},
    };
    for (const p of props) rec.p[p] = cs.getPropertyValue(p);
    for (const t of tokens) rec.t[t] = cs.getPropertyValue(t).trim();
    out[pathOf(el)] = rec;

    /* A pseudo-element with no content generates no box, so its computed
       style is meaningless (and differs by engine for no reason). */
    for (const which of pseudo) {
      const pcs = getComputedStyle(el, '::' + which);
      const content = pcs.getPropertyValue('content');
      if (!content || content === 'none' || content === 'normal') continue;
      const prec = { p: {}, t: {} };
      for (const p of props) prec.p[p] = pcs.getPropertyValue(p);
      for (const t of tokens) prec.t[t] = pcs.getPropertyValue(t).trim();
      out[pathOf(el) + '::' + which] = prec;
    }
  }
  return out;
}""",
        [PROPS, TOKENS, PSEUDO],
    )


def report_diff(left_path, right_path):
    """Print every computed-value difference between two dumps.

    A key present in one dump only is a fixture difference (a node added or
    removed), which is reported as such - it is not a style diff, but it has
    to be visible rather than silently ignored.
    """
    left = json.load(open(left_path))
    right = json.load(open(right_path))
    total = 0
    for page in sorted(set(left) | set(right)):
        a = left.get(page, {})
        b = right.get(page, {})
        added = sorted(set(b) - set(a))
        removed = sorted(set(a) - set(b))
        for k in removed:
            print('%s: node REMOVED %s (%s)' % (page, k, a[k].get('cls')))
        for k in added:
            print('%s: node ADDED   %s (%s)' % (page, k, b[k].get('cls')))
        moved = 0
        for key in sorted(set(a) & set(b)):
            for section in ('p', 't'):
                pa = a[key].get(section, {})
                pb = b[key].get(section, {})
                for prop in sorted(set(pa) | set(pb)):
                    if pa.get(prop) != pb.get(prop):
                        # No line cap: a truncated diff is the one failure
                        # mode that makes this file worse than useless -
                        # the audit could not classify what it could not
                        # see. The full diff goes to stdout, and the caller
                        # redirects it to a file.
                        print('%s: %s %s %s: %r -> %r'
                              % (page, key, a[key].get('cls'), prop,
                                 pa.get(prop), pb.get(prop)))
                        moved += 1
        total += moved
        print('%s: %d property differences, %d nodes added, %d removed'
              % (page, moved, len(added), len(removed)))
    print('\nTOTAL %d property differences' % total)
    return 1 if total else 0


def main():
    if DIFF:
        return report_diff(OUT, DIFF)
    result = {}
    with sync_playwright() as pw:
        browser = pw.webkit.launch()
        for width in (390, 1280):
            for theme in ("dark", "light"):
                page = browser.new_page(viewport={"width": width, "height": 900})
                page.set_default_timeout(120000)
                # The theme arrives the way a returning visitor's choice does:
                # the guard reads localStorage and writes data-theme. An init
                # script that set the attribute directly would run BEFORE the
                # parser creates <html>, so documentElement would be null and
                # the call would throw silently - which is how the first
                # version of this file measured "light" four times and reported
                # a dark --bg for every one of them.
                page.add_init_script(
                    "try { localStorage.setItem('cm-theme', %s);"
                    " localStorage.setItem('cm-style', %s); } catch (e) {}"
                    % (json.dumps(theme), json.dumps(STYLE))
                )
                # A loaded host can take far longer than Playwright's 30s
                # default to fire `load`; a navigation timeout is a HOST
                # result, not a diff, so the budget is generous and the
                # failure names the width and theme.
                page.goto(URL, wait_until="load", timeout=180000)
                # The webfonts are a separate request from the document, so
                # "load" does not mean they are in. A row title measured
                # before JetBrains Mono lands is measured in the fallback
                # face and comes out ~10px wider - a difference between two
                # runs of the SAME build. Wait for the font set, not a
                # guess at how long the network takes.
                page.wait_for_function("document.fonts.status === 'loaded'")
                # Freeze every animation and transition, then settle. The
                # showcase has a caret blink, a few spinners and a chart
                # that animates in; sampled at an arbitrary moment their
                # computed transform/opacity is a phase, not a value, and
                # two runs of the SAME build would differ. A hook rename
                # must be invisible, so the instrument has to be still.
                page.add_style_tag(
                    content="*, *::before, *::after { animation: none !important;"
                    " transition: none !important; caret-color: transparent !important; }"
                )
                # The relative-time demos (`data-cm-ago`) render their text
                # from a `datetime` baked in at BUILD time, so the string - and
                # therefore the width of the row title that holds it - depends
                # on how long ago the build was. Two builds minutes apart
                # disagree by a few px with byte-identical CSS. Pin both the
                # text and the clock so the specimen is the same object in
                # every run; this is content, not style.
                page.evaluate(
                    """
                    for (const t of document.querySelectorAll('[data-cm-ago]')) {
                      t.textContent = '5m ago';
                    }
                    """
                )
                page.wait_for_timeout(400)
                # A dump of the wrong theme is worse than no dump: it is
                # byte-comparable and wrong, so the light half of the proof
                # would pass against a dark page. Fail loudly instead.
                got = page.evaluate(
                    "document.documentElement.getAttribute('data-theme') || 'dark'"
                )
                if got != theme:
                    raise SystemExit(
                        "%d/%s: the page is in the %s theme, not %s"
                        % (width, theme, got, theme)
                    )
                result["%d/%s" % (width, theme)] = collect(page)
                page.close()
        browser.close()

    with open(OUT, "w") as fh:
        json.dump(result, fh, indent=1, sort_keys=True)
    n = sum(len(v) for v in result.values())
    print("%s: %d pages, %d entries" % (OUT, len(result), n))


if __name__ == "__main__":
    main()
