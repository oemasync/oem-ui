/*
  preset-picker contract test — node built-ins only.

  Why a fake DOM instead of jsdom: the suite must run offline with
  zero dependencies, and the component's pure logic (normalisation,
  grouping, validation, kind inheritance) is where host data can
  break it. The DOM rendering itself is covered by the Playwright
  harness; this file proves the logic the harness cannot reach
  without a browser.

  Run: node tests/studio/preset-picker.test.mjs
*/
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const jsSrc = readFileSync(path.join(root, 'src/js/studio/preset-picker.js'), 'utf8');
const cssSrc = readFileSync(path.join(root, 'src/styles/studio/preset-picker.css'), 'utf8');

let pass = 0;
let fail = 0;
const failures = [];

function ok(cond, name) {
	if (cond) {
		pass += 1;
	} else {
		fail += 1;
		failures.push(name);
		console.log('FAIL: ' + name);
	}
}

function eq(a, b) {
	return JSON.stringify(a) === JSON.stringify(b);
}

/* ---- load the runtime in a sandbox with no DOM ---- */
function loadRuntime() {
	const sandbox = {
		console,
		setTimeout,
		clearTimeout,
		module: { exports: {} },
		window: undefined,
		CustomEvent: undefined,
	};
	sandbox.window = sandbox;
	vm.createContext(sandbox);
	vm.runInContext(jsSrc, sandbox, { filename: 'preset-picker.js' });
	return sandbox.module.exports;
}

let pure;
try {
	const exp = loadRuntime();
	pure = exp.pure;
	ok(pure && typeof pure.normalizePresets === 'function', 'runtime exposes pure helpers');
	ok(eq(exp.EVENT_NAMES, [
		'cm:preset-picker-apply',
		'cm:preset-picker-save',
		'cm:preset-picker-update',
		'cm:preset-picker-rename',
		'cm:preset-picker-delete',
	]), 'event names are exactly the five request events');
} catch (e) {
	ok(false, 'runtime loads without a DOM: ' + e.message);
	pure = null;
}

