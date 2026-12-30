#!/usr/bin/env node
/**
 * Verify the studio style end to end.
 *
 *   node scripts/verify-studio-style.mjs
 *
 * Three real gates, in order, and the process exits non-zero if any fails:
 *   1. `npm run build` — the showcase compiles and the studio CSS ships.
 *   2. `npm test` — tests/run.mjs (contract suite) and tests/styles.mjs
 *      (per-style token and delta contracts) must report 0 failures.
 *   3. the studio contrast rows for ink, ink-dim, ink-faint, accent and
 *      focus on the six surfaces in both dark and light themes must all
 *      clear WCAG AA (4.5:1 for text, 3:1 for the focus ring).
 *
 * The gate reads the generated report; it does not lower, skip or restate
 * a check.
 */

import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tmp = mkdtempSync(join(tmpdir(), 'verify-studio-'));
let failures = 0;

const run = (label, cmd, args) => {
	console.log(`\n== ${label} ==`);
	const r = spawnSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
	const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
	writeFileSync(join(tmp, `${label.replace(/\W+/g, '_')}.log`), out);
	if (r.status !== 0) {
		failures += 1;
		console.log(`FAILED (exit ${r.status})`);
		console.log(out.split('\n').slice(-40).join('\n'));
		return false;
	}
	const summaries = out.split('\n').filter((l) => /passed, \d+ failed/.test(l));
	for (const s of summaries) console.log(s.trim());
	console.log('ok');
	return true;
};

const ROW = /^\| --([a-z0-9-]+) \| --([a-z0-9-]+) \| ([\d.]+):1 \| (AA|AAA|Fail) \|$/;
const NEEDED = ['ink', 'ink-dim', 'ink-faint', 'accent', 'focus'];
const SURFACES = ['bg', 'bg-2', 'bg-3', 'panel', 'panel-nested', 'surface-raised'];

const buildOk = run('build', 'npm', ['run', 'build']);
const testOk = run('tests', 'npm', ['test']);

if (buildOk && testOk) {
	console.log('\n== studio contrast ==');
	const r = spawnSync('node', ['scripts/measure-contrast.mjs'], { encoding: 'utf8' });
	if (r.status !== 0) {
		failures += 1;
		console.log('FAILED: measure-contrast exited non-zero');
	} else {
		const text = r.stdout;
		const start = text.indexOf('## studio style');
		const end = start === -1 ? -1 : text.indexOf('\n## ', start + 1);
		const section = start === -1 ? '' : text.slice(start, end === -1 ? undefined : end);

		// Collect rows per theme and token: `theme: token -> surface -> row`.
		const themes = new Map();
		let theme = null;
		for (const line of section.split('\n')) {
			const h = line.match(/^### (dark|light) theme$/);
			if (h) theme = h[1];
			const m = line.match(ROW);
			if (m && theme) {
				const key = `${theme}:${m[1]}`;
				if (!themes.has(key)) themes.set(key, new Map());
				themes.get(key).set(m[2], { ratio: m[3], level: m[4] });
			}
		}

		let contrastFailures = 0;
		for (const t of ['dark', 'light']) {
			console.log(`\n-- ${t} --`);
			for (const token of NEEDED) {
				const bySurface = themes.get(`${t}:${token}`) ?? new Map();
				for (const surface of SURFACES) {
					const row = bySurface.get(surface);
					if (!row) {
						contrastFailures += 1;
						console.log(`  MISSING ${token} on ${surface}`);
						continue;
					}
					const ok = row.level === 'AA' || row.level === 'AAA';
					if (!ok) contrastFailures += 1;
					console.log(`  ${token.padEnd(11)} ${surface.padEnd(17)} ${row.ratio.padStart(7)}:1  ${row.level}`);
				}
			}
		}
		if (contrastFailures > 0) {
			failures += contrastFailures;
			console.log(`\nCONTRAST: ${contrastFailures} row(s) missing or below AA`);
		} else {
			console.log('\nCONTRAST: every required row clears AA');
		}
	}
}

console.log(`\n${failures === 0 ? 'PASS' : `FAIL (${failures})`}`);
process.exit(failures === 0 ? 0 : 1);