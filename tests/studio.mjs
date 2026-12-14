#!/usr/bin/env node
/**
 * oem-ui — studio tests (the Lane C kit's own suite).
 *
 * `npm test` runs this AFTER tests/styles.mjs, so the plumbing stays
 * green without the kit: tests/studio/ holds Lane C's *.test.mjs
 * files (one `check(name, fn)` harness per file, publishing counts on
 * globalThis.__cmStudioResults exactly like tests/styles/*.mjs
 * publish __cmStyleResults), and until that lane lands there are
 * none — which is a PASS with 0 checks, not an error.
 *
 * A file that throws at import time is a FAILURE, not a crash: the
 * runner names it and keeps going, so one broken file cannot hide the
 * state of the rest.
 */
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'tests/studio');

const files = existsSync(dir)
	? readdirSync(dir)
		.filter((f) => f.endsWith('.test.mjs'))
		.sort()
	: [];

let passed = 0;
const failed = [];

for (const f of files) {
	try {
		await import(pathToFileURL(join(dir, f)).href);
		const r = globalThis.__cmStudioResults;
		if (!r) throw new Error('reported no counts (globalThis.__cmStudioResults missing)');
		passed += r.passed;
		failed.push(...(r.failed ? [[f, `${r.failed} check(s) failed`]] : []));
		delete globalThis.__cmStudioResults;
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
