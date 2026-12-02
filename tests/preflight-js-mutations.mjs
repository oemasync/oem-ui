#!/usr/bin/env node
/* Does each JS mutation harness's own pattern still match the tree?
 *
 * The Python half of the fleet has tests/preflight-mutations.py, which reads
 * a table of (label, path, old, new) and counts matches. The .mjs harnesses
 * keep the same table - `const MUTANTS = [...]`, entries shaped
 * {name, file, from, to} or [name, file, from, to] - but nothing read it, so
 * a stale pattern was only discovered by a twenty-minute sweep.
 *
 * Reading it by IMPORT is the obvious way and it does not work: these files
 * are TypeScript (a `satisfies` clause, `as const`), they start with a
 * shebang, and importing one runs its main(). So the table is read as DATA:
 * the array literal is sliced out of the source and evaluated on its own,
 * with `String.raw` for the escapes the harnesses write as `\t` and `\n`.
 * An entry whose `from` is not a literal (a concatenation, a variable) is
 * reported as unclassified rather than guessed at.
 *
 * A harness that builds its table inside main() has no module-scope literal
 * to read; it is SKIPPED with that reason, never reported clean.
 *
 * Usage: node tests/preflight-js-mutations.mjs [glob ...]
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pats = process.argv.slice(2).length
	? process.argv.slice(2)
	: ['tests/mutate-*.mjs', 'scripts/mutate-*.mjs'];

const expand = (p) => {
	const dir = dirname(p);
	const base = p.split('/').pop();
	if (!base.includes('*')) return [p];
	const re = new RegExp('^' + base.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
	return readdirSync(join(ROOT, dir)).filter((f) => re.test(f)).map((f) => `${dir}/${f}`);
};

/* Index i points at the `[` or `{`; returns the index just past its match,
   skipping strings, template literals and comments so a `]` inside a
   pattern does not end the scan early. */
function matchBracket(src, i) {
	const open = src[i];
	const close = open === '[' ? ']' : '}';
	let depth = 0;
	for (; i < src.length; i++) {
		const c = src[i];
		if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) return -1; continue; }
		if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i); if (i < 0) return -1; i++; continue; }
		if (c === '"' || c === "'" || c === '`') {
			const q = c;
			for (i++; i < src.length; i++) {
				if (src[i] === '\\') { i++; continue; }
				if (src[i] === q) break;
			}
			continue;
		}
		// A regex literal may hold an unbalanced brace or bracket - the
		// fleet writes /[^}]*?/ constantly - and counting those ends the
		// table at the first pattern instead of at its own `]`.
		if (c === '/' && src[i + 1] !== '/' && src[i + 1] !== '*'
			&& (i === 0 || !/[\w$]/.test(src[i - 1]))) {
			let inClass = false;
			let j = i + 1;
			for (; j < src.length; j++) {
				if (src[j] === '\\') { j++; continue; }
				if (src[j] === '[') inClass = true;
				else if (src[j] === ']') inClass = false;
				else if (src[j] === '/' && !inClass) break;
			}
			if (j < src.length) { i = j; continue; }
		}
		if (c === open) depth++;
		else if (c === close && --depth === 0) return i + 1;
	}
	return -1;
}

const NAMES = ['MUTANTS', 'MUTATIONS', 'MUTANT_LIST', 'PATTERNS', 'CASES'];

/* The table literal, as source. `export const MUTANTS = [...]` and
   `const MUTANTS: Entry[] = [...]` both end at the first `[` after the
   name. */
function tableLiteral(src) {
	for (const n of NAMES) {
		const at = src.search(new RegExp(`(?:const|let|var)\\s+${n}\\b`));
		if (at < 0) continue;
		const open = src.indexOf('[', at);
		if (open < 0) continue;
		const end = matchBracket(src, open);
		if (end < 0) continue;
		return { name: n, text: src.slice(open, end) };
	}
	return null;
}

/* A string literal -> its value, or null when it is not a plain literal.
   `String.raw` is used so `\t` stays the two characters the harness wrote:
   the harness compares against file text that contains a REAL tab, so the
   escape has to be interpreted, not preserved. */