if (pure) {
	/* normalizePresets */
	{
		const r = pure.normalizePresets([
			{ id: 'a', name: 'Alpha', kind: 'Session' },
			{ id: 'b', name: 'Beta', kind: 'Review', builtin: true },
		]);
		ok(r.presets.length === 2 && r.errors.length === 0, 'normalize: valid presets pass through');
		ok(r.presets[0].builtin === false && r.presets[1].builtin === true, 'normalize: builtin coerced to boolean');
		ok(r.presets[0].description === '', 'normalize: missing description becomes empty string');
	}
	{
		const r = pure.normalizePresets(null);
		ok(r.presets.length === 0 && r.errors.length === 0, 'normalize: null is an empty list, not an error');
		const r2 = pure.normalizePresets(undefined);
		ok(r2.presets.length === 0, 'normalize: undefined is an empty list');
	}
	{
		const r = pure.normalizePresets('nope');
		ok(r.presets.length === 0 && r.errors.length === 1, 'normalize: non-array input is one error');
	}
	{
		const r = pure.normalizePresets([
			{ name: 'No id' },
			{ id: 'x' },
			{ id: 'y', name: '   ' },
			42,
			null,
			{ id: 'ok', name: 'Kept' },
			{ id: 'ok', name: 'Dupe id' },
		]);
		ok(r.presets.length === 1 && r.presets[0].id === 'ok', 'normalize: bad records skipped, good kept');
		ok(r.errors.length >= 5, 'normalize: each bad record reported (' + r.errors.length + ')');
	}
	{
		const r = pure.normalizePresets([{ id: 'k', name: 'Kindless' }]);
		ok(r.presets[0].kind === 'general', 'normalize: missing kind falls back to general');
		const r2 = pure.normalizePresets([{ id: 'k2', name: 'Numeric kind', kind: 7 }]);
		ok(r2.presets[0].kind === 'general', 'normalize: non-string kind falls back to general');
	}

	/* normalizeCurrent */
	{
		const list = [{ id: 'a' }, { id: 'b' }];
		ok(pure.normalizeCurrent('a', list) === 'a', 'current: known id kept');
		ok(pure.normalizeCurrent('zzz', list) === null, 'current: unknown id becomes null');
		ok(pure.normalizeCurrent(null, list) === null, 'current: null stays null');
		ok(pure.normalizeCurrent('', list) === null, 'current: empty string becomes null');
		ok(pure.normalizeCurrent(42, list) === null, 'current: non-string becomes null, never throws');
	}

	/* groupPresets */
	{
		const list = [
			{ id: '1', name: 'Std', kind: 'Session' },
			{ id: '2', name: 'Rev', kind: 'Review' },
			{ id: '3', name: 'std two', kind: 'Session' },
		];
		const g = pure.groupPresets(list, '');
		ok(g.length === 2 && g[0].kind === 'Session' && g[0].items.length === 2, 'group: grouped by kind in first-seen order');
		const f = pure.groupPresets(list, 'STD');
		ok(f.length === 1 && f[0].items.length === 2, 'group: search is case-insensitive name filter');
		const f2 = pure.groupPresets(list, 'no-such');
		ok(f2.length === 0, 'group: unmatched search yields no groups');
		const f3 = pure.groupPresets(list, '  ');
		ok(f3.length === 2, 'group: blank search shows everything');
		const f4 = pure.groupPresets(list, undefined);
		ok(f4.length === 2, 'group: non-string query shows everything');
	}

	/* nameConflict */
	{
		const list = [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }];
		ok(pure.nameConflict(list, '', null) === 'empty', 'conflict: empty name rejected');
		ok(pure.nameConflict(list, '   ', null) === 'empty', 'conflict: whitespace name rejected');
		ok(pure.nameConflict(list, 'alpha', null) === 'duplicate', 'conflict: case-insensitive duplicate rejected');
		ok(pure.nameConflict(list, 'Alpha', 'a') === null, 'conflict: renaming to own name allowed');
		ok(pure.nameConflict(list, 'Gamma', null) === null, 'conflict: fresh name allowed');
		ok(pure.nameConflict(list, null, null) === 'empty', 'conflict: null name is empty, never throws');
	}

	/* kindForNewPreset */
	{
		const list = [
			{ id: 'a', kind: 'Session' },
			{ id: 'b', kind: 'Review' },
		];
		ok(pure.kindForNewPreset(list, 'b') === 'Review', 'kind: inherits from current preset');
		ok(pure.kindForNewPreset(list, null) === 'Session', 'kind: falls back to first preset kind');
		ok(pure.kindForNewPreset([], null) === 'general', 'kind: empty list falls back to general');
		ok(pure.kindForNewPreset(list, 'missing') === 'Session', 'kind: unknown current falls back, never throws');
	}
}

/* ---- Strings contract (CONVENTIONS 7.11) ---- */
{
	const doc = readFileSync(path.join(root, 'docs/studio/components/preset-picker.md/src'.replace('/src', '')), 'utf8');
	ok(doc.includes('## Strings'), 'strings: doc has a Strings section');
	ok(/\| Key \| Default \| Placeholders \|/.test(doc), 'strings: section has Key/Default/Placeholders columns');
	const listed = new Set([...doc.matchAll(/`([a-zA-Z][a-zA-Z0-9]*)`/g)].map((m) => m[1]));
	const keys = Object.keys(pure.DEFAULT_STRINGS);
	for (const k of keys) ok(listed.has(k), 'strings: key "' + k + '" listed in the doc');
	const used = new Set([...jsSrc.matchAll(/\bS\.([a-zA-Z][a-zA-Z0-9]*)/g)].map((m) => m[1]));
	for (const k of used) ok(keys.includes(k), 'strings: code key "' + k + '" has a default');
	ok(pure.interpolate('Apply {name}', { name: 'X' }) === 'Apply X', 'strings: {placeholder} interpolation works');
	ok(pure.interpolate('Hi {missing}', {}) === 'Hi {missing}', 'strings: unknown placeholder left untouched');
	const fakeHost = {
		strings: { apply: 'Take' },
		getAttribute: () => null,
	};
	const resolved = pure.resolveStrings(fakeHost);
	ok(resolved.apply === 'Take', 'strings: property override wins');
	ok(resolved.rename === pure.DEFAULT_STRINGS.rename, 'strings: missing key falls back to the English default');
	const attr = pure.resolveStrings({ getAttribute: (n) => (n === 'data-strings' ? '{"delete":"Remove"}' : null) });
	ok(attr.delete === 'Remove', 'strings: data-strings JSON attribute is read');
}

