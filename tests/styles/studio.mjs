#!/usr/bin/env node
/**
 * oem-ui — studio.css, the delta file, checked as a contract.
 *
 * WHY THIS FILE EXISTS. studio.css is the one stylesheet whose whole job
 * is to add no specificity and no colour, so that a consumer can load it
 * after components.css and the forced-colors block at the end of that
 * file keeps the last word. Both properties are invisible in a diff and
 * invisible in a screenshot: a rule with `:where()` missing still paints
 * the right thing in the light theme, and a `color: red` still paints
 * the right thing until the page is viewed in Windows High Contrast.
 * So they are parsed and asserted here, per declaration.
 *
 * WHAT IS ASSERTED, per rule:
 *   - the selector list, split on top-level commas, has the
 *     `:where([data-cm-style='studio'])` prefix on EVERY part;
 *   - no colour property (color, background*, border-color, outline-color,
 *     fill, stroke, box-shadow, text-decoration-color, caret-color,
 *     column-rule-color, ...);
 *   - no colour literal anywhere (hex, rgb(), rgba(), hsl(), hsla(),
 *     color(), lab(), oklch(), named colours);
 *   - no absolute length or time literal (px, rem, em, ms, s, ch, lh, ...)
 *     — a bare `0` is the identity and is allowed;
 *   - every var() names a token declared in tokens.css or in
 *     styles/studio.tokens.css — there is no pending-hooks allowlist:
 *     the kit hooks were declared in every style first, so a var()
 *     naming an undeclared token is a plain error;
 *   - no physical property (left, right, margin-left, padding-left,
 *     top/bottom, ...). Logical properties only;
 *   - the display voice: studio.css gives the page and terminal titles
 *     `--font-display` at `--display-weight`, the two hooks tokens.css
 *     declares at void values so the voice exists in every style.
 *
 * The checks are then shown to BITE: in-memory mutations of the real
 * file (a colour property, a px literal, a selector without the
 * prefix, an undeclared var) must each produce a named failure. A
 * suite that has never been seen red is a claim about the instrument,
 * not the file.
 *
 * Run on its own (`node tests/styles/studio.mjs`) or through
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
	if (!cond) throw new Error(msg);
}

/* ---------------- parsing ---------------- */
/* A small CSS reader, not a framework: the file is a flat list of
   `selector { decls }` rules with comments, which is all studio.css is
   by contract. Anything it cannot parse it reports, so a construct
   that would slip past the reader fails loudly instead of passing
   quietly. */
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
   run.mjs rejects these, and studio.css must not be the file that
   breaks it */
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

const PREFIX = ":where([data-cm-style='studio'])";

/* ---------------- the files under test ---------------- */
const cssPath = 'src/styles/styles/studio.css';
const src = read(cssPath);

/* tokens.css plus studio.tokens.css are the authority for declared
   names. The kit hooks live in all three, so no allowlist is needed:
   a var() naming an undeclared token is a plain error here. */
const declared = new Set();
for (const m of read('src/styles/tokens.css').matchAll(/^\s*(--[a-z0-9-]+)\s*:/gim)) declared.add(m[1]);
const studioTokens = 'src/styles/styles/studio.tokens.css';
const studioDeclared = new Set();
if (existsSync(join(root, studioTokens))) {
	for (const m of read(studioTokens).matchAll(/^\s*(--[a-z0-9-]+)\s*:/gim)) studioDeclared.add(m[1]);
}
const known = new Set([...declared, ...studioDeclared]);

let rules = [];
check('studio.css parses into rules', () => {
	rules = rulesOf(src);
	assert(rules.length > 0, 'no rules parsed — the reader or the file is empty');
	return true;
});

check('every selector part carries the :where([data-cm-style=\'studio\']) prefix', () => {
	const bad = [];
	for (const r of rules) {
		for (const p of selParts(r.sel)) {
			if (!p.startsWith(PREFIX)) bad.push(p);
		}
	}
	assert(bad.length === 0, `selectors without the prefix: ${bad.join(' | ')}`);
	return true;
});

check('no colour property is declared', () => {
	const bad = [];
	for (const r of rules) for (const d of declsOf(r.body)) if (COLOUR_PROPS.has(d.prop)) bad.push(`${r.sel} { ${d.prop} }`);
	assert(bad.length === 0, `colour properties: ${bad.join(' | ')}`);
	return true;
});

check('no colour literal appears in any value', () => {
	const bad = [];
	for (const r of rules) {
		for (const d of declsOf(r.body)) {
			for (const re of COLOUR_LITERAL) if (re.test(d.value)) bad.push(`${r.sel} { ${d.prop}: ${d.value} }`);
		}
	}
	assert(bad.length === 0, `colour literals: ${bad.join(' | ')}`);
	return true;
});

