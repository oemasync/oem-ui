#!/usr/bin/env node
// Measure WCAG 2.x contrast for every ink tier against every surface token
// in each palette file, per theme block. No dependencies.
//
// `src/styles/tokens.css` is the document palette (the `void` style); every
// `src/styles/styles/*.tokens.css` is a style palette (today: `iris`). The
// two are parsed by the same code and reported with the same table shape, so
// a style's numbers are directly comparable with void's.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const TOKENS = path.resolve(ROOT, 'src/styles/tokens.css');
const STYLE_DIR = path.resolve(ROOT, 'src/styles/styles');

/* ---------- block discovery ---------- */
// A theme block is any rule block whose body declares --bg. This picks up
// the document themes, the scoped [data-cm-theme] blocks and the print block
// without naming them, so a new theme block is measured automatically.
//
// Classification is POSITIONAL first: a block inside `@media print` is the
// print block whatever its selector says, because a style's print block
// repeats the document selectors (and a `[data-cm-theme]` one) with the light
// values. Testing the selector text alone called iris's dark block "print"
// (its `:not([data-theme='light'])` mentions light) and its real print block
// a second scoped dark. `:not(...)` is stripped before the light test for the
// same reason.
function printRange(src) {
	const printAt = src.indexOf('@media print');
	if (printAt === -1) return { printAt, printEnd: -1 };
	const open = src.indexOf('{', printAt);
	let depth = 0;
	let printEnd = -1;
	for (let i = open; i < src.length; i++) {
		if (src[i] === '{') depth++;
		else if (src[i] === '}' && --depth === 0) { printEnd = i; break; }
	}
	return { printAt, printEnd };
}

function classifyBlock(sel, mIndex, printAt, printEnd) {
	// Only the FIRST selector of a list decides the label: a style's
	// document block lists its scoped twin after a comma, and reading the
	// whole list called the document light block "scoped".
	const first = sel.split(',')[0].trim();
	const bare = first.replace(/:not\([^)]*\)/g, '');
	const styled = /data-cm-style=/.test(sel);
	const inPrint = printAt !== -1 && mIndex > printAt && (printEnd === -1 || mIndex < printEnd);
	// A style's document blocks carry the theme in `data-theme`; its scoped
	// blocks carry it in `data-cm-theme` under a style ancestor. Void has
	// no style attribute, so its two `[data-cm-theme]` blocks are document
	// blocks and keep the labels they always had. Void's print selector
	// names dark and light across the list, which is the other print test.
	const cmScoped = /data-cm-theme=/.test(bare);
	const docLight = sel.includes("data-theme='light'");
	const docDark = sel.includes("data-theme='dark'");
	// Void's print selector is the document one repeated with all three
	// theme values (`:root, :root[data-theme='dark'],
	// :root[data-theme='light']`). A style's print block is positional,
	// so the text test is void's alone.
	const voidPrint = !styled && docLight && docDark;
	if (voidPrint || (styled && inPrint)) return 'print';
	if (cmScoped && /data-cm-theme='dark'/.test(bare)) return 'dark (scoped)';
	if (cmScoped && /data-cm-theme='light'/.test(bare)) return 'light (scoped)';
	if (/data-theme='light'/.test(bare)) return 'light';
	return 'dark';
}

function parsePalette(src) {
	const blocks = [];
	// `@media print {` … its matching close: the wrapper's own position and
	// its extent decide `print`, so no inner selector has to be recognised.
	const { printAt, printEnd } = printRange(src);
	for (const m of src.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
		const body = m[2].replace(/\/\*[\s\S]*?\*\//g, '');
		if (!/--bg\s*:/.test(body)) continue;
		const sel = m[1].replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\s+/g, ' ').trim();
		// Classify on the selector TEXT, with `:not(...)` stripped, exactly as
		// before — except that a style's print block is recognised by its
		// POSITION inside `@media print` instead of by mentioning both
		// `data-theme` values. That one change is the whole fix: iris's dark
		// selector contains `data-theme='light'` inside its `:not()`, which
		// the old text test read as "print", and its real print block was
		// then a second scoped dark. Void mentions both values in its print
		// selector and has no `@media print` collision, so its labels — and
		// its output — are unchanged.
		const label = classifyBlock(sel, m.index, printAt, printEnd);

		const decls = {};
		for (const d of body.matchAll(/--([a-zA-Z0-9-]+)\s*:\s*([^;]+);/g)) {
			decls[d[1]] = d[2].trim();
		}
		blocks.push({ label, sel, decls });
	}

	// De-duplicate identical (label+body) blocks, keep first.
	const seen = new Set();
	const uniq = [];
	for (const b of blocks) {
		const key = b.label + '|' + JSON.stringify(b.decls);
		if (seen.has(key)) continue;
		seen.add(key);
		uniq.push(b);
	}
	return uniq;
}

