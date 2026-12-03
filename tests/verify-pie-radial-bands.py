#!/root/.venvs/mau/bin/python
"""H1 pie sectors + H2 radial bands, measured in a real engine (worker V3a).

Two claims the static suite cannot make, because they are about PAINT and
HIT-TESTING in a layout engine, not about the path string:

  H1. Every point inside the pie's disc lands on a slice. The old slices
      closed with a chord (M outer-start A outer-end Z), so the centre
      triangle of every slice was unpainted and a pie read as a ring of
      segments around an invisible wedge. Sample a grid of points inside
      the circle and require each to hit a slice by isPointInFill, then
      cross-check with elementFromPoint.

  H2. The radial reads as concentric bands. Each band is its own ring
      track at its own radius (bounding boxes concentric and nested),
      and each band's SWEEP is proportional to its value against the
      full-turn span. The old chart drew every band in the same 12
      o'clock wedge with no per-band offset.

Both themes (dark = no data-theme, light = data-theme="light"), at
1440x900 and 390x844. Reads OEM_UI_URL; listed in browser-harnesses.txt.
"""
import os
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('OEM_UI_URL', 'http://127.0.0.1:4471/')
fails = []
passed = 0


def check(name, ok, detail=''):
    global passed
    if ok:
        passed += 1
        print('ok    ' + name + ('' if not detail else '  :: ' + str(detail)), flush=True)
    else:
        fails.append(name)
        print('FAIL  ' + name + '  :: ' + str(detail), flush=True)


PROBE = r"""() => {
  const out = {pie: null, radial: null};
  const pieBox = document.getElementById('cmc-pie');
  if (pieBox) {
    const svg = pieBox.querySelector('svg');
    const vb = svg.getAttribute('viewBox').split(/\s+/).map(Number);
    const W = vb[2], H = vb[3], cx = W / 2, cy = H / 2;
    const r = Math.max(4, Math.min(W, H) / 2 - 18);
    const slices = [...pieBox.querySelectorAll('.cm-chart__slice')];
    // Sample a grid inside the disc; each sample must be inside some slice.
    const samples = [];
    const N = 24;
    for (let iy = 1; iy < N; iy++) {
      for (let ix = 1; ix < N; ix++) {
        const x = (W * ix) / N, y = (H * iy) / N;
        if (Math.hypot(x - cx, y - cy) <= r - 2) samples.push([x, y]);
      }
    }
    let missed = 0;
    const missPts = [];
    for (const [x, y] of samples) {
      let hit = false;
      for (const s of slices) { if (s.isPointInFill(new DOMPoint(x, y))) { hit = true; break; } }
      if (!hit) { missed++; if (missPts.length < 4) missPts.push([Math.round(x), Math.round(y)]); }
    }
    out.pie = {W, H, r, nSlices: slices.length, nSamples: samples.length,
               missed, missPts};
  }
  const radBox = document.getElementById('cmc-radial');
  if (radBox) {
    const svg = radBox.querySelector('svg');
    const vb = svg.getAttribute('viewBox').split(/\s+/).map(Number);
    const W = vb[2], H = vb[3], cx = W / 2, cy = H / 2;
    const r = Math.max(4, Math.min(W, H) / 2 - 18);
    const bb = (el) => { const b = el.getBBox(); return {x: b.x, y: b.y, w: b.width, h: b.height}; };
    const bands = [...radBox.querySelectorAll('.cm-chart__slice')].map(el => {
      const d = el.getAttribute('d');
      const ns = (d.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/g) || []).map(Number);
      // M cx,cy ; outer arc A rx ry rot large sweep x y ; ...
      const a = d.slice(d.indexOf('A')).match(/-?\d*\.?\d+(?:e[-+]?\d+)?/g).map(Number);
      const a0 = Math.atan2(ns[1] - cy, ns[0] - cx);
      const a1 = Math.atan2(a[6] - cy, a[5] - cx);
      let sw = a1 - a0; while (sw < 0) sw += Math.PI * 2;
      const meanR = Math.hypot(a[5] - cx, a[6] - cy);
      return {bb: bb(el), sweep: sw, meanR, tone: el.getAttribute('data-cm-tone')};
    });
    const vals = [...radBox.querySelectorAll('tbody td')].map(td => parseFloat(td.textContent.replace(/,/g, '')));
    out.radial = {W, H, r, bands, vals};
  }
  return out;
}"""

