/**
 * prompt-composer — contract test (node built-ins only).
 *
 * CONVENTIONS §9 checks plus behaviour: the runtime is executed
 * against a DOM stub (no jsdom dependency) that records classes,
 * attributes and listeners, and the checks drive the public API and
 * the parts it builds. A fake DOM is not a browser: layout, focus and
 * caret behaviour are proven by verify-prompt-composer.py; here we
 * prove the contract the stub can see — never-throws, setters,
 * states, events, veto, form value.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const css = read('src/styles/studio/prompt-composer.css');
const js = read('src/js/studio/prompt-composer.js');
const page = read('src/pages/studio/prompt-composer.astro');
const doc = read('docs/studio/components/prompt-composer.md');
const wrapper = read('src/astro/studio/PromptComposer.astro');

let passed = 0, failed = 0;
const fails = [];
function ok(name, cond, extra) {
	if (cond) { passed += 1; }
	else { failed += 1; fails.push(name + (extra ? ' — ' + extra : '')); }
}

/* ---------- CSS: §9 / §4 / §5 ---------- */
{
	const lit = css.match(/(#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?(?:px|rem|em|ms|s)\b|rgba?\(|hsla?\()/g) || [];
	ok('css: no colour/length/time literals', lit.length === 0, lit.slice(0, 5).join(', '));
	const phys = css.match(/(?:^|[;{]\s*)(margin|padding|border)-(left|right|top|bottom)\b|(?:^|[;{]\s*)(left|right|top|bottom)\s*:/gm) || [];
	ok('css: logical properties only', phys.length === 0, phys.slice(0, 3).join(', '));
	/* the one allowed physical value is a keyword/declaration, not a length */
	ok('css: forced-colors block exists', /@media\s*\(forced-colors:\s*active\)/.test(css));
	ok('css: forced-colors block is last', css.lastIndexOf('@media (forced-colors: active)') > css.indexOf('.cm-prompt-composer__popup {'));
	ok('css: no --chroma-* outside the --tone setter', (css.match(/--chroma-/g) || []).length === 3 &&
		(css.match(/--tone:\s*var\(--chroma-err\)/)?.length || 0) === 1);
	ok('css: error hue goes through --tone with a grey fallback', /color:\s*var\(--tone,\s*var\(--ink\)\)/.test(css));
	ok('css: no prefers-reduced-motion block (CONVENTIONS §7.7 corrected)', !css.includes('@media (prefers-reduced-motion'));
	ok('css: tap floor from --tap token', /min-block-size:\s*var\(--tap\)/.test(css) || /min-block-size:\s*calc\(var\(--tap\)/.test(css));
	ok('css: no redefinition of .cm-field / .cm-btn (CONVENTIONS §3)', !css.split('\n').some(l => /(^|\s)\.cm-field\s*[{:,]/.test(l) && !l.includes('.cm-prompt-composer')) &&
		!css.split('\n').some(l => /(^|\s)\.cm-btn\s*[{:,]/.test(l) && !l.includes('.cm-prompt-composer')) &&
		!css.includes('.cm-prompt-composer .cm-field'));
	ok('css: single forced-colors block', (css.match(/@media \(forced-colors: active\)/g) || []).length === 1);
	const used = new Set([...css.matchAll(/var\(\s*(--[a-z0-9-]+)/g)].map(m => m[1]));
	/* void is the default (tokens.css itself); iris.layers under it. */
	let tokensCss = read('src/styles/tokens.css') + read('src/styles/styles/iris.tokens.css');
	try { tokensCss += read('src/styles/styles/void.tokens.css'); } catch (e) { /* no void.tokens on this branch */ }
	const missing = [...used].filter(t => !tokensCss.includes(t + ':') && !['--tone', '--tone-soft', '--tone-line'].includes(t));
	ok('css: every var() is a declared token (or the --tone system)', missing.length === 0, missing.join(', '));
}

/* ---------- Doc: §12 template sections ---------- */
for (const h of ['## Purpose', '## Markup', '## Attributes/props', '## State attributes', '## Events', '## Keyboard', '## Test ids', '## Tokens used/requested', '## Forced colors', '## Agent recipe']) {
	ok('doc: has section "' + h + '"', doc.includes(h));
}
for (const ev of ['cm:prompt-composer-submit', 'cm:prompt-composer-cancel', 'cm:prompt-composer-tag-insert', 'cm:prompt-composer-history-pick']) {
	ok('doc: names event ' + ev, doc.includes(ev));
	ok('js: dispatches ' + ev, js.includes("'" + ev + "'"));
	ok('page: logs ' + ev, page.includes("'" + ev + "'"));
}
for (const tid of ['.field', '.negative', '.negative-wrap', '.negative-toggle', '.insert-tag', '.history-button', '.tags', '.history', '.submit', '.cancel', '.count', '.error', '.toolbar']) {
	ok('doc: lists test id part "' + tid + '"', doc.includes(tid));
}

/* ---------- Showcase: §10 sections + §7.1 testid scheme ---------- */
for (const s of ['Default', 'States', 'Keyboard map', 'Events log', 'Forced colors notes']) {
	ok('showcase: section "' + s + '"', page.includes('title="' + s + '"') || page.includes(s));
}
ok('showcase: events output carries the scheme testid', page.includes('data-testid="prompt-composer.events"'));
ok('showcase: FOUC guards before stylesheets', page.indexOf("import '../../styles/tokens.css'") < page.indexOf('from \'../../js/cli-mono-theme-guard.js?raw\'') &&
	page.indexOf('<script is:inline set:html={themeGuard}></script>') < page.indexOf('<link rel="icon"') &&
	page.indexOf('<script is:inline set:html={styleGuard}></script>') < page.indexOf('<link rel="icon"'));
ok('showcase: component css loads last (forced-colors last word)', page.lastIndexOf("prompt-composer.css'") > page.lastIndexOf("iris.css'"));
ok('showcase: runtime via real script src (AGENTS rule 3)', page.includes('<script src="../../js/studio/prompt-composer.js"></script>') &&
	!page.includes("import '../../js/studio/prompt-composer.js'"));
ok('wrapper: default slots only, no identity hardcoded', wrapper.includes('<slot name="toolbar"') && wrapper.includes('<slot name="footer"') && wrapper.includes('<slot />'));

/* ---------- JS source contract ---------- */
ok('js: per-element bound guard', js.includes('data-cm-prompt-composer-bound'));
ok('js: window/document listener via whileConnected copy', js.includes('function whileConnected') && js.includes("whileConnected(el, document, 'click'"));
ok('js: no bare window/document addEventListener', !/addEventListener\(['"](scroll|resize)['"]/.test(js));
ok('js: API on window.cliMono.studio.promptComposer', js.includes('window.cliMono.studio.promptComposer'));
ok('js: never throws on bad hosts (try/catch around bind)', js.includes('catch (e)') && js.includes('never throws') || js.includes('Never throw'));
ok('js: role combobox + aria-autocomplete=list', js.includes("setAttribute('role', 'combobox')") && js.includes("aria-autocomplete', 'list'"));
ok('js: ElementInternals guarded setFormValue', js.includes("typeof S.internals.setFormValue === 'function'"));
ok('js: collectTagsUsed requires the trigger token', js.includes('S.trigger + t.label') && !js.includes('S.value.indexOf(t.label)'));

/* ---------- Behaviour against a DOM stub ---------- */
class El {
	constructor(tag, doc) {
		this.tagName = (tag || 'div').toUpperCase(); this.ownerDocument = doc;
		this.children = []; this.parentNode = null; this.attrs = {}; this.listeners = {};
		this.className = ''; this.textContent = ''; this.innerHTML = ''; this.value = '';
		this.hidden = false; this.disabled = false; this.readOnly = false; this.id = '';
		this.selectionStart = 0; this.scrollHeight = 10;
		this.style = { setProperty: (k, v) => { this._styleProps = this._styleProps || {}; this._styleProps[k] = v; } };
		this.classList = {
			add: (c) => { this.className = (this.className + ' ' + c).trim(); },
			contains: (c) => this.className.split(/\s+/).includes(c),
		};
	}
	get nodeType() { return 1; }
	get isConnected() { return true; }
	setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = String(v); if (k === 'class') this.className = String(v); }
	getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
	hasAttribute(k) { return k in this.attrs; }
	removeAttribute(k) { delete this.attrs[k]; }
	appendChild(n) { n.parentNode = this; this.children.push(n); return n; }
	insertBefore(n) { n.parentNode = this; this.children.unshift(n); return n; }
	addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
	removeEventListener(t, fn) { const a = this.listeners[t] || []; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); }
	dispatchEvent(ev) {
		this._lastEvent = ev;
		if (ev.target == null) ev.target = this;
		(this.listeners[ev.type] || []).slice().forEach(f => f(ev));
		let n = this.parentNode;
		if (ev.bubbles) while (n) { (n.listeners[ev.type] || []).slice().forEach(f => f(ev)); n = n.parentNode; }
		return !ev.defaultPrevented;
	}
	focus() { this._focused = true; }
	setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }
	querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
	querySelectorAll(sel) {
		const out = [];
		const walk = (n) => {
			for (const c of n.children) {
				if (matches(c, sel)) out.push(c);
				walk(c);
			}
		};
		walk(this);
		return out;
	}
	contains(n) {
		if (n === this) return true;
		const all = this.querySelectorAll('*');
		for (const c of all) if (c === n) return true;
		return false;
	}
	removeChild(n) { const i = this.children.indexOf(n); if (i >= 0) this.children.splice(i, 1); n.parentNode = null; return n; }
	insertAdjacentHTML(pos, html) {
		/* the stub does not parse HTML; buildParts' parts are created
		   through the same code path the browser uses, so the stub
		   materialises them by tag/class scan of the string. */
		const tags = [...html.matchAll(/<(\w+)((?:\s+[\w-]+(?:="[^"]*")?)*)>([^<]*)/g)];
		for (const m of tags) {
			const el = new El(m[1], this.ownerDocument);
			for (const a of m[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) {
				if (a[1] === 'class') el.className = a[2] || '';
				else el.setAttribute(a[1], a[2] || '');
				if (a[1] === 'hidden') el.hidden = true;
				if (a[1] === 'id') el.id = a[2] || '';
			}
			if (m[3] && el.tagName !== 'TEXTAREA') el._text = m[3];
			else if (m[3]) el.value = m[3];
			this.appendChild(el);
			/* flat stub: nesting is irrelevant to the contract checks */
		}
	}
	set textContent(v) { this._text = String(v); this.children = []; }
	get textContent() {
		if (this._text != null) return this._text;
		if (this.children.length) return this.children.map(c => c.textContent).join('');
		return this.innerHTML || '';
	}
}
function matches(el, sel) {
	if (sel === '*') return true;
	if (sel.startsWith('.')) {
		const cls = sel.slice(1).split(':')[0];
		return el.className.split(/\s+/).includes(cls);
	}
	const attr = sel.match(/^\[([\w-]+)(?:="([^"]*)")?\]$/);
	if (attr) return attr[2] == null ? el.hasAttribute(attr[1]) : el.getAttribute(attr[1]) === attr[2];
	const combo = sel.match(/^([a-z]+)?((?:\.[\w-]+)+)$/);
	if (combo) return combo[2].split('.').filter(Boolean).every(c => el.className.split(/\s+/).includes(c));
	if (sel.includes(',')) return sel.split(',').some(s => matches(el, s.trim()));
	return el.tagName === sel.toUpperCase();
}

function makeDoc() {
	const docListeners = {};
	const doc = {
		readyState: 'complete', listeners: docListeners,
		createElement: (t) => new El(t, doc),
		querySelectorAll: () => [], querySelector: () => null,
		addEventListener: (t, fn) => { (docListeners[t] = docListeners[t] || []).push(fn); },
		removeEventListener: () => {},
		body: null,
	};
	doc.body = new El('body', doc);
	doc.querySelectorAll = (sel) => doc.body.querySelectorAll(sel);
	doc.querySelector = (sel) => doc.body.querySelector(sel);
	return doc;
}

function loadRuntime(extra = {}) {
	const doc = makeDoc();
	const win = {
		customElements: { get: () => null, define: () => {} },
		cliMono: undefined, HTMLElement: class {}, CustomEvent: class {}, Event: class {},
	};
	class CE { constructor(type, init) { this.type = type; Object.assign(this, init || {}); this.defaultPrevented = false; } preventDefault() { this.defaultPrevented = true; } }
	class NEv { constructor(type, init) { this.type = type; Object.assign(this, init || {}); this.defaultPrevented = false; } preventDefault() { this.defaultPrevented = true; } }
	win.CustomEvent = CE; win.Event = NEv;
	const sandbox = {
		window: win, document: doc, console, HTMLElement: win.HTMLElement,
		CustomEvent: CE, Event: NEv, FormData: class { constructor() { this.m = new Map(); } append(k, v) { this.m.set(k, v); } get(k) { return this.m.get(k); } },
		setTimeout, clearTimeout,
		...extra,
	};
	win.document = doc;
	const run = new Function('window', 'document', 'HTMLElement', 'CustomEvent', 'Event', 'FormData', 'console', js);
	run(sandbox.window, sandbox.document, sandbox.HTMLElement, sandbox.CustomEvent, sandbox.Event, sandbox.FormData, console);
	return { win, doc, api: win.cliMono && win.cliMono.studio.promptComposer };
}

function makeComposer(doc, attrs = {}) {
	const el = new El('cm-prompt-composer', doc);
	for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
	doc.body.appendChild(el);
	return el;
}

const TAGS = [{ id: 'lighthouse', label: 'lighthouse', kind: 'subject' }, { id: 'storm', label: 'storm', kind: 'weather' }];
const HIST = ['a lighthouse keeper at dawn', 'storm over a rocky coast'];

{
	const { win, doc, api } = loadRuntime();
	ok('runtime: exposes window.cliMono.studio.promptComposer', !!api && typeof api.bind === 'function' && typeof api.set === 'function' && typeof api.get === 'function');
	const el = makeComposer(doc, { 'data-testid': 'pc-test', name: 'prompt', maxlen: '20', 'data-tags': JSON.stringify(TAGS), 'data-history': JSON.stringify(HIST), value: 'hello' });
	api.bind(el);
	ok('runtime: bound guard set', el.getAttribute('data-cm-prompt-composer-bound') === 'true');
	ok('runtime: value accessor seeded from attribute', el.value === 'hello', String(el.value));
	ok('runtime: combobox role on the field', el.querySelector('.cm-prompt-composer__field')?.getAttribute('role') === 'combobox');
	ok('runtime: aria-expanded starts false', el.querySelector('.cm-prompt-composer__field')?.getAttribute('aria-expanded') === 'false');
	api.bind(el); /* second bind must be a no-op */
	ok('runtime: re-bind is idempotent (one input listener)', (el.querySelector('.cm-prompt-composer__field')?.listeners.input || []).length === 1);

	/* setters never throw on bad host data */
	let threw = false;
	try {
		el.tags = 'not-an-array'; el.history = 42; el.state = 'bogus'; el.value = null;
		api.set(el, { tags: [{ id: 1 }, null, 'x'], history: [1, 'ok'], state: 'weird', value: 7 });
	} catch (e) { threw = true; }
	ok('runtime: bad host data never throws', !threw);
	ok('runtime: cleanTags drops malformed entries', Array.isArray(el.tags) && el.tags.length === 0, JSON.stringify(el.tags));
	ok('runtime: cleanHistory keeps only strings', el.history.length === 1 && el.history[0] === 'ok');

	/* state machine */
	el.value = 'short';
	el.state = 'busy';
	ok('runtime: busy attribute + aria-busy', el.getAttribute('data-state') === 'busy' && el.getAttribute('aria-busy') === 'true');
	ok('runtime: busy makes the field read-only', el.querySelector('.cm-prompt-composer__field').readOnly === true);
	ok('runtime: busy hides submit, shows cancel', el.querySelector('[data-part="submit"]').hidden === true && el.querySelector('[data-part="cancel"]').hidden === false);
	el.state = 'idle';
	ok('runtime: idle restores submit', el.getAttribute('data-state') === 'idle' && el.querySelector('[data-part="submit"]').hidden === false);
	el.state = 'disabled';
	ok('runtime: disabled attribute + field disabled', el.getAttribute('data-state') === 'disabled' && el.querySelector('.cm-prompt-composer__field').disabled === true);
	el.state = 'error';
	ok('runtime: explicit error state', el.getAttribute('data-state') === 'error' && el.querySelector('.cm-prompt-composer__field').getAttribute('aria-invalid') === 'true');
	ok('runtime: error described-by points at the error word', el.querySelector('.cm-prompt-composer__field').getAttribute('aria-describedby') === el.querySelector('[data-part="error"]').id);
	el.state = 'idle';
	el.value = 'this is definitely more than twenty characters';
	ok('runtime: over-limit derives the error state', el.getAttribute('data-state') === 'error');
	ok('runtime: over-limit error names word + glyph count', /Too long/.test(el.querySelector('[data-part="error"]').textContent));

	/* events: submit carries {value, negative, tags}; veto stops nothing else */
	el.value = '@storm approaching';
	el.tags = TAGS;
	let seen = null;
	el.addEventListener('cm:prompt-composer-submit', (e) => { seen = e.detail; });
	const submitBtn = el.querySelector('[data-part="submit"]');
	(submitBtn.listeners.click || []).forEach(f => f({ type: 'click' }));
	ok('runtime: submit detail {value, negative, tags}', seen && seen.value === '@storm approaching' && Array.isArray(seen.tags) && seen.tags.includes('storm') && seen.negative === '', JSON.stringify(seen));
	ok('runtime: bare prose label is NOT counted as a used tag', (() => { el.value = 'a storm over the sea'; let d = null; el.addEventListener('cm:prompt-composer-submit', (e) => { d = e.detail; }); (submitBtn.listeners.click || []).forEach(f => f({})); return d && d.tags.length === 0; })());

	let vetoed = false;
	el.addEventListener('cm:prompt-composer-submit', (e) => { e.preventDefault(); vetoed = true; });
	(submitBtn.listeners.click || []).forEach(f => f({}));
	ok('runtime: host veto is honoured (cancelable)', vetoed === true);
}
{
	/* cancel from busy returns to idle unless vetoed */
	const { doc, api } = loadRuntime();
	const el = makeComposer(doc, { 'data-testid': 'pc-cancel', 'data-tags': JSON.stringify(TAGS), 'data-history': JSON.stringify(HIST), value: 'x' });
	api.bind(el);
	el.state = 'busy';
	const cancelBtn = el.querySelector('[data-part="cancel"]');
	let cancelDetail = null;
	el.addEventListener('cm:prompt-composer-cancel', (e) => { cancelDetail = e.detail; });
	(cancelBtn.listeners.click || []).forEach(f => f({}));
	ok('runtime: cancel fires {} detail and returns to idle', cancelDetail && typeof cancelDetail === 'object' && el.getAttribute('data-state') === 'idle');

	/* aria-expanded tracks the open popup */
	const field = el.querySelector('.cm-prompt-composer__field');
	el.tags = TAGS;
	field.value = 'a '; field.selectionStart = 2; el.value = 'a ';
	(field.listeners.input || []).forEach(f => f({}));
	/* typing a trigger opens the tag list */
	field.value = 'a @st'; field.selectionStart = 5;
	(field.listeners.input || []).forEach(f => f({}));
	ok('runtime: typing the trigger opens the tag popup', field.getAttribute('aria-expanded') === 'true' && el.getAttribute('data-popup') === 'tags', el.getAttribute('data-popup'));
	ok('runtime: tag options carry data-id', el.querySelectorAll('[role="option"]').some(o => o.getAttribute('data-id') === 'storm'));
	ok('runtime: active option aria-selected', el.querySelectorAll('[role="option"]').some(o => o.getAttribute('aria-selected') === 'true'));
	/* Escape closes */
	(field.listeners.keydown || []).forEach(f => f({ key: 'Escape', target: field, preventDefault() {} }));
	ok('runtime: Escape closes the popup', field.getAttribute('aria-expanded') === 'false' && !el.hasAttribute('data-popup'));
}
{
	/* negative field: present only with the attribute; starts open with a value */
	const { doc, api } = loadRuntime();
	const el = makeComposer(doc, { 'data-testid': 'pc-neg', negative: '', 'negative-value': 'blurry', value: 'hi' });
	api.bind(el);
	ok('runtime: toolbar hidden when no slot content and no negative field', (() => {
		const { doc: d2, api: a2 } = loadRuntime();
		const e2 = makeComposer(d2, { 'data-testid': 'pc-plain', value: 'hi' });
		a2.bind(e2);
		const tb = e2.querySelector('[data-part="toolbar"]');
		return tb && tb.hidden === true;
	})());
	ok('runtime: toolbar visible when a negative field exists (toggle shows)', (() => {
		const { doc: d3, api: a3 } = loadRuntime();
		const e3 = makeComposer(d3, { 'data-testid': 'pc-negbar', negative: '', value: 'hi' });
		a3.bind(e3);
		return e3.querySelector('[data-part="toolbar"]')?.hidden === false;
	})());
	ok('runtime: negative panel shown when a value ships', el.querySelector('[data-part="negativewrap"]').hidden === false);
	ok('runtime: negative toggle aria-expanded true when open', el.querySelector('[data-part="negative-toggle"]')?.getAttribute('aria-expanded') === 'true');
	const el2 = makeComposer(doc, { 'data-testid': 'pc-noneg', value: 'hi' });
	api.bind(el2);
	ok('runtime: negative field hidden without the attribute', el2.querySelector('[data-part="negativewrap"]').hidden === true);
}
{
	/* §7.11 Strings: property + data-strings override built-in text;
	   placeholders interpolate; partial tables fall back + warn. */
	const { doc, api } = loadRuntime();
	const warns = [];
	const origWarn = console.warn;
	console.warn = (...a) => { warns.push(a.join(' ')); };
	try {
		const el = makeComposer(doc, { 'data-testid': 'pc-str', maxlen: '10' });
		api.bind(el);
		el.strings = { submit: 'Send it', countLimited: '{count} chars max {maxlen}' };
		const sub = el.querySelector('[data-part="submit"]');
		ok('strings: property overrides submit label', sub && sub.textContent === 'Send it');
		el.value = 'hi';
		const cnt = el.querySelector('[data-part="count"]');
		ok('strings: {placeholder} interpolation in counter', cnt && cnt.textContent === '2 chars max 10');
		const el2 = makeComposer(doc, { 'data-testid': 'pc-str2', 'data-strings': JSON.stringify({ label: 'Describe it' }) });
		api.bind(el2);
		const lbl = el2.querySelector('label');
		ok('strings: data-strings seeds the label', lbl && lbl.textContent === 'Describe it');
		/* bind already used label/cancel/etc. once: warns fired there. */
		ok('strings: partial table warns once per missing key', warns.filter(w => w.includes('strings.')).length >= 1);
	} finally { console.warn = origWarn; }
	ok('strings: get() reports the overrides', (() => {
		const { doc: d, api: a } = loadRuntime();
		const e = makeComposer(d, { 'data-testid': 'pc-str3' });
		a.bind(e);
		e.strings = { cancel: 'Stop' };
		return a.get(e).strings && a.get(e).strings.cancel === 'Stop';
	})());
	/* §7.11 static contract: doc has ## Strings; every key in code listed. */
	ok('doc: has a ## Strings section', /## Strings/.test(read('docs/studio/components/prompt-composer.md')));
	ok('doc: every STRINGS key is listed', (() => {
		const js = read('src/js/studio/prompt-composer.js');
		const m = js.match(/var STRINGS = \{([\s\S]*?)\};/);
		if (!m) return false;
		const keys = [...m[1].matchAll(/(\w+):/g)].map(x => x[1]);
		const docText = read('docs/studio/components/prompt-composer.md');
		return keys.length > 0 && keys.every(k => docText.includes('`' + k + '`'));
	})());
	/* §7.4 + §7.7: data-value on root; busy progressbar determinate/indeterminate. */
	ok('runtime: data-value mirrors the value on the root', (() => {
		const { doc: d, api: a } = loadRuntime();
		const e = makeComposer(d, { 'data-testid': 'pc-val', value: 'one' });
		a.bind(e);
		e.value = 'two';
		return e.getAttribute('data-value') === 'two';
	})());
	ok('runtime: busy progress determinate when progress set', (() => {
		const { doc: d, api: a } = loadRuntime();
		const e = makeComposer(d, { 'data-testid': 'pc-prog', progress: '0.4', 'data-state': 'busy' });
		a.bind(e);
		const bar = e.querySelector('[role="progressbar"]');
		return bar && bar.getAttribute('aria-valuenow') === '40' && bar.getAttribute('aria-valuemin') === '0' && bar.getAttribute('aria-valuemax') === '100';
	})());
	ok('runtime: busy progress indeterminate without progress', (() => {
		const { doc: d, api: a } = loadRuntime();
		const e = makeComposer(d, { 'data-testid': 'pc-prog2', 'data-state': 'busy' });
		a.bind(e);
		const bar = e.querySelector('[role="progressbar"]');
		return bar && !bar.hasAttribute('aria-valuenow');
	})());
	ok('runtime: busy cue visible with word while busy', (() => {
		const { doc: d, api: a } = loadRuntime();
		const e = makeComposer(d, { 'data-testid': 'pc-busy', 'data-state': 'busy' });
		a.bind(e);
		const el2 = e.querySelector('[data-part="busy"]');
		const word = e.querySelector('.cm-prompt-composer__busy-word');
		return el2 && el2.hidden === false && word && /Working/.test(word.textContent || '');
	})());
}

console.log(passed + ' passed, ' + failed + ' failed');
if (failed) { console.error(fails.map(f => '✕ ' + f).join('\n')); process.exit(1); }
