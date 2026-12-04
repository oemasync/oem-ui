#!/usr/bin/env node
/**
 * oem-ui — the showcase's style wiring, checked as a contract.
 *
 * WHY THIS FILE EXISTS. The showcase is where the style axis becomes
 * visible: the page declares `data-cm-styles`, loads the iris layers in
 * the plan's order, renders the style toggle, and bakes the swatch
 * specimen from BOTH token files. Each of those is a single point of
 * failure that a screenshot catches only if someone looks at the right
 * page in the right style:
 *
 *   - the `data-cm-styles` attribute missing -> the guard is a no-op and
 *     the toggle switches nothing;
 *   - a stylesheet link out of order -> iris.css loads before
 *     components.css and the delta loses every tie;
 *   - the style guard after the charset -> a returning iris visitor sees
 *     one frame of void;
 *   - the toggle missing on a page -> that page has one style, silently;
 *   - the swatch parser reading only tokens.css -> the specimen shows
 *     void's values while iris is current, which is a specimen that
 *     disagrees with the system it documents.
 *
 * All static: the built-DOM half is tests/styles/components.mjs (which
 * compiles a fixture with and without the props) and the browser
 * harnesses (which measure the real pages in both styles).
 *
 * Runnable alone (`node tests/styles/showcase.mjs`) or through
 * tests/styles.mjs.
 */
import { readFileSync } from 'node:fs';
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

const family = read('src/pages/[...family].astro');
const testing = read('src/pages/testing.astro');
const headSrc = read('src/astro/Head.astro');
const headerSrc = read('src/astro/Header.astro');
/* Comments out of the markup: the frontmatter documents the attributes in
 * prose, and the first occurrence of a name in the raw file is usually
 * documentation, not an element. */
const familyMarkup = family.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');
const testingMarkup = testing.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');

/* ---------------- the page declares the axis ---------------- */
check('the showcase declares both styles on <html>', () => {
	assert(/<html[^>]*data-cm-styles="void,iris"/.test(familyMarkup),
		'the showcase <html> must carry data-cm-styles="void,iris"');
});

check('testing.astro declares both styles on <html>', () => {
	assert(/<html[^>]*data-cm-styles="void,iris"/.test(testingMarkup),
		'testing.astro <html> must carry data-cm-styles="void,iris"');
});

/* ---------------- the layers load in the plan order ---------------- */
check('the showcase links the iris layers in order: tokens, font, delta', () => {
	// Astro hoists frontmatter CSS imports into <head> in source order, so
	// the source order of the imports IS the emitted link order.
	const order = ['styles/iris.tokens.css', 'styles/iris.font.css', 'styles/iris.css'];
	let at = -1;
	for (const needle of order) {
		const i = family.indexOf(needle);
		assert(i !== -1, `the showcase does not import ${needle}`);
		assert(i > at, `${needle} is out of order (at ${i}, previous at ${at})`);
		at = i;
	}
	// The delta must come after components.css, or it loses every tie.
	assert(family.indexOf('styles/iris.css') > family.indexOf('styles/components.css'),
		'iris.css must load after components.css');
});

check('testing.astro links the iris layers in order: tokens, font, delta', () => {
	const order = ['styles/iris.tokens.css', 'styles/iris.font.css', 'styles/iris.css'];
	let at = -1;
	for (const needle of order) {
		const i = testing.indexOf(needle);
		assert(i !== -1, `testing.astro does not import ${needle}`);
		assert(i > at, `${needle} is out of order (at ${i}, previous at ${at})`);
		at = i;
	}
	assert(testing.indexOf('styles/iris.css') > testing.indexOf('styles/components.css'),
		'iris.css must load after components.css');
});

/* ---------------- the style guard is in the head, before paint -------- */
check('the showcase inlines the style guard after the theme guard', () => {
	const theme = familyMarkup.indexOf('set:html={themeGuard}');
	const style = familyMarkup.indexOf('set:html={styleGuard}');
	const charset = familyMarkup.indexOf('<meta charset');
	assert(theme !== -1, 'the theme guard is missing');
	assert(style !== -1, 'the style guard is missing');
	assert(style > theme, `style guard @${style} must follow the theme guard @${theme}`);
	assert(style < charset, `style guard @${style} must precede the charset @${charset}`);
});

