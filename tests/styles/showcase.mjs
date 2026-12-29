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
import { readFileSync, existsSync } from 'node:fs';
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
/* The expected list is read off the page's own <html>, not restated
   here: restating `void,iris` made this check fail the moment a third
   declared style was added, which is the page doing exactly what the
   brief asked. What must NOT drift is that <html> and the Header prop
   name the SAME list, in the same order - that agreement is the
   contract, and it is checked pair-wise below. */
function declaredStyles(markup, who) {
	const m = markup.match(/<html[^>]*data-cm-styles="([^"]+)"/);
	assert(m, `${who} <html> carries no data-cm-styles`);
	return m[1].split(',').map((s) => s.trim()).filter(Boolean);
}

check('the showcase declares every offered style on <html>', () => {
	const list = declaredStyles(familyMarkup, 'the showcase');
	assert(list[0] === 'void', `void must stay first (the default), got ${list.join(',')}`);
	assert(list.includes('iris'), `iris must stay offered, got ${list.join(',')}`);
	assert(list.length >= 2, 'a one-style declaration needs no toggle and no guard');
});

check('testing.astro declares every offered style on <html>', () => {
	const list = declaredStyles(testingMarkup, 'testing.astro');
	assert(list[0] === 'void', `void must stay first (the default), got ${list.join(',')}`);
	assert(list.includes('iris'), `iris must stay offered, got ${list.join(',')}`);
	assert(list.length >= 2, 'a one-style declaration needs no toggle and no guard');
	assert(declaredStyles(familyMarkup, 'the showcase').join(',') === list.join(','),
		'testing.astro and the showcase declare different style lists');
});