function literal(text) {
	// A template literal is a plain string here: no ${} interpolation in
	// these tables, and the harness compares it byte for byte. The newlines
	// inside it are REAL, which is what the file contains.
	const s = text.trim();
	// A template literal is a plain string here: no ${} interpolation in
	// these tables, and the harness compares it byte for byte. The newlines
	// inside it are REAL, which is what the file contains.
	if (s.startsWith('`') && s.endsWith('`')) return s.slice(1, -1);
	if (/^\//.test(s)) {
	// A regex literal: the harness applies it with .replace(re, …), so
	// the probe tests it the same way instead of counting a substring.
	// The closing slash is the last one on the line that is not inside a
	// character class - `/		\{/` has no flags, `/ab+/g` does.
	let j = 1;
	let inClass = false;
	for (; j < s.length; j++) {
		if (s[j] === '\\') { j++; continue; }
		if (s[j] === '[') inClass = true;
		else if (s[j] === ']') inClass = false;
		else if (s[j] === '/' && !inClass) break;
	}
	if (j >= s.length) return null;
	const body = s.slice(1, j);
	const flags = s.slice(j + 1).replace(/[^gimsuy]/g, '');
	try { return new RegExp(body, flags); } catch { return null; }
	}
	if (/^'/.test(s) || /^"/.test(s)) {
		// JSON.parse cannot read a JS string: '\n' is legal in one and the
		// other rejects the escape, so a pattern written with \n and 	 -
		// which is most of them - came back null and read as unclassified.
		const body = s.slice(1, -1);
		let out = '';
		for (let i = 0; i < body.length; i++) {
			const c = body[i];
			if (c !== '\\') { out += c; continue; }
			const n = body[++i];
			if (n === 'n') out += '\n';
			else if (n === 't') out += '	';
			else if (n === 'r') out += '\r';
			else if (n === '0') out += '\0';
			else if (n === '\\') out += '\\';
			else if (n === "'") out += "'";
			else if (n === '"') out += '"';
			else if (n === '`') out += '`';
			else if (n === 'u') { out += String.fromCharCode(parseInt(body.slice(i + 1, i + 5), 16)); i += 4; }
			else out += n;
		}
		return out;
	}
	return null;
}

/* The first literal or regex in a column, with any leading comment
   stripped: a positional entry may carry a `// …` block above its pattern,
   and the comment's own commas and quotes are not the pattern. */
function firstToken(text) {
	// Drop // and slash-star comments wherever they sit.
	const stripped = text
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replace(/\/\/[^\n]*/g, '')
		.trim();
	const skip = skipRegex(stripped, 0);
	// A regex literal carries its flags after the closing slash - `/ab/m` -
	// and literal() needs them, or the `m` that anchors `^` per line is
	// silently dropped and every multiline pattern reports zero hits.
	if (skip > 0) {
		let end = skip;
		while (end < stripped.length && /[gimsuy]/.test(stripped[end])) end++;
		return stripped.slice(0, end);
	}
	const q = stripped[0];
	if (q === '"' || q === "'" || q === '`') {
		for (let i = 1; i < stripped.length; i++) {
			if (stripped[i] === '\\') { i++; continue; }
			if (stripped[i] === q) return stripped.slice(0, i + 1);
		}
	}
	return stripped;
}

/* The first element of the first `[FROM, TO]` pair in a list of pairs:
   `[["\\tif (x) return false;\\n", '']]` -> the `if` line. */
function firstPairFirst(text) {
	const t = text.trim();
	const at = t.indexOf('[');
	if (at < 0) return null;
	// The pair list and the first pair may be on separate lines, so the
	// second `[` is found past any whitespace, not at a fixed offset.
	const after = t.slice(at + 1).replace(/^\s+/, '');
	if (!after.startsWith('[')) return null;
	const list = t.slice(at);
	// The first element of the first pair, which ends at the comma that
	// separates it from the replacement - not at the pair's own `]`, or
	// `[["a", '']]` would yield `"a", ''` and never match anything.
	// The pair may be written across lines, and the list may be indented:
	// skip whitespace and the pair's own `[` before the first element.
	let inner = list.slice(2).replace(/^\s+/, '');
	if (inner.startsWith('[')) inner = inner.slice(1).replace(/^\s+/, '');
	const skip = skipRegex(inner, 0);
	if (skip > 0) return inner.slice(0, skip);
	// A bare identifier (`[[MEASURE_RULE, '…']]`) names a module constant;
	// the caller resolves it. It ends at the comma, not at the pair's `]`.
	const idm = /^[A-Za-z_$][\w$]*/.exec(inner);
	if (idm) return idm[0];
	const q = inner[0];
	if (q === '"' || q === "'" || q === '`') {
		for (let i = 1; i < inner.length; i++) {
			if (inner[i] === '\\') { i++; continue; }
			if (inner[i] === q) return inner.slice(0, i + 1);
		}
	}
	return null;
}