check('testing.astro inlines the style guard after the theme guard', () => {
	const theme = testingMarkup.indexOf('set:html={themeGuard}');
	const style = testingMarkup.indexOf('set:html={styleGuard}');
	const charset = testingMarkup.indexOf('<meta charset');
	assert(theme !== -1, 'the theme guard is missing');
	assert(style !== -1, 'the style guard is missing');
	assert(style > theme, `style guard @${style} must follow the theme guard @${theme}`);
	assert(style < charset, `style guard @${style} must precede the charset @${charset}`);
});

/* ---------------- the toggle is on every page ---------------- */
check('the showcase passes the style list to the header', () => {
	assert(/<Header[\s\S]*?styles=\{\['void', 'iris'\]\}/.test(familyMarkup),
		'the showcase <Header> must get styles={[\'void\', \'iris\']}');
});

check('testing.astro passes the style list to the header', () => {
	assert(/<Header[\s\S]*?styles=\{\['void', 'iris'\]\}/.test(testingMarkup),
		'testing.astro <Header> must get styles={[\'void\', \'iris\']}');
});

check('the header renders the toggle only with two or more styles', () => {
	// The component half is pinned in tests/styles/components.mjs; this is
	// the wiring half: the pages that offer two styles get the button.
	assert(/const\s+showStyleToggle\s*=\s*styleList\.length\s*>\s*1/.test(headerSrc),
		'the toggle must be gated on length > 1');
	assert(/data-cm-style-toggle/.test(headerSrc), 'the toggle hook is gone from the header');
});

/* ---------------- the swatch specimen reads both palettes ---------------- */
check('the swatch parser reads iris.tokens.css as well as tokens.css', () => {
	assert(/readFileSync\('src\/styles\/styles\/iris\.tokens\.css'/.test(family),
		'the showcase must parse iris.tokens.css for the swatch specimen');
	assert(/parseThemeBlocks\(irisTokensSrc,\s*'iris'\)/.test(family),
		'the iris blocks must be parsed as the iris style, not void');
});

check('the swatch specimen renders one row per style', () => {
	assert(/swatchesByStyle\s*=\s*\['void',\s*'iris'\]\.map/.test(family),
		'the specimen must build rows for both styles');
	assert(/data-cm-swatch-style=\{style\}/.test(familyMarkup),
		'the rendered swatch items must name their style');
});

/* ---------------- the copy is style-neutral where it counts ---------------- */
check('the foundation copy names both styles', () => {
	// "Greyscale only" is void's claim, not the library's: the page offers
	// iris, whose whole point is a violet palette with status hues.
	const f = family.slice(family.indexOf('id="foundation"'), family.indexOf('id="buttons"'));
	assert(/Two styles, one vocabulary/.test(f),
		'the colour specimen must say the system has two styles');
	assert(!/Greyscale only\. There is no chroma anywhere/.test(f),
		'the colour specimen still claims the whole library is greyscale');
});

/* ---------------- Head.astro's stylesDir, the flat-install fix ---------------- */
check('Head.astro declares stylesDir and defaults it to the repo layout', () => {
	assert(/stylesDir\?:\s*string/.test(headSrc), 'no `stylesDir?: string` in Props');
	assert(/stylesDir\s*!==\s*undefined/.test(headSrc),
		'stylesDir must be honoured when given');
	assert(headSrc.includes("stylesHref ? stylesHref.replace(/[^/]*$/, '') + 'styles/' : ''"),
		'the default must append the styles/ subdirectory');
});

/* ---------------- result ---------------- */
globalThis.__cmStyleResults = { passed, failed: failures.length };
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
	for (const [n, m] of failures) console.error(`  FAIL ${n}: ${m}`);
	process.exitCode = 1;
}