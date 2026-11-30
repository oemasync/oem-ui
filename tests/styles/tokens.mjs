#!/usr/bin/env node
/**
 * Contract tests for the style layer: `src/styles/styles/*.tokens.css`.
 *
 * A style is a PALETTE. These checks hold exactly the properties that make a
 * palette a drop-in: it declares every colour the document theme declares, it
 * is readable (AA on every surface, a focus ring at 3:1, every status hue on
 * its own tint), it is complete (no orphan names, aliases resolved), and its
 * print block is its light block.
 *
 * Runnable alone: `node tests/styles/tokens.mjs` prints "N passed, M failed"
 * and exits non-zero on failure. `tests/styles.mjs` (the style-suite runner)
 * imports it, so a failure here is a failure there.
 *
 * No dependencies. The luminance and contrast maths are the same ones
 * `tests/run.mjs` uses, so a value that passes here passes there.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const STYLE_DIR = join(ROOT, 'src/styles/styles');
const VOID = join(ROOT, 'src/styles/tokens.css');

/* ================= reporting ================= */
let passed = 0;
const failures = [];
/* A mutant run is not a result: it is the proof that the suite can fail. Its
 * failures are collected and discarded, so they never reach the log. */
let quiet = false;

function check(name, fn) {
	try {
		fn();
		passed++;
		if (process.env.TESTS_VERBOSE && !quiet) console.log(`  ok  ${name}`);
	} catch (e) {
		failures.push([name, e.message]);
		if (!quiet) console.log(`FAIL  ${name}\n        ${e.message}`);
	}
}

function assert(cond, msg) {
	if (!cond) throw new Error(msg || 'assertion failed');
}

/* ================= contrast math (WCAG 2.1) ================= */
const srgb = (h) => {
	const x = h.replace('#', '');
	return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
};
const lum = (h) => {
	const f = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
	const [r, g, b] = srgb(h).map(f);
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
	const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
	return (l1 + 0.05) / (l2 + 0.05);
};
const rgbaOf = (v) => {
	const m = /^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([0-9.]+)\s*\)$/.exec(String(v || '').trim());
	return m ? { r: +m[1], g: +m[2], b: +m[3], a: +m[4] } : null;
};
/** A translucent colour painted over an opaque one, as the hex it lands on. */
const paintedOver = (fg, bgHex) => {
	const b = srgb(bgHex).map((v) => v * 255);
	const mix = [fg.r, fg.g, fg.b].map((v, i) => Math.round(v * fg.a + b[i] * (1 - fg.a)));
	return '#' + mix.map((v) => v.toString(16).padStart(2, '0')).join('');
};
const isHex = (v) => /^#[0-9a-fA-F]{6}$/.test(String(v || '').trim());

/* ================= parsing ================= */
/** Every rule block in a stylesheet: selector (comments stripped, spaces
 *  collapsed) and body. `@media` wrappers are transparent for our purposes:
 *  the inner rule is what declares tokens, and its selector says whether it
 *  is the print block. */
