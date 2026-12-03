#!/usr/bin/env python3
"""The four fix/v3-markup audit defects, MEASURED in WebKit at 1440 and 390,
in both themes.

WHY THIS FILE EXISTS. Each of these four shipped with a green contract suite,
because every check that could have caught them was a SOURCE check and the
defect was in the markup or in a file the suite never read:

  * H3  the #msglist specimen never closed ml10's <article>, so ml11 (kai's
        message) was a CHILD of ml10. Tag counting cannot see that - the
        section had ten <article> opens and ten closes before the fix and ten
        after it - so the nesting is measured here, in the engine, plus the
        two things a reader sees: priya's file card collapsing to a 0px
        column and kai's message landing in the actions track (a 16px sliver
        at 390).
  * L1  the artwork caption was an inline <span>. `.cm-artwork__meta`
        truncates with text-overflow, which applies to a BLOCK container
        only, so the caption was clipped mid-word with no ellipsis. The
        computed display, the overflow pair and the real overflow are read
        here; a source check that asserts the span is gone would pass on a
        block that does not truncate.
  * M5  there was no 404 document at all, so the host served its own
        unbranded page - no viewport meta, 980px wide on a phone. Measured
        on a real unknown path.
  * L4  the video poster carried a solid 24px bar down its left edge. The
        SVG is drawn to a canvas and the pixels either side of x=24 are
        compared, so a bar that moves or changes colour is still caught.

A check that measures nothing fails loudly rather than passing: every probe
asserts its own selector resolved first, because a vacuous probe is how a
harness reports green on a page that never rendered the component.

Usage: verify-v3-markup.py [URL]   (or OEM_UI_URL)
"""
import os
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


# (H3) every message row is a sibling: no row contains another, and the row's
# main column is a real column rather than the reserved action track.
MSGLIST_JS = r"""
() => {
  const list = document.querySelector('.cm-msglist');
  if (!list) return null;
  const rows = [...list.querySelectorAll('.cm-msglist__msg')];
  const out = rows.map((el) => {
    const main = el.querySelector('.cm-msglist__main');
    const file = el.querySelector('.cm-msglist__file');
    const mb = main ? main.getBoundingClientRect() : null;
    const fb = file ? file.getBoundingClientRect() : null;
    const title = el.querySelector('.cm-msglist__filetitle');
    const note = el.querySelector('.cm-msglist__filenote');
    const tb = title ? title.getBoundingClientRect() : null;
    const nb = note ? note.getBoundingClientRect() : null;
    const lh = (el) => parseFloat(getComputedStyle(el).lineHeight) || 1;
    const lines = (b, el) => (b && el ? Math.round(b.height / lh(el)) : null);
    return {
      id: el.getAttribute('data-message-id'),
      nested: !!el.querySelector('.cm-msglist__msg'),
      parentIsList: el.parentElement === list,
      parentClass: el.parentElement ? el.parentElement.className : null,
      box: { w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height },
      main: mb ? { w: mb.width, h: mb.height, x: mb.x } : null,
      file: fb ? { w: fb.width, h: fb.height } : null,
      // The discriminator: in the collapsed column the title and the note
      // each wrap to one WORD per line. The note sits below the title in
      // both states, so its offset proves nothing - the line count does.
      fileTitleLines: lines(tb, title),
      fileNoteLines: lines(nb, note),
      // A message in the actions track is ~16px wide at 390.
      text: (el.querySelector('.cm-msglist__text') ? el.querySelector('.cm-msglist__text').textContent : '').trim().slice(0, 28),
    };
  });
  return { count: rows.length, rows: out, listW: list.getBoundingClientRect().width };
}
"""

# (L1) the truncating caption: a block box, hidden overflow, and real overflow.
ARTWORK_JS = r"""
() => {
  const out = [];
  for (const el of document.querySelectorAll('.cm-artwork__meta')) {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(el);
    const ink = range.getBoundingClientRect();
    out.push({
      text: (el.textContent || '').trim(),
      tag: el.tagName,
      display: cs.display,
      overflow: cs.overflow,
      textOverflow: cs.textOverflow,
      whiteSpace: cs.whiteSpace,
      boxW: r.width,
      inkW: ink.width,
      scrollW: el.scrollWidth,
      clientW: el.clientWidth,
    });
  }
  return out;
}
"""

