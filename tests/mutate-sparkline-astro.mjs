#!/usr/bin/env node
/**
 * mutation: the sparkline
 *
 * Every assertion added for the sparkline is a guess until it has been
 * made to fail. This harness breaks the exact thing each check guards,
 * runs the suite, and reports which check fired. Like
 * mutate-callout-astro.mjs, every mutant here is source-level: the
 * component's REAL rendered output (a round dot, an empty-state
 * hairline, one named wrapper) is proven separately by the browser
 * harnesses and by the painted-box measurement, which this sweep does
 * not rebuild for.
 *
 * A pattern that no longer matches the source is a NO-OP - a failure of
 * THIS file, never a pass. The count reported in the cycle note must
 * have zero in it, or the harness itself is broken and the number is
 * worthless.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const p = (f) => join(root, f);
const SP = 'src/astro/Sparkline.astro';
const CSS = 'src/styles/components.css';
const TOK = 'src/styles/tokens.css';
const SHOW = 'src/pages/[...family].astro';

const MUTATIONS = [
	{
		// The dot as a radius. `preserveAspectRatio="none"` stretches the
		// viewBox, so r=1.6 paints ~9.6x3.2px in a 300px cell: an
		// ellipse. The zero-length line with a round cap is the only
		// form that stays round at every cell width.
		name: 'the dot goes back to a radius',
		file: SP,
		from: '<line\n						class="cm-spark__dot"\n						x1={last.x}\n						y1={last.y}\n						x2={last.x}\n						y2={last.y}\n					/>',
		to: '<circle\n						class="cm-spark__dot"\n						cx={last.x}\n						cy={last.y}\n						r={1.6}\n					/>',
		expectFail: 'the dot is a <circle> - a radius is an ellipse under preserveAspectRatio="none"',
	},
	{
		// The dot's stroke width comes from a token. A literal here is a
		// rebrand bug: a style could not resize the dot.
		name: 'the dot stroke width is a literal',
		file: CSS,
		from: '\tstroke-width: var(--spark-dot);',
		to: '\tstroke-width: 3.2px;',
		expectFail: '.cm-spark__dot does not take its width from --spark-dot',
	},
	{
		// The dot must not be filled: a fill on a zero-length line paints
		// nothing, and on a circle it would reintroduce the ellipse.
		name: 'the dot is filled',
		file: CSS,
		from: '.cm-spark__dot {\n	fill: none;\n	stroke: var(--chart-c1);',
		to: '.cm-spark__dot {\n	fill: var(--chart-c1);\n	stroke: var(--chart-c1);',
		expectFail: '.cm-spark__dot is filled - a fill is the ellipse',
	},
	{
		// The round cap is what makes a zero-length stroke a dot at all.
		name: 'the dot loses its round cap',
		file: CSS,
		from: '	stroke-width: var(--spark-dot);\n	stroke-linecap: round;',
		to: '	stroke-width: var(--spark-dot);\n	stroke-linecap: butt;',
		expectFail: '.cm-spark__dot has no round cap',
	},
	{
		// The empty state renders its own hairline. The CSS rule existed
		// with nothing to paint, so the README's promise was a lie.
		name: 'the empty state stops rendering its hairline',
		file: SP,
		from: '\t\t\t\t<line\n\t\t\t\t\tclass="cm-spark__line"\n\t\t\t\t\tx1={0}\n\t\t\t\t\ty1={height / 2}\n\t\t\t\t\tx2={width}\n\t\t\t\t\ty2={height / 2}\n\t\t\t\t/>',
		to: '',
		expectFail: 'the empty state renders no hairline',
	},
	{
		// One named wrapper. Two names (one on the text, one on the svg)
		// make a screen reader announce the same figure twice.
		name: 'the label span is named as well as the wrapper',
		file: SP,
		from: '<span class="cm-spark__label" aria-hidden="true">no data</span>',
		to: '<span class="cm-spark__label">no data</span>',
		expectFail: 'the empty text span is not hidden from the reader',
	},
	{
		// The wrapper takes the name, not the svg. Without it the figure
		// is unnamed and the summary is the only thing a reader gets.
		name: 'the wrapper loses role="img"',
		file: SP,
		from: '		<span class:list={emptyCls} role="img" aria-label={`${label}: ${summary}`}>',
		to: '		<span class:list={emptyCls} aria-label={`${label}: ${summary}`}>',
		expectFail: 'the sparkline has a text alternative, and the label is required',
	},
	{
		// The "no data" text is aria-hidden: it is the visible half of a
		// statement the wrapper already makes.
		name: 'the "no data" text is announced as well',
		file: SP,
		from: '<span class="cm-spark__label" aria-hidden="true">no data</span>',
		to: '<span class="cm-spark__label" aria-hidden="false">no data</span>',
		expectFail: 'the sparkline has a text alternative, and the label is required',
	},
	{
		// .cm-spark is the containing block for its .cm-sr-only, so the
		// clipped text cannot escape a table scroller.
		name: '.cm-spark loses position: relative',
		file: CSS,
		from: '\tposition: relative;\n\twidth: 100%;\n\theight: var(--spark-h);',
		to: '.cm-spark {\n\tdisplay: block;',
		expectFail: 'the sparkline is defined, and its marks are token-driven',
	},
	{
		// The showcase is the only place the component is exercised. A
		// component nothing renders is a promise, not a product.
		name: 'the showcase stops importing Sparkline.astro',
		file: SHOW,
		from: "import Sparkline from '../astro/Sparkline.astro';\n",
		to: '',
		expectFail: 'the showcase does not import Sparkline',
	},
	{
		// The muted specimen's label names data, not a style. "timeouts,
		// muted" describes the palette, which is not what a reader of a
		// chart needs to know.
		name: 'the muted specimen label names a style again',
		file: SHOW,
		from: 'values={[9, 14, 11, 22, 19, 27]} tone="muted" label="timeouts, last 6 samples"',
		to: 'values={[9, 14, 11, 22, 19, 27]} tone="muted" label="timeouts, muted"',
		expectFail: 'a specimen sparkline label names a style, not data',
	},
];

// --range a,b runs MUTATIONS[a..b] inclusive, so a slow full sweep can be
// split across several tool calls that each stay comfortably under a
// hard wall-clock timeout, the same device mutate-callout-astro.mjs uses.
const rangeArg = process.argv.find((a) => a.startsWith('--range='));
let RANGE = [0, MUTATIONS.length - 1];
if (rangeArg) {
	const [a, b] = rangeArg.slice('--range='.length).split(',').map(Number);
	RANGE = [a, b];
}
const ACTIVE = MUTATIONS.slice(RANGE[0], RANGE[1] + 1);

const runSuite = () => {
	const r = spawnSync('node', [join(root, 'tests/run.mjs')], { encoding: 'utf8' });
	return r.stdout || '';
};

let caught = 0, missed = 0, noop = 0;
/* A sweep this long sits inside the kill boundary: a timeout SIGKILLs the
   process and `finally` never runs, leaving the last mutant in the tree.
   So the current mutation is tracked and a restore handler is bound to
   every signal the process can receive; uncaughtException gets the same
   treatment. Re-entrancy guard: only one restore in flight. */