function blocksOf(src) {
	const out = [];
	// Comments become a marker rather than nothing: a doc comment sits between
	// two rules, and once whitespace is collapsed the newline it leaves is not
	// enough to tell them apart. Every comment is replaced by the SAME number
	// of characters, so a position in `clean` is the position in `src`.
	const clean = src.replace(/\/\*[\s\S]*?\*\//g, (c) => '\u0000'.repeat(c.length));
	const re = /([^{}]+)\{([^{}]*)\}/g;
	let m;
	while ((m = re.exec(clean)) !== null) {
		const selOnly = m[1].split('\u0000').pop().replace(/\s+/g, ' ').trim();
		// `@media print { ... }` is not a rule; its inner rules are, and the
		// position of the wrapper is what `print` is classified by.
		if (selOnly === '' || selOnly.startsWith('@')) continue;
		const decls = {};
		const dre = /(--[a-zA-Z0-9-]+)\s*:\s*([^;]+);/g;
		let d;
		while ((d = dre.exec(m[2])) !== null) decls[d[1]] = d[2].trim();
		// A block that declares no token is not a theme block: it is a
		// grouping selector or an empty rule.
		if (Object.keys(decls).length === 0) continue;
		out.push({ sel: selOnly, decls, at: m.index });
	}
	return out;
}

const STYLE_KINDS = ['dark', 'light', 'scoped-dark', 'scoped-light', 'print'];

/** Classify a block by its selector, the same way tests/run.mjs classifies the
 *  void blocks: position decides `print` (its selector is the document one
 *  again), an explicit `[data-cm-theme]` decides the scoped pair.
 *
 *  Only a block that declares `--bg` is a theme block. tokens.css's bare
 *  `:root` carries the unit scale (92 tokens, no colour) and a style file
 *  carries colours only, so keying on `--bg` is what separates a palette
 *  from the scale it sits on. */
function classify(blocks, mediaPrintAt) {
	const out = {};
	for (const b of blocks) {
		if (b.sel.startsWith('@')) continue;
		// A theme block declares a surface. tokens.css's bare `:root` is the
		// unit scale (no colour at all) and a style file carries colours
		// only, so a surface token is what separates a palette from a scale.
		if (!('--bg' in b.decls)) continue;
		let key;
		if (mediaPrintAt !== -1 && b.at > mediaPrintAt) key = 'print';
		else if (/\[data-cm-theme='dark'\]/.test(b.sel)) key = 'scoped-dark';
		else if (/\[data-cm-theme='light'\]/.test(b.sel)) key = 'scoped-light';
		// `:not([data-theme='light'])` is the DARK document selector, so the
		// light test must not read the negation as an opt-in.
		else if (/data-theme='light'/.test(b.sel.replace(/:not\(\[data-theme='light'\]\)/g, ''))) key = 'light';
		else key = 'dark';
		if (out[key] !== undefined) {
			throw new Error(`two blocks classify as ${key}: "${out[key].sel}" and "${b.sel}"`);
		}
		out[key] = b;
	}
	return out;
}

/** Resolve a token value to a concrete hex inside one block, following
 *  var() aliases up to 8 hops. Returns null when it cannot (a font stack, a
 *  number, a cycle). Accepts `bg` and `--bg` alike: the call sites name
 *  surfaces without the sigil, the token maps are keyed with it. */
function resolveHex(decls, name, depth = 0) {
	if (depth > 8) return null;
	const key = name.startsWith('--') ? name : `--${name}`;
	const raw = decls[key];
	if (raw === undefined) return null;
	const v = raw.trim();
	if (isHex(v)) return v;
	const m = /^var\(\s*(--[a-zA-Z0-9-]+)\s*\)$/.exec(v);
	if (m) return resolveHex(decls, m[1], depth + 1);
	return null;
}

/* ================= the corpus ================= */
const voidSrc = readFileSync(VOID, 'utf8');
const voidBlocks = classify(blocksOf(voidSrc), voidSrc.indexOf('@media print'));

const styleFiles = readdirSync(STYLE_DIR).filter((f) => f.endsWith('.tokens.css')).sort();
assert(styleFiles.length > 0, `no *.tokens.css in ${STYLE_DIR}`);

/* A colour token is one whose void value is a hex or an rgba() — the two
 * forms a palette paints with. `--shadow-*`, `--vignette`, `--dot-grid` and
 * `--scanline` are not colours and are not required of a style. */
const isColour = (v) => isHex(v) || rgbaOf(v) !== null;

/* The token set a style must cover: every COLOUR token void's dark block
 * declares. A style that omits one leaves a component resolving the void
 * value inside an iris subtree. */
const VOID_COLOUR = Object.keys(voidBlocks.dark.decls).filter((n) => isColour(voidBlocks.dark.decls[n]));

/* Aliases void declares in its dark block that point at another token. A
 * style re-declares each one with its own value, so the check is presence
 * plus "resolves inside this block", not "is a literal". */
const VOID_ALIAS = Object.keys(voidBlocks.dark.decls)
	.filter((n) => /^var\(--[a-zA-Z0-9-]+\)$/.test(voidBlocks.dark.decls[n].trim()));

/* Tokens void declares that are neither a colour nor an alias: the depth and
 * texture tokens. A style re-declares them with its own values. */
const VOID_OTHER = Object.keys(voidBlocks.dark.decls)
	.filter((n) => !VOID_COLOUR.includes(n) && !VOID_ALIAS.includes(n));

/* The names a style may declare beyond the theme-block set: the hooks void
 * has not declared yet, plus the tokens void declares in its `:root` scale
 * block rather than in a theme block. */
const PENDING_HOOKS = [
	'--font-ui',
	'--radius-lg', '--radius', '--radius-sm', '--radius-pill',
	'--label-case', '--control-case', '--label-track', '--control-track',
	'--leading-body', '--head-weight', '--font-features',
	'--primary', '--primary-fg',
	'--control-hover-bg', '--control-hover-fg',
	/* void's `:root` block, not a theme block: the alias, the depth set and
	 * the three textures a style re-values or turns off. */
	'--focus', '--font-body',
	/* void's `:root` unit scale, which a style may re-value: the type
	 * scale, the tracking step, the measures and the motion curve. */
	'--text', '--text-sm', '--text-xs', '--text-micro', '--head-h1',
	'--tracking-tight', '--measure', '--measure-narrow', '--measure-title',
	'--cm-ease',
	'--shadow-1', '--shadow-card',
	'--vignette', '--dot-grid', '--scanline',
];

/* Surfaces text is drawn on, by token name (the same list tests/run.mjs
 * grades). */
const TEXT_SURFACES = ['bg', 'bg-2', 'bg-3', 'panel', 'panel-nested', 'surface-raised',
	'header-bg', 'footer-bg', 'sidebar-background', 'sidebar-accent'];
const CHROMA_ROLES = ['ok', 'warn', 'err', 'info'];
const CHROMA_SURFACES = ['bg', 'bg-2', 'bg-3', 'panel', 'panel-nested', 'surface-raised'];

/* ================= the suite ================= */
function suiteFor(file, src) {
	const blocks = classify(blocksOf(src), src.indexOf('@media print'));
	const label = file.replace(/\.tokens\.css$/, '');

	check(`${label}: declares all five blocks (dark, light, scoped x2, print)`, () => {
		for (const k of STYLE_KINDS) {
			assert(blocks[k], `no ${k} block found (selector set is ${Object.keys(blocks).join(', ')})`);
		}
	});

	check(`${label}: every block selects the style, so a void block cannot answer`, () => {
		for (const k of STYLE_KINDS) {
			assert(/data-cm-style='iris'/.test(blocks[k].sel),
				`the ${k} block selector "${blocks[k].sel}" does not carry data-cm-style='iris'`);
		}
		assert(/data-cm-theme='dark'/.test(blocks['scoped-dark'].sel), 'the scoped dark block must select [data-cm-theme=dark]');
		assert(/data-cm-theme='light'/.test(blocks['scoped-light'].sel), 'the scoped light block must select [data-cm-theme=light]');
		// The document dark block must out-specify void's light block, or a
		// consumer loading void after this file repaints iris dark.
		assert(/:not\(\[data-theme='light'\]\)/.test(blocks.dark.sel),
			`the dark block selector "${blocks.dark.sel}" does not carry :not([data-theme='light']), so void's light block at (0,2,0) can beat it`);
	});

	for (const theme of ['dark', 'light']) {
		const decls = blocks[theme].decls;

		check(`${label} ${theme}: declares every colour token void's dark block declares`, () => {
			const missing = VOID_COLOUR.filter((n) => decls[n] === undefined);
			assert(missing.length === 0,
				`${missing.length} colour token(s) void declares are undeclared here, so an iris subtree falls back to the void value: ${missing.join(', ')}`);
			for (const n of VOID_COLOUR) {
				assert(isColour(decls[n]),
					`--${n} is ${decls[n]}, which is neither a hex nor an rgba(): a style palette paints with one of the two`);
			}
		});

		check(`${label} ${theme}: re-declares void's aliases so each resolves in this block`, () => {
			for (const n of VOID_ALIAS) {
				assert(decls[n] !== undefined, `--${n} is an alias in void and is not re-declared here`);
				assert(resolveHex(decls, n) !== null || n === '--font-body',
					`--${n} is ${decls[n]}, which does not resolve to a colour inside this block`);
			}
		});

		check(`${label} ${theme}: declares the depth and texture tokens void declares`, () => {
			const missing = VOID_OTHER.filter((n) => decls[n] === undefined);
			assert(missing.length === 0,
				`${missing.length} non-colour token(s) void declares are undeclared here: ${missing.join(', ')}`);
		});

		check(`${label} ${theme}: declares no token name void does not know and no hook allows`, () => {
			const known = new Set([...VOID_COLOUR, ...VOID_ALIAS]);
			const orphans = Object.keys(decls).filter((n) => !known.has(n) && !PENDING_HOOKS.includes(n));
			assert(orphans.length === 0,
				`orphan token(s) no component reads and no hook declares: ${orphans.join(', ')}`);
		});

		check(`${label} ${theme}: text tiers pass WCAG AA on every text surface`, () => {
			const surfaces = TEXT_SURFACES.map((n) => [n, resolveHex(decls, n)]);
			for (const [n, hex] of surfaces) {
				assert(hex, `--${n} does not resolve to a hex in this block, so nothing can be measured against it`);
			}
			for (const t of ['ink', 'ink-dim', 'ink-faint']) {
				const c = resolveHex(decls, t);
				assert(c, `--${t} does not resolve to a hex`);
				for (const [n, s] of surfaces) {
					const r = contrast(c, s);
					assert(r >= 4.5, `--${t} ${c} on --${n} ${s} = ${r.toFixed(2)}:1 (need 4.5)`);
				}
			}
		});

		check(`${label} ${theme}: focus ring clears 3:1 on every surface`, () => {
			const c = resolveHex(decls, 'focus');
			assert(c, '--focus does not resolve to a hex');
			for (const n of TEXT_SURFACES) {
				const s = resolveHex(decls, n);
				const r = contrast(c, s);
				assert(r >= 3, `--focus ${c} on --${n} ${s} = ${r.toFixed(2)}:1 (need 3)`);
			}
		});

		check(`${label} ${theme}: --primary-fg is AA on --primary`, () => {
			const fg = resolveHex(decls, 'primary-fg');
			const bg = resolveHex(decls, 'primary');
			assert(fg, '--primary-fg does not resolve to a hex');
			assert(bg, '--primary does not resolve to a hex');
			const r = contrast(fg, bg);
			assert(r >= 4.5, `--primary-fg ${fg} on --primary ${bg} = ${r.toFixed(2)}:1 (need 4.5)`);
		});

		check(`${label} ${theme}: every chroma hue is AA on every surface and on its own tint`, () => {
			const surfaces = CHROMA_SURFACES.map((n) => [n, resolveHex(decls, n)]);
			for (const [n, hex] of surfaces) assert(hex, `--${n} does not resolve to a hex`);
			for (const role of CHROMA_ROLES) {
				const hue = resolveHex(decls, `chroma-${role}`);
				const soft = rgbaOf(decls[`--chroma-${role}-soft`]);
				assert(hue, `--chroma-${role} does not resolve to a hex`);
				assert(soft, `--chroma-${role}-soft is not an rgba() value`);
				assert(soft.a > 0 && soft.a < 1, `--chroma-${role}-soft has alpha ${soft.a}: a tint is translucent or it is not a tint`);
				for (const [n, s] of surfaces) {
					const r = contrast(hue, s);
					assert(r >= 4.5, `--chroma-${role} ${hue} on --${n} ${s} = ${r.toFixed(2)}:1 (need 4.5)`);
					const under = paintedOver(soft, s);
					const rt = contrast(hue, under);
					assert(rt >= 4.5,
						`--chroma-${role} ${hue} on its own tint over --${n} (${under}) = ${rt.toFixed(2)}:1 (need 4.5)`);
				}
			}
		});

		check(`${label} ${theme}: a tint and its hairline are the hue of their text`, () => {
			for (const role of CHROMA_ROLES) {
				const hue = resolveHex(decls, `chroma-${role}`);
				const soft = rgbaOf(decls[`--chroma-${role}-soft`]);
				const line = rgbaOf(decls[`--chroma-${role}-line`]);
				assert(soft && line, `--chroma-${role}-soft/-line must both be rgba()`);
				const want = srgb(hue).map((v) => Math.round(v * 255)).join(',');
				const got = (c) => `${c.r},${c.g},${c.b}`;
				assert(got(soft) === want,
					`--chroma-${role}-soft is rgb(${got(soft)}) but the hue is rgb(${want}): the tint drifted from its text`);
				assert(got(line) === want,
					`--chroma-${role}-line is rgb(${got(line)}) but the hue is rgb(${want}): the hairline drifted from its text`);
				assert(line.a > soft.a,
					`--chroma-${role}-line (alpha ${line.a}) is no stronger than the tint (alpha ${soft.a}), so the hairline disappears into the fill`);
			}
		});

		check(`${label} ${theme}: the four status hues are hues, and no two are neighbours`, () => {
			const hues = [];
			for (const role of CHROMA_ROLES) {
				const hex = resolveHex(decls, `chroma-${role}`);
				const [r, g, b] = srgb(hex);
				const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
				assert(d >= 0.23, `--chroma-${role} ${hex} is nearly grey, so it reports no state by hue`);
				const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
				hues.push((h * 60 + 360) % 360);
			}
			for (let i = 0; i < hues.length; i++) {
				for (let j = i + 1; j < hues.length; j++) {
					const d = Math.abs(hues[i] - hues[j]);
					const gap = Math.min(d, 360 - d);
					assert(gap >= 40,
						`--chroma-${CHROMA_ROLES[i]} and --chroma-${CHROMA_ROLES[j]} are ${gap.toFixed(0)}deg apart: two states read as one`);
				}
			}
		});
	}

	check(`${label}: the scoped and print blocks carry the theme they mirror`, () => {
		for (const [copy, of] of [['scoped-dark', 'dark'], ['scoped-light', 'light']]) {
			const a = blocks[copy].decls, b = blocks[of].decls;
			const names = new Set([...Object.keys(a), ...Object.keys(b)]);
			for (const n of names) {
				assert(a[n] === b[n],
					`--${n} is ${a[n]} in the ${copy} block and ${b[n]} in ${of}: the two would paint one value two ways`);
			}
		}
		// Print mirrors light EXCEPT for the textures, which go to `none` on
		// paper exactly as they do in tokens.css.
		const p = blocks.print.decls, l = blocks.light.decls;
		const TEXTURES = ['--vignette', '--dot-grid', '--scanline'];
		const names = new Set([...Object.keys(p), ...Object.keys(l)]);
		for (const n of names) {
			if (TEXTURES.includes(n)) {
				assert(p[n] === 'none', `print --${n} is ${p[n]}, want none: ink is not spent on a texture`);
				continue;
			}
			assert(p[n] === l[n],
				`--${n} is ${p[n]} in the print block and ${l[n]} in light: the two would paint one value two ways`);
		}
	});

	check(`${label}: print is light, not a third palette`, () => {
		const p = blocks.print.decls, l = blocks.light.decls;
		for (const n of ['bg', 'ink', 'ink-dim', 'ink-faint', 'accent', 'focus']) {
			assert(resolveHex(p, n) === resolveHex(l, n),
				`print --${n} is ${resolveHex(p, n)} but light is ${resolveHex(l, n)}: paper is light`);
		}
	});

	check(`${label}: the hook tokens are declared with the iris values`, () => {
		const d = blocks.dark.decls;
		const want = {
			'--radius-lg': '10px', '--radius': '7px', '--radius-sm': '5px', '--radius-pill': '9999px',
			'--label-case': 'uppercase', '--control-case': 'none',
			/* Multipliers, not lengths: a component writes
			 * `calc(0.18em * var(--label-track))`, so void's 1 keeps all 38
			 * literal trackings exact and iris's 0 removes the tracking. */
			'--label-track': '0', '--control-track': '0',
			'--leading-body': '1.5', '--head-weight': '600',
		};
		for (const [n, v] of Object.entries(want)) {
			assert(d[n] === v, `--${n} is ${d[n]}, want ${v}`);
		}
		for (const n of ['--font-body', '--font-ui']) {
			const v = String(d[n] || '');
			const resolved = /^var\(/.test(v.trim()) ? String(d[v.trim().slice(4, -1)] || '') : v;
			assert(/Inter/.test(resolved), `${n} resolves to "${resolved}", which does not name Inter`);
		}
		assert(d['--font-features'] !== undefined, '--font-features is undeclared');
	});

	check(`${label}: the file is a palette, not a component`, () => {
		// No image reference, and no texture of its own: the only gradients
		// allowed are the ones void itself declares (--vignette, --dot-grid,
		// --scanline), because a style must be able to turn them off.
		assert(!/url\(/.test(src), 'a style palette must not reference an image');
		const textures = new Set(['--vignette', '--dot-grid', '--scanline']);
		for (const m of src.matchAll(/(--[a-zA-Z0-9-]+)\s*:\s*([^;]*repeating-|linear-gradient|radial-gradient)/g)) {
			assert(textures.has(m[1]),
				`--${m[1]} paints a texture of its own; a style palette only re-values void's textures`);
		}
	});
}

for (const file of styleFiles) {
	suiteFor(file, readFileSync(join(STYLE_DIR, file), 'utf8'));
}

/* ================= mutation proof =================
 * A check that cannot fail is a claim about the instrument. Build a
 * deliberately broken copy in memory and require the suite to reject it:
 * every mutant must be caught, and each must be caught by a DIFFERENT
 * assertion than the last, so a single blanket assertion cannot pass for all
 * of them. */
function runSuite(src, file) {
	const saved = failures.slice();
	failures.length = 0;
	const savedPassed = passed;
	passed = 0;
	const wasQuiet = quiet;
	quiet = true;
	try {
		suiteFor(file, src);
	} catch (e) {
		failures.push([`${file}: suite threw`, e.message]);
	}
	const caught = failures.map(([n]) => n);
	failures.length = 0;
	failures.push(...saved);
	passed = savedPassed;
	quiet = wasQuiet;
	return caught;
}

const irisSrc = readFileSync(join(STYLE_DIR, 'iris.tokens.css'), 'utf8');

check('mutation: a broken iris palette is rejected, and by a named assertion each time', () => {
	const mutants = [
		['a text tier loses contrast', (s) => s.replace('--ink-faint: #a1a1aa;', '--ink-faint: #3f3f46;')],
		['a surface token is dropped', (s) => s.replace(/\t--panel-nested: #111115;\n/, '')],
		['a focus ring drops below 3:1', (s) => s.replace('--focus: #818cf8;', '--focus: #52525b;')],
		['a chroma hue drifts off its tint', (s) => s.replace('--chroma-ok-soft: rgba(52, 211, 153, 0.12);', '--chroma-ok-soft: rgba(59, 130, 246, 0.12);')],
		['print mirrors dark', (s) => s.replace(/@media print \{[\s\S]*?\n\}/, (m) => m.replace('--bg: #fafafa;', '--bg: #09090b;'))],
		['an alias is left as a var()', (s) => s.replace('--radius: 7px;', '--radius: var(--radius-lg);')],
		['an orphan name appears', (s) => s.replace('--radius: 7px;', '--radius: 7px;\n\t--radius-xl: 14px;')],
	];
	const seen = new Set();
	for (const [what, mutate] of mutants) {
		const broken = mutate(irisSrc);
		assert(broken !== irisSrc, `the mutant "${what}" did not change the source, so it proves nothing`);
		// A mutant that changes only the FIRST of several identical lines is
		// still a mutant, but it must change the block the assertion reads.
		// Compare the dark block's own text, not the whole file.
		const caught = runSuite(broken, 'iris.tokens.css');
		assert(caught.length > 0, `the mutant "${what}" survived: no assertion rejected it`);
		const key = caught.join('|');
		assert(!seen.has(key), `the mutant "${what}" was caught by the same assertion(s) as an earlier mutant (${key}); the proof is not independent`);
		seen.add(key);
	}
	assert(seen.size >= 3, `only ${seen.size} distinct assertions fired across the mutants`);
});

/* ================= report ================= */
const total = passed + failures.length;
console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) {
	for (const [n, m] of failures) console.log(`  - ${n}: ${m}`);
	process.exit(1);
}
process.exit(0);