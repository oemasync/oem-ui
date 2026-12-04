#!/usr/bin/env python3
"""
Forced colors: does every state and every painted mark survive the mode?

Windows High Contrast (and the other `forced-colors: active` modes) repaints
every `background-color` to the system canvas, drops every `box-shadow`, and
forces text and borders to the system text colour. A component that says
"selected" with a fill, or draws a meter as a filled box, says nothing at all
in that mode unless it also carries a border, a glyph, or a system colour.

MEASURED on the showcase before this harness existed: 86 elements whose paint
is the whole of their information rendered as nothing (meter and progress
fills, the reading bar, the burger icon, chart legend swatches), and the
selected tab, the pressed segment, the current pager link, the selected
table row and a checked radio were pixel-identical to their unselected
neighbours.

The oracle is a pixel difference, because that is what a person sees, and
because it holds however a state happens to be drawn: a fill, a border, a
glyph, a knob that moves. The harness never needs to know which.

  STATE  flip the state on a live specimen (clear aria-selected, uncheck the
         input, drop the modifier class) and require the picture to change.
  MARK   hide the mark and require the picture to change. A mark whose
         removal changes no pixel was never painted.
  OWN    the same, with the mark's children hidden first, for a mark that
         contains another one or is drawn by its own pseudo-elements.
  READ   a selected surface takes the system selection colours, so every
         piece of text on it is measured against what is behind it. Pixels
         cannot tell selection-coloured text on a plain canvas from the
         right pair; a contrast ratio can. Measured as rendered, and again
         with two children added that real content puts there and a specimen
         may not: text with a colour of its own, and a chip with a fill of
         its own.

Every case is controlled twice over. A NULL flip first: the specimen is
photographed until two consecutive pictures agree, and whatever still moves
is the case's noise floor, measured per case and never assumed. Then the whole sweep with forced colors OFF: a
flip that changes nothing there is a broken case, not a finding, and the run
stops on it. Only then forced colors ON, in a dark and a light system scheme.

A case with no visible specimen FAILS. A check that passes by not running is
how this class of defect stayed invisible.

WHY IT LOOPS OVER STYLES. A style is a second axis on top of the theme: the
page names the ones it has on <html data-cm-styles>, a returning visitor's
choice arrives in localStorage under `cm-style`, and the guard writes the
winner to <html data-cm-style>. The control sweep and the forced sweep are
therefore run for every style the page names times every scheme, with the
style seeded the way the guard reads it and then read back off the element
the guard writes: a style that never landed fails here, instead of showing up
as a whole sweep measured in the wrong palette.

A style also REMOVES marks, and a mark a style removes is asserted absent
(STYLE_ABSENT) rather than skipped, because a mark nothing checks is a mark
whose delta can silently never land. A page that names no styles has exactly
one, `void`: nothing is seeded, no style check is emitted, and every check
keeps the name it had before this harness knew about styles, so its output is
byte-for-byte the single-style run it always was.

usage: OEM_UI_URL=http://127.0.0.1:4321/ python3 tests/verify-forced-colors.py
Chromium only: it is the engine that implements forced-colors emulation.
"""
import io
import os
import sys

from PIL import Image, ImageChops
from playwright.sync_api import Error as PlaywrightError, sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness_wait import wait_boot  # noqa: E402

URL = os.environ.get('OEM_UI_URL', 'http://localhost:4321/')
# The full sweep is the default and the only one whose verdict counts. The
# two variables narrow it while iterating on one rule (a mutation sweep runs
# the harness once per mutant).
WIDTHS = tuple(int(w) for w in os.environ.get('OEM_UI_FC_WIDTHS', '1280,390').split(','))
SCHEMES = tuple(os.environ.get('OEM_UI_FC_SCHEMES', 'dark,light').split(','))
# Set by tests/mutate-forced-colors.py to a stylesheet's full text. Every
# .css request is then answered with it, so a mutant is measured without the
# working tree or the build being touched.
CSS_OVERRIDE = None
# Differing pixels needed to call two pictures different, on top of the
# case's own measured noise. A 1px hairline along a 20px control is 20px.
MIN_DIFF = 12
# Levels (0-255) a pixel must move to count, and it is bounded on both sides
# by a measurement. BELOW the faintest state the library draws: a selected
# table row under the pointer is --bg-3 against --panel in the dark theme, 5
# levels apart (two drafts set this bar at 24 and at 5, and each reported a
# working state as an unmeasurable case). ABOVE the rasteriser's own wobble:
# two consecutive pictures of an untouched, focused radio differ by exactly
# 1 level on 8 antialiased pixels of its round focus ring (a draft at 1
# counted those and refused the case as noisy).
LEVELS = 3

