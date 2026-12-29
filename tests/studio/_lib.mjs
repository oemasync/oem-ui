/**
 * Minimal check harness for the studio suite.
 *
 * A test file calls checks() and finish(); the runner (tests/studio.mjs)
 * imports the file and reads the counts it leaves on globalThis. Keeping
 * the counts in one place means a file that throws at import is counted as
 * one failure by the runner instead of silently passing.
 */

export function checks() {
	const results = { passed: 0, failed: [] };

	function check(name, fn) {
		try {
			const value = fn();
			if (value === false) throw new Error('returned false');
			results.passed += 1;
			console.log(`  ok  ${name}`);
		} catch (err) {
			results.failed.push([name, err && err.message ? err.message : String(err)]);
			console.log(`FAIL  ${name}\n        ${results.failed[results.failed.length - 1][1]}`);
		}
	}

	function assert(condition, message) {
		if (!condition) throw new Error(message || 'assertion failed');
	}

	function finish() {
		console.log(`\n${results.passed} passed, ${results.failed.length} failed`);
		if (results.failed.length) {
			for (const [name, message] of results.failed) console.error(`  FAIL ${name}: ${message}`);
			process.exitCode = 1;
		}
		globalThis.__studioResults = { passed: results.passed, failed: results.failed.length };
	globalThis.__cmStudioResults = globalThis.__studioResults;
	}

	return { check, assert, finish };
}