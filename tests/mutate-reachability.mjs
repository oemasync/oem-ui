#!/usr/bin/env node
/* Mutation harness for the reachability half of check-design-sync.sh.
 *
 * A test you have not tried to break is a guess. Each mutant removes or
 * neutralises ONE behaviour in the drift checker. A correct mutant makes
 * the suite FAIL. A mutant that leaves the suite green is reported as a
 * NO-OP, never as a pass - a pattern that stopped matching is a broken
 * mutation, not a successful one.
 *
 * Three defects this harness itself shipped with, all fixed here:
 *
 *  1. The table's THIRD column is the replacement, and the loop ignored it,
 *     deleting the needle instead. Every "kill" was therefore a mutation
 *     nobody wrote.
 *  2. A deletion that leaves the shell unbalanced (an orphan `done`, `fi`,
 *     or a dangling `find` continuation) makes the suite fail for a SYNTAX
 *     ERROR, which proves nothing about the test. Every mutant is now
 *     gated on `bash -n` before the suite runs, and a mutant that does not
 *     parse is reported BROKEN, never as a kill.
 *  3. `root` came from process.cwd(), so the harness measured whatever
 *     tree it was launched from. It now derives from its own path.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const script = join(root, 'scripts/check-design-sync.sh');
const orig = readFileSync(script, 'utf8');

/* Each mutant: [name, the exact substring to replace, the replacement].
 * A replacement of '' deletes the span. */

// The UNREACHABLE line as the script writes it: bash's $'\n' ANSI-C
// quoting, which an ordinary JS literal would collapse into a real newline.
const TAB6 = '\t'.repeat(6);
const UNREACH = 'out+="  UNREACHABLE  $v is vendored but nothing imports it"$' + String.raw`'\n'`;

const MUTANTS = [
	{
		name: 'drop the UNREACHABLE report (bytes-only drift, the original bug)',
		file: script,
		// String.raw: the needle carries bash's $'\n' ANSI-C quoting, and
		// an ordinary literal turns that backslash-n into a REAL newline -
		// which is not what the script contains, so the replace silently
		// missed and the mutant read as BROKEN.
		from: UNREACH + '\n' + TAB6 + 'stale=1; tstale=1',
		to: UNREACH,
	},
	{
		name: 'drop only the stale=1 (reports the file but never fails)',
		file: script,
		from: UNREACH + '\n' + TAB6 + 'stale=1; tstale=1',
		to: UNREACH,
	},
	{
		name: 'revert to matching the full vendored PATH (misses @import consumers)',
		file: script,
		from: 'for v in "tokens.css" "base.css" "components.css"; do',
		to: 'for v in "styles/cli-mono/tokens.css" "styles/cli-mono/base.css" "styles/cli-mono/components.css"; do',
	},
	{
		name: 'require an import in any file, ignoring extension filters entirely',
		file: script,
		from: '		sources=$(find "$t" \\\n			\\( -type d \\( -name node_modules -o -name .git -o -name dist \\\n				-o -name build -o -name target -o -name .astro \\\n				-o -name .next -o -name vendor \\) -prune \\) -o \\\n			\\( -type f \\\n			\\( -name \'*.astro\' -o -name \'*.ts\' -o -name \'*.tsx\' -o -name \'*.js\' -o -name \'*.jsx\' \\\n				-o -name \'*.css\' -o -name \'*.mjs\' -o -name \'*.html\' \\\n				-o -name \'*.py\' \\) \\\n			! -path "*/styles/cli-mono/*" ! -path "$t/$CD/*" \\\n			! -name \'cli-mono.js\' \\\n			! -name \'cli-mono-theme-guard.js\' -print \\) 2>/dev/null)',
		to: '		sources=$(find "$t" -type f 2>/dev/null)',
	},
	{
		name: 'scan the vendored dir too (a file "imports" itself)',
		file: script,
		from: '! -path "$t/$CD/*" \\\n\t\t\t! -name \'cli-mono.js\' \\\n\t\t\t! -name \'cli-mono-theme-guard.js\' -print \\)',
		to: '-print \\)',
	},
	{
		name: 'gate on src/ existing, so a bare install reads as in sync',
		file: script,
		from: 'if [ -n "$sources" ]; then',
		to: 'if [ -n "$sources" ] && [ -d "$t/src/components" ]; then',
	},
	{
		name: 'make the runtime advisory disappear (should stay a note, not a fail)',
		file: script,
		from: 'echo "  note: $t vendors cli-mono.js but references no script tag for it"',
		to: 'echo "  NOTE-DISABLED: $t vendors cli-mono.js"',
	},
	{
		// THE FIVE THIS CYCLE ADDED. The first two hid in the --flat
		// layout, the one install.sh documents for a project with no src/
		// tree at all, and both reported "in sync" on a consumer that had
		// vendored the entire library and loaded none of it.
		//
		// js_dir_for used ${d#"$t"/}, which returns its input UNCHANGED
		// when there is nothing to strip. The vendored JS directory IS the
		// project root in a flat install, so every lookup became
		// "/a/b//a/b/cli-mono.js" and both JS files reported MISSING.
		name: 'revert js_dir_for to the strip that no-ops at the project root',
		file: script,
		from: '\tif [ "$1" = "$t" ]; then printf \'.\'; return 0; fi\n\tprintf \'%s\' "${1#"$t"/}"\n}',
		to: '\tprintf \'%s\' "${1#"$t"/}"\n}',
	},
	{
		// Scanning $t/src meant a static consumer - pages are plain .html at
		// the root, no src/ tree - produced an EMPTY source set, so the
		// entire reachability pass was skipped. Restoring $t/src puts the
		// dev-blog bug back for the --flat layout specifically.
		name: 'rescan $t/src only, so a static consumer has no sources to check',
		file: script,
		from: 'sources=$(find "$t" \\',
		to: 'sources=$(find "$t/src" \\',
	},
	{
		// .html is the only source language a --flat consumer has. Without
		// it in the filter the scan is empty for every static site, which
		// is the same silent pass as scanning the wrong root.
		name: 'drop .html from the scanned extensions',
		file: script,
		from: " -o -name '*.html' \\",
		to: ' \\',
	},
	{
		// A page that NAMES the guard in a comment has not loaded it. This
		// mutant is the one that would have shipped a checker satisfied by
		// the word "cli-mono-theme-guard.js" appearing in a sentence.
		name: 'count a comment as a reference to the guard',
		file: script,
		from: 'blob=$(printf \'%s\' "$blob" | perl -0pe \'s/<!--.*?-->//gs; s/^[ \t]*#.*$//gm\')',
		to: '# comment stripping removed',
	},
	{
		// spacetime-rpm pastes the whole guard file into a <script>, so no
		// filename appears on its page. Matching only the name called a
		// shipped, wired guard UNREACHABLE - a false positive, which is
		// the failure mode this whole script is written against.
		name: 'stop recognising the guard by its body (inline-verbatim consumers)',
		file: script,
		from: '\t\t\t*"$(guard_sig)"*) ;;',
		to: '',
	},
	{
		// A signature generated from the guard source cannot rot; one
		// hand-copied here would stop matching its own guard the moment
		// the guard changed, and the check would go quietly inert.
		name: 'hardcode a guard signature that no longer matches the guard',
		file: script,
		from: 'sed -n \'/^(function () {/,/^})();/p\' \\\n\t\t\t\t\t"$SRC/src/js/cli-mono-theme-guard.js" |\n\t\t\t\t\tgrep -o "s === \'light\' || s === \'dark\'" | head -1',
		to: 'printf \'%s\' "s === \'light\' || s === \'dark\' || s === \'NEVER\'"',
	},
];