# The page's own list, read once from a document with no style seeded: empty
# when the attribute is absent or empty (a build with no styles at all), the
# listed names in the page's order otherwise.
STYLES_JS = "() => { const v = document.documentElement.getAttribute('data-cm-styles'); return v ? v.split(',').map(s => s.trim()).filter(Boolean) : []; }"
# What the guard leaves behind: the value it applied, or the default's own
# name when it wrote nothing (dark is left unwritten for the same reason).
APPLIED_JS = "() => document.documentElement.getAttribute('data-cm-style') || 'void'"
# Is this mark painted? `content` is what a pseudo-element paints, and
# `display`/`visibility` is what an element paints with. null means the page
# does not carry the mark at all: a stale entry, not an absence.
ABSENT_JS = """([sel, pseudo]) => {
  const el = document.querySelector(sel);
  if (!el) return null;
  if (pseudo) {
    const c = getComputedStyle(el, pseudo).content;
    return (c && c !== 'none' && c !== 'normal') ? 'paints ' + c : 'absent';
  }
  const s = getComputedStyle(el);
  return (s.display === 'none' || s.visibility === 'hidden') ? 'absent' : 'paints';
}"""

# (kind, name, selector, flip). `flip` is JS run with `el` bound; STATE cases
# only. The picture is the element's nearest labelled container, so a control
# drawn by a sibling (the switch track, a custom radio) is inside the frame.
STATE = [
	('tab selected', ".cm-tabs__tab[aria-selected='true']", "el.setAttribute('aria-selected','false')"),
	('segment pressed', ".cm-seg__opt[aria-pressed='true']", "el.setAttribute('aria-pressed','false')"),
	('pager current page', ".cm-pager__link[aria-current='page']", "el.removeAttribute('aria-current')"),
	('table row selected', ".cm-table tbody tr[aria-selected='true']", "el.setAttribute('aria-selected','false')"),
	('list row on', '.cm-row--on', "el.classList.remove('cm-row--on')"),
	('calendar day selected', "[aria-selected='true'] > .cm-cal__day", "el.parentElement.setAttribute('aria-selected','false')"),
	('status dot on', '.cm-dot--on', "el.classList.remove('cm-dot--on')"),
	('guild rail current', ".cm-guildrail__item[aria-current='true']", "el.removeAttribute('aria-current')"),
	('guide programme now', '.cm-guide__program--now', "el.classList.remove('cm-guide__program--now')"),
	('step current', '.cm-step.is-current', "el.classList.remove('is-current')"),
	('follow toggle pressed', ".cm-term__follow-toggle[aria-pressed='true']", "el.setAttribute('aria-pressed','false')"),
	('sidebar current page', ".cm-sidebar__link[aria-current='page']", "el.removeAttribute('aria-current')"),
	('radio checked', "input[type='radio']:checked", 'el.checked = false'),
	('checkbox checked', "input[type='checkbox']:checked:not(.cm-switch > input)", 'el.checked = false'),
	('switch on', '.cm-switch > input:checked', 'el.checked = false'),
	('timeline item now', '.cm-timeline__item--now', "el.classList.remove('cm-timeline__item--now')"),
	('carousel current page', ".cm-carousel__page[aria-current='true']", "el.removeAttribute('aria-current')"),
]
MARK = [
	('meter fill', '.cm-meter:not(.cm-meter--accent):not(.cm-meter--faint) .cm-meter__fill'),
	('meter fill, accent', '.cm-meter--accent .cm-meter__fill'),
	('meter fill, faint', '.cm-meter--faint .cm-meter__fill'),
	('progress fill', '.cm-progress__fill'),
	('reading bar fill', '.cm-readbar--spec .cm-readbar__fill'),
	('quiz progress bar', '.cm-quiz__bar'),
	('burger bar', '.cm-nav-toggle__bar'),
	('terminal cursor', '.cm-cursor'),
	('guide now line', '.cm-guide__now-line'),
	# A floor of its own, set between two measurements. Unpainted, this dot
	# still changed 13 px when hidden: it sits on the corner of its item and
	# was a canvas-coloured notch in the item's border, and a notch is not a
	# dot. Painted, it changes 36 to 43 px of its 64, not all of them: it
	# hangs 1px outside the item that frames the picture, it covers a border
	# of its own colour, and which pixel row that costs moves with the
	# sub-pixel position of the section (43 before a merge added a section
	# above it, 36 after; a first floor of 40 failed a correctly painted dot).
	('guild rail unread dot', '.cm-guildrail__unread', 24),
	('spacing specimen bar', '.cm-spec__bar'),
	# The sparkline's line is the whole of its meaning: a 2px stroke across
	# the cell. Hidden, the cell keeps its dot (a separate mark), so the
	# line's own paint is what must move the picture.
	('sparkline line', '.cm-spark__line'),
	('sparkline dot', '.cm-spark__dot'),
]
# A mark whose paint is its whole meaning must be repainted by the PLATFORM,
# not merely stay visible. Dropping `stroke: CanvasText` from the sparkline
# left the line at --chart-c1, which is near-white on the black canvas
# forced colors paints, so the picture still changed when the line was
# hidden and the mutant survived a pixel count. The verdict here is the
# computed paint EQUALING the system colour, which is what the rule is for.
# (name, selector, (property, system colour keyword))
SYSTEM = [
	('sparkline line', '.cm-spark__line', ('stroke', 'CanvasText')),
	('sparkline dot', '.cm-spark__dot', ('stroke', 'CanvasText')),
	('sparkline area', '.cm-spark__area', ('fill', 'Canvas')),
]
# The base layer's own background images, which the forced-colors block sets
# to `none`. These are assertions, not pixel cases, and they run in the
# forced sweep only: with forced colors OFF the images paint, so there is
# nothing to assert. A pixel case cannot carry them either - Chromium drops
# `background-image` itself in forced colors (measured: forcing the three
# tokens to bright gradients changes the picture by 0 px), so removing one
# of these rules moves no pixel. What the rule promises is the computed
# value, and that is what is asserted: `none` with the rule, `none, none`
# without it, which is the mutant failing by name.
FORCED_ONLY = [
	('page background image', 'body'),
	('pre background image', 'pre'),
	('surface background image', '.cm-surface'),
]
FORCED_ONLY_NAMES = frozenset(n for n, _ in FORCED_ONLY)
IMAGE_JS = """([sel]) => {
  const el = document.querySelector(sel);
  return el ? getComputedStyle(el).backgroundImage : null;
}"""
# A mark's OWN paint, with its children hidden first. The switch track holds
# the knob, so hiding the track alone always changes the picture (the knob
# goes with it) and says nothing about whether the track itself was drawn.
OWN = [
	('switch track frame, off', '.cm-switch > input:not(:checked) ~ .cm-switch__track'),
	('switch track frame, on', '.cm-switch > input:checked ~ .cm-switch__track'),
	# Two of the burger's three bars are pseudo-elements of this wrapper, 36
	# px each. The floor sits between one and two, so losing either fails.
	('burger edge bars', '.cm-nav-toggle__bars', 60),
]
# The surfaces that take the selection pair. Every text-bearing element on
# one, the surface included, must read at 4.5:1 against what is behind it.
READ = [
	('tab selected', ".cm-tabs__tab[aria-selected='true']"),
	('segment pressed', ".cm-seg__opt[aria-pressed='true']"),
	('pager current page', ".cm-pager__link[aria-current='page']"),
	('calendar day selected', "[aria-selected='true'] > .cm-cal__day"),
	('guide programme now', '.cm-guide__program--now'),
	('guild rail current', ".cm-guildrail__item[aria-current='true']"),
	('follow toggle pressed', ".cm-term__follow-toggle[aria-pressed='true']"),
	('step current marker', '.cm-step.is-current .cm-step__marker'),
	('list row on', '.cm-row--on'),
	('table row selected', ".cm-table tbody tr[aria-selected='true'] td"),
]
# Marks a style removes, as (what it is, selector, pseudo-element or None).
# A style that hides a decoration has to be asserted to have hidden it: a
# mark nothing checks is a mark whose delta can silently never land, and a
# "skip it, it is gone in that style" is exactly that. Populated from the
# plan's decoration list (section 2) and read only for a style the page
# actually names, so a build with no styles asserts nothing.
STYLE_ABSENT = {
	'void': [],
	'iris': [
		('the kicker brand caret', '.cm-kicker', '::before'),
		('the spec bracket label', '.cm-spec', '::before'),
		('the term title opening bracket', '.cm-term__title', '::before'),
		('the term title closing bracket', '.cm-term__title', '::after'),
		('the prose heading marker', '.cm-prose h2', '::before'),
		('the search prompt glyph', '.cm-search__icon', '::before'),
		('the message prompt glyph', '.cm-msg__header', '::before'),
		('the header prompt glyph', '.cm-header__prompt', None),
		('the hero caret', '.cm-hero__title--caret', '::after'),
		('the terminal cursor', '.cm-cursor', None),
	],
}
READ_PICK = """([sel]) => {
  document.querySelectorAll('[data-fc-read]').forEach(n => n.removeAttribute('data-fc-read'));
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || el.closest('dialog:not([open]), [popover]:not(:popover-open), [hidden], [inert]')) continue;
    el.setAttribute('data-fc-read', '');
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    return true;
  }
  return false;
}"""
READ_JS = """([probe]) => {
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const rgb = s => { const m = s.match(/[\\d.]+/g).map(Number); return m.length > 3 && m[3] === 0 ? null : m; };
  // A translucent fill is composited over what sits behind it. Taking the
  // first fill and dropping its alpha read a status chip's 14% tint as its
  // solid hue, so green text measured 1.00:1 on "green".
  const behind = e => {
    const layers = [];
    for (let n = e; n; n = n.parentElement) {
      const c = rgb(getComputedStyle(n).backgroundColor);
      if (!c) continue;
      layers.push(c);
      if (c.length < 4 || c[3] >= 1) break;
    }
    let out = [255, 255, 255];
    for (const c of layers.reverse()) {
      const a = c.length > 3 ? c[3] : 1;
      out = [0, 1, 2].map(i => c[i] * a + out[i] * (1 - a));
    }
    return out;
  };
  const host = document.querySelector('[data-fc-read]');
  if (!host) return null;
  const added = [];
  if (probe) {
    // Text with an author colour (the host's own, so it reads with forced
    // colors off) and no fill; then an element with a fill of its own.
    const t = document.createElement('span'); t.textContent = 'probe'; t.style.color = getComputedStyle(host).color;
    host.appendChild(t); added.push(t);
    // <code> carries a fill of its own in base.css. With forced colors off
    // that is checked, so the probe cannot quietly stop being a filled one.
    const c = document.createElement('code'); c.textContent = 'probe'; host.appendChild(c); added.push(c);
    if (!matchMedia('(forced-colors: active)').matches && !rgb(getComputedStyle(c).backgroundColor)) {
      added.forEach(n => n.remove());
      return { ratio: 0, what: 'code probe', fg: 'has no fill of its own, so it probes nothing', bg: 'n/a' };
    }
  }
  let worst = null;
  for (const el of [host, ...host.querySelectorAll('*')]) {
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim())) continue;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none') continue;
    const fg = rgb(s.color), bg = behind(el);
    if (!fg) continue;
    const a = lum(fg), b = lum(bg), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (!worst || ratio < worst.ratio) worst = { ratio, what: el.tagName.toLowerCase() + (el.classList.length ? '.' + el.classList[0] : ''), fg: s.color, bg: 'rgb(' + bg.slice(0, 3).join(', ') + ')' };
  }
  added.forEach(n => n.remove());
  return worst;
}"""

