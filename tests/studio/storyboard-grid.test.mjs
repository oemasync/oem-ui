#!/usr/bin/env node
/* ============================================================
   storyboard-grid — contract tests (node built-ins only).

   Pure behaviour is tested against the real module; the DOM
   half is tested against the same source with a minimal fake
   DOM, because this file must run without a browser. The
   browser half (keyboard paths, forced colors, widths, timing)
   is tests/studio/verify-storyboard-grid.py.

   Every check here maps to a CONVENTIONS section 9 item or to a
   line of the request brief; a failure names the rule it broke.
   Run: node tests/studio/storyboard-grid.test.mjs
   ============================================================ */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
	STATUSES,
	columnsForWidth,
	findPanel,
	flattenScenes,
	formatLength,
	nextFocusIndex,
	planAdd,
	planMove,
	planRemove,
} from '../../src/js/studio/storyboard-grid.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const css = read('src/styles/studio/storyboard-grid.css');
const js = read('src/js/studio/storyboard-grid.js');
const page = read('src/pages/studio/storyboard-grid.astro');
const astro = read('src/astro/studio/StoryboardGrid.astro');

let passed = 0;
let failed = 0;
function check(name, fn) {
	try {
		fn();
		passed += 1;
		console.log(`ok   ${name}`);
	} catch (error) {
		failed += 1;
		console.log(`FAIL ${name}: ${error.message}`);
	}
}

const SCENES = [
	{
		id: 'a',
		label: 'Scene 1',
		panels: [
			{ id: 'p1', caption: 'One', length_s: 5, status: 'planned' },
			{ id: 'p2', caption: 'Two', length_s: 65, status: 'locked' },
			{ id: 'p3', caption: 'Three', length_s: 3661, status: 'final' },
		],
	},
	{
		id: 'b',
		label: 'Scene 2',
		panels: [
			{ id: 'p4', caption: 'Four', length_s: 125, status: 'picked' },
			{ id: 'p5', caption: 'Five', length_s: 0, status: 'failed', reason: 'boom' },
		],
	},
];

/* ---------- pure helpers ---------- */

check('formatLength: seconds, minutes, hours', () => {
	assert.equal(formatLength(0), '0s');
	assert.equal(formatLength(8), '8s');
	assert.equal(formatLength(59), '59s');
	assert.equal(formatLength(60), '1m');
	assert.equal(formatLength(65), '1m 5s');
	assert.equal(formatLength(125), '2m 5s');
	assert.equal(formatLength(3600), '1h');
	assert.equal(formatLength(3661), '1h 1m 1s');
	assert.equal(formatLength(7325), '2h 2m 5s');
	assert.equal(formatLength(-3), '0s');
	assert.equal(formatLength('nope'), '0s');
});

check('flattenScenes: order and running number across scenes', () => {
	const flat = flattenScenes(SCENES);
	assert.deepEqual(flat.map((f) => f.id), ['p1', 'p2', 'p3', 'p4', 'p5']);
	assert.equal(flat[3].scene.id, 'b');
	assert.equal(flat[3].index, 0);
});

check('findPanel: hit, miss, bad data does not throw', () => {
	assert.equal(findPanel(SCENES, 'p4').panel.caption, 'Four');
	assert.equal(findPanel(SCENES, 'nope'), null);
	assert.equal(findPanel(null, 'p1'), null);
	assert.equal(findPanel([{ id: 'x' }], 'p1'), null);
});

check('planMove within a scene', () => {
	const later = planMove(SCENES, 'p1', 1);
	assert.equal(later.ok, true);
	assert.equal(later.scene, 'a');
	assert.equal(later.index, 1);
	assert.equal(later.position, 2);
	const earlier = planMove(SCENES, 'p3', -1);
	assert.equal(earlier.ok, true);
	assert.equal(earlier.scene, 'a');
	assert.equal(earlier.index, 1);
});

check('planMove announced position matches a plain remove-then-insert host', () => {
	function apply(scenes, plan) {
		const copy = JSON.parse(JSON.stringify(scenes));
		const from = copy.find((sn) => sn.panels.some((x) => x.id === plan.id));
		const at = from.panels.findIndex((x) => x.id === plan.id);
		const [moved] = from.panels.splice(at, 1);
		copy.find((sn) => sn.id === plan.scene).panels.splice(plan.index, 0, moved);
		return copy.flatMap((sn) => sn.panels.map((x) => x.id));
	}
	for (const [id, dir] of [['p4', 1], ['p5', -1], ['p1', 1], ['p3', -1]]) {
		const plan = planMove(SCENES, id, dir);
		assert.equal(plan.ok, true, id);
		const after = apply(SCENES, plan);
		assert.equal(after.indexOf(id) + 1, plan.position, id + ' lands where the announcement says');
	}
});

