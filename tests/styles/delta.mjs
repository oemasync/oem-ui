#!/usr/bin/env node
/**
 * oem-ui — the delta files, checked as a contract, one file at a time.
 *
 * WHY THIS FILE EXISTS. A style's delta sheet is the one stylesheet whose
 * whole job is to add no specificity and no colour, so that a consumer can
 * load it after components.css and the forced-colors block at the end of
 * that file keeps the last word. Both properties are invisible in a diff and
 * invisible in a screenshot: a rule with `:where()` missing still paints the
 * right thing in the light theme, and a `color: red` still paints the right
 * thing until the page is viewed in Windows High Contrast. So they are
 * parsed and asserted here, per declaration, for EVERY delta sheet in
 * src/styles/styles/ — iris.css and studio.css today, and any style added
 * later, with the prefix taken from that file's name.
 *
 * WHAT IS ASSERTED, per file:
 *   - the selector list, split on top-level commas, has the
 *     `:where([data-cm-style='<file name>'])` prefix on EVERY part;
 *   - no colour property (color, background*, border-color, outline-color,
 *     fill, stroke, box-shadow, text-decoration-color, caret-color,
 *     column-rule-color, ...);
 *   - no colour literal anywhere (hex, rgb(), rgba(), hsl(), hsla(),
 *     color(), lab(), oklch(), named colours);
 *   - no absolute length or time literal (px, rem, em, ms, s, ch, lh, ...)
 *     — a bare `0` is the identity and is allowed;
 *   - every var() names a token declared in tokens.css, or in
 *     styles/<file name>.tokens.css when that file exists — there is no
 *     pending-hooks allowlist, because the hooks landed in tokens.css;
 *   - no physical property (left, right, margin-left, padding-left,
 *     top/bottom, ...). Logical properties only.
 *
 * Two checks are iris's alone, because they name iris's components and
 * void's square button: the decoration sweep the plan lists for iris, and
 * the rule that `.cm-btn` takes the radius in iris while void's stays zero.
 * They are kept behind a label test so a future style's delta is not held
 * to iris's component list.
 *
 * The checks are then shown to BITE: for every file, in-memory mutations of
 * the real sheet (a colour property, a px literal, a selector without the
 * prefix, an undeclared var, a physical property, a colour literal) must
 * each produce a named failure. A suite that has never been seen red is a
 * claim about the instrument, not the file.
 *
 * Run on its own (`node tests/styles/delta.mjs`) or through
 * tests/styles.mjs.
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
	if (!cond) throw new Error(msg);
}

/* ---------------- the plan's hook list ---------------- */
/* The hooks the studio plan names. tokens.css declares every one of them
   with a void value now, so this list is the authority a future allowlist
   would have to stay inside — not a live exemption. */
const PLAN_HOOKS = [
	'--font-ui',
	'--radius-lg',
	'--radius',
	'--radius-sm',
	'--radius-pill',
	'--label-case',
	'--control-case',
	'--label-track',
	'--control-track',
	'--leading-body',
	'--head-weight',
	'--font-features',
	'--control-hover-bg',
	'--control-hover-fg',
	'--primary',
	'--primary-fg',
	'--selected-bg',
	'--selected-fg',
	'--meter-fill',
	'--control-checked',
	'--control-off',
	'--control-off-line',
	'--control-off-ring',
	'--control-border',
	'--check-fill',
	'--step-current-fg',
	'--count-fg',
];

/* Nothing is pending: slice S4 landed every hook in tokens.css. The list is
   empty on purpose, and the check below pins that a name added here must be
   a hook tokens.css actually declares — an allowlist that grows past the
   tokens is a second source of values. */
const PENDING_HOOKS = [];
assert(PENDING_HOOKS.every((h) => PLAN_HOOKS.includes(h)),
	'PENDING_HOOKS names a hook the plan does not: ' + PENDING_HOOKS.filter((h) => !PLAN_HOOKS.includes(h)).join(', '));