PICK = """([sel]) => {
  for (const el of document.querySelectorAll(sel)) {
    // A zero-length SVG line (the sparkline's last-value dot) has an EMPTY
    // getBoundingClientRect by definition: its ink is the stroke, not the
    // box. Ask the browser for the stroked bounds instead, or the mark is
    // skipped as invisible and the case reports "no visible specimen".
    let r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) {
      if (el.namespaceURI === 'http://www.w3.org/2000/svg' && el.getBBox) {
        const b = el.getBBox();
        const cs = getComputedStyle(el);
        const w = parseFloat(cs.strokeWidth) || 0;
        r = { x: b.x - w / 2, y: b.y - w / 2,
              width: b.width + w, height: b.height + w };
      }
    }
    if (r.width < 1 || r.height < 1) continue;
    if (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true, opacityProperty: false })) continue;
    if (el.closest('dialog:not([open]), [popover]:not(:popover-open), [hidden], [inert]')) continue;
    document.querySelectorAll('[data-fc-pick]').forEach(n => n.removeAttribute('data-fc-pick'));
    document.querySelectorAll('[data-fc-frame]').forEach(n => n.removeAttribute('data-fc-frame'));
    el.setAttribute('data-fc-pick', '');
    // The frame is what gets photographed. An input is drawn by its label
    // (or by a sibling inside it); a mark is photographed with its parent so
    // the place it SHOULD occupy is in the picture.
    let frame = el.matches('input') ? (el.closest('label') || el.parentElement) : el;
    // An SVG mark (a sparkline's polyline, a chart's path) has no box of its
    // own to photograph: a locator screenshot of an SVG child waits for a
    // stable bounding box that never comes. Its nearest HTML ancestor is the
    // picture the mark is drawn in.
    if (frame.namespaceURI === 'http://www.w3.org/2000/svg') frame = el.closest('.cm-spark, .cm-chart') || el.parentElement;
    if (frame === el && el.parentElement && (el.matches('span, div') && r.width * r.height < 40000)) frame = el.parentElement;
    // `display: contents` generates no box at all, so a locator screenshot
    // of one waits for a stable bounding box that never arrives and the case
    // dies on a 120 s timeout instead of reporting a verdict. The a20 table
    // semantics put `role="row"` on exactly such a wrapper (.cm-guide__row),
    // so the frame has to be the nearest ancestor that IS painted.
    while (frame && frame !== document.body && frame.getClientRects().length === 0) frame = frame.parentElement;
    if (!frame || frame === document.body) return false;
    frame.setAttribute('data-fc-frame', '');
    frame.scrollIntoView({ block: 'center', inline: 'nearest' });
    return true;
  }
  return false;
}"""


