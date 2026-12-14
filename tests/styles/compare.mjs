#!/usr/bin/env node
/**
 * oem-ui — the compare view, asserted from the BUILT PAGES.
 *
 * `/compare/<family>/` puts one family in two styles side by side. What
 * can go wrong with such a page is not in the markup's shape but in
 * whether the markup is THERE, per family, with the right two frames:
 *
 *   - a family with no compare page is a family a reviewer cannot
 *     compare, and nothing else fails when one is missing;
 *   - a frame with no `title` is announced as "frame", so a
 *     screen-reader user cannot tell which of the two they are in;
 *   - a frame pointing at the family route WITHOUT the style parameter
 *     renders the same style twice, which is the one failure the page
 *     exists to prevent and the quietest one to ship;
 *   - a second copy of the family list is a second ledger: add a family
 *     to the rail and the compare route silently stops covering it. One
 *     declaration, in astro/families.ts, is what both routes import.
 *
 * Everything is read from `dist/`, so this measures what a reader
 * actually receives, not what the source intended. Run on its own
 * (`node tests/styles/compare.mjs`) or through tests/styles.mjs.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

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

/* The families, read from the ONE module both routes import. Reading the
   module rather than restating the list here is the point: a copy in this
   file would be the very drift the last check exists to catch. */
const familiesSrc = read('src/astro/families.ts');
const families = [...familiesSrc.matchAll(/\['([\w-]+)',\s*\d+\]/g)].map((m) => m[1]);

/* The styles the compare view shows, in the order it shows them — read
   off the compare page's own <html>, not restated here. Restating
   `['void', 'iris']` is what made this harness fail the moment a third
   style was declared: the page did the right thing and the test called
   it wrong. What must not drift is that the list on <html> and the list
   the frames are built from are the same list, in the same order —
   that agreement is checked pair-wise below. Source first (it is the
   declaration), built page as the cross-check. */
const compareSrc = read('src/pages/compare/[...family].astro');
const compareMarkup = compareSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');
function declaredList(markup, who) {
	const m = markup.match(/<html[^>]*data-cm-styles="([^"]+)"/);
	assert(m, `${who} <html> carries no data-cm-styles`);
	return m[1].split(',').map((s) => s.trim()).filter(Boolean);
}
const STYLES = declaredList(compareMarkup, 'the compare route');

/* The families the RAIL links, read from the BUILT showcase rather than
   from the module the compare route imports. This is the independent
   second source: if a family is dropped from the module, `families` above
   shrinks with it and every check that derives from it stays green - which
   is exactly how a compare page silently disappears. The rail's `/f/`
   hrefs are what a reader navigates by, so they are what the compare view
   has to cover. */
const railFamilies = (() => {
	// Tolerant of a missing or partial dist: a build that failed leaves no
	// index.html, and a crash here would report a stack instead of the
	// check that actually failed. An empty list makes the coverage check
	// below fail with its own message.
	const indexPath = join(root, 'dist/index.html');
	if (!existsSync(indexPath)) return [];
	const built = readFileSync(indexPath, 'utf8');
	const linked = [...built.matchAll(/href="\/f\/([\w-]+)\/"/g)].map((m) => m[1]);
	return [...new Set(linked)];
})();

console.log("\ncompare view (dist/compare/<family>/)");

check('the family list module still declares the families', () => {
	assert(families.length >= 2, `only ${families.length} families parsed — the regex or the module is wrong`);
});

check('the compare route covers every family the rail links', () => {
	// The independent check: the rail's hrefs come from the built page, not
	// from the module, so dropping a family from the module cannot make
	// this pass by shrinking the list it compares against.
	assert(railFamilies.length >= 2, `only ${railFamilies.length} rail families found — the href scan is broken`);
	const missing = railFamilies.filter((f) => !families.includes(f));
	assert(missing.length === 0,
		`the rail links families the compare route does not cover: ${missing.join(', ')}`);
});

check('every family has a compare page', () => {
	const dir = join(root, 'dist/compare');
	// The union, not just the module: a family the rail links but the
	// module omits still needs a page, and the module-derived list alone
	// would not ask for one.
	const want = [...new Set([...families, ...railFamilies])];
	const missing = want.filter((f) => !existsSync(join(dir, f, 'index.html')));
	assert(missing.length === 0, `no compare page for: ${missing.join(', ')}`);
});