/* ---------------- parsing ---------------- */
/* A small CSS reader, not a framework: the file is a flat list of
   `selector { decls }` rules with comments, which is all a delta file is by
   contract. Anything it cannot parse it reports, so a construct that would
   slip past the reader fails loudly instead of passing quietly. */
function stripComments(src) {
	return src.replace(/\/\*[\s\S]*?\*\//g, '');
}

function rulesOf(src) {
	const clean = stripComments(src);
	const rules = [];
	let i = 0;
	while (i < clean.length) {
		const open = clean.indexOf('{', i);
		if (open === -1) break;
		const sel = clean.slice(i, open).trim();
		let depth = 1;
		let j = open + 1;
		while (j < clean.length && depth > 0) {
			const c = clean[j];
			if (c === '{') depth++;
			else if (c === '}') depth--;
			j++;
		}
		if (depth !== 0) throw new Error(`unbalanced braces after selector: ${sel}`);
		const body = clean.slice(open + 1, j - 1);
		if (sel.startsWith('@')) {
			/* an at-rule: recurse into its body so a rule inside a media
			   block is still checked, and do not treat the at-rule itself
			   as a selector */
			rules.push(...rulesOf(body));
		} else {
			rules.push({ sel, body });
		}
		i = j;
	}
	return rules;
}

function declsOf(body) {
	const out = [];
	for (const part of body.split(';')) {
		const s = part.trim();
		if (!s) continue;
		const c = s.indexOf(':');
		if (c === -1) continue;
		out.push({ prop: s.slice(0, c).trim().toLowerCase(), value: s.slice(c + 1).trim() });
	}
	return out;
}

/* every part of a selector list, split on commas that are not inside
   parentheses or brackets (an :is(...) or [attr='a,b'] must not split) */
function selParts(sel) {
	const parts = [];
	let depth = 0;
	let cur = '';
	for (const ch of sel) {
		if (ch === '(' || ch === '[') depth++;
		else if (ch === ')' || ch === ']') depth--;
		if (ch === ',' && depth === 0) {
			parts.push(cur.trim());
			cur = '';
		} else cur += ch;
	}
	if (cur.trim()) parts.push(cur.trim());
	return parts;
}

/* Insert one declaration into the first rule's body, for a mutant. */
function insertIntoFirstRule(src, decl) {
	const open = src.indexOf('{');
	if (open === -1) return src;
	let depth = 1;
	let j = open + 1;
	while (j < src.length && depth > 0) {
		if (src[j] === '{') depth++;
		else if (src[j] === '}') {
			depth--;
			if (depth === 0) break;
		}
		j++;
	}
	if (depth !== 0) return src;
	return src.slice(0, j) + '\n\t' + decl + '\n' + src.slice(j);
}

/* ---------------- the property classes ---------------- */
const COLOUR_PROPS = new Set([
	'color',
	'background',
	'background-color',
	'background-image',
	'border',
	'border-top',
	'border-right',
	'border-bottom',
	'border-left',
	'border-block',
	'border-inline',
	'border-color',
	'border-top-color',
	'border-right-color',
	'border-bottom-color',
	'border-left-color',
	'border-block-color',
	'border-inline-color',
	'border-block-start-color',
	'border-block-end-color',
	'border-inline-start-color',
	'border-inline-end-color',
	'outline',
	'outline-color',
	'fill',
	'stroke',
	'box-shadow',
	'text-decoration',
	'text-decoration-color',
	'caret-color',
	'column-rule',
	'column-rule-color',
	'text-shadow',
	'stop-color',
	'flood-color',
	'lighting-color',
]);

/* physical directional properties: the built-CSS Direction baseline in
   run.mjs rejects these, and no delta sheet should be the file that breaks it */
const PHYSICAL = [
	/^left$/,
	/^right$/,
	/^top$/,
	/^bottom$/,
	/^(margin|padding|border|inset)-(left|right|top|bottom)$/,
	/^(margin|padding|border|inset)-(left|right|top|bottom)-(width|height|color|style|radius)$/,
	/^border-(top|bottom|left|right)$/,
	/^border-(top|bottom|left|right)-(width|style|color)$/,
	/^(width|height|min-width|min-height|max-width|max-height)$/,
	/^float$/,
	/^clear$/,
	/^text-align$/,
];

const COLOUR_LITERAL = [
	/#[0-9a-fA-F]{3,8}\b/,
	/\brgba?\(/i,
	/\bhsla?\(/i,
	/\b(?:lab|oklab|lch|oklch|color|color-mix)\(/i,
	/\b(?:transparent|currentColor)\b/i,
	/\b(?:black|white|red|green|blue|yellow|orange|purple|grey|gray|silver|maroon|navy|teal|olive|lime|aqua|fuchsia)\b/i,
];

/* a dimension or time literal: a number immediately followed by a unit.
   `0` alone is the identity and is fine; `0px` is not. */
const DIMENSION = /[-+]?(?:\d*\.\d+|\d+)(?:px|rem|em|ex|ch|vw|vh|vmin|vmax|pt|pc|in|cm|mm|q|ms|s|deg|fr|lh|rlh)\b/i;

/* ---------------- the delta sheets under test ---------------- */
const DELTA_DIR = 'src/styles/styles';
const deltaFiles = readdirSync(join(root, DELTA_DIR))
	.filter((f) => f.endsWith('.css') && !f.endsWith('.tokens.css') && !f.endsWith('.font.css'))
	.sort();
assert(deltaFiles.length > 0, `no delta sheets in ${DELTA_DIR}`);

/* tokens.css is the authority for declared names; a style's own tokens file
   extends that set, so a delta may name a token only that style declares. */
function knownFor(label) {
	const names = new Set();
	for (const m of read('src/styles/tokens.css').matchAll(/^\s*(--[a-z0-9-]+)\s*:/gim)) names.add(m[1]);
	const styleTokensRel = `src/styles/styles/${label}.tokens.css`;
	if (existsSync(join(root, styleTokensRel))) {
		for (const m of read(styleTokensRel).matchAll(/^\s*(--[a-z0-9-]+)\s*:/gim)) names.add(m[1]);
	}
	return names;
}

/* The contract, per delta sheet. Every check names the file it grades, so
   the report says which sheet a failure belongs to. */
function contractFor(file, src) {
	const label = file.replace(/\.css$/, '');
	const PREFIX = `:where([data-cm-style='${label}'])`;
	const known = knownFor(label);
	let rules = [];

	check(`${label}: parses into rules`, () => {
		rules = rulesOf(src);
		assert(rules.length > 0, 'no rules parsed — the reader or the file is empty');
		return true;
	});

	check(`${label}: every selector part carries the :where([data-cm-style='${label}']) prefix`, () => {
		const bad = [];
		for (const r of rules) {
			for (const p of selParts(r.sel)) {
				if (!p.startsWith(PREFIX)) bad.push(p);
			}
		}
		assert(bad.length === 0, `selectors without the prefix: ${bad.join(' | ')}`);
		return true;
	});

	check(`${label}: no colour property is declared`, () => {
		const bad = [];
		for (const r of rules) for (const d of declsOf(r.body)) if (COLOUR_PROPS.has(d.prop)) bad.push(`${r.sel} { ${d.prop} }`);
		assert(bad.length === 0, `colour properties: ${bad.join(' | ')}`);
		return true;
	});

	check(`${label}: no colour literal appears in any value`, () => {
		const bad = [];
		for (const r of rules) {
			for (const d of declsOf(r.body)) {
				for (const re of COLOUR_LITERAL) if (re.test(d.value)) bad.push(`${r.sel} { ${d.prop}: ${d.value} }`);
			}
		}
		assert(bad.length === 0, `colour literals: ${bad.join(' | ')}`);
		return true;
	});

	check(`${label}: no length or time literal appears in any value (a bare 0 is fine)`, () => {
		const bad = [];
		for (const r of rules) {
			for (const d of declsOf(r.body)) {
				/* strip var() names so a token called --x-2px is not read as a literal */
				const v = d.value.replace(/var\(\s*--[a-z0-9-]+/gi, 'var(--token');
				if (DIMENSION.test(v)) bad.push(`${r.sel} { ${d.prop}: ${d.value} }`);
			}
		}
		assert(bad.length === 0, `literals: ${bad.join(' | ')}`);
		return true;
	});

	check(`${label}: every var() names a token declared in tokens.css or in ${label}.tokens.css`, () => {
		const bad = [];
		for (const r of rules) {
			for (const d of declsOf(r.body)) {
				for (const m of d.value.matchAll(/var\(\s*(--[a-z0-9-]+)/gi)) {
					if (!known.has(m[1])) bad.push(`${m[1]} in ${r.sel}`);
				}
			}
		}
		assert(bad.length === 0, `undeclared: ${bad.join(' | ')}`);
		return true;
	});

	check(`${label}: no physical directional property is declared`, () => {
		const bad = [];
		for (const r of rules) {
			for (const d of declsOf(r.body)) {
				if (PHYSICAL.some((re) => re.test(d.prop))) bad.push(`${r.sel} { ${d.prop} }`);
			}
		}
		assert(bad.length === 0, `physical properties: ${bad.join(' | ')}`);
		return true;
	});
}

/* Every delta sheet gets the same contract. */
for (const file of deltaFiles) {
	contractFor(file, read(join(DELTA_DIR, file)));
}

/* iris-only: the plan's decoration sweep, and the button-radius pair. The
   first names iris's components; the second grades iris against void's pin
   in tokens.css. Both are about iris.css, so neither runs on studio.css. */
const irisSrc = read(join(DELTA_DIR, 'iris.css'));
const irisRules = rulesOf(irisSrc);

check('iris.css: the file has at least one rule per decoration the plan names', () => {
	const sels = irisRules.map((r) => r.sel).join('\n');
	for (const c of ['cm-kicker', 'cm-spec', 'cm-prose h2', 'cm-term__title', 'cm-search__icon', 'cm-msg__header', 'cm-hero__title--caret', 'cm-cursor', 'cm-header__prompt']) {
		assert(sels.includes(c), `no rule mentions .${c}`);
	}
	return true;
});

check('iris.css: the iris button takes the radius, and the void button stays square', () => {
	/* components.css pins `.cm-btn` to a zero-length radius and run.mjs holds
	   that pin, so the rule there can never name a token. The style that wants
	   rounded buttons therefore has to say so in this file - and the pair has
	   to be checked together, because either half alone is meaningless: a
	   `var(--radius)` here with a non-zero void radius would round void too,
	   and a square void button with no rule here leaves iris's one square
	   control among rounded ones. */
	const btn = irisRules.find((r) => /\.cm-btn\s*$/.test(r.sel.trim()));
	assert(btn, 'iris.css has no `.cm-btn` rule, so iris buttons stay square while its inputs round');
	assert(/border-radius:\s*var\(--radius\)/.test(btn.body),
		'the iris button rule does not take `var(--radius)`');
	const voidTokens = read('src/styles/tokens.css');
	const root = /:root\s*\{([^}]*)\}/.exec(voidTokens);
	assert(root, 'tokens.css has no bare :root block');
	assert(/--radius:\s*0(?:[a-z]+)?\s*;/.test(root[1]),
		'void --radius is not zero, so the iris button rule would round void too');
	return true;
});

/* ---------------- the checks must bite ---------------- */
/* Each mutant is a real sheet with one thing broken, evaluated by the same
   predicates. A mutant that does not fail is a hole in the suite. The
   mutations are injected into the first rule so they work on any delta
   sheet, not just iris's text. */
function mutantsFor(file, src, known) {
	const label = file.replace(/\.css$/, '');
	const PREFIX = `:where([data-cm-style='${label}'])`;
	const colour = (rs) => {
		for (const r of rs) for (const d of declsOf(r.body)) if (COLOUR_PROPS.has(d.prop)) return `${d.prop} in ${r.sel}`;
		return null;
	};
	const px = (rs) => {
		for (const r of rs) {
			for (const d of declsOf(r.body)) {
				const v = d.value.replace(/var\(\s*--[a-z0-9-]+/gi, 'var(--token');
				if (DIMENSION.test(v)) return `${d.prop}: ${d.value}`;
			}
		}
		return null;
	};
	const noPrefix = (rs) => {
		for (const r of rs) for (const p of selParts(r.sel)) if (!p.startsWith(PREFIX)) return p;
		return null;
	};
	const undeclared = (rs) => {
		for (const r of rs) {
			for (const d of declsOf(r.body)) {
				for (const m of d.value.matchAll(/var\(\s*(--[a-z0-9-]+)/gi)) if (!known.has(m[1])) return m[1];
			}
		}
		return null;
	};
	const physical = (rs) => {
		for (const r of rs) for (const d of declsOf(r.body)) if (PHYSICAL.some((re) => re.test(d.prop))) return d.prop;
		return null;
	};
	const literal = (rs) => {
		for (const r of rs) {
			for (const d of declsOf(r.body)) {
				for (const re of COLOUR_LITERAL) if (re.test(d.value)) return `${d.prop}: ${d.value}`;
			}
		}
		return null;
	};
	return [
		['a colour property', (s) => insertIntoFirstRule(s, 'color: #fff;'), colour],
		['a px literal', (s) => insertIntoFirstRule(s, 'column-gap: 8px;'), px],
		['a selector without the prefix', (s) => {
			/* Remove the prefix from the first rule's selector, not from the
			   text: a comment quoting the prefix would otherwise swallow the
			   mutation and the probe would pass vacuously. */
			const first = rulesOf(s).find((r) => r.sel.includes(PREFIX));
			if (!first) return s;
			return s.replace(first.sel.trim(), first.sel.trim().replace(PREFIX, ''));
		}, noPrefix],
		['an undeclared var()', (s) => insertIntoFirstRule(s, 'column-gap: var(--no-such-token);'), undeclared],
		['a physical property', (s) => insertIntoFirstRule(s, 'margin-left: 0;'), physical],
		['a colour literal', (s) => insertIntoFirstRule(s, 'outline-color: rgb(1, 2, 3);'), literal],
	];
}

for (const file of deltaFiles) {
	const src = read(join(DELTA_DIR, file));
	const known = knownFor(file.replace(/\.css$/, ''));
	for (const [name, mutate, expect] of mutantsFor(file, src, known)) {
		check(`${file}: mutant — ${name} is caught`, () => {
			const m = mutate(src);
			assert(m !== src, 'the mutation did not change the file — the probe is vacuous');
			const rs = rulesOf(m);
			const err = expect(rs);
			assert(err, `the mutant survived: ${name}`);
			return true;
		});
	}
}

/* ---------------- the checks must bite ---------------- */
/* The mirror of the literal check: if `0` were rejected, a delta sheet could
   not use `column-gap: 0` and the check above would be lying about what it
   permits. Once, not per file: it tests the predicate, not a sheet. */
check('a bare 0 is accepted where a length would be (the rule is not vacuous)', () => {
	assert(!DIMENSION.test('0'), 'the dimension pattern rejects a bare 0');
	assert(DIMENSION.test('8px'), 'the dimension pattern accepts px');
	assert(!DIMENSION.test('var(--space-2)'), 'the dimension pattern reads a var() as a literal');
	return true;
});

/* ---------------- result ---------------- */
globalThis.__cmStyleResults = { passed, failed: failures.length };
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
	for (const [n, m] of failures) console.error(`  FAIL ${n}: ${m}`);
	process.exitCode = 1;
}