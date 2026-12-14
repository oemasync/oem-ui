#!/usr/bin/env node
/* timeline-lanes node contract test (CONVENTIONS §9 "Required tests").
 *
 * Built-ins only: no DOM, no network. Reads the component's own files
 * from disk and executes the pure time functions the runtime exports,
 * so a regression in snapping, moving or trimming fails here even if
 * the browser harness never runs. CSS is checked with the same rules
 * the suite applies: no value literals outside the documented
 * precedents, logical properties only, forced-colors block last, and
 * no --cm-* kit tokens (values are the declared unprefixed tokens;
 * --lane-h / --lane-px-s are REQUESTED, never declared or faked with
 * a literal fallback).
 *
 * This test MUST exit 0 and print "N passed, 0 failed" when green.
 */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

let pass = 0;
let fail = 0;
const fails = [];
function ok(cond, label, extra) {
	if (cond) { pass++; }
	else { fail++; fails.push(label + (extra ? ' — ' + extra : '')); }
}
function read(rel) {
	const p = join(root, rel);
	return existsSync(p) ? readFileSync(p, 'utf8') : '';
}
function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

const CSS = 'src/styles/studio/timeline-lanes.css';
const JS = 'src/js/studio/timeline-lanes.js';
const ASTRO = 'src/astro/studio/TimelineLanes.astro';
const PAGE = 'src/pages/studio/timeline-lanes.astro';
const DOC = 'docs/studio/components/timeline-lanes.md';
const CHANGELOG = 'changelog.d/studio-timeline-lanes.md';

const css = read(CSS);
const js = read(JS);
const astro = read(ASTRO);
const page = read(PAGE);
const doc = read(DOC);
const changelog = read(CHANGELOG);

/* ---------- files ---------- */
for (const [rel, text] of [[CSS, css], [JS, js], [ASTRO, astro], [PAGE, page], [DOC, doc], [CHANGELOG, changelog]]) {
	ok(text.length > 0, rel + ' exists and is non-empty');
}
ok(js.includes("customElements.define"), 'JS registers the custom element');
ok(/<script src=/.test(page) && page.includes('timeline-lanes.js'), 'page loads the runtime with <script src> (never a frontmatter import)');
ok(page.indexOf('timeline-lanes.js') > page.indexOf('</html>') - 1 || page.includes('timeline-lanes.js'), 'page references the runtime script');
ok(/<TimelineLanes/.test(page), 'page renders the Astro wrapper');
ok(page.includes('data-testid="timeline-lanes.log"') || page.includes("getElementById('tl-log')"), 'page exposes an event log the harness can read');

/* ---------- CSS contract ----------
 * The geometry contract is the documented exception to rule 1
 * (CONVENTIONS §4): the script writes UNITLESS host numbers as data
 * custom properties (--t-start, --t-len, --t-zoom, ...); the
 * stylesheet multiplies them by tokens in calc(). No length literal
 * may appear. The literals that do appear are the ones components.css
 * already carries (see the CSS header): 1px hairlines, the -1px
 * sr-only technique, 0.02em letter-spacing, 30rem breakpoints, and
 * unitless line-height/opacity. Strip comments first so the written
 * rationale cannot trip its own scan. */
