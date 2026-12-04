#!/usr/bin/env node
/**
 * mutation: audit 2026-11-20, lane js (runtime behaviour in cli-mono.js)
 *
 * One or more mutants per fix. Each reverts the fix (or the load-bearing
 * half of it), runs the contract suite, and requires the NAMED check of the
 * "audit 2026-11-20: runtime (lane js)" block to fail. A mutant marked
 * `harness` also has to fail tests/verify-a20-js.py in WebKit: the runtime is
 * served mutated in place of the built chunk (A20_JS_OVERRIDE_FILE), so a
 * runtime mutant needs no rebuild. Markup mutants rebuild and the build is
 * restored at the end.
 *
 * "Fail" is read strictly: the suite prints `FAIL  <name>` for a failed
 * check, and the match is on that line. Every replacement must match its
 * file EXACTLY once, or the mutant is a NO-OP - a failure of this sweep,
 * never a pass (exit 2). Every touched file is restored byte-exact.
 *
 * usage: node tests/mutate-a20-js.mjs [name-filter]
 *   OEM_UI_URL   the served dist/ for the harness mutants (default
 *                http://127.0.0.1:4321/); unset A20_NO_HARNESS=1 to skip them
 *   OEM_UI_PY    python with Playwright (default python3)
 */
import { readFileSync, writeFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const p = (f) => join(root, f);
const JS = 'src/js/cli-mono.js';
const CSS = 'src/styles/components.css';
const SHOW = 'src/pages/[...family].astro';
const SEARCH = 'src/astro/Search.astro';
const README = 'README.md';

const C = {
	follow: 'a20 js: cm-term follow is paused only by the reader, never by its own or a layout scroll',
	termGuard: 'a20 js: the cm-term binder guards on data-cm-term-bound',
	termBox: 'a20 js: the cm-term body is a scroll box whether or not it is following, and never scrolls smoothly',
	into: 'a20 js: ArrowDown on an open navmenu word moves focus into its panel',
	group: 'a20 js: a sub-bar inside a role=menu panel is a group of menuitems, not a navigation landmark',
	navGuard: 'a20 js: the navmenu binder guards on data-cm-navmenu-bound',
	quiz: 'a20 js: cm-quiz letter shortcuts stand down while the reader types, and the binder guards on data-cm-quiz-bound',
	empty: 'a20 js: the data table empty row clears its hidden attribute when nothing matches',
	search: 'a20 js: the search clear button follows the value',
	dp: 'a20 js: a popover holding a calendar opens on the roving day, not on its first button',
	dpEsc: 'a20 js: Escape on a day inside an open datepicker is left to the popover',
	scroller: 'a20 js: the scroller binder guards on data-cm-scroller-bound',
	palette: 'a20 js: the palette list is a focusable div listbox of div groups named by their heading',
};
// The WebKit check each harness mutant must fail.
const H = {
	follow: 'term: after load with no input, follow is still on (aria-pressed=true)',
	followScript: 'term: a script scroll away from the tail does not pause follow',
	termBox: 'term: the paused body is still a scroll box',
	into: 'navmenu: ArrowDown on an open word moves focus into its panel',
	walk: 'navmenu: the panel walk reaches the nested sub-bar words and wraps',
	once: 'navmenu: ArrowDown on an open nested word steps once, to the next word',
	quiz: 'quiz: typing "bd" in the free answer checks no choice',
	empty: 'data table: a filter that matches nothing shows the "no results" row',
	search: 'search: typing into an empty field shows the clear button',
	dp: 'datepicker: opening by keyboard focuses the roving day, not "previous month"',
	dpEsc: 'datepicker: Escape from the focused day closes the panel and keeps the value',
	palette: 'palette: the list takes focus and its arrows still move the active row',
};

const MUTATIONS = [
	// 1. cm-term follow
	{ name: 'any scroll short of the tail pauses follow again', expectFail: C.follow, harness: H.followScript, edits: [
		[JS, '\t\t\t\t\telse if (mine) disengage();\n', '\t\t\t\t\telse disengage();\n'],
	] },
	{ name: 'the term body is a scroll box only while following', expectFail: C.termBox, harness: H.termBox, edits: [
		[CSS, '.cm-term__body--following,\n.cm-term__body:where([data-cm-term-body]) { overflow-y: auto; max-height: 25rem; }',
			'.cm-term__body--following { overflow-y: auto; max-height: 25rem; scroll-behavior: smooth; }'],
	], build: true },
	{ name: 'the term binder goes back to the __cmTermArmed expando', expectFail: C.termGuard, edits: [
		[JS, "if (body.getAttribute('data-cm-term-bound')) return;\n\t\t\t\tbody.setAttribute('data-cm-term-bound', '1');",
			'if (body.__cmTermArmed) return;\n\t\t\t\tbody.__cmTermArmed = true;'],
	] },
	// 3. navmenu
	{ name: 'the `next` bail-out runs before the into branch again', expectFail: C.into, harness: H.into, edits: [
		[JS, "\t\t// INTO the content is the first door, and it is decided BEFORE the\n", "\t\tif (!next) return;\n\t\t// INTO the content is the first door, and it is decided BEFORE the\n"],
	] },
	{ name: 'the bar walks a key the panel already took', expectFail: C.into, harness: H.once, edits: [
		[JS, '\t\tif (e.defaultPrevented) return;\n\t\tvar trigger = t.closest(\'.cm-navmenu__trigger\');\n\t\tif (!trigger) return;\n\t\tvar bar = trigger.closest(\'[data-cm-navmenu]\');\n\t\tif (!bar) return;\n\t\tvar triggers = navTriggers(bar);',
			"\t\tvar trigger = t.closest('.cm-navmenu__trigger');\n\t\tif (!trigger) return;\n\t\tvar bar = trigger.closest('[data-cm-navmenu]');\n\t\tif (!bar) return;\n\t\tvar triggers = navTriggers(bar);"],
	] },
	{ name: 'the sub-bar is a navigation landmark of plain buttons again', expectFail: C.group, harness: H.walk, build: true, edits: [
		[SHOW, 'data-orientation="vertical" role="group" aria-label="product submenu">', 'data-orientation="vertical" role="navigation" aria-label="product submenu">'],
		[SHOW, '<button type="button" class="cm-navmenu__trigger" role="menuitem" popovertarget="nav-sub-viewport" data-cm-navmenu-content="#nav-sub-tpl-depth"',
			'<button type="button" class="cm-navmenu__trigger" popovertarget="nav-sub-viewport" data-cm-navmenu-content="#nav-sub-tpl-depth"'],
		[SHOW, '<button type="button" class="cm-navmenu__trigger" role="menuitem" popovertarget="nav-sub-viewport" data-cm-navmenu-content="#nav-sub-tpl-guides"',
			'<button type="button" class="cm-navmenu__trigger" popovertarget="nav-sub-viewport" data-cm-navmenu-content="#nav-sub-tpl-guides"'],
	] },
	{ name: 'the README sub-bar loses its group role', expectFail: C.group, edits: [
		[README, '     role="group" aria-label="product submenu">', '     aria-label="product submenu">'],
	] },
	{ name: 'the navmenu binder goes back to the __cmNavSpied expando', expectFail: C.navGuard, edits: [
		[JS, "if (bar.getAttribute('data-cm-navmenu-bound')) {", 'if (bar.__cmNavSpied) {'],
		[JS, "bar.setAttribute('data-cm-navmenu-bound', '1');", 'bar.__cmNavSpied = true;'],
	] },
	// 4. quiz
	{ name: 'quiz shortcuts fire while typing again', expectFail: C.quiz, harness: H.quiz, edits: [
		[JS, '\t\t\t\t\tif (cmQuizTyping(e.target)) return;\n', ''],
	] },
	{ name: 'quiz shortcuts fire mid-composition', expectFail: C.quiz, edits: [
		[JS, '\t\t\t\t\tif (e.isComposing) return;\n', ''],
	] },
	{ name: 'the quiz binder goes back to the __cmQuiz expando', expectFail: C.quiz, edits: [
		[JS, "if (form.getAttribute('data-cm-quiz-bound')) return;\n\t\t\t\tform.setAttribute('data-cm-quiz-bound', '1');",
			'if (form.__cmQuiz) return;\n\t\t\t\tform.__cmQuiz = true;'],
	] },
	// 5. data table
	{ name: 'the empty row only gets its inline display back', expectFail: C.empty, harness: H.empty, edits: [
		[JS, '\t\tif (empty) empty.hidden = matched.length > 0;\n', ''],
	] },
	// 6. search clear
	{ name: 'the runtime stops following the search value', expectFail: C.search, harness: H.search, edits: [
		[JS, "\t\tdocument.addEventListener('input', onSearchInput);\n", ''],
	] },
	{ name: 'a hidden clear button keeps its own display', expectFail: C.search, build: true, edits: [
		[CSS, '.cm-search__clear[hidden] { display: none; }\n', ''],
	] },
	{ name: 'Search.astro goes back to rendering the X only with a value', expectFail: C.search, edits: [
		[SEARCH, '    hidden={!hasValue}\n', ''],
	] },
	// 7. datepicker
	{ name: 'a calendar popover opens on its first button again', expectFail: C.dp, harness: H.dp, edits: [
		[JS, 'var first = calDay || menuItems(menu)[0] ||', 'var first = menuItems(menu)[0] ||'],
	] },
	{ name: 'the grid takes Escape from the datepicker popover', expectFail: C.dpEsc, harness: H.dpEsc, edits: [
		[JS, "\t\t\tif (host && host.matches(':popover-open')) return;\n", ''],
	] },
	// 8. scroller
	{ name: 'the scroller binder guards on the expando alone', expectFail: C.scroller, edits: [
		[JS, "if (frame.getAttribute('data-cm-scroller-bound')) return;\n\t\t\t\tframe.setAttribute('data-cm-scroller-bound', '1');\n\t\t\t\tframe.__cmScrollerBound = true;",
			'if (frame.__cmScrollerBound) return;\n\t\t\t\tframe.__cmScrollerBound = true;'],
	] },
	// 9. palette
	{ name: 'the palette list goes back to ul/li[role=group]', expectFail: C.palette, build: true, edits: [
		[SHOW, '<div class="cm-command__list" role="listbox" aria-label="commands" id="cmd-list" tabindex="0">', '<ul class="cm-command__list" role="listbox" aria-label="commands" id="cmd-list" tabindex="0">'],
		[SHOW, '<div class="cm-command__group" role="group" aria-labelledby="cmd-g-goto">', '<li class="cm-command__group" role="group" aria-labelledby="cmd-g-goto">'],
		[SHOW, '<div class="cm-command__group" role="group" aria-labelledby="cmd-g-actions">', '<li class="cm-command__group" role="group" aria-labelledby="cmd-g-actions">'],
		[SHOW, '<kbd class="cm-kbd">?</kbd></div>\n\t\t\t\t\t\t\t</div>', '<kbd class="cm-kbd">?</kbd></div>\n\t\t\t\t\t\t\t</li>'],
		[SHOW, '<kbd class="cm-kbd">s</kbd></div>\n\t\t\t\t\t\t\t</div>\n\t\t\t\t\t\t</div>', '<kbd class="cm-kbd">s</kbd></div>\n\t\t\t\t\t\t\t</li>\n\t\t\t\t\t\t</ul>'],
	] },
	{ name: 'the palette list is not a tab stop', expectFail: C.palette, harness: H.palette, build: true, edits: [
		[SHOW, 'id="cmd-list" tabindex="0">', 'id="cmd-list">'],
	] },
	{ name: 'the active row is published on the input only', expectFail: C.palette, edits: [
		[JS, "\t\t\t\t\tif (listbox) listbox.setAttribute('aria-activedescendant', el.id);\n", ''],
	] },
];

const runSuite = () => (spawnSync('node', [join(root, 'tests/run.mjs')], { encoding: 'utf8', maxBuffer: 64 << 20 }).stdout || '');
const build = () => spawnSync('npm', ['run', 'build'], { cwd: root, encoding: 'utf8' }).status === 0;
const PY = process.env.OEM_UI_PY || 'python3';
const URL = process.env.OEM_UI_URL || 'http://127.0.0.1:4321/';
const NO_HARNESS = process.env.A20_NO_HARNESS === '1';

// The built chunk is a CommonJS interop wrapper ending in a single named
// export; wrap the mutated SOURCE the same way so the page imports it.
function wrapRuntime(src) {
	const dir = join(root, 'dist/_astro');
	const f = readdirSync(dir).find((n) => /^cli-mono\..*\.js$/.test(n));
	if (!f) throw new Error('no built cli-mono chunk in dist/_astro - run `npm run build`');
	const built = readFileSync(join(dir, f), 'utf8');
	const m = /export\s*\{\s*(\w+)\s+as\s+(\w+)\s*\}\s*;?\s*$/.exec(built);
	if (!m) throw new Error('the built chunk no longer ends in a single named export; the wrapper is stale');
	return 'var __rt=((fn,m)=>()=>(m||(fn((m={exports:{}}).exports,m),fn=null),m.exports))'
		+ '((exports,module)=>{\n' + src + '\n});export{__rt as ' + m[2] + '};';
}
function runHarness(jsSrc) {
	const env = { ...process.env, OEM_UI_URL: URL };
	delete env.PYTHONPATH;
	let tmp = null;
	if (jsSrc !== null) {
		tmp = mkdtempSync(join(tmpdir(), 'a20js-'));
		writeFileSync(join(tmp, 'rt.js'), wrapRuntime(jsSrc));
		env.A20_JS_OVERRIDE_FILE = join(tmp, 'rt.js');
	}
	const r = spawnSync(PY, [join(root, 'tests/verify-a20-js.py'), URL], { encoding: 'utf8', env, maxBuffer: 64 << 20 });
	if (tmp) rmSync(tmp, { recursive: true, force: true });
	return (r.stdout || '') + (r.stderr || '');
}

const only = process.argv[2];
let caught = 0, missed = 0, noop = 0, rebuilt = false;
for (const mut of MUTATIONS) {
	if (only && !mut.name.includes(only)) continue;
	const origs = new Map();
	const next = new Map();
	let bad = null;
	for (const [file, from, to] of mut.edits) {
		if (!origs.has(file)) origs.set(file, readFileSync(p(file), 'utf8'));
		const cur = next.has(file) ? next.get(file) : origs.get(file);
		const n = cur.split(from).length - 1;
		if (n !== 1) { bad = `${file}: pattern matched ${n} times, want exactly 1: ${JSON.stringify(from.slice(0, 70))}`; break; }
		next.set(file, cur.replace(from, () => to));
	}
	if (bad) { noop++; console.log(`NO-OP  ${mut.name}\n       ${bad} - FIX THE SWEEP`); continue; }
	try {
		for (const [file, src] of next) writeFileSync(p(file), src);
		if (mut.build) { rebuilt = true; if (!build()) { missed++; console.log(`MISSED ${mut.name}\n       the mutant did not build`); continue; } }
		const out = runSuite();
		const suiteOk = out.includes(`FAIL  ${mut.expectFail}\n`);
		let harnessOk = true, harnessWhy = '';
		if (mut.harness && !NO_HARNESS) {
			// A runtime mutant is served in place of the built chunk; a markup
			// or CSS mutant was rebuilt above and is served as dist/ itself.
			const jsMut = next.has(JS) ? next.get(JS) : null;
			const hout = runHarness(jsMut);
			harnessOk = hout.includes(`FAIL  ${mut.harness}`);
			harnessWhy = harnessOk ? `harness -> ${mut.harness}` : `harness did NOT fail "${mut.harness}"\n${hout.split('\n').filter((l) => /FAIL|passed/.test(l)).slice(0, 6).join('\n')}`;
		}
		if (suiteOk && harnessOk) {
			caught++;
			const why = out.split(`FAIL  ${mut.expectFail}\n`)[1].split('\n')[0].trim();
			console.log(`caught ${mut.name}\n       -> ${mut.expectFail}\n          ${why.slice(0, 160)}${harnessWhy ? '\n       ' + harnessWhy : ''}`);
		} else {
			missed++;
			console.log(`MISSED ${mut.name}\n       suite ${suiteOk ? 'caught' : 'did NOT fail: ' + mut.expectFail}${harnessWhy ? '\n       ' + harnessWhy : ''}`);
		}
	} finally {
		for (const [file, src] of origs) writeFileSync(p(file), src);
	}
}
if (rebuilt && !build()) { console.log('the restoring build FAILED - dist/ is stale'); process.exit(3); }
console.log(`\n${caught + missed + noop} mutations: ${caught} caught, ${missed} missed, ${noop} no-op`);
if (noop) process.exit(2);
process.exit(missed ? 1 : 0);