/* ---------------- the layers load in the plan order ---------------- */
check('the showcase links the iris layers in order: tokens, font, delta', () => {
	// Astro hoists frontmatter CSS imports into <head> in source order, so
	// the source order of the imports IS the emitted link order. The whole
	// chain is asserted, not just the iris span: a delta that loads last
	// only wins if tokens and the style's own tokens came FIRST.
	const order = ['styles/tokens.css', 'styles/iris.tokens.css', 'styles/iris.font.css',
		'styles/base.css', 'styles/components.css', 'styles/iris.css'];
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
	const order = ['styles/tokens.css', 'styles/iris.tokens.css', 'styles/iris.font.css',
		'styles/base.css', 'styles/components.css', 'styles/iris.css'];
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

check('the BUILT compare page links a bundle that carries the iris layers', () => {
	// The source imports above are necessary but not sufficient: Astro could
	// tree-shake a side-effect-only import. The built page must actually link
	// a stylesheet whose bundle contains the iris delta rules.
	const cmpPath = 'dist/compare/foundation/index.html';
	assert(existsSync(join(root, cmpPath)),
		'the built compare page is missing (run npm run build)');
	const cmp = read(cmpPath);
	const hrefs = [...cmp.matchAll(/href="([^"]+\.css)"/g)].map((m) => m[1]);
	assert(hrefs.length > 0, 'the built compare page links no stylesheet');
	const joined = hrefs.map((h) => {
		const p = join(root, 'dist', h.replace(/^\//, ''));
		return existsSync(p) ? readFileSync(p, 'utf8') : '';
	}).join('\n');
	assert(/data-cm-deco/.test(joined),
		'no stylesheet linked by the built compare page carries the iris [data-cm-deco] rule');
	assert(/cm-endpoint/.test(joined),
		'no stylesheet linked by the built compare page carries the .cm-endpoint rule');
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
/* Resolve one page's effective style list: a literal
   `styles={['void', 'iris']}` or a const alias (`styles={STUDIO_STYLES}`).
   Both spellings must end up meaning the list <html> declares - a page
   that passes a const the test cannot read would pass this unequalled. */
function headerStyleList(markup, who) {
	const inline = markup.match(/<Header[\s\S]*?styles=\{\[([^\]]*)\]\}/);
	if (inline) return inline[1].split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
	const alias = markup.match(/<Header[\s\S]*?styles=\{([A-Za-z_$][\w$]*)\}/);
	assert(alias, `${who} <Header> carries no styles prop`);
	const decl = markup.match(new RegExp(`const\\s+${alias[1]}\\s*=\\s*\\[([^\\]]*)\\]`));
	assert(decl, `${who} declares no visible list for ${alias[1]}`);
	return decl[1].split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
}

check('the showcase passes the style list to the header', () => {
	const got = headerStyleList(familyMarkup, 'the showcase');
	const want = declaredStyles(familyMarkup, 'the showcase');
	assert(got.join(',') === want.join(','),
		`the showcase <Header> gets ${got.join(',')}, <html> declares ${want.join(',')}`);
});

check('testing.astro passes the style list to the header', () => {
	const got = headerStyleList(testingMarkup, 'testing.astro');
	const want = declaredStyles(testingMarkup, 'testing.astro');
	assert(got.join(',') === want.join(','),
		`testing.astro <Header> gets ${got.join(',')}, <html> declares ${want.join(',')}`);
});

check('the header renders the toggle only with two or more styles', () => {
	// The component half is pinned in tests/styles/components.mjs; this is
	// the wiring half: the pages that offer two styles get the button, and
	// three or more get the segmented radiogroup instead.
	assert(/const\s+showStyleToggle\s*=\s*styleList\.length\s*>\s*1/.test(headerSrc),
		'the toggle must be gated on length > 1');
	assert(/data-cm-style-toggle/.test(headerSrc), 'the toggle hook is gone from the header');
	assert(/const\s+segmentedStyles\s*=\s*styleList\.length\s*>=\s*3/.test(headerSrc),
		'the segmented group must engage at three or more styles');
});

check('the built showcase renders the toggle its declared style list calls for', () => {
	// Behavioural half, because the source shape above stayed green while
	// the rendered markup was a binary button on a three-style page: read
	// the built page the reader actually gets. The mechanism is the one
	// AGENTS.md and Header.astro pin: role=group of buttons, each with
	// aria-pressed - not role=radiogroup/aria-checked, which is invalid
	// for a button that also carries aria-pressed.
	assert(existsSync(join(root, 'dist/index.html')),
		'dist/index.html is missing - run `npm run build` first');
	const html = readFileSync(join(root, 'dist/index.html'), 'utf8');
	const declared = (html.match(/<html[^>]*data-cm-styles="([^"]+)"/) || [])[1];
	assert(declared, 'the built page carries no data-cm-styles');
	const list = declared.split(',').map((s) => s.trim()).filter(Boolean);
	const group = html.match(/<div[^>]*role="group"[^>]*data-testid="style-toggle"[^>]*>([\s\S]*?)<\/div>/);
	if (list.length >= 3) {
		assert(group, 'a three+-style page must render the segmented toggle');
		assert(!/role="radiogroup"/.test(group[0]), 'the segmented group must not claim radiogroup when its options are buttons');
		assert(!/data-cm-style-toggle/.test(html), 'the binary cycle button must not render alongside the group');
		const opts = [...group[1].matchAll(/<button[^>]*>/g)].map((m) => m[0]);
		assert(opts.length === list.length, `${opts.length} option(s) for ${list.length} declared styles`);
		const ids = opts.map((o) => (o.match(/data-id="([^"]+)"/) || [])[1]);
		assert(ids.join(',') === list.join(','), `options ${ids.join(',')} vs declared ${list.join(',')}`);
		for (const o of opts) {
			assert(/aria-pressed="(?:true|false)"/.test(o), 'a segmented option must carry aria-pressed');
			assert(!/aria-checked/.test(o), 'aria-checked belongs to a radio; a button option carries aria-pressed');
			assert(/tabindex="(?:0|-1)"/.test(o), 'a segmented option must carry a roving tabindex');
			assert(!/\bis-(active|pressed)\b/.test(o), 'state must be in attributes only, never a class');
		}
		const pressed = opts.filter((o) => /aria-pressed="true"/.test(o));
		assert(pressed.length === 1, `${pressed.length} options pressed; exactly one may be`);
		const tab0 = opts.filter((o) => /tabindex="0"/.test(o));
		assert(tab0.length === 1, `${tab0.length} options at tabindex 0; exactly one may be`);
	} else {
		assert(!group, 'a two-style page must keep the binary toggle, not the group');
		assert(/data-cm-style-toggle/.test(html), 'a two-style page must render the binary toggle');
	}
});

/* ---------------- the swatch specimen reads both palettes ---------------- */
check('the swatch parser reads iris.tokens.css as well as tokens.css', () => {
	assert(/readFileSync\('src\/styles\/styles\/iris\.tokens\.css'/.test(family),
		'the showcase must parse iris.tokens.css for the swatch specimen');
	assert(/parseThemeBlocks\(irisTokensSrc,\s*'iris'\)/.test(family),
		'the iris blocks must be parsed as the iris style, not void');
	// The BEHAVIOURAL half, because the shape above stayed green while the
	// parser was dropping every iris value: the built card must print iris's
	// own --bg and must not print void's.
	assert(existsSync(join(root, 'dist/f/foundation/index.html')),
		'dist/f/foundation/index.html is missing - run `npm run build` first');
	const html = readFileSync(join(root, 'dist/f/foundation/index.html'), 'utf8');
	const irisCards = [...html.matchAll(/data-cm-swatch-iris="([^"]*)"/g)].map((m) => m[1]);
	assert(irisCards.length > 0, 'the built page has no iris swatch strings');
	const tokens = read('src/styles/styles/iris.tokens.css');
	const dark = /\[data-cm-theme='dark'\][\s\S]*?--bg:\s*(#[0-9a-f]{6})/i.exec(tokens);
	assert(dark, 'iris.tokens.css has no dark --bg');
	const card = irisCards.find((v) => v.startsWith(dark[1] + ' ·'));
	assert(card && card.includes(dark[1]),
		`the iris card does not show iris's own ${dark[1]}: ${card}`);
});

check('the swatch specimen is one card per token, with a per-style swap', () => {
	assert(/data-cm-swatch-void=\{s\.voidVals\}/.test(familyMarkup)
		&& /data-cm-swatch-void=\{s\.voidRole\}/.test(familyMarkup),
		'the card must bake void\'s values and role as the default text');
	assert(/data-cm-swatch-iris=\{s\.irisVals\}/.test(familyMarkup)
		&& /data-cm-swatch-iris=\{s\.irisRole\}/.test(familyMarkup),
		'the card must bake iris\'s values and role for the swap');
	assert(/addEventListener\('cm:style', paintSwatches\)/.test(family),
		'the specimen must re-swap on the cm:style event');
	assert(!/swatchesByStyle/.test(family),
		'the two-card-per-style markup is back; void must keep its own cards');
});

/* ---------------- the copy is style-neutral where it counts ---------------- */
check('the foundation copy names every offered style', () => {
	// "Greyscale only" is void's claim, not the library's: the page offers
	// iris, whose whole point is a violet palette with status hues. The
	// count word is derived from the declared list, not restated: "Two
	// styles" was true until a third was declared, and a restated
	// expectation would have failed the page for doing exactly that.
	const list = declaredStyles(familyMarkup, 'the showcase');
	const counts = { 2: 'Two', 3: 'Three', 4: 'Four' };
	const word = counts[list.length];
	assert(word, `no count word wired for ${list.length} styles — extend the map`);
	const f = family.slice(family.indexOf('id="foundation"'), family.indexOf('id="buttons"'));
	assert(new RegExp(`${word} styles, one vocabulary`).test(f),
		`the colour specimen must say the system has ${word.toLowerCase()} styles`);
	assert(!/Greyscale only\. There is no chroma anywhere/.test(f),
		'the colour specimen still claims the whole library is greyscale');
});

/* ---------------- Head.astro's stylesDir ---------------- */
// The source shape and the resolved hrefs are tests/styles/components.mjs's,
// asserted there on BUILT html for both the default and the flat layout.
// The half that belongs here is the showcase's own wiring: it offers both
// styles, and it must NOT pass stylesDir - the repo layout is the default,
// and a showcase that passed it would stop exercising that default.
check('the showcase relies on the default stylesDir', () => {
	// Derived like the declarations above: the list Head gets must be the
	// declared list (a literal `styles={['void', 'iris']}` here is the
	// restatement this harness exists to remove).
	const want = declaredStyles(familyMarkup, 'the showcase').join(',');
	const got = headerStyleList(familyMarkup, 'the showcase').join(',');
	assert(got === want, `the showcase must offer the declared list (${want}) to Head.astro, got ${got}`);
	assert(!/stylesDir=/.test(familyMarkup),
		'the showcase passes stylesDir; the repo layout is the default and must stay exercised');
});

/* ---------------- result ---------------- */
globalThis.__cmStyleResults = { passed, failed: failures.length };
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
	for (const [n, m] of failures) console.error(`  FAIL ${n}: ${m}`);
	process.exitCode = 1;
}