check('no length or time literal appears in any value (a bare 0 is fine)', () => {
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

check('every var() names a declared token', () => {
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

check('no physical directional property is declared', () => {
	const bad = [];
	for (const r of rules) {
		for (const d of declsOf(r.body)) {
			if (PHYSICAL.some((re) => re.test(d.prop))) bad.push(`${r.sel} { ${d.prop} }`);
		}
	}
	assert(bad.length === 0, `physical properties: ${bad.join(' | ')}`);
	return true;
});

check('the studio button takes the radius, and the void button stays square', () => {
	/* components.css pins `.cm-btn` to a zero-length radius and run.mjs
	   holds that pin, so the rule there can never name a token. The
	   style that wants rounded buttons therefore has to say so in
	   this file - and the pair has to be checked together, because
	   either half alone is meaningless: a `var(--radius)` here with a
	   non-zero void radius would round void too, and a square void
	   button with no rule here leaves studio's one square control
	   among rounded ones. */
	const btn = rules.find((r) => /\.cm-btn\s*$/.test(r.sel.trim()));
	assert(btn, 'studio.css has no `.cm-btn` rule, so studio buttons stay square while its inputs round');
	assert(/border-radius:\s*var\(--radius\)/.test(btn.body),
		'the studio button rule does not take `var(--radius)`');
	const voidTokens = read('src/styles/tokens.css');
	const rootBlock = /:root\s*\{([^}]*)\}/.exec(voidTokens);
	assert(rootBlock, 'tokens.css has no bare :root block');
	assert(/--radius:\s*0(?:[a-z]+)?\s*;/.test(rootBlock[1]),
		'void --radius is not zero, so the studio button rule would round void too');
	return true;
});

check('the display voice takes the display hooks, and void declares them', () => {
	/* The title rule is the reason --font-display/--display-weight
	   exist in every style. If the rule named a font directly, or
	   the tokens were not declared at void values, a void page would
	   either lose the voice or invent one. */
	const voice = rules.find((r) => r.sel.includes('.cm-pagehead__title'));
	assert(voice, 'studio.css has no display-voice rule for the page title');
	assert(/font-family:\s*var\(--font-display\)/.test(voice.body),
		'the page title does not take `var(--font-display)`');
	assert(/font-weight:\s*var\(--display-weight\)/.test(voice.body),
		'the page title does not take `var(--display-weight)`');
	const voidTokens = read('src/styles/tokens.css');
	assert(/--font-display:/.test(voidTokens), 'tokens.css does not declare --font-display');
	assert(/--display-weight:/.test(voidTokens), 'tokens.css does not declare --display-weight');
	return true;
});

check('a bare 0 is accepted where a length would be (the rule is not vacuous)', () => {
	/* the mirror of the literal check: if `0` were rejected, the file
	   could not use `column-gap: 0` and the check above would be lying
	   about what it permits */
	assert(!DIMENSION.test('0'), 'the dimension pattern rejects a bare 0');
	assert(DIMENSION.test('8px'), 'the dimension pattern accepts px');
	assert(!DIMENSION.test('var(--space-2)'), 'the dimension pattern reads a var() as a literal');
	return true;
});

/* ---------------- the checks must bite ---------------- */
/* Each mutant is the real file with one thing broken, evaluated by
   the same predicates. A mutant that does not fail is a hole in the
   suite. */
function mutant(name, mutate, expect) {
	check(`mutant: ${name} is caught`, () => {
		const m = mutate(src);
		assert(m !== src, 'the mutation did not change the file — the probe is vacuous');
		const rs = rulesOf(m);
		const err = expect(rs);
		assert(err, `the mutant survived: ${name}`);
		return true;
	});
}

mutant('a colour property', (s) => s.replace("border-radius: var(--radius-pill); }", "border-radius: var(--radius-pill); color: #fff; }"), (rs) => {
	for (const r of rs) for (const d of declsOf(r.body)) if (COLOUR_PROPS.has(d.prop)) return `${d.prop} in ${r.sel}`;
	return null;
});

mutant('a px literal', (s) => s.replace("border-radius: var(--radius); }", "border-radius: 8px; }"), (rs) => {
	for (const r of rs) {
		for (const d of declsOf(r.body)) {
			const v = d.value.replace(/var\(\s*--[a-z0-9-]+/gi, 'var(--token');
			if (DIMENSION.test(v)) return `${d.prop}: ${d.value}`;
		}
	}
	return null;
});

mutant('a selector without the prefix', (s) => s.replace(":where([data-cm-style='studio']) .cm-btn {", '.cm-btn {'), (rs) => {
	for (const r of rs) for (const p of selParts(r.sel)) if (!p.startsWith(PREFIX)) return p;
	return null;
});

mutant('an undeclared var()', (s) => s.replace("border-radius: var(--radius); }", "border-radius: var(--no-such-token); }"), (rs) => {
	for (const r of rs) {
		for (const d of declsOf(r.body)) {
			for (const m of d.value.matchAll(/var\(\s*(--[a-z0-9-]+)/gi)) if (!known.has(m[1])) return m[1];
		}
	}
	return null;
});

mutant('a physical property', (s) => s.replace("border-radius: var(--radius); }", "margin-left: 0; border-radius: var(--radius); }"), (rs) => {
	for (const r of rs) for (const d of declsOf(r.body)) if (PHYSICAL.some((re) => re.test(d.prop))) return d.prop;
	return null;
});

mutant('a colour literal', (s) => s.replace("border-radius: var(--radius); }", "border-radius: var(--radius); outline-color: rgb(1, 2, 3); }"), (rs) => {
	for (const r of rs) {
		for (const d of declsOf(r.body)) {
			for (const re of COLOUR_LITERAL) if (re.test(d.value)) return `${d.prop}: ${d.value}`;
		}
	}
	return null;
});

/* ---------------- result ---------------- */
globalThis.__cmStyleResults = { passed, failed: failures.length };
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
	for (const [n, m] of failures) console.error(`  FAIL ${n}: ${m}`);
	process.exitCode = 1;
}
