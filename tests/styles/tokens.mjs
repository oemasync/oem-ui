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
 * `tests/run.mjs` uses, and so are its two hue rules — 30 degrees apart, and
 * a 60/255 channel spread — so a palette that passes here passes there.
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

/* ================= is a hook actually READ? =================
 * A substring search for `var(--hook)` answers the wrong question: a
 * commented-out declaration, or a selector that happens to name the hook,
 * both contain the text and neither consumes anything. The hook has to sit
 * in a DECLARATION - a property on the left of a colon, the var() in its
 * value - in source with the comments taken out.
 *
 * One predicate, two callers: the consumer check below, and the self-test
 * that proves a commented var() does not satisfy it. */
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ');

/** Does `src` hold a declaration whose value reads `var(--hook)`? */
function declaresVar(src, hook) {
	const want = `var(${hook})`;
	for (const m of stripComments(src).matchAll(/([^{};]+):([^;{}]*)/g)) {
		if (m[2].includes(want)) return true;
	}
	return false;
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
	/* Walk the braces rather than regex-matching rules. A capability block -
	 * `@media (pointer: fine)` - reuses the theme-independent selector to lower
	 * a few hooks, and a rule that merely FOLLOWS one is not inside it; only a
	 * depth walk tells those apart. Without it the override classifies as a
	 * second independent block and evicts the palette, so every hook check
	 * reads the override instead of the values. */
	const stack = []; // { kind: 'media' | 'rule', cond, sel, body, at }
	let buf = '';
	for (let i = 0; i < clean.length; i++) {
		const c = clean[i];
		if (c === '{') {
			const head = buf.split('\u0000').pop().replace(/\s+/g, ' ').trim();
			buf = '';
			if (head.startsWith('@media')) stack.push({ kind: 'media', cond: head.slice(6).trim() });
			else stack.push({ kind: 'rule', sel: head, body: '', at: i });
			continue;
		}
		if (c === '}') {
			const top = stack.pop();
			if (top && top.kind === 'rule') {
				const decls = {};
				const dre = /(--[a-zA-Z0-9-]+)\s*:\s*([^;]+);/g;
				let d;
				while ((d = dre.exec(top.body)) !== null) decls[d[1]] = d[2].trim();
				// A block that declares no token is not a theme block: it is a
				// grouping selector or an empty rule.
				if (top.sel !== '' && !top.sel.startsWith('@') && Object.keys(decls).length > 0) {
					const media = [...stack].reverse().find((s) => s.kind === 'media');
					out.push({ sel: top.sel, decls, at: top.at, media: media ? media.cond : null });
				}
			}
			buf = '';
			continue;
		}
		// The selector of a rule inside a wrapper arrives in `buf` too: only a
		// rule's BODY is diverted, so `@media print { :root { … } }` still
		// yields the inner `:root`.
		const top = stack[stack.length - 1];
		if (!top || top.kind !== 'rule') buf += c;
		else top.body += c;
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
 *  from the scale it sits on. The one exception is a style's
 *  theme-INDEPENDENT block (`:root[data-cm-style=…], [data-cm-style=…]`),
 *  which declares the whole default palette plus the hooks: it is keyed
 *  `independent` and is not one of the five. */
function classify(blocks, mediaPrintAt) {
	const out = {};
	for (const b of blocks) {
		if (b.sel.startsWith('@')) continue;
		/* A capability block (`@media (pointer: fine)`, `prefers-reduced-
		 * motion`) is not one of the five: it re-values a few hooks under a
		 * condition and its selector is deliberately the same as block 1's,
		 * so reading it as the independent block would evict the palette. */
		if (b.media && !/^print\b/.test(b.media)) continue;
		// Only the FIRST selector of a list decides the key: a style's
		// document block lists its scoped twin after a comma, and reading the
		// whole list would key the document dark block as scoped. A scoped
		// block's first selector names [data-cm-theme] and never [data-theme];
		// the document dark block is the one that leads with :root.
		const first = b.sel.split(',')[0].trim();
		const bare = first.replace(/:not\([^)]*\)/g, '');
		// A style's theme-INDEPENDENT block first: it is the one block that
		// carries the shape (radius, case, tracking, leading, the type scale)
		// and no colour, so it cannot be keyed on `--bg` like the rest.
		if (/data-cm-style=/.test(first) && !/data-theme=/.test(first) && !/data-cm-theme=/.test(first)) {
			out.independent = b;
			continue;
		}
		// A theme block declares a surface. tokens.css's bare `:root` is the
		// unit scale (no colour at all) and a style file carries colours
		// only, so a surface token is what separates a palette from a scale.
		if (!('--bg' in b.decls)) continue;
		let key;
		if (mediaPrintAt !== -1 && b.at > mediaPrintAt) key = 'print';
		else if (/\[data-cm-theme='dark'\]/.test(bare)) key = 'scoped-dark';
		else if (/\[data-cm-theme='light'\]/.test(bare)) key = 'scoped-light';
		// `:not([data-theme='light'])` is the DARK document selector, so the
		// light test must not read the negation as an opt-in.
		else if (/data-theme='light'/.test(bare)) key = 'light';
		// A style's theme-independent block: the style attribute, no theme.
		else if (/data-cm-style=/.test(first) && !/data-theme=/.test(first)) key = 'independent';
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

/* Every name void declares ANYWHERE: the `:root` unit scale plus all four
 * theme blocks plus print. A style may re-value any of them; a name outside
 * this set is an orphan unless a hook allows it. */
const VOID_ALL = new Set();
for (const b of blocksOf(voidSrc)) for (const n of Object.keys(b.decls)) VOID_ALL.add(n);

/* Tokens void declares that are neither a colour nor an alias: the depth and
 * texture tokens. A style re-declares them with its own values. */
const VOID_OTHER = Object.keys(voidBlocks.dark.decls)
	.filter((n) => !VOID_COLOUR.includes(n) && !VOID_ALIAS.includes(n));

/* The names a style may declare beyond the theme-block set: the hooks void
 * has not declared yet. This list is a DEBT, not a vocabulary — the plan
 * asserts it shrinks to nothing once slice S4 lands the hooks in tokens.css,
 * so its length is pinned and a new entry has to be a deliberate edit here.
 *
 * It is exactly the token names void's `:root` scale and theme blocks do NOT
 * declare. `--radius`, `--focus`, `--font-body`, `--text*`, `--head-h1`,
 * `--shadow-1/-card` and the three textures are void's own names (they are in
 * `known` below), so listing them here would hide an orphan instead of
 * allowing one. */
const PENDING_HOOKS = [];
/* The plan's "asserted to shrink", and it has: slice S4 landed every hook
 * in tokens.css with void defaults, so the allowlist is EMPTY and stays
 * empty. A name added here is a hook that did not land in tokens.css, and
 * the 14-name list this replaced is the debt that says so. */
const PENDING_HOOKS_MAX = 0;
assert(PENDING_HOOKS.length <= PENDING_HOOKS_MAX,
	`PENDING_HOOKS holds ${PENDING_HOOKS.length} names, over the pinned ${PENDING_HOOKS_MAX}: a new hook has to land in tokens.css, not here`);

/* Surfaces text is drawn on, by token name (the same list tests/run.mjs
 * grades). */
const TEXT_SURFACES = ['bg', 'bg-2', 'bg-3', 'panel', 'panel-nested', 'surface-raised',
	'header-bg', 'footer-bg', 'sidebar-background', 'sidebar-accent'];
const CHROMA_ROLES = ['ok', 'warn', 'err', 'info'];
const CHROMA_SURFACES = ['bg', 'bg-2', 'bg-3', 'panel', 'panel-nested', 'surface-raised'];
/* The studio kit's hook vocabulary: declared in every style's
   theme-independent block at that style's values, and in void's bare
   :root (hence in VOID_ALL). No component reads them yet - the kit
   consumes them - so the consumer check below exempts them by name
   rather than pretending they are dead. Measured here, once. */
const KIT_HOOKS = ['--playbar-h', '--tray-w', '--inspector-w', '--rail-w', '--lane-h',
	'--knob-size', '--thumb-min', '--select-bar', '--control-h', '--control-h-compact',
	'--control-h-default', '--font-display', '--display-weight'];

/* The control-height default is a support token rather than one of the
   kit's vocabulary hooks: the density blocks need a name for the style's
   default rung that is not the resolved --control-h (which the switch
   re-points), and a style must carry it or the cozy block would fall
   back to void's 2.25rem. It sits in the same scale block, name for
   name, so the thirteen-name list below is exact. */

/* The three waveform hooks are colours: like every other colour they live in
   the theme blocks, not in block 1, so they are not part of KIT_HOOKS and
   must not be. A style that put them in its scale block would be declaring
   a colour in the shape block, which is the class of bug the style rules
   forbid. They are required everywhere, in any block. */
const ALL_KIT_HOOKS = [...KIT_HOOKS, '--wave-ink', '--wave-played', '--wave-cursor'];

/* Every hook in the vocabulary must be declared by tokens.css at its void
   value, and the twelve theme-independent ones by its bare :root block.
   Measured once, outside the per-style suite, so a hook missing from the
   document palette fails before any style is loaded into it. */
check('tokens.css declares every kit hook, with the independent ones in its bare :root', () => {
	const voidBlocks = blocksOf(voidSrc);
	const root = voidBlocks.find((b) => b.sel.trim() === ':root');
	assert(root, 'tokens.css has no bare :root block');
	const missingRoot = KIT_HOOKS.filter((n) => root.decls[n] === undefined);
	assert(missingRoot.length === 0,
		`tokens.css :root does not declare hook(s) it must at void value: ${missingRoot.join(', ')}`);
	const anywhere = new Set();
	for (const b of voidBlocks) for (const n of Object.keys(b.decls)) anywhere.add(n);
	const missing = ALL_KIT_HOOKS.filter((n) => !anywhere.has(n));
	assert(missing.length === 0,
		`tokens.css does not declare kit hook(s): ${missing.join(', ')}`);
	return true;
});

/* The density switch maps cozy to the style's default rung and compact
   to the compact rung, and it sits after the void restatement so a void
   subtree that opts in still gets the compact rung. Read from the
   source: the cascade order and the var() targets are the whole fix,
   and a browser would only re-test the same two facts. */
check('tokens.css density: cozy keeps the default rung, compact takes the compact rung, and it out-ranks the void restatement', () => {
	const t = readFileSync(VOID, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
	const blocks = [...t.matchAll(/([^{}]*data-cm-density='(compact|cozy)'[^{}]*)\{([^{}]*)\}/g)]
		.map((m) => ({ kind: m[2], start: m.index, body: m[3] }));
	const compact = blocks.find((b) => b.kind === 'compact');
	const cozy = blocks.find((b) => b.kind === 'cozy');
	assert(compact, 'tokens.css has no compact density block');
	assert(cozy, 'tokens.css has no cozy density block');
	assert(compact.body.includes('--control-h: var(--control-h-compact)'),
		`compact must map --control-h to --control-h-compact, got ${compact.body.match(/--control-h:[^;]+/)?.[0]}`);
	assert(!compact.body.includes('--control-h: var(--control-h-default)'),
		'compact must not fall back to the default rung');
	assert(cozy.body.includes('--control-h: var(--control-h-default)'),
		`cozy must map --control-h to --control-h-default, got ${cozy.body.match(/--control-h:[^;]+/)?.[0]}`);
	assert(!cozy.body.includes('--control-h: var(--control-h-compact)'),
		'cozy must not take the compact rung');
	// The named void block pins void's type scale last; the density block
	// must follow it, or the restatement's --control-h would win for a
	// void subtree with the attribute.
	const restatement = t.lastIndexOf('--text-lg: 1.35rem');
	assert(restatement !== -1, 'the void restatement marker was not found');
	assert(compact.start > restatement && cozy.start > restatement,
		'the density block must follow the void restatement so it wins the cascade');
	return true;
});

/* ================= the suite ================= */
function suiteFor(file, src) {
	const blocks = classify(blocksOf(src), src.indexOf('@media print'));
	const label = file.replace(/\.tokens\.css$/, '');
	const STYLE_RE = new RegExp(`data-cm-style='${label}'`);

	check(`${label}: declares all five blocks (dark, light, scoped x2, print)`, () => {
		for (const k of STYLE_KINDS) {
			assert(blocks[k], `no ${k} block found (selector set is ${Object.keys(blocks).join(', ')})`);
		}
	});

	check(`${label}: declares every kit hook, in the block that owns it`, () => {
		const missing = [];
		/* The thirteen independent hooks (the twelfth vocabulary hook plus the
		   density support token) live in the scale block; the three
		   waveform hooks are colours and may sit in any block. */
		if (!blocks.independent) missing.push('--no scale block (independent hooks unverifiable)');
		else for (const n of KIT_HOOKS) if (blocks.independent.decls[n] === undefined) missing.push(`${n} (scale block)`);
		const anywhere = new Set();
		/* every classified block, including the scale block: the wave hooks
		   are colours and belong in a theme block, but a style that put
		   them there is exactly what this catches */
		for (const k of Object.keys(blocks)) for (const n of Object.keys(blocks[k].decls)) anywhere.add(n);
		for (const n of ALL_KIT_HOOKS) if (!anywhere.has(n)) missing.push(`${n} (any block)`);
		assert(missing.length === 0,
			`${label} does not declare kit hook(s): ${missing.join(', ')}`);
		return true;
	});

	check(`${label}: every block selects the style, so a void block cannot answer`, () => {
		for (const k of STYLE_KINDS) {
			assert(STYLE_RE.test(blocks[k].sel),
				`the ${k} block selector "${blocks[k].sel}" does not carry data-cm-style='${label}'`);
		}
		// The dark palette is DARK and the light palette is LIGHT, in
		// every style file. A swapped block - paper values under the
		// dark selector - is the failure this grades directly: the
		// dark block declares colours, so every contrast check would
		// still pass on the wrong ground.
		const darkBg = resolveHex(blocks.dark.decls, 'bg');
		const lightBg = resolveHex(blocks.light.decls, 'bg');
		assert(darkBg && lightBg, `--bg must resolve to a hex in both the dark and light blocks`);
		assert(lum(darkBg) < lum(lightBg),
			`dark --bg ${darkBg} is not darker than light --bg ${lightBg}: a palette whose dark block carries the light values`);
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
			// A theme block plus the theme-independent block is what a
			// component in that theme actually sees, so an alias may resolve
			// through either.
			const all = { ...blocks.independent.decls, ...decls };
			for (const n of VOID_ALIAS) {
				assert(all[n] !== undefined, `--${n} is an alias in void and is not re-declared here`);
				// `transparent` is a colour a hook may legitimately be: iris
				// paints no start mark, and a mark that is not there is not a
				// contrast failure. It is a named exception, not a hole.
				assert(resolveHex(all, n) !== null || n === '--font-body'
					|| rgbaOf(all[n]) !== null
					|| String(all[n]).trim() === 'transparent',
					`--${n} is ${all[n]}, which does not resolve to a colour inside this block`);
			}
			// The aliases the brief names: a ring, a body face and a section
			// heading size. Each must be concrete HERE, not a var() that
			// resolves through a void block an iris subtree may not be in.
			for (const n of ['--focus', '--sidebar-ring']) {
				assert(decls[n] !== undefined, `--${n} is an alias in void and is not re-declared in the ${theme} block`);
				assert(!/^var\(/.test(decls[n].trim()),
					`--${n} is ${decls[n]}: a style re-declares an alias with its own value, not a pointer to void's`);
			}
			assert(all['--head-h2'] !== undefined, '--head-h2 is an alias in void and is not re-declared here');
			assert(/^var\(--font-body\)$/.test(String(all['--font-ui']).trim()),
				`--font-ui is ${all['--font-ui']}, want var(--font-body): one face, two names`);
		});

		check(`${label} ${theme}: declares the depth and texture tokens void declares`, () => {
			const missing = VOID_OTHER.filter((n) => decls[n] === undefined);
			assert(missing.length === 0,
				`${missing.length} non-colour token(s) void declares are undeclared here: ${missing.join(', ')}`);
		});

		check(`${label} ${theme}: declares no token name void does not know and no hook allows`, () => {
			// `known` is every name void declares ANYWHERE — the `:root`
			// scale plus all four theme blocks plus print — so a name void
			// has is never an orphan and never needs a hook to allow it.
			const orphans = Object.keys(decls).filter((n) => !VOID_ALL.has(n) && !PENDING_HOOKS.includes(n));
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

		check(`${label} ${theme}: --selected-fg is AA on --selected-bg`, () => {
			const fg = resolveHex(decls, 'selected-fg');
			const bg = resolveHex(decls, 'selected-bg');
			assert(fg, '--selected-fg does not resolve to a hex');
			assert(bg, '--selected-bg does not resolve to a hex');
			const r = contrast(fg, bg);
			assert(r >= 4.5, `--selected-fg ${fg} on --selected-bg ${bg} = ${r.toFixed(2)}:1 (need 4.5)`);
		});

		// The bell count sits ON --selected-bg (components.css: the count
		// badge's background is --selected-bg), so its text is graded on
		// that fill too - an ungraded --count-fg is free to drift.
		check(`${label} ${theme}: --count-fg is AA on --selected-bg`, () => {
			const fg = resolveHex(decls, 'count-fg');
			const bg = resolveHex(decls, 'selected-bg');
			assert(fg, '--count-fg does not resolve to a hex');
			assert(bg, '--selected-bg does not resolve to a hex');
			const r = contrast(fg, bg);
			assert(r >= 4.5, `--count-fg ${fg} on --selected-bg ${bg} = ${r.toFixed(2)}:1 (need 4.5)`);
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
				// The same floor tests/run.mjs uses: 60/255 of channel spread.
				assert(d >= 60 / 255, `--chroma-${role} ${hex} is nearly grey, so it reports no state by hue`);
				const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
				hues.push((h * 60 + 360) % 360);
			}
			for (let i = 0; i < hues.length; i++) {
				for (let j = i + 1; j < hues.length; j++) {
					const d = Math.abs(hues[i] - hues[j]);
					const gap = Math.min(d, 360 - d);
					// 30 degrees, the rule tests/run.mjs grades void by: two
					// states closer than that read as one at a glance.
					assert(gap >= 30,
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

	check(`${label}: the hook tokens are declared with the ${label} values`, () => {
		// The hooks live in the theme-independent block, so read them there.
		const d = blocks.independent.decls;
		const HOOK_VALUES = {
			iris: {
				'--radius-lg': '10px', '--radius': '7px', '--radius-sm': '5px', '--radius-pill': '999px',
				'--leading-body': '1.5', '--head-weight': '600',
			},
			studio: {
				'--radius-lg': '11px', '--radius': '7px', '--radius-sm': '4px', '--radius-pill': '999px',
				'--leading-body': '1.45', '--head-weight': '600',
			},
		};
		const want = {
			...(HOOK_VALUES[label] || {}),
			'--label-case': 'none', '--control-case': 'none',
			/* Multipliers, not lengths: a component writes
			 * `calc(0.18em * var(--label-track))`, so void's 1 keeps all 38
			 * literal trackings exact and a style's 0 removes the tracking. */
			'--label-track': '0', '--control-track': '0',
		};
		for (const [n, v] of Object.entries(want)) {
			assert(d[n] === v, `--${n} is ${d[n]}, want ${v}`);
		}
		for (const n of ['--font-body', '--font-ui']) {
			const v = String(d[n] || '');
			const resolved = /^var\(/.test(v.trim()) ? String(d[v.trim().slice(4, -1)] || '') : v;
			assert(/Inter/.test(resolved), `${n} resolves to "${resolved}", which does not name Inter`);
		}
		if (label === 'studio') {
			assert(/Space Grotesk/.test(String(d['--font-display'] || '')),
				`--font-display is ${d['--font-display']}, which does not name Space Grotesk: studio's display face`);
			assert(d['--display-weight'] === '600', `--display-weight is ${d['--display-weight']}, want 600`);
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

		/* ---- shape: one theme-independent block, colours only in the rest ----
		 * The hooks (radius, case, tracking, leading, weight, the type scale)
		 * do not vary by theme in iris, so the plan puts them in one block
		 * instead of five copies. A hook that ever needs two values moves back
		 * into the theme blocks, and this check is what says so. */
		const THEME = /^(dark|light|scoped-dark|scoped-light|print)$/;
		// A theme block may paint, and may re-value the depth set (a shadow is
		// not a colour but it is per theme). Anything else there is a hook.
		// --control-off-ring is an inset shadow, so it is a depth paint and
		// not a hook: void paints `none` and iris paints a 1px ring.
		const DEPTH = ['--shadow-1', '--shadow-card', '--vignette', '--dot-grid', '--scanline',
			'--control-off-ring'];
		/* Finding 7: three hooks are per-theme BY DESIGN. A var() alias on the
		 * style root resolves against the OUTER theme, so a themed island
		 * would paint the wrong one; each theme block therefore declares its
		 * own. They are named here so the stray-hook check below reads them as
		 * the exception they are, not as a hook that wandered in. */
		const PER_THEME = ['--check-fill', '--nav-active-mark', '--nav-active-bg'];
		const COLOURISH = (v) => isHex(v) || rgbaOf(v) !== null;
		const independent = blocks.independent;
		assert(independent, 'no theme-independent block: a palette with no scale of its own is five copies of one list');
		const themeNames = Object.keys(blocks).filter((k) => THEME.test(k));
		for (const k of themeNames) {
			const strays = Object.keys(blocks[k].decls)
				.filter((n) => !COLOURISH(blocks[k].decls[n]) && !DEPTH.includes(n)
					&& !PER_THEME.includes(n));
			assert(strays.length === 0,
				`the ${k} block declares ${strays.join(', ')}: a non-colour that is not a depth token is a hook that belongs in the theme-independent block`);
		}
		// The independent block is shape only: a colour there would be a
		// palette with no theme, and the theme blocks would inherit it.
		const strayColours = Object.keys(independent.decls).filter((n) => COLOURISH(independent.decls[n]));
		assert(strayColours.length === 0,
			`the theme-independent block declares ${strayColours.join(', ')}: a colour there has no theme, so it belongs in blocks 2-5`);
		const hooked = ['--radius-lg', '--radius', '--radius-sm', '--radius-pill',
			'--label-case', '--control-case', '--label-track', '--control-track',
			'--leading-body', '--head-weight', '--font-features', '--font-ui',
			'--font-body', '--head-h2'];
		if (label === 'studio') hooked.push('--text-md', '--text-lg');
		for (const n of hooked) {
			assert(independent.decls[n] !== undefined,
				`--${n} is not in the theme-independent block, so a theme block has to repeat it`);
		}
		// The per-theme pair: a fill and its foreground, graded by the suite.
		for (const n of ['--primary', '--primary-fg', '--control-hover-bg', '--control-hover-fg',
			'--selected-bg', '--selected-fg', '--count-fg', '--meter-fill', '--control-checked',
			'--control-off', '--control-off-line', '--control-border']) {
			assert(themeNames.every((k) => blocks[k].decls[n] !== undefined),
				`--${n} is not declared in every theme block, so one theme would fall back to another's fill`);
		}
		/* A hook is declared once, in block 1: the same name in a theme block
		 * is the duplicate that lets a value drift. The palette itself is
		 * declared once per theme by design, so only block 1 is checked
		 * against the theme blocks. */
		const seen = new Map();
		for (const n of Object.keys(independent.decls)) seen.set(n, 'independent');
		for (const k of themeNames) {
			for (const n of Object.keys(blocks[k].decls)) {
				assert(!seen.has(n), `--${n} is declared in both the ${seen.get(n)} and ${k} blocks`);
			}
		}
	});

		check(`${label}: the theme-independent block declares no orphan name`, () => {
		// The shape block is not a theme block, so the per-theme orphan check
		// never reads it. A name there is still a name no component reads.
		const orphans = Object.keys(blocks.independent.decls)
			.filter((n) => !VOID_ALL.has(n) && !PENDING_HOOKS.includes(n));
		assert(orphans.length === 0,
			`orphan token(s) in the theme-independent block, no component reads and no hook declares: ${orphans.join(', ')}`);
	});

	check(`${label}: a nested theme-only subtree is scoped, not left to void`, () => {
		// `[data-cm-theme='light']` on a node inside a ${label} page with no
		// data-cm-style of its own: the scoped selectors are what keep
		// that subtree in ${label}'s light palette instead of void's.
		for (const theme of ['dark', 'light']) {
			const sel = blocks[`scoped-${theme}`].sel;
			assert(new RegExp(`\\[data-cm-style='${label}'\\] \\[data-cm-theme='${theme}'\\]:not\\(\\[data-cm-style\\]\\)`).test(sel),
				`the scoped ${theme} selector "${sel}" is missing [data-cm-style='${label}'] [data-cm-theme='${theme}']:not([data-cm-style])`);
		}
	});

		check(`${label}: the switch's off track is a neutral, and its ring clears 3:1`, () => {
			// The off state is a fill and a ring, not a hue: the ring is the
			// boundary the reader sees against the page, and the track is the
			// fill behind the knob. Both are graded here because a switch that
			// is off has to read as OFF, not as a slightly different on.
			// Finding 13: the ring is a separate hook so VOID can paint none -
			// its knob border is the whole boundary there - so the 3:1 grading
			// applies only where a ring is actually painted.
			for (const k of ['dark', 'light']) {
				const d = blocks[k].decls;
				const track = resolveHex(d, 'control-off');
				const ring = resolveHex(d, 'control-off-line');
				const page = resolveHex(d, 'bg');
				assert(track && ring && page,
					`${k}: --control-off, --control-off-line and --bg must all resolve to a hex`);
				assert(track !== resolveHex(d, 'primary'),
					`${k}: the off track is the primary fill, so off and on are the same colour`);
				const painted = (d['--control-off-ring'] || '').trim();
				if (painted === 'none') {
					// Void: the knob's --control-off-line border is the
					// boundary, and it must still clear 3:1 against the page.
					assert(contrast(ring, page) >= 3,
						`${k}: the knob border ${ring} on the page ${page} = ${contrast(ring, page).toFixed(2)}:1 (need 3)`);
					continue;
				}
				const onPage = contrast(ring, page);
				const onTrack = contrast(ring, track);
				assert(onPage >= 3,
					`${k}: the off ring ${ring} on the page ${page} = ${onPage.toFixed(2)}:1 (need 3)`);
				assert(onTrack >= 3,
					`${k}: the off ring ${ring} on the track ${track} = ${onTrack.toFixed(2)}:1 (need 3)`);
			}
		});

		check(`${label}: the field frame clears 3:1 on every surface it sits on`, () => {
			// Finding 13: --control-border was in no per-theme list and no
			// consumer check, so the field's edge - the control's whole
			// boundary under WCAG 1.4.11 - was never graded.
			const surfaces = ['bg', 'bg-2', 'panel', 'panel-nested', 'surface-raised'];
			for (const k of ['dark', 'light']) {
				const d = blocks[k].decls;
				const edge = resolveHex(d, 'control-border');
				assert(edge, `${k}: --control-border does not resolve to a hex`);
				for (const s of surfaces) {
					const bg = resolveHex(d, s);
					assert(bg, `${k}: --${s} does not resolve to a hex`);
					const r = contrast(edge, bg);
					assert(r >= 3,
						`${k}: --control-border ${edge} on --${s} ${bg} = ${r.toFixed(2)}:1 (need 3)`);
				}
			}
		});

		check(`${label}: the meter and checked fills clear 3:1 on the track and the page`, () => {
			// Finding 13: iris dark's meter was 2.996:1 on its track - a hair
			// under the 3:1 a non-text mark owes - and nothing graded it.
			for (const k of ['dark', 'light']) {
				const d = blocks[k].decls;
				for (const n of ['--meter-fill', '--control-checked']) {
					const fill = resolveHex(d, n);
					assert(fill, `${k}: ${n} does not resolve to a hex`);
					for (const s of ['bg', 'bg-3', 'panel', 'panel-nested']) {
						const bg = resolveHex(d, s);
						const r = contrast(fill, bg);
						assert(r >= 3,
							`${k}: ${n} ${fill} on --${s} ${bg} = ${r.toFixed(2)}:1 (need 3)`);
					}
				}
			}
		});

		check(`${label}: the control hover pair is a quiet fill, and AA`, () => {
		for (const k of ['dark', 'light']) {
			const d = blocks[k].decls;
			const bg = resolveHex(d, 'control-hover-bg');
			const fg = resolveHex(d, 'control-hover-fg');
			assert(bg && fg, `${k}: --control-hover-bg/-fg must both resolve to a hex, so the suite can grade the pair`);
			const r = contrast(fg, bg);
			assert(r >= 4.5, `${k}: --control-hover-fg ${fg} on --control-hover-bg ${bg} = ${r.toFixed(2)}:1 (need 4.5)`);
			// An inversion would pass the ratio and say nothing about the fill:
			// void's pair is ink on bg, which is the same two colours as body
			// text. A quiet fill is two greys of its own.
			assert(bg !== resolveHex(d, 'ink') && fg !== resolveHex(d, 'bg'),
				`${k}: the hover pair is void's inversion (ink/bg); ${label} hover is a quiet fill of its own greys`);
		}
		});

		check(`${label}: every dark and light selector appears in the print list`, () => {
		// Print repeats the light values under the document selectors. A theme
		// selector the print block does not list is a theme that prints in the
		// wrong palette, and the dark document selector out-specifies a print
		// block that misses it.
		const p = blocks.print.sel;
		for (const k of ['dark', 'light', 'scoped-dark', 'scoped-light']) {
			for (const part of blocks[k].sel.split(',').map((s) => s.trim())) {
				assert(p.includes(part),
					`the ${k} selector "${part}" is not in the print list "${p}": that theme would print in the other palette`);
			}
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

/* ================= the void-in-iris block =================
 * tokens.css's `[data-cm-style='void']` block re-declares every
 * theme-INDEPENDENT token iris re-values, so a void subtree inside an iris
 * page keeps void's shape instead of inheriting iris's. That only works while
 * the two lists are the same list: a name iris adds and the void block does
 * not is a shape that silently drifts one level down, and a name the void
 * block adds and iris does not is dead weight that reads as a contract.
 *
 * The void block's comment and run.mjs both CLAIM this check exists. This is
 * it. */
const irisBlocks = classify(blocksOf(irisSrc), irisSrc.indexOf('@media print'));
const voidRoot = blocksOf(voidSrc).find((b) => b.sel.trim() === ':root');
/* Block 1's non-colour names: the shape hooks. Hoisted because two checks read
   the same list - the void block must restate it, and a component must read it. */
const IRIS_HOOKS = irisBlocks.independent
	? Object.keys(irisBlocks.independent.decls).filter((n) => !isColour(irisBlocks.independent.decls[n]))
	: [];

check('the void-in-style block re-declares the styles\' block-1 names, at void values', () => {
	assert(voidBlocks.independent, "tokens.css has no [data-cm-style='void'] block");
	assert(irisBlocks.independent, 'iris.tokens.css has no theme-independent block');
	assert(voidRoot, 'tokens.css has no bare :root block to compare values against');
	/* Every style's block-1 non-colour names, unioned: the void block
	 * must restate a name whenever ANY style re-values it, or a void
	 * subtree inside that style's page inherits the style's shape.
	 * (studio re-values --text-md/--text-lg; iris does not.) */
	const styleNames = new Set(IRIS_HOOKS);
	for (const f of styleFiles) {
		if (f === 'iris.tokens.css') continue;
		const b = classify(blocksOf(readFileSync(join(STYLE_DIR, f), 'utf8')), readFileSync(join(STYLE_DIR, f), 'utf8').indexOf('@media print'));
		if (b.independent) for (const n of Object.keys(b.independent.decls)) {
			if (!isColour(b.independent.decls[n])) styleNames.add(n);
		}
	}
	const irisNames = [...styleNames];
	const voidNames = Object.keys(voidBlocks.independent.decls);
	/* Finding 7 moved three hooks OUT of iris block 1 and into each theme
	 * block, because a var() alias on the style root resolves against the
	 * outer theme. The void block still declares them - it has no second
	 * theme to resolve against - so they are expected on the void side and
	 * must not read as dead weight. */
	const PER_THEME = ['--check-fill', '--nav-active-mark', '--nav-active-bg'];
	const missing = irisNames.filter((n) => !voidNames.includes(n));
	const extra = voidNames.filter((n) => !irisNames.includes(n) && !PER_THEME.includes(n));
	assert(missing.length === 0,
		`the void block does not re-declare a style's block-1 name(s): ${missing.join(', ')} - a void subtree inside a style page would inherit the style's shape`);
	assert(extra.length === 0,
		`the void block declares name(s) no style's block 1 re-values: ${extra.join(', ')} - either every style dropped them or the void block is dead weight`);
	// ...and each one is void's OWN value, not a copy of iris's. A re-declaration
	// that restates iris's number would pass the name check and still round void.
	for (const n of irisNames) {
		/* --text-md/--text-lg live only on the :root text scale, which
		 * the void-in-style block does not restate (iris never re-valued
		 * them, so it never needed to). Where :root declares the name,
		 * the void block must restate that exact value. */
		if (voidRoot.decls[n] === undefined) continue;
		assert(voidBlocks.independent.decls[n] === voidRoot.decls[n],
			`--${n} in the void block is ${voidBlocks.independent.decls[n]}, but :root says ${voidRoot.decls[n]}`);
	}
});

check('every hook iris re-values is read by a component', () => {
	// A declared hook with no `var()` consumer is a value nothing paints - the
	// failure that shipped twice in slice S4 (--font-features and
	// --control-track were declared and unread, so iris's stylistic sets and
	// its control tracking did nothing). The palette cannot see it; only the
	// consuming sheets can.
	const base = readFileSync(join(ROOT, 'src/styles/base.css'), 'utf8');
	const comp = readFileSync(join(ROOT, 'src/styles/components.css'), 'utf8');
	const consumers = base + '\n' + comp;
	const unread = IRIS_HOOKS.filter((n) => !KIT_HOOKS.includes(n) && !declaresVar(consumers, n));
	assert(unread.length === 0,
		`hook(s) iris re-values but no component reads (kit hooks are exempt by name, see KIT_HOOKS): ${unread.join(', ')}`);
});

check('the M3/M4 per-theme hooks are read by a component', () => {
	// The block-1 consumer check above only sees the theme-INDEPENDENT
	// hooks. These are per-theme fills, so they are graded there and
	// consumed here: a hook declared in five blocks and read by nothing is
	// a value the stylesheet pays for and never spends.
	const consumers = [
		readFileSync(join(ROOT, 'src/styles/base.css'), 'utf8'),
		readFileSync(join(ROOT, 'src/styles/components.css'), 'utf8'),
	].join('\n');
	const hooks = ['--selected-bg', '--selected-fg', '--meter-fill',
		'--control-checked', '--control-off', '--control-off-line'];
	const unread = hooks.filter((n) => !declaresVar(consumers, n));
	assert(unread.length === 0,
		`hook(s) declared per theme but read by no component: ${unread.join(', ')}`);
});

check('the primary and control-hover pairs are the void ink/bg inversion in all four blocks', () => {
	// Void's primary IS the ink inversion, and its hover fill is the same
	// inversion - that is what makes a hover readable in both themes. A block
	// that re-values one without the other paints white on near-white.
	for (const k of ['dark', 'light', 'scoped-dark', 'scoped-light']) {
		const d = voidBlocks[k].decls;
		for (const [pair, bg] of [[['--primary', '--control-hover-bg'], '--ink'],
			[['--primary-fg', '--control-hover-fg'], '--bg']]) {
			for (const n of pair) {
				assert(d[n] !== undefined, `${k} does not declare ${n}`);
				assert(d[n] === d[bg],
					`${k}: ${n} is ${d[n]}, but ${bg} is ${d[bg]}`);
			}
		}
	}
});

check('void pins every hook a second LOOK re-values, in all four blocks', () => {
	// Finding 12: the inversion check above covers the primary and the hover
	// pair only. These are the hooks M3/M4 introduced, and each one has a
	// VOID value that must equal what the component painted on master - the
	// ink inversion for a selection, ink-dim for the off track and the
	// checked box, ink-faint for a field's frame. A block that drifts any of
	// them repaints void, and nothing else in the suite would notice.
	for (const k of ['dark', 'light', 'scoped-dark', 'scoped-light']) {
		const d = voidBlocks[k].decls;
		for (const n of ['--selected-bg', '--meter-fill', '--control-checked']) {
			assert(d[n] !== undefined, `${k} does not declare ${n}`);
			assert(d[n] === d['--ink'],
				`${k}: ${n} is ${d[n]}, but --ink is ${d['--ink']}`);
		}
		assert(d['--selected-fg'] === d['--bg'],
			`${k}: --selected-fg is ${d['--selected-fg']}, but --bg is ${d['--bg']}`);
		assert(d['--control-off'] === d['--ink-dim'],
			`${k}: --control-off is ${d['--control-off']}, but --ink-dim is ${d['--ink-dim']}`);
		assert(d['--control-off-line'] === d['--ink-dim'],
			`${k}: --control-off-line is ${d['--control-off-line']}, but --ink-dim is ${d['--ink-dim']}`);
		assert(d['--control-border'] === 'var(--ink-faint)',
			`${k}: --control-border is ${d['--control-border']}, expected var(--ink-faint)`);
		// The ring is its own hook precisely so void can paint none.
		assert(d['--control-off-ring'] === 'none',
			`${k}: --control-off-ring is ${d['--control-off-ring']}, but void paints no ring`);
		// The current step marker's text is void's --bg-2, not --selected-fg.
		assert(d['--step-current-fg'] === d['--bg-2'],
			`${k}: --step-current-fg is ${d['--step-current-fg']}, but --bg-2 is ${d['--bg-2']}`);
		// Finding 10: the hooks the audit found unpinned. Each has a VOID
		// value that is what master painted, and a drift repaints void.
		assert(d['--check-fill'] === 'var(--ink-dim)',
			`${k}: --check-fill is ${d['--check-fill']}, expected var(--ink-dim)`);
		assert(d['--nav-active-bg'] === 'transparent',
			`${k}: --nav-active-bg is ${d['--nav-active-bg']}, expected transparent`);
		assert(d['--nav-active-mark'] === 'var(--ink)',
			`${k}: --nav-active-mark is ${d['--nav-active-mark']}, expected var(--ink)`);
		// The bell badge's text is this block's --panel LITERAL.
		assert(d['--count-fg'] === d['--panel'],
			`${k}: --count-fg is ${d['--count-fg']}, but --panel is ${d['--panel']}`);
	}
	// Finding 10: the theme-INDEPENDENT :root block's own rail and tracking
	// values. It declares no --bg, so classify() skips it; read it directly.
	const rootBlock = blocksOf(voidSrc).find((b) => b.sel === ':root');
	assert(rootBlock, 'tokens.css has no bare :root block');
	const r = rootBlock.decls;
	for (const [n, want] of [
		['--rail-row-h', '1.5rem'],
		['--rail-nav-row-h', 'var(--tap)'],
		['--slider-thumb-w', '10px'],
		['--tracking-wide', '0.12em'],
		// Finding 10: the current nav item's weight is void's 700, and it is
		// theme-independent in void - it sits in the void block, not in the
		// four theme blocks, so this is where it is pinned.
		['--nav-active-weight', '700'],
	]) {
		assert(r[n] === want, `:root ${n} is ${r[n]}, expected ${want}`);
	}
});

check(':root pins the void field type and the void UI face', () => {
	// Finding 12: --field-font is the 16px iOS-zoom floor and --font-ui is
	// the mono face in void. Nothing else pinned either - the L4 regexes
	// would pass a sans void, and the 16px floor was only a comment.
	assert(voidRoot.decls['--field-font'] === 'max(var(--min-font), 1rem)',
		`:root --field-font is ${voidRoot.decls['--field-font']}, expected max(var(--min-font), 1rem)`);
	assert(voidRoot.decls['--font-ui'] === 'var(--font-mono)',
		`:root --font-ui is ${voidRoot.decls['--font-ui']}, expected var(--font-mono)`);
});

check('self-test: a commented-out var(--hook) is not a consumer', () => {
	// The check above is only worth its name if it can FAIL. A hook that
	// appears solely inside a comment, or only in a selector, consumes
	// nothing - and a plain substring search would pass both.
	const hook = '--font-features';
	assert(declaresVar('.cm-x { font-feature-settings: var(--font-features); }', hook),
		'a real declaration must satisfy the predicate');
	assert(!declaresVar('.cm-x { /* font-feature-settings: var(--font-features); */ }', hook),
		'a commented-out declaration must NOT satisfy the predicate');
	assert(!declaresVar('.cm-x /* var(--font-features) */ { color: red; }', hook),
		'a var() in a comment must NOT satisfy the predicate');
	assert(!declaresVar('.cm-x:hover { color: red; }', hook),
		'a selector that does not name the hook must NOT satisfy the predicate');
	assert(!declaresVar('.cm-x { color: var(--ink); }', hook),
		'an unrelated var() must NOT satisfy the predicate');
});

check('mutation: a broken iris palette is rejected, and by a named assertion each time', () => {
	const mutants = [
		['a text tier loses contrast', (s) => s.replace('--ink-faint: #a1a1aa;', '--ink-faint: #3f3f46;')],
		['a surface token is dropped', (s) => s.replace(/	--panel-nested: #111115;\n/, '')],
		['a focus ring drops below 3:1', (s) => s.replace('--focus: #818cf8;', '--focus: #52525b;')],
		['a chroma hue drifts off its tint', (s) => s.replace('--chroma-ok-soft: rgba(52, 211, 153, 0.12);', '--chroma-ok-soft: rgba(59, 130, 246, 0.12);')],
		['print mirrors dark', (s) => s.replace(/@media print \{[\s\S]*?\n\}/, (m) => m.replace('--bg: #fafafa;', '--bg: #09090b;'))],
		['an alias is left as a var()', (s) => s.replace('--radius: 7px;', '--radius: var(--radius-lg);')],
		['an orphan name appears', (s) => s.replace('--radius: 7px;', '--radius: 7px;\n	--radius-xl: 14px;')],
	];
	const seen = new Set();
	for (const [what, mutate] of mutants) {
		const broken = mutate(irisSrc);
		assert(broken !== irisSrc, `the mutant "${what}" did not change the source, so it proves nothing`);
		const caught = runSuite(broken, 'iris.tokens.css');
		assert(caught.length > 0, `the mutant "${what}" survived: no assertion rejected it`);
		const key = caught.join('|');
		assert(!seen.has(key), `the mutant "${what}" was caught by the same assertion(s) as an earlier mutant (${key}); the proof is not independent`);
		seen.add(key);
	}
	assert(seen.size >= 3, `only ${seen.size} distinct assertions fired across the mutants`);
});

/* ================= report ================= */
/* The counts are PUBLISHED, not printed-and-exited, so tests/styles.mjs can
   aggregate them: a file that printed its own zero would report a pass for a
   file that registered nothing, and a bare process.exit() would kill the
   runner before its summary. */
globalThis.__cmStyleResults = { passed, failed: failures.length };
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
	for (const [n, m] of failures) console.error(`  FAIL ${n}: ${m}`);
	process.exitCode = 1;
}