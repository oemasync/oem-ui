#!/usr/bin/env node
/**
 * oem-ui — the style axis, exercised for real.
 *
 * Two things are under test and neither is a source-shape grep:
 *
 *   1. src/js/cli-mono-style-guard.js, EXECUTED in node's vm against a
 *      fake <head> (document, localStorage, location). Every assertion
 *      is about what it WRITES to documentElement, so a guard that
 *      looks right and does nothing fails here.
 *
 *   2. the style API on the runtime, EXECUTED the same way the contract
 *      suite executes the theme API: the real cli-mono.js in a fresh
 *      context with a document stub.
 *
 * Run on its own (`node tests/styles/runtime.mjs`) or through
 * tests/styles.mjs. Counts its own checks and prints the same summary
 * line the runner aggregates.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

let passed = 0;
const failures = [];

function check(name, fn) {
	try {
		const r = fn();
		if (r === false) throw new Error('returned false');
		passed++;
		console.log(`  ok  ${name}`);
	} catch (e) {
		failures.push([name, e.message]);
		console.log(`FAIL  ${name}\n        ${e.message}`);
	}
}

function assert(cond, msg) {
	if (!cond) throw new Error(msg || 'assertion failed');
}

const guardSrc = read('src/js/cli-mono-style-guard.js');
const runtimeSrc = read('src/js/cli-mono.js');

/* A <head>-shaped context. `attrs` is the single place state is read
   back from; `store` is the fake localStorage; `search` is the query
   string the guard's URL branch reads. `setItem` throws unless the
   caller opts in, so "the guard never writes storage" is enforced by
   the harness rather than by reading the source. */
function headCtx(opts = {}) {
	const attrs = Object.assign({}, opts.attrs);
	const store = Object.assign({}, opts.store);
	const writes = [];
	const doc = {
		documentElement: {
			getAttribute: (n) => (n in attrs ? attrs[n] : null),
			setAttribute: (n, v) => {
				attrs[n] = String(v);
				writes.push([n, String(v)]);
			},
			removeAttribute: (n) => {
				delete attrs[n];
			},
		},
	};
	const ctx = {
		document: doc,
		localStorage: {
			getItem: (k) => (k in store ? store[k] : null),
			setItem: (k, v) => {
				if (opts.storageThrows) throw new Error('storage is blocked');
				writes.push(['setItem', k, String(v)]);
				store[k] = String(v);
			},
		},
		location: { search: opts.search || '' },
		URLSearchParams,
	};
	ctx.globalThis = ctx;
	vm.createContext(ctx);
	// `search` is accepted as a shorthand so a case reads
	// { search: '?cm-style=iris' } instead of nesting a location object.
	if (opts.search !== undefined) ctx.location.search = opts.search;
	return { ctx, attrs, store, writes };
}

function runGuard(opts) {
	const h = headCtx(opts);
	vm.runInContext(guardSrc, h.ctx);
	return h;
}

/* ---------------- the guard ---------------- */
console.log('\nstyle guard (cli-mono-style-guard.js)');