def diff_pixels(a, b):
	ia = Image.open(io.BytesIO(a)).convert('RGB')
	ib = Image.open(io.BytesIO(b)).convert('RGB')
	if ia.size != ib.size:
		return max(ia.size[0] * ia.size[1], ib.size[0] * ib.size[1])
	box = ImageChops.difference(ia, ib).convert('L').point(lambda v: 255 if v >= LEVELS else 0)
	return box.histogram()[255]


def stable_shot(page, frame):
	"""Photograph until two consecutive pictures agree. Returns (png, noise).

	A fixed wait guessed wrong in both directions here: a specimen scrolled
	into view for the first time was still painting (22,049 px moved between
	two shots of an untouched timeline row), and a longer fixed wait only
	moved which case caught it. Waiting for the picture to stop changing is
	the only wait that is right on a busy box and a fast one alike. A picture
	that never settles returns its last difference, and the control refuses
	the case on it.

	The per-action ceiling is raised off Playwright's 30 s default, the way
	measure-builder-webkit.py raises its own: the element screenshot scrolls
	into view and waits for the element to be STABLE first, and on a box at
	load 20x its core count that wait alone outlasts 30 s. The verdict is
	unaffected - a specimen that never settles still returns its last
	difference and the control still refuses the case - but the harness stops
	reporting an overloaded host as a broken product.
	"""
	page.set_default_timeout(120000)
	a = frame.screenshot(animations='disabled', caret='hide')
	n = 0
	for _ in range(12):
		b = frame.screenshot(animations='disabled', caret='hide')
		n = diff_pixels(a, b)
		if n == 0:
			return b, 0
		a = b
		page.wait_for_timeout(80)
	return a, n


