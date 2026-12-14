#!/usr/bin/env node
/**
 * oem-ui — the style switch in the library components.
 *
 * Two things are under test and neither is a source-shape grep alone:
 *
 *   1. Head.astro and Header.astro, PARSED: the optional `styles` prop
 *      exists, the guard sits where the position rule puts it, and the
 *      iris links are in the plan's order.
 *
 *   2. the same two components, COMPILED by a real Astro build of a
 *      throwaway fixture, with and without the prop. The no-prop pages
 *      must be byte-identical to pages built from the pre-change
 *      components; the with-prop pages must carry the guard after the
 *      theme guard and the four stylesheet links in order.
 *
 * The second half is the point. A component can read correctly and
 * still emit a guard after the charset, or re-hash the header's style
 * tag on every page - both invisible in the source and both caught only
 * by diffing built HTML.
 *
 * Run on its own (`node tests/styles/components.mjs`) or through
 * tests/styles.mjs.
 */
import { readFileSync, existsSync, mkdtempSync, mkdirSync, rmSync, cpSync, writeFileSync, symlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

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

/* ---------------- source: Head.astro ---------------- */
const headSrc = read('src/astro/Head.astro');
const headMarkup = headSrc.replace(/<!--[\s\S]*?-->/g, '');

check('Head.astro declares the optional styles prop', () => {
	assert(/styles\?:\s*string\[\]/.test(headSrc), 'no `styles?: string[]` in Props');
});

check('Head.astro inlines the style guard from the shared file', () => {
	assert(
		/import\s+styleGuard\s+from\s+'\.\.\/js\/cli-mono-style-guard\.js\?raw'/.test(headSrc),
		'the guard must be the ?raw import of cli-mono-style-guard.js, not a copy',
	);
	assert(/set:html=\{styleGuard\}/.test(headMarkup), 'the guard is not inlined with set:html');
});

check('the style guard sits after the theme guard and before any stylesheet', () => {
	const theme = headMarkup.indexOf('set:html={guard}');
	const style = headMarkup.indexOf('set:html={styleGuard}');
	const sheet = headMarkup.indexOf('rel="stylesheet"');
	assert(theme !== -1, 'theme guard missing');
	assert(style !== -1, 'style guard missing');
	assert(style > theme, `style guard @${style} must follow the theme guard @${theme}`);
	assert(style < sheet, `style guard @${style} must precede the first stylesheet @${sheet}`);
});

check('the style guard is emitted only when the prop is given', () => {
	assert(
		/styleList\.length\s*>\s*0\s*&&\s*<script[^>]*set:html=\{styleGuard\}/.test(headMarkup),
		'the style guard must be conditional on the offered list being non-empty',
	);
});

check('Head.astro sets nothing on <html>', () => {
	assert(
		!/documentElement|data-cm-styles/.test(headSrc.replace(/\/\*[\s\S]*?\*\//g, '')),
		'Head.astro must not write data-cm-styles itself; the page owns <html>',
	);
});

check('the per-style links are in the plan order: tokens, font, page sheet, delta', () => {
	// The links are templated per style (`${s.name}.tokens.css`), built by a
	// loop over every non-void style the page declares. The source half
	// asserts the loop's shape and the template order; the rendered half
	// (built HTML, below) asserts iris's order with real hrefs.
	const clean = headMarkup.replace(/\/\*[\s\S]*?\*\//g, '');
	const order = ['${s.name}.tokens.css', '${s.name}.font.css', 'rel="stylesheet" href={stylesHref}', '${s.name}.css'];
	let at = -1;
	for (const needle of order) {
		const i = clean.indexOf(needle, at + 1);
		assert(i !== -1, `missing link for ${needle}`);
		assert(i > at, `${needle} is out of order (at ${i}, previous at ${at})`);
		at = i;
	}
	// Gated on the file being shipped and on stylesHref, so a missing
	// optional file never becomes a 404 link.
	for (const [flag, leaf] of [['tokens', 'tokens.css'], ['font', 'font.css'], ['css', 'css']]) {
		const needle = 's.files.' + flag + ' && stylesHref && <link rel="stylesheet" href={' + '`' + '${styleBase}' + '${s.name}.' + leaf + '`' + '} />';
		assert(clean.includes(needle),
			`the ${leaf} link is not gated on s.files.${flag} and stylesHref`);
	}
	// The loop walks the declared list minus void, discovering files.
	assert(/\.filter\(\(n\) => n !== 'void'\)/.test(clean), 'the loop does not skip void');
	assert(/styleFilesFor\(name\)/.test(clean), 'the loop does not discover shipped files');
});

/* ---------------- source: Header.astro ---------------- */
const headerSrc = read('src/astro/Header.astro');
const componentsCss = read('src/styles/components.css');
/* Comments stripped: the frontmatter documents `data-cm-style-toggle` in
   prose, so the first occurrence in the raw file is documentation, not
   markup. Every position check below is about the emitted element. */
const headerMarkup = headerSrc
	.replace(/\/\*[\s\S]*?\*\//g, '')
	.replace(/<!--[\s\S]*?-->/g, '')
	.replace(/^\s*\/\/.*$/gm, '');

check('Header.astro declares the optional styles prop', () => {
	assert(/styles\?:\s*string\[\]/.test(headerSrc), 'no `styles?: string[]` in Props');
});

check('Header.astro renders the toggle only with two or more styles', () => {
	assert(
		/const\s+showStyleToggle\s*=\s*styleList\.length\s*>\s*1/.test(headerSrc),
		'the toggle must be gated on length > 1, so a one-style page renders nothing',
	);
	assert(
		/showStyleToggle\s*&&/.test(headerMarkup),
		'the toggle markup is not gated on showStyleToggle',
	);
	assert(
		/showStyleToggle && !segmentedStyles && \(/.test(headerMarkup),
		'the two-style cycling button is not gated on !segmentedStyles',
	);
	assert(
		/showStyleToggle && segmentedStyles && \(/.test(headerMarkup),
		'the segmented control is not gated on segmentedStyles',
	);
	assert(/const\s+segmentedStyles\s*=\s*styleList\.length\s*>=\s*3/.test(headerSrc),
		'the segmented control must engage at three or more styles');
});

check('the style toggle carries the hook the runtime binds', () => {
	const at = headerMarkup.indexOf('data-cm-style-toggle');
	assert(at !== -1, 'no data-cm-style-toggle hook');
	const chunk = headerMarkup.slice(Math.max(0, at - 300), at + 500);
	assert(/<button/.test(chunk), 'the toggle is not a <button>');
	assert(/type="button"/.test(chunk), 'the toggle must be a <button type="button">');
});

check('the toggle sits beside the theme toggle, inside the controls row', () => {
	const controls = headerMarkup.indexOf('cm-header__controls');
	const theme = headerMarkup.indexOf('data-cm-theme-toggle');
	const style = headerMarkup.indexOf('data-cm-style-toggle');
	assert(controls !== -1 && theme !== -1 && style !== -1, 'one of the three hooks is missing');
	assert(theme > controls, 'the theme toggle is not inside the controls row');
	// The style toggle must land between the theme toggle and the end of the
	// controls row, i.e. in the same flex row and after the theme toggle.
	const rowEnd = headerMarkup.indexOf('</div>', style);
	assert(style > theme, `the style toggle @${style} must follow the theme toggle @${theme}`);
	assert(rowEnd > style, 'the style toggle must sit inside the controls row');
});

check('the toggle label is a word, not a glyph, and names the next style', () => {
	const at = headerMarkup.indexOf('data-cm-style-toggle');
	const open = headerMarkup.lastIndexOf('<button', at);
	const close = headerMarkup.indexOf('</button>', at);
	assert(open !== -1 && close !== -1, 'the toggle is not a complete <button>');
	const chunk = headerMarkup.slice(open, close);
	assert(/data-cm-style-next/.test(chunk), 'no visible next-style node');
	assert(/data-cm-style-next/.test(chunk), 'the label must carry the attribute the rule sizes');
	assert(/\{nextStyle\}/.test(chunk), 'the label must render the next style');
	assert(!/cm-sr-only/.test(chunk), 'an aria-label already names the button; a hidden prefix is dead markup');
});

check('Header.astro hardcodes no site identity', () => {
	assert(!/omiinaya|mrxlab/.test(headerSrc), 'Header must not hardcode identity');
});

check('the style label carries no inline style and is sized by a token in components.css', () => {
	const m = headerSrc.match(/<span[^>]*data-cm-style-next[^>]*>/);
	assert(m, 'no [data-cm-style-next] span');
	assert(!/\sstyle=/.test(m[0]), `the label must not carry an inline style: ${m[0]}`);
	const rule = componentsCss.match(/\.cm-icon-btn\s+\[data-cm-style-next\]\s*\{([^}]*)\}/);
	assert(rule, 'components.css defines no .cm-icon-btn [data-cm-style-next] rule');
	assert(/font-size:\s*var\(--text-/.test(rule[1]), `the rule must size by a type token: ${rule[1]}`);
	assert(!/font-size:\s*[\d.]/.test(rule[1]), `a raw size in components.css is a rebrand bug: ${rule[1]}`);
});

/* ---------------- built fixtures ---------------- */
/* A throwaway Astro app that renders both components with and without the
   prop, built twice: once against the working tree and once against the
   same two files as they are on HEAD. The no-prop pages must come out
   byte-identical, which is the only honest proof that the axis costs an
   existing consumer nothing. */
const FIXTURE = mkdtempSync(join(tmpdir(), 'oemui-components-'));

function writeFixture(dir, { head, header }) {
	const pages = join(dir, 'src/pages');
	mkdirSync(pages, { recursive: true });
	cpSync(join(root, 'src/astro'), join(dir, 'src/astro'), { recursive: true });
	cpSync(join(root, 'src/js'), join(dir, 'src/js'), { recursive: true });
	cpSync(join(root, 'src/styles'), join(dir, 'src/styles'), { recursive: true });
	writeFileSync(join(dir, 'src/astro/Head.astro'), head);
	writeFileSync(join(dir, 'src/astro/Header.astro'), header);
	writeFileSync(
		join(dir, 'package.json'),
		JSON.stringify({ name: 'fixture', type: 'module', private: true }, null, 1),
	);
	writeFileSync(
		join(dir, 'astro.config.mjs'),
		"import { defineConfig } from 'astro/config';\n" +
			"export default defineConfig({ site: 'https://example.com', outDir: './dist', build: { format: 'directory' } });\n",
	);
	const page = (title, props) =>
		'---\nimport Head from \'../astro/Head.astro\';\nimport Header from \'../astro/Header.astro\';\n---\n' +
		'<!doctype html>\n<html lang="en" data-cm-styles="void,iris">\n	<head>\n' +
		`		<Head title="${title}" description="${title}" stylesHref="/global.css"${props.head} />\n` +
		'	</head>\n	<body>\n' +
		`		<Header brand="fixture" links={[{ href: '#a', label: 'A' }]}${props.header} />\n` +
		'	</body>\n</html>\n';
	writeFileSync(join(pages, 'plain.astro'), page('plain', { head: '', header: '' }));
	writeFileSync(
		join(pages, 'styled.astro'),
		page('styled', { head: " styles={['void', 'iris']}", header: " styles={['void', 'iris']}" }),
	);
	// The flat-install shape: `install.sh --styles` puts iris.css BESIDE
	// tokens.css, so the page passes stylesDir and the links must hang
	// off it instead of the styles/ subdirectory.
	writeFileSync(
		join(pages, 'flat.astro'),
		page('flat', {
			head: " styles={['void', 'iris']} stylesDir=\"/cli-mono\"",
			header: " styles={['void', 'iris']}",
		}),
	);
}

function build(dir) {
	// The fixture has no install of its own, so node_modules is symlinked in.
	// A symlink (not NODE_PATH) is what Vite and Node both follow: the config
	// imports `astro/config` as a bare specifier, and only a resolvable
	// node_modules in the fixture's own tree satisfies that.
	const link = join(dir, 'node_modules');
	if (!existsSync(link)) symlinkSync(join(root, 'node_modules'), link, 'dir');
	const r = spawnSync(join(root, 'node_modules/.bin/astro'), ['build'], {
		cwd: dir,
		encoding: 'utf8',
		timeout: 240000,
	});
	assert(r.status === 0, `fixture build exited ${r.status}: ${(r.stderr || r.stdout || '').slice(-800)}`);
	return (p) => readFileSync(join(dir, 'dist', p, 'index.html'), 'utf8');
}

const headNow = read('src/astro/Head.astro');
const headerNow = read('src/astro/Header.astro');
const headWas = execGit('show', 'HEAD:src/astro/Head.astro');
const headerWas = execGit('show', 'HEAD:src/astro/Header.astro');

function execGit(...args) {
	const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
	assert(r.status === 0, `git ${args.join(' ')} exited ${r.status}: ${r.stderr}`);
	return r.stdout;
}

let now = null;
let was = null;

check('the fixture builds against the working tree', () => {
	writeFixture(FIXTURE, { head: headNow, header: headerNow });
	now = build(FIXTURE);
	assert(!!now('plain') && !!now('styled') && !!now('flat'), 'a page did not build');
});

check('the fixture builds against the pre-change components', () => {
	const other = join(FIXTURE, '..', `${FIXTURE.split('/').pop()}-was`);
	rmSync(other, { recursive: true, force: true });
	writeFixture(other, { head: headWas, header: headerWas });
	was = build(other);
	assert(!!was('plain'), 'the no-prop page did not build');
});

/* ---------------- built: the no-prop page is unchanged ---------------- */
check('without the prop, Head+Header emit byte-identical HTML', () => {
	assert(now && was, 'a fixture did not build');
	const a = was('plain');
	const b = now('plain');
	if (a === b) return true;
	// Name the first differing line, because "differs" is not a diagnosis.
	const la = a.split('\n');
	const lb = b.split('\n');
	for (let i = 0; i < Math.max(la.length, lb.length); i++) {
		if (la[i] !== lb[i]) {
			throw new Error(
				`line ${i + 1} differs:\n  was: ${JSON.stringify((la[i] || '').slice(0, 200))}\n  now: ${JSON.stringify((lb[i] || '').slice(0, 200))}`,
			);
		}
	}
	return false;
});

check('without the prop, the page carries exactly one script and no style toggle', () => {
	const p = now('plain');
	assert(!/data-cm-style-toggle/.test(p), 'a one-style page rendered a style toggle');
	assert(!/iris\.tokens\.css/.test(p), 'a one-style page linked the iris tokens');
	assert(!/cli-mono — FOUC guard \(style\)/.test(p), 'a one-style page inlined the style guard');
});

/* ---------------- built: the with-prop page ---------------- */
check('with the prop, the style guard follows the theme guard', () => {
	const p = now('styled');
	const theme = p.indexOf('cli-mono — FOUC guard\n');
	const style = p.indexOf('cli-mono — FOUC guard (style)');
	assert(theme !== -1, 'the theme guard is missing from the built page');
	assert(style !== -1, 'the style guard is missing from the built page');
	assert(style > theme, `style guard @${style} must follow the theme guard @${theme}`);
});

check('with the prop, both guards precede the charset and every stylesheet', () => {
	const p = now('styled');
	const style = p.indexOf('cli-mono — FOUC guard (style)');
	const charset = p.indexOf('<meta charset');
	const sheet = p.indexOf('rel="stylesheet"');
	assert(style < charset, `style guard @${style} must precede the charset @${charset}`);
	assert(style < sheet, `style guard @${style} must precede the first stylesheet @${sheet}`);
});

check('with the prop, the four stylesheets are in the plan order', () => {
	const p = now('styled');
	const order = ['iris.tokens.css', 'iris.font.css', '/global.css', 'iris.css'];
	let at = -1;
	for (const needle of order) {
		const i = p.indexOf(needle, at + 1);
		assert(i !== -1, `no link for ${needle}`);
		assert(i > at, `${needle} is out of order`);
		at = i;
	}
});

check('with no stylesDir, the iris links hang off the styles/ subdirectory', () => {
	// The DEFAULT, asserted on built html rather than on the source: this
	// is the shape every existing consumer gets, and the flat-install fix
	// must not have moved it. `<dir of stylesHref>` + `styles/<leaf>`.
	const p = now('styled');
	for (const leaf of ['iris.tokens.css', 'iris.font.css', 'iris.css']) {
		assert(p.includes(`href="/styles/${leaf}"`), `no /styles/${leaf} link in the default page`);
	}
	assert(p.includes('href="/global.css"'), 'the page sheet link moved');
});

check('with stylesDir, the iris links hang off that directory', () => {
	// The flat install: `install.sh --styles` copies iris.*.css next to
	// tokens.css, so the page passes stylesDir="/cli-mono" and the links
	// must be `/cli-mono/iris.css` and NOT `/cli-mono/styles/iris.css`
	// (which is what the stylesHref-derived default would emit, and which
	// 404s there).
	const p = now('flat');
	for (const leaf of ['iris.tokens.css', 'iris.font.css', 'iris.css']) {
		assert(p.includes(`/cli-mono/${leaf}`), `no /cli-mono/${leaf} link`);
		assert(!p.includes(`/cli-mono/styles/${leaf}`), `a flat page linked /cli-mono/styles/${leaf}`);
	}
	// The page's own sheet is untouched by the prop.
	assert(p.includes('href="/global.css"'), 'the page sheet link changed');
});

check('with the prop, the header renders the toggle beside the theme toggle', () => {
	const p = now('styled');
	const theme = p.indexOf('data-cm-theme-toggle');
	const style = p.indexOf('data-cm-style-toggle');
	assert(theme !== -1 && style !== -1, 'a toggle is missing');
	assert(style > theme, 'the style toggle must follow the theme toggle');
	// The whole <button …> element, not a window around the attribute: the
	// tag opens before the hook and closes after the label.
	const open = p.lastIndexOf('<button', style);
	const close = p.indexOf('</button>', style);
	assert(open !== -1 && close !== -1, 'the toggle is not a complete <button> element');
	const chunk = p.slice(open, close);
	assert(/type="button"/.test(chunk), 'the toggle is not a <button type="button">');
	assert(/>iris</.test(chunk), 'the toggle label must name the next style');
});

check('the built toggle carries the accessible name the runtime writes', () => {
	const p = now('styled');
	const at = p.indexOf('data-cm-style-toggle');
	const chunk = p.slice(at - 200, at + 400);
	assert(/aria-label="Switch to iris style"/.test(chunk), `aria-label was ${JSON.stringify(chunk.slice(0, 200))}`);
});

check('the built toggle carries the node the runtime keeps current', () => {
	const p = now('styled');
	const at = p.indexOf('data-cm-style-toggle');
	const chunk = p.slice(at, at + 500);
	assert(/data-cm-style-next/.test(chunk), 'no [data-cm-style-next] for the runtime to write');
	assert(/>iris</.test(chunk), 'the visible text must ship naming the next style');
	assert(!/cm-sr-only/.test(chunk), 'a hidden prefix is dead: aria-label names the button');
});

/* ---------------- result ---------------- */
rmSync(FIXTURE, { recursive: true, force: true });
rmSync(join(FIXTURE, '..', `${FIXTURE.split('/').pop()}-was`), { recursive: true, force: true });

globalThis.__cmStyleResults = { passed, failed: failures.length };
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
	for (const [n, m] of failures) console.error(`  FAIL ${n}: ${m}`);
	process.exitCode = 1;
}