import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

let passed = 0;
let failed = 0;
const failures = [];

function check(name, fn) {
	try {
		fn();
		passed++;
		console.log('ok - ' + name);
	} catch (err) {
		failed++;
		failures.push(name + ': ' + err.message);
		console.log('not ok - ' + name + ' :: ' + err.message);
	}
}

const cssPath = 'src/styles/studio/model-picker.css';
const jsPath = 'src/js/studio/model-picker.js';
const astroPath = 'src/astro/studio/ModelPicker.astro';
const pagePath = 'src/pages/studio/model-picker.astro';
const docPath = 'docs/studio/components/model-picker.md';
const changelogPath = 'changelog.d/studio-model-picker.md';

const css = read(cssPath);
const js = read(jsPath);
const astro = read(astroPath);
const page = read(pagePath);

/* ---------- file set ---------- */

check('all eight files exist', () => {
	[cssPath, jsPath, astroPath, pagePath, 'tests/studio/model-picker.test.mjs', 'tests/studio/verify-model-picker.py', docPath, changelogPath].forEach((rel) => {
		assert.ok(existsSync(path.join(root, rel)), rel + ' missing');
	});
});

check('component does not redefine an existing class', () => {
	assert.ok(!/(^|\n)\.(cm-slider|cm-field)\b/.test(css), 'redefines .cm-slider or .cm-field');
	assert.ok(!/^\.cm-(slider|field)\s*[,{]/m.test(css));
});

/* ---------- CSS contract ---------- */

check('CSS uses var() throughout and no hex literals', () => {
	assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'hex literal found in CSS');
});

check('CSS has no px literals outside the 1px hairline idiom', () => {
	const px = css.match(/(?<![\w-])\d+(?:\.\d+)?px/g) || [];
	const bad = px.filter((v) => v !== '1px');
	assert.deepEqual(bad, [], 'px literals: ' + bad.join(', '));
});

check('CSS reads tone only via --tone and never --chroma directly', () => {
	const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
	assert.ok(!/--chroma-/.test(bare), '--chroma-* used directly');
	assert.ok(bare.includes('var(--tone'), 'no --tone read');
});

check('CSS carries a forced-colors block with system colours', () => {
	assert.ok(css.includes('@media (forced-colors: active)'), 'missing forced-colors block');
	assert.ok(css.includes('Highlight'), 'no Highlight in forced colors');
	assert.ok(css.includes('CanvasText'), 'no CanvasText in forced colors');
});

check('CSS adds no reduced-motion block (base.css covers the kit)', () => {
	assert.ok(!css.includes('@media (prefers-reduced-motion'), 'kit CSS adds a reduced-motion block');
});

check('CSS uses no literal var() fallbacks and font-family inherits', () => {
	assert.ok(!/var\(--[\w-]+\s*,\s*[^)]*\)/.test(css), 'literal var() fallback found');
	assert.ok(!css.includes('font-family: var(--font-ui)'), 'font-family must inherit, not read --font-ui');
	assert.ok(css.includes('font-family: inherit;'), 'no inheriting font-family');
});

check('CSS selection is a highlight treatment, not a bare fill', () => {
	assert.ok(css.includes("[aria-selected='true']"), 'no selected-row rule');
	assert.ok(css.includes('var(--selected-bg)'), 'no selected token read');
});

check('CSS uses logical properties only', () => {
	assert.ok(!/(margin|padding|border)-(left|right)\s*:/.test(css), 'physical margin/padding side');
	assert.ok(!/^\s*(left|right)\s*:/m.test(css), 'physical left/right inset');
});

check('CSS declares the primitive classes the JS renders', () => {
	[
		'.cm-model-picker',
		'.cm-model-picker__head',
		'.cm-model-picker__search-input',
		'.cm-model-picker__list',
		'.cm-model-picker__row',
		'.cm-model-picker__name',
		'.cm-model-picker__meta',
		'.cm-model-picker__status',
		'.cm-model-picker__fit',
		'.cm-model-picker__progress',
		'.cm-model-picker__progress-fill',
		'.cm-model-picker__action',
		'.cm-model-picker__state',
		'.cm-model-picker__toggle'
	].forEach((sel) => assert.ok(css.includes(sel), sel + ' not declared'));
});

check('CSS compact panel uses the popover layer token', () => {
	assert.ok(css.includes('var(--z-popover)'), 'no --z-popover read');
	assert.ok(css.includes('[compact]'), 'no compact mode rule');
	assert.ok(css.includes(':popover-open'), 'no popover-open rule');
});

/* ---------- token audit against the real token files ---------- */