def settle(page):
	page.evaluate('() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60))))')


SNAP = """() => {
  const el = document.querySelector('[data-fc-pick]');
  window.__fc = { attrs: Object.fromEntries(el.getAttributeNames().map(n => [n, el.getAttribute(n)])), checked: el.checked,
                  kids: [...el.children].map(c => c.getAttribute('style')) };
}"""
RESTORE = """() => {
  const el = document.querySelector('[data-fc-pick]');
  for (const n of el.getAttributeNames()) if (!(n in window.__fc.attrs)) el.removeAttribute(n);
  for (const [n, v] of Object.entries(window.__fc.attrs)) el.setAttribute(n, v);
  if (typeof window.__fc.checked === 'boolean') el.checked = window.__fc.checked;
  [...el.children].forEach((c, i) => { const v = window.__fc.kids[i]; if (v == null) c.removeAttribute('style'); else c.setAttribute('style', v); });
}"""


def run_case(page, kind, sel, flip, pose=None):
	"""Returns (noise, differing_pixels), or None with nothing to measure.

	pose is None, 'hover' or 'focus': the state is measured while the
	specimen is pointed at or keyboard-focused. A hover rule is usually a
	longer selector than the state rule, so it is where a state that
	survives at rest gets repainted away.
	"""
	if not page.evaluate(PICK, [sel]):
		return None
	settle(page)
	frame = page.locator('[data-fc-frame]').first
	page.evaluate(SNAP)
	if pose == 'hover':
		# Clipped by its own scroller at this width (the sidebar specimen on
		# a phone): the pointer cannot reach it, so there is no hover to
		# measure here. The other width still has to.
		try:
			page.locator('[data-fc-pick]').first.hover(force=True, timeout=5000)
		except PlaywrightError:
			return None
	elif pose == 'focus':
		# Not focusable (a table row, a list item): nothing to measure.
		if not page.evaluate('() => { const el = document.querySelector("[data-fc-pick]"); el.focus({ preventScroll: true }); return document.activeElement === el; }'):
			return None
	if kind == 'own':
		page.evaluate('() => { for (const c of document.querySelector("[data-fc-pick]").children) c.style.setProperty("visibility", "hidden", "important"); }')
	# After the pose, not before it: the focus ring arrives a frame late, and
	# without this the null flip caught it mid-arrival (12 px of "noise" on a
	# focused radio) and the control refused the case.
	settle(page)
	before, noise = stable_shot(page, frame)
	if kind == 'state':
		page.evaluate('(js) => { const el = document.querySelector("[data-fc-pick]"); (new Function("el", js))(el); }', flip)
	else:
		page.evaluate('() => { document.querySelector("[data-fc-pick]").style.setProperty("visibility", "hidden", "important"); }')
	settle(page)
	after, moving = stable_shot(page, frame)
	noise = max(noise, moving)
	# Put the specimen back: the page is shared by every case at this width.
	page.evaluate(RESTORE)
	if pose == 'hover':
		page.mouse.move(0, 0)
	elif pose == 'focus':
		page.evaluate('() => document.activeElement && document.activeElement.blur()')
	return noise, diff_pixels(before, after)


