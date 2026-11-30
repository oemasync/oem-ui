#!/usr/bin/env node
/**
 * mutation: audit 2026-11-20, lane markup.
 *
 * One mutant per fix: each puts back the defect the audit measured (a
 * grid with no rows, a button in a summary, an unnamed switch, an <a>
 * around a dt, a scroll box a keyboard cannot reach, a label that hides
 * the visible text, ...), runs the suite, and requires the check that
 * guards THAT fix to print `FAIL  <name>`. Modelled on mutate-chroma.mjs.
 *
 * Stricter than that file on one point: every pattern must match its
 * file EXACTLY ONCE. Zero matches, or more than one, is a NO-OP - a
 * failure of this harness, never a pass (exit 2). Every file is restored
 * byte-exact after its mutant, in a finally.
 *
 * No mutant needs a rebuild: every guarded fix has a source-level
 * assertion, and the checks that also read dist/ read the build this run
 * started from.
 *
 * Usage: node tests/mutate-a20-markup.mjs [name-substring]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const MUTATIONS = [
	{"name": "the guide goes back to role=grid", "file": "src/pages/[...family].astro", "from": "<div class=\"cm-guide\" role=\"table\" aria-label=\"TV guide, four channels, four hours\" tabindex=\"0\"", "to": "<div class=\"cm-guide\" role=\"grid\" aria-label=\"TV guide, four channels, four hours\" tabindex=\"0\"", "expectFail": "a20 markup: the guide is a table of rows, not a grid without rows [aria-required-children]"},
	{"name": "the guide row wrapper stops being display: contents", "file": "src/styles/components.css", "from": ".cm-guide__row { display: contents; }", "to": ".cm-guide__row { }", "expectFail": "a20 markup: the guide is a table of rows, not a grid without rows [aria-required-children]"},
	{"name": "the first on-air programme loses its hidden \"on now\"", "file": "src/pages/[...family].astro", "from": "role=\"cell\" aria-current=\"time\">The Midday Show<span class=\"cm-sr-only\">, on now</span></div>", "to": "role=\"cell\" aria-current=\"time\">The Midday Show</div>", "expectFail": "a20 markup: the programme on air is announced as now, not only filled"},
	{"name": "the guide stops being a tab stop", "file": "src/pages/[...family].astro", "from": "aria-label=\"TV guide, four channels, four hours\" tabindex=\"0\"\n", "to": "aria-label=\"TV guide, four channels, four hours\"\n", "expectFail": "a20 markup: the guide is one tab stop, so its arrow-key claim is true [scrollable-region-focusable]"},
	{"name": "the disclosure action goes back inside the summary", "file": "src/pages/[...family].astro", "from": "\t\t\t\t\t\t\t\t<span class=\"cm-chip cm-chip--ok\">allow</span>\n\t\t\t\t\t\t\t</summary>", "to": "\t\t\t\t\t\t\t\t<span class=\"cm-chip cm-chip--ok\">allow</span>\n\t\t\t\t\t\t\t\t<button type=\"button\" class=\"cm-icon-btn cm-icon-btn--bare cm-disclosure__action\" aria-label=\"Delete rule\">&#215;</button>\n\t\t\t\t\t\t\t</summary>", "expectFail": "a disclosure action is walked to the end of the summary row"},
	{"name": "the summary stops reserving the action width under a coarse pointer", "file": "src/styles/components.css", "from": "\t\tpadding-inline-end: calc(var(--space-4) + var(--tap) + var(--space-3));\n", "to": "", "expectFail": "a disclosure action is walked to the end of the summary row"},
	{"name": "the first switch loses its name", "file": "src/pages/[...family].astro", "from": "<input type=\"checkbox\" role=\"switch\" checked aria-labelledby=\"sw-ws-name\" aria-describedby=\"sw-ws-note\" />", "to": "<input type=\"checkbox\" role=\"switch\" checked />", "expectFail": "a20 markup: every switch has a name [label]"},
	{"name": "the README Switch section loses the naming pattern", "file": "README.md", "from": "    <input type=\"checkbox\" role=\"switch\" checked\n           aria-labelledby=\"sw-ws-name\" aria-describedby=\"sw-ws-note\" />", "to": "    <input type=\"checkbox\" role=\"switch\" checked />", "expectFail": "a20 markup: every switch has a name [label]"},
	{"name": "a failed trace step loses its state word", "file": "src/pages/[...family].astro", "from": "<p class=\"cm-trace__title\"><span class=\"cm-sr-only\">failed: </span>mutation sweep, first attempt</p>", "to": "<p class=\"cm-trace__title\">mutation sweep, first attempt</p>", "expectFail": "a20 markup: a trace step says its state in words, not only in a hidden glyph"},
	{"name": "Kv.astro wraps the pair in the link again", "file": "src/astro/Kv.astro", "from": "\t\t\t\t\t\t<dt><a href={e.href}>{e.term}</a></dt>\n\t\t\t\t\t\t<dd>{e.value}</dd>", "to": "\t\t\t\t\t\t<a href={e.href}><dt>{e.term}</dt>\n\t\t\t\t\t\t<dd>{e.value}</dd></a>", "expectFail": "a20 markup: <Kv link> renders a valid list: the link is inside the dt [definition-list, dlitem]"},
	{"name": "the kv row link is no longer stretched over the row", "file": "src/styles/components.css", "from": ".cm-kv--link dt > a::after {\n\tcontent: \"\";\n\tposition: absolute;\n\tinset: 0;\n}", "to": ".cm-kv--link dt > a::after {\n\tcontent: \"\";\n}", "expectFail": "the whole-row kv link reaches the tap floor from the token"},
	{"name": "the scroll area specimen is not focusable", "file": "src/pages/[...family].astro", "from": "<div class=\"cm-scrollarea\" tabindex=\"0\" role=\"region\" aria-label=\"hosts, a long list\" style=", "to": "<div class=\"cm-scrollarea\" style=", "expectFail": "a20 markup: every scroll box in the showcase is reachable and named [scrollable-region-focusable]"},
	{"name": "a scroll-fade specimen is not focusable", "file": "src/pages/[...family].astro", "from": "tabindex=\"0\" role=\"region\" aria-label=\"fade --32 specimen\" ", "to": "", "expectFail": "a20 markup: every scroll box in the showcase is reachable and named [scrollable-region-focusable]"},
	{"name": "the README scroll area markup drops tabindex", "file": "README.md", "from": "<div class=\"cm-scrollarea\" tabindex=\"0\" role=\"region\" aria-label=\"Hosts\"\n", "to": "<div class=\"cm-scrollarea\" role=\"region\" aria-label=\"Hosts\"\n", "expectFail": "a20 markup: every scroll box in the showcase is reachable and named [scrollable-region-focusable]"},
	{"name": "the README pre in prose loses tabindex", "file": "src/pages/[...family].astro", "from": "<pre tabindex=\"0\" role=\"region\" aria-label=\"README.md\"># oem-ui", "to": "<pre># oem-ui", "expectFail": "a20 markup: a long <pre> and the follow log are reachable by keyboard [scrollable-region-focusable]"},
	{"name": "the follow log body loses its region name", "file": "src/pages/[...family].astro", "from": "data-cm-term-body tabindex=\"0\" role=\"region\" aria-label=\"pipeline.log\"", "to": "data-cm-term-body tabindex=\"0\"", "expectFail": "a20 markup: a long <pre> and the follow log are reachable by keyboard [scrollable-region-focusable]"},
	{"name": "the follow log gets source whitespace between lines again", "file": "src/pages/[...family].astro", "from": "[INFO] Starting pipeline run #4821</span\n\t\t\t\t\t\t\t\t\t\t><span", "to": "[INFO] Starting pipeline run #4821</span>\n\t\t\t\t\t\t\t\t\t\t<span", "expectFail": "a20 markup: the follow log puts no whitespace between its block lines"},
	{"name": "the idle dropzone is named by aria-label again", "file": "src/pages/[...family].astro", "from": "<div class=\"cm-dropzone\" role=\"button\" tabindex=\"0\">", "to": "<div class=\"cm-dropzone\" role=\"button\" tabindex=\"0\" aria-label=\"Import a ROM\">", "expectFail": "a20 markup: the dropzone is named by the words it shows [label-content-name-mismatch]"},
	{"name": "the README dropzone goes back to aria-label", "file": "README.md", "from": "<div class=\"cm-dropzone\" role=\"button\" tabindex=\"0\">\n  <span class=\"cm-dropzone__mark\" aria-hidden=\"true\">&#8595;</span>\n  <p class=\"cm-dropzone__title\">Drop a ROM to start</p>", "to": "<div class=\"cm-dropzone\" role=\"button\" tabindex=\"0\" aria-label=\"Import a ROM\">\n  <span class=\"cm-dropzone__mark\" aria-hidden=\"true\">&#8595;</span>\n  <p class=\"cm-dropzone__title\">Drop a ROM to start</p>", "expectFail": "a20 markup: the dropzone is named by the words it shows [label-content-name-mismatch]"},
	{"name": "the disconnected bell drops the visible count from its label", "file": "src/pages/[...family].astro", "from": "aria-label=\"Notifications, disconnected, 99+ unread\"", "to": "aria-label=\"Notifications, disconnected\"", "expectFail": "a20 markup: the disconnected bell says the count it paints [label-content-name-mismatch]"},
	{"name": "Tabs.astro hard-codes tab-${i} again", "file": "src/astro/Tabs.astro", "from": "id={`${uid}-tab-${i}`}", "to": "id={`tab-${i}`}", "expectFail": "a20 markup: <Tabs> builds its ids from a per-widget prefix"},
	{"name": "Dialog.astro renders role=dialog for every variant", "file": "src/astro/Dialog.astro", "from": "role={variant === 'alert' ? 'alertdialog' : 'dialog'}", "to": "role=\"dialog\"", "expectFail": "cm-dialog: the Astro wrapper ships and renders the library classes"},
	{"name": "DataTable.astro sortable header loses its button", "file": "src/astro/DataTable.astro", "from": "<button type=\"button\" class=\"cm-table__sort\">{c.label}</button>", "to": "{c.label}", "expectFail": "a20 markup: <DataTable> sortable columns are real sort controls"},
	{"name": "DataTable.astro goes back to a slot that cannot take the row", "file": "src/astro/DataTable.astro", "from": "const html = (await Astro.slots.render('default', [r, c.key])) ?? '';", "to": "const html = (await Astro.slots.render('default')) ?? '';", "expectFail": "a20 markup: <DataTable> renders per-row cell content from a function slot"},
	{"name": "the header brand is named Home again", "file": "src/astro/Header.astro", "from": "<a href={homeHref} class=\"cm-header__brand\">", "to": "<a href={homeHref} class=\"cm-header__brand\" aria-label=\"Home\">", "expectFail": "a20 markup: the header brand is named by the brand it shows [label-content-name-mismatch]"},
	{"name": "the sidebar inset specimen is a <main> again", "file": "src/pages/[...family].astro", "from": "\t\t\t\t\t<div class=\"cm-sidebar__inset\">", "to": "\t\t\t\t\t<main class=\"cm-sidebar__inset\">", "expectFail": "a20 markup: the sidebar specimen nests no second <main> [landmark-main-is-top-level]"},
	{"name": "the breadcrumb rules spec loses role=list", "file": "src/pages/[...family].astro", "from": "\t\t\t\t<h3 class=\"cm-kicker\">the rules</h3>\n\t\t\t\t<div class=\"cm-spec\" role=\"list\">", "to": "\t\t\t\t<h3 class=\"cm-kicker\">the rules</h3>\n\t\t\t\t<div class=\"cm-spec\">", "expectFail": "a20 markup: a listitem row always sits in a list [aria-required-parent]"},
	{"name": "the message-list file card is named by aria-label again", "file": "src/pages/[...family].astro", "from": "<a class=\"cm-msglist__file\" href=\"#msglist\">", "to": "<a class=\"cm-msglist__file\" href=\"#msglist\" aria-label=\"Download sales-dashboard.pdf\">", "expectFail": "a20 markup: the message-list file card keeps its visible name [label-content-name-mismatch]"},
	{"name": "Pager.astro falls back to a fixed name", "file": "src/astro/Pager.astro", "from": "const navLabel = ariaLabel ?? `Pagination, page ${safeCurrent} of ${safeTotal}`;", "to": "const navLabel = ariaLabel ?? 'Pagination';", "expectFail": "a20 markup: <Pager> derives a distinct name when none is given [landmark-unique]"},
	{"name": "Chip.astro declares an unread label prop again", "file": "src/astro/Chip.astro", "from": "\taction?: boolean;\n}", "to": "\taction?: boolean;\n\tlabel?: string;\n}", "expectFail": "a20 markup: <Chip> declares no prop it does not render"},
	{"name": "Stat.astro stops emitting the tone class", "file": "src/astro/Stat.astro", "from": "<li class:list={['cm-stat', tone && `cm-tone--${tone}`]}>", "to": "<li class=\"cm-stat\">", "expectFail": "a20 markup: <Stat> and <Meter> emit the tone hook the status colour block reads"},
	{"name": "Meter.astro stops emitting the tone class", "file": "src/astro/Meter.astro", "from": ", tone && `cm-tone--${tone}`];", "to": "];", "expectFail": "a20 markup: <Stat> and <Meter> emit the tone hook the status colour block reads"},
	{"name": "Progress.astro makes label optional again", "file": "src/astro/Progress.astro", "from": "\tlabel: string;", "to": "\tlabel?: string;", "expectFail": "a20 markup: <Progress> cannot render an unnamed progressbar [aria-progressbar-name]"},
	{"name": "the code input loses pattern", "file": "src/pages/[...family].astro", "from": "pattern=\"[0-9]*\" maxlength=\"6\" autocomplete=\"one-time-code\" placeholder=\"000000\"", "to": "maxlength=\"6\" autocomplete=\"one-time-code\" placeholder=\"000000\"", "expectFail": "a20 markup: the one-time code accepts digits only"},
	{"name": "the #table time column sorts by its text again", "file": "src/pages/[...family].astro", "from": "<td data-cm-sort-value={agoSeconds(r.t)}>{r.t}</td>", "to": "<td>{r.t}</td>", "expectFail": "a20 markup: #table sorts time and status by value, not by text"},
	{"name": "the data-table status cell is bare text again", "file": "src/pages/[...family].astro", "from": "<td data-col=\"status\"><span class={`cm-chip${DEPLOY_TONE[status] ? ` cm-chip--${DEPLOY_TONE[status]}` : ''}`}>{status}</span></td>", "to": "<td data-col=\"status\">{status}</td>", "expectFail": "a20 markup: the data-table status cells are toned chips"},
	{"name": "the inline-edit specimen falls out of #selection again", "file": "src/pages/[...family].astro", "from": "\t\t\t\t\t\t<p class=\"cm-head__sub\">selected &mdash; left rule + tint</p>\n\t\t\t\t\t</div>\n\t\t\t\t</div>\n", "to": "\t\t\t\t\t\t<p class=\"cm-head__sub\">selected &mdash; left rule + tint</p>\n\t\t\t\t\t</div>\n\t\t\t\t</div>\n\t\t\t</section>\n\t\t\t)}\n<section>\n", "expectFail": "a20 markup: no family page jumps from the h1 to an h3 [heading-order]"},
	{"name": "the README scroller table loses the data-jump-to row", "file": "README.md", "from": "| `data-jump-to=\"<id>\"` |", "to": "| jump-to |", "expectFail": "a20 markup: the README documents the scroller hooks"},
	{"name": "the README data table loses the data-cm-pageinfo row", "file": "README.md", "from": "| `data-cm-pageinfo` | any text |", "to": "| page info | any text |", "expectFail": "a20 markup: the README documents the data table hooks"},
	{"name": "the README loses the inline edit section", "file": "README.md", "from": "### Inline edit — `.cm-inline`\n", "to": "### Inline edit\n", "expectFail": "a20 markup: the README has a section for every documented-only pattern"},
	{"name": "the README Astro table loses the Back row", "file": "README.md", "from": "| `Back.astro` |", "to": "| Back |", "expectFail": "a20 markup: the README Astro table lists every wrapper in src/astro"}
];

const count = (src, s) => src.split(s).length - 1;
const runSuite = () => (spawnSync('node', [join(root, 'tests/run.mjs')], { encoding: 'utf8', maxBuffer: 64 << 20 }).stdout || '');

const only = process.argv[2];
let caught = 0, missed = 0, noop = 0;
for (const mut of MUTATIONS) {
	if (only && !mut.name.includes(only)) continue;
	const file = join(root, mut.file);
	const orig = readFileSync(file, 'utf8');
	const n = count(orig, mut.from);
	if (n !== 1) {
		noop++;
		console.log(`NO-OP  ${mut.name}\n       pattern matched ${mut.file} ${n} times, not once - FIX THE HARNESS`);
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
	if (readFileSync(file, 'utf8') !== orig) { console.log(`RESTORE FAILED for ${mut.file}`); process.exit(3); }
}
console.log(`\n${caught + missed + noop} mutations: ${caught} caught, ${missed} missed, ${noop} no-op`);
if (noop) process.exit(2);
process.exit(missed ? 1 : 0);