check('every compare page carries one frame per declared style, in order', () => {
	const problems = [];
	for (const f of families) {
		const html = read(`dist/compare/${f}/index.html`);
		const frames = [...html.matchAll(/<iframe\b[^>]*>/g)].map((m) => m[0]);
		if (frames.length !== STYLES.length) {
			problems.push(`${f}: ${frames.length} frame(s), want ${STYLES.length} (${STYLES.join(',')})`);
			continue;
		}
		// Order matters, not just membership: the frames are side by side,
		// so a swapped pair is a wrong page a set-membership check waves
		// through. Compare the param sequence against the declared list.
		const seq = frames.map((fr) => (fr.match(/\?cm-style=([\w-]+)/) || [])[1]);
		if (seq.join(',') !== STYLES.join(',')) {
			problems.push(`${f}: frames in order ${seq.join(',')}, declared ${STYLES.join(',')}`);
		}
	}
	assert(problems.length === 0, problems.join('\n  '));
});

check('the built compare page declares the same style list as its source', () => {
	const problems = [];
	for (const f of families) {
		const html = read(`dist/compare/${f}/index.html`);
		let built;
		try {
			built = declaredList(html, `${f} compare page`);
		} catch (e) {
			problems.push(`${f}: ${e.message}`);
			continue;
		}
		if (built.join(',') !== STYLES.join(',')) {
			problems.push(`${f}: built page declares ${built.join(',')}, source declares ${STYLES.join(',')}`);
		}
	}
	assert(problems.length === 0, problems.join('\n  '));
});

check('the grid track count follows the declared list, never a literal', () => {
	// `repeat(var(--compareTracks), 1fr)` with the variable filled from
	// STYLES.length: a literal `repeat(3, 1fr)` is a fourth declaration
	// of the list, and it lags the moment a fourth style is declared.
	// The built frames carry the rendered count, so assert both halves.
	assert(/define:vars=\{\{\s*compareTracks:\s*STYLES\.length\s*\}\}/.test(compareSrc),
		'compareTracks must be filled from STYLES.length');
	assert(/grid-template-columns:\s*repeat\(var\(--compareTracks\),\s*1fr\)/.test(compareSrc),
		'the frames grid must repeat var(--compareTracks) tracks');
	assert(!/repeat\(\s*\d+\s*,\s*1fr\)/.test(compareSrc),
		'a literal repeat(N, 1fr) restates the style list in the grid');
	const problems = [];
	for (const f of families) {
		const html = read(`dist/compare/${f}/index.html`);
		const frames = [...html.matchAll(/<iframe\b[^>]*>/g)].map((m) => m[0]);
		for (const fr of frames) {
			const t = fr.match(/--compareTracks:\s*(\d+)\s*;/);
			if (!t) problems.push(`${f}: a frame carries no --compareTracks`);
			else if (Number(t[1]) !== STYLES.length) {
				problems.push(`${f}: a frame asks for ${t[1]} tracks, ${STYLES.length} styles declared`);
			}
		}
	}
	assert(problems.length === 0, problems.join('\n  '));
});

check('each frame is labelled, so the frames are tellable apart', () => {
	const problems = [];
	for (const f of families) {
		const html = read(`dist/compare/${f}/index.html`);
		const frames = [...html.matchAll(/<iframe\b[^>]*>/g)].map((m) => m[0]);
		for (const fr of frames) {
			const t = fr.match(/title="([^"]*)"/);
			if (!t || !t[1].trim()) problems.push(`${f}: a frame has no title`);
			else if (!t[1].includes(f)) problems.push(`${f}: title "${t[1]}" does not name the family`);
		}
		const titles = frames.map((fr) => (fr.match(/title="([^"]*)"/) || [])[1]);
		if (new Set(titles).size !== titles.length) {
			problems.push(`${f}: two frames share a title (${titles.join(' / ')})`);
		}
	}
	assert(problems.length === 0, problems.join('\n  '));
});