def system_case(page, sel, want):
	"""The mark's computed paint, or None with nothing to measure.

	Returns (ok, what). A system colour keyword resolves to the platform's
	own value, so the comparison is against what the browser reports for
	that keyword on this page, not a hardcoded rgb.
	"""
	if not page.evaluate(PICK, [sel]):
		return None
	prop, keyword = want
	# The keyword resolves through `color` in every engine, and
	# `fill`/`stroke` accept the same <color> keywords, so the probe
	# reads the platform's own value for it.
	want_rgb = page.evaluate(
		"""([keyword]) => {
			const probe = document.createElement('span');
			document.body.appendChild(probe);
			probe.style.color = keyword;
			const want = getComputedStyle(probe).color;
			probe.remove();
			return want;
		}""",
		[keyword],
	)
	# A consumer's stylesheet loads after this one and may repaint the mark
	# for its own reasons. The forced-colors rule has to outrank that,
	# which is what its `!important` is for: without it the sheet's own
	# source order still wins, so a computed read alone cannot tell the two
	# apart. The CSSOM can: the parsed rule is asked whether the
	# declaration that paints the mark carries `!important`. That is the
	# sheet as the browser loaded it, not the file on disk.
	important = page.evaluate(
		"""([sel, prop]) => {
			for (const sheet of document.styleSheets) {
				let rules;
				try { rules = sheet.cssRules; } catch (e) { continue; }
				for (const rule of rules) {
					if (rule.type !== CSSRule.MEDIA_RULE) continue;
					if (!/forced-colors/.test(rule.conditionText || '')) continue;
					for (const inner of rule.cssRules) {
						if (inner.type !== CSSRule.STYLE_RULE) continue;
						if (!inner.selectorText.split(',').some(s => s.trim() === sel)) continue;
						const t = inner.style.getPropertyValue(prop);
						if (!t) continue;
						return inner.style.getPropertyPriority(prop) === 'important';
					}
				}
			}
			return null;
		}""",
		[sel, prop],
	)
	got = page.evaluate(
		"""([sel, prop]) => getComputedStyle(document.querySelector('[data-fc-pick]'))[prop]""",
		[sel, prop],
	)
	if important is not True:
		return False, '%s has no !important forced-colors declaration' % prop
	return got == want_rgb, '%s %s, want %s' % (prop, got, want_rgb)


def read_case(page, sel, probe, pose):
	"""The worst text contrast on the surface, or None with nothing to measure."""
	if not page.evaluate(READ_PICK, [sel]):
		return None
	host = page.locator('[data-fc-read]').first
	if pose == 'hover':
		try:
			host.hover(force=True, timeout=5000)
		except PlaywrightError:
			return None
	elif pose == 'focus':
		if not host.evaluate('el => { el.focus({ preventScroll: true }); return document.activeElement === el; }'):
			return None
	settle(page)
	got = page.evaluate(READ_JS, [probe])
	if pose == 'hover':
		page.mouse.move(0, 0)
	elif pose == 'focus':
		page.evaluate('() => document.activeElement && document.activeElement.blur()')
	return got


class Sweep(dict):
	"""The sweep's cases, plus the checks that are not cases.

	The style assertion, the STYLE_ABSENT assertions and the base layer's
	background-image assertions belong to a style or to a sweep, not to a
	case, so they ride alongside the mapping rather than inside it: the
	control's broken-case gate is about cases that cannot measure anything,
	and a style that never landed is not that. A caller that only wants the
	cases (tests/mutate-forced-colors.py) reads the mapping and ignores
	these.
	"""

	def __init__(self):
		super().__init__()
		self.style_check: tuple | None = None
		self.absent: list = []
		self.images: list = []


def listed_styles(browser):
	"""The style names on <html data-cm-styles>, in the page's order."""
	ctx = browser.new_context(viewport={'width': 1280, 'height': 900})
	page = ctx.new_page()
	page.goto(URL, wait_until='load', timeout=90000)
	wait_boot(page)
	got = page.evaluate(STYLES_JS)
	ctx.close()
	return got