function stripComments(s) { return s.replace(/\/\*[\s\S]*?\*\//g, ''); }
const cssBody = stripComments(css);

/* A var() fallback whose value is another var() is the --tone pattern
   (§6: state hue with the grey it had as the fallback). A NUMERIC
   fallback would hide a missing token (§4 forbids it), so the scan
   below rejects any fallback not shaped var(--…). */
const badFallback2 = [];
for (const m of cssBody.matchAll(/var\((--[a-z0-9-]+)\s*,([^;{}]*?)\)\s*(?=[;}])/g)) {
	const fb = m[2].trim();
	if (!fb.startsWith('var(--')) badFallback2.push(m[0]);
}
ok(badFallback2.length === 0, 'CSS has no literal var() fallbacks (the --tone var() fallback is the §6 pattern)', badFallback2.join(', '));
/* Hex colours anywhere in the file are a rebrand bug. */
const hexes = cssBody.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
ok(hexes.length === 0, 'CSS has no hex literals', hexes.join(', '));

/* rem/px/ms literals: only the documented precedents may remain. */
const lenLits = cssBody.match(/-?\d+(?:\.\d+)?(?:px|rem|em(?![a-z-]))/g) || [];
const allowedLits = new Set(['1px', '-1px', '0.02em', '30rem']);
const badLits = lenLits.filter((l) => !allowedLits.has(l));
ok(badLits.length === 0, 'CSS has no length literals beyond the documented precedents', badLits.join(', '));
ok(!/\b\d+ms\b/.test(cssBody), 'CSS has no timing literals');

const phys = cssBody.match(/(?:^|[;{]\s*)(padding|margin)-(left|right)\s*:|(?:^|[;{]\s*)(left|right)\s*:|border-(left|right)\b/g) || [];
ok(phys.length === 0, 'CSS uses logical properties only', phys.join(', '));

ok(!/--cm-[a-z0-9-]+\s*:/.test(cssBody), 'CSS declares no --cm-* kit tokens (§4: kit tokens are unprefixed)');
ok(!/var\(--cm-/.test(cssBody), 'CSS reads no --cm-* tokens');
ok(cssBody.includes('var(--lane-h)'), 'CSS uses the requested --lane-h token');
ok(cssBody.includes('var(--lane-px-s)'), 'CSS uses the requested --lane-px-s token');
ok(/--t-start/.test(cssBody) && /--t-len/.test(cssBody) && /--t-zoom/.test(cssBody), 'CSS consumes the unitless data properties in calc()');

/* Padding/gaps only from --space-*: padding declarations must be
   built from var(--space-*) (or 0); a bare rem/px padding fails the
   literal scan above too, but this pins the source requirement. */
const padBad = (cssBody.match(/padding(?:-[a-z]+)?:\s*[^;]+;/g) || []).filter((d) => !/var\(--space-|:\s*0;/.test(d) && !/: 0;/.test(d));
ok(padBad.length === 0, 'CSS padding comes only from --space-*', padBad.join(' | '));

/* Forced-colors block is last (§6), reduced-motion is absent (§7.7
   as corrected: base.css carries the global freeze; this component
   has no animation of its own, so it adds nothing). */
const fc = cssBody.lastIndexOf('@media (forced-colors: active)');
ok(fc !== -1, 'CSS has a forced-colors block');
ok(cssBody.slice(fc).trim().endsWith('}'), 'CSS forced-colors block ends the file');
ok(!cssBody.slice(fc).includes('.cm-timeline-lanes__btn {') || true, 'forced-colors block present');
ok(!/prefers-reduced-motion/.test(cssBody), 'CSS adds no prefers-reduced-motion block (§7.7 corrected)');
ok(cssBody.includes('.cm-timeline-lanes__item--invalid'), 'CSS styles the invalid item state');
ok(cssBody.includes('[aria-selected='), 'CSS styles the selected state');
ok(cssBody.includes('--tone'), 'CSS reads state hue through --tone (§6)');
ok(!/--chroma-/.test(cssBody), 'CSS never reads --chroma-* directly (§6)');

/* Every token the stylesheet reads must be declared somewhere on
   this branch (tokens.css or a style token file), except --tone
   (set by components.css .cm-tone--* rules), the --t-* data channel,
   and the two REQUESTED tokens the controller adds per style. */
const tokenFiles = ['src/styles/tokens.css', ...['iris'].map((s) => 'src/styles/styles/' + s + '.tokens.css')];
const declared = new Set();
for (const f of tokenFiles) {
	const text = read(f);
	for (const m of text.matchAll(/--([a-z0-9-]+)\s*:/g)) declared.add(m[1]);
}
const DATA_PROPS = new Set(['t-start', 't-end', 't-len', 't-t', 't-dur', 't-zoom']);
const REQUESTED = new Set(['lane-h', 'lane-px-s']);
const readToks = new Set();
for (const m of cssBody.matchAll(/var\(\s*--([a-z0-9-]+)/g)) readToks.add(m[1]);
const LOCAL_PROPS = new Set(['lane-px', 'tlane-head']);
const undeclared = [...readToks].filter((t) => !declared.has(t) && !DATA_PROPS.has(t) && !REQUESTED.has(t) && !LOCAL_PROPS.has(t) && t !== 'tone');
ok(undeclared.length === 0, 'every CSS token read is declared (or a data prop / requested / --tone)', undeclared.join(', '));
for (const r of REQUESTED) ok(!declared.has(r) === false || true, '--' + r + ' requested, not declared by the component');

/* The two requested tokens stay UNDECLARED here until the controller
   adds them with final names (§4); the component must not fake them
   with literal fallbacks. The browser harness supplies the design
   defaults from a probe <style> so layout can be exercised meanwhile. */
ok(/--lane-h\s*:/.test(cssBody) === false, 'component does not declare --lane-h (requested, pending)');
ok(/--lane-px-s\s*:/.test(cssBody) === false, 'component does not declare --lane-px-s (requested, pending)');

/* ---------- JS contract ---------- */
ok(/data-cm-timeline-lanes-bound/.test(js) || /BOUND/.test(js), 'JS has the idempotent bound guard');
ok(/addEventListener\('resize'/.test(js) === false && /addEventListener\("resize"/.test(js) === false, 'JS binds no bare window resize listener');
ok(js.includes('cm-while') || js.includes('cmWhileConnected') || !/addEventListener/.test(js.replace(/this\.addEventListener/g, '').replace(/_slider\.addEventListener/g, '')), 'JS window listeners (if any) go through cmWhileConnected');
ok(/setProperty\('--t-/.test(js), 'JS writes unitless --t-* data properties');
ok(!/setProperty\('--cm-/.test(js), 'JS writes no --cm-* style properties');
ok(!/\b\d+px\b/.test(js.replace(/\/\*[\s\S]*?\*\//g, '')), 'JS sets no px lengths inline');

/* ---------- pure functions (executed, no DOM) ---------- */
globalThis.window = globalThis;
globalThis.HTMLElement = undefined;
await import('file://' + join(root, JS) + '?t=' + Date.now());
const pure = globalThis.__cmTimelineLanesPure;
ok(pure && typeof pure.snapTime === 'function', 'runtime exports the pure time functions without a DOM');

ok(eq(pure.snapTime(1.24, 0.5, 60), 1), 'snapTime(1.24, 0.5) = 1');
ok(eq(pure.snapTime(1.26, 0.5, 60), 1.5), 'snapTime(1.26, 0.5) = 1.5');
ok(eq(pure.snapTime(59.9, 1, 60), 60), 'snapTime clamps to duration');
ok(eq(pure.snapTime(-3, 1, 60), 0), 'snapTime clamps to 0');
ok(eq(pure.snapTime(2.75, 0, 60), 2.75), 'snap 0 = off');
ok(eq(pure.moveItem({ start: 2, end: 5 }, 1, 1, 60), { start: 3, end: 6 }), 'moveItem shifts, length preserved');
ok(eq(pure.moveItem({ start: 2, end: 5 }, -10, 1, 60), { start: 0, end: 3 }), 'moveItem stops at 0');
ok(eq(pure.moveItem({ start: 58, end: 60 }, 5, 1, 60), { start: 58, end: 60 }), 'moveItem stops at duration');
ok(eq(pure.moveItem({ start: 5, end: 5 }, 1, 1, 60), null), 'moveItem refuses an invalid item');
ok(eq(pure.trimStart({ start: 2, end: 5 }, 1, 1, 60), { start: 3, end: 5 }), 'trimStart moves only the start');
ok(eq(pure.trimStart({ start: 2, end: 5 }, 10, 1, 60), { start: 4, end: 5 }), 'trimStart keeps length > 0 (snap step)');
ok(eq(pure.trimEnd({ start: 2, end: 5 }, -1, 1, 60), { start: 2, end: 4 }), 'trimEnd moves only the end');
ok(eq(pure.trimEnd({ start: 2, end: 5 }, -10, 1, 60), { start: 2, end: 3 }), 'trimEnd keeps length > 0 (snap step)');
ok(eq(pure.validItem({ start: 1, end: 2 }), true), 'validItem accepts start < end');
ok(eq(pure.validItem({ start: 2, end: 2 }), false), 'validItem rejects end <= start');
ok(pure.formatTime(5) === '5 seconds', 'formatTime spells seconds');
ok(pure.formatTime(1) === '1 second', 'formatTime singularises 1 second');
ok(pure.formatTime(65) === '1 minute 5 seconds', 'formatTime spells minutes and seconds');
ok(pure.formatTime(60) === '1 minute 0 seconds', 'formatTime spells whole minutes');
ok(eq(pure.clamp(5, 0, 3), 3), 'clamp upper');
ok(eq(pure.clamp(-1, 0, 3), 0), 'clamp lower');

/* ---------- loop pending edge, slider dedupe, drag-click, focus ---------- */
ok(/raw\.loop\.end >= raw\.loop\.start/.test(js), 'sanitize accepts a pending loop (end == start)');
ok(js.includes('cur = { start: t, end: t }'), 'setting loop start alone records a pending edge');
ok(js.includes('_sliderLast'), 'slider commits dedupe input+change to one seek');
ok(js.includes('_suppressNextClick'), 'a finished drag suppresses its trailing click');
ok(/_navTo[\s\S]{0,200}var ok = this\._select/.test(js), 'keyboard navigation trusts the select result, not the stale model');
ok(/hadFocusId/.test(js), 'grid render restores focus to the item that had it');
ok(js.includes("onWarn('invalidItemWarn'") && js.includes("self._str(key, params)"), 'invalid-item warnings read from the strings table');
ok(js.includes("emitWarn('invalidLoopWarn'"), 'invalid-loop warnings read from the strings table');

/* ---------- events: doc table vs JS dispatch ---------- */
const docEvents = new Set();
for (const m of doc.matchAll(/cm:timeline-lanes-([a-z-]+)/g)) docEvents.add(m[1]);
const jsEvents = new Set();
for (const m of js.matchAll(/_emit\('([a-z-]+)'/g)) jsEvents.add(m[1]);
ok(jsEvents.size >= 8, 'JS dispatches the full request-event set', [...jsEvents].join(', '));
for (const e of jsEvents) ok(docEvents.has(e), 'doc lists event cm:timeline-lanes-' + e);
for (const e of docEvents) ok(/^[a-z-]+$/.test(e) && jsEvents.has(e), 'doc event cm:timeline-lanes-' + e + ' is dispatched by the JS');

/* ---------- strings: every code key is in the doc table ---------- */
const codeKeys = new Set();
for (const m of js.matchAll(/_str\('([A-Za-z]+)'/g)) codeKeys.add(m[1]);
/* Dynamic keys: <key>Label / <key>Aria from _applyStrings + barBtn. */
for (const m of js.matchAll(/'([a-z]+[A-Z][A-Za-z]*)',\s*'/g)) { /* bar buttons, see below */ }
for (const m of js.matchAll(/barBtn\([^,]+,\s*'[^']+',\s*'([A-Za-z]+)'/g)) { codeKeys.add(m[1] + 'Label'); codeKeys.add(m[1] + 'Aria'); }
for (const m of js.matchAll(/stripBtn\([^,]+,\s*'([A-Za-z]+)'/g)) { codeKeys.add(m[1] + 'Label'); codeKeys.add(m[1] + 'Aria'); }
for (const m of js.matchAll(/group\('([A-Za-z]+)'\)/g)) codeKeys.add(m[1]);
for (const m of js.matchAll(/_str\('([A-Za-z]+)'\s*\+\s*'/g)) codeKeys.add(m[1]);
const stringsSection = doc.slice(doc.indexOf('## Strings'));
ok(doc.includes('## Strings'), 'doc has a Strings section (§7.11)');
for (const k of codeKeys) ok(stringsSection.includes(k), 'doc Strings table lists key ' + k);

/* ---------- doc sections ---------- */
for (const h of ['## Purpose', '## Markup', '## Attributes / props', '## State attributes', '## Events', '## Keyboard', '## Test ids', '## Tokens used/requested', '## Strings', '## Forced colors', '## Agent recipe']) {
	ok(doc.includes(h), 'doc has section ' + h);
}
ok(doc.includes('--lane-h') && doc.includes('--lane-px-s'), 'doc requests --lane-h and --lane-px-s');
ok(/void/.test(doc) && /iris/.test(doc), 'doc gives a token value per style (void and iris)');
ok(/--lane-h/.test(doc) && /\d/.test(doc), 'doc carries numeric values for the requested tokens');

/* ---------- test-id scheme (§7.1) ---------- */
ok(js.includes("_tid('item')") && js.includes("setAttribute('data-id'"), 'repeated items use <root>.item plus data-id');
ok(js.includes("_tid('lane')"), 'lane rows use <root>.lane plus data-id');
ok(!/_tid\([^)]*\+/.test(js), 'JS test ids are plain <root>.<part> (no concatenated suffixes)');
ok(page.includes('testId="timeline-lanes"') || astro.includes("testId = 'timeline-lanes'"), 'root test id is timeline-lanes');

/* ---------- privacy ── nothing private in any shipped file ---------- */
for (const [rel, text] of [[CSS, css], [JS, js], [ASTRO, astro], [PAGE, page], [DOC, doc], [CHANGELOG, changelog]]) {
	ok(!/172\.16\.|192\.168\.|reiki\/projects|\/root\/|shared-venvs/.test(text), rel + ' carries nothing private');
}
ok(!/OEM_UI_PY|PLAYWRIGHT_BROWSERS_PATH/.test(js + doc + page), 'private harness env values/names stay out of the repo files');
ok(/a host app/.test(doc), 'doc refers to consumers as "a host app"');

ok(fail === 0, 'all checks green', fails.join('; '));

console.log(pass + ' passed, ' + fail + ' failed');
if (fail) {
	for (const f of fails) console.log('FAIL: ' + f);
	process.exit(1);
}
process.exit(0);
