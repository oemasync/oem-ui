// Mutation proof for the a20 audit, lane css. Modelled on mutate-chroma.mjs.
// Each mutant reverts ONE fix; the named check in tests/run.mjs must fail.
// Every `from` must match EXACTLY once or the mutant is a NO-OP (a harness
// bug, exit 2). The file is restored byte-exact from the text read before
// the mutation, in a finally, so a crash cannot leave the tree mutated.
// The checks read src/, so no rebuild is needed.
//   node tests/mutate-a20-css.mjs [name-filter]
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const p = (f) => join(root, f);

const MUTATIONS = [
	{ name: "shimmer clears the colour instead of the fill", file: "src/styles/components.css", from: "\t\t-webkit-text-fill-color: transparent;\n\t\tanimation: cm-shimmer", to: "\t\tcolor: transparent;\n\t\tanimation: cm-shimmer", expectFail: "a20: shimmer hides the glyph fill, not the colour, so currentColor stays the ink" },
	// NOTE: declaring the stops on the element with a KEYWORD is an
	// EQUIVALENT mutant - both knobs are legal and only a literal hex is
	// forbidden - so the mutant ships a hex instead, which is the defect
	// the "ships its own gradient stop" assertion actually names.
	{ name: "grad-text declares its knobs on itself again", file: "src/styles/components.css", from: "\t.cm-grad-text {\n\t\tbackground-image", to: "\t.cm-grad-text {\n\t\t--cm-grad-from: #6c6c6c;\n\t\t--cm-grad-to: #8b8b8b;\n\t\tbackground-image", expectFail: "hero: the gradient stops fall back to an opaque ink, never to transparent" },
	{ name: "grad-text falls back to currentColor", file: "src/styles/components.css", from: "\t\t\tvar(--cm-grad-from, var(--ink)),", to: "\t\t\tvar(--cm-grad-from, currentColor),", expectFail: "hero: the gradient stops fall back to an opaque ink, never to transparent" },
	{ name: "base field edge back to --line", file: "src/styles/base.css", from: "\tborder: 1px solid var(--ink-faint);\n\tborder-radius: var(--radius-sm);\n\tpadding: var(--space-2) var(--space-3);", to: "\tborder: 1px solid var(--line);\n\tborder-radius: var(--radius-sm);\n\tpadding: var(--space-2) var(--space-3);", expectFail: "a20: every text control edge clears 3:1 on every surface, in both themes" },
	{ name: "composer frame back to --line", file: "src/styles/components.css", from: "\tborder: 1px solid var(--ink-faint);\n\tborder-radius: var(--radius);", to: "\tborder: 1px solid var(--line);\n\tborder-radius: var(--radius);", expectFail: "a20: every text control edge clears 3:1 on every surface, in both themes" },
	{ name: "the .cm-field wrapper edge back to --line", file: "src/styles/components.css", from: ".cm-field textarea,\n.cm-field select {", to: ".cm-field textarea,\n.cm-field select {\n\tborder: 1px solid var(--line);", expectFail: "a20: every text control edge clears 3:1 on every surface, in both themes" },
	{ name: "accent tag edge back to --accent-dim", file: "src/styles/components.css", from: ".cm-tag--accent { border-color: var(--ink-faint); color: var(--ink); }", to: ".cm-tag--accent { border-color: var(--accent-dim); color: var(--ink); }", expectFail: "a20: every text control edge clears 3:1 on every surface, in both themes" },
	{ name: "base field block stops excluding the inline editor", file: "src/styles/base.css", from: "textarea:not(.cm-search__input):not(.cm-inline__input),\nselect:not(.cm-search__input) {", to: "textarea:not(.cm-search__input),\nselect:not(.cm-search__input) {", expectFail: "a20: the base field block steps aside for .cm-inline__input, which keeps the 16px floor" },
	{ name: "inline editor loses the 16px floor", file: "src/styles/components.css", from: "\tfont-size: max(var(--min-font), 1rem);\n\tcolor: var(--ink);\n\tbackground: var(--bg);\n\tborder: 1px solid var(--ink-dim);", to: "\tcolor: var(--ink);\n\tbackground: var(--bg);\n\tborder: 1px solid var(--ink-dim);", expectFail: "a20: the base field block steps aside for .cm-inline__input, which keeps the 16px floor" },
	{ name: "closed phone sheet stays visible", file: "src/styles/components.css", from: "\t.cm-sidebar:not([data-mobile-open='true']):not([data-collapsible='none'])\n\t\t.cm-sidebar__panel {\n\t\tvisibility: hidden;", to: "\t.cm-sidebar:not([data-mobile-open='true']):not([data-collapsible='none'])\n\t\t.cm-sidebar__panel {\n\t\tvisibility: visible;", expectFail: "a20: a closed sidebar leaves the tab order, and its transition is a real easing" },
	{ name: "collapsed off-canvas panel stays visible", file: "src/styles/components.css", from: "\t\t.cm-sidebar__panel {\n\t\tvisibility: hidden;\n\t\ttransition-delay: 0s, 0s, var(--cm-t-slow);\n\t}\n}", to: "\t\t.cm-sidebar__panel {\n\t\ttransition-delay: 0s, 0s, var(--cm-t-slow);\n\t}\n}", expectFail: "a20: a closed sidebar leaves the tab order, and its transition is a real easing" },
	{ name: "sidebar transition back to ease-linear", file: "src/styles/components.css", from: "\ttransition: width var(--cm-t-slow) var(--cm-ease),\n\t\ttransform var(--cm-t-slow) var(--cm-ease),", to: "\ttransition: width 0.2s ease-linear, transform 0.2s ease-linear,", expectFail: "a20: a closed sidebar leaves the tab order, and its transition is a real easing" },
	{ name: "terminal is static again", file: "src/styles/components.css", from: ".cm-term {\n\tposition: relative;\n", to: ".cm-term {\n", expectFail: "a20: the terminal anchors its jump-to-tail button" },
	{ name: "scroll animation never switches the mask on", file: "src/styles/components.css", from: "@keyframes cm-sf { from { --sf-p: 0; --sf-on: 1; } to { --sf-p: 1; --sf-on: 1; } }", to: "@keyframes cm-sf { from { --sf-p: 0; } to { --sf-p: 1; } }", expectFail: "a20: scroll-fade masks only while the scroll timeline drives it" },
	{ name: "prose table rule catches .cm-prose-table again", file: "src/styles/components.css", from: ".cm-prose table:not(.cm-prose-table) {", to: ".cm-prose table {", expectFail: "a20: a .cm-prose-table inside .cm-prose stays a table" },
	{ name: "hint back to opacity 0.5", file: "src/styles/components.css", from: "\tcolor: var(--ink-faint);\n\twhite-space: normal;\n}", to: "\topacity: 0.5;\n\twhite-space: normal;\n}", expectFail: "a20: a hint is a token grey that passes 4.5:1, not half-opacity ink" },
	{ name: "find hit loses its underline", file: "src/styles/components.css", from: "\ttext-decoration-line: underline;\n\ttext-decoration-color: var(--ink-faint);\n", to: "", expectFail: "a20: a find match carries a 3:1 underline, not only a 1.09:1 wash" },
	{ name: "danger item hover/focus underline rule removed", file: "src/styles/components.css", from: ".cm-dropdown__item--danger:hover,\n.cm-dropdown__item--danger:focus-visible { color: var(--tone, var(--ink)); text-decoration: underline; }", to: "", expectFail: "a20: the danger menu item keeps its underline on hover and focus" },
	{ name: "forced colors: spinner rule removed", file: "src/styles/components.css", from: "\t.cm-spinner { border-top-color: Highlight !important; }\n", to: "", expectFail: "a20: the forced-colors block covers every state the audit found erased" },
	{ name: "forced colors: pressed toolbar view removed", file: "src/styles/components.css", from: "\n\t.cm-toolbar__view[aria-pressed='true'],\n", to: "\n", expectFail: "a20: the forced-colors block covers every state the audit found erased" },
	{ name: "combobox active row loses its edge", file: "src/styles/components.css", from: ".cm-combobox__option.is-active { background: var(--bg-3); color: var(--ink); border-inline-start-color: var(--ink); }", to: ".cm-combobox__option.is-active { background: var(--bg-3); color: var(--ink); }", expectFail: "a20: active list rows and calendar ranges carry a mark, not a 1.05:1 fill" },
	{ name: "calendar range loses its foot", file: "src/styles/components.css", from: "\tborder-color: var(--line);\n\tborder-block-end-color: var(--ink-faint);\n}\n.cm-cal__day[data-preview='true'] {", to: "\tborder-color: var(--line);\n}\n.cm-cal__day[data-preview='true'] {", expectFail: "a20: active list rows and calendar ranges carry a mark, not a 1.05:1 fill" },
	{ name: "invalid quiz item frames revert to the rest border", file: "src/styles/components.css", from: ".cm-quiz__item[data-invalid] .cm-quiz__choice { border-color: var(--tone, var(--ink-dim)); }", to: "", expectFail: "a20: an invalid quiz item marks its choice frames" },
	{ name: "composer focus is a colour step only", file: "src/styles/components.css", from: "\toutline: var(--focus-width) solid var(--focus);\n\toutline-offset: var(--focus-offset);\n}\n@media (pointer: coarse) {\n\t.cm-composer__bar:focus-within", to: "\toutline-offset: var(--focus-offset);\n}\n@media (pointer: coarse) {\n\t.cm-composer__bar:focus-within", expectFail: "a20: the composer frame shows focus with the ring, not a colour step" },
	// The a20 audit's last three forced-colors states. Each mutant takes
	// ONE rule back out; the coverage check must name it.
	{ name: "forced colors: scroll-fade mask rule removed", file: "src/styles/components.css", from: "\t.cm-scroll-fade,\n\t.cm-scroll-fade-x,\n\t.cm-scroll-fade-y { -webkit-mask-image: none !important; mask-image: none !important; }\n", to: "", expectFail: "a20: the forced-colors block covers every state the audit found erased" },
	{ name: "forced colors: switch checked outline removed", file: "src/styles/components.css", from: "\t.cm-switch > input:checked ~ .cm-switch__track { outline-color: Highlight; }\n", to: "", expectFail: "a20: the forced-colors block covers every state the audit found erased" },
	// The value probes: each mutant paints the WRONG value rather than
	// removing the rule, which is the regression a bare off/on
	// difference cannot see. The run.mjs check below reads the declared
	// value, so the harness's value assertion has something to agree with.
	{ name: "forced colors: switch checked outline paints CanvasText", file: "src/styles/components.css", from: "\t.cm-switch > input:checked ~ .cm-switch__track { outline-color: Highlight; }\n", to: "\t.cm-switch > input:checked ~ .cm-switch__track { outline-color: CanvasText; }\n", expectFail: "a20: the forced-colors value probes read what the block declares" },
	{ name: "forced colors: scroll-fade keeps its mask", file: "src/styles/components.css", from: "\t.cm-scroll-fade,\n\t.cm-scroll-fade-x,\n\t.cm-scroll-fade-y { -webkit-mask-image: none !important; mask-image: none !important; }\n", to: "\t.cm-scroll-fade,\n\t.cm-scroll-fade-x,\n\t.cm-scroll-fade-y { -webkit-mask-image: none !important; }\n", expectFail: "a20: the forced-colors value probes read what the block declares" },
	{ name: "forced colors: calendar preview foot removed", file: "src/styles/components.css", from: "\t.cm-cal__day[data-in-range='true'],\n\t.cm-cal__day[data-preview='true'] { border-block-end-color: CanvasText !important; }\n", to: "\t.cm-cal__day[data-in-range='true'] { border-block-end-color: CanvasText !important; }\n", expectFail: "a20: the forced-colors block covers every state the audit found erased" },
	// The tokenisation itself: a typed offset in the forced-colors block is
	// the rebrand bug the geometry check names.
	{ name: "forced colors: meter faint offset back to a literal", file: "src/styles/components.css", from: "\t\toutline: 1px solid CanvasText;\n\t\toutline-offset: var(--focus-offset-inset);\n\t}\n\t/* A calendar range is drawn", to: "\t\toutline: 1px solid CanvasText;\n\t\toutline-offset: -1px;\n\t}\n\t/* A calendar range is drawn", expectFail: "components.css states geometry through tokens, not typed lengths" },
];