check('the frames carry their size as a CLASS, never a sizing inline style', () => {
	// An inline `style=` is a design decision in markup: the library keeps
	// every value in tokens.css and every rule in a stylesheet, so a frame
	// sized inline is a value the palette cannot reach and a rule no
	// stylesheet owns. The class is what the page's <style> block targets.
	//
	// One inline declaration is exempt, and it is the grid count:
	// `--compareTracks` is filled by Astro's define:vars from STYLES.length
	// (the frames wrapper is what repeats it), so it is the declared list
	// speaking, not a size. Anything beyond custom-property assignments —
	// a block-size, a width — is the bug this check exists for.
	const problems = [];
	for (const f of families) {
		const html = read(`dist/compare/${f}/index.html`);
		const frames = [...html.matchAll(/<iframe\b[^>]*>/g)].map((m) => m[0]);
		for (const fr of frames) {
			const inline = (fr.match(/\sstyle="([^"]*)"/) || [])[1] || '';
			const decls = inline.split(';').map((d) => d.trim()).filter(Boolean);
			for (const d of decls) {
				if (!/^--[\w-]+:\s*\S/.test(d)) {
					problems.push(`${f}: a frame carries an inline sizing declaration (${d})`);
				}
			}
			if (!/class="[^"]*\bcm-compare__frame\b[^"]*"/.test(fr)) {
				problems.push(`${f}: a frame has no cm-compare__frame class`);
			}
		}
	}
	assert(problems.length === 0, problems.join('\n  '));
});

check('the frame class is declared, and only from tokens', () => {
	// The rule may live in components.css or in the page's own <style>
	// (components.css is edited by many branches at once), but wherever it
	// lives it must declare the size from the token and hardcode no length.
	const page = read('src/pages/compare/[...family].astro');
	const comp = read('src/styles/components.css');
	const inPage = page.match(/\.cm-compare__frame\s*\{([^}]*)\}/);
	const inComp = comp.match(/\.cm-compare__frame\s*\{([^}]*)\}/);
	const body = (inPage && inPage[1]) || (inComp && inComp[1]);
	assert(body, 'no rule declares .cm-compare__frame, so the class styles nothing');
	assert(/block-size:\s*var\(--compare-frame-h\)/.test(body),
		'the frame block-size is not the --compare-frame-h token');
	assert(/min-block-size:\s*var\(--compare-frame-min-h\)/.test(body),
		'the frame min-block-size is not the --compare-frame-min-h token');
	// An ABSOLUTE length in the rule is the thing the token exists to
	// prevent. A percentage is a relative fill (the frame fills its grid
	// column), not a design value, so it is not what the token replaces.
	const raw = [...body.matchAll(/(?:^|[;{\s])(?:block-size|min-block-size|inline-size):\s*([^;]*)/g)]
		.map((m) => m[1].trim())
		.filter((v) => !/^var\(--/.test(v) && !/^\d+(\.\d+)?%$/.test(v));
	assert(raw.length === 0, `the frame rule hardcodes a size: ${raw.join(', ')}`);
});

check('the frame tokens exist in tokens.css', () => {
	const tokens = read('src/styles/tokens.css');
	for (const t of ['--compare-frame-h', '--compare-frame-min-h']) {
		assert(new RegExp(`^\\s*${t}:`, 'm').test(tokens), `tokens.css does not define ${t}`);
	}
});

check('the family list has exactly ONE source, and both routes read it', () => {
	// There is one declaration, in astro/families.ts, and both routes import
	// it. Two spellings - a restated list in either route - is the second
	// ledger that drifts the moment a family is added to the rail, so this
	// asserts the absence of a declaration rather than the agreement of two.
	const showcase = read('src/pages/[...family].astro');
	const compare = read('src/pages/compare/[...family].astro');
	assert(/from '\.\.\/\.\.\/astro\/families'/.test(compare), 'the compare route no longer imports the family list');
	assert(/from '\.\.\/astro\/families'/.test(showcase), 'the showcase no longer imports the family list');

	// Neither route may declare the list itself, in either spelling.
	const restated = [
		['the showcase', showcase, /const\s+NAV_GROUP_SIZES\s*=/],
		['the showcase', showcase, /const\s+FAMILIES\s*=/],
		['the compare route', compare, /const\s+NAV_GROUP_SIZES\s*=/],
		['the compare route', compare, /const\s+FAMILIES\s*=/],
	];
	for (const [who, src, re] of restated) {
		assert(!re.test(src), `${who} restates the family list instead of importing it`);
	}

	// And the one module is the only file under src/astro that declares it,
	// which is the guard against a THIRD copy appearing beside the two.
	const dir = join(root, 'src/astro');
	const holders = readdirSync(dir)
		.filter((f) => f.endsWith('.ts') || f.endsWith('.js'))
		.filter((f) => /\['foundation',\s*\d+\]/.test(read(`src/astro/${f}`)));
	assert(holders.length === 1 && holders[0] === 'families.ts',
		`the family list is declared in ${holders.length} file(s): ${holders.join(', ') || '-'}`);
});