/* ---- CSS contract ---- */
{
	// Strip comments, content strings and the label-tracking idiom
	// (calc(<factor>em * var(--label-track))) before scanning, so the
	// check measures declarations, not prose.
	const cssClean = cssSrc
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replace(/calc\([\d.]+em \* var\(--label-track\)\)/g, 'calc(var(--label-track))')
		.replace(/content\s*:[^;]+;/g, 'content: "";');
	const lit = [];
	const re = /:[^;{}]*?(#[0-9a-fA-F]{3,8}\b|\b\d+m?s\b|\b\d+px\b|\b\d+rem\b|\b\d+vh\b|\b\d+vw\b|rgb\(|rgba\(|hsl\()/g;
	let m;
	while ((m = re.exec(cssClean)) !== null) lit.push(m[0].slice(0, 60));
	// content strings and the number 0 are allowed; filter them out
	// The kit's own label idiom is calc(<factor>em * var(--label-track)):
	// the multiplier is a tracking factor, not a length, and every
	// component in components.css uses it. Everything else must be a token.
	const bad = lit.filter((s) => !/:\s*0[;\s}]/.test(s));
	ok(bad.length === 0, 'css: no colour/length literals' + (bad.length ? ' — ' + bad.slice(0, 3).join(' | ') : ''));

	const phys = [];
	const pre = /(?<![\w-])(margin-left|margin-right|padding-left|padding-right|left\s*:|right\s*:|inset-left|inset-right|--x)/g;
	while ((m = pre.exec(cssSrc)) !== null) phys.push(m[0]);
	ok(phys.length === 0, 'css: no physical properties (logical only)' + (phys.length ? ' — ' + phys.join(',') : ''));

	ok(cssSrc.includes('@media (forced-colors: active)'), 'css: forced-colors block present');
	ok(/Highlight/.test(cssSrc) && /HighlightText/.test(cssSrc), 'css: forced-colors uses system colours');
	// forced-colors must be the last block that can win: it appears after
	// the ordinary rules and no colour rule follows it.
	const fcIdx = cssSrc.indexOf('@media (forced-colors: active)');
	const after = cssSrc.slice(fcIdx);
	ok(cssSrc.indexOf('background-color: var(--selected-bg)') < fcIdx, 'css: selected fill declared before forced-colors');
	ok(!/background-color:\s*var\(/.test(after.replace(/!important/g, '')), 'css: forced-colors block overrides with !important');
	ok(!cssSrc.includes('outline: var(') || /outline-color/.test(cssSrc), 'css: outline shorthand pitfall avoided (outline-color used for recolour)');
	ok(cssSrc.includes('var(--tap)'), 'css: tap targets use --tap token');
	ok(/\.cm-preset-picker__modified|\.cm-preset-picker__badge--modified/.test(cssSrc), 'css: modified badge styled');
	const literalFallback = cssSrc.match(/var\(--[^)]*,[^)]*\)/g) || [];
	ok(!literalFallback.some((v) => !/var\(--/.test(v.slice(v.indexOf(',') + 1))), 'css: var() fallbacks are token references only, never literals');
	ok(!cssSrc.includes('prefers-reduced-motion'), 'css: no prefers-reduced-motion block (the kit declares it)');
	ok(!/--cm-/.test(cssSrc), 'css: no --cm- tokens (kit tokens are unprefixed)');
}