const count = (src, s) => src.split(s).length - 1;
const runSuite = () => (spawnSync('node', [join(root, 'tests/run.mjs')], { encoding: 'utf8', maxBuffer: 64 << 20 }).stdout || '');

// Chunking: the pve gate lets ONE heavy run at a time, so a 24-mutant sweep
// is run as `--skip N --limit 10` chunks with the lock released between
// them. A chunk reports only the mutants it ran; the totals line says so.
const arg = (flag) => {
	const at = process.argv.indexOf(flag);
	return at < 0 ? null : process.argv[at + 1];
};
const only = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : null;
const skip = Number(arg('--skip') || 0);
const limit = arg('--limit') === null ? Infinity : Number(arg('--limit'));
const all = MUTATIONS.filter((m) => !only || m.name.includes(only));
const chunk = all.slice(skip, skip + limit);
console.log(`chunk: ${chunk.length} of ${all.length} mutant(s) (skip ${skip}, limit ${limit === Infinity ? 'none' : limit})`);
let caught = 0, missed = 0, noop = 0;
for (const mut of chunk) {
	const file = p(mut.file);
	const orig = readFileSync(file, 'utf8');
	const n = count(orig, mut.from);
	if (n !== 1) {
		noop++;
		console.log(`NO-OP  ${mut.name}\n       pattern matched ${n} times in ${mut.file} (want exactly 1) - FIX THE HARNESS`);
		continue;
	}
	writeFileSync(file, orig.replace(mut.from, () => mut.to));
	try {
		const out = runSuite();
		if (out.includes(`FAIL  ${mut.expectFail}\n`)) {
			caught++;
			const why = out.split(`FAIL  ${mut.expectFail}\n`)[1].split('\n')[0].trim();
			console.log(`caught ${mut.name}\n       -> ${mut.expectFail}\n          ${why.slice(0, 200)}`);
		} else {
			missed++;
			console.log(`MISSED ${mut.name}\n       expected: ${mut.expectFail}`);
		}
	} finally {
		writeFileSync(file, orig);
	}
	if (readFileSync(file, 'utf8') !== orig) { console.log(`restore of ${mut.file} FAILED`); process.exit(3); }
}
console.log(`\n${caught + missed + noop} mutations run: ${caught} caught, ${missed} missed, ${noop} no-op (of ${all.length} in scope)`);
if (noop) process.exit(2);
process.exit(missed ? 1 : 0);
