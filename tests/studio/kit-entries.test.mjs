/**
 * The studio kit's entry points: the two scaffold files and the layout that
 * mounts them. These are file-shape checks, not behaviour tests — the kit is
 * a header until Lane C fills it, and what must hold now is that the entry
 * points exist, register the hook, and load in the right order.
 */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import { checks } from './_lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

const { check, assert, finish } = checks();

check('kit.css exists and holds only its header comment', () => {
	assert(existsSync(join(root, 'src/styles/studio/kit.css')), 'src/styles/studio/kit.css is missing');
	const css = read('src/styles/studio/kit.css');
	// A comment-stripped sheet must be empty: the scaffold paints nothing.
	const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '').trim();
	assert(stripped === '', `kit.css has rules outside its comment: ${JSON.stringify(stripped.slice(0, 120))}`);
});

check('kit.css tells the integrator to add one import per component', () => {
	const css = read('src/styles/studio/kit.css');
	assert(/@import/.test(css), 'the header does not mention @import');
	assert(/one/.test(css), 'the header does not say one per component');
});

check('kit.js registers window.cliMono.studio without replacing the runtime', () => {
	assert(existsSync(join(root, 'src/js/studio/kit.js')), 'src/js/studio/kit.js is missing');
	const js = read('src/js/studio/kit.js');
	const sandbox = { window: { cliMono: { runtime: 'kept' } } };
	vm.runInNewContext(js, sandbox);
	assert(sandbox.window.cliMono.runtime === 'kept', 'kit.js replaced the runtime object');
	assert(sandbox.window.cliMono.studio && typeof sandbox.window.cliMono.studio === 'object', 'kit.js did not register window.cliMono.studio');
});

check('kit.js has no style literal in it', () => {
	const js = read('src/js/studio/kit.js');
	assert(!/iris/.test(js), 'kit.js names a style; the kit must stay style-agnostic');
});

check('StudioPage offers the three styles through Head', () => {
	const page = read('src/astro/studio/StudioPage.astro');
	assert(/STUDIO_STYLES/.test(page) && /'void', 'iris', 'studio'/.test(page), 'StudioPage does not offer void, iris, studio to Head');
});

check('StudioPage loads the kit with script tags, in runtime-then-kit order', () => {
	const page = read('src/astro/studio/StudioPage.astro');
	const runtime = page.indexOf('src="../../js/cli-mono.js"');
	const kit = page.indexOf('src="../../js/studio/kit.js"');
	assert(runtime !== -1 && kit !== -1, 'StudioPage does not load the runtime and kit.js with script tags');
	assert(runtime < kit, 'kit.js must load after cli-mono.js');
	// The kit sheet is CSS: it arrives as a frontmatter import (or a link),
	// never a script tag, and it must be referenced at all.
	assert(page.includes('../../styles/studio/kit.css'), 'StudioPage does not load the kit sheet');
	// A frontmatter import of either side-effect-only file would be
	// tree-shaken, so both must be tag form.
	assert(!/import .*kit\.js/.test(page), 'kit.js is imported in frontmatter, which the runtime would tree-shake');
});

check('StudioPage exposes the section slots the conventions name', () => {
	const page = read('src/astro/studio/StudioPage.astro');
	for (const slot of ['sidebar', 'toolbar', 'main', 'detail', 'status', 'dialog', 'callout', 'empty', 'toast']) {
		assert(new RegExp(`slot name="${slot}"`).test(page), `StudioPage has no "${slot}" slot`);
	}
});

check('the studio index discovers screens and has an empty state', () => {
	const page = read('src/pages/studio/index.astro');
	assert(/import\.meta\.glob\(\s*'\.\/.*\.astro'/.test(page), 'the index does not discover src/pages/studio/*.astro with a glob');
	assert(/No studio screens yet/.test(page), 'the index has no empty-state line');
});

finish();