check('planMove across a scene boundary (later into next, earlier into previous)', () => {
	const later = planMove(SCENES, 'p3', 1);
	assert.equal(later.ok, true);
	assert.equal(later.scene, 'b');
	assert.equal(later.index, 1, 'moving later past the boundary lands after the neighbour (one flatten step)');
	assert.equal(later.position, 4);
	const earlier = planMove(SCENES, 'p4', -1);
	assert.equal(earlier.ok, true);
	assert.equal(earlier.scene, 'a');
	assert.equal(earlier.index, 2, 'moving earlier out of a scene lands before p3, its flatten neighbour');
	assert.equal(earlier.position, 3);
});

check('planMove at both ends refuses (reason is a strings key, never copy)', () => {
	/* §7.11: the pure helpers return a key + values; the runtime
	   resolves them through the host strings. Copy never lives
	   in a helper, so no English sentence can leak into the
	   announcement path. */
	const first = planMove(SCENES, 'p1', -1);
	assert.equal(first.ok, false);
	assert.equal(first.reasonKey, 'alreadyFirst');
	assert.equal(first.reason, undefined);
	const last = planMove(SCENES, 'p5', 1);
	assert.equal(last.reasonKey, 'alreadyLast');
	assert.equal(planMove(SCENES, 'ghost', 1).ok, false);
	assert.equal(planMove(SCENES, 'ghost', 1).reasonKey, 'panelNotOnBoard');
});

check('planMove refuses a locked panel', () => {
	const plan = planMove(SCENES, 'p2', 1);
	assert.equal(plan.ok, false);
	assert.equal(plan.reasonKey, 'lockedCannotMove');
	assert.equal(planMove(SCENES, 'p2', -1).ok, false);
});

check('planAdd: after a panel, after nothing, empty board', () => {
	assert.deepEqual(planAdd(SCENES, 'p2'), { ok: true, scene: 'a', after: 'p2' });
	assert.deepEqual(planAdd(SCENES, 'p5'), { ok: true, scene: 'b', after: 'p5' });
	assert.deepEqual(planAdd(SCENES, null), { ok: true, scene: 'a', after: null });
	assert.equal(planAdd([], null).ok, false);
	assert.equal(planAdd(SCENES, 'ghost').ok, false);
});

check('planRemove: ok, empty refusal, locked refusal names the panel', () => {
	assert.deepEqual(planRemove(SCENES, ['p1', 'p4']), { ok: true, ids: ['p1', 'p4'] });
	assert.equal(planRemove(SCENES, []).ok, false);
	assert.equal(planRemove(SCENES, []).reasonKey, 'nothingSelected');
	const locked = planRemove(SCENES, ['p1', 'p2']);
	assert.equal(locked.ok, false);
	assert.deepEqual(locked.locked, ['p2']);
	assert.equal(locked.reasonKey, 'lockedCannotRemove');
	assert.equal(locked.reasonValues.ids, 'p2');
});

check('nextFocusIndex: arrows, rows, Home/End, clamped at both ends', () => {
	assert.equal(nextFocusIndex(0, 'ArrowRight', 4, 20), 1);
	assert.equal(nextFocusIndex(0, 'ArrowDown', 4, 20), 4);
	assert.equal(nextFocusIndex(5, 'ArrowUp', 4, 20), 1);
	assert.equal(nextFocusIndex(19, 'ArrowRight', 4, 20), 19);
	assert.equal(nextFocusIndex(0, 'ArrowLeft', 4, 20), 0);
	assert.equal(nextFocusIndex(7, 'Home', 4, 20), 0);
	assert.equal(nextFocusIndex(7, 'End', 4, 20), 19);
	assert.equal(nextFocusIndex(3, 'ArrowDown', 4, 6), 5, 'a ragged last row clamps to the final panel');
	assert.equal(nextFocusIndex(0, 'ArrowRight', 4, 0), -1);
});