check('every var(--token) read is declared on this branch', () => {
	const tokenFiles = [
		read('src/styles/tokens.css'),
		read('src/styles/base.css'),
		read('src/styles/components.css'),
		read('src/styles/styles/iris.tokens.css'),
		read('src/styles/styles/iris.font.css'),
		read(cssPath)
	].join('\n');
	const defined = new Set();
	for (const m of tokenFiles.matchAll(/(--[\w-]+)\s*:/g)) defined.add(m[1]);
	const reads = new Map();
	for (const m of css.matchAll(/var\((--[\w-]+)(?:\s*,\s*([^)]*))?\)/g)) {
		reads.set(m[1], (reads.get(m[1]) || 0) + 1);
	}
	const missing = [...reads.keys()].filter((name) => !defined.has(name));
	assert.deepEqual(missing, [], 'undefined tokens read: ' + missing.join(', '));
});

check('every token the JS reads is defined or named in the doc', () => {
	const doc = read(docPath);
	const reads = new Set();
	for (const m of (css + js).matchAll(/var\((--[\w-]+)/g)) reads.add(m[1]);
	const tokenFiles = [
		read('src/styles/tokens.css'),
		read('src/styles/base.css'),
		read('src/styles/components.css'),
		read('src/styles/styles/iris.tokens.css'),
		read('src/styles/styles/iris.font.css'),
		css
	].join('\n');
	const defined = new Set();
	for (const m of tokenFiles.matchAll(/(--[\w-]+)\s*:/g)) defined.add(m[1]);
	for (const name of reads) {
		assert.ok(defined.has(name) || doc.includes(name), name + ' neither defined nor documented');
	}
});

/* ---------- JS contract ---------- */

check('JS defines the custom element with light DOM only', () => {
	assert.ok(js.includes("customElements.define"), 'no customElements.define');
	assert.ok(js.includes("'cm-model-picker'"), 'element name missing');
	assert.ok(!js.includes('attachShadow'), 'shadow DOM used');
	assert.ok(js.includes("bubbles: true"), 'events do not bubble');
	assert.ok(js.includes('composed: true'), 'events not composed');
	assert.ok(js.includes('cancelable: true'), 'events not cancelable');
});

check('JS names all four request events with {id} detail', () => {
	['cm:model-picker-select', 'cm:model-picker-fetch', 'cm:model-picker-retry', 'cm:model-picker-details'].forEach((name) => {
		assert.ok(js.includes("'" + name + "'"), name + ' missing');
	});
	assert.ok(js.includes('detail: { id: id }'), 'detail is not {id}');
});

check('JS never performs a network request', () => {
	assert.ok(!/\bfetch\s*\(/.test(js), 'fetch() call present');
	assert.ok(!/XMLHttpRequest/.test(js), 'XMLHttpRequest present');
	assert.ok(!/navigator\.sendBeacon/.test(js), 'sendBeacon present');
});

check('JS handles every status and fit value', () => {
	['ready', 'missing', 'downloading', 'error', 'unknown'].forEach((s) => {
		assert.ok(js.includes("'" + s + "'") || js.includes('"' + s + '"'), 'status ' + s + ' unhandled');
	});
	['yes', 'tight', 'no'].forEach((f) => assert.ok(js.includes("'" + f + "'"), 'fit ' + f + ' unhandled'));
});

check('JS warns and renders unknown on bad host data instead of throwing', () => {
	assert.ok(js.includes('console.warn'), 'no console.warn path');
	assert.ok(js.includes('[cm-model-picker]'), 'warn does not name the component');
	assert.ok(js.includes('unknown status'), 'unknown-status path missing');
	assert.ok(js.includes('catch'), 'no guarded JSON parse');
});

check('JS roving tabindex and keyboard map are present', () => {
	assert.ok(js.includes("setAttribute('tabindex'"), 'no tabindex management');
	assert.ok(js.includes("'ArrowDown'") && js.includes("'ArrowUp'"), 'arrow keys missing');
	assert.ok(js.includes("'Home'") && js.includes("'End'"), 'Home/End missing');
	assert.ok(js.includes("'Enter'"), 'Enter missing');
	assert.ok(js.includes("=== 'd'"), 'details key missing');
	assert.ok(js.includes("=== 'r'"), 'retry key missing');
});

check('JS exposes the programmatic API on cliMono.studio.modelPicker', () => {
	assert.ok(js.includes('cliMono'), 'cliMono namespace missing');
	assert.ok(js.includes('studio.modelPicker') || js.includes('.studio'), 'studio namespace missing');
	assert.ok(js.includes('create:'), 'create() missing');
	assert.ok(js.includes('setData'), 'setData missing');
	assert.ok(js.includes('getData'), 'getData missing');
});

check('JS binds popover for compact mode and never a bare window listener', () => {
	assert.ok(js.includes("setAttribute('popover'"), 'popover not set');
	assert.ok(js.includes('showPopover'), 'showPopover missing');
	const windowListeners = js.match(/window\.addEventListener/g) || [];
	assert.equal(windowListeners.length, 0, 'bare window listener present');
});

check('JS carries the documented state attributes', () => {
	assert.ok(js.includes("setAttribute('data-state'"), 'data-state missing');
	assert.ok(js.includes("setAttribute('data-status'"), 'data-status missing');
	assert.ok(js.includes("setAttribute('data-fit'"), 'data-fit missing');
	assert.ok(js.includes("setAttribute('aria-selected'"), 'aria-selected missing');
	assert.ok(js.includes("setAttribute('aria-busy'"), 'aria-busy missing');
	assert.ok(js.includes("setAttribute('aria-valuenow'"), 'aria-valuenow missing');
});

const STRING_KEYS = ['searchLabel', 'listLabel', 'noModelSelected', 'statusReady', 'statusMissing', 'statusDownloading', 'statusError', 'statusUnknown', 'statusNone', 'fitYes', 'fitTight', 'fitNo', 'fitUnknown', 'rowLabel', 'sizeOnDisk', 'vramMeta', 'ramMeta', 'vramNeededAvailable', 'ramNeededAvailable', 'doesNotFitReason', 'progressLabel', 'progressUnknown', 'progressDownloaded', 'downloadFailed', 'selectLabel', 'selectedLabel', 'selectLabelFor', 'downloadLabel', 'downloadLabelFor', 'retryLabel', 'retryLabelFor', 'downloadingLabel', 'downloadingLabelFor', 'detailsLabel', 'detailsLabelFor', 'errorTitle', 'errorBody', 'noMatchesTitle', 'noMatchesBody', 'noModelsTitle', 'noModelsForOperation', 'noModelsBody'];

check('JS routes built-in text through the strings contract', () => {
	assert.ok(js.includes('DEFAULT_STRINGS'), 'English defaults table missing');
	assert.ok(js.includes('data-strings'), 'data-strings attribute not read');
	assert.ok(js.includes("Object.defineProperty(ModelPickerElement.prototype, 'strings'"), 'strings property missing');
	assert.ok(js.includes('_str('), 'no string lookup in rendering');
	assert.ok(!js.includes('STATUS_WORD') && !js.includes('FIT_WORD'), 'hardcoded word tables survived');
});

check('doc has a Strings section listing every key the code uses', () => {
	const doc = read(docPath);
	assert.ok(doc.includes('## Strings'), '## Strings section missing');
	const used = new Set();
	for (const m of js.matchAll(/_str\('([a-zA-Z]+)'\)|_str\(keys\[|'(statusReady|statusMissing|statusDownloading|statusError|statusUnknown|fitYes|fitTight|fitNo|fitUnknown)'/g)) {
		if (m[1]) used.add(m[1]);
		if (m[2]) used.add(m[2]);
	}
	const defaultsBlock = js.slice(js.indexOf('var DEFAULT_STRINGS')); 	for (const def of defaultsBlock.matchAll(/\n\t\t([a-zA-Z]+): '/g)) used.add(def[1]);
	for (const key of STRING_KEYS) {
		assert.ok(doc.includes('`' + key + '`'), key + ' not listed in the Strings table');
	}
	for (const key of used) {
		assert.ok(STRING_KEYS.includes(key), 'code key ' + key + ' missing from STRING_KEYS');
		assert.ok(doc.includes('`' + key + '`'), key + ' not listed in the Strings table');
	}
});

check('JS interpolation replaces {placeholders}', () => {
	assert.ok(js.includes('interpolateString'), 'interpolation helper missing');
	assert.ok(js.includes('\\{(\\w+)\\}'), 'placeholder pattern missing');
});

check('JS is idempotent via a bound marker', () => {
	assert.ok(js.includes('cmModelPickerBound'), 'bound marker missing');
	assert.ok(js.includes('customElements.get'), 'redefine guard missing');
});

check('JS never downloads: fetch is an event name, not a call', () => {
	const eventNames = js.match(/cm:model-picker-fetch/g) || [];
	assert.ok(eventNames.length >= 1, 'fetch event missing');
	assert.ok(!/\.fetch\s*\(/.test(js), 'a fetch() call snuck in');
});

/* ---------- Astro wrapper contract ---------- */

check('Astro wrapper renders the element and passes data through', () => {
	assert.ok(astro.includes('<cm-model-picker'), 'element not rendered');
	assert.ok(astro.includes('data-models'), 'data-models not passed');
	assert.ok(astro.includes('data-available'), 'data-available not passed');
	assert.ok(astro.includes('data-strings'), 'data-strings not passed');
	assert.ok(astro.includes('strings?'), 'strings prop missing');
	assert.ok(astro.includes('compact'), 'compact not passed');
	assert.ok(!astro.includes('attachShadow'), 'wrapper reimplements behaviour');
});

check('Astro wrapper does not hardcode a model list', () => {
	assert.ok(!/Example Video/.test(astro), 'example data baked into the wrapper');
	assert.ok(astro.includes('Astro.props'), 'props not read');
});

/* ---------- showcase contract ---------- */

check('showcase carries every required section', () => {
	['<h2>Default</h2>', '<h2>States</h2>', '<h2>Keyboard map</h2>', '<h2>Events</h2>', '<h2>Forced colors</h2>'].forEach((h) => {
		assert.ok(page.includes(h), h + ' missing from showcase');
	});
	assert.ok(page.includes('data-testid="model-picker.events"'), 'events output missing');
});

check('showcase imports in load order and loads the runtime by script src', () => {
	const order = [
		"import '../../styles/tokens.css';",
		"import '../../styles/styles/iris.tokens.css';",
		"import '../../styles/styles/iris.font.css';",
		"import '../../styles/base.css';",
		"import '../../styles/components.css';",
		"import '../../styles/styles/iris.css';",
		"import '../../styles/studio/model-picker.css';"
	];
	let last = -1;
	for (const line of order) {
		const idx = page.indexOf(line);
		assert.ok(idx > last, line + ' out of order or missing');
		last = idx;
	}
	assert.ok(page.includes('<script src="../../js/studio/model-picker.js"></script>'), 'runtime not loaded by script src');
	assert.ok(!/from\s+['"]\.\.\/\.\.\/js\/studio\/model-picker\.js['"]/.test(page), 'runtime imported in frontmatter (tree-shaken)');
});

check('showcase host advances downloads by button, never by timer', () => {
	assert.ok(!/setInterval|setTimeout/.test(page), 'timer-driven download in showcase');
	assert.ok(page.includes('advance-download'), 'advance button missing');
	assert.ok(page.includes('prevent-select'), 'host refusal control missing');
});

check('showcase example data is invented and generic', () => {
	assert.ok(page.includes('Example Video A'), 'invented example missing');
	assert.ok(!/Example Video A.*Example Video A/s.test(page.slice(page.indexOf('DEFAULTS'))), 'duplicate example id');
});

/* ---------- doc + changelog contract ---------- */

check('doc fills every template section', () => {
	const doc = read(docPath);
	[
		'# model-picker',
		'## Purpose',
		'## Markup',
		'## Attributes/props',
		'## State attributes',
		'## Events',
		'## Keyboard',
		'## Test ids',
		'## Tokens used/requested',
		'## Strings',
		'## Forced colors',
		'## Agent recipe'
	].forEach((h) => assert.ok(doc.includes(h), h + ' missing from doc'));
});

check('doc lists every token the CSS reads', () => {
	const doc = read(docPath);
	const reads = new Set();
	for (const m of css.matchAll(/var\((--[\w-]+)/g)) reads.add(m[1]);
	for (const name of reads) assert.ok(doc.includes(name), name + ' not listed in doc');
});

check('changelog fragment is well formed and mentions the component', () => {
	const entry = read(changelogPath);
	assert.ok(entry.includes('model-picker'), 'component not named');
	assert.ok(/^- /.test(entry.trim()) || /^- /.test(entry), 'no bullet');
});

check('no file leaks a private path, host or consumer name', () => {
	const banned = [
		['private-root', 'rei' + 'ki'],
		['slash-root', '/ro' + 'ot'],
		['lan-ip', '192' + '.168'],
		['consumer-a', 'kino' + 'ra'],
		['consumer-b', 'crepi' + 'tus'],
		['consumer-c', 'tess' + 'era']
	];
	[cssPath, jsPath, astroPath, pagePath, 'tests/studio/model-picker.test.mjs', 'tests/studio/verify-model-picker.py', docPath, changelogPath].forEach((rel) => {
		const text = read(rel);
		for (const [label, needle] of banned) {
			assert.ok(!text.includes(needle), rel + ' contains ' + label);
		}
	});
});

console.log('');
console.log(passed + ' passed, ' + failed + ' failed');
if (failures.length) {
	console.log('failures:');
	failures.forEach((f) => console.log('  - ' + f));
}
process.exit(failed ? 1 : 0);