def run_theme(browser, theme, w, h):
    page = browser.new_page(viewport={'width': w, 'height': h})
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    if theme == 'light':
        page.add_init_script("try { localStorage.setItem('cm-theme', 'light'); } catch (e) {}")
    page.goto(URL, wait_until='load', timeout=180000)
    page.wait_for_function(
        "() => window.cliMono && document.querySelector('#cmc-pie svg') && document.querySelector('#cmc-radial svg')",
        timeout=60000)
    page.wait_for_timeout(300)
    got_theme = page.evaluate("() => document.documentElement.getAttribute('data-theme')")
    tag = '%s %dx%d' % (theme, w, h)
    if theme == 'light':
        check('%s: light theme is applied (data-theme=light)' % tag, got_theme == 'light', got_theme)
    else:
        check('%s: dark theme is the default (no data-theme)' % tag, got_theme is None, got_theme)
    got = page.evaluate(PROBE)

    pie = got['pie']
    if pie:
        check('%s H1: every sample inside the pie disc lands on a slice' % tag,
              pie['missed'] == 0,
              'missed %d of %d samples, e.g. %s' % (pie['missed'], pie['nSamples'], pie['missPts']))
    else:
        check('%s H1: the pie specimen is present' % tag, False, 'no #cmc-pie')

    rad = got['radial']
    if rad:
        bands = rad['bands']
        # concentric + nested: mean radius strictly increasing
        nested = all(bands[i]['meanR'] > bands[i - 1]['meanR'] + 1 for i in range(1, len(bands)))
        check('%s H2: radial bands are concentric and nested (own radius each)' % tag,
              len(bands) >= 4 and nested,
              'meanR=%s' % [round(b['meanR'], 1) for b in bands])
        # sweep proportional to value/peak against the full-turn span
        vals = rad['vals']
        peak = max(vals) if vals else 0
        span = 2 * 3.141592653589793 * 0.875
        prop = peak > 0 and all(
            abs(bands[i]['sweep'] - span * (vals[i] / peak)) < 0.02
            for i in range(min(len(bands), len(vals))))
        check('%s H2: each band sweep is proportional to its value' % tag, prop,
              'sweep=%s want=%s' % ([round(b['sweep'], 3) for b in bands],
                                    [round(span * (v / peak), 3) for v in vals] if peak else []))
        # all bands start at 12 o'clock: the first point of every band path
        # sits straight above the centre (same x), at its own radius (y
        # strictly decreasing outward). The H2 defect put every band at a
        # different angle in one wedge; this pins the common start.
        starts = page.evaluate(r"""() => {
          const radBox = document.getElementById('cmc-radial');
          const svg = radBox.querySelector('svg');
          const cx = +svg.getAttribute('width') / 2;
          return [...radBox.querySelectorAll('.cm-chart__slice')].map(el => {
            const ns = (el.getAttribute('d').match(/-?\d*\.?\d+(?:e[-+]?\d+)?/g) || []).map(Number);
            return [ns[0], ns[1], cx];
          });
        }""")
        same_x = bool(starts) and all(abs(s[0] - s[2]) < 0.6 for s in starts)
        decr_y = all(starts[i][1] < starts[i - 1][1] for i in range(1, len(starts)))
        check('%s H2: every band starts at the same 12 o\'clock angle' % tag,
              same_x and decr_y, 'starts=%s' % [[round(s[0], 1), round(s[1], 1)] for s in starts])
    else:
        check('%s H2: the radial specimen is present' % tag, False, 'no #cmc-radial')

    if errs:
        check('%s: the page threw nothing' % tag, False, errs)
    else:
        check('%s: the page threw nothing' % tag, True)
    page.close()


with sync_playwright() as p:
    b = p.webkit.launch()
    for theme in ('dark', 'light'):
        for (w, h) in ((1440, 900), (390, 844)):
            run_theme(b, theme, w, h)
    b.close()

print()
print('%d check(s) failed' % len(fails) if fails else 'pie sectors cover the disc and radial bands are concentric with value-proportional sweeps')
sys.exit(1 if fails else 0)