# (M5) the 404 document: the head contract, the shell, and the way back in.
NOTFOUND_JS = r"""
() => {
  const head = document.head;
  const metas = [...head.querySelectorAll('meta')];
  const viewport = metas.find((m) => (m.getAttribute('name') || '') === 'viewport');
  const og = metas.find((m) => (m.getAttribute('property') || '') === 'og:image');
  const icon = head.querySelector('link[rel="icon"]');
  const firstScript = head.querySelector('script');
  const charset = metas.find((m) => (m.getAttribute('charset') || '') !== '');
  const header = document.querySelector('.cm-header');
  const home = document.querySelector('a[href="/"]');
  const families = document.querySelectorAll('a[href^="/f/"]');
  const index = document.querySelector('a[href="#families"]');
  const anchor = document.getElementById('families');
  const body = getComputedStyle(document.body);
  return {
    title: document.title,
    hasViewport: !!viewport,
    viewport: viewport ? viewport.getAttribute('content') : null,
    ogImage: og ? og.getAttribute('content') : null,
    hasIcon: !!icon,
    firstScriptSrc: firstScript ? firstScript.getAttribute('src') : null,
    // The guard must be the first node in <head>, before the charset.
    guardFirst: firstScript ? (charset ? (firstScript.compareDocumentPosition(charset) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 : true) : false,
    hasHeader: !!header,
    hasHome: !!home,
    familyLinks: families.length,
    hasFamilyIndex: !!index,
    hasFamilyAnchor: !!anchor,
    theme: document.documentElement.getAttribute('data-theme'),
    bodyBg: body.backgroundColor,
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
  };
}
"""

# (L4) the poster's left edge, read as PIXELS from the decoded SVG.
POSTER_JS = r"""
async (url) => {
  const img = new Image();
  img.src = url;
  await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('poster did not load')); });
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || 640;
  c.height = img.naturalHeight || 360;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const px = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data);
  return {
    w: c.width, h: c.height,
    left: px(2, Math.floor(c.height / 2)),
    mid: px(30, Math.floor(c.height / 2)),
    right: px(c.width - 3, Math.floor(c.height / 2)),
    // A column profile of the first 40px: a solid bar is one unbroken run of
    // the same colour from x=0.
    profile: Array.from({ length: 40 }, (_, x) => px(x, Math.floor(c.height / 2))),
  };
}
"""


def goto(page, path):
    """Navigate, and say so if the page never loaded.

    A navigation timeout is a HOST result, not a verdict about the page, so
    the wait is generous and the failure names the path.
    """
    try:
        return page.goto(ROOT + path, wait_until='domcontentloaded', timeout=120000)
    except Exception as exc:  # noqa: BLE001 - the message is the evidence
        check(f'{path} loaded', False, f'{type(exc).__name__}: {str(exc)[:120]}')
        raise


