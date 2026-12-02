#!/usr/bin/env node
/**
 * mutation: the coarse-pointer tap floors (audit 2026-11-20, lane tap)
 *
 * Each mutant takes one floor back out of the `(pointer: coarse)` block that
 * sits beside the component rule it floors, runs the suite, and requires
 * THAT floor's check in the "a20 tap" block of tests/run.mjs to fail.
 *
 * "Fail" is read strictly: the suite prints `FAIL  <name>` for a failed
 * check, so the match is on the FAIL line, never the name alone.
 *
 * Every pattern must match its file EXACTLY ONCE. A pattern that matches
 * nothing, or more than one place, is a NO-OP - a failure of this harness,
 * never a pass: exit 2. Each file is restored byte-exact after its mutant.
 *
 * The browser side of the same floors (the hit box a finger gets) is
 * tests/verify-a20-tap.py; at f4b1bf7, before these floors, it reported
 * 440 failures across the family pages.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const p = (f) => join(root, f);
const COMP = 'src/styles/components.css';
const LIST = 'tests/browser-harnesses.txt';

const C = {
	chip: 'tap: a chip remove button takes a 44px hit square on a coarse pointer, and the filter row makes room for it',
	resize: 'tap: the resize handle takes a 44px hit square on a coarse pointer',
	check: 'tap: a data-table checkbox takes a 44px hit square inside a cell that holds it whole',
	view: 'tap: a toolbar view button is 44px tall on a coarse pointer',
	bell: 'tap: the notification bell is 44x44 on a coarse pointer',
	closeTap: 'tap: a toast or dialog close button is a --tap box on every pointer, with no coarse twin',
	cmd: 'tap: a command palette option is 44px tall on a coarse pointer',
	inline: 'tap: an edit-in-place value is 44px tall on a coarse pointer, with its text kept on the underline',
	ctx: 'tap: a context-menu trigger is 44px tall on a coarse pointer',
	side: 'tap: the sidebar group label, group action and row action are 44px on a coarse pointer',
	msg: 'tap: a message action and a reaction are 44px on both axes on a coarse pointer',
	pager: 'tap: a pager button is 44px wide on a coarse pointer',
	sw: 'tap: a switch is 44px wide on a coarse pointer',
	audio: 'tap: the audio transport is 44px tall on a coarse pointer, as a height because WebKit ignores min-height on it',
	order: 'tap: every floor comes after the component rule it floors, so source order breaks the tie',
	list: 'tap: the WebKit tap harness is in the browser battery',
};

const MUTATIONS = [
	{ name: 'the chip remove goes back to a 28px hit square', file: COMP,
		from: "	.cm-chip__x::before {\n		inset: calc(var(--space-3) * -1);\n	}",
		to: "	.cm-chip__x::before {\n		inset: calc(var(--space-2) * -1);\n	}", expectFail: C.chip },
	{ name: 'wrapped filter lines go back to a 4px gap', file: COMP,
		from: "\t\tmin-block-size: var(--tap);\n\t\trow-gap: var(--space-5);\n", to: "\t\tmin-block-size: var(--tap);\n", expectFail: C.chip },
	{ name: 'the resize handle loses its hit square', file: COMP,
		from: "\t.cm-resize__handle::before {\n\t\tcontent: '';\n\t\tposition: absolute;\n\t\tinset: calc((100% - var(--tap)) / 2);\n\t}\n",
		to: '', expectFail: C.resize },
	{ name: 'the table checkbox loses its hit square', file: COMP,
		from: "\t.cm-table__check input[type='checkbox']::before {\n\t\tcontent: '';\n\t\tposition: absolute;\n\t\tinset: calc((100% - var(--tap)) / 2);\n\t}\n",
		to: '', expectFail: C.check },
	{ name: 'the checkbox cell is no longer --tap tall', file: COMP,
		from: "\t\theight: var(--tap);\n\t\tpadding-inline: 0;\n", to: "\t\tpadding-inline: 0;\n", expectFail: C.check },
	{ name: 'the checkbox goes back to riding the baseline', file: COMP,
		from: "\t\tdisplay: block;\n\t\t/* --cm-box", to: "\t\t/* --cm-box", expectFail: C.check },
	{ name: 'the checkbox column loses its --tap margins', file: COMP,
		from: "\t\tmargin-inline: calc((var(--tap) - var(--cm-box, 1.05rem)) / 2);\n", to: '', expectFail: C.check },
	{ name: 'the toolbar view goes back to 32px', file: COMP,
		from: "\t.cm-toolbar__view { min-height: var(--tap); }", to: '', expectFail: C.view },
	{ name: 'the bell goes back to 32x32', file: COMP,
		from: "\t.cm-bell {\n\t\tmin-inline-size: var(--tap);\n\t\tmin-block-size: var(--tap);\n\t}\n", to: '', expectFail: C.bell },
	{ name: 'the toast close goes back to the width of its glyph', file: COMP,
		from: "\tinline-size: var(--tap);\n\tblock-size: var(--tap);\n\tdisplay: grid;\n", to: '', expectFail: C.closeTap },
	{ name: 'a command option goes back to 39.8px', file: COMP,
		from: "\t.cm-command .cm-command__item { min-block-size: var(--tap); }\n", to: '', expectFail: C.cmd },
	{ name: 'the edit-in-place value goes back to 28.8px', file: COMP,
		from: "\t.cm-inline {\n\t\tmin-block-size: var(--tap);\n", to: "\t.cm-inline {\n", expectFail: C.inline },
	{ name: 'the edit-in-place text floats off its underline', file: COMP,
		from: "\t\talign-content: end;\n", to: '', expectFail: C.inline },
	{ name: 'the context-menu target goes back to a line of text', file: COMP,
		from: "\t[data-cm-ctx] {\n\t\tmin-block-size: var(--tap);\n", to: "\t[data-cm-ctx] {\n", expectFail: C.ctx },
	{ name: 'the context-menu text sticks to the top of its row', file: COMP,
		from: "		min-block-size: var(--tap);\n		align-content: center;\n	}\n}\n\n/* ---------- menubar ----------", to: "		min-block-size: var(--tap);\n	}\n}\n\n/* ---------- menubar ----------", expectFail: C.ctx },
	{ name: 'the sidebar group label goes back to 32px', file: COMP,
		from: "\t.cm-sidebar__grouplabel { min-height: var(--tap); }", to: '', expectFail: C.side },
	{ name: 'the sidebar group action goes back to 32px', file: COMP,
		from: "\t.cm-sidebar__groupaction,\n\t.cm-sidebar__action {\n\t\tmin-inline-size: var(--tap);\n\t\tmin-block-size: var(--tap);\n\t}\n",
		to: "\t.cm-sidebar__groupaction,\n\t.cm-sidebar__action {\n\t\tmin-block-size: var(--tap);\n\t}\n", expectFail: C.side },
	{ name: 'the sidebar row action goes back to 32px', file: COMP,
		from: "\t.cm-sidebar__groupaction,\n\t.cm-sidebar__action {\n\t\tmin-inline-size: var(--tap);\n\t\tmin-block-size: var(--tap);\n\t}\n",
		to: "\t.cm-sidebar__groupaction,\n\t.cm-sidebar__action {\n\t\tmin-inline-size: var(--tap);\n\t}\n", expectFail: C.side },
	{ name: 'a message action goes back to the width of its word', file: COMP,
		from: "	.cm-msg__action,\n	.cm-msglist__reaction {\n		min-inline-size: var(--tap);", to: "	.cm-msglist__reaction {\n		min-inline-size: var(--tap);", expectFail: C.msg },
	{ name: 'the action and reaction lose master\'s height floor', file: COMP,
		from: "	.cm-msg__action,\n	.cm-msglist__reaction,\n	.cm-navmenu__trigger { min-height: var(--tap); }\n", to: '', expectFail: C.msg },
	{ name: 'the reaction goes back to the width of its emoji', file: COMP,
		from: "		min-inline-size: var(--tap);\n		justify-content: center;\n	}\n	/* A pager button", to: "		justify-content: center;\n	}\n	/* A pager button", expectFail: C.msg },
	{ name: 'the pager buttons go back to 33.4px', file: COMP,
		from: "\t.cm-table__pages .cm-btn {\n\t\tmin-inline-size: var(--tap);", to: "\t.cm-table__pages .cm-btn {", expectFail: C.pager },
	{ name: 'the switch goes back to 36px', file: COMP,
		from: "\t.cm-switch {\n\t\tmin-inline-size: var(--tap);", to: "\t.cm-switch {", expectFail: C.sw },
	{ name: 'the audio floor is written as the min-height WebKit ignores', file: COMP,
		from: "\t.cm-audio audio { height: var(--tap); }", to: "\t.cm-audio audio { min-height: var(--tap); }", expectFail: C.audio },
	{ name: 'a component rule is declared again after the floor', file: COMP,
		from: "\n/* ---------- forced colors ----------", to: "\n.cm-bell { min-block-size: 2rem; }\n/* ---------- forced colors ----------", expectFail: C.order },
	{ name: 'the harness leaves the browser battery', file: LIST,
		from: "verify-a20-tap\n", to: '', expectFail: C.list },
];

const count = (src, from) => src.split(from).length - 1;
const runSuite = () => (spawnSync('node', [join(root, 'tests/run.mjs')], { encoding: 'utf8', maxBuffer: 64 << 20 }).stdout || '');

const only = process.argv[2];
let caught = 0, missed = 0, noop = 0;
for (const mut of MUTATIONS) {
	if (only && !mut.name.includes(only)) continue;
	const file = p(mut.file);
	const orig = readFileSync(file, 'utf8');
	const n = count(orig, mut.from);
	if (n !== 1) {
		noop++;
		console.log(`NO-OP  ${mut.name}\n       pattern matched ${mut.file} ${n} times, expected exactly 1 - FIX THE HARNESS`);
		continue;
	}
	writeFileSync(file, orig.replace(mut.from, mut.to));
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