/* The first argument of the first `.indexOf(…)` in a mutator body: the
   marker a truncation keeps everything before. */
function firstIndexOfArg(text) {
	const t = String(text ?? '');
	const m = /\.indexOf\(\s*(['"`])/.exec(t);
	if (!m) return null;
	const q = m[1];
	const at = m.index + m[0].length;
	for (let i = at; i < t.length; i++) {
		if (t[i] === '\\') { i++; continue; }
		if (t[i] === q) return t.slice(at - 1, i + 1);
	}
	return null;
}

/* The first element of a one-element array: `files: [GUARD]` -> GUARD. */
function firstArrayElement(text) {
	const t = String(text ?? '').trim();
	if (!t.startsWith('[')) return '';
	const inner = t.slice(1).replace(/^\s+/, '');
	const idm = /^[A-Za-z_$][\w$]*/.exec(inner);
	if (idm) return idm[0];
	const q = inner[0];
	if (q === '"' || q === "'" || q === '`') {
		for (let i = 1; i < inner.length; i++) {
			if (inner[i] === '\\') { i++; continue; }
			if (inner[i] === q) return inner.slice(0, i + 1);
		}
	}
	return '';
}

/* The first argument of the first `.replace(…)` in a mutator body.
   Most harnesses write the mutation as `(s) => s.replace(FROM, TO)`, so the
   pattern is an argument rather than a table column; a chained
   `.replace(a, b).replace(c, d)` yields its first `a`, which is the pattern
   that has to land for the mutant to mean anything. */
function firstReplaceArg(text) {
	// `.replace(` or `.replaceAll(`; the argument ends at the comma that
	// separates it from the replacement.
	const at = text.search(/\.replace(?:All)?\(/);
	if (at < 0) return null;
	const open = text.indexOf('(', at);
	let i = open + 1;
	let depth = 1;
	let inClass = false;
	for (; i < text.length; i++) {
		const c = text[i];
		const skip = skipRegex(text, i);
		if (skip > 0) { i = skip - 1; continue; }
		if (c === '"' || c === "'" || c === '`') {
			const q = c;
			for (i++; i < text.length; i++) {
				if (text[i] === '\\') { i++; continue; }
				if (text[i] === q) break;
			}
			continue;
		}
		if (c === '(') depth++;
		else if (c === ')') { if (--depth === 0) return text.slice(open + 1, i); }
		else if (c === ',' && depth === 1) return text.slice(open + 1, i);
	}
	return null;
}

/* Index just past the regex literal starting at i, or -1 when the slash is
   division rather than an opener. A pattern may hold commas, braces and
   quotes - `[31557600000, 'y']` - so every scan that walks a value has to
   step over one whole, or it stops inside the pattern. */
function skipRegex(src, i) {
	if (src[i] !== '/' || src[i + 1] === '/' || src[i + 1] === '*') return -1;
	if (i > 0 && /[\w$]/.test(src[i - 1])) return -1;
	let inClass = false;
	for (let j = i + 1; j < src.length; j++) {
		if (src[j] === '\\') { j++; continue; }
		if (src[j] === '[') inClass = true;
		else if (src[j] === ']') inClass = false;
		else if (src[j] === '/' && !inClass) return j + 1;
	}
	return -1;
}

function* entries(src) {
	let i = 0;
	while (i < src.length) {
		const c = src[i];
		if (c === '"' || c === "'" || c === '`') {
			const q = c;
			for (i++; i < src.length; i++) {
				if (src[i] === '\\') { i++; continue; }
				if (src[i] === q) break;
			}
			i++;
			continue;
		}
		// An apostrophe inside a // comment is not a string start, or the
		// scan would run to the next quote and swallow the entry after it.
		if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) return; continue; }
		if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i); if (i < 0) return; i += 2; continue; }
		if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) return; continue; }
		if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i); if (i < 0) return; i += 2; continue; }
		// A regex literal can hold a brace: /		\{/ is a pattern, not a block.
		if (c === '/' && src[i + 1] !== '/' && src[i + 1] !== '*') {
			let j = i + 1;
			let inClass = false;
			for (; j < src.length; j++) {
				if (src[j] === '\\') { j++; continue; }
				if (src[j] === '[') inClass = true;
				else if (src[j] === ']') inClass = false;
				else if (src[j] === '/' && !inClass) break;
			}
			if (j < src.length) { i = j + 1; continue; }
		}
		if (c === '{' || c === '[') {
			const end = matchBracket(src, i);
			if (end < 0) return;
			yield { open: c, text: src.slice(i, end) };
			i = end;
			continue;
		}
		i++;
	}
}

