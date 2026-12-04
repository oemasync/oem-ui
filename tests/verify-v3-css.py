#!/root/.venvs/mau/bin/python
"""Browser proof for the fix/v3-css batch: eleven CSS defects from the
2026-12-03 live audit of ui.mrx.sh.

Every assertion here is a MEASUREMENT of the thing the audit measured, and
each one FAILS on origin/master's build:

  H5  a non-scrolling .cm-scroll-fade box shows its last 40px (the TOUCHES
      column of #states) instead of fading it out
  H4  .cm-shimmer text has a readable ink (was: color:transparent, so the
      gradient's own currentColor was transparent too)
  H6  the artwork overlay's "S2 · E4" and its 1080p chip clear 4.5:1 in the
      LIGHT theme (was #111 on #242424)
  M1  at 390 on a coarse pointer the message toolbar does not overlap the
      author line, and the text column is the majority of the row
  M2  a long .cm-spec__label is not clipped mid-token at 1440
  M3  the grouped-rail "nested list" specimen renders its links at 390
  M4  #prosetable keeps table layout: its last column is not clipped and
      the table does not overflow its box
  M6  the #shortcuts instruction paragraph wraps to more than one line
  L2  an attachment badge's label fits inside its own box
  L3  the $ glyph in a .cm-field .cm-search__input does not overlap the
      placeholder's first letter
  L5  print renders the scroller's rows (content-visibility: visible)

The page comes from OEM_UI_URL and never from a default: a harness with a
built-in URL measures some other build, which is the one failure mode that
makes a harness worse than useless.
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

URL = os.environ.get("OEM_UI_URL", "").strip()
if not URL:
    sys.exit("OEM_UI_URL is required (the built showcase to measure)")

results = []


def check(name, ok, detail=None):
    results.append((name, bool(ok)))
    print(("ok   " if ok else "FAIL ") + name
          + ((" :: " + json.dumps(detail)) if detail is not None else ""))


def theme_page(browser, width, height, theme, touch):
    page = browser.new_page(viewport={"width": width, "height": height},
                            has_touch=touch, is_mobile=touch)
    # The theme arrives the way a returning visitor's choice does: the guard
    # reads localStorage and writes data-theme. An init script that set the
    # attribute directly would run before <html> exists.
    page.add_init_script(
        "try { localStorage.setItem('cm-theme', %s); } catch (e) {}"
        % json.dumps(theme))
    page.goto(URL, wait_until="load")
    page.wait_for_function("document.fonts.status === 'loaded'")
    page.wait_for_timeout(250)
    got = page.evaluate(
        "document.documentElement.getAttribute('data-theme') || 'dark'")
    if got != theme:
        raise SystemExit("%d/%s: the page is in the %s theme, not %s"
                         % (width, theme, got, theme))
    return page


with sync_playwright() as pw:
    browser = pw.chromium.launch()

    # ---------------- H5: the scroll-fade rest state ----------------
    for theme in ("dark", "light"):
        page = theme_page(browser, 1440, 900, theme, False)
        page.goto(URL + "#states", wait_until="load")
        page.wait_for_timeout(400)
        m = page.evaluate("""() => {
  const wrap = document.querySelector('#states .cm-table-wrap');
  if (!wrap) return null;
  const cs = getComputedStyle(wrap);
  const cells = wrap.querySelectorAll('.cm-table__num');
  const last = cells.length ? cells[cells.length - 1] : null;
  return {
    client: wrap.clientWidth, scroll: wrap.scrollWidth,
    on: cs.getPropertyValue('--sf-on').trim(),
    mask: cs.maskImage || cs.webkitMaskImage,
    lastText: last ? last.textContent.trim() : null,
  };
}""")
        check("H5 %s: the surfaces table has something to measure" % theme,
              m is not None, m)
        if m:
            check("H5 %s: the table does NOT overflow, so no edge is cut" % theme,
                  m["scroll"] <= m["client"] + 1, m)
            # --sf-on is 1 only while the scroll timeline is DRIVING the
            # element. A box whose content fits has an inactive timeline,
            # so the guard is 0 and the mask multiplies every fade length
            # by 0 - no fade, no cut. That is the defect, measured.
            check("H5 %s: an inactive timeline fades nothing (--sf-on 0)" % theme,
                  m["on"] == "0", m)
            # Every mask stop must carry the --sf-on multiplier. With the
            # guard at 0 the whole mask is degenerate (every stop at 0 or
            # 100%), which is the no-fade rest.
            # Each stop is `calc(<0 or 100% - > * min(...) * var(--sf-on, 0))`,
            # two `min()` levels deep, so the argument is read by balanced
            # parens rather than by a fixed-width slice.
            raw = m["mask"].replace(" ", "")

            def _arg(i):
                d, j = 0, i + 5
                while j < len(raw):
                    if raw[j] == "(":
                        d += 1
                    elif raw[j] == ")":
                        d -= 1
                        if d == 0:
                            return raw[i + 5:j]
                    j += 1
                return ""

            calcs = [_arg(i) for i in range(len(raw))
                     if raw.startswith("calc(", i)]
            # The shape is `calc(<0 | 100% - (> * min(12%, 40px))`:
            # the guard multiplies the fade LENGTH, so at --sf-on: 0 every
            # stop collapses onto 0 or 100% and nothing is faded.
            import re as _re2
            shape = _re2.compile(r"^(?:\d+%|100%-%()?\(?0\*min\(12%,40px\)|"
                                 r"100%-\(0\*min\(12%,40px\))$")
            check("H5 %s: every mask stop is multiplied by --sf-on" % theme,
                  len(calcs) >= 4 and all(
                      c.startswith("0*min(") or c.startswith("100%-(0*min(")
                      for c in calcs), calcs)
            check("H5 %s: the last numeric cell still holds its value" % theme,
                  (m["lastText"] or "").strip() != "", m)
        page.close()

    # ---------------- H4: the shimmer is readable ----------------
    for theme in ("dark", "light"):
        page = theme_page(browser, 1440, 900, theme, False)
        page.goto(URL + "#utilities", wait_until="load")
        page.wait_for_timeout(400)
        m = page.evaluate("""() => {
  const el = document.querySelector('#utilities .cm-shimmer');
  if (!el) return null;
  const cs = getComputedStyle(el);
  return { color: cs.color, fill: cs.webkitTextFillColor,
           img: cs.backgroundImage.slice(0, 120),
           anim: cs.animationName, text: el.textContent.trim() };
}""")
        check("H4 %s: a shimmer specimen exists" % theme, m is not None, m)
        if m:
            check("H4 %s: the shimmer's `color` is NOT transparent" % theme,
                  "rgba(0, 0, 0, 0)" not in m["color"] and m["color"] != "transparent",
                  m)
            check("H4 %s: the shimmer is animated" % theme,
                  m["anim"] == "cm-shimmer", m)
            check("H4 %s: the gradient is not built from a transparent ink" % theme,
                  "rgba(0, 0, 0, 0)" not in m["img"], m)
        # The chat typing marker, which the audit also named.
        page.goto(URL + "#chat", wait_until="load")
        page.wait_for_timeout(300)
        typing = page.evaluate("""() => {
  const el = [...document.querySelectorAll('.cm-shimmer')]
    .find((n) => /typing/.test(n.textContent || ''));
  if (!el) return null;
  const cs = getComputedStyle(el);
  return { color: cs.color, fill: cs.webkitTextFillColor, anim: cs.animationName };
}""")
        check("H4 %s: the typing marker is readable and animated" % theme,
              typing is not None and "rgba(0, 0, 0, 0)" not in typing["color"]
              and typing["anim"] == "cm-shimmer", typing)
        page.close()

    # ---------------- H6: the artwork overlay contrast ----------------
    def lum(rgb):
        def f(c):
            c = c / 255.0
            return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
        r, g, b = rgb
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)

    def parse_rgb(s):
        nums = [float(x) for x in s[s.index("(") + 1:s.index(")")].replace("/", " ").split(",")[:3]]
        return nums

    def ratio(a, b):
        la, lb = lum(a), lum(b)
        hi, lo = max(la, lb), min(la, lb)
        return (hi + 0.05) / (lo + 0.05)

    for theme in ("dark", "light"):
        page = theme_page(browser, 1440, 900, theme, False)
        page.goto(URL + "#artwork", wait_until="load")
        page.wait_for_timeout(500)
        m = page.evaluate("""() => {
  const out = [];
  for (const ov of document.querySelectorAll('#artwork .cm-artwork__overlay')) {
    const meta = ov.querySelector('.cm-artwork__meta');
    const chip = ov.querySelector('.cm-chip');
    const cs = meta ? getComputedStyle(meta) : null;
    out.push({
      meta: meta ? meta.textContent.trim() : null,
      color: cs ? cs.color : null,
      chip: chip ? getComputedStyle(chip).color : null,
      chipBg: chip ? getComputedStyle(chip).backgroundColor : null,
    });
  }
  return out;
}""")
        check("H6 %s: the artwork section has overlays" % theme, len(m) >= 1, m)
        for row in m:
            if not row["meta"]:
                continue
            fg = parse_rgb(row["color"])
            # The overlay's own scrim is dark; measure against the darkest
            # thing under it (the poster is #242424 under a black wash).
            bg = (36, 36, 36)
            r = ratio(fg, bg)
            check("H6 %s: \"%s\" clears 4.5:1 on the scrim (%.2f:1)" % (theme, row["meta"], r),
                  r >= 4.5, row)
            if row["chip"]:
                c = parse_rgb(row["chip"])
                rc = ratio(c, bg)
                check("H6 %s: the %s chip clears 4.5:1 on the scrim (%.2f:1)"
                      % (theme, row["chip"], rc), rc >= 4.5, row)
        page.close()

    # ---------------- M1: the touch toolbar ----------------
    page = theme_page(browser, 390, 844, "dark", True)
    page.goto(URL + "#msglist", wait_until="load")
    page.wait_for_timeout(500)
    m = page.evaluate("""() => {
  const row = document.querySelector('#msglist .cm-msglist__msg');
  if (!row) return null;
  const acts = row.querySelector('.cm-msglist__actions');
  const body = row.children[2];
  const ar = acts.getBoundingClientRect();
  const br = body.getBoundingClientRect();
  const cs = getComputedStyle(acts);
  const overlap = !(ar.right <= br.left || ar.left >= br.right
                    || ar.bottom <= br.top || ar.top >= br.bottom);
  return {
    pos: cs.position, bg: cs.backgroundColor,
    acts: [ar.left | 0, ar.top | 0, ar.width | 0, ar.height | 0],
    body: [br.left | 0, br.top | 0, br.width | 0, br.height | 0],
    row: [row.getBoundingClientRect().width | 0],
    overlap: overlap,
    cols: getComputedStyle(row).gridTemplateColumns,
  };
}""")
    check("M1: a message row exists at 390 touch", m is not None, m)
    if m:
        check("M1: the toolbar is in flow, not absolutely positioned over the text",
              m["pos"] == "static", m)
        check("M1: the toolbar paints no opaque plate", m["bg"] in ("rgba(0, 0, 0, 0)", "transparent"), m)
        check("M1: the toolbar does not overlap the message body", not m["overlap"], m)
        # The text column must be the majority of the row.
        w = m["body"][2]
        check("M1: the text column is the majority of the row (%d of %d)" % (w, m["row"][0]),
              w * 2 >= m["row"][0], m)
    page.close()

    # ---------------- M2: the spec label is not clipped ----------------
    page = theme_page(browser, 1440, 900, "dark", False)
    page.goto(URL + "#crumbs", wait_until="load")
    page.wait_for_timeout(400)
    m = page.evaluate("""() => {
  const bad = [];
  for (const lab of document.querySelectorAll('#crumbs .cm-spec__label')) {
    const code = lab.querySelector('code') || lab;
    if (code.scrollWidth > code.clientWidth + 1) {
      bad.push({ text: code.textContent.trim(), scroll: code.scrollWidth, client: code.clientWidth });
    }
  }
  return bad;
}""")
    check("M2: no crumb spec label clips its identifier at 1440", len(m) == 0, m)
    page.close()

    # ---------------- M3: the rail specimen renders ----------------
    page = theme_page(browser, 390, 844, "dark", True)
    page.goto(URL + "#nav", wait_until="load")
    page.wait_for_timeout(400)
    m = page.evaluate("""() => {
  const fx = document.querySelector('[data-cm-grouped-rail-fixture]');
  if (!fx) return null;
  const links = fx.querySelectorAll('.cm-header__link');
  const shown = [...links].filter((a) => a.getBoundingClientRect().height > 0).length;
  return { total: links.length, shown: shown };
}""")
    check("M3: the grouped-rail fixture renders its links at 390",
          m is not None and m["total"] > 0 and m["shown"] == m["total"], m)
    page.close()

    # ---------------- M4: the prose table keeps table layout ----------------
    page = theme_page(browser, 1440, 900, "dark", False)
    page.goto(URL + "#prosetable", wait_until="load")
    page.wait_for_timeout(400)
    m = page.evaluate("""() => {
  const t = document.querySelector('#prosetable table.cm-prose-table');
  if (!t) return null;
  const cs = getComputedStyle(t);
  const cells = t.querySelectorAll('tbody tr:first-child td');
  const last = cells[cells.length - 1];
  const lr = last.getBoundingClientRect();
  const tr = t.getBoundingClientRect();
  return {
    display: cs.display, layout: cs.tableLayout,
    tableW: t.clientWidth, scrollW: t.scrollWidth,
    lastRight: lr.right, tableRight: tr.right,
    lastText: last.textContent.trim().slice(0, 24),
    clipped: lr.right > tr.right + 1,
  };
}""")
    check("M4: the prose table is a table, not a block", m is not None and m["display"] == "table", m)
    if m:
        check("M4: the prose table keeps table-layout: fixed", m["layout"] == "fixed", m)
        check("M4: the last column is not clipped by the table box", not m["clipped"], m)
        check("M4: the table does not overflow its own box", m["scrollW"] <= m["tableW"] + 1, m)
    page.close()

    # ---------------- M6: the instruction paragraph wraps ----------------
    page = theme_page(browser, 1440, 900, "dark", False)
    page.goto(URL + "#shortcuts", wait_until="load")
    page.wait_for_timeout(400)
    m = page.evaluate("""() => {
  const p = document.querySelector('#shortcuts p.cm-row__meta');
  if (!p) return null;
  const cs = getComputedStyle(p);
  const lh = parseFloat(cs.lineHeight) || 18;
  return { lines: Math.round(p.getBoundingClientRect().height / lh),
           white: cs.whiteSpace, text: p.textContent.trim().slice(0, 40) };
}""")
    check("M6: the shortcuts hint is a wrapping paragraph",
          m is not None and m["white"] == "normal" and m["lines"] >= 2, m)
    page.close()

    # ---------------- L2: the attachment badge fits ----------------
    page = theme_page(browser, 1440, 900, "dark", False)
    page.goto(URL + "#attachment", wait_until="load")
    page.wait_for_timeout(400)
    m = page.evaluate("""() => {
  const bad = [];
  for (const b of document.querySelectorAll('#attachment .cm-attach__media')) {
  if (b.querySelector('img')) continue;
  const label = b.textContent.trim();
  if (!label) continue;
  // The glyph must fit inside the CONTENT box. `scrollWidth` includes the
  // element's own padding, so comparing it with a padding-subtracted inner
  // width fails on every badge that has padding at all. The text node's own
  // rect is the thing that has to fit.
  const cs = getComputedStyle(b);
  const inner = b.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const range = document.createRange();
  range.selectNodeContents(b);
  const text = range.getBoundingClientRect().width;
  if (text > inner + 1) bad.push({ label: label, text: Math.round(text), inner: Math.round(inner) });
  }
  return bad;
}""")
    check("L2: every attachment badge's label fits its own box", len(m) == 0, m)
    page.close()

    # ---------------- L3: the search glyph clears the placeholder ----------------
    for theme in ("dark", "light"):
        page = theme_page(browser, 1440, 900, theme, False)
        page.goto(URL + "#search", wait_until="load")
        page.wait_for_timeout(400)
        m = page.evaluate("""() => {
  // The defect is a search INSIDE a .cm-field: the field's own input
  // rule outranked the search's gutter. The first specimen is the case.
  const field = document.querySelector('#search .cm-field');
  const wrap = field ? field.querySelector('.cm-search') : null;
  if (!wrap) return null;
  const input = wrap.querySelector('.cm-search__input');
  const icon = wrap.querySelector('.cm-search__icon');
  const ir = input.getBoundingClientRect();
  const gr = icon.getBoundingClientRect();
  const cs = getComputedStyle(input);
  return {
    padLeft: parseFloat(cs.paddingLeft),
    iconRight: gr.right, inputLeft: ir.left,
    gap: ir.left + parseFloat(cs.paddingLeft) - gr.right,
  };
}""")
        check("L3 %s: the search glyph and the text gutter do not collide" % theme,
              m is not None and m["gap"] >= 0, m)
        page.close()

    # ---------------- L5: print renders the scroller rows ----------------
    page = theme_page(browser, 1440, 900, "dark", False)
    page.goto(URL + "#msglist", wait_until="load")
    page.wait_for_timeout(400)
    page.emulate_media(media="print")
    page.wait_for_timeout(300)
    m = page.evaluate("""() => {
  const item = document.querySelector('.cm-scroller__item');
  if (!item) return null;
  const cs = getComputedStyle(item);
  const r = item.getBoundingClientRect();
  return { cv: cs.contentVisibility, h: r.height | 0, w: r.width | 0 };
}""")
    check("L5: print renders the scroller rows (content-visibility: visible)",
          m is not None and m["cv"] == "visible" and m["h"] > 0, m)
    page.close()

    browser.close()

bad = [n for n, ok in results if not ok]
print("\n%d checks, %d failed" % (len(results), len(bad)))
if bad:
    for n in bad:
        print("  FAIL " + n)
    sys.exit(1)