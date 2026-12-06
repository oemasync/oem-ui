#!/usr/bin/env node
/**
 * Dead-anchor check for the built showcase.
 *
 * Every built page is parsed - each `index.html` AND the root `404.html`,
 * which is a real built document a reader can land on and which carries its
 * own links. Every href that carries a fragment (href="#x", href="/path/#x",
 * href="../family/#x") must resolve to an id that exists on the TARGET page.
 * A dead anchor is a link that navigates nowhere: the reader clicks and the
 * page does not move.
 *
 * A BARE `href="#"` is allowed and is not an offender. It is the documented
 * inert row - the wrapper's fallback for a leaf with no destination, and the
 * `href="#"` a demo uses where a real URL would be a lie. It navigates to the
 * top of the current page and is deliberately excluded, so only a fragment
 * that NAMES an id is judged. `href="#"` with an empty fragment is the single
 * carve-out; `#x` with a non-empty fragment is always checked.
 *
 * Only links whose target is another BUILT page (or the current one) are
 * judged; a link to a real off-site or non-HTML route is the crawler's
 * brokenLinks pass, not this one.
 *
 * Exits 1 and lists every offender, or exits 0 when the build is clean.
 * Usage: node tests/check-anchors.mjs [distDir]
 */
import { readdirSync, readFileSync, statSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, relative, sep, posix, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

function walk(dir, out = []) {
	for (const name of readdirSync(dir)) {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) walk(p, out);
		else if (name === 'index.html' || name === '404.html') out.push(p);
	}
	return out;
}

/** Ids declared on a page, from the raw HTML (id="..." only, no DOM needed). */
function idsOf(html) {
	const ids = new Set();
	for (const m of html.matchAll(/\sid="([^"]*)"/g)) ids.add(m[1]);
	return ids;
}

/** hrefs that point at a fragment, paired with a coarse locator for the report. */
function anchorsOf(html) {
	const out = [];
	for (const m of html.matchAll(/<a\b[^>]*\shref="([^"]*#[^"]*)"/g)) {
		const cls = (m[0].match(/class="([^"]*)"/) || [, ''])[1];
		const text = (m[0].match(/>([^<]*)</) || [, ''])[1].trim();
		out.push({ href: m[1], cls, text });
	}
	return out;
}

/** Resolve a href against the page that carries it, to a built page path. */
function resolve(pagePath, href) {
	const hashAt = href.indexOf('#');
	const before = href.slice(0, hashAt).split('?')[0];
	const dir = posix.dirname(pagePath);
	const joined = before === '' ? pagePath : posix.normalize(posix.join(dir, before));
	return joined.endsWith('/') ? joined + 'index.html' : joined;
}

/** Every offender in a dist tree. Pure, so the self-test can drive it directly. */
function findDead(dist) {
	const pages = walk(dist);
	const html_ = new Map();
	for (const p of pages) {
		html_.set('/' + relative(dist, p).split(sep).join('/'), readFileSync(p, 'utf8'));
	}
	const ids = new Map([...html_].map(([k, v]) => [k, idsOf(v)]));
	const dead = [];
	for (const [pagePath, html] of html_) {
		for (const { href, cls, text } of anchorsOf(html)) {
			const frag = href.slice(href.indexOf('#') + 1);
			if (frag === '') continue; // bare "#" is the documented inert row
			const targetPath = resolve(pagePath, href);
			const targetIds = ids.get(targetPath);
			if (targetIds === undefined) continue; // not a built page; crawler's job
			if (!targetIds.has(frag)) {
				dead.push({ page: pagePath, href, target: targetPath, frag, cls, text });
			}
		}
	}
	return { pages, dead };
}

/**
 * Negative self-test. A check that cannot fail is not a check: build a
 * throwaway pair of pages in a temp dir - one anchor that resolves, one that
 * does not, one bare "#" - and assert the exit code is 1 with exactly the dead
 * one named, then repair the dead anchor and assert 0. This runs on every
 * invocation, so a regression in the matcher surfaces as a self-test failure
 * rather than as a silently green build.
 */
function selfTest() {
	const dir = mkdtempSync(join(tmpdir(), 'cm-anchors-'));
	const problems = [];
	try {
		const write = (rel, body) => {
			const p = join(dir, rel);
			mkdirSync(dirname(p), { recursive: true });
			writeFileSync(p, body);
		};
		const run = () =>
			spawnSync(process.execPath, [new URL(import.meta.url).pathname, dir], {
				encoding: 'utf8',
				env: { ...process.env, CM_ANCHORS_NO_SELFTEST: '1' },
			});

		write(
			'index.html',
			'<section id="live">live</section>' +
				'<a id="l1" href="#live">live</a>' +
				'<a id="l2" href="#dead">dead</a>' +
				'<a id="l3" href="#">inert</a>' +
				'<a id="l4" href="sub/#there">cross</a>',
		);
		write('sub/index.html', '<section id="there">there</section>');

		const bad = run();
		if (bad.status !== 1) {
			problems.push(`self-test: expected exit 1 on a dead anchor, got ${bad.status}`);
		}
		if (!/dead anchors: 1/.test(bad.stderr)) {
			problems.push(`self-test: expected "dead anchors: 1", got: ${bad.stderr.trim()}`);
		}
		if (!/#dead/.test(bad.stderr)) {
			problems.push(`self-test: expected the dead anchor in the report, got: ${bad.stderr.trim()}`);
		}
		if (/#live/.test(bad.stderr) || /#there/.test(bad.stderr) || /#"/.test(bad.stderr)) {
			problems.push(`self-test: a live or bare "#" anchor was reported: ${bad.stderr.trim()}`);
		}

		write(
			'index.html',
			'<section id="live">live</section>' +
				'<a id="l1" href="#live">live</a>' +
				'<a id="l2" href="#live">live</a>' +
				'<a id="l3" href="#">inert</a>' +
				'<a id="l4" href="sub/#there">cross</a>',
		);
		const good = run();
		if (good.status !== 0) {
			problems.push(`self-test: expected exit 0 once repaired, got ${good.status}: ${good.stderr.trim()}`);
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
	return problems;
}

const selfTestProblems = process.env.CM_ANCHORS_NO_SELFTEST === '1' ? [] : selfTest();
if (selfTestProblems.length) {
	console.error('check-anchors self-test FAILED');
	for (const p of selfTestProblems) console.error(`  ${p}`);
	process.exit(1);
}

const dist = process.argv[2] || 'dist';
const { pages, dead } = findDead(dist);

if (dead.length) {
	console.error(`dead anchors: ${dead.length}`);
	for (const d of dead) {
		console.error(`  ${d.page}  ${d.href}  ->  no #${d.frag} on ${d.target}`);
		console.error(`      a.${d.cls} "${d.text}"`);
	}
	process.exit(1);
}
console.log(`anchors: 0 dead across ${pages.length} built pages`);