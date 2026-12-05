#!/usr/bin/env node
/**
 * Dead-anchor check for the built showcase.
 *
 * Every built index.html is parsed; every href that carries a fragment
 * (href="#x", href="/path/#x", href="../family/#x") must resolve to an id
 * that exists on the TARGET page. A dead anchor is a link that navigates
 * nowhere: the reader clicks and the page does not move.
 *
 * Only links whose target is another BUILT page (or the current one) are
 * judged; a link to a real off-site or non-HTML route is the crawler's
 * brokenLinks pass, not this one.
 *
 * Exits 1 and lists every offender, or exits 0 when the build is clean.
 * Usage: node tests/check-anchors.mjs [distDir]
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep, posix } from 'node:path';

const dist = process.argv[2] || 'dist';

function walk(dir, out = []) {
	for (const name of readdirSync(dir)) {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) walk(p, out);
		else if (name === 'index.html') out.push(p);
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

const pages = walk(dist);
const html_ = new Map();
for (const p of pages) {
	html_.set('/' + relative(dist, p).split(sep).join('/'), readFileSync(p, 'utf8'));
}
const ids = new Map([...html_].map(([k, v]) => [k, idsOf(v)]));

/** Resolve a href against the page that carries it, to a built page path. */
function resolve(pagePath, href) {
	const hashAt = href.indexOf('#');
	const before = href.slice(0, hashAt).split('?')[0];
	const dir = posix.dirname(pagePath);
	const joined = before === '' ? pagePath : posix.normalize(posix.join(dir, before));
	return joined.endsWith('/') ? joined + 'index.html' : joined;
}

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

if (dead.length) {
	console.error(`dead anchors: ${dead.length}`);
	for (const d of dead) {
		console.error(`  ${d.page}  ${d.href}  ->  no #${d.frag} on ${d.target}`);
		console.error(`      a.${d.cls} "${d.text}"`);
	}
	process.exit(1);
}
console.log(`anchors: 0 dead across ${pages.length} built pages`);