def sweep(browser, forced, scheme, style=None):
	"""name -> (noise, px) from the width where the flip shows most, or None if never seen.

	style None = the page names no styles: nothing is seeded and every check
	is named for the scheme alone, which is what this harness printed before
	it knew styles existed. A listed style is seeded the way a returning
	visitor's choice arrives (localStorage, before any page script), read back
	off the element the guard writes, and named in every check, so two styles
	in one run never produce two identical check names.
	"""
	label = scheme if style is None else '%s/%s' % (style, scheme)
	best = Sweep()
	sysbest = {}
	for width in WIDTHS:
		ctx = browser.new_context(viewport={'width': width, 'height': 900}, reduced_motion='reduce',
			forced_colors='active' if forced else 'none', color_scheme=scheme)
		if CSS_OVERRIDE is not None:
			ctx.route('**/*.css', lambda route: route.fulfill(body=CSS_OVERRIDE, content_type='text/css'))
		# Only when the page says it has styles: on a build with no style
		# support this key is one nothing reads, and writing it would make
		# this a different run.
		if style is not None:
			ctx.add_init_script("try { localStorage.setItem('cm-style', '%s'); } catch (e) {}" % style)
		page = ctx.new_page()
		page.goto(URL, wait_until='load', timeout=90000)
		wait_boot(page)
		if style is not None and width == WIDTHS[0]:
			# The guard writes the style it applied, so a style that never
			# landed is named here rather than showing up as a whole sweep
			# measured in the wrong palette.
			got_style = page.evaluate(APPLIED_JS)
			best.style_check = ('%s: the page is in the %s style' % (label, style),
				got_style == style, got_style)
			for what, sel, pseudo in STYLE_ABSENT.get(style, []):
				got = page.evaluate(ABSENT_JS, [sel, pseudo])
				best.absent.append(('%s: %s is absent' % (label, what),
					got == 'absent',
					'no specimen on the page' if got is None else got))
		for kind, cases, pose in PLAN:
			for name, sel, flip in cases:
				name = name + (' (%s)' % pose if pose else '')
				got = run_case(page, kind, sel, flip, pose)
				if got is None:
					# setdefault, NOT assignment: a width that cannot measure a
					# mark must not erase a width that could. The 390px agenda
					# hides the guide's now-line on purpose (components.css),
					# so with WIDTHS=1280,390 the 390 pass would overwrite the
					# 1280 measurement with None and the control would report
					# "no visible specimen" for a line that is plainly there.
					# A later width still replaces a None (the elif below), so
					# this does not lock one in either.
					best.setdefault(name, None)
				elif best.get(name) is None or got[1] - got[0] > best[name][1] - best[name][0]:
					best[name] = got
			# The base layer's background images, forced sweep only: with forced
			# colors OFF they paint, so there is nothing to assert. Asserted on
			# the computed value, because Chromium drops the image itself and no
			# pixel moves when one of the rules goes.
			if forced:
				for name, sel in FORCED_ONLY:
					got = page.evaluate(IMAGE_JS, [sel])
					best.images.append((name, got == 'none', got))
			# The system-colour cases are not a flip: they read the computed
			# paint and compare it to the platform's own value for the keyword.
			# Kept in their own dict: the flip cases compare tuples of pixels.
			# A system colour is a property of the SHEET, not of one width, so
			# the FIRST failure is kept: a mark that loses its system colour at
			# 390px has lost it, and a later width that passes must not clear it.
			for name, sel, want in SYSTEM:
				got = system_case(page, sel, want)
				if got is None:
					sysbest.setdefault(name, None)
				elif name not in sysbest:
					sysbest[name] = got
				elif sysbest[name] is not None and sysbest[name][0] and not got[0]:
					# A pass at one width never clears a failure at another.
					sysbest[name] = got
		# Posed as well as at rest, for the reason the states are: a hover
		# rule that outranks the selection takes the text colour with it.
		for probe, prefix, pose in ((False, 'reads: ', None), (True, 'reads with content: ', None),
				(False, 'reads: ', 'hover'), (False, 'reads: ', 'focus')):
			for name, sel in READ:
				# The WORST ratio across the widths is the verdict: text has
				# to read at every width, where a state only has to show at one.
				name = prefix + name + (' (%s)' % pose if pose else '')
				got = read_case(page, sel, probe, pose)
				if got is None:
					best.setdefault(name, None)
				elif best.get(name) is None or got['ratio'] < best[name]['ratio']:
					best[name] = got
		ctx.close()
	best.update(sysbest)
	return best


PLAN = (
	('state', STATE, None),
	('state', STATE, 'hover'),
	('state', STATE, 'focus'),
	('mark', [(m[0], m[1], None) for m in MARK], None),
	('own', [(m[0], m[1], None) for m in OWN], None),
)


FLOOR = {m[0]: m[2] for m in MARK + OWN if len(m) > 2}


def differs(got, name=''):
	if isinstance(got, dict):
		return got['ratio'] >= 4.5
	if isinstance(got, tuple) and got and isinstance(got[0], bool):
		return got[0]
	return got is not None and got[1] - got[0] >= FLOOR.get(name, MIN_DIFF)


def describe(got):
	if got is None:
		return 'no visible specimen'
	if isinstance(got, dict):
		return '%.2f:1 worst, %s %s on %s' % (got['ratio'], got['what'], got['fg'], got['bg'])
	if isinstance(got, tuple) and got and isinstance(got[0], bool):
		return 'system colour ok' if got[0] else got[1]
	return '%d px differ' % got[1]