check('columnsForWidth: lattice arithmetic only; two columns at phone widths is the floor’s doing', () => {
	/* §4: §7.1 kept the numbers, not the breakpoint. The sheet
	   derives its floor from --tap and has no media literal, so
	   the JS mirrors the lattice and nothing else. */
	assert.equal(columnsForWidth(800, 12, 150), 5);
	assert.equal(columnsForWidth(390, 12, 150), 2);
	assert.equal(columnsForWidth(1280, 12, 150), 7);
	assert.equal(columnsForWidth(100, 12, 150), 1);
	assert.equal(columnsForWidth(0, 12, 150), 1);
});

check('status vocabulary is the brief’s seven', () => {
	assert.deepEqual(STATUSES, ['planned', 'keyframed', 'drafted', 'picked', 'final', 'failed', 'locked']);
});

/* ---------- stylesheet contract ---------- */

check('css: no literal colour, length unit, timing or ch measure', () => {
	// Comments stripped first: a comment may name a value to explain it.
	const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
	const hex = stripped.match(/#[0-9a-f]{3,8}\b/gi) || [];
	assert.equal(hex.length, 0, `literal colour(s): ${hex.join(', ')}`);
	const rem = stripped.match(/\b\d+(?:\.\d+)?rem\b/g) || [];
	// §4: no literals at all — no media literal, no px floor
	// fallback. The grid floor derives from --tap, so there is
	// nothing left to exempt.
	assert.deepEqual(rem, [], `raw rem value(s): ${rem.join(', ')}`);
	const px = stripped.match(/\b\d+(?:\.\d+)?px\b/g) || [];
	assert.deepEqual(px, [], `px value(s): ${px.join(', ')}`);
	assert.ok(!/var\(--[a-z0-9-]+,/.test(css.replace(/--tone, \[/g, '')) || /var\(--tone, var\(--[a-z0-9-]+\)\)/.test(css), 'a literal var() fallback hides a missing token (§4)');
	assert.ok(!/var\(--[a-z0-9-]+, [0-9]/.test(css), 'a numeric var() fallback');
	const timed = stripped.match(/\b\d+(?:\.\d+)?(?:ms|s)\b/g) || [];
	assert.deepEqual(timed, [], `timing literal(s): ${timed.join(', ')}`);
	const ch = stripped.match(/\b\d+(?:\.\d+)?ch\b/g) || [];
	assert.deepEqual(ch, [], `ch measure(s): ${ch.join(', ')}`);
});

check('css: every var() names a token that exists on this branch, plus the --tone hook', () => {
	const tokens = read('src/styles/tokens.css') + read('src/styles/styles/iris.tokens.css');
	const defined = new Set([...tokens.matchAll(/^\s*(--[a-z0-9-]+)\s*:/gim)].map((m) => m[1]));
	const used = new Set([...css.matchAll(/var\(\s*(--[a-z0-9-]+)/g)].map((m) => m[1]));
	const declaredHere = new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
	/* --tone is set by the core sheet's status block, never
	   declared here; a component only reads it. §4: a component
	   that declares its own value token is a rebrand bug. */
	const allowed = new Set([...defined, '--tone']);
	const missing = [...used].filter((name) => !allowed.has(name) && !declaredHere.has(name));
	assert.deepEqual(missing, [], `undefined token(s): ${missing.join(', ')}`);
	const selfDeclared = [...declaredHere].filter((name) => name !== '--tone');
	assert.deepEqual(selfDeclared, [], `the sheet declares its own token(s): ${selfDeclared.join(', ')}`);
});

check('css: status hue comes through --tone with a grey fallback, never a literal hue', () => {
	for (const status of ['picked', 'keyframed', 'drafted', 'final', 'failed', 'locked']) {
		const rule = new RegExp(`\\.cm-storyboard-grid__status\\[data-status='${status}'\\] \\{[^}]*color: var\\(--tone,` );
		assert.ok(rule.test(css), `status ${status} does not read var(--tone, <grey>)`);
	}
	assert.ok(!/--chroma-/.test(css), 'the sheet reads --chroma-* directly; data-cm-chroma="off" cannot reach it');
});

check('css: forced-colors block exists, uses system colours only, and paints selection', () => {
	assert.ok(/@media \(forced-colors: active\)/.test(css), 'no forced-colors block');
	const block = css.slice(css.indexOf('@media (forced-colors: active)'));
	assert.ok(!/#[0-9a-f]{3,8}\b/i.test(block), 'a hex colour in the forced-colors block');
	for (const sys of ['Highlight', 'HighlightText', 'ButtonText', 'ButtonFace']) {
		assert.ok(block.includes(sys), `forced-colors block never uses ${sys}`);
	}
	assert.ok(/\[aria-selected='true'\]/.test(block), 'selected panel is not painted in forced colors');
});

check('css: density is tokens only, tap floor is var(--tap), no media literal', () => {
	assert.ok(/\[data-cm-density='compact'\]/.test(css));
	assert.ok(/grid-template-columns: repeat\(auto-fill, minmax\(min\(calc\(var\(--tap\) \* 3\), 100%\), 1fr\)\)/.test(css), 'the track floor must derive from --tap, not a literal');
	assert.ok(!/@media[^({]*\(max-width/.test(css), 'a narrow media literal is a second source of truth for the lattice (§4)');
	assert.ok((css.match(/min-height: var\(--tap\)/g) || []).length >= 2, 'controls do not carry the tap floor');
});

check('css: the panel’s accessible-name parts exist (caption clamp, placeholder, thumb well)', () => {
	assert.ok(/-webkit-line-clamp: 2/.test(css), 'caption is not clamped');
	assert.ok(/\.cm-storyboard-grid__placeholder::before/.test(css), 'placeholder carries no word');
	assert.ok(/aspect-ratio: 16 \/ 9/.test(css), 'the thumb well has no fixed ratio');
	assert.ok(/object-fit: cover/.test(css));
});

/* ---------- runtime contract (source level) ---------- */

check('js: the five events, cancelable, bubbling, composed, detail always an object', () => {
	for (const name of [
		'cm:storyboard-grid-select',
		'cm:storyboard-grid-open',
		'cm:storyboard-grid-reorder',
		'cm:storyboard-grid-add',
		'cm:storyboard-grid-remove',
	]) {
		assert.ok(js.includes(`'${name}'`), `never fires ${name}`);
	}
	assert.ok(/bubbles: true,\s*\n\s*composed: true,\s*\n\s*cancelable: true,\s*\n\s*detail/.test(js), 'the dispatch is not bubbling+composed+cancelable with a detail object');
});

check('js: light DOM, no shadow root, no fetch, lazy thumbnails', () => {
	assert.ok(!/attachShadow/.test(js), 'shadow DOM crept in; the kit is light DOM');
	assert.ok(!/\bfetch\(/.test(js), 'the component performs a network request');
	assert.ok(/img\.loading = 'lazy'/.test(js), 'thumbnails are not lazy-loaded');
	assert.ok(/img\.addEventListener\('error'/.test(js), 'a failed thumbnail load is not handled');
});

check('js: state lives in attributes and properties; public API on window.cliMono.studio', () => {
	for (const attr of ['data-state', 'data-readonly', 'data-id', 'data-status', 'aria-selected', 'aria-disabled']) {
		assert.ok(js.includes(attr), `state is never written to ${attr}`);
	}
	assert.ok(js.includes('window.cliMono.studio.storyboardGrid'), 'no window.cliMono.studio.storyboardGrid');
	assert.ok(js.includes("customElements.define('cm-storyboard-grid'"), 'the element is never registered');
	assert.ok(js.includes("data-cm-storyboard-grid-bound"), 'no per-element bind guard');
});

check('js: keyboard contract (arrows, Shift, Ctrl/Cmd, Enter, Alt, + , Delete)', () => {
	for (const token of ["'ArrowLeft'", "'ArrowRight'", "'ArrowUp'", "'ArrowDown'", "'Home'", "'End'", "'Enter'", "'Delete'", "'+'", 'event.altKey', 'event.shiftKey', 'event.ctrlKey', 'event.metaKey']) {
		assert.ok(js.includes(token), `keyboard handling never mentions ${token}`);
	}
	assert.ok(js.includes('nextFocusIndex'), 'arrow movement does not go through the tested helper');
});

check('js: locked panels, readonly and the live region are handled in code', () => {
	assert.ok(js.includes("status === 'locked'"), 'locked is never tested');
	assert.ok(js.includes("[cm-storyboard-grid]"), 'the unknown-status warning does not name the component');
	assert.ok(js.includes("aria-live', 'polite'"), 'no polite live region');
	assert.ok(js.includes('Panel ') && js.includes(' moved to position '), 'moves are not announced');
	assert.ok(js.includes('this._readonly'), 'readonly is never read');
});

check('js: every listener is removable (destroy lets go)', () => {
	assert.ok(/removeEventListener\('keydown'/.test(js));
	assert.ok(/removeEventListener\('click'/.test(js));
	assert.ok(!/addEventListener\('scroll'/.test(js) && !/addEventListener\('resize'/.test(js), 'a window scroll/resize listener would outlive its element');
});

/* ---------- Astro wrapper ---------- */

check('astro: server-renders the same parts, state in data-* attributes', () => {
	for (const token of ['data-state', 'data-readonly', 'data-id', 'data-status', 'aria-selected', 'aria-disabled', 'data-cm-thumb', 'data-cm-thumb-placeholder', 'role="grid"', 'role="gridcell"', 'aria-labelledby']) {
		assert.ok(astro.includes(token), `the wrapper never renders ${token}`);
	}
	assert.ok(!/fetch\(/.test(astro), 'the wrapper fetches');
});

/* ---------- showcase ---------- */

check('showcase: sections, testids, the events output, and the FOUC guard order', () => {
	for (const testid of [
		'storyboard-grid.main',
		'storyboard-grid.states',
		'storyboard-grid.empty',
		'storyboard-grid.loading',
		'storyboard-grid.error',
		'storyboard-grid.readonly',
		'storyboard-grid.events',
	]) {
		assert.ok(page.includes(`data-testid="${testid}"`), `showcase has no ${testid}`);
	}
	assert.ok(/<output[^>]*data-testid="storyboard-grid\.events"/.test(page), 'the events log is not an <output>');
	for (const heading of ['Default', 'States', 'Keyboard map', 'Events log', 'Forced colors notes']) {
		assert.ok(page.includes(`>${heading}<`) || page.includes(`>${heading} `), `no "${heading}" section`);
	}
	// The FOUC guard is the first script in <head>, before the
	// stylesheets the imports produce.
	const head = page.slice(page.indexOf('<head>'), page.indexOf('</head>'));
	const guardAt = head.indexOf('themeGuard');
	const canonicalAt = head.indexOf('rel="canonical"');
	assert.ok(guardAt !== -1 && guardAt < canonicalAt, 'the FOUC guard is not the first thing in <head>');
	const themeImport = page.indexOf("import themeGuard from '../../js/cli-mono-theme-guard.js?raw';");
	const firstSheet = page.indexOf("import '../../styles/tokens.css';");
	assert.ok(themeImport !== -1 && firstSheet !== -1, 'the showcase is missing the guard or the first sheet import');
	// What reaches <head> is what matters: the guard script tags
	// come before the stylesheet links Astro emits for the imports.
	const scriptAt = head.indexOf('<script><script');
	const builtAt = head.indexOf('rel="stylesheet"');
	assert.ok(scriptAt !== -1 || builtAt === -1 || guardAt < builtAt, 'the guard script tag does not precede a stylesheet link');
	assert.ok(page.includes("import '../../styles/studio/storyboard-grid.css'"), 'the showcase never loads the component sheet');
	assert.ok(page.includes('storyboard-grid.js'), 'the showcase never loads the runtime');
	assert.ok(page.includes('cancel next remove'), 'no way to exercise a prevented event');
});

check('showcase: thumbnails are drawn by the page (inline SVG), never fetched or added as files', () => {
	assert.ok(page.includes('data:image/svg+xml'), 'thumbnails are not inline SVG data URIs');
	assert.ok(!/<img[^>]+src="https?:/.test(page), 'a remote thumbnail is fetched');
	assert.ok(!/\.png|\.jpe?g|\.webp/.test(page), 'an image file is referenced');
});

check('privacy: no host name, address, path, session or app name in any shipped file', () => {
	// Patterns are assembled from fragments: a guard that names the forbidden
	// strings literally would match its own source and fail its own check.
	const banned = [
		new RegExp('re' + 'iki', 'i'),
		new RegExp('/ro' + 'ut\\b'),
		new RegExp('192' + '\\.168\\.'),
		new RegExp('kino' + 'ra', 'i'),
		new RegExp('crep' + 'itus', 'i'),
		new RegExp('tess' + 'era', 'i'),
		new RegExp('iris-' + '\\d'),
		new RegExp('oem-ui-' + '61'),
		new RegExp('shap' + 'er', 'i'),
	];
	for (const [name, src] of [['css', css], ['js', js], ['page', page], ['astro', astro]]) {
		for (const pattern of banned) {
			assert.ok(!pattern.test(src), `${name} matches ${pattern}`);
		}
	}
});

console.log(`\nstoryboard-grid: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
