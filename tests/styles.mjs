#!/usr/bin/env node
/**
 * oem-ui — style tests (the multi-style axis).
 *
 * `npm test` runs this AFTER tests/run.mjs. The split is deliberate:
 * three branches are editing run.mjs at once, and a second file keeps
 * the contract suite's 950-odd checks untouched while the style work
 * lands. Each file in tests/styles/ is also runnable on its own:
 *
 *   node tests/styles/runtime.mjs
 *
 * The runner imports every tests/styles/*.mjs in sorted order and
 * prints the same "N passed, M failed" line run.mjs prints, so a
 * caller that greps for a summary sees one.
 *
 * A file that throws at import time is a FAILURE, not a crash: the
 * runner names it and keeps going, so one broken slice cannot hide
 * the state of the others.
 */
import { readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'tests/styles');

const files = readdirSync(dir)
	.filter((f) => f.endsWith('.mjs'))
	.sort();

if (!files.length) {
	console.error('no tests/styles/*.mjs found — the runner measured nothing');
	process.exit(1);
}

let passed = 0;
const failed = [];

for (const f of files) {
	try {
		await import(pathToFileURL(join(dir, f)).href);
		const r = globalThis.__cmStyleResults;
		if (!r) throw new Error('reported no counts (globalThis.__cmStyleResults missing)');
		passed += r.passed;
		failed.push(...(r.failed ? [[f, `${r.failed} check(s) failed`]] : []));
		delete globalThis.__cmStyleResults;
	} catch (e) {
		failed.push([f, e && e.message ? e.message : String(e)]);
		console.log(`FAIL  ${f}\n        ${e && e.stack ? e.stack.split('\n')[0] : e}`);
	}
}

console.log(`\n${passed} passed, ${failed.length} failed`);
if (failed.length) {
	for (const [n, m] of failed) console.error(`  FAIL ${n}: ${m}`);
	process.exitCode = 1;
}