def main():
	failures = 0
	total = 0
	with sync_playwright() as p:
		browser = p.chromium.launch()
		# Read once, from a document with nothing seeded. A build with no
		# styles has exactly one style, `void`, and names it nowhere, so the
		# loop below runs once with style None and prints what it always did.
		for style in (listed_styles(browser) or [None]):
			control = sweep(browser, forced=False, scheme='dark', style=style)
			# The base layer's background images are assertions, not cases:
			# they run in the forced sweep only and never gate the control.
			forced_only = set(FORCED_ONLY_NAMES)
			# A resting case with no specimen is broken. A posed case with none
			# (a table row cannot take focus) is simply not applicable, and is
			# dropped here, by the control, before any verdict is read.
			#
			# A style may also REMOVE a decoration outright - iris hides the
			# terminal cursor and the header prompt, because a blinking block
			# is terminal furniture, not a brand mark. That is the style
			# working, not a specimen gone missing, so a case is dropped in a
			# NON-default style only when its selector is the one STYLE_ABSENT
			# asserts iris removes. Anything else missing in iris is still a
			# BROKEN CASE: a regression that hides a component must not be
			# able to buy its way out by looking like an intentional removal.
			# The default style still has to produce every one.
			# STYLE_ABSENT is keyed by (label, selector, pseudo) and the
			# control by LABEL, and the two spellings differ ("the terminal
			# cursor" against "terminal cursor") - so the allowlist is
			# projected onto its SELECTORS and matched through MARK. A
			# selector that names no case is simply inert.
			absentSel = {row[1] for row in STYLE_ABSENT.get(style, [])}
			removed = {row[0] for row in MARK if row[1] in absentSel}

			def absent(n):
				if control.get(n) is not None:
					return False
				return n.endswith(')') or n in removed
			names = [n for n in control if n not in forced_only and not absent(n)]
			style_removed = [n for n in control if n not in forced_only and n in removed
				and control.get(n) is None]
			# The system-colour cases are only meaningful with forced colors on;
			# with it off the author colour IS the paint, so they are not part of
			# the control's "every case measures" contract.
			sysnames = [n for n, _, _ in SYSTEM]
			names = [n for n in names if n not in sysnames]
			skipped = sorted(n for n in control if n not in names and n not in forced_only)
			noisy = lambda g: isinstance(g, tuple) and len(g) == 2 and isinstance(g[0], int) and g[0] >= MIN_DIFF
			broken = [n for n in names if not differs(control.get(n), n) or noisy(control[n])]
			if broken:
				for n in broken:
					got = control.get(n)
					why = ('no visible specimen on the page' if got is None else
						'unreadable with forced colors OFF: ' + describe(got) if isinstance(got, dict) else
						'two pictures of the untouched specimen differ by %d px' % got[0] if noisy(got) else
						'the flip changes %d px with forced colors OFF' % got[1])
					print('BROKEN CASE  %-34s %s' % (n, why))
				print('\n%d case(s) cannot measure anything; fix the harness or the specimen before reading a verdict' % len(broken))
				browser.close()
				return 2
			pre = '' if style is None else '%s/dark: ' % style
			print('%scontrol (forced colors off): all %d cases measure, noise floor %d px' % (
				pre, len(names), max(control[n][0] for n in names if isinstance(control[n], tuple))))
			print('%snot applicable (no specimen, or cannot take that pose): %s' % (pre, ', '.join(skipped) or 'none'))
			# The style the guard applied, and the marks this style removes.
			# Both are assertions rather than cases, so they are reported
			# here, once per style, and they are named like every other check.
			if style is not None:
				# Set at the first width of the control sweep above.
				assert control.style_check is not None
				name, ok, detail = control.style_check
				total += 1
				failures += 0 if ok else 1
				print('%s  %-34s %s' % ('ok  ' if ok else 'FAIL', name,
					'the guard applied it' if ok else 'got %r' % (detail,)))
				for name, ok, detail in control.absent:
					total += 1
					failures += 0 if ok else 1
					print('%s  %-34s %s' % ('ok  ' if ok else 'FAIL', name,
						'not painted' if ok else detail))
			for scheme in SCHEMES:
				got = sweep(browser, forced=True, scheme=scheme, style=style)
				# The forced-only image assertions join the verdict here, not in
				# the control: with forced colors off the images paint.
				for name, ok, detail in got.images:
					failures += 0 if ok else 1
					print('%s  forced/%-5s %-34s %s' % ('ok  ' if ok else 'FAIL', scheme, name,
						'background-image: none' if ok else 'background-image: %s' % (detail,)))
					total += 1
				for n in names + [n for n, _, _ in SYSTEM]:
					ok = differs(got.get(n), n)
					failures += 0 if ok else 1
					print('%s  forced/%-5s %-34s %s' % ('ok  ' if ok else 'FAIL', scheme, n, describe(got.get(n))))
					total += 1
				# Printed apart from the posed cases above, because the reason
				# is different: a pose that cannot apply, versus a decoration
				# the style deliberately does not draw.
				for n in style_removed:
					print('skip  forced/%-5s %-34s removed by style %s' % (scheme, n, style))
		browser.close()
	print('\n%d/%d forced-colors checks passed' % (total - failures, total))
	return 1 if failures else 0


if __name__ == '__main__':
	sys.exit(main())