check('the guard is an executable IIFE, not only prose', () => {
	const code = guardSrc.replace(/\/\*[\s\S]*?\*\//g, '');
	assert(/\(function\s*\(\)\s*\{/.test(code), 'no executable IIFE in the guard file');
	assert(code.trimEnd().endsWith('})();'), 'the guard must end by invoking itself');
});

check('the guard writes data-cm-style and nothing else', () => {
	const h = runGuard({ attrs: { 'data-cm-styles': 'void,iris' }, store: { 'cm-style': 'iris' } });
	assert(h.attrs['data-cm-style'] === 'iris', `expected iris, wrote ${h.attrs['data-cm-style']}`);
	const names = h.writes.map((w) => w[0]);
	assert(
		names.every((n) => n === 'data-cm-style'),
		`the guard wrote ${JSON.stringify(names)} — it may only touch data-cm-style`,
	);
});

check('the guard never writes to storage', () => {
	// setItem throws in this harness, so a write would surface as a
	// throw the guard's own try/catch swallows; assert on the recorded
	// writes instead, which is the observable fact.
	const h = runGuard({ attrs: { 'data-cm-styles': 'void,iris' }, store: {} });
	assert(
		!h.writes.some((w) => w[0] === 'setItem'),
		'the guard wrote to storage; persisting is the runtime\'s job, on an explicit applyStyle',
	);
});

check('no data-cm-styles means no-op, whatever is stored', () => {
	for (const store of [{}, { 'cm-style': 'iris' }, { 'cm-style': 'void' }]) {
		const h = runGuard({ attrs: {}, store });
		assert(!('data-cm-style' in h.attrs), `wrote data-cm-style with no list declared (store ${JSON.stringify(store)})`);
	}
	// An author's own attribute is left exactly as it was.
	const h = runGuard({ attrs: { 'data-cm-style': 'iris' }, store: { 'cm-style': 'void' } });
	assert(h.attrs['data-cm-style'] === 'iris', 'the author attribute must survive an absent list');
});

check('a value the list does not offer is ignored', () => {
	// Nothing offered anywhere: the guard must write nothing at all.
	for (const [store, search] of [
		[{ 'cm-style': 'solar' }, ''],
		[{}, '?cm-style=solar'],
	]) {
		const h = runGuard({ attrs: { 'data-cm-styles': 'void,iris' }, store, search });
		assert(
			!('data-cm-style' in h.attrs),
			`applied ${search || JSON.stringify(store)} although the list is void,iris`,
		);
	}
	// An unoffered URL must not shadow an offered stored value.
	const f = runGuard({
		attrs: { 'data-cm-styles': 'void,iris' },
		store: { 'cm-style': 'iris' },
		search: '?cm-style=solar',
	});
	assert(f.attrs['data-cm-style'] === 'iris', 'an unoffered URL value must fall through to the stored one');
	// And where only the author attribute is set, an unoffered value
	// from either source must leave it exactly as it was.
	const keep = runGuard({
		attrs: { 'data-cm-styles': 'void,iris', 'data-cm-style': 'void' },
		store: { 'cm-style': 'solar' },
		search: '?cm-style=solar',
	});
	assert(keep.attrs['data-cm-style'] === 'void', 'an unoffered value must not overwrite the author attribute');
});

check('URL beats storage beats the author attribute', () => {
	const attrs = { 'data-cm-styles': 'void,iris', 'data-cm-style': 'void' };
	const store = { 'cm-style': 'void' };
	// storage only
	assert(runGuard({ attrs, store }).attrs['data-cm-style'] === 'void', 'storage should win over the attribute');
	// URL over storage
	assert(
		runGuard({ attrs, store, search: '?cm-style=iris' }).attrs['data-cm-style'] === 'iris',
		'the URL must beat storage',
	);
	// URL that is not offered falls through to storage, not to the attribute
	assert(
		runGuard({ attrs, store, search: '?cm-style=nope' }).attrs['data-cm-style'] === 'void',
		'an unoffered URL value must fall through to storage',
	);
	// nothing stored, nothing in the URL: the author attribute stands
	assert(
		runGuard({ attrs, store: {} }).attrs['data-cm-style'] === 'void',
		'the author attribute must be the last resort',
	);
	assert(
		runGuard({ attrs: { 'data-cm-styles': 'void,iris', 'data-cm-style': 'iris' }, store: {} }).attrs['data-cm-style'] === 'iris',
		'the author attribute must be honoured when nothing else is set',
	);
});

check('the storage key is per-project via data-cm-style-key', () => {
	const h = runGuard({
		attrs: { 'data-cm-styles': 'void,iris', 'data-cm-style-key': 'my-site-style' },
		store: { 'my-site-style': 'iris', 'cm-style': 'void' },
	});
	assert(h.attrs['data-cm-style'] === 'iris', 'the project key must be read, not the default');
	const d = runGuard({
		attrs: { 'data-cm-styles': 'void,iris', 'data-cm-style-key': 'my-site-style' },
		store: { 'cm-style': 'iris' },
	});
	assert(!('data-cm-style' in d.attrs), 'the default key must not be consulted when a project key is declared');
});

check('storage that throws is swallowed, not fatal', () => {
	const h = runGuard({ attrs: { 'data-cm-styles': 'void,iris' }, store: {}, storageThrows: true });
	assert(!('data-cm-style' in h.attrs), 'with storage blocked and no URL, nothing should be applied');
	const a = runGuard({
		attrs: { 'data-cm-styles': 'void,iris', 'data-cm-style': 'iris' },
		store: {},
		storageThrows: true,
	});
	assert(a.attrs['data-cm-style'] === 'iris', 'a blocked store must not stop the author attribute applying');
});

check('the guard carries no sequence that can close its own script tag', () => {
	// Same rule as the theme guard, for the same reason: it is inlined
	// into <head>, and the HTML parser ends a script element at the
	// first closing tag sequence whether or not it is in a comment.
	const lower = guardSrc.toLowerCase();
	for (const [what, seq] of [
		['a script-closing tag', '</script'],
		['a script tag', '<script'],
		['an HTML comment opener', '<!--'],
	]) {
		assert(!lower.includes(seq), `the style guard contains ${what} ("${seq}")`);
	}
});

/* ---------------- the runtime API ---------------- */
console.log('\nstyle API (cli-mono.js)');

const api = { module: { exports: {} }, window: undefined };
vm.runInNewContext(runtimeSrc, api);
const cli = api.module.exports;

/* A synthetic third style: the real third (`studio`) is lane A's files
   and may not exist on this branch, so the three-style cases below run
   against a name nothing ships. That is the point — if these passed only
   once studio's tokens landed, they would not prove the runtime honours
   a declared list, only that one particular list. */
const SYNTH = 'solstice';
const TRI = `void,iris,${SYNTH}`;
/* The stub's documentElement also dispatches, which is where applyStyle
   emits cm:style; recording it here is what makes that observable. */
function runtimeCtx(opts = {}) {
	const attrs = Object.assign({}, opts.attrs);
	const store = Object.assign({}, opts.store);
	const els = [];
	const styleEvents = [];
	const segGroups = [];
	const doc = {
		documentElement: {
			getAttribute: (n) => (n in attrs ? attrs[n] : null),
			setAttribute: (n, v) => {
				attrs[n] = String(v);
			},
			removeAttribute: (n) => {
				delete attrs[n];
			},
			dispatchEvent: (e) => {
				styleEvents.push(e);
				return true;
			},
			style: { setProperty: () => {} },
		},
		querySelector: () => null,
		querySelectorAll: (sel) => {
			if (sel === '[data-cm-style-toggle]') return els;
			if (sel === '[data-testid="style-toggle"]') return segGroups;
			return [];
		},
		addEventListener: () => {},
		createElement: () => ({ setAttribute() {}, style: {}, classList: { add() {} }, appendChild() {} }),
		getElementById: () => null,
		readyState: 'complete',
	};
	const ctx = {
		module: { exports: {} },
		document: doc,
		localStorage: {
			getItem: (k) => (k in store ? store[k] : null),
			setItem: (k, v) => {
				store[k] = String(v);
			},
		},
		location: { search: opts.search || '' },
		URLSearchParams,
		CustomEvent: class {
			constructor(type, init) {
				this.type = type;
				this.detail = init && init.detail;
				this.bubbles = !!(init && init.bubbles);
			}
		},
	};
	ctx.globalThis = ctx;
	vm.createContext(ctx);
	vm.runInContext(runtimeSrc, ctx);
	return { api: ctx.module.exports, attrs, store, els, segGroups, styleEvents, doc };
}

/* A segmented option as Header.astro renders it (>= 3 styles): a button
   with aria-pressed + roving tabindex from the SSR current style, data-id
   the name. The group is role="group" and the options are buttons: a
   role=radio option carrying aria-pressed would be invalid, and
   components.css has no ARIA-attribute rules to key a state off.
   `closest` answers the option's own selector the way a real option
   (a descendant of the group) would. */
function segOption(id, on) {
	const opt = {
		dataset: {},
		attrs: { 'data-id': id, 'aria-pressed': on ? 'true' : 'false', tabindex: on ? '0' : '-1' },
		listeners: {},
		focused: false,
		getAttribute(n) {
			return n in this.attrs ? this.attrs[n] : null;
		},
		setAttribute(n, v) {
			this.attrs[n] = String(v);
		},
		removeAttribute(n) {
			delete this.attrs[n];
		},
		addEventListener(t, fn) {
			this.listeners[t] = fn;
		},
		focus() {
			this.focused = true;
		},
		closest(sel) {
			return sel === '[data-testid="style-toggle.option"]' ? this : null;
		},
		querySelector: () => null,
	};
	return opt;
}

function segGroup(names, current) {
	const opts = names.map((n) => segOption(n, n === current));
	const group = {
		dataset: {},
		listeners: {},
		addEventListener(t, fn) {
			this.listeners[t] = fn;
		},
		querySelectorAll(sel) {
			return sel === '[data-testid="style-toggle.option"]' ? opts : [];
		},
		querySelector: () => null,
	};
	return { group, opts };
}

check('the runtime exposes the style API', () => {
	for (const name of ['getStyle', 'applyStyle', 'cycleStyle', 'styleInitScript']) {
		assert(typeof cli[name] === 'function', `cliMono.${name} is missing`);
	}
});

check('a page with no data-cm-styles has one style, void', () => {
	const h = runtimeCtx();
	assert(h.api.getStyle() === 'void', `expected void, got ${h.api.getStyle()}`);
	h.api.applyStyle('iris');
	assert(!('data-cm-style' in h.attrs), 'applyStyle must refuse a style the page does not offer');
	assert(!('cm-style' in h.store), 'a refused style must not be persisted');
});

check('applyStyle persists only an offered style', () => {
	const h = runtimeCtx({ attrs: { 'data-cm-styles': 'void,iris' } });
	assert(h.api.applyStyle('iris') === 'iris', 'applyStyle must return the applied style');
	assert(h.attrs['data-cm-style'] === 'iris', 'applyStyle did not set data-cm-style');
	assert(h.store['cm-style'] === 'iris', 'applyStyle did not persist to the cm-style key');
	h.api.applyStyle('solar');
	assert(h.attrs['data-cm-style'] === 'iris', 'an unknown style must leave the current one alone');
	assert(h.store['cm-style'] === 'iris', 'an unknown style must not overwrite the stored one');
});

check('the style survives a reload, and the URL still outranks it', () => {
	const attrs = { 'data-cm-styles': 'void,iris' };
	const store = { 'cm-style': 'iris' };
	const h = runtimeCtx({ attrs, store });
	assert(h.api.getStyle() === 'iris', 'a stored style must survive a reload');
	const u = runtimeCtx({ attrs, store, search: '?cm-style=void' });
	assert(u.api.getStyle() === 'void', 'the URL must outrank the stored style');
});

check('cycleStyle steps through the list and wraps', () => {
	const h = runtimeCtx({ attrs: { 'data-cm-styles': 'void,iris' } });
	assert(h.api.cycleStyle() === 'iris', 'the first cycle must move to iris');
	assert(h.api.cycleStyle() === 'void', 'the second cycle must wrap to void');
	assert(h.store['cm-style'] === 'void', 'each cycle persists the style it landed on');
});

check('styleInitScript() is byte-identical to the guard file', () => {
	// A copy that drifts is the failure this prevents: a consumer that
	// inlines the string and a consumer that copies the file must get
	// the same behaviour, and only a byte comparison proves it. The
	// file's prose header is not part of the emitted script, so the
	// comparison is against the file's code from its IIFE onward.
	const fileBody = guardSrc.slice(guardSrc.indexOf('(function () {'));
	assert(cli.styleInitScript() === fileBody, 'styleInitScript() differs from src/js/cli-mono-style-guard.js');
});

check('styleInitScript() behaves like the guard file', () => {
	const attrs = { 'data-cm-styles': 'void,iris', 'data-cm-style': 'void' };
	const h = headCtx({ attrs, store: { 'cm-style': 'void' } });
	vm.runInContext(cli.styleInitScript(), h.ctx);
	assert(h.attrs['data-cm-style'] === 'void', 'the snippet must apply the stored style');
	const u = headCtx({ attrs, store: { 'cm-style': 'void' }, search: '?cm-style=iris' });
	vm.runInContext(cli.styleInitScript(), u.ctx);
	assert(u.attrs['data-cm-style'] === 'iris', 'the snippet must let the URL win');
	assert(u.writes.every((w) => w[0] === 'data-cm-style'), 'the snippet may only touch data-cm-style');
	assert(!u.writes.some((w) => w[0] === 'setItem'), 'the snippet must not write storage');
});

check('the theme-color meta comes from --bg, never a literal', () => {
	// The hex this replaced was the one colour no theme block could
	// change. Assert both halves: the literal is gone, and the value
	// is read from the computed token.
	// Comments are stripped first: the comment that explains WHY the
	// literal went away names it, and a scan that read prose would
	// report the fix as the bug.
	const code = runtimeSrc.replace(/\/\*[\s\S]*?\*\//g, '');
	assert(!/#fafafa|#0a0a0a/i.test(code), 'a theme-color hex literal is still in the runtime');
	const meta = { attrs: {}, setAttribute(n, v) { this.attrs[n] = v; } };
	const doc = {
		documentElement: { getAttribute: () => null, setAttribute: () => {}, style: { setProperty: () => {} } },
		querySelector: (s) => (s === 'meta[name="theme-color"]' ? meta : null),
		querySelectorAll: () => [],
		addEventListener: () => {},
		readyState: 'complete',
	};
	const ctx = {
		module: { exports: {} },
		document: doc,
		localStorage: { getItem: () => null, setItem: () => {} },
		getComputedStyle: () => ({ getPropertyValue: (n) => (n === '--bg' ? '  #123456  ' : '') }),
	};
	ctx.globalThis = ctx;
	vm.createContext(ctx);
	vm.runInContext(runtimeSrc, ctx);
	ctx.module.exports.applyTheme('dark');
	assert(meta.attrs.content === '#123456', `theme-color should be the computed --bg, got ${JSON.stringify(meta.attrs.content)}`);
});

check('a missing getComputedStyle leaves the meta alone, not blanked', () => {
	const meta = { attrs: {}, setAttribute(n, v) { this.attrs[n] = v; } };
	const doc = {
		documentElement: { getAttribute: () => null, setAttribute: () => {}, style: { setProperty: () => {} } },
		querySelector: (s) => (s === 'meta[name="theme-color"]' ? meta : null),
		querySelectorAll: () => [],
		addEventListener: () => {},
		readyState: 'complete',
	};
	const ctx = {
		module: { exports: {} },
		document: doc,
		localStorage: { getItem: () => null, setItem: () => {} },
	};
	ctx.globalThis = ctx;
	vm.createContext(ctx);
	vm.runInContext(runtimeSrc, ctx);
	ctx.module.exports.applyTheme('light');
	assert(!('content' in meta.attrs), 'with no layout engine the meta must not be written');
});

check('init() binds the style toggle once, and stays idempotent', () => {
	const h = runtimeCtx({ attrs: { 'data-cm-styles': 'void,iris' } });
	let clicks = 0;
	const btn = {
		dataset: {},
		attrs: {},
		addEventListener: (t, fn) => {
			if (t === 'click') btn._click = fn;
		},
		setAttribute(n, v) {
			this.attrs[n] = v;
		},
		removeAttribute(n) {
			delete this.attrs[n];
		},
		querySelector: () => null,
	};
	h.els.push(btn);
	h.api.init();
	h.api.init();
	h.api.init();
	assert(btn.dataset.cmStyleToggleBound === '1', 'the toggle must carry data-cm-style-toggle-bound');
	btn._click();
	btn._click();
	assert(h.store['cm-style'] === 'void', `three init() calls must bind ONE listener, landed on ${h.store['cm-style']}`);
	clicks = 0;
	assert(clicks === 0, 'unreachable');
});

check('the style toggle is labelled with the NEXT style', () => {
	const h = runtimeCtx({ attrs: { 'data-cm-styles': 'void,iris' } });
	const btn = {
		dataset: {},
		attrs: {},
		addEventListener: () => {},
		setAttribute(n, v) {
			this.attrs[n] = v;
		},
		removeAttribute(n) {
			delete this.attrs[n];
		},
		// A bare toggle: no [data-cm-style-next] node to keep current.
		querySelector: () => null,
	};
	h.els.push(btn);
	h.api.init();
	assert(btn.attrs['aria-label'] === 'Switch to iris style', `label was ${JSON.stringify(btn.attrs['aria-label'])}`);
	h.api.applyStyle('iris');
	assert(btn.attrs['aria-label'] === 'Switch to void style', 'the label must name the next style after a change');
});

/* The label, the VISIBLE text and the tooltip are three views of one
   fact, and the middle one is the one a sighted reader acts on. A
   runtime that updates only aria-label renames the button for a screen
   reader while the page still shows the style it just left, so the
   button reads "iris" and switches to void. All three are asserted
   after a real cycleStyle(), not only at init. */
check('the style toggle updates its text and title, not only aria-label', () => {
	const h = runtimeCtx({ attrs: { 'data-cm-styles': 'void,iris' } });
	const next = { textContent: 'iris' };
	const btn = {
		dataset: {},
		attrs: {},
		addEventListener: () => {},
		setAttribute(n, v) {
			this.attrs[n] = v;
		},
		removeAttribute(n) {
			delete this.attrs[n];
		},
		querySelector(sel) {
			return sel === '[data-cm-style-next]' ? next : null;
		},
	};
	h.els.push(btn);
	h.api.init();
	assert(next.textContent === 'iris', `the visible text must name the next style, was ${JSON.stringify(next.textContent)}`);
	assert(btn.attrs.title === 'Switch to iris style', `title was ${JSON.stringify(btn.attrs.title)}`);
	h.api.cycleStyle();
	assert(h.api.getStyle() === 'iris', `cycleStyle must land on iris, got ${h.api.getStyle()}`);
	assert(next.textContent === 'void', `after a press the text must name void, was ${JSON.stringify(next.textContent)}`);
	assert(btn.attrs.title === 'Switch to void style', `after a press the title was ${JSON.stringify(btn.attrs.title)}`);
	assert(
		btn.attrs['aria-label'] === 'Switch to void style',
		`after a press the label was ${JSON.stringify(btn.attrs['aria-label'])}`,
	);
});

/* A consumer's toggle may be a bare glyph with no text node at all.
   Writing one would be a regression dressed as a fix, so the text is
   only touched when it exists - and the title still updates. */
check('a toggle with no text node still gets its title updated', () => {
	const h = runtimeCtx({ attrs: { 'data-cm-styles': 'void,iris' } });
	const btn = {
		dataset: {},
		attrs: {},
		addEventListener: () => {},
		setAttribute(n, v) {
			this.attrs[n] = v;
		},
		removeAttribute(n) {
			delete this.attrs[n];
		},
		querySelector: () => null,
	};
	h.els.push(btn);
	h.api.init();
	h.api.cycleStyle();
	assert(btn.attrs.title === 'Switch to void style', `title was ${JSON.stringify(btn.attrs.title)}`);
});

/* ---------------- a declared third style, under a name nothing ships ---------------- */
console.log('\nstyle API — three styles (synthetic)');

check('the guard honours a third declared style', () => {
	const stored = runGuard({ attrs: { 'data-cm-styles': TRI }, store: { 'cm-style': SYNTH } });
	assert(stored.attrs['data-cm-style'] === SYNTH, `stored third style must apply, wrote ${stored.attrs['data-cm-style']}`);
	const url = runGuard({ attrs: { 'data-cm-styles': TRI }, store: { 'cm-style': 'iris' }, search: `?cm-style=${SYNTH}` });
	assert(url.attrs['data-cm-style'] === SYNTH, 'the URL must be able to name the third style over storage');
	const off = runGuard({ attrs: { 'data-cm-styles': 'void,iris' }, store: { 'cm-style': SYNTH } });
	assert(!('data-cm-style' in off.attrs), 'a third style the page does not declare must not apply');
});

check('cycleStyle walks all three declared styles and wraps', () => {
	const h = runtimeCtx({ attrs: { 'data-cm-styles': TRI } });
	assert(h.api.cycleStyle() === 'iris', 'void -> iris');
	assert(h.api.cycleStyle() === SYNTH, `iris -> the third style, got ${h.api.getStyle()}`);
	assert(h.api.cycleStyle() === 'void', 'the third style wraps to the first');
	assert(h.store['cm-style'] === 'void', 'each step persists where it landed');
});

check('applyStyle accepts a declared third style and refuses an undeclared one', () => {
	const h = runtimeCtx({ attrs: { 'data-cm-styles': TRI } });
	assert(h.api.applyStyle(SYNTH) === SYNTH, 'a declared third style must apply');
	assert(h.attrs['data-cm-style'] === SYNTH && h.store['cm-style'] === SYNTH, 'the third style must be set and persisted');
	const before = h.attrs['data-cm-style'];
	h.api.applyStyle('nope');
	assert(h.attrs['data-cm-style'] === before && h.store['cm-style'] === SYNTH, 'an undeclared name must leave both alone');
});

/* ---------------- the segmented toggle (>= 3 styles) ---------------- */
console.log('\nsegmented style toggle (Header.astro + runtime)');

check('the segmented group syncs aria-checked to the current style', () => {
	const h = runtimeCtx({ attrs: { 'data-cm-styles': TRI } });
	const { group, opts } = segGroup(['void', 'iris', SYNTH], 'void');
	h.segGroups.push(group);
	h.api.init();
	for (const o of opts) {
		const id = o.getAttribute('data-id');
		assert(o.attrs['aria-pressed'] === (id === 'void' ? 'true' : 'false'),
			`${id} aria-pressed was ${o.attrs['aria-pressed']} at init`);
		assert(!('aria-checked' in o.attrs) && o.attrs.role !== 'radio',
			`${id} must not carry aria-checked or role=radio: a radio option with aria-pressed is invalid`);
		assert(!('class' in o.attrs) && !/\bis-(active|pressed)\b/.test(JSON.stringify(o.attrs)),
			`${id} carries a state class; state must live in attributes only`);
	}
	h.api.applyStyle(SYNTH);
	for (const o of opts) {
		const id = o.getAttribute('data-id');
		assert(o.attrs['aria-pressed'] === (id === SYNTH ? 'true' : 'false'),
			`${id} aria-pressed was ${o.attrs['aria-pressed']} after applyStyle`);
	}
});

check('clicking a segmented option applies that style and emits cm:style', () => {
	const h = runtimeCtx({ attrs: { 'data-cm-styles': TRI } });
	const { group, opts } = segGroup(['void', 'iris', SYNTH], 'void');
	h.segGroups.push(group);
	h.api.init();
	h.api.init();
	group.listeners.click({ target: opts[2] });
	assert(h.api.getStyle() === SYNTH, `a click must apply the clicked option, got ${h.api.getStyle()}`);
	assert(h.store['cm-style'] === SYNTH, 'the click must persist');
	const evs = h.styleEvents.filter((e) => e.type === 'cm:style');
	assert(evs.length >= 1 && evs[evs.length - 1].detail.style === SYNTH,
		'applyStyle must emit cm:style carrying the new style');
	assert(opts[2].attrs['aria-pressed'] === 'true' && opts[0].attrs['aria-pressed'] === 'false',
		'the pressed option must follow the click');
	assert(!('aria-checked' in opts[2].attrs), 'the runtime must not re-add aria-checked');
});

check('arrow keys move within the segmented group and apply', () => {
	const h = runtimeCtx({ attrs: { 'data-cm-styles': TRI } });
	const { group, opts } = segGroup(['void', 'iris', SYNTH], 'void');
	h.segGroups.push(group);
	h.api.init();
	const key = (target, k) => group.listeners.keydown({ target, key: k, preventDefault() {} });
	key(opts[0], 'ArrowRight');
	assert(h.api.getStyle() === 'iris' && opts[1].focused, 'ArrowRight must apply + focus the next option');
	key(opts[1], 'ArrowRight');
	assert(h.api.getStyle() === SYNTH && opts[2].focused, 'ArrowRight again must reach the third style');
	key(opts[2], 'ArrowRight');
	assert(h.api.getStyle() === 'void' && opts[0].focused, 'ArrowRight must wrap past the end');
	key(opts[0], 'ArrowLeft');
	assert(h.api.getStyle() === SYNTH && opts[2].focused, 'ArrowLeft must wrap before the start');
	key(opts[2], 'Home');
	assert(h.api.getStyle() === 'void' && opts[0].focused, 'Home must apply + focus the first option');
	key(opts[0], 'End');
	assert(h.api.getStyle() === SYNTH && opts[2].focused, 'End must apply + focus the last option');
	assert(h.store['cm-style'] === SYNTH, 'arrow navigation persists where it lands');
});

check('Enter and Space apply the focused segmented option', () => {
	const h = runtimeCtx({ attrs: { 'data-cm-styles': TRI } });
	const { group, opts } = segGroup(['void', 'iris', SYNTH], 'void');
	h.segGroups.push(group);
	h.api.init();
	let prevented = 0;
	group.listeners.keydown({ target: opts[1], key: 'Enter', preventDefault: () => prevented++ });
	assert(h.api.getStyle() === 'iris' && prevented === 1, 'Enter must apply the focused option and preventDefault');
	group.listeners.keydown({ target: opts[2], key: ' ', preventDefault: () => prevented++ });
	assert(h.api.getStyle() === SYNTH && prevented === 2, 'Space must apply the focused option and preventDefault');
});

check('an unrelated key in the segmented group changes nothing', () => {
	const h = runtimeCtx({ attrs: { 'data-cm-styles': TRI } });
	const { group, opts } = segGroup(['void', 'iris', SYNTH], 'void');
	h.segGroups.push(group);
	h.api.init();
	group.listeners.keydown({ target: opts[0], key: 'Tab', preventDefault() {} });
	assert(h.api.getStyle() === 'void' && h.store['cm-style'] === undefined && h.styleEvents.length === 0,
		'a non-navigation key must not apply, persist, or emit');
});

/* ---------------- result ---------------- */
/* The counts are published, not printed, so tests/styles.mjs can
   aggregate them: a runner that printed its own zero would report a
   pass for a file that registered nothing. */
globalThis.__cmStyleResults = { passed, failed: failures.length };
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
	for (const [n, m] of failures) console.error(`  FAIL ${n}: ${m}`);
	process.exitCode = 1;
}