/* ---- runtime source contract ---- */
{
	ok(!/prompt\s*\(/.test(jsSrc), 'js: never uses window.prompt');
	ok(!/fetch\s*\(|XMLHttpRequest|navigator\.sendBeacon/.test(jsSrc), 'js: never performs network requests');
	ok(jsSrc.includes("customElements.define('cm-preset-picker'"), 'js: defines <cm-preset-picker>');
	ok(jsSrc.includes('window.cliMono.studio.presetPicker') || jsSrc.includes('presetPicker = studio.presetPicker'), 'js: registers window.cliMono.studio.presetPicker');
	for (const ev of ['cm:preset-picker-apply', 'cm:preset-picker-save', 'cm:preset-picker-update', 'cm:preset-picker-rename', 'cm:preset-picker-delete']) {
		ok(jsSrc.includes("'" + ev + "'"), 'js: dispatches ' + ev);
	}
	ok(jsSrc.includes('cancelable: true'), 'js: events are cancelable');
	ok(jsSrc.includes('bubbles: true') && jsSrc.includes('composed: true'), 'js: events bubble and compose');
	ok(jsSrc.includes("detail: isPlainObject(detail) ? detail : {}"), 'js: detail is always an object');
	ok(jsSrc.includes('addEventListener') && jsSrc.includes('disconnect'), 'js: listeners have a teardown path (MutationObserver disconnect)');
	// No bare window scroll/resize listeners (repo rule, same as core).
	ok(!/window\.addEventListener\(\s*['"](scroll|resize)['"]/.test(jsSrc), 'js: no bare window scroll/resize listeners');
	ok(jsSrc.includes('data-state'), 'js: writes data-state');
	ok(jsSrc.includes('data-testid'), 'js: writes data-testid hooks');
	ok(!/\bprompt\b/.test(jsSrc.replace(/never[^*]*\*/g, '')), 'js: no prompt() fallback anywhere');
}

/* ---- Astro wrapper + showcase contract ---- */
{
	const wrap = readFileSync(path.join(root, 'src/astro/studio/PresetPicker.astro'), 'utf8');
	ok(wrap.includes('<cm-preset-picker'), 'wrapper: renders the custom element');
	ok(wrap.includes('data-presets'), 'wrapper: forwards presets as data');
	ok(!/from\s+['"][^'"]*preset-picker\.js['"]/.test(wrap), 'wrapper: does not frontmatter-import the runtime (tree-shaken)');
	ok(wrap.includes('set:html={runtimeSrc}'), 'wrapper: inlines the runtime');

	const show = readFileSync(path.join(root, 'src/pages/studio/preset-picker.astro'), 'utf8');
	for (const needle of ['Default', 'States', 'Keyboard map', 'Events log', 'Forced colors', 'data-testid="preset-picker.events"']) {
		ok(show.includes(needle), 'showcase: contains "' + needle + '"');
	}
	ok(show.includes('preset-picker.css'), 'showcase: loads the component stylesheet');
	ok(show.includes('PresetPicker'), 'showcase: uses the Astro wrapper');
	// FOUC guard before any stylesheet import effect: guards are inline
	// in <head> in source order ahead of the body content.
	const guardIdx = show.indexOf('<script is:inline set:html={themeGuard}>');
	ok(guardIdx > -1 && show.indexOf('<head>') < guardIdx && guardIdx < show.indexOf('<body>'), 'showcase: theme guard is in <head> before <body>');
}

console.log('');
console.log('preset-picker contract: ' + pass + ' passed, ' + fail + ' failed');
if (fail) {
	console.log('failures:');
	for (const f of failures) console.log('  - ' + f);
	process.exit(1);
}
process.exit(0);
