/**
 * The showcase's family list — ONE declaration, read by every route.
 *
 * `getStaticPaths` is compiled into its own chunk and cannot see a
 * component body's scope, so the family names have to live at module
 * scope to be reachable from more than one page. They live HERE rather
 * than in `[...family].astro` because a second route needs them: the
 * compare view emits one page per family, and a restated list is a
 * second ledger that drifts the moment a family is added to the rail.
 *
 * The sizes are the rail's group sizes, written as [name, size] pairs so
 * the contract suite's group-sum check keeps reading one authoritative
 * list. `tests/styles/compare.mjs` asserts the rail and this module
 * agree, which is the anti-drift guard for the pair.
 */
export const NAV_GROUP_SIZES: [string, number][] = [
	['foundation', 5],
	['surfaces', 11],
	['tables', 6],
	['panels', 6],
	['content', 9],
	['prose', 10],
	['layout', 7],
	['composed', 10],
	['reference', 4],
];

/** The family names, in rail order. Derived, never restated. */
export const FAMILIES: string[] = NAV_GROUP_SIZES.map(([label]) => label);