check('the compare pages do not restate the family list either', () => {
	// The BUILT page is the last line of defence: a list inlined at build
	// time would pass the source check above and still drift.
	const problems = [];
	for (const f of families) {
		const html = read(`dist/compare/${f}/index.html`);
		const other = families.filter((x) => x !== f);
		// A family name appearing as a plain word is fine (prose, a
		// description); what must not appear is another family's FRAME.
		for (const o of other) {
			if (html.includes(`/f/${o}/?cm-style=`)) problems.push(`${f}: frames another family (${o})`);
		}
	}
	assert(problems.length === 0, problems.join('\n  '));
});

check('the FOUC theme guard is the first ELEMENT in the compare head', () => {
	// Same rule as every other page: a light-theme visitor must never see
	// a dark flash, so the guard precedes the charset and any stylesheet.
	//
	// Two measurements, because one is not enough. The guard must come
	// before the first `rel="stylesheet"` - that is the rule
	// tests/verify-fouc-guard-webkit.py enforces in a real engine, and the
	// only one that decides whether a flash can happen. And it must be the
	// first ELEMENT: a comment may precede it (the tag is documented), but
	// a `<meta charset>` or a `<link>` may not, because those are nodes a
	// parser acts on. Searching for the file NAME instead of the tag is
	// the trap here - the comment above the tag names cli-mono, so a text
	// search finds the comment and reports a correctly placed guard as late.
	const problems = [];
	for (const f of families) {
		const html = read(`dist/compare/${f}/index.html`);
		const head = html.slice(html.indexOf('<head>') + 6);
		const guard = head.search(/<script[^>]*>(?=\s*\/\*[\s\S]*?cli-mono)/);
		const sheet = head.indexOf('rel="stylesheet"');
		const firstElement = head.search(/<(meta|link|script|style)\b/);
		if (guard === -1) problems.push(`${f}: no theme guard in <head>`);
		else if (sheet !== -1 && guard > sheet) problems.push(`${f}: the guard follows a stylesheet`);
		else if (firstElement !== -1 && guard !== firstElement) {
			problems.push(`${f}: the guard is not the first element (element at ${firstElement}, guard at ${guard})`);
		}
	}
	assert(problems.length === 0, problems.join('\n  '));
});

check('the compare route names no family of its own', () => {
	// getStaticPaths is the only place the route may name families, and it
	// derives them. A literal family name in the body would be a specimen
	// nobody asked for and a second list in disguise.
	const src = read('src/pages/compare/[...family].astro');
	const body = src.slice(src.indexOf('<body>'));
	const named = families.filter((f) => new RegExp(`['"\`]${f}['"\`]`).test(body));
	assert(named.length === 0, `the compare body names families: ${named.join(', ')}`);
});

check('dist carries no stray family list file the routes could drift from', () => {
	// The guard against a THIRD copy: the only list is the module.
	const dir = join(root, 'src/astro');
	const files = readdirSync(dir).filter((f) => f.endsWith('.ts') || f.endsWith('.js'));
	const holders = files.filter((f) => {
		const src = read(`src/astro/${f}`);
		return /\['foundation',\s*\d+\]/.test(src);
	});
	assert(holders.length === 1, `the family list is declared in ${holders.length} files: ${holders.join(', ')}`);
	assert(holders[0] === 'families.ts', `the family list lives in ${holders[0]}, not families.ts`);
});

/* ---------------- result ---------------- */
globalThis.__cmStyleResults = { passed, failed: failures.length };
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
	for (const [n, m] of failures) console.error(`  FAIL ${n}: ${m}`);
	process.exitCode = 1;
}