const run = () => spawnSync('node', [join(root, 'tests/run.mjs')], { encoding: 'utf8' });
const syntaxOk = (text) => {
	const f = join(mkdtempSync(join(tmpdir(), 'cm-syn-')), 'x.sh');
	writeFileSync(f, text);
	const r = spawnSync('bash', ['-n', f], { encoding: 'utf8' });
	rmSync(dirname(f), { recursive: true, force: true });
	return r.status === 0;
};

const baseline = run();
if (baseline.status !== 0) {
	console.error('baseline suite is not green; fix that before mutating');
	process.exit(1);
}
console.log(`baseline: ${(baseline.stdout.match(/(\d+) passed/) || [])[0]}\n`);

let killed = 0, missed = 0, noop = 0, broken = 0;
for (const m of MUTANTS) {
	const { name, file, from, to } = m;
	const text = readFileSync(file, 'utf8');
	// A REPLACER FUNCTION, not a replacement string: the needles carry
	// bash's $'…' ANSI-C quoting, and in a replacement string `$'` is the
	// special pattern "the text after the match" - so the tail was silently
	// eaten and the mutant came out as a different edit (or none).
	let mutated = text.replace(from, () => to);
	if (mutated === text) {
		console.log(`  NO-OP   ${name}\n            !! pattern did not match the source; this is a BROKEN mutation, not a pass`);
		noop++;
		continue;
	}
	// A mutant that breaks the bash proves nothing: the suite would fail on
	// the parse error, not on the behaviour the mutant removed.
	if (!syntaxOk(mutated)) {
		console.log(`  BROKEN  ${name}\n            !! the mutated script does not pass \`bash -n\`; the kill would be a syntax error`);
		broken++;
		continue;
	}
	writeFileSync(file, mutated);
	const r = run();
	writeFileSync(file, text);
	if (r.status !== 0) {
		const line = (r.stdout.match(/FAIL[^\n]*/g) || []).slice(0, 2).join(' | ');
		console.log(`  KILLED  ${name}\n            -> ${line}`);
		killed++;
	} else {
		console.log(`  MISSED  ${name}\n            !! the suite stayed green; the test does not actually guard this`);
		missed++;
	}
}

const after = run();
console.log(`\n${killed} killed, ${missed} missed, ${noop} no-op, ${broken} broken`);
console.log(`suite after restore: ${after.status === 0 ? 'green' : 'RED'}`);
process.exit(missed || noop || broken || after.status !== 0 ? 1 : 0);