let current = null;
let restoring = false;
function restoreNow(reason) {
	if (restoring) return;
	restoring = true;
	if (current) {
		try {
			writeFileSync(current.file, current.orig);
			const back = readFileSync(current.file, 'utf8');
			if (back !== current.orig) {
				console.log(`RESTORE FAILED for ${current.name} (${reason}) - verify the tree by hand`);
			}
		} catch (e) {
			console.log(`RESTORE ERROR for ${current.name} (${reason}): ${e.message}`);
		}
	}
	console.log(`restored (${reason})`);
	process.exit(130);
}
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
	process.on(sig, () => restoreNow(sig));
}
process.on('uncaughtException', (e) => {
	console.log(`uncaughtException: ${e.message}`);
	restoreNow('uncaughtException');
});
/* Pre-flight: every pattern must match EXACTLY once, or the sweep would
   mutate the wrong rule or mutate nothing. A miss is reported before
   anything is written, not discovered mid-run. */
for (const mut of ACTIVE) {
	const src = readFileSync(p(mut.file), 'utf8');
	const n = src.split(mut.from).length - 1;
	if (n !== 1) {
		console.log(`PRE-FLIGHT FAIL  ${mut.name}\n       pattern matches ${n} time(s) in ${mut.file} - FIX THE HARNESS`);
		process.exit(2);
	}
}
for (const mut of ACTIVE) {
	const file = p(mut.file);
	const orig = readFileSync(file, 'utf8');
	const mutated = orig.replace(mut.from, mut.to);
	if (mutated === orig) {
		noop++;
		console.log(`NO-OP  ${mut.name}\n       pattern did not match ${mut.file} - FIX THE HARNESS`);
		continue;
	}
	writeFileSync(file, mutated);
	current = { file, orig, name: mut.name };
	try {
		const out = runSuite();
		if (out.includes(mut.expectFail) && /FAIL/.test(out)) {
			caught++;
			console.log(`caught ${mut.name}\n       -> ${mut.expectFail}`);
		} else {
			missed++;
			console.log(`MISSED ${mut.name}\n       expected: ${mut.expectFail}`);
		}
	} finally {
		writeFileSync(file, orig);
		const back = readFileSync(file, 'utf8');
		if (back !== orig) {
			console.log(`RESTORE MISMATCH after ${mut.name} - verify the tree by hand`);
			process.exit(3);
		}
		current = null;
	}
}
console.log(`\n${ACTIVE.length} mutation(s) in range [${RANGE[0]},${RANGE[1]}]: ${caught} caught, ${missed} missed, ${noop} no-op`);
if (noop) process.exit(2);
process.exit(missed ? 1 : 0);