/* ---------- colour parsing ---------- */
function parseHex(h) {
	h = h.trim().replace(/^#/, '');
	if (h.length === 3) h = h.split('').map((c) => c + c).join('');
	if (h.length === 4) h = h.split('').map((c) => c + c).join('');
	if (h.length === 6) {
		return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
	}
	if (h.length === 8) {
		return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: parseInt(h.slice(6, 8), 16) / 255 };
	}
	return null;
}

function parseRgbFn(v) {
	const m = /^rgba?\(\s*([^)]+)\)\s*$/.exec(v.trim());
	if (!m) return null;
	const parts = m[1].split(',').map((s) => s.trim());
	if (parts.length < 3) return null;
	const r = parseFloat(parts[0]), g = parseFloat(parts[1]), b = parseFloat(parts[2]);
	let a = 1;
	if (parts.length >= 4) a = parseFloat(parts[3]);
	if ([r, g, b].some((n) => Number.isNaN(n))) return null;
	return { r: Math.round(r), g: Math.round(g), b: Math.round(b), a: Number.isNaN(a) ? 1 : a };
}

function parseColor(v) {
	v = v.trim();
	if (v.startsWith('#')) return parseHex(v);
	if (/^rgba?\(/i.test(v)) return parseRgbFn(v);
	return null;
}

function resolveVar(raw, block, depth = 0, scope = null) {
	if (depth > 8) return null;
	raw = raw.trim();
	const varm = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/.exec(raw);
	if (varm) {
		const name = varm[1];
		let r = resolveToken(name, block, depth + 1, scope);
		if (r) return r;
		if (varm[2]) return resolveVar(varm[2].trim(), block, depth + 1, scope);
		return null;
	}
	const c = parseColor(raw);
	if (c) return c;
	return null;
}

const resolveCache = new Map();
function resolveToken(name, block, depth = 0, scope = null) {
	const key = (scope ? scope.name : 'void') + '|' + block.label + '|' + name;
	if (resolveCache.has(key)) return resolveCache.get(key);
	// find raw decl: block first, then any block in the same palette, then
	// the whole palette file
	let raw = block.decls[name];
	if (raw === undefined && scope) {
		for (const b of scope.blocks) {
			if (b.decls[name] !== undefined) { raw = b.decls[name]; break; }
		}
	}
	if (raw === undefined && scope) {
		const m = new RegExp(`--${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:\\s*([^;]+);`).exec(scope.src);
		if (m) raw = m[1].trim();
	}
	if (raw === undefined) {
		resolveCache.set(key, null);
		return null;
	}
	const res = resolveVar(raw, block, depth, scope);
	resolveCache.set(key, res);
	return res;
}

/* ---------- classification ---------- */
const SURFACE_NAME = /^(bg(-\d+)?|panel(-[a-z]+)?|surface-[a-z]+|header-bg|footer-bg|sidebar-background|sidebar-accent)$/;

function isSurface(name) {
	return SURFACE_NAME.test(name);
}

function isInk(name) {
	if (isSurface(name)) return false;
	if (/-(soft|line|glow|bg)$/.test(name)) return false;
	return /ink|accent|focus|^chroma-(ok|warn|err|info)$|foreground|selection-color|^cyan$|^green$|chart-c\d/.test(name);
}

function lum(c) {
	const f = (x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
	const [r, g, b] = [c.r, c.g, c.b].map((v) => f(v / 255));
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
	const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
	return (l1 + 0.05) / (l2 + 0.05);
}

function composite(fg, bg) {
	const a = fg.a;
	return {
		r: Math.round(fg.r * a + bg.r * (1 - a)),
		g: Math.round(fg.g * a + bg.g * (1 - a)),
		b: Math.round(fg.b * a + bg.b * (1 - a)),
		a: 1,
	};
}

function verdict(r) {
	if (r >= 4.5) return 'AA';
	if (r >= 3.0) return 'AA-large';
	return 'fail';
}

/* ---------- output ---------- */
const out = [];
// (No document title: the including document owns the H1.)

/* A palette is one file plus the blocks parsed from it. `void` is the
 * document palette; every style file is another. */
const palettes = [{ name: 'void', file: 'src/styles/tokens.css', src: fs.readFileSync(TOKENS, 'utf8') }];
if (fs.existsSync(STYLE_DIR)) {
	for (const f of fs.readdirSync(STYLE_DIR).filter((x) => x.endsWith('.tokens.css')).sort()) {
		palettes.push({ name: f.replace(/\.tokens\.css$/, ''), file: `src/styles/styles/${f}`, src: fs.readFileSync(path.join(STYLE_DIR, f), 'utf8') });
	}
}

for (const palette of palettes) {
	const blocks = parsePalette(palette.src);
	palette.blocks = blocks;
	// void's output is the document the checked-in `docs/contrast-*.md` was
	// generated from: its shape must not change, or the doc regenerates as a
	// diff. A style is the newer half and carries its own labels.
	const isVoid = palette.name === 'void';
	if (!isVoid) {
		out.push(`## ${palette.name} style`);
		out.push('');
		out.push(`Source: \`${palette.file}\``);
		out.push('');
	}

	for (const block of blocks) {
		out.push(`${isVoid ? '##' : '###'} ${block.label} theme`);
		out.push('');
		out.push(`Selector: \`${block.sel}\``);
		out.push('');

		// Measure the tokens declared in this block (so a block that omits a
		// compat token is not scored against fallback values from another
		// block), plus global aliases such as --focus that live in the base
		// :root block.
		const candidates = [...new Set([...Object.keys(block.decls), 'focus'])];
		const surfaces = candidates.filter(isSurface).sort();
		const inks = candidates.filter(isInk).sort();

		// resolve surfaces
		const surfResolved = {};
		for (const s of surfaces) {
			const c = resolveToken(s, block, 0, palette);
			if (c) surfResolved[s] = c;
		}
		const surfNames = Object.keys(surfResolved);

		out.push('| ink token | surface | ratio | verdict |');
		out.push('|---|---|---:|---|');
		const rows = [];
		const composited = [];
		for (const ink of inks) {
			const ic = resolveToken(ink, block, 0, palette);
			if (!ic) continue;
			// Paired foreground tokens (--X-foreground) are only meaningful
			// against their own --X surface; scoring them on every surface
			// produces meaningless rows.
			let targetSurfaces = surfNames;
			const paired = /^([\w-]+)-foreground$/.exec(ink);
			if (paired) {
				const base = paired[1];
				let own = null;
				if (block.decls[base] !== undefined) own = base;
				else if (block.decls[base + '-background'] !== undefined) own = base + '-background';
				else if (base === 'sidebar' && block.decls['sidebar-background'] !== undefined) own = 'sidebar-background';
				targetSurfaces = own && (block.decls[own] !== undefined || surfResolved[own]) ? [own] : [];
			}
			for (const surf of targetSurfaces) {
				const sc = surfResolved[surf] || resolveToken(surf, block, 0, palette);
				if (!sc) continue;
				let icUse = ic;
				if (ic.a < 1) {
					icUse = composite(ic, sc);
					composited.push(`--${ink} on --${surf}`);
				}
				const r = contrast(icUse, sc);
				rows.push(`| --${ink} | --${surf} | ${r.toFixed(2)}:1 | ${verdict(r)} |`);
			}
		}
		// inverted hover pair: --bg on --ink
		for (const ink of ['ink']) {
			const ic = resolveToken(ink, block, 0, palette);
			const bgc = resolveToken('bg', block, 0, palette);
			if (ic && bgc) {
				const r = contrast(bgc, ic);
				rows.push(`| --bg (on --${ink}, inverted hover) | --${ink} | ${r.toFixed(2)}:1 | ${verdict(r)} |`);
			}
		}
		out.push(...rows);
		out.push('');
		if (composited.length) {
			out.push('_Alpha ink tokens were composited over the surface they sit on before measuring._');
			out.push('');
		}
	}
}

process.stdout.write(out.join('\n') + '\n');