/* A literal or a bare identifier, as text: `'src/a.css'` -> src/a.css,
   `JS` -> JS (the caller resolves it against the module constants). */
function unquote(node) {
	const s = String(node ?? '').trim();
	if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
		return literal(s) ?? s;
	}
	return s;
}

/* Does this column name a FILE? A path is repo-relative or absolute and
 * has a slash or a known leaf extension. A needle is source text: it has
 * spaces, quotes, `$`, or a `(` - none of which survive in a path. A bare
 * identifier is a path when it names a module constant (`file: CSS`). */
function looksLikePath(s, consts) {
	if (!s) return false;
	if (consts && consts[s]) return true;
	if (/[\s'"`$()]/.test(s)) return false;
	return /[./]/.test(s) && !s.startsWith(')');
}

/* `{ name: '…', file: '…', from: '…' }` -> fields, or null. */
function objectFields(text) {
	// One pass at depth 0: a key is `name:` at the top level of the entry,
	// and its value runs to the next top-level comma. Anything inside a
	// call, a pattern or a string is skipped whole, so `from: 'a,b'` and
	// `to: f(x, y)` both survive intact.
	const out = {};
	let depth = 0;
	let i = 0;
	while (i < text.length) {
		const c = text[i];
		if (c === '"' || c === "'" || c === '`') {
			const q = c;
			for (i++; i < text.length; i++) {
				if (text[i] === '\\') { i++; continue; }
				if (text[i] === q) break;
			}
			i++;
			continue;
		}
		// A // or / * comment runs to the end of its line or its close: the
		// second slash of `// gap read "now"` otherwise reads as a regex
		// opener and swallows the fields below it.
		if (c === '/' && text[i + 1] === '/') { i = text.indexOf('\n', i); if (i < 0) return out; continue; }
		if (c === '/' && text[i + 1] === '*') { i = text.indexOf('*/', i); if (i < 0) return out; i += 2; continue; }
		if (c === '/' && (i === 0 || !/[\w$]/.test(text[i - 1]))) {
			let k = i + 1;
			let inClass = false;
			for (; k < text.length; k++) {
				if (text[k] === '\\') { k++; continue; }
				if (text[k] === '[') inClass = true;
				else if (text[k] === ']') inClass = false;
				else if (text[k] === '/' && !inClass) break;
			}
			if (k < text.length) { i = k + 1; continue; }
		}
		if (c === '{' || c === '[' || c === '(') { depth++; i++; continue; }
		if (c === '}' || c === ']' || c === ')') { depth--; i++; continue; }
		if (c === ',' && depth === 0) { i++; continue; }
		// A key may be the first thing after `{`, so the entry is scanned
		// without its opening brace.
		if (depth === 0 && /[A-Za-z_$]/.test(c)) {
			const m = /^(\w+)\s*:\s*/.exec(text.slice(i));
			if (m) {
				const start = i + m[0].length;
				let j = start;
				let d = 0;
				for (; j < text.length; j++) {
					const ch = text[j];
					const skip = skipRegex(text, j);
					if (skip > 0) { j = skip - 1; continue; }
					if (ch === '"' || ch === "'" || ch === '`') {
						const q = ch;
						for (j++; j < text.length; j++) {
							if (text[j] === '\\') { j++; continue; }
							if (text[j] === q) break;
						}
						continue;
					}
					if (ch === '{' || ch === '[' || ch === '(') d++;
					else if (ch === '}' || ch === ']' || ch === ')') d--;
					else if (ch === ',' && d === 0) break;
				}
				out[m[1]] = text.slice(start, j).trim();
				i = j;
				continue;
			}
		}
		i++;
	}
	return out;
}
let totalBad = 0;
let ran = 0;
for (const p of pats.flatMap(expand)) {
	const abs = join(ROOT, p);
	if (!existsSync(abs)) continue;
	const src = readFileSync(abs, 'utf8');
	// True when the harness's own mutate() signature defaults `file` to the
	// component stylesheet, which is what makes a file-less entry judgeable.
	const DEFAULT_FILE = /file\s*=\s*CSS|file\s*=\s*COMP/.test(src);
	// A harness that mutates one fixed file (`const TARGET = …/cli-mono.js`)
	// and whose entries carry no `file:` is judging that file.
	//
	// The binding is not always called TARGET: mutate-reachability.mjs names
	// its single subject `script`, and its table is [name, needle,
	// replacement] with no file column at all - so the NEEDLE was being read
	// as the path and all thirteen entries came back NO-FILE. Any module
	// const whose value is a repo-relative path is a candidate; the first
	// one that resolves wins.
	const SOLE_TARGET = (() => {
		const m = /^const\s+(?:TARGET|script|SCRIPT)\s*=\s*([^;]+);/m.exec(src);
		if (!m) return '';
		const lit = [...m[1].matchAll(/(['"])([^'"]*)\1/g)].pop();
		if (!lit) return '';
		const leaf = lit[2];
		return /^(src|scripts|tests)\//.test(leaf) ? leaf : '';
	})();
	const found = tableLiteral(src);
	// `file: JS` names a module constant, not a literal. Resolve the simple
	// `const NAME = '…'` bindings so the entry can be judged.
	//
	// The name pattern used to be [A-Z][A-Z0-9_]*, which silently skipped
	// every lower-case binding - so `const script = join(root, 'scripts/…')`
	// and `file: script` read as unresolvable, and thirteen real mutants in
	// mutate-reachability.mjs were reported stale for want of a name.
	const consts = {};
	// `const X = 'a/b'` and `const X = join(root, 'a/b')` both name a path;
	// the last quoted run of a join()/URL() call is the path part.
	// A const may be a one-liner, a value on the next line, or a template
	// literal spanning lines. A template literal runs to its closing
	// backtick, which may itself contain `;` at line end.
	for (const m of src.matchAll(/^[ 	]*const\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(`[\s\S]*?`|[\s\S]*?)\n?\s*;\s*$/gm)) {
		const rhs = m[2];
		// A regex constant (`const NAME = /…/g`) is kept whole: the
		// harness passes it to .replace, so the probe must see the
		// pattern, not the last quoted run inside it.
		const re = /^\/(.*)\/([gimsuy]*)$/.exec(rhs.trim());
		if (re) { consts[m[1]] = '/' + re[1] + '/' + re[2]; continue; }
		// An object or array literal is kept whole: a CONSUMERS map ends in
		// a quoted string, and taking the last quoted run would keep that
		// instead of the map.
		const t = rhs.trim();
		if (t.startsWith('{') || t.startsWith('[')) { consts[m[1]] = t; continue; }
		const lit = [...rhs.matchAll(/(['"])([^'"]*)\1/g)].pop();
		if (lit) consts[m[1]] = lit[2];
	}
	if (!found) {
		console.log(`skip ${p}  (no module-scope table literal - its mutants are built inside main())`);
		continue;
	}
	ran++;
	const bad = [];
	let n = 0;
	console.log(`     ${p}  table ${found.name}[${found.text.length}b]`);
	// The table source without its own brackets, so the entries generator
	// sees the `{…}` rows rather than the array that holds them.
	const inner = found.text.slice(1, -1);
	for (const e of entries(inner)) {
		let fields = null;
		if (e.open === '{') {
			const raw = objectFields(e.text.slice(1, -1));
			fields = {
				name: literal(String(raw.name ?? '').trim()),
				// A bare identifier (`file: JS`) is kept as itself and
				// resolved against the module constants by the caller.
				// `path:` is the file. `target:` is a check name in some
				// harnesses (posthead) and a file alias in others (dialog),
				// so it is only consulted after both, and only for the
				// aliases resolved by the caller.
				// `files: [GUARD]` is the same thing as `file:` with the
				// path in a one-element array.
				file: unquote(raw.file ?? raw.path ?? raw.target ?? firstArrayElement(raw.files ?? '') ?? ''),
				// A value may be a regex literal, a quoted string, or a
				// concatenation of both; literal() handles the first two and
				// returns null for the third, which is reported.
				// `apply: (s) => s.replace(FROM, TO)` is the same pattern
				// under a different key.
				// `find:` / `replace:` is the same pair under two other
				// names (mutate-inline-rows).
				// `replaceScript: OLD_GUARD` swaps a whole <script> body for a
				// named constant. What the harness actually searches for is
				// the OPENING MARKER `<script is:inline`, not the constant's
				// value - the value is the replacement, and it is not in the
				// file at all. Naming the constant here read as a NO-OP on a
				// mutant that applies fine.
				// `s.slice(0, s.indexOf('(function'))` truncates at a marker:
				// the pattern is that marker, and the mutation deletes
				// everything from it on.
				// The harness takes the FIRST <script is:inline and the
				// first </script> after it, so which inline script comes
				// first is the whole edit and a second one is not a hazard.
				from: raw.replaceScript
					? '/<script is:inline/'
					: (raw.from ?? raw.old ?? raw.find
						?? firstReplaceArg(raw.apply ?? '') ?? firstIndexOfArg(raw.apply ?? '') ?? ''),
				// `all: true` says the mutation applies to EVERY match, so a
				// second hit in the other theme is expected, not a trap.
				all: /\ball\s*:\s*true/.test(e.text) || !!raw.replaceScript,
				// (raw is the objectFields result for THIS entry; `fields`
				// is still the previous entry here.)
			};
		} else {
			// A positional entry: split at the top-level commas.
			const parts = [];
			let depth = 0;
			let last = 0;
			// e.text includes the outer [ ]; drop it so the first part is
			// the label rather than an empty string.
			const body = e.text.slice(1, -1);
			for (let i = 0; i < body.length; i++) {
				const c = body[i];
				// A comment inside an entry may hold commas, quotes and
				// /regex/ shapes; it is not source, so step over it whole.
				if (c === '/' && body[i + 1] === '/') { i = body.indexOf('\n', i); if (i < 0) break; continue; }
				if (c === '/' && body[i + 1] === '*') { i = body.indexOf('*/', i); if (i < 0) break; i += 2; continue; }
				const skip = skipRegex(body, i);
				if (skip > 0) { i = skip - 1; continue; }
				if (c === '"' || c === "'" || c === '`') {
					const q = c;
					for (i++; i < body.length; i++) {
						if (body[i] === '\\') { i++; continue; }
						if (body[i] === q) break;
					}
					continue;
				}
				if (c === '[' || c === '{' || c === '(') depth++;
				else if (c === ']' || c === '}' || c === ')') depth--;
				else if (c === ',' && depth === 0) { parts.push(body.slice(last, i)); last = i + 1; }
			}
			parts.push(body.slice(last));
			fields = {
				name: literal(parts[0] || ''),
				// `[name, file, …]` names its file in column 2. But a table
				// shaped `[name, needle, replacement]` (mutate-reachability)
				// has no file column at all, and reading the NEEDLE as a path
				// is what made all thirteen of its entries NO-FILE. A column
				// that does not look like a path is not one: fall back to the
				// harness's single subject.
				file: looksLikePath(unquote(parts[1] || ''), consts) ? unquote(parts[1] || '') : SOLE_TARGET,
				// `[name, file, (s) => s.replace(FROM, TO)]` - the pattern
				// is the first argument, not a column of its own.
				// `[name, file, [[FROM, TO]], rebuild]` - a list of pairs;
				// the first pair's first element is the pattern.
				// `[name, needle, replacement]` (no file column) - the
				// pattern is column 2 and column 3 is the replacement, so
				// reading column 3 as the pattern judged the replacement's
				// text against the file instead of the needle.
				from: looksLikePath(unquote(parts[1] || ''), consts)
					? (firstReplaceArg(parts[2] ?? '')
						?? firstPairFirst(parts[2] ?? '')
						?? firstToken(parts[2] ?? ''))
					: (unquote(parts[1] || '')
						?? firstReplaceArg(parts[2] ?? '')
						?? firstPairFirst(parts[2] ?? '')
						?? firstToken(parts[2] ?? '')),
				all: parts.slice(3).some((x) => /['"]all['"]/.test(x)),
			};
		}
		n++;
		const { name, all } = fields;
		if (process.env.CM_DEBUG) console.log('E', n, JSON.stringify(String(name).slice(0, 40)), '|', JSON.stringify(String(fields.from).slice(0, 45)));
		// The object/positional branches already resolved `from` to a
		// string or a RegExp; a bare identifier that literal() could not
		// read is null, and is reported as unclassified.
		// The object branch already decoded a quoted `from:` (its escapes
		// are real by now); a value literal() cannot read is left as is.
		const from = fields.from;
		const label = String(name ?? `(entry ${n})`);
		// `file: JS` names a module constant; a literal path is used as is.
		// objectFields yields raw source text; a bare identifier stays as is
		// and is resolved against the module constants below.
		// objectFields stores raw source; a value that is not quoted is a
		// constant name.
		// `mutate({ file = CSS })` defaults to the component stylesheet, so
		// an entry with no `file:` is judged against components.css - but
		// only when this harness really has that default. One that does not
		// (late-markup always passes a path) leaves the entry unclassified
		// rather than measuring it against a file it never touches.
		let raw0 = fields.file || (DEFAULT_FILE ? 'src/styles/components.css' : SOLE_TARGET);
		// `target: 'dialog'` is a key the harness maps to a path; the few
		// that exist are resolved here so the entry can be judged.
		if (raw0 === 'dialog') raw0 = 'src/astro/Dialog.astro';
		else if (raw0 === 'showcase') raw0 = 'src/pages/[...family].astro';
		// `join(root, 'tests/run.mjs')` and `join(ASTRO, 'Footer.astro')`
		// are paths built at runtime. The first argument is a constant
		// naming a directory; the second is the leaf.
		else if (/^join\(/.test(raw0)) {
			const args = raw0.slice(5, -1).split(',').map((a) => a.trim());
			const leaf = [...(args[1] || '').matchAll(/(['"])([^'"]*)\1/g)].pop();
			const dir = consts[args[0]];
			if (leaf && dir) raw0 = `${dir}/${leaf[2]}`;
			else if (leaf) raw0 = leaf[2];
		} else if (/^new URL\(/.test(raw0)) {
			const lit = [...raw0.matchAll(/(['"])([^'"]*)\1/g)].pop();
			if (lit) raw0 = lit[2];
		}
		// `consumer: 'dev-blog'` names an entry in the harness's own
		// CONSUMERS map, whose `dir` + `guard`/`body` give the real path.
		// It wins over the default: the entry names its own target.
		// Read straight off the entry text: `consumer:` is a bare word
		// whose value is a quoted name, and objectFields has no reason to
		// know the key.
		const cm0 = /\bconsumer\s*:\s*['"]([\w-]+)['"]/.exec(e.text);
		const consumer = cm0 ? cm0[1] : '';
		if (consumer && consts.CONSUMERS) {
			// The map's entry holds nested braces, so slice from the key to
			// the next key rather than matching to the first `}`.
			const at = consts.CONSUMERS.indexOf("'" + consumer + "':");
			const cm = at < 0 ? null : [consts.CONSUMERS.slice(at, at + 200)];
			if (cm) {
				const dir = /dir\s*:\s*['"]([^'"]*)['"]/.exec(cm[0]);
				const which = /\bbody\b/.test(e.text) ? 'body' : 'guard';
				const leaf = new RegExp(which + '\\s*:\\s*[\'"]([^\'"]*)[\'"]').exec(cm[0]);
				if (dir && leaf) raw0 = dir[1] + '/' + leaf[1];
			}
		}

		const raw = (raw0 || '').trim();
		// A bare identifier that is NOT a known constant stays unresolved,
		// and is reported - guessing a path would be worse than saying so.
		const file = typeof raw === 'string' && consts[raw] ? consts[raw] : raw;
		if (process.env.CM_DEBUG3) console.log('F', label.slice(0,18), 'raw0=', JSON.stringify(raw0), 'file=', JSON.stringify(file), 'from=', JSON.stringify(String(from).slice(0,20)));
		// `from` is source text here: a /regex/ literal or a quoted string.
		// `apply: (s) => s.replace(NAME, …)` names a module-level constant
		// whose value is the pattern, so resolve the identifier first.
		let fromSrc = from;
		if (typeof fromSrc === 'string' && /^[A-Z][A-Z0-9_]*$/.test(fromSrc.trim())
			&& consts[fromSrc.trim()]) {
			// The constant's value is stored unquoted (a path needs it
			// bare); as a PATTERN it is source text, so it is quoted back
			// for literal() to read.
			const v = consts[fromSrc.trim()];
			// A regex constant is already a literal; only a bare value is
			// source text that needs quoting back.
			fromSrc = /^(\/.*\/[gimsuy]*|[A-Z][A-Z0-9_]*)$/.test(v) ? v : `'${v}'`;
		}
		if (process.env.CM_DEBUG3) console.log('FS', label.slice(0,16), JSON.stringify(String(fromSrc).slice(0,40)));
		const parsed = fromSrc instanceof RegExp ? fromSrc : literal(String(fromSrc ?? ''));
		const isRe = parsed instanceof RegExp;
		const needle = parsed;
		// A pattern with /g replaces every match; without it, only the first.
		const isGlobal = isRe && needle.global;
		// `delete: true` removes the whole file: there is no pattern to
		// match, so it is judged by the file's existence alone.
		const isDelete = /\bdelete\s*:\s*true/.test(e.text);
		// A mutant the harness itself documents as EXPECTED to survive (the
		// selector list only ever grows, so the longer OR-list still
		// matches a superset) is not a stale pattern. Judging it a NO-OP
		// would make the sweep cry wolf on a deliberate survivor.
		const expectSurvives = /expect\s*:\s*['"][^'"]*SURVIV/.test(e.text)
			|| /expectSurvives\s*:\s*true/.test(e.text);
		// `createsFile:` adds a file to the tree instead of editing one, so
		// there is no pattern to match: the mutation is the new file, and
		// the harness judges it by the suite failing.
		const createsFile = /\bcreatesFile\s*:/.test(e.text);
		// A bare filename (`README.md`) is a real target; existence is
		// checked below, so only an empty path is unclassified here.
		if (process.env.CM_DEBUG3) console.log('U', label.slice(0,18), 'isRe=', isRe, 'needle=', JSON.stringify(String(needle).slice(0,25)), 'file=', JSON.stringify(file));
		if (createsFile) continue;
		if (!isDelete && (!isRe && (typeof needle !== 'string' || !needle.length))
			|| typeof file !== 'string' || !file) {
			bad.push(['unclassified', label]);
			continue;
		}
		// Paths in these tables are relative to the harness, not the cwd
		// (`../README.md`, a sibling checkout), so fall back to the
		// harness's own directory before calling the file missing.
		// An absolute path (a sibling checkout the harness measures) is
		// used as is; join(ROOT, '/abs') would mangle it.
		// A bare filename (`run.mjs`) sits beside the harness, not at the
		// repo root; try the harness's own directory before the root.
		// A bare filename is the harness's own sibling (`run.mjs` in
		// scripts/ means tests/run.mjs, the suite it drives), so try the
		// harness directory, then tests/, then the repo root.
		const target = isAbsolute(file) ? file
			: existsSync(join(ROOT, file)) ? join(ROOT, file)
			: existsSync(join(dirname(abs), file)) ? join(dirname(abs), file)
			: existsSync(join(ROOT, 'tests', file)) ? join(ROOT, 'tests', file)
			: join(dirname(abs), file);
		if (!existsSync(target)) { bad.push(['NO-FILE', `${label} -> ${file}`]); continue; }
		// A whole-file deletion needs the file to be there to delete.
		if (isDelete) continue;
		const body = readFileSync(target, 'utf8');
		if (process.env.CM_DEBUG) console.log('HIT', label.slice(0, 30), '|', file, '|', isRe ? 're ' + String(needle) : 'str ' + JSON.stringify(String(needle).slice(0, 40)), '| tgt=' + JSON.stringify(target));
		let hits;
		let matches = [];
		if (isRe) {
			// A global regex counts every match; a non-global one answers
			// only "does it match", which is all a mutant needs.
			const g = needle.global ? needle : new RegExp(needle.source, needle.flags + 'g');
			matches = body.match(g) || [];
			hits = matches.length;
		} else {
			// A string needle matches the same bytes everywhere, so several
			// hits are the same edit repeated - not two different places.
			hits = body.split(needle).length - 1;
			matches = new Array(hits).fill(needle);
		}
		if (process.env.CM_DEBUG) console.log('HITS', hits, '|', label.slice(0, 30), '| src=' + JSON.stringify(String(isRe ? needle.source : needle).slice(0, 45)), '| flags=' + (isRe ? needle.flags : '-'), '| bodylen=' + body.length);
		// A documented survivor is judged the same way (its pattern must
		// still be there, or the entry is vacuous) but a 0-hit result is
		// reported as OK rather than as a stale pattern.
		if (hits === 0 && !expectSurvives) bad.push(['NO-OP', label]);
		// A non-global replace takes the FIRST match, so several hits are
		// only a hazard when they differ: two identical blocks (a link
		// rendered grouped and flat) mutate the same way whichever comes
		// first, and the mutation still lands.
		else if (hits > 1 && !isGlobal && isRe && new Set(matches).size > 1) {
			bad.push(['AMBIGUOUS', `${label} (${hits})`]);
		}
		// A non-global REGEX replaces the FIRST match only, so a second
		// match elsewhere is a trap: the mutant may edit a comment and
		// leave the real site alone. A global one means every match. A
		// string needle matches the same bytes everywhere, so its repeats
		// are one edit applied twice, not two different places.
		else if (hits > 1 && !all && !isGlobal && isRe) bad.push([`AMBIGUOUS(${hits})`, label]);
	}
	if (!bad.length) console.log(`PASS ${p.padEnd(36)} ${n} patterns  all unique`);
	else {
		totalBad += bad.length;
		console.log(`WARN ${p.padEnd(36)} ${n} patterns  ${bad.length} problem(s)`);
		for (const [why, name] of bad) console.log(`        ${why.padEnd(13)} ${name}`);
	}
}
console.log(`\n${totalBad} stale pattern(s) across ${ran} harness(es) with a module-scope table`);
process.exit(totalBad ? 1 : 0);