def run(theme, width, height):
    tag = f'{width}x{height} {theme}'
    with sync_playwright() as p:
        b = p.webkit.launch()
        ctx = b.new_context(viewport={'width': width, 'height': height})
        # Seeded the way a returning visitor's choice arrives: the guard reads
        # it before any page script and writes the winner to <html>.
        ctx.add_init_script(f"try {{ localStorage.setItem('cm-theme', '{theme}'); }} catch (e) {{}}")
        page = ctx.new_page()

        # ---- H3: the message list nests no message inside another
        goto(page, '/f/composed/')
        page.wait_for_timeout(500)
        theme_ok = page.evaluate("() => document.documentElement.getAttribute('data-theme')")
        if theme == 'light':
            check(f'{tag} (H3) the light theme actually applied', theme_ok == 'light',
                  f'data-theme is {theme_ok!r}, so the light numbers would be dark ones')
        ml = page.evaluate(MSGLIST_JS)
        check(f'{tag} (H3) the message list renders', ml is not None and ml['count'] >= 8,
              f'found {ml and ml["count"]} message rows')
        if ml:
            nested = [r['id'] for r in ml['rows'] if r['nested']]
            check(f'{tag} (H3) no message row contains another', not nested,
                  f'{len(nested)} nested row(s): {nested}')
            offlist = [r['id'] for r in ml['rows'] if not r['parentIsList']]
            check(f'{tag} (H3) every message row is a direct child of .cm-msglist', not offlist,
                  f'{len(offlist)} row(s) are not: {offlist[:4]}')
            for r in ml['rows']:
                if r['id'] not in ('ml10', 'ml11'):
                    continue
                check(f'{tag} (H3) {r["id"]} main column is {r["main"]["w"]:.0f}px wide (not the action track)',
                      r['main'] is not None and r['main']['w'] >= 80,
                      f'main is {r["main"]}')
                check(f'{tag} (H3) {r["id"]} is {r["box"]["w"]:.0f}px wide (not a sliver)',
                      r['box']['w'] >= 80, f'box is {r["box"]}')
            priya = next((r for r in ml['rows'] if r['id'] == 'ml10'), None)
            if priya and priya['file']:
                check(f'{tag} (H3) priya file card is {priya["file"]["w"]:.0f}x{priya["file"]["h"]:.0f}, not collapsed',
                      priya['file']['w'] > 40 and priya['file']['h'] > 10, f'file is {priya["file"]}')
                check(f'{tag} (H3) the file title is one line, not one word per line',
                      priya['fileTitleLines'] == 1, f'title is {priya["fileTitleLines"]} line(s)')
                # At 390 the card is 144px and "4.2 MB · PDF" legitimately
                # wraps; the defect was a 25px column that put one WORD per
                # line. Desktop is where one line is the contract.
                if width >= 1000:
                    check(f'{tag} (H3) the file note is one line, not one word per line',
                          priya['fileNoteLines'] == 1, f'note is {priya["fileNoteLines"]} line(s)')
                else:
                    check(f'{tag} (H3) the file note is not one word per line ({priya["fileNoteLines"]} lines in a {priya["file"]["w"]:.0f}px card)',
                          priya['fileNoteLines'] <= 3, f'note is {priya["fileNoteLines"]} line(s)')
            else:
                check(f'{tag} (H3) priya file card renders', False, 'no .cm-msglist__file in ml10')

        # ---- L1: the artwork caption truncates with an ellipsis
        goto(page, '/f/content/')
        page.wait_for_timeout(500)
        caps = page.evaluate(ARTWORK_JS)
        check(f'{tag} (L1) the artwork captions render', len(caps) >= 5, f'found {len(caps)}')
        long_ = [c for c in caps if len(c['text']) > 12]
        check(f'{tag} (L1) a caption long enough to overflow exists', len(long_) >= 1,
              'every caption is short, so nothing here can fail')
        # Only a caption whose ink is WIDER than its box exercises the
        # ellipsis. At 390 the tiles are 310px and nothing overflows, which
        # is correct - the computed-style pair is still asserted for every
        # caption, and the 1440 run is where the truncation is proven.
        over = [c for c in caps if c['inkW'] > c['boxW'] + 0.5]
        if width >= 1000:
            check(f'{tag} (L1) a caption overflows its tile at {width}, so the ellipsis is exercised',
                  len(over) >= 1,
                  f'widest ink {max(c["inkW"] for c in caps):.0f}px, widest caption box {max(c["boxW"] for c in long_):.0f}px')
        for c in over:
            check(f'{tag} (L1) caption "{c["text"]}" ellipsizes {c["inkW"]:.0f}px of ink in a {c["boxW"]:.0f}px box',
                  c['scrollW'] > c['clientW'] and c['textOverflow'] == 'ellipsis',
                  f'scroll {c["scrollW"]} client {c["clientW"]} text-overflow {c["textOverflow"]!r}')
        for c in long_:
            check(f'{tag} (L1) caption "{c["text"]}" is a block box (display {c["display"]})',
                  c['display'] in ('block', 'flex', 'grid'),
                  f'{c["tag"]} computes to display {c["display"]}, so text-overflow never applies')
            check(f'{tag} (L1) caption "{c["text"]}" hides overflow and ellipsizes',
                  c['overflow'] == 'hidden' and c['textOverflow'] == 'ellipsis',
                  f'overflow {c["overflow"]!r} text-overflow {c["textOverflow"]!r}')

        # ---- M5: the site's own 404 document
        #
        # The document is asserted at /404.html, which is what GitHub Pages
        # publishes and serves for an unknown path. Whether an unknown path
        # RESOLVES to it is the server's fallback, not the page's: `astro
        # preview` and GitHub Pages both serve 404.html, a plain static
        # server answers a bare 'not found'. So the fallback is asserted
        # where the server implements one and reported where it does not.
        resp = goto(page, '/404.html')
        page.wait_for_timeout(400)
        nf = page.evaluate(NOTFOUND_JS)
        check(f'{tag} (M5) the 404 document answers', resp is not None, 'no response object')
        check(f'{tag} (M5) the 404 has a viewport meta', nf['hasViewport'],
              f'content is {nf["viewport"]!r}, so a phone lays the page out at 980px')
        check(f'{tag} (M5) the 404 has an icon and an absolute og:image',
              nf['hasIcon'] and bool(nf['ogImage']) and nf['ogImage'].startswith('http'),
              f'icon {nf["hasIcon"]} og:image {nf["ogImage"]!r}')
        check(f'{tag} (M5) the 404 FOUC guard is the first node in <head>',
              nf['guardFirst'] and nf['firstScriptSrc'] is None,
              f'first script src is {nf["firstScriptSrc"]!r}, guardFirst {nf["guardFirst"]}')
        check(f'{tag} (M5) the 404 carries the site header', nf['hasHeader'],
              'no .cm-header, so this is the host default page')
        check(f'{tag} (M5) the 404 links home', nf['hasHome'], 'no a[href="/"]')
        check(f'{tag} (M5) the 404 links the family index',
              nf['hasFamilyIndex'] and nf['hasFamilyAnchor'],
              f'index link {nf["hasFamilyIndex"]} anchor {nf["hasFamilyAnchor"]}')
        check(f'{tag} (M5) the 404 lists every family ({nf["familyLinks"]} links)',
              nf['familyLinks'] >= 9, f'{nf["familyLinks"]} /f/ links')
        check(f'{tag} (M5) the 404 says 404 in its title', '404' in (nf['title'] or ''),
              f'title is {nf["title"]!r}')
        if theme == 'light':
            check(f'{tag} (M5) the 404 honours the saved light theme', nf['theme'] == 'light',
                  f'data-theme is {nf["theme"]!r}')
        # The defect a phone feels: no sideways scroll.
        check(f'{tag} (M5) the 404 does not scroll sideways at {width}',
              nf['scrollW'] <= nf['innerW'] + 1,
              f'scrollWidth {nf["scrollW"]} > innerWidth {nf["innerW"]}')

        # The unknown path, where the server has a 404 document fallback.
        goto(page, '/no-such-page-xyz/')
        page.wait_for_timeout(300)
        served = page.evaluate("() => !!document.querySelector('.cm-header')")
        if served:
            nf2 = page.evaluate(NOTFOUND_JS)
            check(f'{tag} (M5) an unknown path serves the branded 404',
                  nf2['hasViewport'] and nf2['hasHome'] and nf2['familyLinks'] >= 9,
                  f'viewport {nf2["hasViewport"]} home {nf2["hasHome"]} families {nf2["familyLinks"]}')
            check(f'{tag} (M5) the unknown-path 404 does not scroll sideways at {width}',
                  nf2['scrollW'] <= nf2['innerW'] + 1,
                  f'scrollWidth {nf2["scrollW"]} > innerWidth {nf2["innerW"]}')
        else:
            body = page.evaluate("() => (document.body ? document.body.innerText : '').trim().slice(0, 40)")
            print(f'note  {tag} (M5) this server has no 404 document fallback ({body!r}); '
                  'the document itself is asserted at /404.html')

        # ---- L4: the poster has no bar on its left edge
        poster = page.evaluate(POSTER_JS, ROOT + '/video-poster.svg')
        check(f'{tag} (L4) the poster decodes at {poster["w"]}x{poster["h"]}',
              poster['w'] == 640 and poster['h'] == 360, f'{poster["w"]}x{poster["h"]}')
        left, mid = poster['left'], poster['mid']
        check(f'{tag} (L4) the poster left edge x=2 is {left} and matches x=30 {mid}',
              left == mid, f'x=2 is {left}, x=30 is {mid} - a bar is painted down the left edge')
        bar = [i for i, px in enumerate(poster['profile'][:24]) if px != mid]
        check(f'{tag} (L4) no unbroken bar in the first 24px', not bar,
              f'{len(bar)} of the first 24 columns differ from the field colour: {bar[:6]}')

        ctx.close()
        b.close()


for th in ('dark', 'light'):
    run(th, 1440, 900)
for th in ('dark', 'light'):
    run(th, 390, 844)

print()
print(f'{passed} passed, {len(fails)} failed')
if fails:
    for f in fails:
        print('  FAIL ' + f)
    sys.exit(1)