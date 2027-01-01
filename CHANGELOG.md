## Unreleased — terminal-refined redesign

### Fixed
- **a chip's remove button was a 20px box on a coarse pointer.** A transparent
  `::before` halo made the hit walk read 44px while the element's own box —
  what WCAG target-size audits measure — stayed 20×20 (16 instances on `/`).
  On a coarse pointer `.cm-chip__x` now takes `min-inline-size`/`min-block-size:
  var(--tap)` with negative margins handing the growth back, so the chip's
  layout and paint do not move. `tests/verify-a20-tap.py` now asserts the box
  floor for it (in both styles), and that no two removes' boxes overlap.
- **the resize handle was a 310×9 box at 390 coarse.** The `::before` halo
  centred a `--tap` square on the 9px seam by inset, so a hit walk read 44px
  while the box stayed 9px in the drag axis. On a coarse pointer the handle's
  box now takes `--tap` in the drag axis (block when stacked, inline when
  side-by-side) with negative margins handing the growth back; the seam's
  paint moved to `::before` at the new `--resize-seam` token (9px, declared in
  both styles' theme-independent blocks) so the grown box does not paint a
  bar. The focus ring offsets to the painted seam.
- **a menubar word was 42px wide in iris.** Iris's face sets "file" in 42.3px
  at 390 coarse, under the floor; void's mono face measured 56px, so the
  defect was style-only. On a coarse pointer `.cm-menubar__trigger` takes
  `min-inline-size`/`min-block-size: var(--tap)` — the flex bar shifts a short
  word's neighbours instead of overlapping them.
- **data-table row checkboxes were 17×17 boxes on a coarse pointer.** The
  `::before` halo made a hit walk read 44px while the input's own box stayed
  `--cm-box`, the number a WCAG 2.5.8 target-size audit reads (11 instances
  on the tables page). On a coarse pointer the input is the `--tap` box and
  the drawn square (`--cm-box`, border and checked fill) moves to `::before`,
  centred inside it, so the target grows without the mark doing so; the cell
  stays `--tap` tall so adjacent rows cannot overlap.
  `tests/verify-a20-tap.py` now asserts the box floor for it.
- **/testing tabs pointed at panels that did not exist.** The four `pt1`–`pt4`
  tabs carried `aria-controls="pp1"`…`"pp4"` but no element had those ids, so
  the references dangled. The panels now exist (`role="tabpanel"`,
  `aria-labelledby` back at their tabs, first shown, rest `hidden`), matching
  the showcase tabs, and `tests/run.mjs` checks the /testing page's
  references the way it already checked the showcase's.
- **iris: the shared-CSS reasons it read as "void recoloured".** All of them
  are in the layers both styles load, and void's computed values are pinned:
  `tests/dump-computed.py` diffs a void build against `origin/master`'s, in
  both themes at 390 and 1280, and the differences it reports are the B
  items' geometry, H1's dialog geometry, and the knock-on heights of both.
  The full diff is written out unfiltered - the dump no longer caps a page's
  diff at 400 lines - and every line is classified in the commit that
  reports it.
  - a dialog or a bottom-sheet drawer is no longer pinned to the top of its
    section. `.cm-section--pad > *` zeroed the block margin of every child and
    so out-ran `.cm-dialog { margin: auto }`; the rule is now
    `.cm-section--pad > :not(:where(dialog))`, which adds no specificity and
    leaves the dialog to centre itself.
  - the bordered components that never read a radius token now read one:
    cards and panels take `--radius-lg`, chips, marks, step markers and addons
    take `--radius-sm`, and the chat, attachment, quiz and scroller families -
    which `tests/run.mjs` holds sharp-corner-only in `components.css` - take
    theirs from `components.css` behind `var(--radius*)`. Void's four radius
    tokens are `0`, so the void build is unchanged; those four corner checks
    now accept a radius TOKEN and still fail on a literal.
  - a joined group reads as ONE control in iris: the outer corners round and
    the inner ones square off, for `.cm-btn-group--joined` and
    `.cm-input-group` alike, and the addon's frame is the field's frame
    (`--control-border`, not `--ink-faint`).
  - the void row hover keeps its background. The inversion's descendant reset
    is now gated on the nearest style root, two levels deep, so a void page
    and a `data-cm-style="void"` subtree inside an iris page still invert, and
    an iris subtree (including one inside a void page) keeps its chip tints.
    A subtree with NO style attribute of its own is not a void subtree - see
    the `data-cm-theme` requirement below.
  - new per-theme hook tokens, declared in all five theme blocks of
    `tokens.css` and restated in all five of `iris.tokens.css`:
    `--selected-bg` / `--selected-fg` (the filled state: step marker, pager
    current, calendar selection, dot on, bubble, method POST, guildrail
    pill/badge/unread, bell count, artwork ring, section/row on, head badge,
    carousel page), `--meter-fill` (progress, readbar, quiz bar, slider fill),
    `--control-checked` (a checked box or radio, the switch's on track),
    `--control-off` / `--control-off-line` / `--control-off-ring` (the
    switch's off track, its knob border and its ring), `--check-fill` (void's
    ink-dim), `--count-fg` (void's `--panel`, iris's white, graded at 4.5:1
    because the iris indigo fill left the old `--panel` text at 3.11:1),
    `--control-border` (void's `--ink-faint`), `--field-font` (void's 16px
    iOS-zoom floor), `--rail-row-h` / `--rail-nav-row-h` (void's 24px and
    44px), `--nav-active-bg` / `--nav-active-mark` / `--nav-active-weight`.
    Void's values are what it already painted.
  - `--check-fill`, `--nav-active-mark` and `--nav-active-bg` are declared in
    each THEME block, not aliased on the style root: a `var()` alias there
    resolves against the outer theme, so a themed island - the showcase has a
    `data-cm-theme="light"` one - would paint the outer theme's value.
    `--sidebar-accent` keeps master's iris `#1c1c21` / `#f4f4f5`; it had been
    set to void's `#222222` / `#ececec` at all five sites.
  - `--tracking-wide: 0` in iris: fourteen rules write
    `letter-spacing: var(--tracking-wide)` directly, and void's `0.12em` left
    table, calendar, chart and message-list labels at 1.44px under a
    sentence-case style. Void keeps `0.12em`, restated in its own block.
  - L1 the slider thumb is 14px and round in iris, 10px and square in void.
  - L2 the byline's separator is not pulled back under iris's UI face.
  - L3/L5 a fine pointer gets iris's 14px control type and a 32px rail row; a
    coarse pointer keeps void's 16px floor and 44px rail row, which is what
    stops iOS zooming a focused field. The overrides live in
    `iris.tokens.css` under `@media (pointer: fine)` with block 1's own
    selectors: in `iris.css` they were `:where()`-prefixed and lost on the
    same element, so the fine path did nothing. `tests/verify-iris-pointer.py`
    measures all four cases in Chromium, which is the only engine here that
    will report a pointer capability.
  - L4 the field, the search field and the code field read `--font-ui`, which
    is the mono face in void.
  - B1 `.cm-spec__label` keeps a 6.5rem floor and never breaks mid-token. The
    floor was `min-inline-size: max(6.5rem, max-content)`, which is invalid CSS
    - intrinsic keywords are not allowed inside `max()` - so the browser
    dropped the declaration and the floor was gone.
  - B2 a close button keeps the 44px tap floor. B5 a toast is a panel with a
    shadow, and its close sits at the END of the row. B7 an endpoint may wrap
    and its path may break. The calendar grid stays a HUGGING
    `min(tap*7, 100%)` - filling the panel was tried and reverted, because
    `table-layout: fixed` divided the stretched table into 113.3px columns and
    the 44px day floated inside (verify-calendar failed in both styles) - and
    it is CENTRED in its card with `margin-inline: auto`, so a wide panel no
    longer leaves it stranded at the start.
  - M4 the table hover, the scroller link hover, the row icon and the
    selected-row hover read the control-hover pair instead of an unscoped ink
    inversion. Void's selected-row hover keeps its own ink inversion with a
    `--bg` inset shadow, distinct from the plain row's hover: the quiet pair
    is void's ink/bg too, so the two painted the same fill and the selected
    state was a shadow the same colour as the row (verify-forced-colors'
    hover flip changed 0 px; master changed 153).
- `tests/styles/tokens.mjs` and `tests/run.mjs` pin void's hook values (the
  ink inversion for a selection, a meter and a checked control, `--selected-fg`
  = `--bg`, the off track = `--ink-dim`, a field's frame = `--ink-faint`, the
  ring = `none`, the 16px field floor and the mono UI face), grade the new
  pairs (selection text on selection fill at 4.5:1, the frame at 3:1 on every
  surface, the meter and checked fills at 3:1 on the track and the page, the
  off ring at 3:1 on track and page where one is painted), and fail if a
  per-theme hook is read by no component.
- `tests/verify-iris-shared.py` measures both styles in both themes at 390 and
  1440 with a real `page.hover()`, and covers H1, M1, M2, M3, M4, M5, L1-L5,
  B1, B2, B5 and B7. It hovers a real table row and reads a real child's
  colour, builds a light AND a dark island on one page to prove each paints
  its own `--check-fill`, and reads the pager, calendar, step, checkbox and
  toast-close ELEMENTS rather than only their tokens. It also pins that the
  engine accepts the cell-first `:where()` gate it ships; the proof that the
  gate works is the real hover, because WebKit accepts the old shape too and
  simply never matches it.
- A void subtree inside an iris page must carry `data-cm-theme` of its own;
  `data-cm-style="void"` alone does not suffice, because no palette block
  matches it without a theme attribute (the void selectors are
  `[data-cm-style="void"][data-cm-theme="dark"]` and `"light"`). The palette
  a subtree resolves is the one its nearest themed ancestor declares, so a
  void subtree with no theme attribute inherits iris's colours; tokens alone
  cannot change that.

### Added
- `<Head stylesDir="/cli-mono">` — the URL prefix the three iris stylesheets
  are linked from. Omit it and `irisBase` is the `styles/` subdirectory of
  `stylesHref`'s own directory: the repo layout, byte-identical to before the
  prop existed. It exists for the FLAT install: `install.sh --styles` puts
  `iris.tokens.css`, `iris.font.css` and `iris.css` BESIDE `tokens.css`, with
  no `styles/` subdirectory, so the default links three 404s and the style
  never paints. A flat adopter passes the tokens' own URL directory. It is a
  URL prefix, not a path: a leading slash is kept, a trailing one is dropped,
  and `stylesDir=""` is the site root. The iris links are emitted only when
  `stylesHref` is set. `tests/styles/components.mjs` builds a third fixture
  page that passes it and asserts the emitted hrefs on BUILT html, for both the
  default and the flat layout.
- The showcase offers both styles: `src/pages/[...family].astro` and
  `src/pages/testing.astro` declare `<html data-cm-styles="void,iris">`, load
  the iris layers in the plan's order (tokens, iris.tokens, iris.font, base,
  components, then the delta last), and pass `styles={['void','iris']}` to
  `<Header>` so the style toggle renders beside the theme toggle. `void` stays
  the default and keeps its own seven per-token swatch cards, unchanged. The
  foundation swatch specimen parses `iris.tokens.css` as well as `tokens.css`
  and bakes BOTH styles' value strings into each card; a page script swaps the
  text to the current style on load and on `cm:style`, while the chip keeps
  `var(--token)` and follows the style by itself. The copy that named void's
  palette as the library's is now style-neutral.
  `tests/styles/showcase.mjs` holds the wiring as a static contract plus a
  behavioural one that reads the built card, and runs through
  `tests/styles.mjs`.
- `<Head>` and `<Header>` take an optional `styles?: string[]`. Given, `<Head>` inlines the style FOUC guard right after the theme guard and links the iris token, delta and font CSS in the plan's load order (`tokens → [iris.tokens, iris.font] → base, components → [iris.css]`); `<Header>` renders a `[data-cm-style-toggle]` button beside the theme toggle, labelled with the next style, whose `aria-label`, `aria-pressed`, visible text and title the runtime all keep current. Omitted, both components emit HTML byte-identical to before, proved by `tests/styles/components.mjs` building the same page against the pre-change and post-change components and diffing the output.
- `install.sh --styles <list>` distributes a style: the style's
  `<name>.tokens.css`, `<name>.css` and (when it has one) `<name>.font.css`
  beside the layers, the `fonts/` directory with its OFL.txt, and the
  separate `src/js/cli-mono-style-guard.js`. Without the flag an install is
  byte-identical to before the flag existed, which the suite proves by
  diffing an install of this script against one of the base commit.
  `check-design-sync.sh` treats the style surface as optional (ALT, not MAP)
  and compares it when present; `make-scoped-entry.mjs --style <name>` adds a
  style to a scoped entry.
- Compare view: `/compare/<family>/` renders the same family in two styles side by side (two iframes of `/f/<family>/?cm-style=void|iris`, each with its own accessible title, stacked below 760px). The family list is imported from `src/astro/families.ts` rather than restated, and `tests/styles/compare.mjs` asserts from `dist/` that every family has a page and that each carries exactly the two styled frames.
- `data-cm-style="iris"` — a second style: the Iris dashboard look (zinc neutrals, indigo primary, 10/7/5px radii, Inter) in `src/styles/styles/iris.tokens.css`, with the Inter latin variable face in `src/styles/styles/iris.font.css` and its woff2/OFL under `src/styles/fonts/`. It is selected independently of `data-theme` and nothing loads it yet; `void` stays the default. The file is the plan's five blocks: one theme-independent block for the shape (radius, case, tracking, leading, weight, type scale, measures, motion) and four palette blocks (dark, light, scoped dark, scoped light) plus print, which repeats light. Values are the plan's §1 table, with one recorded exception: light `--chroma-warn` is #854d0e rather than #92400e, because #92400e sits 22.7° from `--chroma-err` #b91c1c and the suite's hue rule (30° apart with a 60/255 channel spread, the rule `tests/run.mjs` grades void by) rejects two states that close; #854d0e is 31.8° away. Measured on the final file, the lowest text ratio in either theme is light `--chroma-info` at 5.21:1 (on `--footer-bg`); light `--ink-faint` is 5.22:1, light `--focus` 5.52:1, light `--chroma-warn` 6.01:1, light `--chroma-ok` 6.74:1, dark `--focus` 5.69:1 and dark `--ink-faint` 6.62:1. `--accent-dim` is the plan's decorative grey (#34343b dark / #d4d4d8 light) and is the only token the document marks `fail`, at 1.30–1.61:1 dark and 1.30–1.48:1 light: it is a hairline and a blockquote rule, so the void entry's "AA-large" claim does not bind iris. `scripts/measure-contrast.mjs` now measures every `src/styles/styles/*.tokens.css` under its own headings, and classifies a style's blocks by position inside `@media print` and by the first selector of a list, so iris reports dark, light, scoped dark, scoped light and print; void's output is byte-identical.
- `tests/styles/tokens.mjs` — the style-palette contract suite (completeness against void, AA on every text surface, focus at 3:1, chroma on its own tint and 30° apart, print == light, aliases resolved, a seven-mutant proof), runnable alone or via `tests/styles.mjs`.
- Multi-style: `src/styles/styles/iris.css` (the iris component deltas — decorations hidden, one structural gap, no colour and no specificity) with `tests/styles/delta.mjs` to hold that contract.
- Multi-style axis: `data-cm-style="void|iris"` on `<html>`, independent of `data-theme`. `src/js/cli-mono-style-guard.js` (a second FOUC guard, separate from the byte-synced theme guard), `cliMono.getStyle/applyStyle/cycleStyle/styleInitScript`, a `[data-cm-style-toggle]` binder, and `tests/styles.mjs` + `tests/styles/runtime.mjs` wired into `npm test`. A page that declares no `data-cm-styles` is unchanged.
- The `theme-color` meta is now the computed `--bg` token instead of a hardcoded hex, so a second style's palette reaches the browser chrome.
- New design tokens in `src/styles/tokens.css`: `--callout-mark`, `--caret-blink`, `--cm-slider-thumb-h`/`--cm-slider-track-h`, `--dot-grid`/`--dot-grid-size`, `--family-grid-track`, `--focus-offset`, `--focus-offset-inset`, `--focus-offset-inset-coarse`, `--focus-width`, `--focus-width-coarse`, `--hairline`, `--head-display`, `--header-pad-y`, `--leading-display`, `--leading-snug`, `--leading-tight`, `--media-grid-demo-min`, `--nudge-x`, `--scanline`, `--spark-dot`, `--spark-h`, `--swatch-chip`, `--tracking-snug`, `--tracking-tight`, `--tracking-wide`, `--underline-offset`, `--underline-thickness`, `--underline-thickness-strong`. See `docs/contrast-2026-11-27.md` for the measured contrast impact.
- `scripts/measure-contrast.mjs` for regenerating the contrast document from `tokens.css`.
- `tests/verify-data-table.py` browser harness (added to `tests/browser-harnesses.txt`).
- Site pages (`src/pages/[...family].astro`, `src/pages/testing.astro`) carry favicon + OG tags; `src/astro/Head.astro` reads favicon/og image from `SITE` config with prop overrides.
- Opt-in `.cm-hero__title--caret` modifier for the blinking caret.
- `src/pages/404.astro` — the site's own error page, so GitHub Pages serves this shell for an unknown path instead of its unbranded default (which has no viewport meta and lays out at 980px on a phone). It carries the same head (inline FOUC guard first, viewport, icons, absolute og:image), the same `<Header>` with the theme toggle and the same `<Footer>` as every other route, says what happened in the site's voice, and links home, the family index and every family from `src/astro/families.ts` (imported, not restated). `dist/404.html` is asserted by `tests/run.mjs` and measured by `tests/verify-v3-markup.py`.

### Changed
- Iris markup audit: the terminal furniture and stale specimens that lived
  in MARKUP are gone in iris and unchanged in void. Every terminal
  decoration the markup draws — the command palette's `>` prompt, the code
  bar's `[ ]` brackets, the post head's `··· ···.md` and the list footer's
  `$ cat ` prompt — is now wrapped in `<span data-cm-deco
  aria-hidden="true">`, and a single `:where([data-cm-style='iris'])
  [data-cm-deco] { display: none }` rule drops it in iris; the endpoint
  row's `$` is a `.cm-endpoint::before` the same rule clears with
  `content: none`. A data attribute, not a `cm-*` class: a class with no
  rule in components.css/base.css is a dead class the suite rejects, and
  the iris delta may not add one there. Void renders the spans inline,
  byte-identical, and because the spans are `aria-hidden` a screen reader
  no longer reads the dots in EITHER style.
  The foundation type and shape specimens now print the CURRENT style's
  values — the sample's `font-size` is the token and a page script reads
  the live computed size, the same way the colour swatches already swap —
  so iris shows 1.5rem/0.875rem and 7px/5px. The old specimens were wrong
  in VOID too (h1 2.1→2rem, h2 1.45→1.25rem, h3 1.2→1.35rem) and are now
  corrected. The sidebar inset text is wrapped in `.cm-card__body` and the
  two empty `.cm-ratio` frames carry a visible `16:9`/`1:1` caption — both
  apply to BOTH styles — the artwork placeholder SVGs use a system font and
  theme-neutral fills, and `/compare/<family>/` declares `data-cm-styles`
  and loads the iris layers so `?cm-style=iris` styles the compare chrome
  too (its "both frames render void" copy was stale).
  `tests/verify-iris-markup.py` (browser) and the `style/iris-markup` block
  in `tests/run.mjs` hold each item.
- Void hook tokens (`src/styles/tokens.css`, `base.css`, `components.css`): the
  literals a second LOOK has to restate are now tokens with void defaults equal
  to today's values, so nothing moves. `--font-ui` (the chrome face; void is
  `var(--font-mono)`, and the 17 code sites — `.cm-code`, `.cm-codebar__bar`,
  `.cm-term__body`, `.cm-diff`, `.cm-kbd`, `.cm-endpoint__path`,
  `.cm-param__name`/`-type`/`__in`, `.cm-otp`, `.cm-msglist__md pre`,
  `.cm-typeset code`, `.cm-mono`, `.cm-method`, `.cm-status-code`,
  `.cm-audio__meta`, `.cm-video__meta` — keep `--font-mono`), the radius set
  `--radius-lg`/`--radius-pill` (`--radius` and `--radius-sm` already existed;
  all four are 0), `--label-case` (uppercase) and `--control-case` (lowercase),
  the `--label-track`/`--control-track` multipliers (1, so
  `calc(0.18em * var(--label-track))` reproduces all 38 literal trackings
  exactly), `--leading-body` (1.7), `--head-weight` (700), `--font-features`
  (normal), and per theme block `--primary`/`--primary-fg` and
  `--control-hover-bg`/`--control-hover-fg` as hex (void's ink/bg inversion).
  `--radius-lg`/`--radius-pill` are new names; the 26 literal
  `border-radius: 0` sites move onto the set except the three that clip to
  their parent (`.cm-avatar > img`, `.cm-ratio > *`,
  `.cm-media-grid__thumb img`), plus `.cm-btn` and `.cm-codebar > pre`, which
  stay 0 because `tests/run.mjs` pins both square. `base.css` reads the hooks
  for body leading, heading weight, the inline `code` radius, the scrollbar
  radius and `font-feature-settings`, and keeps `:where([data-cm-theme])` on
  the box-sizing rule so a scoped root is `border-box` too. A new
  `[data-cm-style='void']` block re-declares every theme-independent token iris
  overrides, and the scoped theme selectors gain
  `[data-cm-style='void'][data-cm-theme='…']`, so a void subtree inside an iris
  page keeps void's shape; `tests/styles/tokens.mjs` now holds that block equal
  to iris's block 1, name for name and value for value, and holds every hook
  iris re-values to a `var()` consumer.
  `tests/styles/tokens.mjs`'s `PENDING_HOOKS` is now empty and pinned at 0.
  Proved invisible by the new `tests/dump-computed.py`, which dumps the
  computed style of every `.cm-*` element (and every pseudo-element with
  content) on the built showcase at 390 and 1280 in both themes, seeding the
  theme through `localStorage` the way the guard reads it and refusing to
  measure a page that did not take it: the diff against master's build is empty
  in both themes.
- `tests/verify-status-colour.py` sweeps every style the page names on `<html data-cm-styles>` times every theme: the choice is seeded in `localStorage` under `cm-style` the way a returning visitor's arrives, and `<html data-cm-style>` is asserted to have taken it. Every check name carries the style, so a failure names the style that broke. A page that names no styles still runs once, with byte-identical output to the single-style run.
- `tests/verify-forced-colors.py` runs its control sweep and its forced sweep for every style the page names times every scheme, seeded and asserted the same way, and a mark the style removes is asserted absent (`STYLE_ABSENT`) instead of skipped. The skip is tied to that allowlist by SELECTOR: a case with no specimen in a non-default style is dropped only when its selector is one `STYLE_ABSENT` names, so an iris.css regression that hides a component is still a BROKEN CASE rather than a free pass. The style-removed cases print on their own `skip` line, apart from the posed cases that cannot apply. A page that names no styles still runs once, with byte-identical output to the single-style run.
- `tests/verify-calendar.py` and `tests/verify-visual-d1.py` loop over every style the page names, reloading per style, re-pinning the clock and asserting the style took, so the calendar's colour, radius and layout claims are measured in both palettes rather than only void's. `verify-calendar.py` resolves `--radius-sm` and `--ink` through the same computed-value probe it already used for the ink tokens, so the claim is "the day wears the current style's small radius" and "the selection is the current style's ink" instead of two literals only void satisfies.
- `tests/dump-computed.py` budgets 180s for a navigation and names the width and theme in the timeout message: a navigation timeout is a HOST result (load average, a busy port), not a diff, and reporting it as one sent the first S6 comparison after a build that was not the control.
- `tests/verify-forced-colors.py` also asserts the base layer's own background images (`body`, `pre`, `.cm-surface`) resolve to `none` in the forced sweep, which is what the forced-colors block's `background-image: none` promises. They are assertions on the computed value, not pixel cases: Chromium drops `background-image` itself in forced colors (measured: forcing the three tokens to bright gradients changes the picture by 0 px), so no pixel case can carry them. The `body` rules are now killed by name; `pre` and `.cm-surface` stay equivalent in Chromium because the first `pre` and the panel already compute `none` from their own component rules.
- Terminal-refined restyle across components: sheet/drawer/alert panels, calendar, charts, code blocks, dialogs, dropdowns, popovers, tooltips, toasts, hovercards, chat, navigation, search, quiz, auth cards, readme blocks, prose, hero, cards, tiles, term, artwork.
- Showcase page (`src/pages/[...family].astro`) reorganised into family pages with section heads, family grid on `/`, install snippet, display-size page head.
- Chart grey ramp `--chart-c2`..`--chart-c5` re-spaced (constant ~1.44 dark / ~1.52 light step) so every series is now >= 3:1 on every surface in both themes.
- `--accent-dim` adjusted (now AA-large on every surface).
- Light `--surface-raised` raised from #f5f5f5 to #ffffff.

### Fixed
- Three dead demo anchors in the showcase, and a check that keeps them dead.
  The built site is one document on `/` and nine on `/f/<family>/`, and a
  section lives in exactly one family, so a hand-written `href="#lists"` is
  correct only on the page that owns `#lists`. Three specimens hardcoded one:
  the `<Crumbs>` specimen's own trail (two crumbs), the keyboard layer's
  "g then l" link, and the `<Tree>` wrapper's `tokens.css` / `components.css`
  / `run.mjs` leaves, which pointed at a `#tree` that exists on no page at all.
  The crumbs and the shortcut now go through the page's own `sectionHref()`
  (in-page on the whole-page build, cross-document on a family route); the tree
  leaves carry no `href`, which is the wrapper's documented inert row. New
  `tests/check-anchors.mjs` resolves every fragment href on every built
  `index.html` against the TARGET page's ids and fails on master's build with
  nine offenders; it runs from a `fix/dead-anchors-qa` block at the end of
  `tests/run.mjs`.
- Six user-visible defects from the 2026-12-03 live audit of ui.mrx.sh, all in the stylesheet (branch `fix/v3-css`). **H6** the artwork overlay used the theme ink on a wash that is dark in both themes (`#111` on `#242424` in light, 1.06:1); new `--on-scrim`, `--on-scrim-line`, `--on-scrim-wash` and the four `--on-scrim-*-soft/-line` status tints are declared in every theme block with the same values, `.cm-artwork__overlay .cm-artwork__meta` and an overlay `.cm-chip` read them, and the overlay's chip tone has ONE setter per state so a warn chip stays warn. `iris.tokens.css` declares the same ramp in its dark, light, scoped and print blocks, because a style that declares every colour token void declares must declare these too. **M1** on a coarse pointer at 680px the message toolbar was always opaque and absolutely positioned over the author name (the text column was 144 of 284px); the toolbar now takes its own static row under the message, paints no plate, and the row uses the new `--msglist-gutter-narrow`/`--msglist-avatar-narrow` pair. **M2** `.cm-spec__label` was `flex: 0 0 6.5rem` with `overflow: hidden`, so a 15-character identifier wrapped mid-token and ellipsised at 1440; it is `flex: 0 0 auto` with a `min-width: 6.5rem` floor and no clip, and the 680px band resets `min-width` to `0` so a phone label can still shrink. **M3** the mobile burger collapse `.cm-js .cm-header__links { display: none }` hit EVERY panel in the document, including a consumer's header with no burger and the in-page grouped-rail specimen; the drawer and the collapse are now keyed on the nav toggle's sibling (`:where([data-cm-nav-toggle]) ~ .cm-header__links`), which is the one panel the runtime actually controls. **M6** a meta slot that holds a sentence is prose, and the nowrap strip truncated it to one ellipsised line; a meta slot that is its row's last child and holds no control now wraps. An element-type selector was rejected: it narrowed all 21 meta paragraphs on the showcase to the measure, 820px to 245px, including lines that already fit. **L2** the attachment type badge was a half-tap (22px) square with `overflow: hidden`, clipping "CSV"/"PNG"/"FIG"/"ZIP"; it is `inline-size: max-content` with `min-inline-size: max(var(--attach-media-min), calc(var(--tap) / 2))` and no clip, and the vertical variant keeps `align-self: flex-start` so the badge is not a full-width bar. **L3** `.cm-field input:not(...)` (0,4,1) beat `.cm-search__input`'s derived inline-start gutter, so the `$` glyph overlapped the placeholder; the field rule excludes `.cm-search__input` by name inside `:where()`, which keeps the rule at (0,4,1). **L5** `content-visibility: auto` on `.cm-scroller__item` left rows blank in print and full-page captures; `@media print` sets `content-visibility: visible` and the screen optimisation is untouched. H4 (shimmer) and H5 (scroll-fade) were fixed on master, not here; M4 (the prose table scrollport) is master's rule with its comment restored. Proven by `tests/verify-v3-css.py` (listed in `tests/browser-harnesses.txt`), whose assertions fail on master's build, and by the `fix/v3-css` block appended to `tests/run.mjs`.
- **`tests/verify-datepicker.py` read the CLOSED panel about one run in three and
  reported it as a product defect** (`FAIL the panel anchors to the field ... expanded:
  None`, `FAIL the trigger reports aria-expanded while the panel is open`). The click
  was never lost and the panel was never broken: `showPopover()` makes the panel
  `:popover-open` synchronously, but the `toggle` event - and with it
  `pinPopover()` (the 4px anchor) and the `aria-expanded` write in `onPopoverToggle` -
  fires in a LATER task, measured 3.4 s later under load (beforetoggle at 52804 ms,
  toggle at 56239 ms). Every step ended in a `wait_for_timeout(120..200)`, which sits
  inside that window. Each interaction now waits on the state it asserts (open steps
  on `:popover-open` AND `aria-expanded="true"`, close steps on `:popover-open` going
  false, paging on the title AND the panel still being open), a click that cannot land
  is a FAIL line instead of a 30s abort that erased every later assertion, and no step
  waits on a clock. A second cause surfaced only under a 20-run soak: the panel is
  `position: fixed` and re-anchors on every scroll, so a scroll landing between
  pointerdown and pointerup moves the day out from under the pointer and the click
  fires on the tbody (measured 19 of 20 picks lost that way). The harness now
  scrolls first, waits for the anchor to settle, and clicks at coordinates.
  20/20 consecutive runs on one build; the three-mutant proof (drop the
  `aria-expanded` write, drop the field-click open, widen both 4px seams to 12px)
  kills all three.
- Pie slices painted chord segments, not wedges: `chArc()` with a zero inner radius closed the path with a bare `Z`, so the arc ran from the outer start to the outer end and a straight chord closed it back — every slice left the centre triangle unpainted and a pie read as a ring of segments around an invisible wedge. A zero-inner-radius slice is now a true sector, `M centre L outer-start A … L centre Z`; the donut path (inner radius > 0) is unchanged. (`src/js/cli-mono.js`.)
- The radial chart drew every band in the same 12-o'clock wedge: `chRadial()` confined both the track and the value to one `slot = 2π/n` slice with no per-band offset, so all n bands overprinted and the chart read as a thin spike. Each band now gets its own full-ring track (a 0.875-turn span) at its own radius, and its sweep is that span times `value/peak`, every band starting at 12 o'clock, so the chart reads as concentric bands whose length encodes the value. (`src/js/cli-mono.js`; `tests/verify-pie-radial-bands.py`, `tests/run.mjs`.)
- Gradient headline (`.cm-grad-text`) painted nothing: the stops fell back to `currentColor` while the same rule sets `color: transparent`, so the "safe" fallback was transparent by construction. The stops now fall back to `var(--ink)`, inside the `@supports` gate that was always the real invariant (without the clip, `color: transparent` is invisible text), and the element declares no stops of its own so the stops a parent sets still win.
- Closed `<dialog>` sheet previews and the lightbox preview floated over the content instead of sitting in the flow: the root cause was POSITION (the UA sheet is `position: fixed`, the UA dialog is `position: absolute`), so `height: 100%`/`100vw/100vh` resolved against the page. Both specimen rules are now `position: static` with `height: auto`, so a preview is a frame in the column and Dialog.astro's `spec` prop needs no inline style.
- `.cm-guide` collapsed on phones: the mobile reset only cleared `grid-column`, so the desktop `grid-row` still placed every program on its channel label's row. `grid-row: auto` is reset too, and the now-line is out of flow (`position: absolute`) so it no longer generates an empty fifth row on desktop.
- `.cm-table__action svg` had no size, so a 24-viewBox arrow MEASURED 0x0 in the resolved flex row. It is now `1em`, tracking the button's text.
- `.cm-trace__item` inset its text by a fixed step while the marker is `--space-7` wide, so the icon covered the first 12px of every title. The inset, the rail and the marker are all derived from a new `--trace-icon` token.
- A chat "me" bubble stayed hard left: `.cm-bubble`'s `align-self: flex-start` beats the container's `align-items`, so the bubble ignored `.cm-msg--end`. The end row now says so on the child.
- The guildrail unread badge covered the monogram it belongs to (17.3px of "AR" at "99+"). Its offset is now one rail gap above the item (`calc(0px - var(--space-1))`), so the badge's top clears the previous item's bottom by 1px - a percentage inset resolves against the 44px item, and a half-badge offset left the badge overlapping the item above - and the rail keeps padding-block-start so the first item's badge is not clipped by the rail's own scroll box.
- `.cm-hint` used `opacity: 0.5`, which composited against whatever was behind it (MEASURED 3.51:1 on the light page, 2.03:1 / 2.25:1 on `.cm-head__sub`). It now takes `--ink-faint`, already held to 4.5:1 on every surface in both themes (5.81:1 dark / 5.18:1 light on the page).
- `.cm-card` was `height: 100%` inside `.cm-cards`, whose `align-items: start` gives that percentage no stretched parent to resolve against, so the short-card specimen stretched to the tall card's 804px. The reset is scoped to the grid and is `height: auto`; a consumer who wants matching bottoms opts into `align-items: stretch`, which is the grid's default anyway.
- A sortable `<th>` button did not inherit `text-transform`/`letter-spacing` (`font: inherit` carries neither), so it rendered lowercase and untracked beside an uppercase, tracked header.
- The toast close glyph painted 20px wide inside a 16px box and hung out of its own padding. It is now a `--tap` box with the glyph centred and no padding, pulled up by the toast's own padding-block so the × centres on the title line (MEASURED 11px below it before, 1.05px after, at 1440 and 390).
- Chart geometry and paint (`src/js/cli-mono.js`, the `.cm-chart*` rules): a radial chart's rings were sized `thick = 2r/n`, so twelve bands walked out to `2r` — twice the radius the plot was sized for — and the chart drew outside its own card (measured on the built page: ring vertices at 224 against `r=112`). A band is one row's radial SLOT, so `thick = r/n` and the outermost band ends exactly on `r`; the value is now the arc's SWEEP rather than a radial length, so a band never leaves the ring it was given. A pie or donut with one series painted every slice with that series' colour, so four shares read as one flat disc and a panel-coloured wedge read as a hole: each slice now carries `data-cm-tone` (1–5) off the same `--chart-cN` ramp and `.cm-chart__slice` paints `var(--cm-chart-tone, …)`. The per-series slice fill the runtime scoped by `data-cm-k` was still emitted for the polar types, where a slice is a ROW and not a series, and outranked the tone rule on specificity — so a one-series pie or donut went on painting as one disc after the tones landed. That rule is now emitted only for the types whose slices are one per series (`line`, `area`, `bar`, `radar`); the tone rule is the only one left for a polar slice. The resting `active` variant was invisible for the same reason (0.55 against 1 of one grey); with per-slice tones it reads, and `pointerleave` no longer erases the author's focal slice. Chart marks are fills, so the forced-colors block repaints them (`CanvasText` mark, `Canvas` seam, `forced-color-adjust: none`).
- `tests/verify-chart.py` measures the two claims in the engine: every ring and slice inside the radius the plot was sized for, a polar chart laid out inside its card, adjacent slices carrying different fills, and the active variant marking exactly one slice. The radius is measured by walking the path `d` **by command** (`M`/`L` take 2 numbers, `A` takes 7 with the endpoint last, `Z` takes 0): pairing the raw number run as `(x,y)` read an `A`'s radius operand as a point, so a correct ring at `r=112` measured a vertex at 490–525 and the check failed on good output. `tests/run.mjs` pins the same invariants over `chartMarkup()` with no browser, including which rule WINS for a polar slice (no per-series slice fill rule is emitted) rather than that the tone attribute exists.
- The compare view's frames are sized by `.cm-compare__frame` from the new `--compare-frame-h`/`--compare-frame-min-h` tokens instead of an inline `style` on each `<iframe>`. The old inline value was `calc(var(--doc-header-h) * 3)`, about 170px - too short to compare a whole family page - and an inline style is a design decision the library keeps out of markup. The rule sits in the page's own `<style>` block rather than `components.css`, which 17 other worktrees are editing; `tests/styles/compare.mjs` now asserts the frames carry no inline style, that the class is declared, and that its sizes come from tokens.
- Showcase markup defects from the visual audit: the check-row / radio-row / action-toolbar / inline-edit specimens were sitting between two sections with no `shows()` gate, so they rendered on every `/f/*` route (they are back inside `#selection`); the sidebar demo no longer borrows the sticky `.cm-toolbar` (which parked a second sticky bar over the section heading) and its inset is a `div`, not a second `<main>` landmark; the grouped-rail fixture is bounded (`height:auto; max-height`) instead of 100vh tall and re-declares the two rail tokens it consumes rather than inheriting the page measure; list rows no longer carry `.cm-section` (which incremented the section counter and made the numbering jump and repeat); `#tiles` is a real `.cm-section.cm-section--pad` and its title no longer carries a literal `&amp;`; the density "row that wraps" demo is a real `.cm-row` (`.cm-card__body` is a column flex container, so `flex-wrap` had nothing to wrap and the chips rendered as a centred 544px column); the follow-mode terminal log no longer has a newline between its `<span>` rows inside `<pre>` (each newline rendered a blank line); the surface-paint lede no longer renders `[object Object]`; the `<Alert>` demo no longer renders a literal `&lt;Alert&gt;`.
- `compressHTML: false` in `astro.config.mjs`: Astro's HTML compression removed the whitespace between a word and an inline tag, so `Sizes are set in <code>rem</code>` shipped as `set in<code>rem</code>` — 79 word/inline joins on the built home page, now 0.
- `tests/harness_wait.py` gains `nav_timeout()`, and the calendar, calendar-multiple and datepicker harnesses use it for their page loads and boot waits. Playwright's default navigation ceiling is 30s and `OEM_UI_HARNESS_TIMEOUT` does not reach it, so on a loaded box the harness died before the runtime was given a budget it could pass: measured at load ~200 on 64 cores, `load` alone took 33.8s and 36.6s while the runtime then booted in 4-5s. No assertion changed.
- `tests/mutate-logical-props.py` holds its restore snapshot in memory and byte-verifies every restore, so an interrupted sweep can no longer leave a mutant applied; `--skip N` resumes one.
- Calendar/foundation page overflow at 402px and 320px (swatch value wrap).
- Hovered list and table rows now carry their descendants' colour, border and background instead of leaving chips, status codes, icons and table actions at their resting paint.
- Rows containing form controls (checkbox, switch, input, select, disclosure) use a non-inverting hover so native controls keep their own paint; inline code now follows the inverted hover.
- Datepicker panel stays inside a 320px viewport.
- Slider thumb vertical centering (derived from `--cm-slider-track-h`/`--cm-slider-thumb-h`).
- Switch tap target now covers the whole track.
- Search clear button centering and tap size.
- `.cm-row__body` no longer collapses to zero height.
- Artwork images carry intrinsic width/height.
- `#projects` anchor target added to cards.
- Hero title no longer clips at 390px.
- Showcase markup, message list (`src/pages/[...family].astro`): ml10's `</article>` sat after ml11 and after a second actions toolbar, so ml11 (kai's message) was a CHILD of ml10 — priya's file card collapsed to a 26px column (one word per line) and kai's message landed in the reserved actions track, a 16px sliver at 390. ml10 now closes before ml11, every message row is a sibling `<article>` in `.cm-msglist`, and the specimen's tags balance (ten rows, ten closes, no row inside a row).
- Artwork caption (`.cm-artwork__meta` in the same file): the caption that can overflow was an inline `<span>`, and `text-overflow: ellipsis` applies to a block container only, so "Harbour Lights — watched 62%" was clipped mid-word with no ellipsis. The captions are `<div>`s now, which is the markup the truncating rule expects; the computed display, the hidden-overflow pair and the real overflow are measured at 1440 and 390.
- `public/video-poster.svg` carried a solid 24px `#e8e8e8` bar down its left edge, which read as a rendering glitch on the video specimen. The bar is gone; the harness samples the decoded poster's pixels either side of x=24.
- a20 audit follow-up: the 2026-11-20 audit's four lanes (CSS, JS, markup,
  accessibility) landed as one change. CSS: control edges move off `--line`
  (MEASURED 1.15-1.45:1) to `--ink-faint` (3:1 on every surface, both themes)
  on base fields, `.cm-select`, the combobox input, quiz input, input-group
  addon, the composer bar, dropzone, slider track, set chip, inline underline
  and accent tag, and the composer shows focus with the house ring rather than
  a colour step; active combobox/command/mention rows draw an `--ink`
  inline-start edge and calendar range/preview days an `--ink-faint` foot
  (solid / dashed), so a selected state is no longer a 1.05:1 fill; an invalid
  quiz item marks its choice frames `var(--tone, var(--ink-dim))`;
  `.cm-findbar__hit` carries a 3:1 underline (the wash alone is 1.09:1);
  `.cm-dropdown__item--danger` keeps its underline on hover and keyboard focus.
  `.cm-shimmer` hides the glyph fill with `-webkit-text-fill-color` instead of
  `color: transparent`, so `currentColor` stays the ink and the text reads at
  every frame (the light theme painted 0 ink pixels); `.cm-prose table`
  excludes `.cm-prose-table`, which stays a fixed-layout table inside prose;
  `.cm-term` is `position: relative`, so jump-to-tail sits on its own terminal
  (MEASURED: ~4,900px above it, on the first screen); the sidebar
  transition's invalid `ease-linear` timing uses the motion tokens; and the
  forced-colors block covers pressed toolbar views, active
  combobox/command/mention rows, reactions, find hits, `.cm-section--on`,
  calendar ranges and previews, the scroll-fade mask, the switch's checked
  outline, meter segments and `--faint`, the navmenu indicator, the sort
  triangle, the spinner, the danger bubble and skeletons - with every selector
  in the Highlight rule in the `:where(...) *` half too, so a selected state's
  children keep the selection colour (master left
  `.cm-btn[aria-pressed='true']` painted but not cleared). JS: cm-term follow
  no longer pauses itself on load and on every `termAppend`; navigation menu
  ArrowDown on an open word moves into its panel and the nested sub-bar is a
  `role="group"` of `role="menuitem"`s; cm-quiz letter shortcuts stand down in
  text inputs, textareas, selects, contenteditable and mid-composition; the
  data table's "no results" row clears its `hidden` attribute; the search
  clear button follows the value; the datepicker opens on the roving day and
  Escape on a day closes the panel; the scroller binder guards on
  `data-cm-scroller-bound`; and the command palette list is a focusable
  `div[role=listbox]` of named `div[role=group]`s with the active row on
  `aria-activedescendant`. Markup: the trace step says its state in words;
  `<Dialog variant="alert">` is `role="alertdialog"`; `<Tabs>` builds ids from
  a per-widget prefix; `<DataTable>` renders sortable headers as real
  `button.cm-table__sort` controls with `aria-sort` and takes per-row cell
  content from a function slot; `<Header>`/`<Pager>`/`<Progress>` no longer
  emit an empty `cm-pagehead__row`; `<Stat>`/`<Meter>` take a `tone`;
  `<Chip>`'s dead `label` prop is gone; `<Kv link>` is a valid `<dl>` with the
  link inside the `<dt>`, stretched over the row by its `::after`; the guide is
  a `role="table"` of `role="row"`s; a row action is the summary's SIBLING in a
  `.cm-disclosure-wrap`; the sortable `th` no longer draws a decorative `↕`
  glyph; and every `.cm-spec` holding `role="listitem"` rows is itself
  `role="list"`. Accessibility: coarse-pointer tap floors on the message
  action and reaction (44px on BOTH axes - MEASURED 28.8 and 36.2), the
  sidebar group label / group action / row action, the table pager,
  the switch, the edit-in-place value, the context-menu trigger, the
  command-palette option and the audio transport, with a transparent `--tap`
  hit square where the paint is the point (the resize seam, the checkbox mark)
  and master's `--space-3` ring kept on the chip remove; focus-ring geometry
  driven by `--focus-width`/`--focus-width-coarse`/`--focus-offset`/
  `--focus-offset-inset(-coarse)` and underline weight and offset by
  `--underline-thickness(-strong)`/`--underline-offset`, so no ring or underline
  OFFSET is a typed length - the forced-colors block included, because that mode
  repaints colours and leaves geometry alone, so a `var()` length resolves there
  exactly as it does outside it. An outline WIDTH in that block is still written
  `1px solid CanvasText`: the shorthand is the only way to name a system colour
  there, and the colour is the part the mode owns. `tests/run.mjs` gains the a20 tap, CSS,
  JS and markup blocks, `tests/verify-a20-{tap,css,js,markup}.py` are new
  browser harnesses listed in `tests/browser-harnesses.txt`, and
  `tests/mutate-a20-*.mjs` takes each fix back out in turn.

### Accessibility
- Focus-ring geometry driven by `--focus-width`/`--focus-width-coarse`/`--focus-offset`, including coarse-pointer tap floors.
- Hovered inverted rows keep every descendant readable in both themes and with status colour on or off; forced-colours hover state for selected list rows.
- Forced-colors handling for states and drawn marks (system colours only).
- Reduced-motion guards on scanline/caret animations.
- Screen-reader-silent caret (`content: ' _'` / `''`) and SR-silent bracket labels for `.cm-spec` and `.cm-term` titles.

### Tooling
- `tests/preflight-mutations.py` + `tests/preflight_probe.py`: census the Python mutation harnesses for patterns that no longer match the tree, without running them (the probe blocks writes and subprocesses, so a stale harness cannot corrupt `src/`).
- `tests/preflight-js-mutations.mjs`: the same census for the JS harnesses, reading each `MUTANTS`/`MUTATIONS` table as data (bracket matching, `String.raw`, module `const` resolution, `consumer:` maps, `files:`/`createsFile:`/`indexOf()` shapes) rather than importing the harness.
- The JS preflight derives the repo root from the script path, so a harness measures its own checkout rather than another worker's tree; the Python census is cwd-relative and measures the tree it is launched from. They are static censuses and read no `OEM_UI_URL`: they never load a page, so there is no served build to point at.
- Ported `tests/repair-mutations.py`, `tests/audit-demos.py` and `tests/measure-shell-parity.py` from `origin/b26-chart` (they were absent here), with `OEM_UI_URL` in place of `CM_BASE` and the root derived from the script path.
- Repointed every harness that still read the removed `src/pages/index.astro` at `src/pages/[...family].astro`, re-anchored the patterns that no longer matched (logical properties, `--tone` status hues, `min()`/`max()` token floors, moved specimens, the runtime's move to `cmWhileConnected`), and replaced dead `/root/.venvs/mau/bin/python` shebangs with the portable `/usr/bin/env python3`.
- Three presence-only checks in `tests/run.mjs` (section-order nav, the rail media query, `--rail-w`) now assert the real property instead of any mention.
- The tooltip vw-cap check now reads the non-variant `.cm-tooltip__tip` block instead of joining every tip rule, so a variant's cap can no longer mask a deleted base cap; the floor check names `.cm-copy`/`.cm-codebar__bar`; the copy-slot check requires the slot on a descendant element, which is what the runtime's `querySelector` can actually reach.
- The msglist unread label is asserted by its TEXT, not by the presence of a class, so a label that renders empty can no longer pass; the toolbar-depth check counts the buttons the bar actually renders rather than the markup that was written.
- The Python harnesses carry a `want` column: a mutant that legitimately matches more than one site (a count-all sweep) declares how many it expects, and a different count is a loud error rather than a silent survivor.
- `tests/run.mjs` allows 1800s for the suite, up from 300s. A loaded host was killing a green run mid-flight, which read as a failure in a suite that had not finished.
- Seven harnesses that threw at load are repaired: `mutate-media-grid.py` assigned `ROOT` from itself, `verify-kv-webkit.py` and `verify-shadow-copy-webkit.py` used `Path`/`pathlib` without importing either, and `mutate-hero.mjs`, `mutate-section-head.mjs`, `mutate-footer-status.mjs` and `mutate-surface.mjs` used `join`/`dirname`/`fileURLToPath` with no `node:url` or `node:path` import. None of them reached a first assertion, so no sweep and no pre-flight ever saw them.
- `tests/mutate-reachability.mjs` applies the replacement its table names instead of deleting the needle, and gates every mutant on `bash -n`: a deletion that leaves the shell unbalanced failed the suite on a syntax error and was scored as a kill. A mutant that does not parse is reported BROKEN.
- `tests/preflight-js-mutations.mjs` resolves lower-case module constants and a `[name, needle, replacement]` table with no file column, and reads `replaceScript`'s opening marker rather than the constant it swaps in. Both pre-flights report 0 stale.

## Unreleased - status colour is on by default

Green is good, yellow is a warning, red is bad, blue is a notice. The four
hues existed since the opt-in release, but only behind `data-cm-chroma`
and only on chips, alerts, callouts, dots, stats and meters. Every other
state the library names stayed grey, and the terminal log levels were the
only colour on a default page: two literal hexes (`#f59e0b`, `#ef4444`)
that broke the token rule and ignored both themes.

- `src/styles/components.css` - the setters are now `:where(...)` with no
  gate, so the hue is on everywhere. `data-cm-chroma="off"` on any element
  resets `--tone` for it and everything inside it, and every reader falls
  back to the grey it had before. The bare `data-cm-chroma` attribute still
  works and changes nothing.
- Newly coloured: toasts (edge and mark), status lines, tiles, status
  codes, `DELETE` method badges, danger buttons, bubbles and menu items,
  field errors, invalid `.cm-code` fields, dropzone and attachment errors,
  done attachments, done and failed trace steps, diff create and delete
  rows, and the info, warn and error log lines (now from tokens, so they
  follow the theme and print).
- Every glyph, underline, strike and double rule stays. A hue is the second
  channel, never the only one.
- `tests/run.mjs` - `STATE_HUES` pins 30 state rules to their hue and their
  grey fallback; a new check refuses a literal hue anywhere in
  `components.css`. The checks that pinned "ink, never a hue" on the
  invalid field, the dropzone, the `DELETE` badge and the attachment now
  pin the tone over the same ink. 916 checks.
- `tests/mutate-chroma.mjs` - the old gate mutant had not matched since the
  callout joined the setters (a no-op nobody saw); replaced by mutants of
  the new switch and the new map.
- `README.md` "Status colour" and the surfaces showcase: the meaning of each
  hue, the full list of what takes it, and a default column beside a
  `data-cm-chroma="off"` column of the same markup.
- `AGENTS.md` rule 11: how a new state gets its hue.
- `tests/verify-status-colour.py` - new, listed in `tests/browser-harnesses.txt`.
  Measures the #chroma specimen in WebKit in both themes: each probe paints
  its `--chroma-*` by default and a grey inside `data-cm-chroma="off"`,
  text holds 4.5:1 on the background it sits on, and a hovered danger button
  fills with the error hue (94 checks). Three mutants (off switch deleted, a
  state dropped from its setter, the hover fill back to grey) all fail it.

For consumers: this changes how a page looks on the next vendor sync. Put
`data-cm-chroma="off"` on `<html>` to keep the grey.

## Unreleased - workbench controls: dense scope and property list

Built for the Lunehaven scenario editor, a workbench with a tool palette, a
hex board and an inspector whose forms are drawn from data of any depth.
It started from the card builder's controls (b31) and found two gaps.

- `.cm-dense` - a density scope. Inside it, on a fine pointer, fields,
  selects, textareas, `.cm-btn` and `.cm-seg__opt` drop the `--tap` floor
  and take `--text-xs`. A coarse pointer keeps the library's sizes. Its
  selectors repeat the field block's exclusions plus the scope class, so
  they outrank base.css by one class and nothing else. Nothing changes for
  a page that does not use the class.
- `.cm-props` - a property list: key, control and tools per row, and
  folding groups (`<details class="cm-props__group">`) that hold another
  `.cm-props`. The key wraps and never truncates; the peek truncates.
  Depth is a rule down the side.
- `tests/run.mjs` - three source checks.

## Unreleased - form controls for an editor: stepper, repeater, artwork pick

Built for the Lunehaven card builder, an editor where every field of a
card has its own control. Three gaps showed up that composing existing
parts could not close honestly.

- `.cm-number` - a number field with its own minus and plus in one frame.
  An input group with two buttons was tried first and refused: its minus
  stays live at the minimum and its plus at the maximum, so a press does
  nothing and says nothing, and it draws three frames and three focus
  rings. The stepper owns one frame and one `:focus-within` ring; the
  runtime disables each button at the field's own `min`/`max`, clamps a
  step (including from an off-grid typed value), rounds a decimal step to
  its own places, and fires `input` + `change` through the native value
  setter so a framework sees a step as typing.
- `.cm-repeater` - an ordered list the reader edits: add, remove, move up
  and down, nestable. The runtime keeps the numbering, the count, the
  disabled ends, `data-min`/`data-max` and focus true (focus never falls to
  `<body>` after a remove). Every change is first offered as a cancelable
  `cm:repeater-add` / `-remove` / `-move`, so an app that owns the list in
  its own state takes the change and redraws; a static page gets the DOM
  write from a `<template>`. Everything is scoped to the nearest repeater.
- `.cm-artwork__pick` - make an artwork grid a radio group. Chosen is a
  ring AND a corner check; keyboard focus is a third, separate signal. The
  ring is an overlay because an inset shadow on the tile paints under its
  frame and was invisible in the first draft.
- `cliMono.syncNumber(wrap)` / `cliMono.syncRepeater(rep)` for consumers
  that change values or rows from script; both hooks also arm the
  late-markup observer, so a SPA-rendered stepper is synced on first paint.
- `tests/run.mjs` - seven source checks. `tests/measure-builder-webkit.py`
  measures the behaviour in real WebKit at 390px (coarse pointer) and
  1280px. `tests/mutate-builder-webkit.py` proves the probe can fail: each
  mutant must be killed by the check named for it.

## Unreleased - `<Diff>`: the word-level diff row wrapper

`.cm-diff` shipped with CSS, tests and a mutation sweep (batch 34), but no
Astro wrapper - the showcase's diff section hand-typed every
`<li class="cm-diff__row" data-op="…" aria-label="…">` twice over, once for
the create/update/delete/same demo with its fold and once for the "long
values" demo. The same risk that moved every other hand-built row behind a
wrapper applied here too, plus a sharper one: a hand-typed fold summary's
"N unchanged" count can drift from the rows actually inside it with nothing
to catch it, which is exactly what batch 34's own mutation sweep was built
to prove could happen.

- `src/astro/Diff.astro` - a new Astro component. Each row's shape depends
  on its `op`: `create`/`same` take an optional `value` (shown after
  `label: `, wrapped in `<code>` for `create` since a created field's value
  is a literal, plain text for `same` since an unchanged field carries no
  operator styling); `update` requires `from` AND `to` TOGETHER (throws
  otherwise - a value with nothing new to show is a `delete`, not an
  update with an empty `to`) and renders as a real `<del>`/`<ins>` pair;
  `delete` renders `label` alone. Every value is interpolated as plain
  data, never `set:html` - a diff's values are computed from live system
  state (a config key, a URL, a path), not hand-authored prose, which is
  the opposite contract from `<Kbd>`'s `key`. `foldLabel` collapses every
  `same` row behind one `<details>` fold whose summary reads
  `${folded.length} ${foldLabel}` - the count is DERIVED from the rows
  that actually landed in the fold, never a number the caller supplies,
  so the drift batch 34 guarded against by hand is now impossible by
  construction. Omitting `foldLabel` shows `same` rows inline instead.
- `src/pages/[...family].astro` - both hand-typed `.cm-diff` demos now
  render through `<Diff>`, with identical content - the built page ships
  byte-identical markup (proven by a check that reads the rendered HTML),
  except the long-values demo's aria-label is now the field's own path
  (`update: /config/rclone/remotes/prod-archive`) rather than the old
  hand-written paraphrase (`update: path with long value`), matching the
  formula every other row already used.
- `README.md` - the diff-rows section gains the wrapper's usage example
  and the reasoning for the derived fold count and the no-`set:html` rule.
- `tests/run.mjs` - six new checks for the wrapper (the from/to guard, the
  shared aria-label template, the no-raw-HTML rule, the fold's two
  filters, the per-op render shape, the showcase import and call count)
  plus a rewrite of four pre-existing batch-34 checks that read literal
  `.cm-diff` markup out of the showcase and had to be repointed at
  `Diff.astro` (where the literal markup now lives) or at the showcase's
  row DATA (where the hand-typed HTML used to be).
- `tests/mutate-diff.mjs` - four of its twelve mutants retargeted from the
  showcase's now-gone hand-typed markup to the wrapper's own logic (the
  fold count derivation, the fold's two filters, the long-value fixture,
  the fold class); all twelve still caught (12/12).
- `tests/mutate-diff-astro.mjs` - eight new mutants for the wrapper itself
  (the throw guard, the aria-label, a `set:html` regression, each op's
  render shape, the showcase import, the long-values specimen), all eight
  caught (8/8). 20/20 across both sweeps, 0 no-ops, 0 missed.

## Unreleased - one command runs the browser harnesses

The WebKit harnesses in `tests/*.py` each found their page their own way (a
LAN address, a fixed port, `BASE_URL`, or nothing), so running them meant
starting a preview by hand and trusting that each one measured it.

- `scripts/run-browser-harnesses.mjs` - new, `npm run test:browser`. Builds,
  serves this checkout's `dist/` on a free loopback port (with range
  requests, for the video specimens), passes that URL as `OEM_UI_URL` to
  every listed harness, and exits non-zero if any fails. `--no-build` reuses
  `dist/`; naming harnesses runs only those. Python comes from `OEM_UI_PY`.
- `tests/browser-harnesses.txt` - new. The harnesses the runner runs. A
  harness is listed only once it reads `OEM_UI_URL`, so nothing on the list
  can fall back to measuring another server's build. Seven to start.
- `AGENTS.md` - the verify section uses the runner.

CI still runs build and `npm test` only.

## Unreleased - charts no longer stall `init()`

In WebKit on the showcase, `init()` spent 11.3s in `cmInitCharts`. That is
most of a DOMContentLoaded that took 18 to 25s, long enough that every
browser harness with a 30s `goto` timed out on a loaded host. The chart build
itself was about 1ms. The time went into `chDir()`: a chart with no `dir` of
its own asks `getComputedStyle()` for its direction while it renders, and
asked right after the previous chart wrote its markup, that read waited on a
style recalc of the whole document (8k nodes), about 700ms per cartesian or
pie chart.

- `src/js/cli-mono.js` - `cmInitCharts` reads every chart's width and
  rendered direction first (`chReadDir`), then renders them all. The
  direction reaches `chConfig` as an explicit `ltr`/`rtl`, so `chDir` returns
  before it touches style. A chart's own `dir` still wins. The
  ResizeObserver re-render also reads both before it writes.
- `tests/run.mjs` - one check that pins the read-then-render order and the
  path the direction takes. Four mutants each fail it.
- `tests/verify-chart-inherited-dir.py` - new. The path this moved was not
  tested anywhere: the showcase's RTL chart carries `dir="rtl"` itself. The
  harness clones the LTR chart, with no `dir`, into an RTL wrapper and an LTR
  one, and requires the first to mirror and the second not to, at init and
  after a resize. It passes on the commit before this change too. Two
  mutants (inherited RTL ignored at init, and on resize) each fail it.

Measured at the same host load: `cmInitCharts` 11,300ms to 28ms, all of
`init()` 12.7 to 17.4s down to 3.2 to 4.9s, WebKit DOMContentLoaded 18.6 to
25.7s down to 6.1 to 12.0s. Four binders still cost about one forced recalc
each (scroller, scroll spy, header, hovercard clamp).

A chart whose container narrowed raised "ResizeObserver loop completed with
undelivered notifications" as a window error, every run in WebKit, on this
branch and on the commit before it. The re-render ran inside the observer
callback and resized the plot it was observing in the same frame. It now
waits for the next animation frame, and a burst of notifications queues one
paint. `tests/run.mjs` pins that. Three mutants (paint back in the callback,
no coalescing, no requestAnimationFrame) each fail it.

## Unreleased - a picked calendar day is selected on its cell

The runtime and the showcase wrote `aria-selected="true"` on the day's
`<button>`. ARIA allows `aria-selected` on a `gridcell` and not on a button,
so every picked day was an invalid attribute (axe `aria-allowed-attr`,
critical) that a screen reader is free to ignore. The state now sits on the
`<td role="gridcell">` around the button. The button still takes focus and
the click.

- `src/js/cli-mono.js` - `calRender` writes the selection on the cell.
- `src/styles/components.css` - the six selectors that painted a picked day
  (fill, hover/focus, print, forced colors) key off
  `[aria-selected='true'] > .cm-cal__day`.
- `src/pages/[...family].astro` - the five statically picked days in the
  three specimens carry the state on their cell.
- `README.md` - the hand-written markup for a picked day.
- `tests/run.mjs` - one check over the renderer, the showcase and the CSS.
  Three mutants (runtime, CSS, showcase back on the button) each fail it by
  its own message.
- `tests/verify-calendar.py`, `verify-calendar-multiple.py`,
  `verify-datepicker.py`, `verify-forced-colors.py`, `mutate-calendar.py`,
  `measure-print-webkit.py`, `screenshot-cal-cells.py` read the state off the
  cell. The three verify harnesses also take `OEM_UI_URL`, and
  `mutate-calendar.py` now mutates the checkout it lives in and passes the URL
  to its harness. It had a fixed `/root/projects/oem-ui` path and let the
  harness fall back to a LAN default, so it could mutate one tree and measure
  another.

`tests/verify-calendar.py` had also been failing since November 1, for a
reason unrelated to this change. The specimens show october 2026 and today
comes from the clock, so outside that month there is no today, and the
"today sits where the markup said" check failed. The ring-colour check next
to it passed on `None`. The harness now pins the page clock to 2026-10-20
(`page.clock.set_fixed_time`, timers still run), expects exactly that day as
today, and requires a measured ring. 34 passed, 0 failed.

A consumer with a hand-written static calendar has to move the attribute too.
A runtime-rendered calendar needs nothing.

## Unreleased - `<Back>` always has a name

`<Back href="…" />` with no `label` and no slot rendered a link whose only
content was the arrow, and the arrow is `aria-hidden`. A screen reader had
nothing to say for it, and axe reports it as a link with no discernible
text. The showcase rendered exactly that as one of its two specimens.

- `src/astro/Back.astro` - with neither a label nor a slot, the link says
  "back". The label prop and the default slot behave as before.
- `src/pages/[...family].astro` - a third specimen names the link through
  the default slot, which no specimen did, so that path was unproven.
- `tests/run.mjs` - one check over the built page: every `a.cm-back` has a
  name once the hidden arrow is set aside, and all three ways to give it one
  are rendered. It failed naming the bare specimen before the change.

The bare specimen in the showcase now reads "← back" where it read "←".
axe `link-name` on the built pages: 1 node before, 0 after.

## Unreleased - the dropzone has a focus ring

`.cm-dropzone:focus-visible` read `outline: var(--focus)`. That is the
shorthand, so it reset `outline-style` to `none`, and being more specific
than the bare `:focus-visible` rule it also removed the ring that rule
draws. The zone is `role="button" tabindex="0"` because a keyboard user
cannot drag, so the one user it was made focusable for could not see where
focus was. Measured in Chromium: a focused dropzone changed 0 pixels, and a
text field on the same page changed 14,080.

- `src/styles/components.css` - `outline-color: var(--focus)`. Width and
  style come from the base rule, so the zone gets the same 1px ring as
  everything else, and 2px on a coarse pointer.
- `tests/run.mjs` - one check over both sheets: an `outline` shorthand must
  carry a line style, or be `none`. It failed naming this rule, the only
  one in either sheet.

Measured after: the focused zone changes 2,192 pixels, and all 621
focusable elements on the showcase draw a ring, in both themes.

## Unreleased - the focus ring clears 3:1 in the dark theme

Measured in Chromium on the built showcase, dark theme: 94 of 616 focus
rings were under the 3:1 that WCAG 1.4.11 asks of a focus indicator, at
2.60:1 to 2.96:1. Every text, email, password and search field was among
them, with every checkbox, radio, textarea and `<summary>`. Links and
buttons were fine, and so was the whole light theme.

Two causes, one in each layer. `--focus` was an alias of `--accent-dim`, a
decorative tone (a blockquote rule, a tag border) that is `#5c5c5c` in the
dark theme. And `base.css` did not use `--focus` at all: the bare
`:focus-visible` rule painted with `--accent-dim` directly, so fixing the
token alone would have fixed seven component rules and missed the one that
draws most rings.

- `src/styles/tokens.css` - `--focus` is an alias of `--ink-faint`. That
  tier is already held to 4.5:1 on every surface in both themes, so the
  ring inherits a guarantee. Dark rings go from `#5c5c5c` to `#8b8b8b`;
  light rings from `#666666` to `#6a6a6a`, which nobody will see. It is
  still the dimmest ink tier, and links and buttons still brighten theirs
  to `--ink-dim`.
- `src/styles/base.css` - the bare `:focus-visible` rule and its
  coarse-pointer twin paint with `var(--focus)`.
- `tests/run.mjs` - three checks: the ring's resolved colour against all
  ten surface tokens at 3:1 in each theme, and that both bare
  `:focus-visible` rules paint with `--focus`. Red first: the dark check
  failed at `#5c5c5c on --bg = 2.96:1`, and the base check on
  `var(--accent-dim)`.

Measured after, same probe: 0 of 616 under 3:1 in either theme.

## Unreleased - `init()` binds once, and lets go of what it bound

`init()` runs again on every `astro:page-load`, and a SPA calls it after a
route change. The README said it was idempotent. Measured on the showcase,
in WebKit and Chromium alike, it was not: each extra call added 7 listeners
to `window` (4 scroll, 3 resize) and constructed one more `ResizeObserver`.
And after the body was replaced, the way a client-side navigation replaces
it, every long-lived listener bound for the page that left was still
attached: 35 resize and 23 scroll listeners on `window`, 3 click and 1
keydown on `document`, each one holding its old element.

No project in the fleet re-runs `init()` today, so nobody has met this yet.
It is the first thing a consumer with Astro's client router would meet.

- `src/js/cli-mono.js` - four binders had no guard and now bind once per
  element: the header, the scroll spy, the navigation menu's section spy and
  the measure readout. The scroll spy re-reads its sections on a later call
  and binds nothing, so a nav that survives a navigation stops highlighting
  against the previous page. The navigation menu no longer forgets the bars
  outside the subtree it was called on.
- `src/js/cli-mono.js` - `cmWhileConnected(owner, target, type, fn, opts)`.
  Every listener the runtime attaches to `window`, `document` or a media
  query on behalf of one element goes through it, 19 call sites. `init()`
  first drops each one whose owner has left the document, and one that fires
  with its owner gone removes itself. Both are needed: a media query's
  `change` may never fire again, and it was the one listener still attached
  after a body swap when only the second existed.
- `tests/verify-init-idempotent.py` - new. Counts long-lived listeners,
  observers and intervals from before the page's own scripts run. Three more
  `init()` calls and an `astro:page-load` must add none; a full body swap
  followed by `init()` must end on the boot count, with a control that the
  new header is live. 8 checks failed on the old runtime, 4 in each engine;
  18 of 18 now.
- `tests/mutate-init-idempotent.py` - new. Drops each guard, each of the two
  ways out, and puts each of the 19 call sites back to a bare
  `addEventListener`, in memory: 25 mutants, 22 killed by a named check. The
  other 3 cannot be reached in an engine (two are fallbacks for a browser
  with no `ResizeObserver`, one is hidden by the sweep) and each is killed
  by `npm test` instead.
- `tests/run.mjs` - two checks, because this file is what CI runs. One
  drives the real runtime through `initProgress` against a window that
  records what is attached and what is taken back off. The other fails by
  name when a binder attaches a scroll or resize listener to `window`
  without going through `cmWhileConnected`.
- `README.md` - the JS API section says what a repeated `init()` does.

Checked on the new build: the 11 built pages load in WebKit and Chromium
with no page error and no failed request, and on each the header still
reacts to scroll after a second `init()`.

## Unreleased - forced colors keeps every state and every drawn mark

Windows High Contrast, and every other `forced-colors: active` mode,
repaints each `background-color` to the system canvas and drops each
`box-shadow`. This library says "selected" with a fill and draws a meter as
a filled box, so in that mode both said nothing. Measured on the showcase in
Chromium with forced colors active: 86 elements whose paint is the whole of
their information rendered as nothing (every meter and progress fill, the
reading bar, the burger's bars), and the selected tab, the pressed segment,
the current pager link, the selected table row, the selected calendar day
and a checked radio were the same pixels as their unselected neighbours.

- `src/styles/components.css` - one `@media (forced-colors: active)` block
  at the end of the sheet, in system colours, because those are the only
  colours the mode keeps: `CanvasText` for 14 drawn marks, `Highlight` with
  `HighlightText` for 10 selected surfaces, the same pair for whatever sits
  on a selected surface (a `:where()` rule, so a meter inside a selected row
  keeps its fill), and an outline that frames the switch track. The colour
  rules carry `!important` for the reason the reduced-motion block does. The
  mode forces whichever declaration wins the cascade, so a longer normal
  selector does not lose to the block, it wins and is repainted to nothing:
  without the flag the selected list row stayed invisible, and the selected
  calendar day lost its fill to its own hover rule while keeping the
  selection text colour.
- `src/styles/base.css` - a checked radio takes `Highlight`. Its disc and
  punch-out were a background and a box-shadow. The checkbox needed nothing:
  its tick is a border.
- `tests/verify-forced-colors.py` - new. 98 cases in each of two system
  schemes. It flips each state on a live specimen and requires the picture
  to change, at rest, under the pointer and with keyboard focus; hides each
  mark and requires the same; and measures every piece of text on a selected
  surface against what is behind it, as rendered and again with a coloured
  span and a `<code>` added. Each case is refused unless it also changes the
  picture with forced colors off, and unless two pictures of the untouched
  specimen agree. 10 of 50 passed on the first draft against the old sheet;
  196 of 196 now.
- `tests/mutate-forced-colors.py` - new. Removes every selector, every
  declaration and every `!important` from the forced-colors blocks, one at a
  time, in memory, and requires a named check to fail for each: 49 mutants,
  49 killed. Three survived the first sweep and each was a hole in the
  harness, not in the sheet: one burger bar still passed with the other
  gone, and text contrast was only measured at rest.
- `tests/run.mjs` - two palette scans ("colour must come from a token") now
  read the sheet without its forced-colors blocks, since a token there
  paints nothing, and a new check holds those blocks to system colours only.
- `README.md` - the Accessibility section documents the mode and what it
  does not cover.

Not covered, and said so in the block: a chart tells its series apart by
grey level alone, so every series is one colour in this mode, and the
slider's filled portion is a gradient, which the mode also drops.

Nothing changes outside forced colors: the built stylesheet differs only by
the two added media blocks.

## Unreleased - the video specimen ships its clip and poster

The showcase's video section loads `/video-specimen.mp4` with
`/video-poster.svg` as its poster, and neither file was ever committed.
Both answered 404 on ui.mrx.sh from the day the section landed, so the one
specimen meant to show a frame with a clip in it showed an empty frame.

- `public/video-specimen.mp4` - a 2 second, 640x360, 12 fps greyscale
  sweep (H.264 constrained baseline, no audio, 5.9 KB).
- `public/video-poster.svg` - the matching first frame, 461 bytes.
- `tests/run.mjs` - one new check reads the BUILT pages and requires every
  root-relative file an element loads (`src`, `poster`, a `<link href>`) to
  exist in `dist`. Anchors are not scanned: the header-link specimens point
  at pages that do not exist on purpose. Proven red first: before the two
  files existed it failed naming exactly them.

Measured on the built page at 390px: the clip reaches `readyState 4` at
640x360 in WebKit and Chromium, no request fails, the page does not widen.

## Unreleased - light `--ink-faint` clears AA on every surface

Light `--ink-faint` was `#6d6d6d`, which reads 4.38:1 on `--panel-nested`
(`#ececec`) and on `--sidebar-accent` (the same value). axe measured it on
the built showcase in the light theme: 29 nodes across six pages, on
`.cm-tile__note`, `.cm-card__sub`, `.cm-head__sub`, `.cm-row__meta` and the
others that put the faint tier on a nested panel. Dark was never affected.

- `src/styles/tokens.css` - light `--ink-faint` is `#6a6a6a` in all three
  places it is declared (the document theme, the scoped `[data-cm-theme]`
  theme and the print palette). 4.58:1 on `--panel-nested`, 4.75:1 or
  better on the other nine surfaces. Three levels of grey; no layout moves.
- `tests/run.mjs` - the check that let this through was titled "passes
  WCAG AA on every surface" and graded three hex literals per theme. It now
  reads ten surface tokens BY NAME from each theme block, so a re-tuned
  surface is re-graded, and a second check fails when a theme declares a
  surface token the list does not name. Proven red first: with the old
  token the suite fails on exactly `--ink-faint #6d6d6d on --panel-nested
  #ececec = 4.38:1`.
- `src/styles/components.css` - one comment quoted the old value's ratio.
## Unreleased - `<Callout>`: the in-prose admonition wrapper

`.cm-callout` shipped with CSS, tests and a mutation sweep, but no Astro
wrapper - the showcase's prose section proved it by hand-typing the title
row and body wrapper three times over, the exact markup a blog post or an
API doc would have to retype for every admonition it renders. Every other
hand-built row in the showcase already had its own wrapper (`<Alert>`,
`<Endpoint>`, `<Param>`, `<Tree>`); the callout was the one still unwrapped.

- `src/astro/Callout.astro` - a new Astro component. `variant` (`'ok' |
  'warn' | 'err' | 'info'`, no default - every real admonition names one)
  and `title` (a plain string, the one-line label) are props; the body is a
  `<slot />`, not a string prop, because it routinely carries more than one
  paragraph and inline markup (`<code>`, a link) a string prop could not
  express. The glyph is never a prop either: the wrapper renders only the
  empty, `aria-hidden` mark span the CSS `::before` rule paints, so the
  glyph can never drift from the one `.cm-callout--<variant>` already
  defines (and reuses from `.cm-alert`'s own glyph for the same tone).
- `src/pages/[...family].astro` - the four hand-typed `.cm-callout` blocks
  in the prose specimen now render through `<Callout>`, with identical
  content (title, tone, body text) - the built page ships byte-identical
  markup, proven by a check that reads the rendered HTML.
- `README.md` - the Callout section gains the wrapper's usage example and
  the reasoning for the no-default variant and the slot-not-string body.
- `tests/run.mjs` - five new checks for the wrapper (no default variant,
  variant-to-class interpolation, the mark stays prop-free, title/slot
  placement, the showcase import and call count) plus a rewrite of the
  pre-existing "showcase demonstrates all four variants" check, which read
  literal `.cm-callout` markup and had to be repointed at the `<Callout>`
  call shape the showcase now uses instead.
- `tests/mutate-callout-astro.mjs` - eleven mutants, each required to fail
  the check that names it (11/11 caught). Verified in real WebKit (390x844
  and 1280x900): the four callouts render identically to the pre-wrapper
  markup - same classes, same mark, same title text, same multi-paragraph
  body.

## Unreleased - `<Tree>`: the nested file/record tree wrapper

The showcase's tree section proved `.cm-tree` in CSS by hand-nesting three
levels of `<ul>`/`<li>`/`<details>` - exactly the markup a file-browser or
docs-nav page would have to retype for every tree it renders. Every other
hand-built row in the showcase already had its own wrapper (`<Endpoint>`,
`<Param>`, `<Kv>`, `<PostRow>`); the tree was the one still unwrapped.

`<Tree>` takes a `nodes` list shaped like the data it describes and
recurses into itself once per branch, so a consumer's tree is proven
equivalent to the hand-built one rather than merely similar.

- `src/astro/Tree.astro` - a new Astro component. `nodes` is
  `{ label, href?, open?, children? }[]`; a node carrying `children`
  renders as a `<details>` branch, a node with none renders as a plain
  `cm-tree__row` link, falling back to `href="#"` so an href-less leaf is
  still a real, focusable, tappable row. `label` is the root's
  `aria-label`, required on the outermost call and never repeated on a
  nested `<ul>` - the recursive call passes `root={false}`, which gates
  `cm-tree--root`, `data-cm-tree` and the label to the outermost call only.
  Throws when the root call is given no label.
- `src/pages/[...family].astro` - a second tree specimen beside the
  hand-built one, rendered through the wrapper from the same data shape,
  with a closed branch (`tests/`, no `open`) and an href-less leaf
  (`LICENSE`) deliberately exercised rather than an all-defaults happy path.
- `README.md` - a new "Tree" section documenting both the CSS shape and
  the wrapper, plus a row in the Astro components table.
- `tests/run.mjs` - eight checks: the root-only attribute gating, the
  branch/leaf decision and its recursive call, the href fallback, the
  missing-label guard, the showcase import and specimen shape, and the
  built page's rendered subtree (exactly one `data-cm-tree` and one
  `aria-label` in the whole wrapper subtree, the closed branch carrying no
  `open` attribute, the href-less leaf resolving to `href="#"`).
- `tests/mutate-tree-astro.mjs` - ten mutants, each required to fail the
  check that names it. Verified in real WebKit (390x844 and 1280x900):
  the wrapper's root `<ul>` carries the `aria-label`, no nested `<ul>`
  repeats it, the closed branch renders no `open` attribute, the
  href-less leaf is a real tappable link, and `scrollWidth` overflow is 0
  at both widths.

## Unreleased - status colour, opt-in

The library was zero-chroma: a state is a glyph and a word. That holds
on a page with a few states and stops holding on a board with dozens,
where a column of glyphs reads as texture. A consumer dashboard needed
green, amber and red to be scannable, and the honest place for those is
the library, not a second palette in one consumer.

Nothing changes for a consumer that does not ask. The hue is gated on
`data-cm-chroma`, and every rule that reads it falls back to the grey
the original rule paints.

- `src/styles/tokens.css` - `--chroma-ok|warn|err|info`, each with a
  `-soft` tint and a `-line` hairline, in both document themes, both
  `[data-cm-theme]` blocks and the print block (light values).
- `src/styles/components.css` - the "status chroma" block. Four gated
  setters resolve `--tone` on the toned element; readers for the chip,
  the alert edge and mark, the dot, the stat tile's top edge and the
  meter fill. Every reader hides its modifiers in `:where()`, so it
  weighs one class and the existing hover and accent rules still win.
  No existing selector is edited.
- `.cm-tone--ok|warn|err|info` - a tone for a component that has no
  severity modifier of its own. It paints nothing on a bare element.
- `.cm-chip--info` - the fourth severity, with the alert's glyph.
  `<Chip variant="info">`.
- `.cm-meter__track--stack` / `.cm-meter__seg` - a stacked meter, with
  `.cm-meter__legend` / `.cm-meter__count` to name its shares. The first
  specimen printed the breakdown in `.cm-meter__val` and scrolled a
  390px viewport 91px sideways (481 against 390, measured in WebKit);
  the legend wraps instead.
- `src/pages/[...family].astro` - a "status colour" section: one block
  of markup drawn twice, with the attribute and without.
- `tests/run.mjs` - seventeen checks. Contrast is computed from the token
  values on every surface and on each hue's own tint; the gate, the
  fallbacks, the specificity and the specimen are each asserted.
- `tests/mutate-chroma.mjs`, `tests/mutate-hidden.mjs` - one mutant per
  check, each required to fail the check that names it.

One design change came from the suite. The stat tile's edge was first
an inset `box-shadow`, and the record components' own check refused it:
a colour property there is a bare token. It is the tile's existing top
border, recoloured, which also means the fallback is simply `--line`.

## Unreleased - `hidden` means hidden

A consumer dashboard shipped an empty bordered box at the top of its
page. The element was `<div class="cm-alert" hidden>`, its `hidden`
property was `true`, and it measured 1080x61 in WebKit: `.cm-alert`
declares `display: flex`, and the attribute is implemented by a
UA-origin `[hidden] { display: none }` that any author `display`
outranks. The components layer had already closed this for tabs,
combobox, mention, the composer and the quiz, one class at a time,
which left every other class that declares a `display` open.

- `src/styles/base.css` - `[hidden]:not([hidden='until-found'])
  { display: none !important; }`. Importance is the only thing that
  beats an author `display`, so it is the fix rather than a shortcut.
- `src/styles/components.css` - the same rule held to elements with a
  `cm-` class, so a scoped adoption that never loads `base.css` gets it
  too without touching the consumer's own markup.
- `tests/run.mjs` - five checks: the rule and its importance, the scoped
  twin in both class positions, that no other important `display` ships
  that could out-rank it, that `until-found` is excluded, and the README
  section.
- `README.md` - "The `hidden` attribute".

The per-component `[hidden]` rules stay. They are now redundant, and
removing them is a separate change with its own proof.

## Unreleased - `<Param>`: the parameter/response row wrapper

`cm-param` / `__name` / `__type` / `__in` / `__req` / `__desc` were proven
in CSS and demonstrated by hand in the showcase, four times over (a query
param, a path param, a body param, and the response row - which reuses the
same `cm-param` shell around a `cm-status-code` mark instead of a name).
Every one of those four was still hand-built markup - the part of the
component an actual docs page calls over and over, and the part a
response row is one `{status, tier}` typo away from rendering silently
wrong. `<Param>` is the wrapper a docs page actually calls: one
component, two mutually-exclusive modes, rather than five hand-built
spans per row.

- `src/astro/Param.astro` - a new Astro component. Name mode (`name` +
  optional `type`/`in`/`required`) renders the parameter shape; status
  mode (`status` + `tier`) renders the response shape by swapping the
  name mark for a `cm-status-code cm-status-code--${tier}` mark and
  gating `type`/`in` off entirely (`!status && type && ...`, same for
  `in` - a response row must never carry either). Passing `name` AND
  `status`, or NEITHER, throws at build time rather than rendering a row
  with an ambiguous or missing identifying mark; passing `status`
  without `tier` throws too, since `cm-status-code` has no bare
  treatment. The description is a `<slot />`, not a string prop - the
  same reasoning that makes `<SectionHead>`'s `sub` a slot, so a
  parameter description that references another field's name in
  `<code>` renders that reference live instead of as literal angle
  brackets.
- `src/pages/[...family].astro` - imported and rendered twice in the
  `#param` section: a name-mode specimen (`id`, `string`, `path`,
  `required`) beside the hand-built "one fox" row it is byte-identical
  to, and a status-mode pair (`201`/`ok`, beside the hand-built response
  pair, PLUS a `500`/`err` specimen - the `err` tier the hand-built pair
  never demonstrated, so this adds real showcase coverage rather than
  only proving the wrapper).
- `tests/run.mjs` - six checks: name-mode composition (class, required
  gate, type/in gated on `!status`), status-mode composition (tier
  interpolation), the description slot, the three throw guards, showcase
  import+both-modes-rendered, and a built-dist check that counts TWO
  rendered "id" parameter rows (the hand-built one and the wrapper's -
  a unique-substring search cannot tell them apart, which is the point)
  and finds the unique `err`-tier specimen carrying
  `cm-status-code--err` beside its `500`.
- `tests/mutate-param-astro.mjs` - an eleven-mutant sweep (cm-param
  class, cm-param__name class, the required gate, the type gate's
  `!status` half, the in-badge gate's `!status` half, the tier
  interpolation, the slot, each of the three throw guards, and the
  showcase specimen deletion), with the same pre-flight + `--range=a,b`
  batching device `mutate-endpoint-astro.mjs` uses. 11/11 caught, 0
  no-op, each mutant run and verified clean in its own batch after an
  earlier full-sweep attempt was killed by an external timeout mid-run
  and left one mutant in the tree - caught by diffing against a saved
  known-good snapshot before trusting the suite's "all green" again.
- `README.md` - a new "Parameter / response row" section documenting
  both modes and the wrapper, inserted after the endpoint-row section
  it composes with.
- Measured in real WebKit (webkit, not chromium) at 390x844 and
  1280x900, both themes: the wrapper's name-mode specimen and the
  hand-built "one fox" row both appear (`idRowCount: 2`), the required
  mark reads dimmer than the name (`rgb(109,109,109)` vs `rgb(17,17,17)`
  light, `rgb(139,139,139)` vs `rgb(232,232,232)` dark), the `err`-tier
  status mark reads at full ink with an underline and carries neither a
  type nor an in badge, and `document.documentElement.scrollWidth`
  equals the viewport width at both sizes - no horizontal overflow from
  either new specimen.

857 contract tests green (was 850).

## Unreleased - `<Endpoint>`: the method+path wrapper

`cm-endpoint` / `cm-endpoint__path` / `cm-endpoint__param` were proven
in CSS and demonstrated by hand in the showcase (four specimens: a
plain path, a path with one slot, a long path that breaks on a phone,
and the destructive method's treatment). What every one of those
specimens still did was hand-build the `{token}` split in markup - the
part of the component an actual docs page calls over and over, and
the part most likely to be copied wrong. `<Endpoint>` is the wrapper
that does the split once: one method prop, one path string, and every
`{token}` segment in it becomes a `cm-endpoint__param` slot without
the caller touching a span.

- `src/astro/Endpoint.astro` - a new Astro component. `method` is one
  of the five `cm-method` treatments; `path` is split on
  `/(\{[^}]+\})/g` (a capturing group keeps the delimiter IN the
  result, so literal and slot segments alternate without a second
  pass), each part tested with `startsWith('{') && endsWith('}')`
  before being wrapped, and the method label is forced through
  `.toUpperCase()` so a lowercase prop still reads beside the other
  four uppercase treatments.
- `src/pages/[...family].astro` - imported and rendered in the
  endpoint-row section, as a fifth specimen beside the four hand-built
  ones (`patch`, two `{token}`s), so the wrapper is proven equivalent
  to the markup it replaces rather than merely similar to it.
- `tests/run.mjs` - six checks (list carried in `astroFiles`, the four
  classes it must compose, scoped to the MARKUP half of the file - the
  whole-file version of this assertion stayed green against a renamed
  slot class because the doc comment above the frontmatter names every
  class in backticks, the same `--tap-sm` trap one level down), the
  `{token}` split and its both-ends test, the uppercase call, the
  showcase import+render, and a built-dist check that the rendered
  specimen carries exactly two wrapped slots with their literal
  `{id}`/`{commentId}` text intact. One PRE-EXISTING fix landed in the
  same commit: `every class a shipped component emits is defined in
  the CSS` matched CSS rule bodies without stripping comments first,
  and `.cm-endpoint__param`'s own doc comment contains a literal
  `{param}` example - an unbalanced brace inside a rule body that
  desynced the brace-matching regex and made a real, present rule
  read as absent. Comments are now stripped before that check runs,
  the same discipline several other regex checks in this file already
  use.
- `tests/mutate-endpoint-astro.mjs` - an eight-mutant sweep (method
  class hardcoded, cm-endpoint/cm-endpoint__path/cm-endpoint__param
  each renamed, the split pattern broken, the end-of-token check
  dropped, the uppercase call dropped, the showcase specimen deleted),
  with a pre-flight that every pattern matches exactly once and a
  `--range=a,b` flag so the sweep can run in batches without a long
  single process risking a kill mid-mutation. 8/8 caught, 0 no-op.
- `README.md` - a new "Endpoint row" section documenting both the CSS
  primitive and the wrapper, inserted after the method badge section
  it composes with.
- Measured in real WebKit (webkit, not chromium) at 390x844 and
  1280x900: the rendered specimen's two slots read `{id}` and
  `{commentId}` verbatim, the slot colour (`rgb(156,156,156)`,
  `--ink-dim`) differs from the path colour (`rgb(232,232,232)`,
  `--ink` on the dark theme), the row is a flex row, and
  `document.documentElement.scrollWidth` equals `window.innerWidth`
  at both viewports - the new specimen introduces no horizontal
  overflow.

## Unreleased - endpoint row: the `cm-endpoint` line

The top of an API docs entry: the method badge, then the path it
documents. The library already owned the badge (`cm-method`, five
treatments, no hue) and the parameter row beneath it (`cm-param`),
but the line that joins them - the endpoint itself - was the part
every docs page, including the showcase, still hand-rolled: a bare
`<code>` path with the `{id}` slot unmarked. The new row owns that
composition and adds the one signal the hand-rolled version lacked:
the path-parameter token, set one step down from the path's own ink
so the slots the reader fills read as slots, and each links to the
`cm-param` row below that documents it. The path breaks with
`break-word`, not `anywhere` - anywhere splits identifiers mid-token
and starves the column, the same defect the tag and the data-table
URL cells were written to avoid. The row is text, not a target, so it
carries no tap floor.

- `src/styles/components.css` — `.cm-endpoint` (a centered flex row
  on `var(--space-2)`), `.cm-endpoint__path` (mono, 600, full ink,
  `min-width: 0` + `overflow-wrap: break-word`, so a long endpoint
  breaks inside its own item on a phone) and `.cm-endpoint__param`
  (the slot at `--ink-dim`, one step down from the path).
- `src/pages/[...family].astro` — the endpoint section between the
  method and parameter sections: a literal path, a by-id path with
  its slot dimmed, a long path with two slots that wraps on a phone,
  and a deletion carrying the method's destructive treatment.
  `SECTION_ORDER` and the rail group sizes carry it (surfaces 9 to
  10).
- `tests/run.mjs` — four contract checks: the base rule is a centered
  flex on the system gap with no raw colour, the path is mono at 600
  full ink with `min-width: 0` and `break-word` (not `anywhere`), the
  param token is `--ink-dim`, and the showcase demonstrates the slot
  across multiple paths and at least two method treatments.
- `tests/mutate-endpoint.mjs` — the ten-mutant sweep (mono token,
  plain weight, dim-for-ink, no-break, no-shrink, slot-for-ink, no
  centre, no gap, raw colour, section removal) with the pre-flight
  that every pattern matches exactly once.
- `tests/measure-endpoint-webkit.py` — the WebKit probe at
  320/390/860/1280 in both themes: the badge centers on the path's
  own line, the path slot computes to the active theme's
  `--ink-dim` while the path computes to `--ink`, a long path breaks
  inside its own item without the document growing sideways, and the
  two theme runs are proven different by attribute and token.

## Unreleased - parameter row: the `cm-param` line

An API docs page draws one row per parameter under the endpoint it
documents: the name, the type, where the parameter lives, whether it
is required, and what it means. Both ends of the row the library
already owns - the method badge that labels the endpoint
(`cm-method`) and the status code its responses carry
(`cm-status-code`) - but the middle, the row itself, was the part
every docs page still hand-rolled. The row reuses the system's
existing vocabulary rather than inventing a scale: the required mark
is the faint asterisk the form label owns, the in badge is the base
method's outline (a location, not a severity, so path, query, body
and header share one treatment), and the separator is the row's own
hairline with the `:last-child` removal `cm-row` owns. The row is
text, not a target, so it carries no tap floor.

- `src/styles/components.css` — `.cm-param` (a wrapping flex row on
  the baseline, `gap: 0.35em var(--space-2)`, the system hairline
  below, the last row's rule removed) and its parts: `.cm-param__name`
  (mono, 600, full ink), `.cm-param__req` (the form's own
  `--ink-faint` asterisk, inside the name at the name's own size),
  `.cm-param__type` (mono, `--ink-dim`, floored at `--min-font`),
  `.cm-param__in` (the outline chip: `--line` border, mono,
  uppercase, floored at `--min-font`) and `.cm-param__desc`
  (`flex: 1 1 10rem` with `min-width: 0`, so the description shares
  the line when the head leaves room and falls to its own line when
  it does not - the phone case).
- `src/pages/[...family].astro` — the parameter-row section in the
  surfaces group: a list endpoint with query and header parameters,
  one fox with its required path parameter, a create with its
  required body, and two response rows that compose from
  `cm-status-code` beside the row's own description - the response
  case needs no new class. `SECTION_ORDER` and the rail group sizes
  carry it (surfaces 8 to 9).
- `tests/run.mjs` — six contract checks: the base rule wraps on the
  baseline with the system hairline and no raw colour, the last row
  drops its orphan rule, the name is mono at full ink with the
  required mark at `--ink-faint`, the type is mono at `--ink-dim`,
  the in badge is the outline chip at the `--min-font` floor with no
  raw colour, the description carries its flex basis and
  `min-width: 0` at `--ink-dim`, and the showcase demonstrates every
  part in all four locations with both required and optional
  specimens.
- `tests/mutate-param.mjs` — the sixteen-mutant sweep (wrap,
  hairline, orphan rule, name font, name ink, required mark, type
  ink, in-badge outline, in-badge case, in-badge floor, in-badge raw
  colour, description basis, description shrink, description ink,
  section removal, required specimen) with the pre-flight that every
  pattern matches exactly once. The description's `min-width: 0`
  check had no mutant when the sweep was first written - the comment
  described the shrink mutation and the list carried the colour one
  instead; the sixteenth closes that gap.
- `tests/measure-param-webkit.py` — the WebKit probe at
  320/390/860/1280 in both themes: the wrap decision is derived, not
  hardcoded (head width + column gap + the 10rem basis against the
  row's content width), and the sweep refuses a run in which every
  row made the same decision, so both branches must be measured; the
  required mark computes to the ACTIVE theme's `--ink-faint` after
  the theme is set and the frame has settled, with the two theme
  runs proven different by attribute and token; and nothing
  overruns - the description stays inside the row's right edge and
  the document itself does not grow sideways.

## Unreleased - method badge: `cm-method`

An API docs row starts with its method, and the library had no mark for
it. The one consumer that draws one - camofox-browser's `docs/api.html`
- hand-rolls five raw hue tokens (`--method-get: #9B30FF`, `--method-post:
#2563EB`, `--method-delete: #DC2626`, `--method-put: #D97706`,
`--method-patch: #0891B2`) and themes them with a JS config object,
because a hue is the first signal that comes to mind for a method. The
library's answer is the system's fill vocabulary, not a colour: a hue is
the one signal that fails in greyscale, so the five methods are five of
the SAME marks the library already uses elsewhere.

- `src/styles/components.css` — `.cm-method` and its five variants.
  GET is the outline (a `var(--line)` border at rest), POST is the
  filled mark (`var(--ink)` on `var(--bg)`), PUT is the raised step
  (`var(--surface-raised)`), PATCH is the dashed border (the chip's
  "set" signal), DELETE is the underlined mark at full ink (the
  destructive pair `cm-status-code--err` already owns: `--err` is
  `color: var(--ink)` under the line, so DELETE is the same pair). Mono, uppercase, floored at
  `--min-font`. Inline mark, not a target, so it carries no tap floor -
  the same exemption `cm-chip` documents.
- `src/pages/[...family].astro` — the method section in the showcase,
  demonstrating all five in both contexts a docs page uses: the rail
  row (badge beside a path) and the endpoint title. The section sits in
  the `surfaces` group; `SECTION_ORDER` and the rail group sizes are the
  two ledgers that must stay in step, and both carry it.
- `tests/run.mjs` — contract checks on the base rule's token
  vocabulary (mono, uppercase, line border, ink-dim rest, the
  `--min-font` floor, and no raw colour), on each variant's fill
  (`POST` on `--ink` with `--bg` text, `PUT` on `--surface-raised`,
  `PATCH` dashed, `DELETE` underlined at full ink - the WebKit probe
  caught that the first cut left DELETE inheriting the resting
  `ink-dim`, which is neither the rest mark nor the destructive one), and on the showcase
  demonstrating all five beside a path. The raw-colour scan runs FIRST
  on purpose: the value assertions each name a `var()`, so a raw grey
  would fail them with their own messages and the discipline scan would
  never be the assertion to fire.
- `tests/mutate-method.mjs` — the eleven-mutant sweep with a pre-flight
  that every pattern matches exactly once before anything is written.
  Two patterns that looked unique were not: the `POST` ink triple also
  matches `.cm-btn--primary`, and the `PUT` raised triple also matches
  a sibling rule, so both carry the selector in the pattern. All eleven
  are caught, none is a no-op.

## Unreleased - relative time: the `data-cm-ago` clock

The post head has carried "3m ago" since day one, and every consumer
re-implements the same formatter, the same 30-second refresh, and the
same full-date-on-title affordance. The library now owns it: a
`<time data-cm-ago>` with a parseable `datetime` binds at init, paints
a relative label, and ages on one shared clock.

- `src/js/cli-mono.js` — `cmAgoText` (the formatter: sub-minute seconds,
  then m/h/d/w on a 2x-multiple ramp, with the week unit the naive ramp
  skips), `cmAgoShort` (the full date for `title`, `year: 'numeric'`
  so every locale carries it), and `cmInitAgo`. The clock is one
  module-level variable with a `setAgoNow` swap, so a test pins "now"
  and the runtime and the interval share the same reading. One
  module-level `setInterval` for the whole page, armed once and guarded
  so a re-init never arms a second one - N posts is not N timers. A
  hand-written date with no parseable `datetime` is left alone, not
  clobbered; a future `datetime` reads an absolute date, not "in an
  hour".
- `src/pages/[...family].astro` — the relative-time section in the
  showcase: a seven-row specimen from "45s ago" to "3w ago" plus the
  future branch.
- `tests/run.mjs` — contract checks that bind two times against an
  injected clock and assert the full ramp, the re-paint on refresh, and
  the title. The title's fingerprint is a 4-digit YEAR, not "carries a
  digit": the relative form "5m ago" contains a digit, so a title that
  copies the visible text survives a `/\d/` check and answers neither
  question.
- `tests/mutate-ago.mjs` — the nine-mutant sweep: sub-minute floor,
  week unit, future guard, title-vs-visible, hard-coded clock, timer
  guard, one-shot interval, init wiring, specimen.
- `tests/measure-ago-webkit.py` — the WebKit probe at 320/390/860/1280:
  every row bound with a title, the clock live, and the paint following
  the shared clock (swap it back 40 days and the bound label goes
  absolute - the only reading a minifier cannot fake).

## Unreleased - choice family: the `cm-radio` row and its group

`cm-check` answers "include this" (any number), `cm-switch` answers "this
behaviour is on or off" (one state). A radio answers "pick exactly one of
N" - the third shape the choice family was missing, and the one shadcn
control (`radio-group`) the library had no counterpart for. The circle is
drawn by the base layer on the bare `input[type='radio']` exactly the way
`cm-check` draws its box, so the control is correct with no class at all;
the row owns the optical line and the tap floor, and the group is the
fieldset + legend wrapper.

- `src/styles/components.css` — `.cm-radio` (flex row, `min-height:
  var(--tap)`, `align-items: center`, `gap: var(--space-2)`) and
  `.cm-radio > input[type='radio'] { align-self: center }`, so the 17px
  disc sits on the text's optical line instead of floating above it - the
  same alignment `cm-check` needs for its box. `.cm-radio:hover` lightens
  the LABEL, not the circle: the affordance belongs on the part a person
  aims at. `.cm-radio__group` is a borderless fieldset that resets the
  default margin/padding/border, pins `min-width: 0` (the fieldset
  `min-inline-size: min-content` trap `cm-quiz__item` measured, where
  `min-inline-size: 0` does not override it in WebKit the way `min-width:
  0` does) and lays the rows out on a `var(--space-1)` grid. The `> legend`
  is `display: block` at ink weight: what WebKit reports and what it lays
  out with are not the same thing for a caption.
- `src/pages/[...family].astro` — the radio group beside the check row in
  the selection section: a `cm-radio__group` fieldset with a "deployment
  target" legend and three `cm-radio` options sharing one name.
- `tests/run.mjs` — three contract checks: the row is the tap target
  (floor + pointer + optical centre), the group is a fieldset that
  survives an over-long caption (min-width + reset + grid + label-weight
  legend), and the group is demonstrated in the showcase.
- `tests/mutate-radio.mjs` — the mutation sweep that proves each of those
  checks can fail.

Keyboard navigation is the platform's, not the library's: native radios
sharing a `name` already move selection with the arrow keys and announce
the group to assistive tech, so the component gives the rows a consistent
surface and the caption a home rather than re-implementing the behaviour.

## Unreleased - reading progress: the `cm-readbar` line

`cm-progress` fills a bar a page drops into its content. `cm-readbar`
is its fixed sibling: the same fill, a line pinned to the top of the
viewport, so it is the one element that stays put while a long article
scrolls. The runtime drives it from the document scroller only - there
is no per-bar selector to resolve - and the consumer writes the bar
once in its layout.

- `src/styles/tokens.css` — `--z-readbar` (120) in the z-index scale:
  above `--z-header` (100), under `--z-popover` (150) and `--z-toast`
  (200).
- `src/styles/components.css` — `.cm-readbar` (fixed, logical insets,
  `pointer-events: none`, `--space-1` thick) and `.cm-readbar__fill`,
  `.cm-readbar__fill`, which scales with
    `scaleX(calc(var(--cm-readbar, 0%) / 100%))` - a transform the runtime
    drives, never a width, so the fill rides the compositor and shares
    the progress bar's reduced-motion guard. The denominator is a
    percent, not a bare number: shipped as `/ 100`, WebKit kept the
    percent from calc() and converted it a second time inside
    scaleX(), rendering 50% as scaleX(0.005) - a sliver 1/100th of the
    read, while every runtime write on the same page looked right.
  `.cm-readbar--spec` is static: the modifier the runtime never sets,
  which freezes a bar at its authored value for a specimen. `.cm-readbar`
  joins the print hide list beside `[data-cm-progress]` - a fixed
  element would otherwise repeat on every printed page.
- `src/js/cli-mono.js` — `cmInitReadbars(root)` binds
  `.cm-readbar:not(.cm-readbar--spec)` (a frozen specimen keeps its
  authored value, or the bind would overwrite its 50% with the
  document's 0%) and exposes `initReadbars` on the handle. Every write
  is paired: `--cm-readbar` and `aria-valuenow` always read the same
  number, so the eye and assistive tech read one value. A page that
  cannot scroll reads 0, not the 100 the in-content bar uses for a
  source that holds everything on screen. The late-markup observer
  arms on `.cm-readbar` as well.
- `src/pages/[...family].astro` — the live bar at the top of the
  showcase page (the one that fills as you read it) and a static
  `cm-readbar--spec` specimen at 50/50 in the surface section.
- `tests/measure-print-webkit.py` — `.cm-readbar` in the print chrome
  list.

Mutation-proven: the sweep kills the clamp, the fixed position, the
z-index, the pointer transparency, the transform fill, the paint-on
bind, the scroll and resize wiring, the double-bind, the print hide,
the reduced-motion silence, the showcase bar and specimen, the specimen
pair split, and the frozen-specifier bind. The sweep also caught the
denominator: a `/ 100` shipped broken (WebKit double-division, 50%
rendered as scaleX(0.005)) and the guard that could not see it, since
its source regex stopped at `var(--cm-readbar`. The fix pins the
denominator to `100%`, and the sweep gains a mutant for the exact
shape that shipped broken.

## Unreleased - oem-portfolio: the <Project> adoption lands

The entry below built the wrapper over two hand-typed copies: the
showcase's and oem-portfolio's projects index. The showcase converted;
the consumer kept typing its card by hand, the second implementation
the wrapper exists to delete. It is gone, in oem-portfolio `33c43b6`:
the vendored layers re-vendored from this library's `29bb084`
(`git archive` + `install.sh --astro --public`: components.css +20,
tokens.css +3/-3, the two runtime files were already in sync with
`29bb084`, and the five wrappers that copy predated — Field,
Kv, Project, Search, State — now in its `src/astro/`), and
`projects/index.astro` renders both branches from `<Project>`: a
filled project as `href/name/period/blurb/note/stack` props, a
reserved slot as `<Project pending>` — the aria-hidden `<div>`, not an
`<a>`, with the blurb a string prop so the generated `::before` dash
can never double.

The same commit fixed the consumer's WebKit gate, whose project
selectors still carried the pre-adoption `.project` names: one check
failed on correct CSS (expected 12, measured 0) and four others passed
vacuously — a guard that cannot see the thing it guards is not a
guard. All five now measure `.cm-project` / `a.cm-project` /
`.cm-project--pending`, and a new `tests/verify-project-adoption.py`
measures the wrapper's contract on the rendered page in WebKit at
390x844 and 1440x900 in both themes (48 checks: 12 aria-hidden divs,
zero anchors, zero focus stops, em-dash names, `slot 01..12` blurbs in
order, the generated dash, dashed border, tier colours resolving to
`--ink-faint` / `--ink-dim`, zero horizontal overflow, single column
at 390, and the served runtime byte-identical to the vendored copy).

Mutation: flipping the vendored pending card to `<a href="#">` fails
both gates — "no reserved slot is a link" (12 anchors) and "a
reserved slot is not a focus stop" (12 focusable) in `verify-webkit.py`,
plus the div and anchor checks across all four viewport/theme
combinations in the new harness. Restored byte-identical to the
library export, re-measured green. `check-design-sync.sh` reports
oem-portfolio in sync against `29bb084`.

## Unreleased - <Project> Astro wrapper: the project card, as a component

The cards section of the showcase (and two pages in oem-portfolio) hand
type the `.cm-project` card: a link with a name/period head, a blurb, a
note, and a tag row. `src/astro/Project.astro` owns that markup so the
things a hand-typed copy drifts on are written down once:

- the blurb is a STRING PROP, not a slot. The em dash is painted by
  `.cm-project__blurb::before`, so the element's own text must not lead
  with one; a string prop keeps the blurb a bare sentence.
- the stack is an ARRAY PROP of tag strings, rendered as `.cm-tag`
  spans, and the row only renders when there is at least one. It is
  the `margin-top: auto` element that pins it to the card's bottom
  inside a stretched `<li>`.
- `pending` renders a different element, not a modifier on the link:
  a `<div class="cm-project cm-project--pending" aria-hidden="true">`
  with no hover, no tab stop, and a dashed border. It is the reserved
  slot, and it must never be an `<a>`.
- `note` renders the `.cm-project__note` line (the "private" tier) only
  when given; the card does not emit an empty note span.

The showcase's cards section now imports `<Project>` for all four cards
(the full card with a note, a card without one, the short card, and the
reserved slot). MEASURED in WebKit (390 mobile, 1440 fine): the wrapper
renders 3 links + 1 `aria-hidden` pending div; the two same-row cards
share one stack bottom (38976.66px at 1440), i.e. `margin-top: auto`
is doing the pinning; the blurb text does not double the CSS dash; and
`overflowX` is 0. `tests/mutate-project.mjs`: 8 mutations, 8 caught,
0 missed, 0 no-op (the `div->a` pending mutant fires "must not be a
link" before the aria-hidden assert, so the two pending asserts are
ordered so each mutation reports the message it should).

## Unreleased - <State> Astro wrapper: the empty state, as a component

The previous cycle made the documented `cm-state__text` one-liner a
real rule; this cycle makes the skeleton a component. The empty state
is the most-repeated hand-typed pattern the audit can find in the
fleet: 11 consumer files in arr-unified, 1 in oem-cdn, and the
showcase's own states section carried three of them by hand.
`src/astro/State.astro` owns the parts a hand-typed copy loses:

- the mark's `aria-hidden` (without it a reader hears "circle slash"
  before the sentence that says what is empty);
- the title / body / text tiers as three distinct props on the
  documented classes;
- the one-liner as a STRING PROP: `{text}` is escaped by Astro, which
  is the only structural reason a live `<a>` can never land inside it,
  where it would resolve to `--ink-dim` at 1.24:1 against the faint
  text - invisible in both themes;
- the actions row, gated on `Astro.slots.has('actions')`, so a state
  with no way out does not emit an empty `__actions` div claiming its
  margin. The row is also where the tap floor lives: on a coarse
  pointer `.cm-state__actions .cm-btn` takes `min-height: var(--tap)`
  even when the author wrote `.cm-btn--sm`.

The states section demonstrates all three wrapper shapes (one-liner,
no-mark, body + actions) beside the hand-typed twins. MEASURED in
WebKit (375/390 mobile + touch, 1440 fine, both themes): the wrapper's
full specimen and the hand-typed twin read the same width (310px at
390, 295px at 375), the same title tier, and the same floor - the
`--sm` button in the actions row computes `min-height 44px` and paints
44px under the coarse pointer, and back to a 0 floor / 28px box under
fine; the no-mark pair sits at the same left edge on the faint tier;
4 of the 6 states carry no actions row at all (the slot gate); the
section does not grow sideways. The harness asserts the page PROVES
the pointer it claims before the floor half is checked - a context
that silently keeps pointer: fine would let the mutant through.
`measure-state-text-webkit.py` re-derived its fixture count 2 -> 4
one-liners, and its per-specimen tier assertions now apply to the
wrapper's output as well.

Tests: the wrapper source checks anchor on the markup form (the
`class:list` array, the exact `{text}` rendering, the slot gate), not
the bare class name the doc comment carries. 7/7 mutants killed by
`tests/mutate-state.mjs`, 0 no-ops: the deleted `cm-state__text`
rule, the tier climb to `--ink-dim`, the zeroed tap floor, the mark
without its flag, the `class:list` degraded to a bare class, the
one-liner turned into a slot a link can hide in, and the actions
specimen losing its button.

That run also surfaced a dead harness in the cycle before it:
`mutate-kv.mjs` pointed its showcase mutations at `src/pages/index.astro`,
which no longer exists (the page is `[...family].astro`), so its two
showcase mutants had been no-ops, and the second's deletion pattern
had additionally gone stale on the h4's retired `cm-kicker--plain`
class. Both fixed and re-proven: the full kv sweep now runs 8/8
caught, 0 missed, 0 no-op.

## Unreleased - arr-unified: the deferred empty-state closure lands

The states entry below left a consumer-side fix queued ("next cycle:
re-vendor arr-unified and rename its 17 usages"). It is done, in
arr-unified `6457bd5`: the vendored layers re-vendored from this
library's HEAD (components.css +77 adds `.cm-state__text`, tokens.css
+6/-3; base.css and both runtime files were already in sync) and the
17 `cm-state__hint` usages across 9 pages renamed to `cm-state__text` -
the documented class the rule now sits on.

MEASURED in WebKit at 390x844 and 1280x900 on arr-unified's built dist
(dark theme): `.cm-state__text` resolves to `color rgb(139,139,139)`
== `--ink-faint` and `max-width 34ch` (285px phone / 326px desktop),
auto-centred; the old `.cm-state__hint` control resolves to
`rgb(232,232,232)` (inherits `--ink`) with `max-width none` - the
pre-fix bare `<p>` at the bright tier. Six real `cm-state__text`
empty states render on the loaded route, zero `cm-state__hint` remain
in the live DOM; the dist JS bundle carries 17 `cm-state__text`, 0
`cm-state__hint`. `check-design-sync.sh` reports arr-unified in sync;
its `tsc` + `vite` build is green.

## Unreleased - <Kv> Astro wrapper

**`.cm-kv` now ships as `src/astro/Kv.astro`**, the Astro component
wrapping the key/value list so consumers stop hand-writing the `<dl>`
skeleton and the per-row pair wrapper - the structure that breaks the
two-column grid the moment a row needs a control of its own. Three oem
consumers carried it by hand and drifted: oem-portfolio's certs and
project pages, sullen.sh's glossary, oem-cdn's usage readout. Props:
`entries` (an array of `{ term, value, href? }`), `flush` (the
`--flush` modifier that drops the block's own margin for a panel
context) and `link` (the `--link` modifier where the whole row is the
anchor). The wrapper owns the pair structure (the `display: contents`
`<div>` that keeps the term/value cells from collapsing into stacked
blocks), both modifiers, and the value link, so a consumer passes rows
as data instead of re-typing the tags.

MEASURED in WebKit at 375/390/402 and 1440: all three specimens render
(base, flush, link) beside the hand-written shapes they replace. The
pair wrapper computes `display: contents`, so the two-column grid is
intact - the value column sits 132px right of the term at 1440 and the
pair stacks to one column (gap 0) at every phone width, exactly as the
hand-written list does. The base specimen renders 3 pairs / 3 dt / 3 dd
with one value link; the flush specimen 2 pairs, 0 links,
`margin-block: 0`; the link specimen 3 whole-row anchors, each a
two-column grid at its own level (value 128px right of the term at
1440) with a 44px `min-height` tap floor. The link specimen is
byte-for-byte the same geometry as the hand-written one it replaces:
same 8px `scrollWidth` overshoot from the row's negative-margin hover
pad, same anchor height (76px stacked at 390, 44px at 1440), same left
edge. The wrapper base reads `margin-bottom: 0` in the showcase only
because it is a direct child of the padded section, which carries
`.cm-section--pad > * { margin-block: 0 }`; in a prose context it keeps
the base rule's `1.4em`, as the hand-written list does.
`tests/run.mjs` carries a structural check (wrapper class, both
modifiers, the `entries.map`, the term and value-link markup, and the
three showcase specimens), and a mutation pass kills 5/5 mutants -
drop the flush modifier, drop the link modifier, hardcode the value
href, drop the term interpolation, drop the `entries.map` - each on the
assertion that owns it.

## Unreleased - states: the documented `__text` one-liner becomes real

**`.cm-state__text` is now a rule, not a name.** The README's States
section - the library's own contract for every async surface - has
shipped its empty-state example on `cm-state__text` since the family
landed, and the rule behind the name was never written. A consumer that
copied the example rendered a bare `<p>` on UA margins; one live app hit
the same gap and drifted on its own `cm-state__hint` (17 uses across 9
pages in arr-unified, all unstyled). The documented name is the
contract, so the rule lands on it, and the drift was a consumer-side fix - closed in arr-unified `6457bd5`
(see the arr-unified entry at the top of this file).

The one-liner sits one tier fainter than the longer `__body` paragraph
under the mark: title `--ink`, body `--ink-dim`, text `--ink-faint`,
each at the narrow measure. A state carrying both then reads
title -> body -> hint instead of three same-weight lines, and the faint
tier clears AA against the panel in both themes (MEASURED: `#8b8b8b`
on `#111111` = 5.54:1 dark, `#6d6d6d` on `#f5f5f5` = 4.75:1 light).

The showcase now demonstrates the documented shape twice: the README
example verbatim (mark + title + `__text`) and the no-mark shape an
app's queue pages take (title + `__text`). The tier ladder is proven
by a body specimen beside them. A link inside a hint line is recorded
as NOT safe yet: bare `a` resolves to `--ink-dim`, which sits 1.24:1
(dark) / 1.71:1 (light) against the faint text - invisible in both
themes. The rule's comment says so, and the specimens stay link-free.

Contract: `tests/run.mjs` gains 'the documented empty-state one-liner
is a real class' - the rule resolves to the `--ink-faint` token and the
narrow measure (the token, not the property, so a wrong tier is a
`max-height: none` shape), every `cm-state*` class the README's fenced
example names needs a rule, and the page demonstrates the verbatim
mark -> title -> text shape, not just a class token somewhere in the
section. The demonstration list gains `cm-state__text`.
`scripts/mutate-state-text.mjs` kills 5/5, each on the assertion that
owns it: rule deleted, tier flipped to `--ink-dim`, measure dropped,
specimen class removed, and the README renaming the class (the contract
pointing at a ghost). `tests/measure-state-text-webkit.py` reads the
painted page at 375/390/1440 in both themes - colour, measure,
centreing, the `--space-2` rhythm, zero sideways overflow - and its
failure path was shown on a tier-flipped build before the restore.
MEASURED in WebKit: the faint tier reads `rgb(139,139,139)` dark and
`rgb(109,109,109)` light (the token, not a hex in the probe), the
34ch measure resolves to 285.7px at phone width and 326.5px at
desktop, the title->text gap is exactly `--space-2` (8px), and
`#states` overflows by 0 at every width.

## Unreleased - <Field> Astro wrapper

**`.cm-field` now ships as `src/astro/Field.astro`**, the Astro component
wrapping the labeled form field so consumers stop hand-writing the
label/control/help/error skeleton and silently dropping the `hidden` from
the error slot - a field that renders its error by default paints a bare
"!" into a value that is fine. Props: `label` (required), `for` (the id
the label points at - the only wiring the wrapper does), `required`
(draws the faint `*`), `help` (the faint line) and `error` (emitted with
the `hidden` attribute; `data-cm-validate` or the consumer's own code
un-hides it). The control is a SLOT, not a prop: a field wraps an
`<input>`, a `<select>` or a `<textarea>`, and the library styles all of
them as element defaults in base.css, so the wrapper must not pick the
element for the consumer. The checkbox/radio shape (fieldset + legend,
where the label IS the tap target) is a different shape and stays raw
markup. MEASURED in WebKit at 375/390/402 and 1440: all four specimen
fields render (input, select, url input, textarea), clicking the "handle"
label focuses `#wf-name` at every width, the error ships
`display: none` / 0px and un-hiding it paints the generated `!` (22.09px
line), the label resolves to `--ink-dim` and the help line to
`--ink-faint`, the control holds 44px (the tap floor) at all four widths,
and `#forms` scrollWidth == clientWidth everywhere - the row's grid
collapses to one column at 375/390/402 and sits two at 1440, as
documented. `scripts/mutate-field.mjs` kills 6/6 mutants, each on the
assertion that owns it.

In the same pass the six earlier wrapper checks (avatar, kbd, progress,
dialog, tabs, search) had their class regexes re-anchored from a bare
`cm-x` match to a `class="cm-x"` match: a wrapper's own doc comment names
the classes in prose, so the bare match stayed green when the markup lost
the class. The Field check anchors the same way, and its required-marker
assertion reads the markup position, proven against the doc-comment
survivor.

## Unreleased - <Search> Astro wrapper

**`.cm-search` now ships as `src/astro/Search.astro`**, the Astro component
wrapping the filter field so consumers stop hand-writing the four-element
skeleton (icon span, svg, input, clear button) and silently breaking the
left-gutter arithmetic the input's `padding-inline-start` derives from the
glyph's own width. Props: `placeholder` (default 'search…'), `value`
(when set, the clear button is mounted), `wide` (100% of the row instead of
its min-width), `id`, `clearLabel` (default 'clear search') and
`autocomplete` (default 'off'). The clear button is CONDITIONAL on a value:
a field with no value mounts nothing to be pressed, which is the contract
the runtime's delegated `.cm-search__clear` listener expects. The icon is
the library's own four-line svg, so swapping it for a lucide glyph (a
replaced element at its default 24px) cannot move the placeholder under the
magnifier. MEASURED in WebKit at 375/390/402: three fields rendered, the
wide one at 293/308/320px, the find-bar one at 122/137/149px, and
`documentElement.scrollWidth == innerWidth` at all three — no overflow.

## Unreleased - <Back> Astro wrapper

**`.cm-back` now ships as `src/astro/Back.astro`**, the Astro component
wrapping the "back" link above a detail page so consumers stop
hand-writing the `<a class="cm-back">` skeleton and losing the tap floor.
Props: `href` (destination), `label` (visible text, ignored when the
default slot is provided), and `arrow` (glyph, default '←'). The
component renders a real `<a class="cm-back">` with an
`aria-hidden` arrow span, so the library owns the tap floor (44px on a
coarse pointer) and the arrow slide on hover/focus. MEASURED in WebKit:
27.19px tall at 1440px (pointer: fine) and 44px at 390px (pointer:
coarse) — the floor had never actually existed in the sheet until this
cycle, despite the comment claiming it did.

## Unreleased - <Tabs> Astro wrapper

**`.cm-tabs` now ships as `src/astro/Tabs.astro`**, the Astro component
wrapping the tabbed panel so consumers stop hand-writing the id/aria-controls/
aria-labelledby wiring and the roving-tabindex initial state. Props: `tabs`
(array of labels or `{ label, disabled }` objects), `orientation`
('horizontal' | 'vertical'), and `ariaLabel`. Panel content arrives through
named slots `panel-0`, `panel-1`, ... in the same order as the tabs. The
runtime owns the ARIA behaviour (roving tabindex, arrow/Home/End, panel
show/hide); the wrapper emits the contract both the CSS and the runtime
expect. The first tab and panel are selected at render; the runtime
re-normalises on bind, so a markup mismatch cannot ship a silent ARIA lie.

## Unreleased - <Pager> Astro wrapper

**`.cm-pager` now ships as `src/astro/Pager.astro`**, the Astro component
wrapping the pagination nav so consumers stop hand-writing the link list,
the current-page marker and the unreachable-edge spans. Props: `current`
(1-based, default 1), `total` (pages), `href` (a URL template containing
`{page}`, default `?page={page}`), and `ariaLabel`. The component writes
the contract the CSS expects: real anchors for every reachable page, a
`cm-pager__link--off` span with `aria-disabled="true"` for an unreachable
edge (so the box never widens when state switches), `aria-current="page"`
on the current page, and an ellipsis `cm-pager__gap` where the window
collapses. First and last pages are always shown.

## ## Unreleased - <Progress> Astro wrapper

**`.cm-progress` now ships as `src/astro/Progress.astro`**, the Astro
component wrapping the linear bar so consumers stop hand-writing the
`--cm-progress` knob and the `aria` pair. Props: `value` (default 0),
`max` (default 100), `label` (the accessible name), and `scroll` (false, or
`true` for page scroll, or a selector string for that element's own scroll
box). The component writes the pair the CSS contract demands —
`--cm-progress` and `aria-valuenow` in lockstep — and when `scroll` is set
it hands the bar to the runtime's `[data-cm-progress]` driver, which owns
the same pair and clamps to 0–100 under rubber-band.

The bar itself is unchanged: a full-width track, a 100%-wide fill
translated by `calc(var(--cm-progress) - 100%)`, so the transition is on
the compositor and the track is always measurable. This is the wrapper for
a component that already existed in the library and was already driven by
the runtime — it had no Astro surface, so no consumer could reach it
without hand-writing the markup.

## Unreleased - <Kbd> Astro wrapper

**`.cm-kbd` now ships as `src/astro/Kbd.astro`**, the Astro component wrapping the keyboard key so consumers stop hand-writing the `<kbd>` markup. Props: `key` (a single key label) or `keys` (a chord: array or space-separated string). A chord renders as a `cm-kbd-group` of individual `<kbd>` elements joined by a readable '+'; a single key renders as one `<kbd>`. The glyph/label stays in the markup, never in CSS, so the chord reads as keys plus a joiner.

## Unreleased - batch 46: <Chip> Astro wrapper

**`.cm-chip` now ships as `src/astro/Chip.astro`**, the Astro component wrapping the status label so consumers stop hand-writing the variant classes. Props: `variant` (ok/warn/err/set), `action` (interactive control with the tap floor), plus a slot for the label text. The glyph stays generated content, never an aria-hidden span.

## Unreleased - batch 45: the video frame, `.cm-video`

**`.cm-video`** is the sibling of `.cm-audio`: identity on top, the platform's
own `<video controls>` below, and an empty state that keeps the frame while
there is no clip yet. A generated clip is a record — identity first, then the
one thing you do with it — so the frame follows the meter's layout: a pinned
identity row (`__name`, `__meta`) over the element. The element stays **bare
inside**, for the same reason the audio frame is bare: the base layer's
`video:not([class])` default is what frames markup a renderer emits, and a
classed element would trip that default out of the component's own markup.
No hand-rolled player — the system's rule is platform-first.

The empty state keeps the frame while there is no clip (a render still
running, or one that failed): swap the `<video>` for `div.cm-video__empty`
with a `.cm-spinner` and the copy. The box does not collapse, so the page
does not jump the moment the clip lands.

## Unreleased - batch 44: <Alert> Astro wrapper

**`.cm-alert` now ships as `src/astro/Alert.astro`**, the Astro component wrapping the status-bearing banner so consumers stop hand-writing the mark + body. Props: `variant` (ok/warn/err/info/loading), `title`, `text`, `role` (defaults to alert for err, status otherwise), plus a slot for extra body content.

## Unreleased - batch 43: the drop target, and a map of decomp-sh

**`.cm-dropzone`** is a new component: the surface you drop a file ONTO.
The library had `.cm-attach` - a file that is already chosen - and no empty
target that chooses one, so every consumer that wanted one hand-rolled a
different box. It is a state machine, not a box, and the library now owns
all of it: `idle`, `over`, `picked`, `busy`, `err`.

Three decisions, each one a thing the naive version gets wrong:

1. **The frame is DASHED at rest and SOLID while a drag is over it.** That
   is the entire affordance: a solid box reads as a container you cannot
   drop into, so the resting state has to look unfinished and the over
   state has to look ready.
2. **Every state keeps the frame.** `picked`, `busy` and `err` change the
   mark and the copy, never the box, so the page does not jump under the
   pointer when a drop starts or fails.
3. **The error edge is INK, not a hue** (`border-color: var(--ink)` plus a
   glyph in the mark), because this system carries severity by shape and
   weight, and greyscale print has to read it too.

It is a **control**, not a `div`: a keyboard user cannot drag, so the zone
takes `tabindex="0"` and `role="button"`, and the consumer answers Enter
and Space. The library styles the focus ring; the consumer owns the keys.

MEASURED in WebKit (Safari 26.6, Playwright 1.63.0 / webkit 2359) at 320 /
375 / 390 / 402 / 768 / 1280: the zone measures 240-820px wide and
262-345px tall at every width, the document never scrolls sideways, and
`--over` computes a different border from the resting state.
`tests/measure-dropzone-webkit.py` asserts all of that, so a geometry
change fails a check instead of shipping.

`.cm-mono` came with it: an address or a symbol set in running text wants
the mono face and NOTHING ELSE. The code span (`.cm-inline-code`) draws a
box, which is right for a real code sample and wrong for a bare address -
a box reads as something you can click.

**Also: `docs/decomp-parity.md`** is a measured map of every UI element in
decomp-sh, and the audit that produced it. The inventory is 285 classes
(the union of what `index.html` and `app.js` emit and every selector
`app.css` defines), bucketed into the 15 regions the app's own stylesheet
defines them under. The result is NOT a gap list: 283 of the 285 already
had a component, and the work was deciding WHICH one while refusing the
tempting wrong answer - `.mono` is not `.cm-inline-code`, `.legend` is
not a new `.cm-legend` (the series colours belong to the chart, so it is
`.cm-chart__legend`), and `.danger-zone` is not a red box. The two
components the audit required are the two above.

Every inventoried class is then re-verified against the app itself: it
must be an EXACT selector in `app.css` or a LITERAL class in the markup.
That check earned its place immediately - it caught `online`, a JS
*variable* used as `${online ? "on" : ""}`, which the first extraction
counted as a class. The class it produces is `on`, which is inventoried on
its own. (The other four first-pass false positives - `false`, `n`,
`theme`, `toolFilter` - are template artefacts, and `asm`, `board` and
`btn` turned out to be REAL classes that a substring scan would have
wrongly dismissed: `<pre class="code asm">`, `<ol class="mini-list board">`,
`<a class="ghost btn">`.)

**The sweep found four check defects, which is the point of running it:**

1. The chat-family and attachment/quiz guards read RAW CSS, so a class
   named in PROSE satisfied them - a comment mentioning `.cm-attach` made
   a later rule look like it drew a radius. Every other check in the suite
   strips comments first; these three did not. Fixed in the guards, not in
   the prose, because the prose was right.
2. The variant check required `.cm-dropzone--over` to be a rule of its
   OWN. It is declared alongside a `data-over` twin, so the selector that
   opens the block is the LAST one in the list and a `sel {` lookup
   reported a missing state that was really a present one. The lookup now
   walks every block's selector LIST.
3. The reachability check requires every class to RENDER, so the new
   components needed a real specimen section - `#dropzone`, registered in
   `SECTION_ORDER` and in the `composed` family.
4. The new "is this a REAL class" check split on `buf.split()` - which
   splits on a COMMA, not whitespace. So the whole class attribute came
   back as one "class name" containing spaces, every one of them matched
   nothing, and four REAL classes were reported as invented. `split(/\s+/)`
   is the actual intent.

4 new checks (776 total). `docs/decomp-parity.json` is the machine-
readable map, and a check holds it honest in both directions: every target
must resolve to a RULE in the real stylesheet (comments stripped, so a
deleted rule cannot leave the doc looking correct), the inventory and
the mapping must be the same SET, so a decomp-sh class added or dropped
cannot pass unnoticed, and every inventoried class must be a REAL class
in decomp-sh - an exact selector in its `app.css` or a literal class in
its markup.

`tests/mutate-decomp-parity.py` proves all four can fail: 5 mutants, each
one broken in the way it claims to protect, each one killed. Mutant 4
existed because the harness's own edit was a STRING replace that did not
match the manifest's actual formatting - so the mutation silently did
not apply and the guard was never exercised. A harness that cannot apply
its own mutant proves nothing, so the edit is now STRUCTURAL (the JSON is
parsed, changed and re-serialised) and the harness ASSERTS that its
mutation changed the file. The harness also rebuilds the page before each
suite run, because the suite reads `dist/` - without the rebuild a CSS
mutation is invisible to the check that is supposed to catch it.

## Unreleased - batch 42: print, the fourth render mode

The library owned three layers and two themes, and had **no print rules at
all** - `grep -rn '@media print'` returned nothing across the library and all
thirteen consumer trees. Every oem site is a page someone saves as PDF: a
blog article, a portfolio, a link hub. MEASURED in WebKit on the showcase
under `emulate_media(media='print')` before this batch:

- dark's `--ink` resolved **#e8e8e8**, which is **1.23:1** against paper -
  the page printed blank, because browsers print with backgrounds OFF;
- **twelve chrome selectors measured rendered on paper** - header, burger,
  toast region, scroll fade, reading-progress bar, pager, search field, copy
  button, terminal controls, revert countdown and drawer (the keyboard map was
  not present; the scrim and the bell were added to the hide list on reading
  the CSS, not by this measurement), plus the table toolbar, which STAYS on
  purpose: a filter chip describes the data, it is not chrome;
- `.cm-scrollarea` held 747px of content in a 222px box, so **525px - 70% of
  the table - never reached the page**;
- a bare `.cm-codebar > pre` never wraps, so a line wider than the page lost
  its tail;
- no link printed its destination, no row was protected from a page edge,
  and a prose heading could be left alone at the foot of a page.

Four decisions, each pinned by a source check AND measured in the engine:

1. **Paper is light.** `@media print` in tokens.css resolves the ink family
   to the LIGHT palette, value for value, so there is one ink-on-light ramp
   rather than a third set of greys. The selector list repeats the theme
   blocks' specificity (`:root[data-theme='dark']`,
   `:root[data-theme='light']`) because `:root` alone is (0,1,0) and loses in
   either load order.
2. **What scrolls prints whole.** Eight scroll containers are unclipped on
   both axes (`max-height: none` AND `overflow: visible` - either alone
   leaves the box cutting or scrolling), and both `pre` forms wrap.
   Measured at A4, the unclipping does not widen the page (806px before and
   after; the 12px is a table's own min-content width).
3. **Chrome does not print**, and the `!important` on the hide list is
   load-bearing: `.cm-js .cm-nav-toggle` is (0,2,0) and would otherwise keep
   the burger on paper. The ARMED revert banner is hidden - a printed
   "revert in 10s" is a lie - while the resolved notice still prints.
4. **The fill, the break and the destination.** `print-color-adjust: exact`
   (+ its `-webkit-` twin) on the four blocks measured inverted; `break-inside:
   avoid` on rows/cards/code/term/table rows and `break-after: avoid` on prose
   headings; `.cm-prose a[href^="http"]::after` prints the URL, absolute
   http(s) only, so `/blog` and `#top` are never printed as addresses.
   `@page { margin: 14mm 12mm }` gives the printer its gutter in millimetres -
   a page context has no element, so `var()` cannot reach it.

No new classes: this is a mode, not a component, and the demoed-class
reachability list is unchanged. 12 new checks (772 total), and
`tests/mutate-print.py` mutates each half - the two-half rules (unclip vs
wrap, palette vs specificity, hide list vs `!important`) are mutated
separately because either half alone passes a presence-shaped test.

**The sweep found a check defect, which is the point of running it:** the
`@page` check asserted `/margin:\s*[^;]+;/`, so `margin: 0` satisfied it and
the mutant SURVIVED. The check now asserts a NON-ZERO length with a print
unit - the `max-height: none` shape one layer down, a presence test wearing
a measurement's clothes. Re-run after the fix: 11 mutants, 11 killed, 0
survived. `tests/measure-print-webkit.py` is the other half: it drives the
real page at an A4 page box, asserts the palette against the light theme
live, and reads the twelve chrome elements, the eight scroll containers and
a relative/absolute/in-page link fixture.

## Unreleased - batch 41: the keyboard layer, and a map derived from it

**Fixed after the first landing:** `cmKeyFire` was reachable only from the
keydown handler, so the specimen's own `? map` and `/ focus` buttons were
controls that LOOKED live and did nothing when clicked. MEASURED at 1280 in
WebKit: clicking the help trigger created no dialog at all — the keyboard map
was unreachable on every touch device, which is the device class these pages
are read on. An ACTION-bearing binding is now also bound to `click` (help,
`data-cm-key-focus`, `data-cm-key-href`); a bare chord-only binding keeps its
native click, and the handler calls `cmKeyFire` rather than `el.click()`, so
it cannot recurse. Proven by a driven check plus two mutants (a pass that
binds nothing, and a tap that re-clicks the element) and by two new WebKit
checks at 390: the tap opens the map and moves focus exactly like the chord.

The library shipped exactly ONE chord (Ctrl/Cmd-K for the palette) and every
consumer hand-rolled the rest — `/` to focus search, `j`/`k` to walk rows,
`g`-then-`h` to jump between areas. `docs/plans/PLAN-01/pages/05-activity.md`
in arr-unified specifies that map for the app, so the app would have written
it a fourth time.

`cmInitKeys` adds one document listener and a declarative binding:
`data-cm-key` takes a chord (`mod+k`) or a SEQUENCE (`g l`), and
`data-cm-keys-help` builds `cm-keys` — a keyboard map DERIVED from the live
bindings, so it cannot document a key nobody has.

Three guards, each a bug the hand-rolled versions ship: a plain key never
fires from a caret (a modified chord still does), a printable key matches by
the character it produced so `?` needs no `shift+` prefix while a named key
compares Shift exactly, and a hidden or disabled control is not in the map
(`checkVisibility()`, not `getClientRects()` — the predicate WebKit honours).
`aria-keyshortcuts` is published for single chords only; a sequence has no
syntax there, and inventing one would announce a key nobody can press.

New surface: `.cm-keys`, `.cm-keys__bar`, `__title`, `__list`, `__row`,
`__keys`, `__sep`, `__label`, `__note` (all built by the runtime, proven by
the reachability list). Nine batch-41 checks, six of them DRIVEN through the
real runtime on a fake document — the click spy, the prefix consumption, the
expiry window, and the generated map are all read as behaviour, not as
source.

## Unreleased - batch 40: the notification bell, composed-then-decided

PLAN-01 Gap 7. The annex said: compose from `cm-popover` + a count chip, and
build a bell family ONLY if the composition fails the three states or the
a11y bar. It fails both — a chip inside a button cannot overflow the corner
the way every topbar count does, and the disconnected state had no marker in
the existing vocabulary. The decision is recorded in the README and the gap
annex: `cm-bell` is a TRIGGER-only family (three classes), the panel stays
`cm-popover` filled with app data.

Three states ship: unread (`.cm-bell__count`, absolutely positioned on the
inline-end corner), all-read (no badge, quiet), disconnected
(`.cm-bell--off`, the dashed "provisional" border the chips use). The capped
count (`data-overflow`) pins its own width, so the topbar does not reflow
between 9 and 100 notifications — capping is the app's string, the stability
is the component's.

The a11y bar the annex demanded: the count is real text, AND each trigger's
`aria-label` folds the count in ("Notifications, 3 unread") — a badge's text
is not a button's name. Seven batch-40 checks pin the states, the overflow
geometry, the disconnected border, the capped width, and the README.

## Unreleased - batch 38+39: fixed-aspect artwork tiles, saved views

PLAN-01 Gaps 5 and 6.

`cm-artwork` gives library grids, discover strips, detail
headers and poster walls a tile whose aspect is enforced on the **frame**
rather than the image, so a lazy image that loads late never shifts the grid.
Three variants: poster `2 / 3`, backdrop `16 / 9`, square `1 / 1`.

No-art is a designed state: `.cm-artwork__fallback` is a positioned fill over
the frame, so a row without artwork renders a mark and a label instead of the
browser's broken-image glyph. There is deliberately **no `onerror` swap** —
the app knows which rows have art, so it ships the fallback rather than the
CSS guessing at load failure. That choice also keeps the family free of
runtime JS.

The overlay slot is composition, not feature: `.cm-artwork__overlay` is a
scrim region at the foot of the frame that the app fills with a quality
`cm-chip`, a watched-progress `cm-progress` strip, a `cm-dot`, or a
`cm-artwork__meta` caption.

Seven batch-38 checks pin it: class presence, class demonstration on the
page, per-variant `aspect-ratio` read from each variant's own rule body (not
a file-wide grep), the fallback's `position: absolute` + `inset: 0` +
`background`, overlay composition counted per tile, `loading="lazy"` on every
artwork image, and the README mention.

Gap 6, saved views. The toolbar gains two PRESENTATIONAL slots:
`.cm-toolbar__filters` for removable filter chips and `.cm-toolbar__views`
for saved-view toggles. A removable chip's control is a real
`<button class="cm-chip__x">` with an `aria-label` naming the filter it
removes; a saved view is a real `<button class="cm-toolbar__view">` carrying
`aria-pressed`, styled in both states, so the active view is announced and
not merely tinted. "Save this view" (`.cm-toolbar__view-save`) and "clear"
(`.cm-toolbar__view--clear`) are dashed VIEW-shaped affordances.

The component stays presentational on purpose: the app owns the filter
algebra, the naming step, and the persistence contract (saved views are a
column on the user row, the same contract as the theme). What six
batch-39 checks pin is everything below that line: slot presence and
demonstration, chip removal with real buttons and accessible names, the
pressed-view style rule, the save affordance's real-button contract, and
the README mention.

## Unreleased - composer: a fix a shipped commit silently reverted, and a test that measured prose

Two guarantees this library thought it had were not being kept, and both
failures were invisible to a green suite.

**A measured fix was reverted by a later commit, and the suite still said
green.** The mention typeahead's field is an inline-block, so
`inline-size: auto` gives it its `cols` intrinsic rather than its anchor's
width. MEASURED in WebKit on the served build at an iPhone viewport: the
field computes `200px` inside a `144px` anchor, runs `48px` under
`.cm-composer__tools`, and `elementFromPoint` at the emoji button's centre
returns `TEXTAREA.cm-composer__input` - the button is unclickable to a
finger. With `inline-size: 100%` the field is `144px`, its right edge clears
the tools strip by the flex gap, and both controls are on top at their own
centres. The declaration had shipped in batch 29 and was silently dropped
later; `dist/` from the earlier build was the only remaining proof it had
ever been live. It is now pinned three ways: a suite check on the rule body,
two live hit tests in `tests/verify-guildrail-composer.py`, and mutant `l08`
in `tests/mutate-composer.py`, which kills with `KILL(new)`.

**A check that measured the prose around a rule instead of the rule.** The
hover-card visibility check read `components.css` through a 300-character
window anchored on the selector's `{`. The rule grew 700 characters of
comment, the window no longer reached its own declaration, and the check
went red on a stylesheet that was correct. It now reads the rule BODY via
`ruleBodies`, so a comment can say anything. Proven by mutation: deleting
`visibility: hidden` from that rule fails it, and the restore is byte-for-byte.

Also fixed: `tests/mutate-composer.py` did not list the two new live hit
tests in `NEW_LIVE`, so the mutant that `l08` is supposed to kill was
attributed to an OLD check and the run reported `killed only by OLD checks:
1` - a real kill reported as a void proof.

**Two suspicions measured and REFUTED, recorded so nobody re-opens them.**
`tests/measure-slot-floor.py` was written to prove that the coarse-pointer
`--min-font` floor does not reach inside component slots; at 390x844 with a
coarse pointer every fixture reads at or above `--min-font` (12px) - the
floor holds. And the 641-999px header band in `src/astro/Header.astro`
claims that five links strand on a second row; the showcase's own five-link
header is ONE row of 60px at both 768 and 960 with and without that band, so
the band is inert and can be removed without layout impact.
the band's premise did not reproduce and it was NOT promoted into
`components.css`.

## Unreleased - batch 36+37: the EPG guide grid and the follow-mode log tail

PLAN-01 Gaps 3 and 4 are now built and verified in the library before a
line of the app exists, per the gap programme's rule that every component
the app needs ships here first with its own specimen, tests and docs.

**Batch 36 (`cm-guide`)** — the channels x time EPG grid, the one genuinely
new geometry in the app. A CSS grid with one row per channel and a fixed
time scale, program cells placed by `--guide-row` / `--guide-col-start` /
`--guide-col-span` custom properties (the app computes positions; the
component renders), and a sticky now-line whose x comes from a single
injected `--guide-now-x` with a literal fallback so it renders even when
the app forgets the var. The now-line is a logical property
(`inset-inline-start`) and the `--now` program variant is accent-filled
with `--bg` text. On mobile (max-width 640px) the grid collapses to a
single-column agenda list - the grid is never squeezed.

**Batch 37 (`cm-term` follow mode)** - the live log tail. A second
controls bar grows under the terminal title bar: a follow toggle
(`aria-pressed`) with a state indicator, and a status line announced
politely (`aria-live="polite"`). Follow is a STATE, not a side effect:
the scroll listener disengages it when the user scrolls up (the exact
"fighting the user" the gap annex bans), and the jump-to-tail button
(`inset-inline-end`, shown only while unfollowed) re-engages it. Log
lines carry level classes `.cm-term__line--debug/info/warn/error` with a
left border and weight - colour is not the only signal. The runtime
(`initTermFollow`, registered in the boot sequence) exposes
`window.cliMono.termAppend(text, level)` for the app and keeps the DOM
bounded by virtualised windowing: at most `MAX_LINES` rows, dropped from
the top, so a 100k-line buffer holds without layout collapse.

Suite: 730 checks green. Every class is both defined in the library and
demonstrated on the page; both components carry README sections with
copy-paste markup.

## Unreleased - batch 35: cm-revert, the countdown-undo banner

**Gap 2 closed: the revert banner with countdown, Undo, and Apply now.**
PLAN-01 Gap 2 (`cm-revert`) is now built and verified: a countdown-undo
banner for RevertGuard-armed writes (host, port, URL base, restores) and any
destructive operation the plan marks reversible. The banner offers **Undo**
(cancel the pending write) or **Apply now** (fire it early). The countdown
pauses while focus is inside — a user reading the copy or tabbing through
controls must not be rushed.

**What ships:** CSS rules (`cm-revert`, `cm-revert__body`, `cm-revert__message`,
`cm-revert__actions`, `cm-revert__countdown`, `cm-revert__status`), a specimen
in the states section, a README section documenting the markup contract, and
`initRevert` in `cli-mono.js` (setInterval ticking, focusin/focusout pause/resume,
Undo/Apply click handlers, CustomEvent dispatch on expire/undo/apply). The banner
STAYS after resolution as a notice — a vanishing banner would leave the reader
unable to tell whether the write happened.

**7 suite checks + 12 mutation mutants (all caught).** Assertions: every class
defined + demonstrated, glyph present (not a bare box), countdown is real text
with a starting value and `aria-live="polite"`, runtime source has focusin/
focusout listeners + setInterval/clearInterval, Undo/Apply stop the timer, README
documents the component. Mutations target: glyph removal, countdown value/aria,
focusin/focusout listeners, clearInterval in stop(), Undo/Apply handlers, README
deletion, class removal from CSS/markup, setInterval removal. All 12 caught, 0 missed.

**Doctrine:** the guard list lives in the central `@media (prefers-reduced-motion)`
block — no beside-component guards. The countdown is TEXT (no animation to remove).
The fold is platform `<details>` — no JS owns expansion.

## Unreleased - code block and trace: the two components shadcn gained while our ledger was pinned

Parity was 64 of 64 against a list that was measured once, and the check
that pins it cannot re-fetch - by design, so that an update is a deliberate
act with a diff. What that design cannot do is TELL you, and shadcn had
moved: the live `base/` namespace is **66**, not 64, and the registry is 65
entries, not 63.

Both additions were measured before being built: `code-block` (registry
`registry:ui`, deps `button` + `use-highlighted-code`) and `trace` (deps
`collapsible`), each with a real docs page and a full anatomy.

**Code Block - the body.** The shell (bar, language, copy) already
shipped as `.cm-codebar`. What was missing was everything inside the body:
line numbers, a start line, wrap, highlighted lines, and a floating action
for a block with no bar. The gutter is emitted as MARKUP rather than drawn
by a counter, because `counter-reset: attr(...)` needs the typed `attr()`
form, which WebKit does not implement - a counter would have pinned every
block to line 1. The gutter is also kept OUT of the clipboard: it sits
inside the `<pre>`, and `innerText` reflects what is rendered rather than
what is selectable, so `user-select: none` alone would have copied
numerals into people's editors.

**Trace - a new component.** A record of what a run did, one step per
line: icon, title, optional status, detail that expands in place. State is
fill and glyph, never hue, and the disclosure ships its honest initial
state (`aria-expanded` and `hidden` agreeing) with one delegated listener
moving both - a per-node listener dies the moment a framework re-renders
the trigger, leaving a button that looks live and does nothing.

Verified: suite **678 passed / 0 failed**; new WebKit harness
`tests/verify-codeblock-trace.py` **20/20** (computed `white-space`, the
actual clipboard payload, the disclosure toggling in both directions, and
that a revealed panel has real height); mutation sweep
`tests/mutate-codeblock-trace.mjs` kills every seeded defect.

## Unreleased - media in an article body: the elements a renderer emits bare

An article body is markup a **program** emits. A renderer writes
`<figure><img><figcaption>` and `<video width="1200">` with not one
attribute on them and no class, and this library styled only `img` - so
everything else fell through to the platform. MEASURED in WebKit at 390px
on classless markup in a `.cm-prose` column:

- `<video width="1200">` computed `max-width: none`, so it rendered
  **1200px wide inside a 390px column** and took the document's scroll.
- `<figure>` measured **310px** against its paragraph's **390px** - the
  UA's own 40px inline margin each side, so a framed image sat off the
  rail its own paragraph is set to.
- `<figcaption>` computed `font-size: 16px`, `color: rgb(232,232,232)` -
  byte-identical to body copy, so a caption read as one more sentence.

Four declarations, kept as **bare element rules** because an element
default reaches markup that carries no class: `video` (the one rule with
`:not([class])`, since a consumer's own player supplies its own box),
`figure`, `figure img` (the same frame `.cm-media img` draws) and
`figcaption` (with the `max(var(--min-font), 0.9em)` floor).

- **Two places ship them, and shipping one is the silent half.**
  `base.css` for a full install plus its `:where([data-cm-theme])` twin,
  because a scoped adoption gets `components.css` and cannot import
  `base.css` at all.
- **`.cm-typeset` restates them, and that half was the bug.** Typeset's
  rules are all zero-specificity `:where()`, so `figure img` **loses** to
  its `:where(*)` reset: a rendered post would have lost the frame while
  `.cm-prose` kept it. Measuring only `.cm-prose` reports the Typeset half
  as fixed when it is not.
- Verified by `tests/measure-prose-media-webkit.py` - 47 computed-value
  measurements over both systems at 320/390/1280, plus a `.cm-media`
  non-regression direction (9/21 before the fix, 47/47 after) - and
  `tests/mutate-prose-media.mjs`, 13 mutants, one per claim, each
  rebuilding `dist` in its window. Five contract checks in `tests/run.mjs`.

## Unreleased - the docs point at files that exist, and a check now reads them

The showcase was renamed in the split (`src/pages/index.astro` →
`src/pages/[...family].astro`), and `AGENTS.md` and `CONTRIBUTING.md`
kept naming the old path. Nothing failed: the suite reads the files it
wants by name and never asked whether the docs agree, so an agent
following `AGENTS.md` was pointed at a file that is not there.
`CONTRIBUTING.md` also gained the thing it was missing - a new section
must sit inside the right `shows(...)` wrapper, or it compiles into the
whole page and renders on no family route.

The new check (`the docs point at files that exist`) sweeps every bare
`src/...` path in `README.md`, `AGENTS.md` and `CONTRIBUTING.md`, and its
first version was wrong in a way worth recording: it flagged
`<your-project>/src/cm-prose.css` in the scoped-entry examples, which is
the CONSUMER's file. A path with a placeholder in front of it is not a
claim about this tree, so those are skipped. Mutation-proven - renaming
`src/js/cli-mono.js` in AGENTS.md fails it by name.

## Unreleased - typeset: the markdown system the library was missing

`.cm-typeset` is a styling system for rendered markdown, built on three
controls (`--cm-typeset-size`, `--cm-typeset-leading`, `--cm-typeset-flow`)
that every other value derives from. It closes the last portable gap
against shadcn's Typeset, which is documented as a system and not a
component: `.cm-prose` had none of its four properties.

- **three controls, and the rhythm derives.** `.cm-prose` wrote its rhythm
  into each rule as a literal, so retuning it meant editing every rule and
  a consumer could not retune it at all. Heading sizes, list indents and
  the space under a heading are now `calc()` over the flow.
- **container-relative size.** `--cm-typeset-size: 1em` follows the
  element it is put in, so the same markup reads correctly in a chat
  bubble and across an article column. `.cm-prose` sets an absolute root
  value, so prose in a narrow aside was as large as prose across a page.
- **streaming stability.** Spacing flows on the BLOCK-START side only, so
  appending a block cannot restyle a block that is already on screen -
  the property that matters when an LLM streams into a renderer. There is
  no `margin-bottom` and no structural selector in any layout rule.
- **an opt-out.** `not-typeset` / `data-not-typeset` takes a subtree back
  out of the system, including a nested `.cm-typeset`.

Zero-specificity rules (`:where()`) throughout, so a consumer's own class
still wins without `!important`. Three presets ship (`--docs`, `--chat`,
`--roomy`), each a re-tuning of the same three controls.

Seven contract checks, three of them mutation-proven: end-side spacing,
a derivation replaced by a literal, and a structural selector each fail
the suite and name the defect. The first version of the derivation check
was too weak to kill its mutation - a single `calc()` satisfied it - so it
now requires more than one derivation rather than presence.

## Unreleased - the docs TOC, and parity pinned to shadcn's live list

The docs shell is now three columns on the family routes: rail, measure,
and a sticky 288px on-this-page TOC that lists only that document's
sections. The whole-page build renders none. `tests/verify-doc-toc.py`
drives it in a browser (54 checks).

The first version of the TOC was broken invisibly: the CSS keyed its
active state off `[aria-current]` while the runtime's scroll-spy toggles
`is-active`, so the highlight would never have appeared and no test would
have failed. Only driving the page found it.

Parity is now checked rather than asserted. The suite holds shadcn's 64
component names and fails on a rename, a drop, or a reorder, naming the
offending entry. Re-verified live on 2026-10-12: the All Components index
on ui.shadcn.com/docs/components lists 64 names, oem-ui's ledger matches
all 64 in order, none missing, none extra. The audit doc now records why
`form` (zero files, documents only) and `sonner` (wraps a third-party
package) are excluded deliberately rather than skipped.

## Unreleased - each family is its own document

The page was 52 specimens in one 436 KB document, so visiting it loaded the
whole suite. It is now a rest route, `src/pages/[...family].astro`, that emits
both the whole page and one page per family from the same markup:

- `/` - every family, the reference document
- `/f/<family>/` - that family alone (9 routes)

Gzipped, what crosses the wire: `/` 76.2 KB unchanged, `/f/foundation/` 12.6 KB
(-83%), `/f/content/` 11.8 KB.

The 9 family pages partition the 52 sections exactly (5/7/6/6/3/6/7/8/4) and the
whole page still renders all 52; the rail's group labels are the way into each
family route.

## Unreleased - grouped rail, and the .cm-js regression it exposed

The rail is divided into **9 labelled groups** (foundation, surfaces,
tables, panels, content, prose, layout, composed, reference) as
contiguous `SECTION_ORDER.slice()` ranges, so the single-source
invariant is kept: the nav is still derived from SECTION_ORDER, not a
restated list, and the slices assert their own total coverage at module
scope. shadcn's own sidebar uses 8 groups; 52 flat links was the last
structural difference in the shell.

That change exposed a real regression, caught by the AlertDialog harness
rather than the suite: the burger's guard read `links.length > 0`, so a
page passing `groups` and no `links` got no burger - and `initNavToggle`
returned BEFORE setting `.cm-js` on <html>. Every `.cm-js`-gated rule
went dead at once; measured in WebKit, `window.cliMono` was an object
while `document.documentElement.className` was `''`.

The suite check that should have caught it asserted one SPELLING of the
guard rather than the property, so it was satisfied by the buggy version.
It now asserts the property (the guard must count both nav sources) and
is mutation-proven: reverting the guard reports "the burger guard does
not count `navGroups`, so a header passed `groups` and no `links` renders
no toggle at all".

Gates: 636 checks, verify-alert-dialog 15/15, verify-section-rhythm 6/6,
verify-direction-rtl 28/28.

## Unreleased - the page is one rhythm, and sections are regions not cards

Omar's report, and both halves of it measured rather than argued.

"some things have backgrounds, others dont" - all 51 sections carried the
same `background: var(--panel)` + `border` card chrome, so the page was 51
identical competing cards and nothing inside them could be emphasised.
shadcn's own component page carries NO fill and NO border in its content
column: the only filled things are code blocks, controls and cards inside
the demos. `.cm-section` is now `background: none; border: 0`, with a
hairline `border-block-start` between neighbours.

"some have x spacing, others have y" - MEASURED: 32 of 51 sections
rendered three to six DIFFERENT gaps between their own direct children
(`states`: 12, 0, 16, 13, 8, 18). Two causes: a zeroing rule placed early
at equal specificity, and 47 direct children carrying an inline
`style="margin-top:var(--space-N)"` that an inline property outranks.
Both fixed; now 51 of 51 uniform, pinned by tests/verify-section-rhythm.py.

Also: 19 raw rem literals across 15 rules moved onto the `--space-N` scale
(plus one `margin-bottom:0.4rem` hiding in the markup a CSS-only scan had
missed), and tests/run.mjs now fails on any raw rem in a spacing
declaration - proven to fail by reintroducing one.

`content-visibility: auto` on `.cm-section` was tested and REJECTED: it
does skip 49 of 51 sections, but in WebKit it breaks in-page anchors - a
jump landed 1342/1479/3586px past the target section. The rail is this
page's primary navigation, so the payload must be divided by something
that does not break it. 636 checks pass.

# Changelog

## Unreleased - Direction: the clamp reads the rendered direction

Every directional declaration in the stylesheets was already logical, so a
consumer who flips `dir="rtl"` gets mirrored LAYOUT for free. The gap was
the one overlay whose room is computed in script.

- **The tooltip clamp measured the wrong side in RTL.** `--start` /
  `--end` are spelled `inset-inline-start` / `inset-inline-end`, so which
  screen edge a tip pins to depends on the rendered direction - but
  `initTooltipClamp()` computed room from the physical `left` / `right`
  as if it were always LTR. In an RTL subtree `--start` was capped
  against the space *behind* the tip. The clamp now reads
  `getComputedStyle(host).direction` (a read, never a written
  declaration, so the logical-properties baseline is untouched) and picks
  the physical branch by direction, because RTL swaps which edge each
  variant pins to.
- **Two RTL tooltip fixtures** in the showcase, so the mapping is
  observable rather than asserted.
- **`tests/verify-direction-rtl.py`** measures four fixtures and, for
  each, recomputes BOTH candidate rooms from live geometry: the applied
  cap must match the direction-aware room AND miss the LTR-only one, so a
  refactor that drops the read cannot pass by accident. It also proves
  the page cannot be PANNED sideways (by attempting the pan) rather than
  comparing `scrollWidth`, which legitimately exceeds `clientWidth` under
  the root's `overflow-x: clip`.
- **`tests/mutate-direction.py`** kills both regressions, including the
  mutant that keeps the `direction` read and discards its answer - a
  check that merely scanned for the read would pass it.

`tests/mutate-alert.py` and `tests/verify-alert-dialog.py` came with the
AlertDialog work and prove the semantics that separate it from a Dialog:
`role="alertdialog"`, a name and a description that are different
elements, an outside click refused declaratively by
`closedby="closerequest"`, Escape still closing, and every action button
actually settling its dialog (the foot buttons were `type="submit"`
outside any form, so both actions were inert).
## Unreleased - the scoped prose mirror

- **`.cm-prose` now renders identically on a SCOPED adoption.** `components.css`
  declares `.cm-prose` with only `color` and `font-size`; every typographic
  declaration a reader sees lives in `base.css` as a bare-element rule, and a
  scoped consumer (`make-scoped-entry.mjs`) cannot import that file at all.
  MEASURED in WebKit at 390px and 1280px, the same classless prose fixture
  rendered both ways: **786 deltas across 38 properties**. `pre > code` lost
  `display: block`, collapsing six lines of code into one paragraph; `td`
  padding went `0.6em` -> `0`; `blockquote` background went `--bg-2` ->
  transparent; 74 of 76 elements read `font-family: -webkit-standard` instead
  of the mono stack. That is not a degraded render of the design system, it is
  a different one - and it is why `hermes-articles`, which already renders
  `class="article-content cm-prose"`, still carries ~120 lines of local forks.

  `make-scoped-entry.mjs` now also emits those rules, **extracted** from
  `base.css` at build time between two banner comments, so they are never
  retyped and cannot drift from the full install. The same fingerprint now
  reports **zero deltas** at both widths.

  Four specificity findings came out of it, each MEASURED after the previous
  fix rather than assumed:
  - `:where([data-cm-theme]) <element>` contributes nothing to specificity, so
    it is still (0,0,1) against bare `<element>`'s (0,0,1) - which is why the
    full install stays a pixel-level no-op.
  - A bare `:where([data-cm-theme])` is **(0,0,0)**: `:where()` zeroes its
    ENTIRE argument, not just what it wraps, so the token mirror loses to the
    generator's own `[data-cm-theme='dark']` block. The mirror keeps an
    ancestor OUTSIDE the `:where()` and is emitted after that block.
  - `pre > :where(code)` drops the pair from (0,0,2) to (0,0,1) and it then
    loses its own `font-size` to the plainer `code` rule - 12px against 13.12px.
  - The responsive block (`body`, `h1`, `pre` at 680px and under) exists in
    base.css alone, and a mirror emitted before the rules it overrides silently
    loses: h1 32px against 31.2px.

  Guards: six contract checks in `tests/run.mjs`, each mutation-proven by
  `tests/mutate-scoped-prose.mjs`; `tests/verify-scoped-prose.py` renders both
  adoptions in WebKit and diffs 61 properties per element.

- **Fix: a contract test scoped itself with a phrase instead of a position.**
  `form controls are element defaults` sliced base.css from
  `indexOf('form controls')`, which matches the first mention of those two
  words ANYWHERE in the file - so a comment above the section that named them
  moved the slice into that comment and the check reported the font-size
  declaration missing while neither the section nor the value had changed. It
  now anchors on the section's own banner.

## Unreleased - hero and gradient text

- **`.cm-hero`, `.cm-hero__title`, `.cm-hero__lede`, `.cm-hero__actions`.**
  The landing composition. It exists because the library's `main` is a
  READING column (`--maxw: 860px`) and a hero is not prose: five consumer
  sites each shipped their own `main { width: auto; max-width: none }` to
  escape it. The width decision now lives on the block that wants it.
  `.cm-hero__title` is the library's first fluid ramp, floored at
  `--head-h1` and capped at `4rem`, because a page title must not shift
  between routes but a hero title is the one thing allowed to be large.
  The action row's divider is a `::before` on the ROW, never a flex item,
  so no wrapped line can end with one.

- **`.cm-grad-text` / `.cm-grad-text--none`.** `background-clip: text` as
  a component, and the system's one painted-surface primitive. The whole
  rule lives inside an `@supports` gate: the mechanism needs
  `color: transparent`, which without the clip is INVISIBLE TEXT - the
  failure every hand-rolled gradient headline shares. The library ships no
  colour (it is deliberately zero-chroma); the consumer sets
  `--cm-grad-from` / `--cm-grad-to`, which is why declaring them on the
  element makes the pair follow `data-theme` for free. Both fall back to
  `currentColor`, never `transparent`, so an unset stop is flat text
  rather than nothing. `--none` is the stop sign for forced colours,
  print, and engines without the clip.

- **Fix: the auth-surface contract test judged the whole tail of the
  stylesheet.** Its block slice ran from `.cm-auth {` to end of file, so
  every rule written after the auth block was checked as part of it -
  adding `.cm-hero` made it report six unrelated classes as "a private
  vocabulary". It now walks to the next brace-depth-0 rule. The narrowed
  check is still real: a private class inside the auth block is still
  killed.

## Unreleased - emoji grid

- **`.cm-popover__emoji` / `.cm-popover__emoji-item` /
  `.cm-popover__emoji-btn`.** A chat could show reactions but there was no
  way to CHOOSE one, so a reader could only toggle a key that already
  existed. The grid is square `--tap` cells in a `repeat(auto-fill,
  minmax(--tap, 1fr))` track — measured in WebKit at 390px, where a list
  of full-width rows needed a sideways scroll to reach its last row. Each
  cell is a real `<button>` with an `aria-label` and an `aria-pressed`
  that carries the chosen state, and the whole thing sits inside the
  existing `.cm-popover`, so light dismiss, Escape and focus return are
  the platform's rather than ours.

## Unreleased - media rows in the message list

- **`.cm-msglist__media` / `.cm-msglist__file`.** The message list could
  show text and reactions but not the image/file a chat actually sends.
  An image is a `<figure>` in the row's `main` column capped to
  `--measure-narrow`; a file is a chip capped to `--measure-title` with
  `.cm-msglist__filetitle` and `.cm-msglist__filenote`, and the chip is a
  real link so tapping it opens the file. Both are hairline-only to match
  the chat family's sharp corners.

## Unreleased - sidebar mention badge

- **`.cm-sidebar__badge--mention`.** The mention count a channel carries
  needs to outrank the channel around it - it is an obligation, not a
  status - and the single `.cm-sidebar__badge` could not. Marked by
  weight and ink rather than a second fill: forced colours collapses
  two fills into one, and a mention nobody can see is a mention nobody
  answers.

## Unreleased - batch 30 fix: the message list speaks the client's contract

`matrix-arrow-client/docs/contract.md` is BINDING on `.cm-msglist`'s class
names and markup structure. Batch 30 was written from the same brief but
independently, and three of its choices were the exact inverse of the
contract. A client cannot consume a component whose names disagree with the
document that promises them, so the library moves - the contract is the
agreement, and `__row` was never in it.

- **`__row` -> `__msg`.** The grid row is `.cm-msglist__msg`. The old
  `__msg` was an inner wrapper the contract does not have: it puts
  `__meta`, `__text` and `__reactions` straight into `__main`. That
  wrapper is gone, not renamed - a component with one extra div is a
  component whose structure a consumer cannot predict.
- **Four classes the contract names and nothing defined.** `__stamp` (the
  visible time in the meta line), `__hoverstamp` (the gutter's copy on a
  continuation row), `__daylabel` and `__unreadlabel`. A contract name
  with no rule behind it is a class a consumer writes into markup that
  renders as nothing.
- **Rows are `<article>`.** The contract's markup element, and the honest
  one: a message is a self-contained unit, not a generic box.
- **The action toolbar is a real toolbar.** Batch 30 asserted ONE button
  and the contract's own example carries three named controls (add
  reaction, reply, more) inside `role="toolbar"`. Styling does not get to
  overrule the client's affordances; what this library owns is the
  reserved track, the `opacity`/`pointer-events` rest state and the
  `:hover`/`:focus-within` reveal, and all three are unchanged.
- **One stamp per row survives the rename.** The rule is now
  `__msg:not(__msg--grouped) .__gutter { visibility: hidden }` and the
  WebKit oracle that measures the column geometry is unchanged and still
  green at 65/65.

The four contract checks that encoded batch 30's own choices were retargeted
to the contract's invariants rather than deleted: the empty avatar slot is
measured against the AVATAR TRACK it fills (not against the width of a
`--sm` avatar element, which is a different thing), and the unread rule is
measured as a bar plus a real label carrying a count - the literal word
"unread" was never the requirement.

Suite 631 passed / 0 failed; `tests/verify-msglist.py` 65/65 in WebKit.

## Unreleased - batch 30: the transcript as a LOG, not a stack of turns

`.cm-msglist` is the flat timeline the chat family renders when the
conversation reads as a running log: a day divider, a four-track row
carrying a timestamp gutter, an avatar and a RESERVED action track,
continuation rows that drop their header, an unread rule, a mention and
a system note. It lives inside `.cm-scroller` and owns none of that
frame - the labelled viewport, the `role="log"` content and the
`data-message-id` addressing stay the scroller's, which is why every row
also wears `cm-scroller__item`.

- **The action toolbar ships hidden and its column is already there.**
  `opacity: 0; pointer-events: none` in a track the row grid declares at
  rest, revealed on `:hover` and `:focus-within`. Revealing it by adding
  a TRACK is what makes the message jump when the pointer arrives
  (measured in WebKit: the text column is 123.63px on a 402px viewport
  and does not move on hover), and `display: none` is what would drop
  the button out of the tab order and leave the reveal for a keyboard
  that can never fire it. `position: absolute` would take the cell out
  of the grid - the same shift in slow motion.
- **One stamp per row.** Both stamps exist in the markup -
  `.cm-msglist__gutter` and the `.cm-msglist__meta` line - and CSS
  chooses which paints: an ungrouped row is stamped by its meta line and
  its gutter goes `visibility: hidden`, a grouped row has no header so
  its gutter stamps it. `display: none` was the tempting fix and is the
  bug: the gutter column measures 60px on a phone and 60px at 1280px and
  is identical under the rule, so the stamp column cannot collapse row
  by row. Author the gutter on EVERY row; two visible stamps on one row
  is the fault.
- **The empty avatar slot is load-bearing.** A continuation row ships
  `<span class="cm-msglist__avatar"></span>`, and `--msglist-avatar` is
  pinned by a test to `.cm-avatar`'s own default (2.5rem), so a bare
  slot and a real avatar open the same column: measured 40px and 40px in
  WebKit, against a 60px gutter token. Drop the slot and the row grid
  lands correctly only by luck of auto-placement.
- **A mention is a mark AND a tint.** A 2px `border-inline-start` over a
  `--panel-nested` surface, with the padding the border eats handed back
  in the logical axis, so the bar does not slide the message column
  against its neighbours - measured at 493.19px for the mention row and
  its neighbours, identical inside the marked row and out. The physical
  `border-left` is the RTL-blind spelling of the same rule and is the
  fault the Direction baseline exists to catch.
- **A count is text, never a glyph.** Every reaction count is a real
  `.cm-msglist__count` span (measured as selectable text: "2", "1",
  "4"), and the reader's own chip is a heavier edge plus
  `aria-pressed="true"` rather than a hue - a 1px inset ring in `--ink`
  over the raised surface, so the state is announced, not implied.
- **Grouping is the consumer's job.** CSS styles, the consumer groups: a
  row is `cm-msglist__row--grouped` when it follows a row from the same
  author within ~5 minutes. The library ships no script that could
  inspect an author, a clock or a message body, and its whole
  responsibility is that the grouped row it is handed aligns with the
  ungrouped one above it.
- **Two tokens, one per column the row promises** - `--msglist-gutter:
  3.75rem` and `--msglist-avatar: 2.5rem` - rather than numbers inlined
  in the grid.
- Eight `contract: .cm-msglist (batch 30)` checks in `tests/run.mjs`
  read the source and the built specimen (the classes ship, the toolbar's
  rest state, one stamp per row, the empty slot, the mark and the tint, a
  count that is real text, the house rules, the documented README
  section). A WebKit harness (`tests/verify-msglist.py`, 65 checks at a
  402px phone width and a 1280px desktop width) measures the geometry a
  source scan cannot, and a mutation runner (`tests/mutate-msglist.py`,
  36 patterns) seeds the faults these checks exist to catch - all 36
  killed, no survivors. The sweep's own count is the point: a mutant only
  counts as killed when the failing assertion is named, so the runner
  prints, for any survivor, the claim no test states.

## Unreleased - batch 29: calendar gains a third mode (multiple), parity-correct

- **Calendar: `mode="multiple"`.** The one missing mode documented by
  shadcn/rdp is now shipped. Selection is still round-tripped through the
  single `data-cm-cal-selected` attribute — a space-separated set when in
  multiple mode — so the truth lives on the attribute, never on the day cells.
  `calRender` rebuilds the grid wholesale, which is precisely why the set must
  live there: a selection stamped onto cells would be gone after a month step
  or a re-render. The set is normalised on read (whitespace, duplicates) and
  written back sorted. A pick is a toggle (remove on a second press), which
  is the expected behaviour for an independent set rather than a pair.
- **Roving keeps exactly one tab stop.** In multiple mode `sel` is nulled and
  the fallback chain takes `picked[0]` so that `active === day` can still
  place a tab stop for the earliest picked day in the visible month. Escape
  clears the whole set, the same verb used by the other modes.
- **Range is asked for by name.** The renderer, datepicker glue and the range
  preview all test for `calMode(cal) === 'range'` rather than
  `!== 'single'` — the latter was the defect that made a third mode
  impossible, because it silently sent `multiple` down the range branch.
- **Showcase + documentation + contracts.** Added a `cal-multiple` specimen
  (two picked days, one tab stop) to the forms section, documented the three
  modes in README, added the `shadcn-parity: calendar` multiple-mode contract
  check to `tests/run.mjs`, and wrote `tests/verify-calendar-multiple.py`
  (a WebKit behavioural proof) and `tests/mutate-calendar-multiple.py` (10
  mutants, kill criterion is `npm test` AND the WebKit harness - two oracles
  because the invariant "the attribute set survives a month step away and
  back" is a behaviour, not a string shape). The first run's survivors were
  text-grep artifacts retargeted to the actual runtime slices.

## Unreleased - batch 29: the server rail and the message composer

Two components whose shape comes from a client rather than from this
library. `matrix-arrow-client` renders a Discord-shaped shell and its
`docs/contract.md` is **binding** on the class names and the markup
structure; the visual detail — sizes, tokens, hover feel, dividers — is
this library's call. `.cm-guildrail` and `.cm-composer` are the first two
of the three it names (`.cm-msglist` is not in this batch).

- **A rail that owns its own scroll has to be BOUNDED to do it.** The
  contract asks for a flex column that scrolls so a long server list
  cannot stretch the app grid, and `overflow-y: auto` alone does not
  give that: without a bound the rail's box IS its content, the grid row
  stretches with the list, and the `auto` scrolls nothing against a box
  exactly as tall as what is in it. The block declares `min-block-size: 0`
  (the flex item may shrink below its content) and `max-block-size: 100%`
  (there is a box to scroll against), and the showcase specimen is capped
  at `16rem` for the same reason — a rail that fits has proven nothing.
- **The tip escapes to the right because of a token, not a coincidence.**
  A tooltip on a rail has to clear the rail's own scrollport, and the
  scrollport clips everything painted past its padding box.
  `overflow-clip-margin` — the one property that widens that box — is not
  implemented in WebKit at all (`CSS.supports('overflow-clip-margin',
  '20px')` → `false`), so the padding box is widened by hand instead: the
  rail states `inline-size: calc(var(--guildrail-w) + var(--guildrail-bleed))`,
  cancels the width with a matching negative `margin-inline-end` so the
  grid still sees a `--guildrail-w` margin box, and pads out to
  `--guildrail-bleed`. That token is ALSO the tip's own cap
  (`min(18rem, 52vw)`), and the two numbers agreeing is the whole reason
  the tip survives: measured one pixel past the padding box and the fill
  is gone. Tying the cap to the token makes it a declaration instead of a
  coincidence. Two new tokens, both used three times, neither a duplicate.
- **The trailing hairline is a gradient clipped to the content box, not
  a border.** A `border` is drawn at the padding box, which here is 18rem
  to the right of where the edge belongs. So is the tip: the stock
  `--start`/`--end`/above variants all point back over the rail or above
  the viewport, so `inset-inline-start: 100%` puts its leading edge
  exactly where the rail's content ends, and the centring
  `translateY(-50%)` lives in that rule rather than a `:hover` copy —
  the base tip settles to `translateY(0)` and would drop the tip half its
  own height.
- **`aria-current` is a fill AND the ink AND the pill, never the hue.**
  This palette has no hue to spend, so the current square is
  `--surface-raised` under `--ink` with a full-height pill, hover is a
  short tick, and idle sits on `--ink-faint` — the difference is contrast
  and shape, so it survives greyscale. Unread is a count
  (`.cm-guildrail__badge`, width-bounded at `--tap` so a two-digit count
  cannot break the 44px square) OR a dot (`.cm-guildrail__unread`, square
  and textless, so a dot carrying a zero is not expressible), never both
  on one item. Every square is `--tap` on both axes on every pointer with
  `flex: 0 0 auto`: a control whose size IS the measurement must not be
  the thing that gives way.
- **The composer's frame is its focus affordance.** The bar is a hairline
  on `--panel-nested` that switches to `--focus` on `:focus-within`, and
  the textarea inside carries no ring, border, padding or background of
  its own. The field is selected as
  `.cm-composer__bar > textarea.cm-composer__input` on purpose: `base.css`
  owns the width at `(0,2,1)` and a two-class rule is `(0,2,0)` and loses
  it outright, leaving a textarea claiming the whole row instead of the
  space between the attach button and the tools. Nothing caps its height
  (`max-block-size: none` is deliberate) — the contract's six-line limit
  is the consumer's auto-grow, and a cap here would clip line seven and
  make the library the thing that broke the scroll.
- **Enter sends, Shift+Enter newlines and auto-grow are the CONSUMER's,
  and that is tested, not just written down.** The README documents all
  of it in a table, and a check asserts that no batch-29 class reaches
  `src/js/` — the contract calls this behaviour the client's, so a
  partial implementation in the runtime is the defect, not the feature.
  `data-cm-sending` lives on the **form** and never disables the input
  (the contract says it stays usable mid-send; the glyph goes
  `transparent` and a `::before` spinner is stacked over it with
  `inset: 0`, so the box cannot resize under the pointer mid-send), and
  `[disabled]` on the textarea dims the whole box through `:has()` — the
  disabled element is a grandchild, and no sibling combinator can see it.
- **Two real defects the new checks caught in this batch's own CSS.**
  The item monogram and the badge were the only two sizes in the block
  with no `--min-font` floor, which every other component in the library
  carries; a badge at `0.75rem` is 12px only by accident of the root
  size, and the floor is the point. Fixed before the suite went green.

Proven by 22 `batch 29:` checks in `tests/run.mjs`, the WebKit harness
`tests/verify-guildrail-composer.py` (44 checks, desktop 1280×900 and
402×667) and 74 mutation patterns across `tests/mutate-guildrail.py`
(31 source + 9 live) and `tests/mutate-composer.py` (28 source + 6
live). Seven further mutations were measured positively EQUIVALENT to the
pristine tree and are recorded with their measurements in the two runners
rather than kept as mutants that nothing can kill.

## Unreleased - batch 28: the menubar carries the depth the panel pattern already had

- **One tab stop, not one per word.** `.cm-menubar` now roves: the bar
  enters the page as a single tab stop and Left/Right/Home/End walk the
  words from there, the same rule `.cm-tabs` already applies. Each
  trigger at `tabindex="0"` made `Tab` walk file/edit/view/help before
  reaching anything else — exactly the thing the pattern exists to
  prevent. The stop is WRITTEN by `initMenubar`, never read from the
  author's markup: three authored `tabindex="0"`s still end up as one
  tabbable word, because a stop derived from authoring is a stop the
  first consumer gets wrong. Clicking or tabbing onto a word moves the
  stop with it, so the next `Tab` leaves the bar where the reader is
  looking.
- **A disabled word is refused by every door.** The walk list is
  filtered ONCE, in `menubarTriggers`, on `aria-disabled` — arrows,
  Home/End and the roving stop all inherit the invariant instead of each
  re-deriving it, which is what `selectTab()` does for the tabs. The
  refusal is not cosmetic: a stop parked on a disabled word hands the
  bar a tab stop the arrows can never return from (measured in WebKit —
  `focus()` on the disabled word alone was enough to strand it there).
  It is styled `--ink-faint`, not `--ink`, and carries no
  `aria-expanded` that nothing else authors.
- **A submenu hangs off a row inside a bar panel**, and the bar knows
  the difference: `ArrowLeft` is the bar's walk on a panel it owns, but
  stepping OUT of a nested submenu is the only way back, so the submenu
  takes the key first. The one exception is checked at event time
  (`closeSubmenu`), not by re-implementing submenu logic in the bar —
  the bar gains no second submenu implementation.
- **Checkbox and radio rows in a bar panel** compose the dropdown's own
  parts: `menuitemcheckbox` + `data-cm-check` flips in place with the
  glyph in the fixed-width icon slot so the column never moves, and a
  `data-cm-radio` group is scoped by `setRadio()` to its own panel, so
  two menus on one page cannot fight over a selection.
- **Icons, group labels and shortcut hints** — the composition shadcn
  ships as `MenubarGroup`/`MenubarLabel`/`MenubarShortcut` — are the
  dropdown's `.cm-dropdown__icon` / `__group-label` / `__shortcut` in a
  bar panel. No new class was invented for any of it.
- **The bar stands down for a key someone already consumed.**
  `onMenubarKey` returns early when the event was already handled
  inside a panel, so a submenu that swallows Left does not turn
  "walk to the previous menu" into "close, then press again".
- Six `shadcn-parity: menubar` checks in `tests/run.mjs`, a WebKit
  harness (`tests/verify-menubar-parity.py`, 402×667) and a mutation
  runner (`tests/mutate-menubar-parity.py`, 18 patterns) ship with it.
- The harness's first navigation gets its own budget
  (`set_default_navigation_timeout`) instead of sharing the 5s CLICK
  budget: the merged showcase is a 373KB document WebKit measured at
  **6.92s** to fire `load`, so one shared budget reported a timeout on a
  correct build. It now gates on the runtime's own marker
  (`cm-js` + `cliMono`) rather than on a sleep, so a bundle that never
  executes fails loudly at the start instead of mid-check.

## Unreleased - a dialog can be closed from the foot it ships with

- **A `<button>` outside the `<form method="dialog">` closed nothing, and
  every button in `.cm-dialog__foot` is outside it.** The native close
  lives in that form; the foot - the region this component styles and
  documents for actions - is its sibling, so a bare button there submits
  nothing and closes nothing, silently, on every platform. On a phone
  there is no `Escape`, so the modal then cannot be dismissed at all and
  every control behind it stops responding: reported as "none of it
  works" rather than as one dead button. The runtime now binds
  `[data-cm-close]` alongside the `[data-cm-open]` it already bound - no
  id means the button's own `<dialog>` through `closest`, an id means a
  dialog it is not inside, and `value=` is carried onto `returnValue` so
  the answer reads as it does from the form path. The same idiom as the
  toast's `data-cm-toast-close`.
- The README's own dialog example shipped those dead foot buttons; it
  carries the attribute now, and `tests/run.mjs` fails if the binding
  leaves the runtime or the example loses it again.

## Unreleased — header geometry: 900px at desktop is the rail, not a blown-up bar

- **A height-only probe reports the desktop header as 900px tall and
  `position: fixed`, against 63px and `position: sticky` on a phone, and
  that reads as a regression. It is the rail.** Above `1000px` the showcase
  header opts into `.cm-header--rail`: a FIXED column of `--rail-w` (232px)
  at `x=0`, `height: 100vh` so the link list is a bounded flex child, with
  `.cm-shell--rail` padding the content 252px clear of it. **MEASURED** in
  WebKit at 1280×900: header 232×900 at x=0, shell `padding-left: 252px`,
  brand at y=20, list at y=67 (749px, scrolling), controls at y=836 inside
  the 900 - nothing overlaps, nothing is clipped. The rail was added on
  purpose (`b94cb4b`, "Turn the desktop header into a rail, opt-in") because
  the horizontal bar wrapped into **seven rows** at 1280. **No CSS changed.**

- **The two readings of that one number are now asserted separately**, so
  neither can pass for the other again:
  - `tests/verify-header-geometry.py` sweeps **320/390/402/768/1280** in
    WebKit and fails if the header is ever a **full-width, viewport-tall**
    box (the actual defect), if the rail stops being 232px at x=0 or the
    content stops clearing it, or if the bar is not exactly **63px sticky**
    (nav 62) at the phone widths and 61px at 768. Stickiness is read while
    scrolling the 50,000px showcase — `behavior: "instant"` (a smooth
    programmatic scroll of 80,000px is still travelling when the rect is
    read), `|scrollY − target| < 2` settle, `scrollY > 0` asserted — and
    the header's rect is still `top: 0` with the brand on screen at five
    scroll positions per width. Reading before `document.fonts.ready` +
    `initHeader` reports 61px, not the 63 the reader sees: the harness
    waits both out. **110 checks, 0 failed.**
  - `tests/run.mjs` pins the source half: every `height: …vh` reaching a
    `.cm-header*` selector must name `--rail`, the fixed rail must declare
    `width: var(--rail-w)` and `inset-block: 0`, the base header stays
    `position: sticky; top: 0` with no height of its own, and the phone's
    `height: auto; min-height: 60px` stays inside `max-width: 640px`.

## Batch 25 — chart: six hand-rolled SVG types, no dependency

**The gap, and the decision that closed it.** shadcn's Chart is a wrapper
over Recharts, so "implement Chart" looked like "add a charting
dependency" and the parity list carried it as not-implemented with a stated
reason. It was listed for the same reason Navigation Menu was listed as a
substitution, and it fails for the same reason: what shadcn actually
documents is BEHAVIOUR — six chart types (area, bar, line, pie, radar,
radial), a container, a style pass-through, a tooltip, a legend — and none
of that needs Recharts to be drawn. So it was built by hand: no runtime
dependency, no package added, `chartMarkup()` in `src/js/cli-mono.js`
drawing the axis ladder, the paths and arcs, the hit-testing and the
keyboard cursor itself.

**One function, so parity is countable.** The same `chartMarkup()` renders
the eleven showcase figures at build time and re-renders them at runtime
after a resize, so `dist/index.html` is not a picture of the component but
the component. Measured on the built page: 11 tags carry `data-cm-chart`,
covering all six types (area x2, bar x2, line x2, pie x3, radar x1,
radial x1), and all 11 carry a `<title>`, `role="img"`, a resolvable
`aria-describedby`, a hidden table and `tabindex="0"`.

**`.cm-chart__style` is ChartStyle in the house idiom.** A presentation
attribute cannot take a `var()`, so a token can only reach an SVG path
through a rule: the style block binds each series key to a component-scoped
property (`--cm-chart-reads: var(--chart-c1)`) and rewrites every mark
carrying that key to read it, plus the `url(#uid-g-key)` gradient ids the
area fill needs. The uid in the id is why two charts on one page cannot
collide. Colour is five grey steps, `--chart-c1`…`--chart-c5`, declared per
theme in `tokens.css`; a consumer restyles a series by setting one
property. No hex appears anywhere in the chart's JS.

**Two formatters, because the axis and the tooltip answer different
questions.** `chFmt` prints `6k` beside its neighbours where a glance is
the reading mode; `chExact` prints `1,860` in the tooltip and the data
table where the reader came for the figure. Measured on the specimen's own
row: the rounded formatter said `1.9k` about the month whose table row
reads `1,860` four inches below it.

**Sharp corners, proven rather than asserted.** A bar is a `<rect>`, a
slice an arc between two radii, a radar mark a polygon — all with join and
cap left at `miter`/`butt`. The library's radius exceptions are the radio,
the spinner and `.cm-term__dot`, and a chart does not join them: a rounded
bar is the one mark whose shape carries no data. The harness reads the
COMPUTED join and cap of every mark in every chart and requires none to be
round, rather than trusting the stylesheet to say so.

**Accessibility is three layers.** `role="img"` with a `<title>` and
`<desc>` named through `aria-labelledby`; `tabindex="0"` so a keyboard
reader reaches the chart at all; arrow keys that move a cursor across the
bands while the tooltip (`role="status"`, `aria-live="polite"`) announces
the focused category and its values; and a visually-hidden
`.cm-chart__table` carrying every number the chart draws — the same table
the axis and the tooltip are derived from, so the text alternative cannot
drift from the marks.

**Two harness defects found by the mutator, and both were the harness
lying, not the chart.**

- **The top-tick claim compared two units.** `plain('4k')` returns 4000,
  and the check then divided the tallest value by 1000 as well, so it
  asked `4000 >= 4.18` and passed for any top tick at all. A mutant that
  dropped the top tick (4k under a tallest of 4,180 — the tallest mark
  touching the frame) survived. Both sides are raw counts now, and that
  mutant dies.
- **The sideways-scroll claim never waited for the scroll.** The page is
  styled `scroll-behavior: smooth`; the check scrolled to 9999 and read
  `scrollX` in a loop whose `Promise` was never awaited, so it read frame
  0 every time and reported "the page cannot be scrolled sideways" at 320
  while a hand probe moved it 146px. The claim is now measured with an
  instant scroll AND scoped, because the overflow is not the chart
  family's: hiding every `.cm-chart` leaves `scrollWidth` at 466, the
  offenders are `.cm-attach` (right edge 884) and `.cm-table` (right edge
  796), and the main oem-ui dist — which carries no chart markup at all —
  measures the same 466 and the same 146px. That is pre-existing debt in
  two other components; a chart harness asserting the page's scrollability
  would have been grading them.

**Gates:** suite 587/0 · `tests/verify-chart.py` 65/65 stable 3/3 ·
`tests/mutate-chart.py` 7 patterns, killed=7 survived=0 · select-tabs
40/40 · sidebar 34/34 · navmenu 52/52.

## Unreleased — the navigation menu: the nav that opens PANELS
## Unreleased — the Direction baseline: every directional declaration is logical

- **shadcn's Direction, the honest subset.** Direction is documented as
  part of the catalog and remains DECLINED as a component - it is a `dir`
  switch plus mirrored components, and this system owns no locale state.
  The part that needs no locale state is now done: all 135 physical
  directional declarations in `src/styles/` became their logical twins
  (`margin-inline-start`, `padding-inline-end`, `border-inline-start`
  and its `-width`/`-color` longhands, `inset-inline-start` /
  `inset-inline-end`, `text-align: start` / `end`). In an LTR document
  each resolves to the same physical property, so this is a pixel-level
  no-op today and buys RTL for free later - no `dir`, no mirroring, no
  runtime. Breakdown: `tokens.css` 0 of 0 (its five hits in an earlier
  count were prose inside comments), `base.css` 6 of 6, `components.css`
  129 of 131.

- **Two declarations stay physical, and each says so at the rule.**
  `.cm-hovercard__panel { left: 0 }` is runtime-owned: `cmClampHovercards()`
  clears `style.left`, re-measures in viewport coordinates and writes a
  physical `style.left` back on every init and resize, and the CSS rule
  is the no-JS fallback its arithmetic starts from - converting the CSS
  while the JS stays physical is how a stylesheet and its runtime drift.
  `.cm-navmenu__chev { border-right }` is glyph geometry: a border pair
  rotated 45deg IS the caret, and a logical mirror would flip the border
  without flipping `rotate()`. Both are on the guard's permit list, and
  a permit whose declaration has gone is itself a failure.

- **The conversion is proved a no-op, not asserted to be one.**
  `tests/measure-logical-geometry.py` records every element rect and
  every converted computed value at 320/390/402/768/1280 before and
  after each step: **0 deltas** at every step and at the end. The
  harness was negative-controlled in the same session - flipping one
  `margin-inline-start` back to `0` produced 12,692 deltas - so a blind
  harness is not what keeps it green. One keyword is normalised in the
  diff (`text-align: start` computes differently from `left` while
  aligning identically in LTR); every RECT is compared to the pixel.

- **The baseline is guarded, and the guard is mutation-proven.** Three
  appended checks in `tests/run.mjs` scan the source, the permit list
  and the BUILT stylesheet (the minifier must not rewrite a logical
  property back). `tests/mutate-logical-props.py` reverts every logical
  declaration - 135 converted plus the 18 the library already spelled
  logically, 153 mutants - back to its physical twin one at a time and
  requires the suite to kill each one, rebuilding `dist` in every
  mutant window. A reverted conversion is invisible to the geometry,
  because it IS a no-op in LTR: the guard is the only thing that can
  catch it, which is exactly why it is proven this way.

- Proven: suite 590/0; verify-navmenu 52/52; verify-select-tabs 40/40;
  verify-sidebar 34/34; geometry 0 deltas at five viewport widths.

- **`.cm-navmenu` ships, the last real gap in the shadcn catalog.** The
  library had `.cm-menubar` (a row of words opening *lists*) and the mobile
  drawer, but nothing between them: the desktop nav whose triggers open
  *panels* of links. Four new classes, all composing the same native
  `[popover]` machinery the dropdown uses, so light dismiss, Escape and
  focus return stay the platform's:
  `.cm-navmenu` (the bar), `__trigger` (a word, a link when it navigates and
  a button when it does not), `__chev` (the open state drawn from two borders
  in `currentColor` and rotated on `aria-expanded`, so the state is declared
  once), `__panel` (the dropdown panel with a width and a column of links),
  `__link` / `__col` / `__label` / `__desc` (a link is a label over a
  description), and `__indicator` (the bar's own current-section mark).

- **The indicator is MEASURED, never authored.** `cmInitNavmenu` reads the
  section each word points at, moves the mark to the one the reader has
  reached, and sets `aria-current` on that trigger and no other. Two rules
  the first cut got wrong and WebKit caught:
  - **The scroll listener was bound to a box that never scrolls.** It used
    `document.scrollingElement`, which in WebKit can be `body` for a
    document whose scroller is the root, so the mark sat wherever the first
    pass put it and looked healthy until you scrolled. The scrollport is now
    an element or `null` (null means the page), resolved by walking up for an
    overflow ancestor rather than by asking which element "is" the scroller.
  - **`rect.top + scrollY` was used as a document offset.** Measured on this
    page the error is **5px** against the true offset, which is enough to
    select the wrong section at a boundary. The honest position is the rect
    plus the scroll of the box that actually moved it.

- **A nav bar is not a menu bar, and the difference is a measured behaviour
  pair:**
  - **An idle bar must not steal the arrow keys.** A nav sits in a page a
    reader scrolls; a menubar is a focused menu. The walk now runs only
    while one of the bar's own panels is open (`aria-expanded="true"`), and
    it decides *before* touching focus, so an idle bar is untouched rather
    than walked and then put back.
  - **An opening panel must not pull focus into itself.** This is inherited
    menu-button behaviour and it is correct for a dropdown - but a reader
    walking a nav *bar* has their focus on the bar. MEASURED in WebKit: Right
    moved focus to `reference` and the panel then took it to `#table`, so the
    bar was unreachable in one press. `cm-navmenu__panel` is now exempt from
    the auto-focus; its links are still one Tab away, in document order.

- **The panel swap is deferred, and the reason is the same one the submenu
  learned.** `showPopover()` fires `toggle` as a task, and `onPopoverToggle`
  is what writes `aria-expanded` and what anchors the panel - so a
  synchronous open left the new panel with neither until that task ran
  (measured: `refOpen: false, refExpanded: 'false'` on a bar that had just
  walked to it). The swap now happens in that task, and the callback is
  belt-and-braces for a consumer's own element with no bound handler.

- At the end of a page the last tracked section wins. A short final section
  never crosses the scroll line - measured **250px below it** at maximum
  scroll on this showcase - so without that rule the bar kept pointing at the
  section before it for the whole of the page bottom.

- The trigger takes the `--tap` floor on a coarse pointer only, the same
  pattern `.cm-copy` and `.cm-btn--sm` already use: 44px for a thumb, 32px
  at a desk, measured in both.

Proven: suite **565/0** (3 new contracts: anatomy + shown-vs-not, the
measured indicator, the bar walk and panel swap). `tests/verify-navmenu.py`
measures **18 claims in WebKit** at 402x874 / 320x667 / coarse+fine, 0
failures - including the exact intermediate failure above, reproduced and
then fixed. Mutator `tests/mutate-navmenu.py`: 23 seeded faults, pattern
pre-flight `23/23`.

## Unreleased — the fleet checker can see a scoped entry

- **`check-design-sync.sh` now grades GENERATED scoped entries.** `MAP` and
  `ALT` name the files a consumer *copies*; nothing named the file the
  library *generates for* the consumer. `make-scoped-entry.mjs` writes a
  `cm-scoped.css` - re-declaring the theme-independent token scale and
  importing `components.css` - for the consumer whose build inlines Tailwind
  into `@layer`s and cannot import `base.css` globally. So a scoped adoption
  could freeze its token set at generation time and report `in sync` forever.
  The pass is keyed on the file's own **generator header**, not on a
  filename (hermes-articles calls its entry `cm-prose.css`; the other two
  call it `cm-scoped.css`), hands the generator the `components.css` the
  entry **actually imports** (resolved relative to the entry's own
  directory), and delegates to the generator's own `--check` rather than
  reimplementing the token list in bash. An `@import` that does not resolve
  is now a loud finding: PostCSS drops it with no error, so the whole design
  system can be absent while every other check reports success.

- **All three scoped consumers were carrying a STALE generated entry**, and
  each was missing the library's entire `--z-*` scale (added after they were
  generated). `z-index: var(--missing)` is invalid at computed-value time and
  falls back to `auto` **silently**. MEASURED in WebKit at 390px, before the
  repair: `.cm-toolbar`, `.cm-header`, `.cm-toast-region` and
  `.cm-js .cm-nav-scrim` - the four selectors that consume those tokens -
  all computed `z-index: auto`, so the nav scrim drew under the drawer and a
  toast under everything, in three live apps. After regenerating, the same
  four read `10` / `100` / `200` / `98`. They also still carried
  `--radius: 10px` from before `e79e3d5` took the rounding out; `components.css`
  consumes `var(--radius)` zero times, so that one has no teeth there and is
  reported only as the token value it is.

Proven: suite 562/0 (9 new contracts). `tests/verify-scoped-entry.py`
measures the repair in WebKit (8 reproduced symptoms, 0 failures);
`tests/verify-showcase-live.py` re-proves the live showcase at 390px against
the LAN preview. Mutator `tests/mutate-scoped-entry.py`: **8/8 killed, 0
survived, 0 errors** - one of them a genuine survivor found and fixed this
cycle (the "delegates to the generator" contract matched `--check` anywhere
in the script and passed an inline reimplementation, so it now asserts the
single call site).

## Unreleased — shadcn-parity primitives

- Added square-cornered kbd, pagination, avatar, native-exclusive accordion,
  aspect-ratio box, destructive button, joined button group, and left/top/
  bottom sheet variants. The right sheet remains the default.
- The runtime now supports opt-in single/multi `.cm-seg` groups,
  arrow/Home/End navigation in a popover menu, and a working search-clear
  button. All are delegated so dynamically inserted markup is covered.
- Verified the built gallery in WebKit at 320–1280px. The three batches'
  harnesses killed 6/6, 8/8 and 10/10 seeded faults respectively.
- **Table sort is now real.** The CSS drew a direction glyph from
  `aria-sort`, and the showcase declared `descending` on Method and
  `ascending` on Client, with nothing that ever sorted a row. The glyph
  rule named the BUTTON while the attribute lives on the `th`, so WebKit
  computed `background: rgba(0,0,0,0)` and `clip-path: none` — a live
  column indistinguishable from a dead one. Both are fixed: the rule
  reads the `th`, and `table[data-cm-sort]` opt-in sorting clicks,
  toggles, resets other columns, and applies a declared order at load.
  Numeric cells sort as numbers; rows are moved, never rebuilt.
- `install.sh` without a layout flag now updates the copy a project
  already serves (content-share identification, plus our own filenames
  so a badly stale runtime is still recognised) instead of writing an
  unserved `src/` copy beside it. It creates `src/` only when it finds
  nothing to update. Seven behaviour tests cover it.
- Added `.cm-progress` / `.cm-progress__fill`, the determinate sibling of
  `.cm-spinner`. The knob is ONE custom property — `--cm-progress` — and the
  fill stays 100% wide, translated out of sight by
  `translateX(calc(var(--cm-progress, 0%) - 100%))`: a width transition
  repaints layout, a transform interpolates on the compositor, and the
  track stays full-width so the empty part is a measurement rather than an
  absence. Height comes from `--space-1`; the fill's transition is silenced
  in the one reduced-motion guard. The showcase renders 33/66/100% bars as
  real `progressbar` elements, and the contract test asserts the four claims
  separately — the var() CAUSE, the semantics, the showcase demonstration,
  and the pairing that `aria-valuenow` and `--cm-progress` are the same
  number (the eye and assistive tech must not read two different values).
  Mutation-checked 6/6, each kill attributed to its own assertion.

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

- **Every `<select>` in the library, and in every consumer, was an unmarked
  text box — the arrow was declared and then silently eaten.** `base.css`
  fills a field with the `background` SHORTHAND (`background: var(--bg-2)`),
  and the shorthand resets `background-image` to `none`. The arrow IS a
  `background-image` — two `linear-gradient` wedges in `currentColor` — and
  the arrow rule is a bare `select` at **(0,0,1)** while the field block is
  **(0,1,1)**. Source order could never have saved it.

  **MEASURED in WebKit on this repo's own showcase, before: 390x844 and
  1280x900 both computed `appearance: none` AND `background-image: none`.**
  The library removed the native arrow and painted nothing in its place, so
  the control had no affordance at all. Enumerating `sheet.cssRules` named
  the owner — the only way to tell "the declaration is missing" from "a
  higher-specificity rule is resetting it", and the two have different fixes.

  THREE fixes, each one found by measuring rather than by reading, and the
  last two only exist because the first two were measured:

  1. The field block fills with `background-color`, so `background-image` is
     no longer in a fight it loses.
  2. With the arrow painting, `padding-right` still computed **11.2px**
     instead of the declared **32px** — so the content box ended INSIDE the
     second wedge and a long option ran under the arrow. The arrow rule now
     repeats the field block's own two exclusions, tying it at (0,2,1) with
     source order settling the tie. Fixing the fill alone would have shipped
     an arrow that overlapped its own value.
  3. That same (0,2,1) then reached `<select multiple>` — a list box opens no
     popup, so a chevron on it is a control that does nothing — and forced
     the arrow onto it. The element rule now also excludes `[multiple]`.

  **AFTER, measured in WebKit at 390x844, 375x667 and 1280x900, both themes:**
  `background-image` is the two-`currentColor`-gradient pair, `padding-right`
  **32px**, and the arrow repaints with the ink — `rgb(232,232,232)` dark,
  `rgb(17,17,17)` light — from the same declaration, with no image, icon font
  or extra DOM. Zero page errors.

- **NEW: `.cm-select` / `.cm-select--multi`.** The arrow was only ever an
  ELEMENT default, and an element default cannot reach a **scoped** adoption:
  a `make-scoped-entry.mjs` consumer gets `components.css` and cannot import
  `base.css` at all (52 bare-element rules, and unlayered CSS outranks every
  Tailwind `@layer`). So a scoped consumer's selects fell back to the UA
  widget — a native chevron drawn for the platform, on a dark mono surface.
  This is the same gap `.cm-surface` closes for the page paint, and the same
  answer: put it in a class. `.cm-select--multi` is the second half — a list
  box drops the chevron and scrolls its own overflow.

  The class restates the ELEMENT DEFAULTS as well as the arrow —
  `appearance: none` above all, or a scoped consumer keeps the native widget
  **and** paints the gradient and the control shows **two chevrons**. That
  restatement is why a test compares the class against `base.css` property by
  property: two copies held together by a measurement is the `.cm-surface`
  pattern; two copies without one is a rebrand waiting to happen, and here it
  would also be a control that renders differently depending on how the
  consumer installed the library.

  Driven by a consumer, not imagined: spacetime-rpm carries three
  hand-`<select>`ed cert/ACL pickers styled with `.cm-code`, and
  spacetime-kanban two logged-in filters with a raw `appearance-none` +
  hand-written padding — five sites, two authors, one widget.
  **3 contract checks, 512 tests total. 20 mutations, 20 killed, 0 survived,
  0 no-ops.**

- **A `[popover]` dropdown could not be placed by CSS at all - every
  `.cm-dropdown` menu opened ~24,800px away from its own button.**
  `.cm-dropdown__menu` is `position: absolute` with `right: 0` and
  `top: calc(100% + 4px)` - all three written as if the containing block
  were `.cm-dropdown`. It is not: a popover lives in the TOP LAYER, and a
  top-layer element's containing block is the INITIAL CONTAINING BLOCK.
  So the UA's own popover default (measured in WebKit: `inset: 0;
  margin: 0; width: fit-content`) wins the horizontal pair - `left: 0`
  beats an over-constrained `right: 0` - and the `100%` in `top` resolves
  against the viewport's height.

  **MEASURED** on this repo's own showcase in WebKit, with the runtime's
  inline styles cleared so the reading is CSS alone:

  | viewport | `getComputedStyle(menu).top` | menu (document) | trigger (document) | menu when scrolled to the trigger |
  |---|---|---|---|---|
  | 390 x 844 | **`848px`** (844 + 4 = the ICB, not the parent) | **(0, 848)** | (40, 25576) | **24,286px above the viewport** - off screen |
  | 1280 x 900 | `904px` | **(0, 904)** | (356, 19116) | off screen |

  The `top` reading is the whole diagnosis: `calc(100% + 4px)` computing
  to the viewport height plus the gap means the containing block IS the
  viewport. CSS has no selector that can name the trigger, so the
  runtime anchors the menu instead - `position: fixed` at the trigger's
  right edge, four pixels below it, flipped above when it would leave the
  viewport, clamped inside, and re-pinned on scroll and resize while it
  is open.

  The listener is captured at `document` rather than bound per element:
  `toggle` does not bubble but it DOES pass through the capture phase,
  and a consumer that re-renders its rows replaces the menu nodes, taking
  any per-node binding with them. **AFTER**, measured in WebKit at
  390 x 844 / 375 x 667 / 1280 x 900: menu `position: fixed`, `dx` from
  the intended x **0 / 0 / 0.3px**, vertical **below / below /
  flipped-above**, all three fully inside the viewport, zero page
  errors. The defect was found by adopting a consumer, not by a test:
  **1 contract test, 4 mutations, 4 killed**, 0 survived.

- **The drift checker could not SEE a Python consumer, and a consumer it
  cannot see is one it cannot migrate.** `hermes-hearth`
  (`/root/browser-hub`, the hearth console, now the first Python
  consumer of this library) has no `.astro`/`.ts`/`.js`/`.css`/`.html`
  anywhere outside its vendored `cli-mono/`, so its reachability source
  set came out EMPTY and the whole pass silently skipped: it could vendor
  the library, load none of it, and report `in sync` every run. Two
  fixes - `*.py` joins the source set (**measured: 0 files -> 18**), and
  lines beginning `#` are stripped from the blob exactly as HTML comments
  already were (a filename in a Python comment is not a page loading
  it).

  Plus `EXTRA_CONSUMER_ROOTS` (default `$HOME/browser-hub`), because a
  consumer is not defined by where it lives: the no-argument sweep walks
  `$CONSUMER_ROOT/*/`, and this adoption was reported as neither a
  consumer nor a holdout. Known limit, written into the script: the name
  check is satisfied by `server.py`'s asset allowlist, so removing the
  page's `<link>` does not trip it - the page-level guarantee for a
  Python consumer is that consumer's own suite, which killed exactly that
  edit.

- **No `.cm-*` class painted a surface, so a scoped adoption had to hand-write
  one at every root — and omitting it renders BLACK TEXT ON A WHITE PAGE.**
  Every other class in the layer is padding and colour *within* a surface.
  The paint itself lives in `base.css`, on the bare `body` element — and a
  scoped adoption (`make-scoped-entry.mjs`) deliberately cannot import that
  file, because it is 52 bare-element rules and unlayered CSS outranks every
  `@layer` in a Vite/PostCSS build.

  The measured cost: **spacetime-memory** and **spacetime-kanban** both
  render `style={{ background: 'var(--bg)', color: 'var(--ink)' }}` by hand
  at the root of their tree. Two copies of one declaration, by two authors,
  which is the definition of a second implementation.

  `.cm-surface` is that paint as a class, and `.cm-surface--flat` drops the
  vignette for an app that already paints its own fixed chrome. It resolves
  only tokens the scoped entry already emits (`--bg`, `--ink`, `--vignette`,
  `--font-body`, `--text`), so a scoped adoption needs nothing the
  generator does not write.

  **MEASURED** in WebKit on the showcase, both themes: dark island
  `#e8e8e8` on `#0a0a0a` = **16.16:1**, light island `#111` on `#fafafa` =
  **18.09:1**. With the class stripped from the live page, the island
  computes `rgba(0, 0, 0, 0)` and the same `#e8e8e8` ink lands on the page
  behind it — **1.23:1**. Load-bearing, not decorative.

  The showcase demonstrates it as an ISLAND with a masked backing, not as a
  stripe on a page whose `<body>` already paints: nested inside the showcase
  a class with no declarations at all looks identical, which is exactly the
  defect, and a specimen that cannot fail is not a specimen. Five contract
  tests, including one that reads base.css's `body` and requires
  `.cm-surface` to agree with it — so a scoped adoption and a full one cannot
  paint the same product two ways. **6 mutations, 6 killed**
  (`scripts/mutate-surface.mjs`), 0 survived.

  The class sits beside `.cm-section`, not at the end of the layer, because
  two of this repo's own checks slice their block from a marker to END OF
  FILE — a new class appended after either marker reads as that block's
  private vocabulary and the suite goes red.

- **The README told scoped adopters to use a class that does not exist.**
  It stated that `base.css` "(`cm-theme` sets `background: var(--bg);
  color: var(--ink)`)". There is no `.cm-theme` selector anywhere in the
  library: `cm-theme` is the *storage key* the runtime writes to
  `localStorage`, a string. A reader following that sentence went looking
  for a rule that was never shipped, and the section's whole point — how to
  get a surface — had no answer. Corrected to name the bare `body` rule,
  to say plainly that `cm-theme` is a key rather than a class, and to point
  at `.cm-surface`. `spacetime-kanban`'s `App.tsx` carries the same wrong
  claim in a code comment and is fixed next cycle, when that consumer is
  migrated onto the class.

- **`install.sh <dir>` on a consumer whose app lives in `web/` writes a
  second, unserved copy at the repo root.** Re-vendoring after the surface
  change produced an untracked `src/js/`, `src/styles/` in
  **spacetime-kanban**, **spacetime-memory** and **spacetime-rpm**, plus a
  `cli-mono/` beside `web/cli-mono/` in **hermes-articles** — stray trees,
  none tracked, none served. The checker then reported each of those
  consumers ORPHAN and STALE while the real vendored files under `web/`
  sat untouched.

  What makes it a trap: this looks exactly like the drift the command was
  run to fix, and `check-design-sync.sh` itself recommends `install.sh`, so
  the tool's own advice manufactures the next problem. Re-vendoring was
  finished by copying the three stylesheets into each consumer's EXISTING
  `cli-mono/` directory. A `--web` flag that vendors under `web/` when an
  app is found there is the real fix and is NOT shipped in this cycle; it
  is the one loose end left behind.

- **A scrim the CONSUMER shipped never got its class, so on a phone the
  drawer had no veil and no way out.** `initNavToggle` looks for
  `[data-cm-nav-scrim]` and creates one only if the page has not got it
  already — and the class assignment lived *inside* that create-branch.
  Every rule that styles the scrim is `.cm-js .cm-nav-scrim`, a **class**
  selector, because the veil must not exist for a no-JS reader. So a
  consumer that ships its own node got an unstyled empty `<div>`.

  Two consumers do exactly that: `<div data-cm-nav-scrim />` in
  **spacetime-rpm** and **spacetime-kanban** — both React apps where the
  scrim belongs inside the tree, after the header.

  **MEASURED** in WebKit, drawer open, before → after:

  | | before | after |
  |---|---|---|
  | `className` | `''` | `cm-nav-scrim` |
  | box | **353 × 0** | 375 × 667 (and 393 × 852) |
  | `position` | `static` | `fixed` |
  | `opacity` | `1` (unconditional) | `0` closed → `1` open |
  | `pointer-events` | `auto` | `none` closed → `auto` open |
  | tap outside dismisses | **no** | yes (`aria-expanded` → `false`) |

  Zero height is the whole bug: `inset: 0` never applied, so there was no
  veil — and since the scrim is what swallows the outside tap, and the
  drawer covers the full 375px of a phone's width, a reader had no way to
  dismiss it except Escape.

  Fixed by applying the class to whatever node was found, created or
  supplied. `classList.add` is idempotent, so re-running `init()` over an
  already-bound document stays free.

  The new test runs the **real runtime** against a document that supplies
  its own scrim. A source regex cannot see this branch at all — the old
  assignment was present in the file and every `cm-nav-scrim` string check
  matched it happily. Mutation-checked: restoring the original
  create-branch-only placement fails it.

- **A GROUPED rail never got the rail's link geometry at all — and the
  showcase could not see it, because the showcase was not the shape.**
  Found by adopting `spacetime-kanban`, which is the second consumer to
  use rpm's rail markup. Every rail link rule was scoped with a direct
  child combinator, `.cm-header--rail .cm-header__links > .cm-header__link`,
  but a grouped rail nests a SECOND `.cm-header__links` inside each
  `.cm-header__group`, so its links are one level deeper and matched
  nothing.

  **MEASURED** in WebKit at 1280×900, one rail, two nests:

  | | flat rail | grouped rail (before) |
  |---|---|---|
  | `min-height` | 44px | **34px** |
  | `padding` | 0 20px | **1.6px 11.2px** |
  | `align-items` | center | **normal** |
  | `margin-inline` | 8px | **0px** |
  | current marker | `2px solid var(--accent)` | **`border-left-width: 0px`** |

  Two defects in one. The tap floor was gone — 34px is a fine pointer's
  inline row, and the rail is supposed to be 44px whatever the pointer is.
  And the current-page marker was *invisible*: the active rule set
  `border-left-color`, but the base rule's `border-left: 2px solid
  transparent` never applied, so the width stayed 0. A rail whose entire
  reason to exist is telling you where you are could not do that.

  The `>` was not gratuitous: a bare descendant selector restyled the
  showcase's own `.cm-header__link` SPECIMENS as rail rows (7 of them, at
  y=2622 and y=3551). Both constraints are satisfied by the rail block's
  own scoping — it sits inside `@media (min-width: 1000px)` and under
  `.cm-header--rail`, and the specimens are not under a rail — so the fix
  is a second selector joined by a comma, not a loosened one. **Both nests
  share ONE rule body**, which is what makes a later edit unable to give
  the flat case geometry the grouped case lacks.

  **The showcase is what let this live.** Its grouped specimen nested a
  plain `<div>`, so its links stayed direct children and every rail rule
  applied to them. The demo was passing because the demo was wrong. The
  specimen now nests a real `.cm-header__links` inside the group —
  rpm's shape — inside a real `.cm-header--rail`, with two labelled groups
  and five rows so the marker is visibly one row and not five. Nesting is
  **necessary and not sufficient**: every rail rule is keyed on
  `.cm-header--rail`, and a nest-only fixture matched no rail rule at all
  and measured `min-height: auto`, `display: block`, height 14.3px at
  1280×900 — a specimen demonstrating the unstyled links it was added to
  disprove, which is the same failure as the original one wearing a
  passing check. There is now a check for that too
  (`the grouped-rail fixture is a REAL rail, not just the nest`), and its
  `aria-current` assertion was added only after the first mutation sweep
  showed the older nest check surviving its deletion: the slice was
  delimited by a closing-div sequence the new markup no longer produced,
  the boundary index returned −1, and the assertion passed off *other*
  specimens' `aria-current`. 6 mutations, 6 killed.

  One existing test is **reversed in part**, and the reason is worth the
  space: `the rail link rules are scoped to direct children of the list`
  asserted the `>` for the specimen reason while remaining silent about
  the consumer reason. It could not tell "excluded a specimen" from
  "excluded every real grouped rail", which is why it was green for years
  against a rail that did not work. It is now two claims — nothing under
  a rail matches a bare `.cm-header__link`, and a group-nested link IS
  styled — and `a rail link keeps the tap floor` matches the selector LIST
  (`[^{]*`) so it still reads the rule that owns the property after the
  selectors are comma-joined.

  **6 mutations, 6 killed, 0 survived, 0 no-op** — run against the
  INDEXED tree, so no sibling cycle's uncommitted hunk could make a real
  kill look like a survivor. The mutations: drop the grouped selector;
  keep it but flatten `min-height` to `0` on the shared rule (the flat
  case still looks right, so only a grouped-scoped check catches it);
  drop the grouped current-link selectors; delete the showcase fixture;
  un-nest it back to a plain div (the original defect, reproduced);
  drop `aria-current` so no marker is demonstrated.

- **spacetime-kanban adopts the library (new consumer).** Its 13-item
  sidebar, its phone drawer and its mobile bar were a second
  implementation of surface the library already owns, so it silently kept
  every tap-floor and disclosure bug the library had since fixed.

  **MEASURED** in WebKit before the migration, at 393×852: the hamburger
  was **28×28**, all **15 visible buttons were under 44px**, nav rows were
  36px, and `cm-js` was never set on `<html>`. After: the rail links and
  the phone drawer measure **49px**, and the burger is the library's.

  The adoption is **SCOPED**, generated by `make-scoped-entry.mjs`. That
  is not a preference — measured against kanban's own built CSS, **5 of
  the library's 47 theme-independent tokens are declared by Tailwind with
  DIFFERENT values** (`--text-lg`, `--text-sm`, `--text-xs`, `--radius`,
  `--font-mono`), and Tailwind v4 var()-indirects every utility through
  them, so a bare `:root` import silently retypes the whole app. The
  library's own page surface came with it: the rail, the phone disclosure,
  the `cm-alert` and `cm-spec` vocabulary, and the runtime that sets
  `cm-js` and publishes `--header-h` for the anchor offset.

  The consumer's own suite (194 vitest tests) and `npm run build` both
  pass; `check-design-sync.sh` now sees it, which is the point — a
  consumer the checker cannot see is a consumer nobody migrates.

- **The stack primitive shipped a 204px sideways scroll to every project
  that adopted it.** Measured in WebKit at a 320px viewport:
  `documentElement.scrollWidth` was **524px**, against a 320px client —
  204px of sideways scroll on the showcase and on `oem-portfolio` and
  dev-blog both, all three of which had adopted `.cm-stack`.

  It was invisible in the source because the stack only changed the
  CONTAINER. Every over-wide child was already there and previously
  harmless, because block layout lets a child overflow instead of
  propagating. A column flex container does not: it lays children out on
  the cross axis, and a flex item's automatic minimum size is its content's
  min-content size, so the child pushes the container, and the container
  pushes the page.

  Four separate causes, each isolated by measurement rather than by
  reading the stylesheet:

  - the flex cross-axis minimum (`.cm-stack > *` needs `min-width: 0`);
  - `.cm-rows--inline .cm-row__title` had `flex: 0 0 var(--measure-title)`
    at 42ch — measured 328.72px — inside a row 240px wide. The basis is now
    `min(var(--measure-title), 100%)`: the same token, capped at the width
    the row actually has, so both promises hold at once (no silent shrink
    at 681-780px, no overflow at 320px);
  - `.cm-row__meta` had `min-width: 0` and `max-width: 100%` but no clip,
    so its `nowrap` content's scrollWidth (484px) propagated up through
    `overflow: visible` ancestors. `overflow: hidden` is the other half of
    that pair;
  - a table typed inside `.cm-prose` had no rules at all, so it fell back
    to UA defaults. `#prose` alone accounted for the last 4px; hiding any
    single `th` in it removed them.

  Also: the stack had **two** definitions that disagreed on `--tight`, so
  which step a page received depended on the cascade. One owner now.

  MEASURED after, at 320/360/402/480px: `scrollWidth` equals the viewport
  width at every one, against 524px at all of them before.

- **A `position: sticky; bottom: 0` action bar with nothing above it
  covered the page for its whole length.** `.cm-toolbar` is correct — a bar
  acting on a selection belongs where the thumb already is — but the
  showcase specimen was a bare child of a 48,000px section, so `bottom: 0`
  parked it on the viewport bottom for the entire document. Measured over
  the "spacing" prose and every section after it, at every scroll position,
  on all three viewports. The specimen now has the bounded container and
  the list a real selection acts on.

  `tests/verify-chrome-covers.py` walks the document in 400px steps at
  three viewports and fails if sticky or fixed chrome covers text or a
  control. Three of its own readings were wrong first and are documented
  in the probe: `scroll-behavior: smooth` makes `scrollTo` return before
  the scroll applies; sticky table headers and sticky columns legitimately
  overlap each other; and a chrome element trivially overlaps the elements
  inside it, so every bar "covers" its own buttons.

- **The library had tokens but no owner for the space between blocks, so
  five projects disagreed about it.** Measured at 390px in WebKit, the gap
  between the heading block and the content under it was **exactly 0.0px**
  in every project that used this library — oem-ui, oem-portfolio,
  dev-blog, oem-links and log.oem.ngo. One cause: `.cm-head` set no bottom
  margin and nothing else claimed it. Inside oem-ui the page had grown
  **128 hand-written inline margin declarations** to patch around it.

  A token scale cannot fix this. A token says *which* number is correct;
  it does not say *who applies it*. Without an owner, each project invents
  its own value and they drift apart by construction.

  `.cm-stack` is that owner. Put it on the page's main flow element and
  separation between its children becomes one value; `.cm-stack--section`
  is the top-level rhythm (24px, `--stack-section`). A stack owns its
  spacing outright, so `gap` and child margins must not both apply — hence
  `.cm-stack > * { margin-block: 0 }`, deliberately placed **last** in
  `components.css` because at equal specificity order decides, and earlier
  it lost every tie to `.cm-head`, `.cm-status` and `.cm-section`. Steps
  are one family: `--tight`, `--snug`, `--section`, `--airy`, `--loose`,
  plus `--flush` for children that must touch (a row list whose rows carry
  their own dividers).

  **MEASURED** after: **37 top-level joins, every one exactly 24.0px**, at
  320 / 390 / 402 / 768 / 1280px, and the same on the live log.oem.ngo
  after deploy. Reverting the class off `<main>` fails 20 of 37 joins;
  reintroducing a single inline `margin-bottom` on one section fails with
  a message naming the declaration.

- **The runtime now binds markup that arrives after it boots — a library bug
  no existing consumer could have found.** `init()` binds to whatever exists
  when it runs, and it is called once on `DOMContentLoaded`. In a static page
  that is the whole document, so it is correct. In a SPA it is nothing: the
  framework commits its tree *after* this module evaluates, so every
  `querySelector` in `init()` returns null and — crucially — nothing ever
  retries.

  The result is not a crash. It is a page that looks wired up and is not:
  `.cm-js` is never set, so the header's burger stays `display:none`; the
  sticky header never gets its scrolled shadow; and `initHeader` never
  publishes `--header-h`, so anchor jumps land under the bar.

  **MEASURED** on spacetime-memory's web app (React 19, Vite) in WebKit at
  390×844: with auto-init alone the burger measured **0×0** and could not be
  clicked at all. One manual `cliMono.init(document)` after the commit set
  `.cm-js`, gave the burger **44×44**, and opened the drawer with all 6 links
  at 781px. The runtime was always correct and the *order* was not.

  The fix is a `MutationObserver` on the `body` subtree that re-runs `init`
  when `.cm-*` markup actually appears, and it is bounded on purpose: a
  document that already has library markup arms nothing at all, and the
  observer disconnects as soon as one full pass binds. `init()` is idempotent
  — every binder guards on a dataset flag — so a re-run over already-bound
  nodes is free and cannot double-bind a click handler.

  **`subtree: true` is load-bearing and is asserted as such.** Without it,
  observing `<body>` reports only its direct children, so a React commit into
  `#root` is invisible and the SPA case is silently not fixed. The first
  mutation sweep reported this mutation SURVIVING, because the test's
  `MutationObserver` shim ignored its options argument and could not tell
  `subtree: true` from `subtree: false`. The shim now records what it was
  asked to watch.

  Two tests run the runtime against a document that is **empty at boot** and
  gains its header afterwards. A regex over the source cannot tell whether the
  re-run is reachable. Getting them honest took four shim fixes, and each one
  read exactly like a runtime bug: a bare `{}` for the button threw on
  `undefined.cmNavBound`; `getAttribute` written as an arrow threw on
  `this.attrs` because the runtime calls it *unbound* as
  `documentElement.getAttribute(...)`; `documentElement` needed a real `style`
  for `--header-h`; and the observer shim ignored its options.

  `tests/mutate-late-markup.mjs` ships in the same commit because it shipped
  with two real defects: it restored with `writeFileSync(TARGET, SNAP)`,
  passing the **path** instead of the **contents**, which truncated the
  runtime to one line and left the tree unparseable; and its final
  verification compared the file against a snapshot it had already deleted, so
  that corruption read as a clean restore. It now restores by content and
  proves the tree byte-identical before reporting. **7 mutations, 7 killed, 0
  survived, 0 no-op** — including one that correctly *survives* (appending an
  unmatchable selector only widens an OR-list) and is recorded as
  `SURVIVED-OK` rather than counted as a kill.

- **A new adoption path for consumers that cannot import the library
  globally: `scripts/make-scoped-entry.mjs`.** `install.sh` covers the easy
  case — a static site that can link `tokens.css`, `base.css` and
  `components.css` and let them reach `:root`. It cannot cover a consumer
  whose bundler inlines Tailwind into `@layer`s, and that consumer is real:
  hermes-articles (React + Vite + Tailwind) vendored four library files and
  imported none of them, so its 385 markdown tables kept a second,
  hand-rolled implementation of surface the library already owns.

  Two of the three stylesheets cannot simply be imported there, and the
  reasons are worth stating because both are silent:

  - `base.css` carries **52 bare-element rules**, and unlayered CSS outranks
    every Tailwind `@layer` regardless of specificity. Importing it whole
    overrides the consumer's own utilities.
  - `tokens.css` declares its entire scale on a bare `:root`. Importing it
    leaks the library palette to the document root — and this consumer's
    `--accent` (library grey vs app blue) and `--radius` (10px vs 0.5rem)
    collide on the way in.

  What is safe to import is `components.css`: every rule in it is either
  `.cm-*`-scoped or a non-`cm-` class only ever emitted as a compound under
  a `.cm-` parent, plus `html` and a media-query `pre`. That was measured,
  not assumed.

  So the generator emits a scoped entry point instead: the `@import` of the
  consumer's own vendored `components.css` **first**, then the
  theme-independent scale copied verbatim from `tokens.css :root` and the
  two `[data-cm-theme]` colour blocks copied verbatim from the themed ones,
  all re-scoped to `[data-cm-theme]`. The consumer opts in with the
  library's own documented scoped hook, so nothing reaches the document
  root. Copying rather than importing is what makes it drift-proof, and it
  has to be copied: a hand-written scale was measured **wrong in 17 of 44
  values** on the first attempt at exactly this.

  `--check` is the anti-rot guarantee and is what the two drift mutations
  kill: a rebrand that changes `tokens.css` fails the check rather than
  silently missing the consumer.

  Three defects this path reproduced, each of which shipped a green build:
  the `@import` emitted after a declaration block (PostCSS drops it — the
  built CSS then held **0** occurrences of `cm-prose-table` while the build
  still succeeded), a vendored path guessed wrong with no warning at all,
  and a vendored `cli-mono.js` so stale it predated `initTableLabels`.

- **The reset-safe list marker only worked in one of two load orders.** The
  `ul, ol { list-style-type: disc }` default added in f679a8b is `(0,0,1)`, and
  Tailwind v3 preflight's `ol,ul,menu{list-style:none}` is *also* `(0,0,1)`.
  Equal specificity means the winner is decided by source order, so the reset
  wins outright whenever it loads after the library — and a Vite/PostCSS build
  inlines `@tailwind base` into the same stylesheet as the consumer's own CSS,
  so which file is imported decides the outcome.

  MEASURED in WebKit at 390px against a real preflight: preflight-first gives
  `ul { list-style-type: disc }`, preflight-after gives `none`. In the losing
  ordering every bullet and number in every article disappears while
  `padding-left` still reads 1.4em, so the paragraph renders as a deliberate
  list with nothing in it. This is the library's own claimed consumer:
  hermes-articles renders 1,772 bullet items across 35 articles, and its build
  currently inlines preflight ahead of nothing at all (it vendors four library
  files that nothing imports).

  The obvious fix is a regression, and it was measured before being rejected.
  `.cm-prose ul` is `(0,1,1)`, which beats the reset — and also beats every
  markerless rule in the library, all of which are `(0,1,0)` (`.cm-rows`,
  `.cm-cards`, `.cm-projects`, `.cm-timeline`, `.cm-swatch`). A `.cm-rows`
  nested in prose goes from `none` to `disc`, putting a bullet on every row of
  every list component.

  What ships is `.cm-prose ul:not([class])` at `(0,2,1)`. It beats the reset in
  **either** order and cannot match a list that carries a class, because a
  classed list belongs to whoever gave it the class. Measured, both orders:

  ```
  prose ul   disc        ol   decimal
  .cm-rows   none        .list-none  none
  ```

  The tests assert the **selector**, not the value: a surviving
  `list-style-type: disc` with the specificity guarantee dropped passes every
  value-shaped check and reintroduces the bug. The mutation harness carries
  that inert-value mutant explicitly, and the flat `.cm-prose ul` form that
  looks equivalent and is not.

- **`install.sh --astro` shipped the components without the module they
  import, so `<Header>` could not be installed and used.** `Header.astro` and
  `HeaderLink.astro` both do `import { isCurrentPage } from './current'`, and
  the installer's loop matched `*.astro config.ts` — it copied both components
  and not `current.ts`.

  Every green signal agreed the installer worked: `ls` succeeded, the install
  exited 0, and `check-design-sync.sh` reported the consumer **in sync**.
  The consumer's build stayed green too, for the worst possible reason — an
  unresolvable import only fails when something imports that component, so a
  site that had not yet adopted `<Header>` never compiled it.

  REPRODUCED against a real Astro consumer (`links.oem.ngo`) on 2026-10-04.
  With the helper removed, `astro build` exits 0 and emits only `/index.html`.
  Add one page importing `<Header>` and the build fails:
  `Module not found. src/astro/HeaderLink.astro:2:30`. So the library's
  flagship component — the one carrying the measured 18×44 tap floor and the
  phone burger, the fixes `--astro` exists to deliver — was uninstallable in
  practice, and `current.ts` is only the first shared helper to land.

  Fixed by installing the whole closure (`*.astro *.ts`), and asserted by a
  new check that parses every relative import out of every shipped component
  and requires it to resolve **in the installed tree**. That derivation
  matters: listing `current.ts` by hand would pass again the moment the next
  helper landed, which is the same hand-kept list that caused this. The
  resolver mirrors Vite's (extensionless specifiers, `?raw` suffixes) so it
  reports a missing module rather than a spelling difference.

  Four mutations, all killed: reverting the glob to `*.astro config.ts`;
  dropping it to `*.astro`; adding a new helper a component imports; and
  that last one with the shipped-list check neutralised, which only the
  closure check catches.

- **Three element defaults an article body needs were inherited from the
  user agent, and every CSS reset in existence erases that.** An article body
  is the one surface whose markup is not written by hand: it comes out of a
  markdown renderer as bare `<ul>`, `<ol>` and `<th>`. `list-style-type` on
  the lists and `font-weight` on the header cell are UA defaults, so a
  consumer adopting this library on any reset-based stack — Tailwind,
  Bootstrap, most frameworks — loses them.

  MEASURED in WebKit at 390 and 375, this `base.css` with a Tailwind v3
  preflight ahead of it: `ul` and `ol` computed `none` instead of `disc` /
  `decimal`, and `th` computed `400` — identical to every `td` beside it.

  Both failures are silent, which is what made them worth fixing. The bullet
  list keeps its `padding-left: 1.4em`, so it still reads as a deliberate
  indent with nothing in it. The header cell keeps its background and its
  colour, so it still reads as a header while every cell in the table weighs
  the same. Across hermes-articles' real corpus: 1,772 bullet items and 818
  numbered ones in 35 articles.

  Nothing regresses, checked rather than assumed: `.cm-rows`, `.cm-cards`,
  `.cm-stats`, `.cm-meters` stay markerless at (0,1,0), `.cm-table th` keeps
  its deliberate 400 and `.cm-prose-table th` its 600.

  Demonstrated by a new `#proselists` showcase section holding exactly what
  a renderer emits — a classless `<ul>`, a classless `<ol>` and a bare
  `<th>` table. 483 tests pass (4 new), 12 mutations all caught, and the
  WebKit verifiers report 18 measurements for the declaration and 54 for the
  rendered section.

- **oem-portfolio adopts the library's project cards, and two gaps it hit
  on the way come back as `.cm-prose-measure` and `.cm-inline-link`.**
  `218ac5b` promoted oem-portfolio's project cards into the library as
  `.cm-projects` / `.cm-project` — but the promotion copied the CSS and
  never migrated the emitter, so the site kept shipping its own
  `project-grid` / `project__*` alongside. Two implementations of one
  component, and the consumer's copy is the one that cannot receive a fix.
  This cycle migrates the markup and deletes the duplicate rules.

  Measured before and after in WebKit (390×844 and 1440×900), the grid is
  unchanged: `276px 276px 276px` / `350px` columns, 16px gap, 120px cards,
  left edges 290/582/874 at desktop and 20 on a phone. The one intended
  delta is the card's fill, `rgb(17,17,17)` → `rgb(26,26,26)`: the library
  paints a card on `--panel-nested` because `--panel` on `--panel` is a
  1.008 contrast ratio — one 255th of a difference — which is why three
  levels of enclosure used to read as the same plane.

  The consumer's copy had already drifted where the library had moved on.
  Its `.split` was missing `.cm-split__aside { min-width: 0 }`, and its
  hover rule was scoped `a.project:hover` while the library's is
  `.cm-project:hover` — the library version is right, because the reserved
  slot is a `<div>` that must not carry a hover state at all.

  Four rules went with the migration because nothing emitted them:
  `.project__stack li` (the page emits `<span class="cm-tag">` children,
  not `<li>`), `.project__private`, `.project-page__links`, and
  `.inline-link`. `src/styles/global.css` goes from 306 lines to 56, and
  the only rule left in it is the underline treatment on bare links.

  **1. `.cm-prose-measure` — new.** Prose beside an aside was still sized
  by the page rather than by the reader's column: `body` sets `--maxw` for
  a full-width column, so a `.cm-split`'s prose block inherits the whole
  page width. oem-portfolio's project page hardcoded `max-width: 68ch` to
  work around it — which is exactly what `--measure` already holds. A
  consumer re-typing a token as a literal is how a token quietly stops
  being a token, so the value becomes a class that references it. The
  `> :first-child { margin-top: 0 }` reset is load-bearing, not tidiness:
  MEASURED 40px of dead space above the first paragraph without it.

  **2. `.cm-inline-link` — new, and it is a measured bug rather than a
  style.** The coarse-pointer block in `base.css` puts
  `min-height: var(--tap)` on bare `a`, and **min-height does nothing on
  an inline box** — so every link inside running prose escaped the floor.
  MEASURED in WebKit at an iPhone viewport: 34px tall. `inline-block` is
  the only display that honours the height while still flowing inside the
  sentence; the vertical padding is then cancelled by a matching negative
  margin so the hit area grows without the paragraph gaining space.

  That last part is the one worth keeping, because the naive fix is
  invisible to every other check. MEASURED differential on the showcase at
  390px, paragraph height ÷ line-height: **10.9988** with the negative
  margin, **11.8321** without it — 4.83px of padding pushed the block past
  its own last line. Both builds wrap to eleven lines, so a line-count
  assertion passes the broken one. `tests/verify-inline-link-webkit.py`
  asserts the ratio is a whole number, and separately that the link reaches
  44px and is not `display: inline` — because those two are the same bug,
  and a test that checks one half cannot see the other.

  Contract tests for both, and a mutation harness
  (`tests/mutate-prose-measure.mjs`): 13 mutations, 13 killed, 0 survived,
  0 harness errors. Six of them target the inline-link invariant alone —
  `display: inline`, a deleted `min-height`, a deleted negative margin, a
  literal `44px`, a deleted underline and an untinted one are each killed
  on their own.

  **3. The affordance, found by looking at the screenshot.** Vision
  reported the specimen as showing no link affordance, and it was right.
  `base.css` gives bare `a` `--ink-dim` with no underline while
  `.cm-prose` sets its body to `--ink`, so a link inside a paragraph
  measured **2.24:1 against the text around it** in dark and **2.13:1** in
  light — a link quieter than its own sentence. It still clears AA against
  the *page* (7.21:1 / 8.49:1), and that is the trap: both numbers are
  true, and only one of them describes whether a reader sees a link,
  because the comparison that decides that is the paragraph rather than
  the page. An AA-against-the-background check cannot see this class of
  defect at all. `.cm-inline-link` is now underlined, tinted
  `--ink-faint` — which is how a link reads without relying on colour.

- **`.cm-search` is demonstrated, tokenised and — for the first time —
  actually focusable. Three of the ten rpm pages that ship it had no
  working focus ring at all.**
  The previous cycle added the component's CSS and shipped it with three
  defects that no test could see, because there were no tests and no
  showcase section. Ten `spacetime-rpm` pages (`web/src/components/
  SearchField.tsx` plus nine raw inputs) already emit this markup.

  **1. The focus ring did not exist.** `.cm-search__input:focus-visible`
  declared `outline: 2px solid var(--focus)` and `--focus` was never
  declared in any layer. An undefined custom property inside a shorthand
  invalidates the declaration at computed-value time, so the entire
  `outline` shorthand collapsed. MEASURED in WebKit at 390×844, 375×667 and
  1440×900 before the fix: `outline-style` computed to **`none`**. There
  was no ring to see, in either theme, on any page. A CSS-text scan reads
  that line as perfectly well-formed, which is why it survived. `--focus`
  is now declared in `:root` as an **alias** of `--accent-dim` — `var()`
  substitutes at computed-value time, so each theme paints its own value
  and there is no second hex to keep in step.

  **2. The field was under the 16px form-text floor.** `font-size:
  max(var(--min-font), var(--text-sm))` computed to **14px**. iOS zooms the
  viewport on focus for any form text under 16px, so tapping the search
  field zoomed the whole page and left the reader panned into a layout
  they could not get back from. The base `input:not(...)` rule carries the
  16px floor, but it now *excludes* `.cm-search__input` by name (to win the
  padding specificity fight), so nothing else was setting it. MEASURED
  16px after the fix.

  **3. A modifier rpm ships and the library never defined.**
  `SearchField.tsx` emits `cm-search cm-search--wide`; there was no such
  rule, so the wide variant silently rendered at the default measure.

  Also fixed while measuring:

  - The glyph had no `width/height`, so a lucide icon rendered at the
    replaced-element default (24px) — wider than the 16px the left-gutter
    arithmetic assumes. Now `1em`, the same rule `.cm-btn > svg` states.
  - The clear button's `32px` and the input's `padding-right` were two
    independent literals. Both now derive from a new token,
    **`--search-clear: 32px`**, so a typed value cannot run under the X the
    moment the button changes size. The input's bare `44px` became
    `var(--tap)`.
  - The clear button was 32px of chrome on a phone too. It now takes
    `var(--tap)` under `@media (pointer: coarse)` and stays 32px on a fine
    pointer — measured 44px coarse / 32px fine at 390px, 375px and 1440px.
  - **The showcase section omitted `cm-search__input` from its own inputs**,
    so four of the classes it demonstrated were unreachable on the built
    page. Caught by the reachability test, not by a screenshot.

  The showcase now has a `search` section demonstrating both states (empty
  and filled, since the clear button only exists once there is something to
  clear) and the `--wide` modifier. 15 mutations, all killed:
  `python3 tests/mutate-search.py`.

- **Three tests that were watching a SHAPE, not a rule, all failed the moment
  a real rule changed shape. Fixed so they watch the invariant.**
  HEAD arrived red at 453 passed / 3 failed. None of the three was a
  regression in the library; all three were probes that had grown too
  specific to notice a legitimate change.

  1. `the code field cannot re-break the 16px form-text floor` hard-coded the
     base input selector's exact `:not()` chain. Adding
     `.cm-search__input` to that chain — a correct fix for a real
     specificity bug — made the test report *"the base input selector was not
     found; this test is watching the wrong rule"*, which is exactly what it
     says, and what it was doing. The chain is now matched as a repeated
     `(?::not\(\.[a-z0-9_-]+\))*`, so the invariant survives the chain
     growing. Two traps inside that rewrite, both measured:
     - the char class must include `_` and digits, or it stops at
       `.cm-search__**input**` — a probe reading as "the rule is gone" while
       the rule is right there;
     - every repeated group needs its **own** colon: `(?::not\(...\))*`, not
       `(?:not\(...\))*`. The second is a well-formed regex that matches the
       literal text `not(` and returns null. That single typo cost three
       rebuild cycles before it was read out character by character.
  2. `every var() a component rule names resolves to a declared token` read
     `var(--x)` and flagged every fallback as dangling. The sheet uses
     `var(--x, default)` deliberately in five places (`--header-h`,
     `--table-max-h`, `--cm-stat-cols`, `--cm-cards-cols`, `--cm-meter-fill`),
     so the check cried wolf on five correct rules. It now separates the two
     cases: only a var() with **no** fallback is unresolved. Its self-check
     also compared the unique-name count (69) against a threshold of 100,
     when tokens.css holds 139 *declarations* and ~69 *names* — the dark and
     light blocks redeclare the same names, which is the point of a theme
     pair. The assertion now counts declarations and separately floors the
     name count.
  3. A stray `declsFor(...)[0]` in this cycle's own new test indexed the
     *first character* of a joined string, so a passing rule read as a
     failing one. Worth recording because the failure is silent and looks
     like a CSS defect.

- **`--search-clear` (32px) is the chrome size of an inline clear button,
  and it is deliberately not `--tap`.**
  Whether a control takes the tap floor is a question about the POINTER and
  the control's ROLE, so it is answered in `components.css`
  (`.cm-search__clear` steps to `var(--tap)` under
  `@media (pointer: coarse)`), while the *chrome* size is a token so the
  input's `padding-right` can be derived from it. A `--tap-sm` was tried
  once before and deleted: with `--tap` also 44px it made `.cm-btn--sm`
  compute exactly `.cm-btn`'s height, so a "small" variant rendered at
  44px and the dense-row decision it exists for was gone.

- **`<Footer status>` takes fragments now, because a site that wanted a
  sequenced status had to hand-build its separators — and built the ones this
  library had already deleted.**
  `status` was a single string, so the status line was a bare text node with
  no layout at all. A site whose status is a *sequence* ("● all systems
  nominal │ ● sig: origin only") had no way to express that, so it built the
  separators itself. dev-blog did exactly that, and the shape it built is the
  one `d2ec654` removed from the meta row: a `::after` on
  `:not(:last-child)`, which attaches the separator to the item it *follows*
  and therefore strands it at the end of every wrapped line.

  MEASURED on dev-blog's live footer before this change, in WebKit, by
  reading the rendered `::after` of the last item on each visual line:

  | viewport | lines | lines ending with a separator |
  |---|---|---|
  | 390×844 | 3 | **2** |
  | 402×874 | 3 | **2** |
  | 360×640 | 3 | **2** |
  | 320×667 | 3 | **2** |
  | 430×932 | 2 | **1** |
  | 1280×900 | 1 | 0 |

  Five of six viewports, every phone width — on a live consumer, in
  production, six weeks after the library deleted the pattern.

  `status` is now `string | string[]`, and the row is a wrapping flex row
  using the *same pairing* as `.cm-footer__meta`: the separator is a
  `::before` on the fragment it PRECEDES, so whatever follows it belongs to
  the same flex item and the two cannot be split across a wrap. A string
  still works and renders byte-identically to before (one fragment, one
  leading dot), so this is additive for every existing caller — links and
  oem-portfolio both pass a string today.

  The showcase fixture is three fragments *on purpose*: two fit on one line
  at every width down to 320, so a two-fragment fixture never produces the
  wrap that the invariant is about. Measured — the row wraps at 390/402/360/
  320/430 and does not at 1280. `::before` costs a wrapped line may now
  *start* with a separator; that is the tradeoff of the direction, not a new
  bug, and it is the reason the assertion is "no line ENDS with a separator"
  rather than "no line contains one".

  Verified in WebKit at 390×844, 402×874, 320×667, 360×640, 430×932 and
  1280×900 (`tests/verify-footer-status-webkit.py`): zero stranded separators
  at every width. The same probe was run against an `::after` mutant and
  reported the strand at all five phone widths, so the check can fail.

  Twelve mutations, all killed: `scripts/mutate-footer-status.mjs`.

- **`.cm-btn--sm` was not smaller than `.cm-btn`. It was the same button.**
  The previous entry in this file added `--tap-sm: 44px` and pointed
  `.cm-btn--sm` at it, on a principle that is correct and an implementation
  that defeated itself: *"a smaller label may shrink a control's chrome,
  never its hit area."*

  With `--tap` also 44px, that made the small variant compute **exactly the
  base button's height**. MEASURED in WebKit by isolating each variant in an
  identical empty container, so the comparison is like-for-like rather than
  two different rows of a button group:

  | viewport | `.cm-btn` | `.cm-btn--sm` | |
  |---|---|---|---|
  | 402×874 (coarse) | 44 | 44 | floor applied |
  | 375×667 (coarse) | 44 | 44 | floor applied |
  | 1280×900 (fine)   | 44 | **28** | variant is real |

  A modifier that renders its base's box is not a modifier. It passed every
  existence test in the suite because the class was still *defined* and still
  *rendered* — the only thing wrong was that it did nothing.

  `--tap-sm` is deleted, and the floor is asserted **per pointer** instead,
  which is the question that was actually being asked:

  ```css
  .cm-btn--sm { padding: 0.4em 0.9em; font-size: var(--text-xs); min-height: 0; }
  @media (pointer: coarse) { .cm-btn--sm { min-height: var(--tap); } }
  ```

  28px next to its neighbours where density is the point; 44px for a thumb.
  This is the mechanism `.cm-copy` and `.cm-state__actions .cm-btn` already
  use, and it has to live in `components.css` rather than `base.css`'s
  coarse-pointer block, because `base.css` loads first and a rule there would
  lose the cascade to `min-height: 0` at equal specificity, silently.

  **A test that forbade this was wrong, and is recorded as wrong.** One
  asserted the coarse-pointer floor must *never* touch `.cm-btn--sm`,
  "because that resizes every dense toolbar row on a phone". MEASURED at 402
  and 375: the floor costs **16px** of extra height in one `.cm-btn-group`
  and adds **zero** extra wrap lines — every group wraps to the same 3 lines
  either way. It was defending a 16px cost against a 28px tap target on a
  phone. It now asserts the rule stays *scoped* to `.cm-btn--sm` and comes
  from the token, which is the thing that would actually have leaked.

- **Two modifiers shipped by rpm were never rendered by the showcase.**
  `cm-row__meta--nowrap` and `cm-row__meta--tight` have been in
  `components.css` and in production use since the 20:18 commit —
  `ProxyHosts.tsx` emits both literally — while the "every class the library
  defines is rendered somewhere" test had been reporting them as dead. The
  deep-audit script excused them as *"proven: GENERATED by a component prop"*,
  which is a heuristic that greps `src/astro/*.astro` for a template literal
  and cannot tell a component-generated modifier from one a consumer's JSX
  emits by hand. An excuse is not a demonstration: the showcase now renders
  both, with the same address twice so `--tight` is visibly doing something.

  MEASURED at 402 and 375: the tight slot's children are separated by
  **4.2px, 0px, 0px** — one space before the address, and none at the colon,
  which is the whole point. The un-tightened slot spaces every child.

- **The card/meter colour scan could not see a real hex, and could see a
  comment.** That check reads the raw file on purpose, because the block
  marker `/* ---------- cards ----------` *is* a comment and a stripped read
  finds nothing. That is right, and it had a cost: the block's own
  measurement note cites two hex values (`--bg-2 (#101010)` on
  `--panel (#111111)`) and the scan tripped on the explanation of why the
  rule exists. The marker lookup now happens on raw text and the colour scans
  run on the slice with comments stripped — the scan is about declarations.
  The note stays; deleting the measurement to make a test green is backwards.

- **`tests/mutate-tap-floor.sh` — 12 mutations, all killed.** Every
  assertion above has been broken on purpose and confirmed to go red,
  including the two that did not at first:

  - The sweep initially reported **3 survivors** that were no-ops, because it
    mutated `src/pages/` without rebuilding and the reachability test reads
    `dist/index.html`. A sweep that skips the rebuild manufactures
    confidence out of nothing; it now rebuilds before each run.
  - `.cm-btn` matched **two** rules carrying `min-height: var(--tap)`, so an
    unscoped regex matched the second and a mutation flattening the *base*
    to `min-height: 0` left the suite green. The assertion is now scoped to
    the first `.cm-btn {` rule.
  - Two further "survivors" were genuinely broken mutations — `.replace(x, 1)`
    against a class rendered on two rows — not weak tests, and the harness
    now asserts its own patterns matched.

  A sweep that cannot count its own kills reports success for a mutation that
  never landed, so `KILLS` and `TOTAL` come from one counter and any survivor
  exits non-zero.

- **`install.sh --astro`: the components are now installable at all.**
  Until this flag existed, `install.sh` shipped the three CSS layers and
  the two JS files — and **nothing from `src/astro/`**. The components are
  the largest part of this library and they carry the fixes that matter to
  a consumer: the 18×44 tap floor on the header's icon link, the phone
  burger, and the generated footer separator that cannot strand at the end
  of a wrapped line. The installer shipped the stylesheet that *styles*
  them without ever shipping them, so a consumer had no supported way to
  adopt them and hand-rolled a parallel implementation instead.

  That is not theoretical. `links.oem.ngo` — live, in production — is
  carrying the exact shape this library deleted in the entry below. Its
  footer emits separators as **elements** (`<span class="dot">·</span>`)
  inside a `flex-wrap: wrap` row. MEASURED in WebKit against the live site
  at 320/360/390/402/430 × {667,844}: **a line ends with a stranded `·` at
  10 of 12 phone widths**, and at 320×667 the footer renders three lines
  for three fragments. Its header is equally hand-rolled: the theme toggle
  measures **32×32** against this library's 44px floor, and the `<header>`
  carries **no `.cm-*` class at all**, so the scroll-spy and
  `[aria-current='page']` rules cannot see it.

  The drift checker could not name any of it, and that is the real lesson.
  `check-design-sync.sh` compares the five vendored files byte-for-byte and
  they genuinely are in sync where they exist — the defect lives in files
  the checker does not know exist. A check that only verifies what it can
  see is green precisely when the divergence moves somewhere it cannot
  reach.

  ```
  scripts/install.sh <project> --astro     # -> <project>/src/astro/
  ```

  **`config.ts` is the one file the installer will not overwrite.** A
  component copy is a vendored artifact: re-syncing it is the point, and
  drift is a bug. `config.ts` is the opposite — it holds the site's own
  title, author and email, so overwriting it would republish the
  library's placeholder identity over a real site on the next routine sync.
  It is kept, and the skip is **reported by name**, so "the installer ran"
  never reads as "the installer overwrote my site".

  **`CodeBlock.astro` was shipping untested.** The suite's shipped-file
  list was the only place the component set was written down, and
  `CodeBlock.astro` was missing from it — so it was invisible to the tests
  while the new installer copied it into every consumer. Both directions
  are now asserted: each listed component exists and is non-empty, **and**
  every `.astro`/`.ts` file in `src/astro/` is claimed by the list. Nine
  mutations in `scripts/mutate-install-astro.mjs` (8 killed, 1 documented
  expected survivor) cover the flag, the copy, the config protection, the
  re-sync and the completeness check.

- **A footer separator that cannot strand itself at the end of a wrapped
  line.**
  `.cm-footer__meta` is `flex-wrap: wrap`, and the separator between meta
  fragments used to be a `<span class="cm-footer__bar">·</span>` — its own
  flex item, like any other. So it could be the **last thing on a line with
  nothing after it**: `© 2026 @omiinaya ·` on line one, the fragments on
  line two. MEASURED in WebKit on the showcase: stranded at **320, 360,
  390, 402 and 430** — every phone width tried.

  The separator is therefore no longer an element. It is generated by the
  item it **precedes**, so it belongs to that item and the two can never be
  split across a wrap:

  ```css
  .cm-footer__meta > *:not(:first-child)::before { content: '·'; }
  ```

  Three details, each of which is a mutation in
  `scripts/mutate-footer-sep.mjs`:

  1. **`::before`, not `::after`.** An `::after` on `:not(:last-child)`
     also stops the separator being its own flex item, but it keeps the
     dot attached to the **preceding** item — so when that item ends a
     wrapped line the dot is still the last thing on it. Same bug, other
     position. A probe that only looked for a separator *element* reports
     the `::after` version as clean; only measuring the last item per
     visual line catches it.
  2. **`:not(:first-child)`**, so the row does not lead with a dot.
  3. **The glyph is asserted, not the property.** `content: none` is
     *declared*, so a `/content/` match passes it.

  The invariant this buys: a wrapped line may **start** with a separator
  and never **end** with one. `tests/verify-footer-sep-webkit.py` measures
  the rendered geometry at five widths and is proven to fail on the old
  markup (`REPRODUCED: 1 line ends with a stranded separator`).

  **`.cm-footer__bar` is deleted, not kept as a shim.** `sullen.sh` and
  `oem-portfolio` were the last two emitters; both are migrated and the
  class is gone. A back-compat rule for markup nobody ships is dead CSS
  with a comment explaining why it is dead — the exact thing the
  reachability check exists to refuse. Both consumers are now **in sync**
  per `check-design-sync.sh`, and oem-portfolio's own 30 tests pass.

- **A table for prose, because every article-shaped consumer hand-rolled
  one — and got a scrollbar under every table in the article.**
  `.cm-prose-table` — the table that lives *inside* a paragraph, as
  distinct from `.cm-table`, which is a data grid. This is not an
  imagined component: `hermes-articles` renders **397 markdown
  pipe-tables across 34 of its 35 articles** and had no library
  component for them, so its `index.css` carries a second implementation,
  `.article-content .table-wrapper`, with `min-width: max-content` —
  which forces horizontal scrolling on **every** table whether or not it
  needs one. Three decisions are measured rather than chosen, all in
  WebKit:

  1. **`table-layout: fixed`.** `width: 100%` on a table is *advisory*
     against the cells' intrinsic min-content width. On the six-column
     showcase fixture, `table-layout: auto` laid the table out at
     **1074px inside a 739px column** — 335px past the edge, at both
     860px and 1100px viewports. This is the one that matters: it is
     invisible in a screenshot of a narrow table.
  2. **`overflow-wrap: break-word`, and specifically NOT
     `word-break: break-word`.** The two sound interchangeable and are
     opposites in practice — `word-break: break-word` breaks *eagerly* at
     every character, producing rows of **44 lines**, one word per line,
     and a URL cell 60px wide and 1071px tall. Verified by A/B in the
     live page rather than reasoned about, because reading the source
     proves nothing about the cascade.
  3. **Below 760px each row stacks** into a labelled block, with the
     column name read from `data-label` via `content: attr()`. The
     breakpoint came from geometry rather than taste: the table has 0px
     of overflow of its own column at *every* width tested, so overflow
     is not the reason to stack — but six columns share 96px each at
     700px, and a sentence in a 96px column is a single unreadable line.

  Measured at 393 / 375 / 320 / 900px: **0px of overflow of the section's
  own column at every width**, stacking on the three phone widths, a real
  table at desktop, all 24 fixture cells labelled, and the long-URL cell
  broken inside its row rather than dragging the page wide.

  Two details that are load-bearing rather than decorative. The `thead` is
  **clipped**, not `display: none`d — a hidden `<th>` leaves a table of
  values with no headers for a screen reader — which is why `data-label`
  must be on every cell, and why the contract test that forbids `nowrap`
  everywhere else *skips the rule that clips it*, since `nowrap` is
  correct and necessary there. And there is **no `max-height`**: the
  article page owns the vertical scroll, so the data grid's 30rem cap
  would put a second scrollbar inside a paragraph and cut a table off
  mid-row.

  Twelve contract tests and **nine mutations, all nine killed, 0 no-op,
  0 survived**. The mutation harness is
  `scripts/mutate-prose-table.mjs` (`node scripts/mutate-prose-table.mjs`).
  Three of its safeguards exist because of defects it caught in the tests
  rather than in the component:

  1. **An unscoped mutation pattern rewrites the wrong rule.**
     `overflow-wrap: break-word` appears in five rules across
     `components.css` and `String.replace` only rewrites the first — so
     the mutation was landing on a different component and the
     `word-break` guard it was meant to exercise **never ran at all**.
     Every pattern is now scoped to a declaration only this component
     has, and the harness **refuses** to run a scoped pattern that does
     not match exactly once rather than reporting it as a kill.
  2. **A single-replace mutation cannot fail.** Stripping one of four
     `data-label`s still leaves three, so the check — which asks that
     *none* are missing — passed and the mutation looked harmless. It is
     now an explicit all-sites mutation.
  3. **A suite can go red for the wrong reason.** Each mutation names the
     substring of the expected check's failure, so a kill that happened
     to come from an unrelated failing assertion is reported as such
     instead of counting as proof. (The first version of mutation 3 did
     exactly that: the right check fired, but an earlier assertion inside
     it tripped first.)

  The kill counter is incremented in the same branch that prints `KILLED`,
  and the summary line is derived from that counter alone.

- **A breadcrumb, because two consumers each hand-rolled one and got it
  wrong three ways.**
  `.cm-crumbs` / `.cm-crumbs__link` / `.cm-crumbs__sep` /
  `.cm-crumbs__here` — the trail above a detail page. This is not an
  imagined component: `gantree` and `gantree-ui-icons` each carry a
  **byte-identical** 14-line copy of `.crumbs` / `.crumb-sep` /
  `.crumb-here` in `web/src/styles/global.css`, and nothing in this
  library owned the shape, so the copy was free to be wrong. All three
  defects were measured, not guessed:

  1. **No tap floor.** The hand-rolled row is bare text at `0.78rem`,
     which renders 12.48px tall against a `--tap` floor of 44px — a
     **31.52px shortfall on the row a thumb lands on first** when backing
     out of a page. Measured in WebKit at 393x852 with `pointer: coarse`,
     every `.cm-crumbs__link` is now exactly **44.00px**.
  2. **The separator was a live character.** `&rsaquo;` in a `<span>`
     sits in the text run between two destinations. It is now a
     `.cm-crumbs__sep` carrying `aria-hidden="true"`.
  3. **The current crumb was unmarked.** The hand-rolled last crumb is a
     `<span>` that merely differs in colour — invisible to a screen
     reader and in greyscale print, the only print mode this system has.
     It now carries `aria-current="page"`, the same attribute
     `.cm-header__link` already uses, asserted against that rule so a
     second private convention cannot grow.

  **The separator decision was reversed by measurement, and the first
  answer was wrong.** It shipped as a `::after` on the link, with a
  comment claiming generated content "leaves the accessibility tree
  entirely". A CDP read of `Accessibility.getFullAXTree` says otherwise:

      ::after on the link              link name `store›`   <- SPOKEN
      <span aria-hidden> in the link   link name `store`    <- silent
      <span aria-hidden> between links link name `store`    <- silent

  `::after` content is part of name-from-content, so the shape that reads
  as the clever one is the only one that gets announced, with
  `ignored: false` — not a reporting artifact. So the separator is real
  markup with `aria-hidden="true"`, which is what the consumer already
  had, and the library version earns its place on the floor, the wrap and
  `aria-current`. `tests/measure-crumb-separator-ax.py` keeps the three
  shapes comparable so this is not re-decided from memory.

  **A screenshot found what the geometry probe had half-measured.** With
  the separator as a sibling flex item it is its own flex child, so
  `flex-wrap` is free to break on either side of it: the 5-level trail at
  393px put a lone chevron at the start of row 2 and another at the end,
  and the wrapped row began at **left 56px instead of 40px**. Nesting the
  separator inside its link makes link+separator one unbreakable box;
  left edges went from `[40, 56, 107, 213]` to `[40, 107, 225]`, so every
  row now starts on the margin. It is still silent, because `aria-hidden`
  is what silences it and nesting changes nothing about that.

  The trail wraps rather than scrolling: a deep trail overflows a phone
  column, and the first crumb is the one guaranteed way out of the page.
  Verified at 393x852 (3 rows) and 375x667 (4 rows), plus desktop 1440
  (1 row). Both themes clear AA: crumb links 7.21:1 dark / 8.49:1 light,
  current crumb 16.16:1 / 18.09:1. 11 new contract tests, 11 mutations
  all caught and 0 no-op, including the inert-value mutant
  (`min-height: 44px` instead of `var(--tap)`) and the one that moves the
  separator back out of its link.

- **The header's icon link was 18px wide, and no test ever looked at it.**
  `.cm-header__icon-link` - the glyph link a header carries, the one that
  ships the GitHub mark with the link so the two cannot be separated - got
  its `min-height` from base.css's coarse-pointer element floor, and its
  WIDTH from the 18px inline `<svg>` it wraps, because nothing in the
  library sized the box. Measured on dev-blog at 390x844 in WebKit with
  `pointer: coarse`: **18x44**. The theme toggle beside it, a
  `.cm-icon-btn`, measured 44x44. Two controls in one header, one built
  for a finger and one not, and the tap-floor sweep was green the whole
  time because `cm-header__icon-link` was never on its list.

  The rule is now byte-identical to the one `.cm-icon-btn--bare` already
  had, and for the same reason - a floor satisfied on ONE axis is the
  defect, not the guarantee:

      @media (pointer: coarse) {
          .cm-header__icon-link { width: var(--tap); height: var(--tap); }
      }

  After: 44x44. `cm-header__icon-link` joins `INTERACTIVE` and
  `PINS_BOTH_DIMENSIONS`, so the existing sweep now asks the right
  question of it. Three mutations, all caught: the rule deleted, the rule
  reduced to one axis, and the rule set to an inert `8px` literal. That
  third one is the reason the check reads the `var(--tap)` reference
  rather than testing that a `width` was declared - `8px` is declared, and
  a value-shaped test would pass it.

  Found by re-syncing five consumers onto the current library and then
  MEASURING them, which is the argument for doing both: no consumer could
  report this, because every one of them vendors the same rule.

- **`.cm-section__title` shipped for rpm and was rendered nowhere.** The
  class was correct, in the stylesheet, and dead: the library's own suite
  reported it as unreachable CSS on a page that reaches all 270 others.
  rpm had meanwhile hand-written the whole block eighteen times, and the
  showcase had its own third spelling. So the missing thing was never the
  class - it was an OWNER. `<SectionHead>` is that owner, and it is the
  same shape rpm writes by hand:

      <div class="cm-section">                 <-- the panel
        <SectionHead title="OIDC Providers" sub="…">
          <span slot="action"><button class="cm-btn">Add</button></span>
        </SectionHead>

  The 26 showcase section headings were converted to it, which is what
  makes both classes live: measured in WebKit at 375/390/1440, 26 titles
  and 22 subs now render, and the scale genuinely separates - page title
  31.2px, section title 18.4px. Before this the two were both 32px/w700,
  which is why the scale looked one-step-only on the one page that should
  show it.

  * `sub` is a SLOT, not a string prop, and that is measured rather than
    preferred. 14 of the 22 section ledes carry a real `<code>` element
    for a class name; a string prop would have printed the tag as visible
    text. A test asserts the element is live AND that no escaped markup
    leaked in, so the choice cannot be quietly reverted.

  * `--head-h2` is now a token. The class sized itself from a literal
    `1.15rem`, so the step between a panel heading and a page title could
    not be retuned without editing a rule instead of a scale. The test
    asserts the `var()` reference, not the presence of `font-size` -
    a literal satisfies the second and misses the first.

  * The `level` prop exists because rpm renders one of these as an `h3`
    inside a dialog; a component that hardcodes `h2` silently breaks the
    document outline of every consumer that needs a different one.

- **A selector LIST is one rule, and two glyph tests were reading it as
  none.** Pairing the alert and toast severity glyphs into
  `.cm-alert--ok .cm-alert__mark::before, .cm-alert--ok .cm-toast__mark::before { … }`
  is smaller, valid CSS, and it broke `status is never carried by colour
  alone` and `the variants are the same three as .cm-alert` at the same
  time: both read `selector {`, so the comma inside the list made the
  alert half invisible. The page rendered perfectly in WebKit - the guards
  were measuring their own reading, not the browser. The glyph rules are
  now one selector each, and the tests walk selector lists via
  `declForSelector`, which is what the variant test in this repo already
  did for exactly this reason.


- **oem-log's header is the library's, and it was 58px too tall.** The
  rows migration left ONE second implementation of the design system
  standing in that project: 170 lines of scoped CSS in a single
  component, re-implementing the sticky bar, the brand, the
  pipe-separated nav, the theme toggle, the GitHub link and three
  breakpoints. Two of its rules were measurable defects at 390x844 in
  WebKit --

    the header was 121px tall, because the nav WRAPPED onto a second
    row below the brand and nothing stopped the wrap. 63px after.

    the theme toggle measured 32x44 -- a pill. `base.css` gives every
    button `min-height: var(--tap)` on a coarse pointer, and the
    hand-rolled toggle declared only width and height, so half its box
    came from the floor and half from the glyph box. That is precisely
    the failure `.cm-icon-btn--bare` exists for, in a site that had
    never adopted it.

  It also decided "which link am I on" by hand, in a `.nav-active`
  class this library cannot see. `<HeaderLink>` owns that decision and
  normalises the trailing slash, the query, the hash and the site base
  before comparing, so `/blog` stays current on `/blog/` and on
  `/blog/a-post`.

  Three of the WebKit checks that guard this were wrong before they
  were right, and all three failed the same way -- by reporting a
  phantom defect -- so they are worth naming:

  * Counting a WRAPPED header by the distinct top edges of its children
    returned 2 on a correct one-row header, because a closed drawer
    keeps its links in the DOM at height 0 and every one of them
    reports `top: 0`. That is a phantom row. Filter to children with
    height > 0 and the count means rows a reader can actually see.
  * "the current link is underlined" failed on the base rule's `none`,
    read from a 0x0 element inside a closed drawer. Computed style on a
    hidden element describes nothing. That claim is asserted at desktop
    width, where the nav is a row and it is true.
  * "the header stays pinned" passed on a page that had not scrolled.
    `scrollTo` clamps, so a 353px document asked for 600 lands at 0 and
    the header is never given a chance to move. Assert the document
    ACTUALLY MOVED before asserting the header stayed put.

  The mutation harness shipped the same disease and is fixed the same
  way: it printed `KILLED` without incrementing the counter, so six real
  kills reported as "0 killed", and it filed a mutation that broke the
  build as a NO-OP because the preview stopped answering. A compile
  failure is the strongest kill available and is now recorded as one.
  Final count: 15 contract tests, 124 WebKit checks, 9 mutants killed,
  0 missed, 0 no-op.

- **oem-ngo-brand is a consumer, and adopting the library fixed a
  contrast failure in both of its themes.** It is the first `--flat`
  consumer: plain HTML at the project root, no `src/` tree. Both of its
  pages hand-declared the token set, and the copy they carried failed
  WCAG AA for body text in dark AND light -- `--ink-faint` at `#555555`
  on `#0a0a0a` is 2.66:1, and `#8a8a8a` on `#fafafa` is 3.31:1. The
  library's own values are 5.81:1 and 4.96:1. The migration deletes
  those declarations rather than moving them, so the pages now inherit
  the contrast the library already fixed and no longer have a copy to
  go stale.

  Their hand-rolled theme write is gone too, replaced by the library's
  canonical FOUC guard loaded verbatim as the first node in `<head>`.
  The old one ran a single line of script and read no storage key at
  all, so a visitor who had chosen the light theme got exactly the
  dark flash the guard exists to prevent -- the bug the guard's own
  header records for this project by name.

  Migrating it required fixing `check-design-sync.sh` first: it had two
  defects that made every `--flat` consumer report "in sync". See the
  entry below.

- **The drift checker could not see the `--flat` layout it documents.**
  `install.sh --flat` is the documented install for a project with no
  `src/` tree, and two defects made every such consumer report the same
  comfortable lie.

  `js_dir_for` stripped the project root with `${d#"$t"/}`, which
  returns its input UNCHANGED when there is nothing to strip -- and in
  a flat install the vendored JS directory IS the project root. Every
  lookup became `$t/$JD/cli-mono.js` = `/a/b//a/b/cli-mono.js`. Measured:
  both JS files of a byte-identical flat install reported MISSING,
  alongside a recommendation to re-run `install.sh`, which would have
  written a second, unserved copy under `src/js/` and left the served
  one just as invisible.

  The reachability scan -- the pass added because dev-blog vendored the
  whole library and loaded none of it -- walked `$t/src` for
  astro/ts/js/css/mjs. A static project has none of those: its pages
  are plain `.html` at the root, so the source set came back empty and
  the entire pass was skipped. A flat consumer could vendor the
  library, load none of it, and pass every run: the dev-blog bug again,
  in the one layout the checker could not see, silent for the whole
  life of the flag. Scanning `$t` needs `-prune`, or the sweep walks
  `node_modules` and times out at 180s; it now runs in 76s.

  Two more defects surfaced with it. A guard INLINED verbatim -- which
  is what the guard's own header recommends, and what spacetime-rpm
  ships -- puts no filename on the page, so a name-only match called a
  shipped, wired guard UNREACHABLE; it is now matched by a signature
  generated FROM the guard source, so it cannot rot out of agreement
  with its own file. And naming the guard in a COMMENT is not loading
  it, so HTML comments are stripped from the blob before the check asks
  what a page actually wires up.

  394 tests (was 393). The mutation harness reports 13 killed, 0
  missed, 0 no-op -- including six new mutants, and two pre-existing
  ones that had gone NO-OP against this cycle's edits and would
  otherwise have read as passes.

- **A consumer the drift checker could not see was serving a runtime 175
  lines behind the library.** `oem-cdn` compiles its admin assets into the
  binary with `include_str!`, keeps the vendored layers at `web/oem-ui/`
  and names the runtime `runtime.js` after its own asset route. Every
  discovery path in `check-design-sync.sh` was keyed on the installer's
  LAYOUT -- a directory called `cli-mono`, files called `cli-mono*.js` --
  so the project was reported MISSING five files it actually ships. That
  is the crying-wolf end state, and it was also burying the real defect:
  `GET /admin/oem-ui/runtime.js` returned HTTP 200 with a runtime missing
  `initTooltipClamp`, `initMeasureReadout` and `pxOf`. Measured at 175
  differing lines.

  Discovery is now by CONTENT: a vendored layer is the library's file,
  wherever it is and whatever it is called. The filename survives as a
  FALLBACK, not a replacement, because a shadow copy truncated to one
  line shares 0% of the library's lines -- a copy named after the library
  is a claim about the library, and an unresolvable claim is a failure to
  name rather than a file to skip in silence.

  A renamed copy is ADOPTION and passes when it is byte-identical; only
  the drift is a failure, and it is reported on the renamed path. A
  correct consumer must pass, because a checker that fails one teaches
  the reader to ignore it.

  The generalisable lesson is the one this repo keeps re-learning: **a
  whitelist of paths is a hole, and replacing a name check with a
  content check is not automatically safer.** The two signals fail in
  opposite directions -- the name finds a copy that was destroyed, the
  content finds a copy that was renamed -- and a rewrite that keeps only
  one of them is a silent regression wearing the costume of a fix. 4/4
  mutants killed, including the one where the drift is reported but the
  exit code is not set, which survives a status-only assertion because
  an unrelated verdict already holds the exit non-zero.

- **The log table's sticky header was not sticky, and a green test said it
  was.** `position: sticky` on `.cm-table th` was asserted for a full cycle
  while the header visibly rode the page down. The cause: `overflow-x: auto`
  on `.cm-table-wrap` computes `overflow-y` to `auto` as well (only `visible`
  is forced to the other axis), so the wrapper is a scrollport on BOTH axes
  and `th` is sticky to the WRAPPER -- which only ever scrolls sideways, so
  there is nothing to stick to. Measured in WebKit at 393x852: 27px of page
  scroll produced exactly 27px of header drift.

  Viewport-sticky inside a horizontally scrolling ancestor is a CSS
  constraint, not a WebKit quirk, so the fix makes the wrapper a real
  vertical scrollport: `.cm-table-wrap` gains `max-height: var(--table-max-h,
  30rem)`. Header drift is now 0px at both 393x852 and 375x667.

  The lesson generalises past tables, and it is the sharpest one recorded
  here: **asserting the CAUSE, not the EFFECT.** `position: sticky` is the
  effect, and it is exactly the thing that lied. A CSS-text test can read a
  correct-looking value off a rule whose layout is broken. Assert the
  property that makes the effect possible, and measure the effect in the
  engine (`tests/verify-table-webkit.py`).

  The showcase log grew from 3 rows to 12 because a sticky header on a
  table that fits is a sticky header nobody has tested. That is now a test
  too. 4/4 mutants killed, including `max-height: none` -- declared, but
  inert, which is the mutation a value-shaped test misses.

- `check-design-sync.sh` now distinguishes syncing a file from ADOPTING it.
  Importing `components.css` is a claim about a filename; it says nothing
  about whether a page emits a class the file defines. `dev-blog` imported
  all three layers and rendered no `.cm-header` at all -- its header is
  built from its own un-prefixed classes. It is now reported as a note,
  because using your own header is a design choice, but the gap between
  "in sync" and "adopted" is no longer silent.

- The published site is the BUILD, not the repository. Pages was configured
  `source={branch: master, path: /}` while the deploy workflow used
  `actions/deploy-pages`. Those are two incompatible publishing mechanisms:
  classic Pages served the repo root, so GitHub rendered `README.md` as the
  homepage and the Astro build was never served at all. Every workflow
  reported success for three days while `ui.mrx.sh` showed a page with no
  `<header>` and a title from a commit before the mobile-drawer fix.
  `build_type` is now `workflow`, and `tests/verify-live-deploy.py` asserts
  the deployed bytes rather than trusting a green run.

- The mobile drawer is ONE column at every viewport height. `.cm-header__links`
  is `flex-direction: column` but inherited `flex-wrap: wrap` from the bar
  rule, and on a column that wrap runs ACROSS. When the 16 rows stopped fitting
  the panel's height they broke into a second column at x=179, and the panel is
  only `min(86vw, 320px)` wide, so `layout`, `forms`, `auth` and `readme` landed
  outside it -- unreachable, and `scrollHeight == clientHeight` meant the drawer
  could not scroll to them either. Measured at 402x667: 12 rows in column one,
  4 stranded. The trigger is HEIGHT, not width: the list needs 869px of panel,
  so any viewport under about 800px tall wrapped, which is most phones once
  Safari's chrome is counted. `flex-wrap: nowrap` makes the single column
  `overflow-y` scroll, which the panel already allowed.
  `tests/verify-drawer-column.py` drives WebKit over 5 widths x 10 heights and
  reads the number of distinct left edges from the DOM, so a wrapped column is
  measured rather than eyeballed.
- Added the shadcn **outline button** (`.cm-btn--outline`: the border is the
  body, hover fills with ink and inverts the text) and a native
  **range slider** (`input.cm-slider`) — framed rail, square thumb, fill
  mirrored to `--cm-slider` at boot and on `input`, readout mirrored to a
  sibling `<output>`. Everything is measured, not asserted from source: the
  harness decodes its own screenshots because WebKit answers
  `getComputedStyle(el, '::-webkit-slider-*')` with empty strings. 8/8
  seeded faults killed.
- **The suite now reports at the end of the file.** The verdict used to print
  in the middle, so every check appended after it — the rhythm block, then
  anything a later batch added — ran but could neither be counted nor fail the
  run. 8 checks were silently dead; they are counted now (514 → 522).

- Added `.cm-hovercard` (panel hidden with `visibility` at rest, opened by
  `:hover` **and** `:focus-within`) and `.cm-input-group` / `__addon` (one
  control with a single collapsed seam). The seam is collapsed on the addon,
  not the field: the base input rule is (0,3,1) and a group selector would
  lose that cascade. 5/5 seeded faults killed in WebKit.
- The suite verdict is now an `exit` handler instead of a line of output in
  the middle of the file, so checks appended as it grows are always counted
  and can always fail the run. One check it had been hiding (the flat
  consumer drift case) surfaced immediately and passed on re-run.

- Added `.cm-otp` (six-cell OTP: digits replace-and-advance in `keydown`,
  Backspace clears before it retreats, a pasted code fills the group) and
  `.cm-command` (palette inside the native `<dialog>`: substring filter,
  groups that hide when empty, a roving row mirrored to
  `aria-activedescendant`, and a query that never survives a reopen).
  The cell rule is a descendant pair so it beats the base `input` rule at
  (0,1,1); an explicit `[hidden] { display: none }` is required because
  the item rule's `display: flex` outranks the UA's. 31/31 WebKit checks,
  9/9 seeded faults killed.
- Added `.cm-carousel`: a horizontal scrollport with snap, arrow/mark controls that disable at the ends, tap-sized page marks and arrow keys that move exactly one slide (the UA only line-scrolls a focused container).
- Added `.cm-stepper`: an `<ol>` of steps with done/current/future states, a connector between steps that collapses to a stacked row on narrow screens, and opt-in click-to-move via `data-cm-stepper`.
- `fix: the stepper connector targeted `.cm-step:not(:last-child)`, which can never match - each button is the only child of its own `<li>` - so the first version shipped with no connector at any width.
- `fix: carousel landing coordinates came from `slide.offsetLeft`, measured against a positioned ancestor 40px away at 402px; scroll-snap had been quietly rescuing every wrong landing.

- Added `.cm-popover`: a sharp card on the platform `popover`. The top layer,
  the focus return, Escape and the light-dismiss are the browser's; the runtime
  owns only alignment - left-aligned to its trigger (the POP_SEL in the
  dropdown's toggle handler gained the card, so the one handler covers both),
  flipped above when it will not fit below, clamped inside the gutter. The card
  element starts with `pointer-events: none` because the UA's
  `[popover]:not(:popover-open) { pointer-events: none }` is in the UA
  stylesheet, which author styles always beat.
- Added `.cm-combobox`: an input over a listbox, filtering as you type, with
  an active row mirrored to `aria-activedescendant`, an Enter/click choice
  that fires `cm:change`, and a list that is `display: none` at rest (the
  option rule's `display: flex` outranks the UA's `[hidden]`). The committed
  value comes from `data-value` falling back to the label span, never from
  `textContent`: a row carries a hint, and the hint is not the value.
- `fix: an anchored card stopped 276px short of its trigger during a long
  smooth scroll`. The re-anchor was debounced through `requestAnimationFrame`,
  and the callback that eventually ran still had the page's old position in
  it - the last scroll event of a 26,000px jump arrived at scrollY 520. It now
  anchors on the event, and the trailing frame loop built as belt-and-braces
  was deleted once mutation testing showed removing it changed nothing: an
  unproven rAF running for the life of an open card is a cost, not a fix.
- `fix: a choice re-opened the list it had just closed` (WebKit does not blur
  a focused field on an outside click, so focusing back fired `filter()`), and
  `fix: the value read the whole row including its hint` (`deno 2secure`).
- Popover + combobox: 18/18 WebKit checks, 10/10 seeded faults killed (9 in
  the harness, 1 in the contract suite).

- Added `.cm-ctx` (context menu) and `.cm-menubar` / `.cm-menubar__trigger`
  / `.cm-menubar__menu`. Both reuse the dropdown's panel and rows; they
  differ only in WHERE a panel opens and how the keys walk. The context
  menu opens at the POINTER - clamped to the viewport - and closes on an
  outside press, Escape or scroll. It is `popover="manual"` because light
  dismiss closes the interaction the menu was born in: measured in WebKit,
  the panel opened at 2,469ms and the right-click's `mouseup` closed it at
  2,471ms. A manual popover also gets no focus return, so the runtime
  stashes and restores it, and the context-menu key (no pointer: 0,0)
  anchors to the focused element. The menubar walks its words with
  Left/Right/Home/End, opens with ArrowDown, and while a menu is open walks
  to the NEIGHBOURING menu instead of the items; panels hang from the left
  edge of their word and `aria-expanded` is mirrored onto the trigger
  because the platform does not manage it on `[popover]`.
- `fix: the pointer menu opened 25,836px down the page` - the branch that
  replaced `pinPopover()` for context menus set up dismissal and never
  called `anchorPopover()`, so the panel sat at its static position.
- `fix: the menubar's first pass could not be walked at all` - the vm test
  double answered `querySelectorAll` with `[]`, so the trigger lookup that
  now compares `[popovertarget]` values (rather than building a selector
  that needs escaping) found nothing and every fake menu stayed unanchored.
- 16/16 seeded faults killed (14 WebKit, 2 contract-suite).
- Added `.cm-tree` (with `data-cm-tree`) and `.cm-resizable` panels
  (`[data-cm-resize]`). The tree keeps NO state of its own: open/closed
  is native `<details>`, clicks and `aria-expanded` included, and the
  arrows expand a branch by calling `.click()` on its summary rather
  than assigning `open`, so a consumer listening for clicks hears the
  keyboard too. What the runtime adds is what the platform lacks -
  arrows walking VISIBLE rows with one roving `tabindex`, ArrowRight
  opening a closed branch and landing on its first child (stepping
  inside when it is already open), ArrowLeft closing or stepping out to
  the parent. "Visible" is `checkVisibility()`, not `getClientRects()`:
  WebKit lays out rows behind a closed branch (they report a perfect
  rect) while painting nothing, so the cheap test walks the cursor into
  the dark - the harness steps over a closed branch to prove it. Leaves
  are real links and share the summary's row class; indentation comes
  from nesting, never a depth written into a style.
- The resizable seam turns ONE knob, `--cm-resize`, into both the
  painted split and `aria-valuenow`, read from the same `pct` in the
  same statement, so the handle cannot describe a layout that is not on
  screen. The drag uses pointer capture (mouse, pen and touch are one
  path) with `touch-action: none`; the axis comes from the group's
  `flexDirection`, so under 640px the panels stack, the seam turns
  horizontal, the same number measures height, and `aria-orientation`
  flips to match. Keyboard steps are 16px - a pixel step is the same
  gesture at any width - and Home/End jump to the declared range.
- Measured the reduced-motion trap: the house guard sets every
  transition to `0.01ms`, which is instant for a person but not for a
  synchronous computed-style read, so the first harness run measured
  the START value of a change it had just made and called a working
  component broken. The harness now settles a frame after each
  gesture - and that measurement bug is exactly what the `0.01ms`
  transition hides from anyone who writes the same test.
- 24/24 WebKit checks; 16/16 seeded faults killed.

- Added the calendar: `.cm-cal` with `[data-cm-cal]`, one mode each for
  single and range. The month is a real `<table role="grid">` of
  `<button>` days - focus, activation and the cell semantics are the
  platform's - and the runtime redraws it from `data-cm-cal-month` on
  every change, one roving tab stop over the days actually visible.
  Arrows walk days and weeks, Home/End take the Sunday and the Saturday,
  PageUp/PageDown move a month under the same date (Shift: a year),
  Escape clears; Enter and Space are the native button click, not our
  code. The range has DayPicker's three transitions - a pick on a
  complete range starts a new one, an open start takes the next pick as
  its end, a pick before that start re-anchors - and hovering an open
  start previews the days between. Disabled dates are `aria-disabled`
  (reachable with the arrows, declined by `calPick`), today is read from
  the clock at render, and selection is reported three ways: ARIA, the
  `data-*` the markup reads back, and the inverted cell.
- The grid's pitch is DECLARED, not negotiated: `width: calc(var(--tap) *
  7)`. Asked for `max-content`, the table answered 316px - cells
  computing to 45px with a 44px day inside - and a card that hugs a
  stretched table still showed the drift. The harness now draws the card
  at 420px and asserts the pitch does not move.
- `fix: a pick dropped focus to <body>` - `calRender` REPLACES the picked
  button, so without `calFocus(cal, iso)` every click left focus on the
  document and the next arrow key landed nowhere. Caught by the harness
  assertion "the pick that rebuilt the grid kept the focus on the day".
- `fix: the hover card hung 8px off a 320px viewport` - the panel sits at
  `left: 0` of a wrapper it did not choose and pure CSS cannot clamp, so
  `document.scrollWidth` read 328 at a 320 viewport on the showcase's own
  page (menus already clamp in `anchorPopover`; this is that rule for a
  panel that never opens through JS). `cmClampHovercards` runs at init and
  on resize; a consumer with no JS keeps the CSS-only behaviour.
- `fix: the showcase scrolled sideways at 320px` - two causes: the hover
  card above, and a page-level overflow in older sections that predates
  this batch (hiding almost ANY section clears it; measured, logged, not
  yet pinned - flagged separately rather than papered over).
- The harness pins `scroll-behavior: smooth` off for its run: with smooth
  scrolling, Playwright can measure a day, have the page still scrolling
  when the press lands, and click a cell that moved - measured as a click
  on `2026-10-20` that changed nothing while the next click worked.
- 34/34 WebKit checks; 21/21 seeded faults killed.

- Added the drawer: `.cm-drawer` on top of the bottom sheet - a 44px grab
  strip with a square-ended bar, pointer-captured drag on the HANDLE only
  (a body gesture would fight the content's scroll), straight-line
  transform with no easing, and one decision at release: past 96px or 40%
  of the sheet's height the native `close()` runs - focus restored by the
  platform - and short of it the sheet snaps home. An upward pull clamps
  at zero; a `close` listener scrubs the inline transform so Escape
  mid-drag cannot leave the next open hanging mid-screen. The body clears
  the home indicator via `env(safe-area-inset-bottom)`.
- Added the field wiring contract (`cmInitFields`): generated `id`/`for`
  when missing (consumer ids win), `aria-describedby` MERGED - never
  replaced - so a hand-written hint keeps its slot while help and error
  nodes join it, and `aria-required` only where a native `required` is
  absent. It runs at init and on the documented `cliMono.init(document)`
  path a SPA calls after its commit; the observer itself is bounded on
  purpose (a document that already has library markup arms nothing).
- `fix: every static dialog specimen painted nothing` - the previews are
  `<dialog>` elements laid out in the page (`position: static`), which the
  user agent still hides as `dialog:not([open])`. The sheet section has
  been describing four invisible dialogs. `cm-dialog--spec` re-shows them,
  and the harness reads height so it cannot regress silently.
- The 320px width oracle changed from "first read of `scrollWidth`" to a
  settled measurement: this page reports +8px of sideways extent on a
  fresh load in an EMPTY zone (reproduced on the previous batch's build,
  so it predates this one; one invalidation of the overlays head-row
  collapses it for good). What the harness now asserts are the truths a
  user can feel - the settled width, and `html { overflow-x: hidden }` so
  the strip that cannot be seen cannot be panned either.
- The runtime-readiness wait replaced blind timeouts: `networkidle` can
  fire while the bundle has not yet executed, so the harness waits for
  the `cm-js` hook the runtime itself sets instead of guessing at
  milliseconds.
- The preview frame needed two more passes before it was honest: with the
  sheet modifiers stripping side borders and claiming 100% width, the
  in-flow preview read as two hairlines instead of a dialog (vision
  review), and its fixed `height`/`max-height` cropped the body text
  mid-line. `cm-dialog--spec` now restores all four borders, bounds the
  width, centres the block - and the specimens lost their fixed heights,
  with a harness assertion that no preview's scrollHeight exceeds what it
  shows.
- 34/34 WebKit checks; 21/21 seeded faults killed (20 WebKit, 1
  contract-suite - the safe-area rule, which `env()` makes invisible to a
  desktop harness).

- Added the date picker as a **composition, not a new mechanism**: the
  calendar sits in a `[popover]` panel wearing the `.cm-popover` frame,
  so anchoring, `aria-expanded`, light dismiss and Escape are the
  popover machinery already in the library. What a composition owes is
  the two things neither half knows, and both live in `calPick` - the
  one path a pick takes: the picked day is written into the input as ISO
  (read back AFTER the pick, so re-clicking the selected day clears
  it), and a completed pick closes the panel while month navigation
  never reaches that branch. `popovertarget` on the caret is
  declarative; the FIELD is bound by `cmInitDatepickers` because
  MEASURED in WebKit a UA only invokes a popover from an element with an
  activation behavior - clicking the readonly input with the attribute
  set opens nothing.
- Added the scroll area: `overflow-y: auto`,
  `max-height: var(--scroll-h, 18rem)`, `overscroll-behavior: contain` -
  one knob, the box scrolls its own content, and the end of the list
  cannot drag the page behind it.
- `fix: the calendar could not fit a 320px screen - pinned at last`. In
  `table-layout: fixed` the FIRST ROW defines the columns, so
  `th { width: var(--tap) }` made the grid refuse to be narrower than
  seven taps no matter what its own width said: MEASURED 309px inside a
  240px card, 362px right edge on a 320px screen, clipped. Below 360px
  the columns now follow the table (`calc(100% / 7)`) and the days
  follow the columns (`min(var(--tap), 100%)`); everything wider keeps
  44px columns to the pixel. The grid FITS instead of scrolling a card.
- `fix: the phantom scrollWidth is pinned, not just tolerated`. The
  328-at-320 that two batches of oracles tripped over was the hover card
  clamp: it pins the panel to the viewport's right gutter (312), but
  `body.scrollWidth` measures the ABSOLUTE layout edge -
  wrap.left + padding + extent = 328 exactly. It was never scrolled
  (`html` clips x) and never seen (the clamp had moved it), but it was
  always there. Below 360px the panel stops claiming 18rem and sits
  inside its column, so the showcase now measures **320 at 320**.
  Two calendar oracles that had to be softened to admit the old design
  were re-derived: the card must be a scroll CONTAINER
  (`overflow-x: auto`, not merely scrollable-looking), and the clamp is
  observed by its fingerprint (`style.left` rewritten).
- The shadcn/ui catalog was re-audited at 64 components: **56
  implemented, 8 declined by decision** (six conversation/AI-family
  components, Chart as a Recharts wrapper, Direction as an RTL helper),
  with Navigation Menu - the one substitution - landing as the rail +
  sticky header. The mapping lives in the README under *shadcn/ui
  parity status*.
- Proven: suite 547/0; datepicker 17/17 WebKit checks with 13/13 seeded
  faults killed; calendar 34/34 with 23/23 killed (the two new mutants
  are the tiny-viewport rules - each killed by the fitting oracle).

## Batch 14 - the drawn shortcut, the toast vocabulary, the sticky chrome

A feature-level parity audit (fetch each shadcn doc page, diff its
documented behaviour against this repo with file evidence) found that
several promises on this page were drawn but never kept. This batch
pays them down:

- **`⌘K` / `Ctrl+K` is wired, not decorative.** One global `keydown`
  guards on `metaKey || ctrlKey`, `preventDefault`s so the browser's
  own quick-find stays out of it, and toggles the palette through the
  same `showModal()` path as its trigger. The palette's existing
  `close` listener clears the query, so a keyboard close leaves the
  next open starting clean. Grep for `metaKey` found no handler
  anywhere before this - the glyph was a promise the page could not
  keep. (`⌘B` is deliberately not bound: nothing in this library owns
  a global sidebar toggle yet, and inventing one for a kbd chip would
  be another promise in search of behaviour.)
- **The toast vocabulary is complete**: `info` (quiet `ℹ`) and
  `loading` (a spinning `↻` - the one mark that moves - with
  `aria-busy`), an `action` option whose button speaks `cm:action`
  while the node is still mounted, `duration` overrides, the explicit
  `{ sticky: true }` opt-in to no timer, and `toast.promise` - one
  node through loading -> ok/err instead of three racing toasts.
  Both new marks are EMPTY spans with CSS-injected glyphs (the
  house's own rule), and the spin joins the one reduced-motion block.
- **The dialog's head and foot stick to the dialog's own edges.** The
  dialog is the scrollport, so a long body scrolls between a title
  that stays and actions that stay reachable - shadcn's documented
  sticky behaviour with no consumer CSS.
- **Five hand-written toast specimens were carrying dead ×
  controls**: `initToasts` binds `[data-cm-toast]`, and the authored
  specimens lacked the attribute. They carry it now, and the contract
  counts bindable == specimens so the gap cannot reopen silently.

Proven: suite 549/0; `tests/verify-shortcuts-toast.py` 16/16 WebKit
checks (toggle + focus + query reset, both severities, action edge +
retirement, promise through success and failure, sticky outliving the
six seconds, headDelta/footDelta at exactly ±1 under a 500px scroll)
with 18 mutants killed (mutator: `tests/mutate-shortcuts-toast.py`).

## Batch 15 - the utils pair (scroll-fade, shimmer) and validating forms

Three areas the feature-level audit called PARTIAL are now honest:

- **scroll-fade**: a mask driven by `animation-timeline: scroll(self
  ...)` off the scrollport's OWN position - no listener, no jank.
  One registered number (`@property --sf-p`) interpolates the edge
  stops; edge modifiers (`--t --b --l --r --s --e`), px size steps,
  `--none`, and a static rest-state fallback where the timeline is
  unsupported. Every `.cm-table-wrap` wears `.cm-scroll-fade-x` now,
  replacing the hardcoded gradient that existed for the same measured
  reason (806px of table in a 308px box, no scrollbar hint).
- **shimmer**: a `color-mix(currentColor)` sweep clipped to text
  behind a `background-clip` @supports gate (unsupporting engines
  keep plain text - never transparent text), `--once/--reverse/--none`
  modifiers, three knobs as custom properties, and the animation
  listed in the one reduced-motion block.
- **validating forms**: `form[data-cm-validate]` runs the browser's
  own `checkValidity()` and renders shadcn's documented behaviours -
  `aria-invalid` + `data-invalid` + message in `.cm-field__error` +
  first-offender focus + polite count. Modes map to their table
  (submit default, blur, input). `novalidate` keeps one voice;
  success toasts; reset clears. No schema library, no re-implemented
  email regex.

Proven: suite + `tests/verify-forms-fade.py` WebKit checks
(scroll-linked `--sf-p` actually moves with the scroll, static
fallback mask, shimmer clip/color/animation, reduced-motion emulation
turning the sweep off, the full submit/fill/reset/blur validation
flows), and suite 550/0 + WebKit 17/17 + 23/23 mutants killed
(mutator: `tests/mutate-forms-fade.py`).

## Added

### Batch 16: the conversation family, attachment, questionnaire

**Bubble, message, marker** - shadcn's chat trio as pure composition,
no runtime. Seven bubble tones as border/ink treatments (base = strong
inverted default, `ghost` full-width, `danger` with the house
double-rule), the documented 80% cap as `--bubble-max`, edge-anchored
reactions announced once as a single `role="img"` image, `cm-msg` with
a bottom-anchored avatar and header/footer that follow the side,
groups with the empty-avatar rhythm, and `cm-marker` inline / bordered
/ labeled-separator (icon `aria-hidden`, author-supplied role,
composing `cm-shimmer` on the typing indicator).

**Attachment** - the composed file card: media/content/actions, a
full-card trigger painted above the content and below the actions, five
upload states (shimmer in flight, double-rule on error, reason kept in
text), three sizes, two orientations, an image variant, and a snapping
`cm-attach-group` composing `cm-scroll-fade`.

**Questionnaire** - `data-cm-quiz`, the house's second init-owned
runtime: `fieldset`+`legend` items, named progressbar, native
radio/checkbox keyboard preserved, freeform input beside fixed choices,
letter/number shortcuts, explicit skip, validation that jumps to the
first unanswered required item (focus follows), and a submit that
toasts then wipes with a full `form.reset()`.

Proven: suite 552/0; `tests/verify-chat.py` (WebKit, 12 checks) with
a 12-mutant run (`tests/mutate-chat.py`, rc 0); `tests/verify-attach-quiz.py`
(WebKit, 14 checks) with a 22-mutant run (`tests/mutate-attach-quiz.py`,
rc 0). The vision pass corrected three real defects: the error frame is a
true double rule (border line + `outline-offset: -4px` companion, proven
by pixel profile), the action pair keeps 8px between 44px targets, and
the stacking contract now enforces ONE owner (DOM paint order, no
`z-index` ladder).

## Added

### Batch 17: message scroller

Completes the chat family (6/6). `data-cm-scroller` (init-owned):
labelled focusable viewport mirroring `data-scrollable` /
`data-following` / `data-current-anchor`, inert jump controls
(`tabindex=-1` + `data-active=false`), `scrollToMessage` with a peek of
the previous turn, `role="log"` content, `content-visibility` rows,
live-edge pinning through a ResizeObserver, outline-driven
`data-track-visible` intersection tracking, and `data-start-at-end`
so the frame opens at the live edge with no flash.

Proven: suite 553/0 (the source contract pins roles, mirrors, the
observer list and the phone type-floor), `tests/verify-scroller.py`
(WebKit, 11 checks) with a 16-mutant run (`tests/mutate-scroller.py`,
rc=0). Three findings shaped the final shape: the one-shot pin at bind
raced `content-visibility` intrinsic sizing and stranded the frame
mid-log (fixed by a bounded re-pin loop that stands down for any scroll
it did not ask for), the outline must live INSIDE the frame for the
jump click and the aria-current highlight to exist at all, and the
late-markup watcher only arms on a cold document - so that proof loads
the library blank and lets the scroller arrive, instead of asserting a
surface the library deliberately never watches.

### Batch 18: dropdown depth

Submenus, checkbox/radio items, shortcut hints, a fixed icon slot,
group labels and per-menu typeahead, all composing the one existing row
instead of a parallel implementation. Delegated from the document, so no
init path changes.

Second pass, driven by the mutation run and the vision gate rather than
by the happy path:

- **Left was a dead key.** `closeSubmenu` looked the panel owner up by
  `aria-controls`, which the trigger never carried (only `popovertarget`),
  so with focus on a parent row it returned false and did nothing - the
  key reached the handler, `defaultPrevented` stayed false, and nothing
  moved. Rewrote it to step one level per press: the deepest open
  descendant closes first, then the menu itself, with a `popovertarget`
  fallback so the library never depends on markup it does not own.

- **The submenu rendered on top of its parent** - same left edge, wider
  box, the parent's border crossing its rows. Two causes: the nested
  panel inherited the parent's `right: 0`/`top: calc(...)` anchor plus a
  12rem min-width it did not need (content is 104px), and top-layer
  insets do not resolve the way the CSS assumed. Placement now lives in
  `anchorPopover`'s submenu branch - the same fixed, viewport-coordinate,
  clamped mechanism every other panel uses - and a second placer was
  deleted rather than patched.

- **The pin was a single global slot.** Opening a submenu evicted its
  own parent's pin, so the parent sat still while the page scrolled under
  it (measured: parent fixed at 38 while its trigger walked to 451).
  Pins are now per-popover; closing one releases exactly one.

- **Anchored in the same task.** The toggle event that used to place the
  submenu fires as a later task, so anything painting in between saw it at
  its base position (WebKit measured `subLeft 5, subTop 708` before the
  task ran). The open path now anchors synchronously - and the check is a
  same-tick one, because no amount of waiting can see a single frame.

- The vision gate found all of this after 560 green tests: geometry and
  scroll behaviour are asserted now (beside-the-panel, top-aligned,
  in-viewport at 402 and 320, menu-on-trigger after scroll).

### Batch 19: data table depth

- **Filtering, pagination, column visibility and row selection** join the
  showcase's data table - the four controls that make a grid a tool.
  Filtering is delegated (`input` on `data-cm-filter`, bare = global,
  column id = scoped, every active filter must hold), pagination disables
  both ends from the same page math the footer reads and hides first/last
  below 760px the way shadcn does, column visibility flips
  `menuitemcheckbox` rows via `aria-checked` and hides cells matched by
  `getAttribute` (quote-proof), and selection writes `aria-selected` onto
  the row with the header box covering the PAGE and the count line reading
  selected-*among*-FILTERED. Every state change ends in ONE refresh of the
  scope: rows, page slice and footer re-derived together, because four
  handlers each redrawing their own half is how the halves disagree.

- **The select-all killer.** The refresh writes the page index back as
  `data-cm-page` on the table, so the page handler's bare
  `closest('[data-cm-page]')` matched the table itself from every click
  inside it: a stray refresh fired between a checkbox's native toggle and
  its change event and unchecked the box again. Filtering, paging and
  sorting all worked while "select all" silently did nothing. The control
  selectors are now `button[data-cm-page]` in both sites (handler and the
  disabled-state loop), pinned as contracts, and the harness clicks the
  box and asserts the state HOLDS.

- **Delegation all the way down:** listeners on `document`, state in the
  DOM. A filter input appended at runtime, a tbody replaced wholesale, and
  a restored tbody with its old rows all keep working - proven, not
  promised. A column-scoped filter searching only its column (`by=omar`
  matches 7, `live` in `by` matches 0 while 12 rows carry it as status)
  is what keeps the scoping honest.

Proven: suite 564/0 (2 new contracts);
`tests/verify-data-table.py` in WebKit at 402x667: **36/36**;
`tests/mutate-data-table.py`: **34/34 killed, 0 survived** (byte-exact,
--scan 34/34, crash-is-a-kill verdicts) - the headline pattern reverts the
button-qualified page selector and dies on select-all holding.


### Batch 20: sidebar

- The full surface, as attributes on one scope: `data-side` (left/right),
  `data-variant` (sidebar/floating/inset), `data-collapsible`
  (icon/offcanvas/none), open state plus its phone twin (`data-mobile-open`),
  and `--sidebar-*` tokens across all four themes. The rail clicks to collapse
  (icon mode: labels step aside, `aria-label` keeps the name) and drags to
  resize — anchored at the press, signed by `data-side`, clamped 12rem..32rem.
  `⌘B` / `Ctrl+B` toggles through one delegated keydown (editors keep their
  B); at 767px the panel becomes a sheet over a scrim, and the trigger's
  `aria-expanded` starts off the VIEWPORT, not the state attribute. Groups and
  submenus are disclosures — `aria-expanded` and `hidden` move together; no
  popover machinery.
- Found and fixed while proving it: the drag grows the panel *under the
  pointer*, so the cursor crosses a menu `<a>` mid-gesture, WebKit starts a
  native link-drag, and the pointer stream dies with no `pointerup` and no
  `pointercancel` — the resize froze at whatever width the last delivered move
  computed (measured: +40 of an intended +80). The rail gesture now vetoes the
  native drag it would otherwise trip over.
- **Proof, including its own misses.** Suite 567/0 ·
  `tests/verify-sidebar.py` 34/34 (WebKit, 1280 desktop + 402 phone) ·
  `tests/mutate-sidebar.py` 44/44 patterns present. The FIRST run came back
  41/44 with three survivors, and all three were oracle holes, not escapes:
  the desktop offcanvas was never driven (only its phone-sheet cousin), the
  icon-mode check counted labels leaving but never asserted that what stays
  *centers*, and the group/sub disclosures were driven by
  `querySelector('[data-cm-sidebar-group]')` — the first match — so a rename
  on group 1 slid the selector to group 2, which still routes. Fixed at the
  oracle: the harness now drives each disclosure by the panel its button
  *owns* (`aria-controls`, the contract a rename cannot touch), the suite
  pins every group label as ROUTED (counted, not sampled), and offcanvas is
  asserted parked out of the flow. Re-run: 44/44 killed.


### Batch 21: select / tabs / accordion depth

- **The three components got their missing FEATURES, not new skins.**
  shadcn's documented surface, feature by feature, composed onto what
  batch 18 already had:
  - **SelectValue** - `setRadio`, the one function both activation
    doors already called, now mirrors the picked label into the
    trigger, retires the placeholder, and marks the wrap
    `data-cm-picked`. The opt-in is structural: only a trigger
    carrying the value/placeholder pair is written, so the toolbar's
    density menu and every other radio menu are untouched.
    (`data-cm-select` belongs to the table's row checkbox.)
  - **`alignItemWithTrigger`** - a post-step inside `anchorPopover`,
    the single placer, gated on `data-cm-align-item`: the CHECKED row
    opens over the trigger instead of row one. Measured from the box,
    so scroll re-pins stay idempotent; the viewport clamp always wins
    when alignment cannot fit, and both clamps have their own proof.
  - **A scrollable list** - `max-height: 60vh`, `overflow-y: auto`,
    `overscroll-behavior: contain` on `.cm-dropdown__menu`: 40 rows on
    a phone scroll inside the panel and the page behind it stays put.
  - **A radio pick retires the menu** (native/radix semantics),
    placed before the detail-0 guard so pointer and Enter make one
    decision; arrow arrival calls `setRadio` directly and keeps the
    menu open - the APG browse pattern, now checked live.
  - **The placer's bottom clamp** - when neither side fits (a capped
    list against a trigger near the phone's bottom edge) the panel
    pins to the viewport floor instead of hanging off it.
  - **Tabs `orientation="vertical"`** - `data-orientation` read once:
    Up/Down move, Left/Right keep working, CSS flips the list at any
    width. The marker is a shared transparent 2px left border, so
    selecting shifts nothing and the colour comes through a token.
  - **Disabled tabs** - skipped by every door (wrap-around, Home/End,
    click) with the walk bounded by the row; `selectTab` refuses a
    disabled target as the shared invariant; bind-time normalisation
    prefers the selected ENABLED tab over the author's claim.
  - **Disabled accordion item** - `<details>` has no disabled
    attribute, so the toggle is VETOED at the summary by one
    capture-phase listener (`preventDefault` kills pointer and the
    click that keyboard users fire). No second toggler.
- Proof: suite **583/0** (13 new checks, incl. synthetic-keyboard
  tabs where focus - not attributes - is the witness, because a
  correct refusal leaves every attribute untouched);
  `tests/verify-select-tabs.py` **40/40** (WebKit 1280 + 402) -
  one cold-start 35/36 on its first run, not reproduced in the six
  after; `tests/mutate-select-tabs.py` **45/45 killed, 0 survived**
  (all 45 patterns pre-flighted with `--scan`, a build in every
  mutant window, restore verified byte-for-byte, final rebuild
  inside the mutator).


### Batch 22: the drift checker can see src/astro/

- **`check-design-sync.sh` grades a consumer's vendored Astro
  components.** MAP and ALT name the three CSS layers and the two
  runtime files; nothing named `src/astro/`, so a consumer could fork
  the library's flagship component and pass every fleet check.
  install.sh's own header already claimed this script "names any
  consumer whose copy of a library component has drifted" - the flag
  it promised (`--astro`) does not exist, because the checker takes no
  argument at all. The pass now runs unconditionally whenever a target
  has `src/astro/`, in BOTH directions (a library component missing or
  stale here, and a file here the library no longer ships).
- **`config.ts` is excluded, matching install.sh's own reasoning**: it
  skips an existing config.ts because it is the one file the consumer
  owns and edits with its own title, author and email, so comparing it
  would fail every correct consumer for having an identity. A consumer
  with no `src/astro/` is SILENT, not MISSING - the components are an
  optional adoption, and a checker that demanded them would fail the
  majority of the fleet that never took them.
- **MEASURED**: dev-blog's `src/astro/Header.astro` and
  `HeaderLink.astro` were stale and `current.ts` - the module both
  import - was missing outright, and every fleet check reported the
  consumer IN SYNC the whole time. With the pass in place the same
  consumer reads `in sync` after its re-vendor, and a one-line
  mutation to `src/astro/SectionHead.astro` turns it
  `STALE src/astro/SectionHead.astro (2 lines differ)` - the pass
  failing both ways. `links` was already byte-identical, so the only
  other consumer with `src/astro/` costs nothing.
- `install.sh`'s header is corrected to describe the unconditional
  pass instead of a flag that never existed.
- **The pass has its own contract in the suite** - `the drift checker
  grades src/astro/, and only the part it owns` - because a fleet
  check with no test is decoration: 583/0 stayed 583/0 with the whole
  block deleted. The fixture is a wired synthetic consumer built by
  `install.sh --astro`, and it pins all four halves: STALE for a
  drifted component, MISSING for one never installed (the exact
  dev-blog defect), ORPHAN for a file the library no longer ships,
  and `in sync` for an EDITED config.ts. The last half is the one a
  positives-only test would miss - a checker that compared config.ts
  too would break every consumer that has an identity, on its first
  run. Mutation: deleting the block fails the check at
  `a stale src/astro component must fail, got 0`.
- The dev-blog half of this (re-vendor, wrapper, test re-derivations,
  12/12 mutations, 129/129 WebKit checks) ships in oem-log, commit
  `c524a49` - it is the consumer's change, not the library's.
### Batch 23: navigation menu depth

- **Delayed hover, the door the bar did not have.** Hovering a word opens
  its panel after **200ms**; moving inside an open bar swaps on arrival
  (the delay is for GETTING in, not for walking); leaving the bar gives
  **300ms of grace** — the panel is a jump away and must not vanish
  under the pointer crossing to it — and then closes *only a panel the
  hover opened*. A click releases ownership, so a clicked panel is
  sticky until the reader dismisses it. The gate is
  `(hover: hover) and (pointer: fine)` **read at event time** (a media
  query is state; a bind-time capture is a lie the first time it
  changes), and the trigger's hover recolor moved under the SAME
  media query in CSS, so paint and behaviour agree about what a
  pointer is. Touch never enters the module.
- **One shared viewport, content swaps.** The shadcn model: both words
  point at ONE panel (`data-cm-navmenu-viewport` names it; each word
  names its list with `data-cm-navmenu-content` → a `<template>`), and
  the fill happens inside `onPopoverToggle` — the single task every
  door runs through — so content lands before paint and the panel never
  shows an empty frame. `data-state="open"/"closed"` carries the
  fingerprint (house form, like `data-active` on the scroller), and
  closing stamps **every** word false (popTrigger can only ever find
  the first trigger sharing an id — measured, not assumed). Two doors
  needed real decisions: the platform's popovertarget invocation is a
  TOGGLE, so a click on a *different* word now cancels it
  (`preventDefault`) and swaps synchronously, while the current word's
  click still closes; the arrow walk fills, aria-moves and re-anchors
  in the same task, because an unanchored swap is a panel sitting at
  the last word's coordinates.
- **`data-orientation="vertical"`.** The list stacks from the
  attribute — the same attribute the painter reads, so neither derives
  the orientation from anything else — and `navPaintIndicator` now
  writes **both** knob pairs (`--cm-navmenu-w/x` *and*
  `--cm-navmenu-h/y`); the vertical bar's indicator leaves the flex
  column (absolute, left edge) and rides height/top. One function,
  two axes, no second painter.
- **The swap paints.** `data-state='open'` animates the incoming list
  120ms from -2px — one frame of announcement, not a layout
  animation — and the keyframe is listed in the house
  reduced-motion block like every other animation in the system.

The bar keeps its per-trigger panels too: both models ship in the
specimen and both are driven by the harness (shipped 3 bars:
per-trigger, shared viewport, vertical).

- Proof: suite 587/0 · `tests/verify-navmenu.py` 35/35 (23 batch-20
  checks held — two of them needed a re-read when the specimen grew:
  the indicator counts are now per BAR, because a global count passes
  on a bar with two marks as long as another has none, and the wrap
  oracle now scopes its trigger walk to the bar it means instead of
  collecting every bar's words) · `tests/mutate-navmenu-depth.py` 31
  patterns, killed=31 survived=0. The first proof run came back 29/32:
  a missing suite pin on the cleared-mark `removeProperty`, a
  `width: 100%` mutant that is EQUIVALENT under `align-items: stretch`
  (cut and documented, not claimed), and a pattern mutating the
  template's LABEL where the oracle reads its HREF. All three fixed
  and re-run from a restored tree.
- Fixes: the hover's 200ms timer fires *after* a click on the same
  word; the first wording claimed ownership unconditionally, so a
  click-opened panel was closed from under its reader by its own
  grace window (found by the harness, ownership claimed only on the
  branch that actually opens).

## Fixed

- Two stacking checks demanded a literal `z-index: <number>`, which fails on
  the correct tokenised form (`var(--z-header)`) and cannot catch the real
  defect: a reference to a token nobody defines, which the browser drops
  to `auto`. They now resolve through `tokens.css` and fail for either.

- Squared off the macOS traffic lights (`e79e3d5`): `.cm-term__dot` lost its
  `border-radius: 50%` to the sharp sweep, so three round window controls
  rendered as three square boxes. Circles restored (fixed `4px` on the 8px
  box, not a percentage), added to the sharp guard's exception list next
  to radio and spinner, and pinned by a check that fails if they square
  up again.
- The header bar no longer paints outside its own box. Between the phone
  drawer (640px) and the rail (1000px) the bar's nav was `flex-wrap: wrap`
  with a fixed 60px height and `overflow: visible`, so a wrapped second row
  rendered BELOW the header and on top of the page content. Measured at
  700px: the link list ran y=35 to y=77 inside a header ending at y=61, and
  `elementFromPoint(200, 70)` returned a `.cm-header__link`. The band now
  keeps one row that scrolls sideways, with the scrollbar suppressed, and
  the brand and theme toggle are pinned so the row is what shrinks.
  `tests/verify-bar-containment.py` hit-tests the region under the header at
  nine widths.

## [Unreleased]

- **README: a `Styles` section — the adopter's end-to-end path for a second
  LOOK.** The runtime API (`getStyle`/`applyStyle`, `data-cm-styles`,
  `?cm-style=`, the `cm-style` storage key) was already documented under
  *JS API*; what was missing was how a consumer actually adopts a style.
  The new section covers what a style is (independent of the theme), the two
  shipped styles, the exact load order with `<link>` tags, the two inline
  `<head>` guards and their order, `install.sh --styles iris` and the files
  it lands, the Astro `Head`/`Header` `styles` prop, scoped adoption
  (`data-cm-theme` + `data-cm-style`), the shape-hook tokens a new style
  re-values (pointing at the existing table), and how to add a style. The
  install snippet's "load order" comment now mentions the style layers.
  One new `tests/run.mjs` check holds the section to the tree: every repo
  path it names must exist; the load order it states must match
  `src/astro/Head.astro`'s styles branch (S6 has not landed, so the
  showcase page is not the source yet — noted in the check); and the
  `<link>` sample must be the INSTALLED flat `cli-mono/` layout, with
  every path it names read from `install.sh`'s own `--styles` branch
  rather than a hard-coded list. The section states the real precedence
  mechanism (iris wins on selector specificity,
  `:root[data-cm-style='iris']` (0,2,0) over `:root` (0,1,0); only
  `iris.css` must follow `components.css`) and documents `stylesHref`
  resolution exactly as `Head.astro:78` does it today — which matches the
  repo layout, not the installed one (the S6 worker has the bug).

- **`<Trace>`/`<TraceStep>` — the Astro wrapper for `cm-trace`**, "a record
  of what a run did, one step per line". The showcase hand-typed three
  shapes of `.cm-trace__item` (a plain row, a row with a desc, a disclosure
  with a hidden body) across two sections to prove the CSS by hand; both
  now call the wrapper. `TraceStep` owns the state-to-glyph and
  state-to-class maps (idle outline/○, running filled/●, done check/✓,
  error cross/✗) so a step's glyph can never drift from its class the way
  four hand-typed HTML entities across a page could, and a step becomes a
  real disclosure (`aria-expanded`/`aria-controls`, a body hidden by
  default) only when given BOTH an `id` and slot content — one without the
  other falls back to a plain row, so a trigger can never point at an
  empty body (the same rule `initTrace`'s own runtime guard already
  enforces at click time). 8 new contract checks in `tests/run.mjs`
  (batch 40), mutation-proven in `tests/mutate-trace-astro.mjs`.

- **The showcase's own section ledes were rendering beside their titles,
  one word per line.** `.cm-head-row__text` is `display: flex` in a ROW --
  deliberately, so a caller who wraps a `.cm-head__badge` with a title gets
  the icon BESIDE the text. But a section head is a title and a lede, and
  in a row they land SIDE BY SIDE. Measured in WebKit at 375px: the title's
  `min-width: min(100%, 12rem)` floor took 192px of a 295px column and left
  the lede 91px wide at x=244, 527px tall, wrapping one word per line. The
  column is `nowrap` with no clipping ancestor, so the lede also overflowed
  to x=436 -- a horizontal overflow on the showcase's own header, at three
  of the four widths measured.

  The fix is a `:has()` rule that makes the column a COLUMN only when it
  holds a lede, so a badge-and-title pair stays a row. Verified across all
  28 instances on the page: every title+lede pair stacks with the lede at
  the title's left edge and full column width, and the one badge case is
  still a row with the badge at left=40 and the title at left=74.

  Two fixes were measured wrong on the way there, and both are recorded
  because the next person will try them:

  - Putting the floor on the COLUMN (`flex: 0 1 12rem`) instead of on each
    child collapsed the title to 9px wide, one word per line, 200px tall.
    That is the exact regression commit 89301ee exists to prevent: the
    "a title may wrap but may not collapse" invariant belongs to the
    title, not to the wrapper.
  - Making the lede a `flex: 1 1 auto` sibling does not help either; in a
    nowrap ROW the children are laid out beside each other regardless of
    how they size.

  The showcase's `.cm-push` / `.cm-stick-top` row used `.cm-row__meta`
  without `--wrap`, so its prose ran to x=499 on a 375px viewport. That is
  the library's own documented escape hatch (`.cm-row__meta--wrap`, added
  for exactly this), so the specimen was wrong, not the class.

- **`check-design-sync.sh` called a byte-identical consumer drifted.** The
  `drift in <target>` header and the `fix:` line were driven by "was there
  any output at all" rather than by the verdict. `RENAMED` is ADOPTION and
  does not set `stale`, so oem-cdn -- whose `web/oem-ui/` copy is
  byte-identical to the library -- exited 0 while its own output read
  `drift in ... oem-cdn` and printed a remedy that cannot perform the
  repair: `install.sh <target>` writes the canonical `src/` layout, which
  that project does not serve, so following it adds a second, unserved copy
  and the next run reports the same thing. The exit code said clean and
  the text said drift, and the text is what a human reads.

  `out` is now informational and `tstale` (reset per target) is the verdict,
  so only a finding prints `drift in` and `fix:`. An adoption-only target
  reports `in sync` WITH its `RENAMED` lines and a `re-vendor with:
  --embed-rename <dir>` hint instead.

- **`install.sh` learned `--embed` and `--embed-rename`** (in the previous
  cycle, landed in 1f1333a). No documented invocation could produce the
  path oem-cdn actually serves: `--flat` puts CSS in `<target>/cli-mono/`
  and JS at the top level, and the default and `--public` both assume
  `src/` or `public/`. The 11 contract tests for it were written
  standalone and never wired into `run.mjs`, so `npm test` never ran
  them; they run now, and `tests/mutate-sync-verdict.sh` proves the
  verdict split above.

- **Two mutation harnesses were writing outside the repo.**
  `tests/mutate-install-layout.sh` mutation #4 removes the path-escape
  guard, so that run really installs into `../<name>` -- into `$TMPDIR`,
  outside the repo, where the restore trap cannot reach it. The leftover
  `$TMPDIR/escape` then failed every LATER run of the test it had just
  passed, for a defect that did not exist. Both harnesses now sandbox
  inside the repo and the trap removes it. The escape probe also
  asserted a fixed, shared path; it now gets a unique destination and
  asserts the install wrote nothing at all.

- **`tests/mutate-sync-verdict.sh` pointed at LIVE consumers and lied.**
  It used oem-cdn and dev-blog as fixtures, both edited by concurrent runs
  of this cron, so a mid-sweep re-vendor made oem-cdn genuinely stale and
  all five mutations "died" for the wrong reason -- five identical
  detection strings, which is the tell. It builds its own ADOPT and DRIFT
  consumers byte-for-byte now, and preflights them: if the fixtures no
  longer exercise both halves it reports FIXTURE BROKEN and exits rather
  than reporting meaningless kills.

### Batch 24: navigation menu submenu

**The gap.** A bar that opens panels could not nest. Radix's `NavigationMenu.Sub` lives inside Content and its docs say what it does — "Supports submenus" — and shadcn links Radix as its variant, with `delayDuration 200` and `skipDelayDuration 300`, which are the constants this bar already ran. shadcn's own doc points at Base UI, which has no `sub` in its API at all; the documented behaviour lives in the linked Radix variant, so the gap is real and it is Batch 24's.

**What shipped.** A sub root is not a second component: it is a root nested in the parent's Content, with its own list, its own viewport and its own indicator. Nested inside `#nav-product`'s panel (`nav-sub-viewport`, `nav-sub-tpl-guides`, `nav-sub-tpl-depth`), with the bar machinery unchanged.

Three consequences, all load-bearing:

- **Own-bar scoping.** Once a bar can nest, a descendant-wide `.cm-navmenu__trigger` query answers with the nested bar's rows — the walk, the spy, the idle gate and the indicator all read the wrong bar's state. `navOwn(bar, selector)` filters on `el.closest('[data-cm-navmenu]') === bar`.
- **Placement.** A nested panel is anchored to the word that opened it, beside it where there is room and below it on a phone. Asking `aria-controls` alone leaves the owner `null` and the panel hangs off the parent's top-left corner. The sub panel is also narrower (16rem against 20rem): a second full-width wall buries the page.
- **The hover record is not a decision.** `__cmNavHoverLast` is cleared only by a `pointerout` whose target is a trigger, so a pointer leaving for the bar's padding or the sticky header leaves it stale. Measured in WebKit, a word whose panel a click had closed was dead to the pointer for the rest of the session.

**Two real defects found, both by looking rather than by reading.** The nested panel first rendered at y=196 over the parent's own links (word at y=488) — `overlaps: 1` from a geometry probe, and the cause was the owner lookup, not the animation or the clamp. And the hover record was permanent, because a second guard answered the same keypress with the bare record after the careful one had already asked the right question; the fix moved click-ownership into its own panel-scoped fact (`__cmNavClickOwned`) rather than reusing the hover record.

**The mutator earned its place.** `tests/mutate-navmenu-sub.py`, 11 patterns, byte-exact and `--scan` pre-checked. Its first run killed 7 and survived 5, and the survivors were the useful part:

- three named `navSubOut` — **dead code**. Disabling it changed nothing a reader could see, because the dropdown's own `closeSubmenu` already closes an open submenu and returns focus to the owning row. Deleted, not documented; ArrowLeft-out is now asserted as the dropdown's behaviour the harness reads back.
- the idle gate's own-bar filter survived because it is not observable through the keyboard at all — the dropdown's capture-phase handler closes the parent panel first. Cut as undriven, with the reason in the mutator.
- the panel-width mutant survived on a closed-popover measurement (a closed panel is `display:none` and reads zero). The assertion now opens both panels and reads them.
- the hover-record survivor was **shipped code**, and fixing it produced the two new patterns that close that door.

Two patterns were cut as mutation-proved equivalents rather than claimed: `width:auto` under `align-items: stretch` (batch 23) and `navSubIn`'s `aria-expanded` guard, which the `:popover-open` check below it already answers — both builds measured, focus in exactly the same place.

**Gates:** suite 587/0 · navmenu 52/52 stable 3/3 · select-tabs 40/40 · sidebar 34/34 · mutation 11/11 killed, 0 survived.

### Added

- **`.cm-row--on`** - the list-row form of the selected treatment, the same inset rule `cm-section--on` uses. A tinted row is the one signal that disappears in greyscale print, and a selected row is information the reader has to see.

- **`button.cm-row`** - a row that is itself the control. It keeps the row geometry and clears the UA button chrome, so a navigable list does not have to hand-write `background`, `border` and `padding` in a style prop at every call site.

### Added

- **`.cm-switch`** - an on/off control for "this whole behaviour is on or off", as distinct from `cm-check`'s "include this row". The knob's position carries the state, and the on-state track fills with the ink token, so nothing is signalled by hue. The `<input type=checkbox>` stays on top at zero opacity and is the real control: tap target, focus target, form value. Replaces the two-div-with-a-translate toggle in Templates, which had no role, no name and no keyboard path. Knob geometry derives from `--track-h` via `--knob-d`, so both ends stay flush when the track changes.

- **Switch geometry tokens** (`--track-w`, `--track-h`, `--knob-d`, `--knob-inset`).

### Added

- **`.cm-dialog--sheet`** - a side sheet built on the same native `<dialog>` as the confirm modal, anchored to the right edge instead of the centre. Only the frame changes, so the focus trap, Escape, the top layer and the inertness of the page behind it stay the platform's job. Full-width and flush below 640px, with a sticky head. Replaces the hand-rolled `fixed inset-0` overlay that had none of those.

### Added

- **`.cm-head-row`** (`__text`, `__action`) - the page title ROW: badge,
  name + sub, and the page's own action on one line. `.cm-head` is the
  document-head variant, a vertical stack with `--head-top` above it, so
  using it here put the action button *under* the title and duplicated a
  top padding inside an already-padded card. The action is walked to the
  far end with `margin-left: auto`, not `justify-content`, so a long title
  shrinks and wraps without the action drifting off the edge. Below 420px
  the row wraps and the action takes the full width.


- **`.cm-head__badge`** - the square glyph on a page title row. Seven
  pages each drew a gradient square beside their title, in seven different
  gradients. The library forbids gradients: glyph + weight is the whole
  palette, and a hue is the only signal that fails in greyscale. The badge
  is an inset square on the ink token - the same mark `.cm-section--on`
  already uses to show selection - and sizes its own glyph in CSS so a
  consumer cannot leave the icon at its default 24px.


- **`.cm-disclosure__action`** - the one interactive thing a `<summary>`
  may hold, walked to the end of the row. A delete button sitting hard
  against the last chip makes the row stop reading as one line of summary
  text, and `align-self` keeps it on the summary's optical line when the
  row wraps at 390px. `margin-left: auto` on the only legal child.

- **`.cm-seg` / `.cm-seg__opt`** - a compact set of mutually exclusive
  choices, one always selected. The platform has no widget for it and it
  is not a tab bar: tabs switch panels and span the full width, while a
  segmented control is an inline choice inside a form row - "allow /
  deny", "on / off", "http / https". The selected option is marked with
  an inset rule and a panel fill, the same two signals
  `.cm-tabs__tab[aria-selected]` uses, because a thicker border would
  widen the box and walk the whole row sideways. Options wrap rather than
  clip on a 390px screen, and a coarse pointer gets the tap floor.
- **`.cm-disclosure` and friends** - a summary row that reveals a panel.
  `<details>`/`<summary>` gives keyboard and find-in-page for free, but
  the marker is a browser triangle the library cannot restyle into the
  mono look, so the marker is hidden and the affordance is drawn as a
  glyph slot that turns with state. Five contract checks,
  mutation-verified (8/8).


- **`.cm-stack`** - a vertical run of records. Tailwind's `space-y-*` is what
  every data page reached for, and eleven surfaces wrote the same one-line gap
  by hand, each a different value. Opt-in by design: `.cm-rows` resets the
  list but deliberately carries no gap, because a ledger's rows are separated
  by their own border and a list of cards is not. A rule that reaches a plain
  `.cm-rows` with a gap is now a contract failure, not a preference.

- `cm-header__group` / `cm-header__group-label`: grouped rail nav. An
  application rail has labelled groups, and the flat `.cm-header__links`
  could not express one without faking the label out of a link - which
  inherits the 44px tap floor onto a heading that is not a target. The
  label declares `min-height: 0` for exactly that reason. Six contract
  checks added, mutation-verified (6/6).
- **`--measure-title`, and a specimen that reports its own live state.** The
  inline list row now gives its title column a named measure, so a list
  reads as a table instead of a ragged stack of lines. It ships with a
  foundation specimen rendered *from* the token (`max-width:var(--measure-title)`,
  which resolves to 404.578125px) and a runtime readout that reports the
  live excerpt width, or `excerpt handed off` when the column is out of
  play. The readout MEASURES the row rather than restating the media
  query breakpoints, so it cannot disagree with the stylesheet it
  documents; it reuses its node on re-init because `init()` runs again on
  every Astro page-load. With scripting off the specimen still renders
  from the token and the readout is simply absent.

- **Selection and state marks** (`.cm-section--on`, `.cm-dot`, `.cm-dot--on`): a data surface needs a selected row and a live/off indicator, and twelve consumers each invented one - in hue. A selected row is a left rule and a tint, not an outline, so a column of them scans as a column; on is a FILLED dot and off is a HOLLOW one, so the distinction survives greyscale.

- **Inline edit** (`.cm-inline`, `.cm-inline--wide`, `.cm-inline__input`): a data surface is mostly values you want to change in place, and every consumer rewrote the same double-click-to-edit span with its own padding and ring. The display half is a DOTTED UNDERLINE and a text cursor, not a box - a box on every cell turns a table into a form. The editing half inherits the font and the measure, so the value does not change size the instant you click it.

- **Action toolbar** (`.cm-toolbar`, `.cm-toolbar__count`): the bar that acts on a multi-selection, which three consumers each wrote as a sticky flex row with their own border, background, shadow and z-index. It sticks to the BOTTOM - the count lives at the top of the page and the actions belong where the thumb already is - so it needs a numeric z-index (a sticky with `z-index: auto` is painted under the rows it covers), the themed shadow, and the strong border that a floating surface needs.

- **Check row** (`.cm-check`): the base layer already draws the checkbox down to the tick, so the CONTROL needs no class - what was missing is the row. Twenty-three checkboxes across six surfaces each wrote their own flex label, and at 390px a 1.05rem box is a target you can miss while the word beside it is what a person aims at. The row carries the tap floor, so the word and the box are one target, and hover lightens the label rather than just the box.


### Fixed

- **`.cm-head__title` is styled inside `.cm-head-row`, not only inside
  `.cm-head`.** The selector was a descendant, so a title in the row variant
  fell back to the UA default size and the row measured 119px instead of one
  line. The showcase rendered fine only because its specimen sat inside a
  `.cm-head` ancestor.

- **The drift checker could not see a consumer whose layers are not at the
  repo root.** `spacetime-rpm` serves its admin console from `web/`, so it
  keeps them at `web/src/styles/cli-mono/`, and every comparison hardcoded
  `src/`. The result was the worst of both: rpm was reported MISSING on all
  five files and ORPHAN on the two it did compare, i.e. a *correct*
  consumer reported as broken - the crying-wolf end state - while the bare
  scan skipped it entirely, so `oem-ui-deep-audit.sh` listed rpm as "NOT on
  oem-ui" when rpm was one. It cost days: rpm carried `cm-check`,
  `cm-toolbar` and `cm-toolbar__count` - `.cm-*` names the library did not
  own, in the one file no consumer imports - and nothing ever named them.
  A target's install root is now DISCOVERED from the layer's content rather
  than assumed from its path.
- **Surface built inside a vendored layer is now named.** A vendored
  `components.css` that is ahead of the library reported only "N lines
  differ", which does not say that the extra lines are `.cm-*` names
  nothing else owns. `RESERVED` lists them. An override of a library part
  stays silent, because that is legal; defining a library-prefixed name is
  the defect.

### Fixed
- A rail control placed in `.cm-header__controls` (a sign-out button) was
  aligned and padded but never given the `--tap` floor its sibling links get
  from the rail rule, so it measured 31px against a 44px target.
- **Brace balance is now a contract check.** This suite was 326 passed / 0
  failed while `components.css` carried an unbalanced `}` that made every
  consumer's bundler refuse the file. No existing check parsed the file for
  balance, which is why they all stayed green. A CSS file that does not
  parse is the one defect a consumer cannot work around.

### Fixed
- **The inline row no longer starves its own excerpt.** The title column
  was `flex: 0 0 42ch` with `flex-shrink: 0`, so it held 404px and never
  gave any back; the excerpt, the only shrinkable child, absorbed the
  entire deficit and collapsed. Measured in WebKit at 700px it rendered
  **5.11px** wide — present, non-zero, unreadable, and a false pass for
  any check that only asks whether the column collapsed. The band spanned
  681-1024px and no media query covered it. Both columns now name measure
  tokens, and the widths at which the row cannot afford both are measured
  rather than guessed: 5px-step sweeps with the queries neutralized put
  the starve bands at **≤844px** and **1000-1055px**. The rail band
  *recovers* on both sides (153.11px at 1060px, 205.11px at 995px) because
  `--maxw` caps the content column, so the obvious `min-width: 1000px`
  would hide an excerpt measuring 205.11px at 1440px. The title keeps
  `flex-shrink: 0` deliberately: it carries `overflow: hidden`, which
  zeroes its automatic minimum, so `flex: 0 1` clipped titles across
  681-780px — trading a squeezed excerpt for a truncated primary label.
- **A tooltip near a screen edge no longer scrolls the whole page sideways.**
  A tip is `width: max-content`, and whether it fits depends on where its
  TRIGGER sits, which CSS cannot read. The cap was `100vw - 2*gutter`, which
  is right for a tip centred on its trigger and wrong for every anchored
  variant: `--start` pins the tip's left edge to the trigger's, so a
  trigger at x=131 in a 360px window leaves 229px, not 360. Measured 52px of
  sideways scroll at 360 and 92px at 320, plus 91px with JS disabled.
  `anchor-size()` is the real fix and WebKit 26.6 has no support for it, so
  there are now two caps: a tight viewport-fraction floor in CSS (what a
  no-JS reader gets) and a runtime clamp that measures the trigger and only
  ever tightens the floor. 0 sideways scroll at 320/360/390, with and
  without JS. The old `KNOWN 320` line in
  `tests/verify-no-sideways-scroll.py` was never asserted, which is a
  silent skip; 320 is now a hard failure.

### Added
- **`.cm-kv--link` — a key/value row whose whole row is the link.** Link
  only the `<dt>` and the target is the term: measured **14px tall** in
  WebKit at an iPhone viewport, a third of the 44px floor, because `<dt>`
  is inline and `min-height` is ignored on an inline box. The `<a>` wraps
  the row and owns the two columns, so the grid moves down one level onto
  it. Padding is cancelled with an equal negative margin, so the target
  grows without pushing the text away from the row above it. Stacks below
  520px, the same breakpoint as the base `.cm-kv`. Measured in WebKit at
  1280: 835.63×44, term and value 128px apart on the same row, and
  `elementFromPoint` in the column gap resolves to the row rather than to
  a hole.
  Demonstrated in the `layout` section, covered by
  `tests/mutate-kv-link.mjs` (15 mutations, 15 caught, 0 no-op) and
  measured by `tests/verify-kv-link-webkit.py`.

### Fixed
- **oem-portfolio defined four `cm-` classes from its own stylesheet.**
  `.kv-links`, `.cm-kv__pair`, `.cm-kv__ref`, `.cm-kv__term` and
  `.cm-kv__val` were a second implementation of the row link, written
  under the library's **reserved prefix** — so the same `.cm-*` name lived
  in two files and which one won was a question of import order nobody
  wrote down. Worse, the whole block was **dead**: its rules were scoped to
  a `.kv-links` wrapper that no page ever rendered, so `certs.astro` was
  carrying three class names that styled nothing. Removed, replaced by the
  library variant, and the page now leans on the `.cm-kv` pair wrapper
  (`display: contents`) for its two columns. A check now walks the
  consumer's own stylesheet and fails on any `.cm-*` name the library does
  not own — distinguishing that from a legitimate override of a library
  part, which `.cm-footer__meta a` is.

- **The auth card's title sat 16px left of the form under it.** The card
  carries the padding, and the first version zeroed it on the head only —
  so `.cm-card__body` kept its own 16px and the heading looked outdented.
  Measured in WebKit at 390px and 1100px, in both cards, both themes:
  `headAlign` was `[16, 16]`, now `[0, 0]`. The vision reviewer caught
  this one and reading the CSS did not. Three of its other four claims
  (an off-centre card, a divider missing its rules, buttons touching)
  measured as false, which is why it is measured rather than trusted.
- **The login surface was a second implementation of the form system.**
  The first draft added 21 classes (`.cm-login__field`, `__label`,
  `__error`, `__submit`, `.cm-submit`, `.cm-totp`, `.cm-pass`, `.cm-user`
  …) alongside components the library already owns. A field is
  `.cm-field`, an error is `.cm-alert--err`, a submit is
  `.cm-btn--primary`, a title is `.cm-card__title`. The duplication is
  the failure mode the migration rules describe: a fix made in one place
  never reaches the other. They were also **never demonstrated** - no
  showcase section, no test, no README entry - so the suite was red on
  arrival. 17 classes removed, 4 kept (below).
- **`.cm-code-input` declared ten properties that could never apply.**
  The base input rule is
  `input:not([type=checkbox]):not([type=radio]):not([type=range])`,
  which is (0,3,1) because `:not()` counts its argument - so a (0,1,0)
  class rule loses on every property it restates. Verified in WebKit at
  390px: with `font-family`, `font-size`, `color`, `background`,
  `border`, `border-radius`, `padding`, `width`, `min-height` and
  `line-height` all deleted, every computed value is byte-identical and
  the box is still 201.63x44. The rule now states only the three
  properties that genuinely differ from a prose field.
- **The rail's scroll-spy highlighted sections in the wrong order.** The
  nav said `lists -> states -> ... -> layout -> forms` while the page
  rendered `forms` directly after `lists`, so scrolling lit up `forms`
  early and then jumped BACK UP to `states`. The nav is now built from one
  `SECTION_ORDER` array, and three contract tests assert that the index and
  the document agree position by position. `surface` also had no nav link
  at all, so the spy skipped it silently; it is in the index now.
- **The rail stayed a two-column grid in a short window.** `flex-wrap:
  wrap` is inherited from the bar's nav, and in a COLUMN it wraps ACROSS
  once the children stop fitting the viewport *height*. Measured at
  1280x500: links 1-7 at x=8, links 8-14 at x=143 inside a 231px rail, so
  the index read as an overflow and the brand sat alone. The rail column
  and its link list are both `nowrap` now, and the list is `align-self:
  stretch` so it cannot shrink-wrap past the rail edge either. Proven at
  7 window heights from 900 down to 400 (`tests/verify-rail-short-window.py`).
  6 new contract tests, 26 mutations, 0 survivors.

### Added

- **Auth surfaces, composed from the form system rather than beside it.**
  `.cm-auth` (centred full-viewport frame), `.cm-auth--wide`,
  `.cm-card--auth`, `.cm-code-input` (a one-time code, centred and
  tracked out) and `.cm-divider` (a rule with a word in it). A consumer
  writes no CSS: the frame owns the centring and the measure, on its
  CHILD so the frame's padding cannot fight a `max-width`. Demonstrated
  in the `auth` section of the showcase, both frames, 8 contract tests,
  12 mutations (12 caught, 0 no-ops), and 17 WebKit assertions at 390px
  and 1200px in both themes.

- **The desktop nav rail.** `Header` takes a `rail` prop; above 1000px the
  header becomes a fixed column down the leading edge instead of a
  horizontal bar. Opt-in, because three consumers share `cm-header`.
  The showcase opts in and wraps its content in `cm-shell--rail`.
  Pinned by `tests/mutate-rail.py`.

### Fixed
- **`.cm-kv` no longer loses its two columns when a `dt`/`dd` pair is
  wrapped in a `div`.** A `<div>` between a `<dl>` and its own `<dt>`/`<dd>`
  is valid HTML — it is the natural way to give one row a control of its own
  (a link around the whole row, a toggle, a popover trigger) — but the
  wrapper is a real element, and `display: contents` is *ignored* on a grid
  **item**. So the wrapper took a cell of its own: the grid stopped being two
  columns of terms and values and became a grid of stacked blocks.

  Measured in WebKit on a live consumer (oem-portfolio `/certs`) at 1280px,
  before the fix: three wrapped pairs laid out **2-across**, and every `dt`
  shared its left edge with its own `dd` (`dtXs == ddXs == [210, 991, 210]`)
  — the two-column grid the component is built on was not being rendered at
  all. After: `dtXs == [747, 747, 747]`, `ddXs == [878, 878, 878]`, two
  distinct columns, at 1280px and at 768px.

  **The bug is invisible on a phone.** Below 520px the library's own
  `max-width: 520px` rule already stacks `.cm-kv` to one column, so at 390px
  the wrapped and direct lists look identical. A narrow-viewport check —
  the one this repo reaches for first — passes forever. The state the bug
  occurs in is desktop, and the proof is taken there.

  Fixed with `.cm-kv > div, .cm-kv > span { display: contents; }`. The
  child combinator is load-bearing: a descendant selector (`.cm-kv div`)
  also matches a `<div>` nested *inside* a `<dd>` — a value containing a
  rich block — and would flatten that too, which is a worse bug than the
  one being fixed. A test asserts the `>` specifically, and a mutation
  swaps it for a space to prove the assertion fires.

  No sibling margin is added on the wrapper, and that is deliberate: a
  `display: contents` element generates no box, so a margin on it is a
  declaration that cannot paint. The grid's own `gap` does the separating.

### Added
- **`.cm-icon-btn--bare`, a bare glyph for a surface that already has one,
  and a real fix for a tap target that was 44 tall and 32 wide.**

  Driven by two live consumers. dev-blog (log.oem.ngo) and oem-links
  (links.oem.ngo) each hand-rolled a `.theme-toggle` that is
  byte-identical to the other — same 32×32, same no border, same no radius,
  same 0.95rem — with the same rationale in a comment on each side: *"Both
  controls are bare glyphs on the header surface: no box, no border. An
  outlined button next to an unoutlined one reads as a mistake."* The
  library had the boxed form only, so both sites were maintaining a second
  implementation of surface it already owned, and a fix here would never
  reach them. The gap was real and the duplication was the evidence for it.

  Migrating the markup exposed the bug underneath. Measured in WebKit at an
  iPhone viewport against both **live** sites, the hand-rolled toggle was
  **32×44**. `base.css`'s coarse-pointer block gives `button` a
  `min-height: var(--tap)`, and the class declared an explicit `width` and
  `height` with no coarse-pointer override, so the floor stretched the box
  on one axis only: tall enough to pass a height-only check, still 12px too
  narrow to hit comfortably. The variant pins **both** axes from the token,
  which is the only form of this defect that is actually comfortable to tap.

  Building the showcase specimen exposed a second defect that no
  stylesheet-reading check can see. With `width: var(--tap)` correct and
  applied, the bare toggle still measured **37.89×44** inside
  `.cm-spec__sample` (`flex: 1; min-width: 0`): the button was a flex item
  with the default `flex-shrink: 1`, so a tight row squeezed it *below* its
  own declared width. `.cm-icon-btn` now carries `flex: 0 0 auto` — a
  control whose size **is** the measurement cannot be the thing that gives
  way — and a contract test plus a mutation pin it. Deleting the
  declaration restores the exact 37.89px, which is how the mutation was
  proven rather than assumed.

### Fixed
- **`check-design-sync.sh` reported all three real consumers as drifted when
  they were byte-identical, and this repo's own audit could not explain
  its own output.**

  The shadow-copy scan decides whether a vendored file is already accounted
  for with a *string* comparison, `[ "$f" = "$t/${pair##*:}" ]`, where `$f`
  comes from `find "$t"` and therefore never carries a trailing slash. Pass
  the target as `/root/projects/links/` — which is exactly what a
  `for d in /root/projects/*/` loop produces, and exactly what
  `oem-ui-deep-audit.sh` passes — and the comparison fails, so every copy
  `MAP` already owns was reported as an `ORPHAN`.

  The audit counted only lines matching `STALE`, so an `ORPHAN`-only result
  printed the self-contradictory `STALE -- 0 file(s) differ`: a failure it
  could not name. Targets are now normalised once, up front, and both the
  argument path and the no-argument sweep are covered by a test that also
  proves real drift still **fails** through a trailing slash — a fix that
  made the script quiet rather than correct would pass everything else,
  which is the failure mode of every "just relax the assertion" edit.

  Measured: with a clean `--public` consumer installed, `/dir` and `/dir/`
  now both exit 0 and report `in sync`; a one-line edit to `base.css` still
  exits 1 with `STALE` through either spelling.

### Added (previously unreleased)
- **`install.sh --public`, and a drift checker that cannot be fooled by a
  second copy of the runtime.**
  The library ships a runtime in two homes for some consumers. The normal
  one is `src/js/cli-mono.js`. The other is `public/cli-mono.js`, served
  verbatim, because Astro TREATS `<script src>` as a bundler asset
  reference: when the src is a variable it cannot resolve, the tag is
  **dropped from `dist/` entirely** while the HTML comment above it still
  ships, so the page looks wired up and has no runtime at all. `is:inline`
  fixes it, and a copy in `public/` is what makes `is:inline` serve
  something.

  The problem was not the shape. It was that **`install.sh` could not
  produce it**, so a consumer that needed a verbatim copy had to maintain
  one by hand - and `check-design-sync.sh` only compared the five paths in
  its `MAP`, so a `public/` copy was invisible to it by construction.

  Measured, not predicted. oem-portfolio reported **`in sync`** on every
  audit run for three days while the runtime it **served over HTTP** was 140
  lines behind the library:

  | file | state |
  |---|---|
  | `oem-ui/src/js/cli-mono.js` | 684 lines, the origin |
  | `oem-portfolio/src/js/cli-mono.js` | byte-identical - the check passed on this |
  | `oem-portfolio/public/cli-mono.js` | **544 lines, the one the browser ran** |

  The stale copy was missing `initNav` entirely (the drawer, the scrim, the
  body scroll-lock, Escape), the copy-button re-init bind guard, and the
  DOM-read guard key list - which is the black-flash fix. Every green signal
  agreed: the vendored copy was current, the CSS was identical, the build
  was clean.

  What ships:

  - **`install.sh --public`** installs both JS files into `public/` from the
    same `$FROM`, so the two copies cannot disagree with each other, and
    prints the shape (`is:inline`, `import.meta.env.BASE_URL`) so a consumer
    does not go re-deriving it.
  - **`check-design-sync.sh`** gains an `ALT` map for the verbatim homes
    (`public/` and flat). Present, they are compared as hard as `src/js`;
    absent, they are silent, because a consumer needs no verbatim copy and
    demanding one would make the check cry wolf on every project not using
    the flag.
  - **A shadow scan.** `MAP` and `ALT` are still a whitelist, and a
    whitelist is a hole: any other copy the consumer holds is now reported
    as `SHADOW` (it differs) or `ORPHAN` (it is byte-identical on a path
    nothing compares). **Both fail.** An identical copy is not safe - it is
    precisely the state the drift grows out of.

  Two bugs found while building it, both by the suite rather than by
  reading:

  - The shadow scan first skipped candidates by **basename**, which silently
    skipped every file called `cli-mono.js` - including the `public/` one it
    exists to find - because `MAP` also has a file of that name. It now
    matches the full destination path. This is pinned by mutation #4.
  - `ORPHAN` originally failed even a *current* `public/` copy, which would
    have made `--public` unusable. The first version of the test caught it
    by failing on a consumer that was provably in sync.

  `oem-portfolio` is migrated: its `public/` copy now comes from
  `install.sh --public` and is byte-identical to the origin, and its CI runs
  the drift checker over **every** copy the repo holds, `public/` included.
  That CI step degrades to a skip when the runner has no oem-ui checkout,
  because a step that can only ever pass or fail on one machine gets
  deleted rather than obeyed.

  Verified in WebKit at a 390px iPhone viewport, over HTTP, against the
  bytes actually served: `tests/verify-shadow-copy-webkit.py` (12 checks).
  It asserts the progressive-disclosure contract in whichever direction the
  site needs - and oem-portfolio turns out to ship **no** nav toggle, so
  `.cm-js` must *not* be set, and all three nav links must stay visible and
  above the 44px floor. An earlier draft of that probe asserted a drawer
  exists, which is a probe describing a site it was not pointed at.

  Mutation: `tests/mutate-shadow.mjs`, 11 mutations, **11 caught, 0 not
  caught, 0 NO-OPs**. One of them initially survived - making `SHADOW`
  advisory - because the test ran the shadow case while `public/` was still
  stale, so `STALE` alone held the exit code at 1 and the assertion passed
  for the wrong reason. The test now isolates each verdict.

- **`cli-mono-theme-guard.js` — the FOUC guard as a shipped file, and
  three consumers migrated onto it.**
  The fixed guard (reads its key list from `<html>` at run time) existed in
  exactly two places: inside `src/astro/Head.astro`, which `install.sh` does
  not ship, and inside the runtime, which cannot be used from `<head>` —
  the guard runs before the runtime bundle exists, so anything it read from
  the module was empty at that moment.

  The consequence was measured, not predicted: every consumer that owns its
  own `<head>` had re-implemented the guard, and the deep-audit script
  reported five of them. `links` had a `themeInitSnippet(storageKey,
  legacyKeys)` helper that took the key list as a **build-time argument**,
  which is precisely the bug the library fixed — it cannot see a theme saved
  under a legacy key, so every returning light-theme visitor got a black
  flash. `oem-portfolio` still had the older single-hardcoded-key form.
  `dev-blog` had a correct copy that would still drift.

  The guard is now one file, installed by `install.sh`, compared by
  `check-design-sync.sh`, and inlined by consumers with a `?raw` import. All
  three consumers migrated; their hand-rolled copies and `links`'s
  `src/lib/cm-theme.ts` are deleted. `check-design-sync.sh` now treats an
  un*referenced* guard as a **failure** rather than a note: the runtime can
  legitimately go unused in a static site, but an unused guard is a black
  flash, and the file sitting there reads as adoption.

  `Head.astro`'s `themeKey` / `legacyKey` props are now a documented
  fallback for a host that has *not* declared the attributes; they must not
  become a way to build a second key list, which is the original bug.

  **The bug this cycle shipped and caught, which is the reason the file
  carries a warning about itself.** The guard is inlined verbatim into
  `<head>`, and the HTML parser ends a script element at the first closing
  tag it sees *whether or not it is inside a JavaScript comment*. The first
  version of this file documented its own usage by writing the closing tag
  literally in its header comment. The build succeeded, all 269 contract
  tests passed, `links` deployed a working page, and **every visitor got no
  guard at all** — the parser cut the file at the comment, so the shipped
  script was 2,128 bytes of prose with the entire body missing. Found by
  asserting on the built bytes rather than the source.

  The suite now has a check that the guard file contains no
  script-closing-tag sequence, no script tag and no HTML comment sequence
  **anywhere in the file**, a check that the built head carries a real
  self-invoking body positioned before `<meta charset>` and the first
  stylesheet, and `tests/verify-guard-webkit.py`, which seeds a stored theme
  under a *legacy* key in WebKit at a 390px iPhone viewport and measures the
  **painted** background, not just the attribute.

  Measured in WebKit at 390px: 10 cases across three consumers, all
  correct. A legacy-key light theme on `links` paints `rgb(250,250,250)`;
  reverting the guard to the single-key form drops it to `rgb(10,10,10)` —
  the black flash, measured. 0 sideways-scroll and the guard confirmed
  inline in `<head>` on all three. 6 mutations, 6 caught, 0 no-ops.
- **`.cm-chip` — a state chip for table cells and row summaries.**
  The library had `.cm-status` (a full-width strip) and `.cm-tag` (a chip
  with no state), and nothing in between, so every consumer that needed
  "scored / warming / error" in a dense table cell hand-rolled one. The
  first one measured was hermes-hearth's `.pill` family: 20 hex literals,
  four states differentiated **by hue alone**, and the two
  `color: var(--ink-dim)` states (`pill idle` and `pill set`) carrying no
  cue at all.

  Since the palette is greyscale by contract, a state cannot be carried by
  colour, so each state carries a second, non-hue cue as a `::before`
  glyph — circle, triangle, cross — the same treatment `.cm-status`,
  `.cm-toast` and `.cm-alert` already use and for the same reason.
  `.cm-chip--set` is dashed, for "this value is not the default", which the
  value itself cannot say.

  Two forms, not one, and the split is measured rather than taste: the
  **base is a mark** and deliberately does *not* reach `--tap`, because
  forcing the floor on an inline chip in a table cell inflates the row from
  39.6px to 60.5px at 390px (+53%) to make something that is not a target
  look tappable. `.cm-chip--action` is the interactive form and does carry
  `min-height: var(--tap)` from the token.

### Fixed
- **The tap-target check was verifying one component out of four.**
  `INTERACTIVE` listed `cm-tab` and `cm-nav__link`, neither of which has
  ever been a class in this library (the tab is `.cm-tabs__tab`), and a
  `continue` on the un-matched case meant those two were skipped silently
  while the suite reported success. A vacuous pass is worse than a failure
  because it reads as coverage. The list is corrected, the skip is now a
  failure that names the misspelling, and the lookup is a real rule walk
  (recursing into at-rules, accepting a selector list or an ancestor
  prefix) instead of a regex over raw text. `.cm-chip` was in that list
  too, reserved long before the component existed.
- **`.cm-nav-toggle` reached 44px by accident.** The burger's size came
  from the header being a stretched flex row, not from any declaration on
  the button itself — so making the header a plain block would have left
  the phone's only way into the nav as a 12px target (the bar box). The
  floor is now declared on the rule.
- **A check could pass on a sibling's declaration.** `[role='tab']` shares
  one block with `a, button, label, input, textarea, select` and
  `[role='button']`, so asking "does this block mention `var(--tap)`" is
  answered by `a`'s floor and passes with the tab at 20px. The element is
  now named in the prelude and its own value read.

- **The FOUC guard could not see a theme saved under a legacy key.**
  `themeInitScript()` built its key list from the module-level
  `LEGACY_KEYS`, which is still `[]` at the moment the inline `<head>`
  snippet is evaluated — the guard necessarily runs *before* the runtime
  bundle has executed. The emitted snippet therefore carried exactly one
  key, so a returning visitor whose theme lived under a pre-library key
  got a black flash: the precise failure the guard exists to prevent.
  It now reads `data-cm-theme-key` / `data-cm-theme-legacy` from `<html>`
  at run time, which is the same declaration the runtime uses, so the
  guard and the toggle can no longer disagree about where the saved theme
  lives. The existing test passed only because it called
  `setLegacyKeys()` first — something a `<head>` snippet structurally
  cannot do. That test is replaced by two behavioural ones that evaluate
  the snippet in a `<head>`-shaped context with no module state seeded.
  `tests/mutate-fouc-guard.mjs`: 6 mutations, 6 caught, 0 no-op — and the
  first one restores the old implementation verbatim, so the regression
  itself is what gets tested.
- **dev-blog's FOUC guard was in the wrong document position.** It lived
  in `Header.astro`, which renders inside `<body>`, so it ran *after* the
  stylesheets had painted — the flash was still happening. Moved to
  `BaseHead.astro`, the component that owns `<head>` and renders on every
  page, and rewritten to read the same `<html>` attributes the runtime
  does instead of a hand-typed `['oem-log-theme', 'cm-theme']`.
  The library's own `<Head>` had the same hand-typed key list; it now
  reads the same attributes, and accepts `themeKey` / `legacyKey` props.
  Two new contract checks derive the expected keys from each consumer's
  own `<html>` tags, so a guard that searches a different key than the
  runtime will is now a build failure instead of a black flash.
  (The first version of that check asserted "more than one key" and
  failed on oem-portfolio, which legitimately has exactly one; the
  invariant is consistency with `<html>`, not cardinality.)

### Added
- **A `variants` showcase section, and a reachability contract test.** 26
  classes were defined in the stylesheet and rendered nowhere: `.cm-tag`,
  `.cm-tag--accent`, `.cm-rule`, `.cm-rule__label`, `.cm-media`,
  `.cm-status--warn/--err`, `.cm-toast--*`, `.cm-term__line`,
  `.cm-spinner--lg`, `.cm-rows--column/--stacked`, `.cm-row__icon` and
  `.cm-head__title`. Four of them ship to a **live** consumer
  (oem-portfolio renders `cm-tag` and `cm-rule` on its projects pages), so
  this was surface in production that no one had ever seen rendered. A new
  check now walks the BUILT page and fails if any defined class is
  unreachable - and, in the direction that actually bites, if any rendered
  class is styled by no rule (the renamed-without-selector bug).
  `tests/mutate-variants.mjs` mutation-checks both: 10 mutations, 10 caught.
- **`.cm-header__icon-link` is now demonstrated.** The showcase never
  passed `extraLinks`, so a class oem-portfolio's own Header renders was
  unreachable here.
- **Code blocks with a copy button.** `.cm-codebar` (the wrapper that gives a
  `<pre>` a label row and a home for a control), `.cm-copy` (the button) and
  `.cm-copy__state` (a reserved-width glyph slot), plus a `<CodeBlock>` Astro
  component. The runtime has bound `[data-cm-copy]` since it shipped and every
  consumer has it vendored, but **not one page in the fleet had a button
  using it** - a capability that cannot be reached is not a capability. The
  copy control is composed from `.cm-btn .cm-btn--sm` rather than a parallel
  button skin, so it inherits the tap floor and every button fix for free.
- **CI.** `npm ci`, `npm run build`, `npm test` on the pve-scripts
  self-hosted runner, because the Actions minute budget on this account is
  exhausted and a GitHub-hosted runner will not start a job at all. A runner
  was registered for this repo; personal-account runners are per-repo.

### Fixed
- **A long tag overflowed its column.** `.cm-tag` is `inline-flex`, so it is
  a BFC root: it laid out at its own max-content width and a single long
  word pushed 26px past a 220px row, measured in WebKit at both 390 and 320.
  oem-portfolio renders these inside an aside. Fixed with `max-width: 100%`
  + `min-width: 0` + `overflow-wrap: break-word` - **`break-word`, not
  `anywhere`**, which also shrinks min-content sizing and splits `.cm-*`
  identifiers mid-token (a sibling check bans it for exactly that reason).
- **Three consumers were stale** on the `.cm-copy` tap floor
  (`min-height: 0` vs `var(--tap)`), so every copy button on links.oem.ngo
  was under 44px. Re-vendored with `scripts/install.sh`.
- **One click copied twice.** `initCopy` was the only `init*` in the runtime
  with no bind guard, and `init()` runs again on every `astro:page-load`, so
  each run attached another click listener. Measured in WebKit at 390px:
  after a re-`init`, one click on a copy button produced 2 clipboard writes.
  It now carries `data-cm-copy-bound` like the burger, the tabs and the
  dialogs.
- **A successful copy was invisible.** The runtime has set `.is-copied` since
  it shipped and the library had **no rule for it anywhere** - the label text
  changed and the only feedback was the motion. The state now steps to
  `--ink` on a `--bg-3` surface, a non-hue cue that survives greyscale. A
  failure path got an `.is-error` class for the same reason.
- **The copy button destroyed its own glyph slot.** The runtime wrote
  `btn.textContent = 'copied'`, which replaces the button's children, so a
  button carrying a reserved glyph lost it on the first copy and could never
  get it back. The label is now written into a `[data-cm-copy-label]` slot,
  and the button keeps its tick.

### Fixed
- **The repo only worked on the machine it was written on.** A clone
  anywhere else had a symlink pointing into a local NFS mount, hardcoded
  LAN URLs as its test defaults, and absolute paths into a home directory.
  The WebKit harnesses now read `OEM_UI_URL` / `OEM_UI_SCRATCH`, the
  mutation harnesses resolve the repo from their own location, and the sync
  checker defaults to the checkout it lives in.
- **A committed symlink published the storage layout.** The SAME-PATH
  `oem-ui` link is a local convenience; it is now gitignored.
- The scroll-spy attribute assertions matched the burger's
  `data-cm-nav-toggle` prefix, so deleting the real `data-cm-nav` left the
  suite green. Both are now asserted where they are assigned.

### Fixed
- **The mobile drawer rendered 0px tall and was invisible.** `.cm-header`
  carried `backdrop-filter`, which makes an element the containing block
  for `position: fixed` descendants, so the panel's `inset-block: 0`
  resolved against the 62px header instead of the viewport. The blur is
  removed from the header and from `.cm-header__nav` (the panel's own
  parent, which trapped it identically), and `--header-bg` is now solid
  in both themes rather than `rgba(..., 0.92)`, since a translucent header
  with nothing to frost it shows content through it. The panel measures
  320px wide and 781px tall at 390px.
- The burger's `:nth-child(2)` middle-bar rule matched nothing, because
  `::before` and `::after` do not count toward `:nth-child()`. The middle
  bar fell back to `top: 0`, landed on the first, and the burger drew two
  lines.
- The burger now leads on the left edge, as a direct sibling of the brand,
  so `order` has something to order. It was a child of
  `.cm-header__controls`, where no `order` value could move it.

### Changed
- The mobile nav region slices in `tests/run.mjs` were empty, so every
  check in the block was passing vacuously: `indexOf` from an offset
  searches from that offset, and the panel moved into the media query
  after the burger's.
- The tap-floor check asserted the `padding` that used to imply the floor
  rather than the `min-height` that now delivers it.


### Added
- **Mobile nav disclosure.** `.cm-nav-toggle` collapses the header nav into a
  burger panel under 640px, with `aria-expanded` / `aria-controls`, Escape to
  close (focus returns to the button), close-on-link-tap, close-on-outside-click
  and a rotate-to-desktop reset. The collapse is scoped to `.cm-js`, which the
  runtime sets on `<html>` only after it has bound the toggle, so a reader
  without JavaScript keeps every link inline.
- The burger morphs to an X on `aria-expanded="true"`, and the transition sits
  in the existing `prefers-reduced-motion` guard alongside every other
  animation in the system.
- `tests/burger-webkit.py`-style verification: 22 WebKit checks at a 390px
  iPhone viewport, including a JavaScript-disabled context.

### Fixed
- **`SITE.title` was the placeholder `my site`**, so the showcase header read
  `$ my site`. It now reads `$ oem/ui`, matching the `$ oem/links` and
  `$ oem/log` prompt convention. A consumer that copies `config.ts` must
  change it, which the file's own comment now says.
- **An icon button cleared the tap floor in height but not width** — 44x32.
  `min-height: var(--tap)` in the coarse-pointer block could not beat the
  `width: 32px` that `.cm-icon-btn` declares, and base.css loads before
  components.css, so the override had to live beside the class. The burger is
  now exactly 44x44 on a touch pointer.
- **`verify-nav-webkit.py` aborted after its checks** when the showcase outgrew
  WebKit's 32767px full-page screenshot limit, reporting a green suite as a
  crash. The shot is now best-effort and the run reports its real result.

### Added

- **`<strong>` / `<b>` is an element default.**

  The library styled every element it owns except the one a prose block
  leans on hardest. A bare `<strong>` got the browser default, which
  carries **no colour step at all** — only weight. Inside a paragraph
  set in `--ink-dim` there was therefore nothing to read but the stroke
  weight, and on this system's greyscale ramp that is the weakest cue
  available.

  oem-log had re-declared it in **two separate pages, in two separate
  Astro scoped blocks** (`.hero-desc strong`, `.about-body strong`),
  which is the duplication this library exists to prevent: a second
  implementation of surface the design system already owns, so a future
  library fix would never reach it.

  ```css
  strong, b { color: var(--ink); font-weight: 700; }
  ```

  Both cues, deliberately. Weight survives greyscale; colour is the
  second, and it is the same `--ink` / `--ink-dim` pair the row title
  already uses against its description. Measured:

  | | dark | light |
  |---|---|---|
  | `--ink` on `--bg` (legibility) | 16.16:1 | 18.09:1 |
  | `--ink` on `--panel` | 15.41:1 | 17.32:1 |
  | the emphasis step, `--ink-dim` → `--ink` | 2.24:1 | 2.13:1 |

  The step is a *relative* cue and is deliberately below 4.5:1 — WCAG
  measures text against its surface, which the top two rows clear
  comfortably. It is more than double the library's own subtle
  `--ink-faint` → `--ink-dim` step of 1.24:1, which is the bar it has to
  clear to read as emphasis at all.

  An element default rather than a `.cm-*` class, for the same reason
  the form controls are: a bare tag with no class on it is the case that
  has to work, so a class would be a class nobody remembers to add.

  Demonstrated in the showcase's prose section, rendered **inside a real
  `--ink-dim` paragraph** — deliberately a `.cm-lede`, not a `.cm-prose`
  paragraph. `.cm-prose` is itself `--ink`, so a `<strong>` there computes
  to the same colour as its paragraph: the suite was green, the page
  built, and the specimen was invisible. Found by measuring in WebKit,
  not by reading the markup; there is now a test and a mutation for it.

  Measured in WebKit at 390px, both themes, on the built page:

  | theme | `<strong>` | its paragraph | weight |
  |---|---|---|---|
  | dark | `#e8e8e8` | `#9c9c9c` | 700 |
  | light | `#111111` | `#4a4a4a` | 700 |

  Covered by two contract tests (structure + one-owner, and legibility
  computed from the real tokens in both themes) and 11 mutations in
  `tests/mutate-emphasis.mjs`, all killed, none a no-op. The one that
  matters most: **deleting the entire rule** while the word `strong`
  still sits in the comment above it and in the showcase copy. A
  substring check scores that as a pass; the selector parser does not.

- **`.cm-lede`, `.cm-split` and `.cm-back`, plus a measure scale.**

  Three page shapes the library did not own and every consumer had
  re-implemented with its own numbers. oem-portfolio carried a 348-line
  `global.css` holding `max-width: 68ch`, `max-width: 58ch` and a
  `grid-template-columns: 1.6fr 1fr`, none of them named; this library
  had `34ch` typed inline in a single rule. A measure is a property of
  the type, not of a component, so it now has tokens:

  | token | value | for |
  |---|---|---|
  | `--measure` | `68ch` | a reading column — prose, and the lede |
  | `--measure-narrow` | `34ch` | one compact block that must not re-wrap |

  Declared once in `:root` and the same in both themes, so light and dark
  cannot silently disagree about how long a line is. `.cm-state__body`
  now reads `var(--measure-narrow)` instead of its own `34ch`.

  The split's two decisions are baked in rather than left open: it
  **stacks below 700px** (two columns of text on a phone is two
  unreadable columns, so the single-column rule is the default and the
  two-column rule sits inside a `min-width` query), and the columns are
  **`1.6fr / 1fr`**, because the aside holds a label and a value and at
  `1fr` the aside starts wrapping its own values.

  Mutation-checked: `tests/mutate-layout.mjs`, **8 killed, 0 missed,
  0 no-op** — including dropping the token, redeclaring it per theme,
  restoring the raw `ch` literal, un-stacking the split, lifting the
  two-column rule out of its query, and deleting each new rule outright.

  Two of those mutants first reported MISSED, and both times the bug was
  in the test, not the code. A class was "defined" if its name appeared
  anywhere in the file, which a **compound selector**
  (`.cm-back:hover .cm-back__arrow {`) and an **explanatory comment**
  both satisfied, so deleting the whole rule left the suite green. The
  check now walks the rules and requires a class to be a selector on its
  own. A substring search for "is this class defined" is a test that
  stops testing the moment a comment is written well.

- **The drift checker now verifies a vendored layer is actually loaded.**
  It compared bytes and nothing else, so it reported `in sync` for a week
  on a project that had all four files vendored and imported none of them:
  that site rendered its own 264-line design system with `--ink-faint`
  at 2.66:1 contrast, while a byte-identical copy of the fixed values
  sat unused in its `src/`. A copy is not adoption.

  `scripts/check-design-sync.sh` now also reports `UNREACHABLE` for a layer
  no source file references, matched on the file name so both the JS-import
  and the CSS-`@import` routes count (oem-portfolio uses the latter; the
  first version of the check flagged it, which is the same failure as a
  check that never fires). It skips a project with no source files at all —
  that is not drifted, it is not built yet.

  The runtime is reported as a `note`, never a failure: a static site can
  adopt the design system and want no theme toggle. Making it strict is
  the obvious next edit and it would be wrong, so a test pins it.

  Mutation-checked: `tests/mutate-reachability.mjs`, **7 killed, 0 missed,
  0 no-op** — including the mutants that drop the report, drop only the
  non-zero exit, revert to path matching, scan the vendored dir, and gate
  on `src/` existing.

- **`.cm-post-head`, the article variant of `.cm-head`.** `<PostHead>`
  shipped `cm-post-head` on its `<header>` while the stylesheet had no
  rule for it, so the article head rendered with none of the separation
  it was written for. It is now a real class: the same top padding as a
  page head, a `1px` rule under itself, and a `margin-bottom` that
  opens the gap to the prose below — the rule sits on the header and
  the prose is its sibling, so there is no child to collapse against.
  The showcase now renders `<PostHead>` in the prose section, so the
  build compiles the component and the rules are proven in a browser
  rather than only asserted.

- **`.cm-tooltip` demonstrates all four alignment variants.** The row
  had the centred tip and `--below`; the centred case is the one with a
  constraint (a tip is far wider than the button it centres over), so it
  is the one that most needed showing. `--start`, centred, `--end` and
  `--below` are all in the showcase now, which is what makes "reach for
  `--start` or `--end` near an edge" a fact on the page rather than a
  thing a reader has to infer.

### Fixed

- **The page scrolled sideways on a phone, by 27px at a 390px viewport.**
  Measured, not reported: `window.scrollX` went 0 -> 27 and the document
  was pinned at 418px at 390, 375 and 320 alike. Bisecting the tree one
  subtree at a time put it on `.cm-tooltip__tip` and on nothing else —
  hiding the tooltips drops the document from 411px to 320px exactly. A
  tip is routinely far wider than the button it describes (measured 288px
  of tip on a 79px button) and it is `position: absolute`, so an overhang
  widens the document instead of clipping inside it.
  Two parts, and the first is not sufficient on its own:
  - `overflow-x: clip` on the root. `hidden` would also stop the scroll
    but silently breaks `position: sticky` for every descendant, because
    a hidden box becomes the scroll container for its sticky children.
    The header is sticky, so `clip`, which clips without creating a
    scroll container. Re-measured after: the header still sticks.
  - the tip is capped with `min(18rem, 100vw - 2 * var(--gutter))` rather
    than a bare `18rem`, so the cap is right at every width instead of
    only the one it was written for.

  After, in WebKit at `device_scale_factor=3`, `is_mobile`, `has_touch`:
  390 and 375 — the widths this is read at — 0 sideways scroll, all four
  tooltip variants inside the viewport, tips one line tall, header
  sticky, 0 elements under the 12px floor, 0 JS errors. Desktop 1440
  unchanged at 0.

  Known and deliberately not fixed: at 320px a **centred** tip over a
  trigger near the right edge still overhangs and the page still scrolls
  49px there. CSS cannot detect the collision, and pretending otherwise
  would mean shipping a fake. The showcase now demonstrates all four
  alignment variants so the workaround is discoverable from the page,
  and the test pins what is actually claimed rather than this.

- **A shipped Astro component could emit a class no stylesheet defined.**
  The markup and the stylesheet were two hand-maintained lists and
  nothing compared them. `<PostHead>` carried a dead `cm-post-head` for
  months; nothing noticed because the showcase never rendered the
  component, so `astro build` never compiled it either. A dead class
  still builds, ships and renders — it only styles nothing.
  Two checks now close this:
  - every `cm-*` class a component emits must be the **subject** of a
    rule that declares something, in `components.css` or `base.css`.
    "Subject" matters: the first cut accepted a class named anywhere in
    a selector, and a mutation proved it — `.cm-post-head .cm-kicker`
    mentions the class, so deleting `.cm-post-head` outright left the
    suite green. A class named in only a descendant rule styles nothing
    when it is the element.
  - every component in `src/astro/` must be imported **and rendered** by
    the showcase, so nothing ships unrendered. `Head.astro` is exempt
    with a stated reason (the showcase is a single page with an inline
    `<head>`; a second would double the charset, title and theme guard),
    and the exemption fails if the showcase ever does start rendering it.
  - `astroFiles`, the list the "ships" check iterates, was missing
    `Card`, `Meter`, `Stat` and `TimelineItem` — they were added later
    and the list was never updated, so four shipped components were
    never asserted to exist.
  Verified by `tests/mutate-posthead.mjs`: 6 mutations caught, 1
  equivalent (a loose parser is harmless while a class still has
  descendant rules; the compound mutation proves the case), 0 missed,
  0 no-ops, suite green after restore.

### Added

- **Two more components: `.cm-cards` / `.cm-card`, and `.cm-meter`.**
  A card is a unit of content with a title, so it needs more room than
  a `.cm-kv` row and less than a page; the library had no honest way to
  express one, and every consumer was hand-rolling a private version
  that did not line up. Pure CSS, no runtime.
  - The card grid is `auto-fit` with a `min(20rem, 100%)` floor, and
    `.cm-card` is `height:100%` with a `flex:1 1 auto` body. That pair
    is what makes a two-line card and a six-line card in the same row
    share a bottom edge instead of ending ragged.
  - `.cm-card` is `position:relative` + `overflow:hidden` because
    `.cm-card--accent` is a 2px left border: without the clip, a
    bordered card leaves square nubs outside its own `radius`.
  - `.cm-card__link::after` stretches to the whole card so the tap
    target is the card, not 20px of footer text. It is on the **anchor**
    rather than the card, because an overlay pseudo-element on the card
    itself would sit above the text and break selection.
  - `.cm-meter` draws its fill from `var(--cm-meter-fill, 0%)`, which
    the caller sets from the same number it prints beside the bar. A
    fill width set independently of the printed value is a chart that
    disagrees with its own caption, so the two are now structurally
    one value. The `0%` default means a missing property renders an
    empty track rather than a full one.
  - The meter track is `aria-hidden` and the value is real text: a bar
    is a picture of a number, and a screen-reader user gets the
    number, not the picture.
  - `Meter.astro` **throws at build time** on a `pct` outside `0-100`
    (inclusive, so a 100% bar is legal) or a non-finite value. A
    silently clamped bar is a chart that quietly misstates the data.
  - `Card.astro` is slots-only — head, default and foot. A hardcoded
    "status badge" or "credential ID" would bake one consumer's data
    model into the library.
  - New micro-labels are floored at `--min-font` in the existing
    coarse-pointer block, like every other small type in the system.

- **Two record components: `.cm-stats` / `.cm-stat`, and `.cm-timeline`.**
  A metric is not a `.cm-kv` row and a work history is not a `.cm-rows`
  list, so both were being re-declared privately by every consumer that
  needed one. Pure CSS, no runtime.
  - The tile grid is `repeat(auto-fit, minmax(min(9rem, 100%), 1fr))`,
    not a fixed column count: the tile count is data, and a hardcoded 3
    strands a half-row at four tiles and an empty column at two. The
    `min()` keeps a single tile from forcing horizontal scroll at 320px.
  - `.cm-stat__val` is capped **below** the section `h2` and a test
    enforces it. A metric tile is allowed to be emphatic; it is not
    allowed to out-shout the heading that introduces it, and that
    inversion is invisible in review and obvious on the page.
  - The timeline rail and dot are drawn on **`.cm-timeline__item`**, not
    on the list. A rail drawn on the list cannot know where the final
    record is, so it either runs past the last dot (implying an entry
    that does not exist) or needs a script to trim it. On the item,
    `:last-child` ends it and the cost is zero.
  - The dot is a square and is centred on the rail by a negative
    half-width, so the mark and the line can never drift apart. A test
    asserts the offset is exactly `-width / 2`.
  - `--now` marks the current record by **filling** the dot with
    `--ink` rather than introducing a hue. This palette is greyscale;
    a colour here would be the only colour on the page, and it would
    print wrong.
  - `.cm-timeline__body` cancels the inherited `::before` list marker,
    which would otherwise snap a wrapped line back to the container
    edge and run it under the rail.
- **`Stat.astro` and `TimelineItem.astro`.** Both take every string as a
  prop and hardcode no identity. `TimelineItem` emits the rail/dot
  classes itself, because a consumer that forgets one gets an un-drawn
  timeline that looks like a styling bug rather than a missing class.
- **A `records` section in the showcase**, in the nav between overlays
  and prose, and a README section documenting every class above.

- **Five native-first interactive components: `.cm-tabs`, `.cm-dialog`,
  `.cm-toast`, `.cm-dropdown`, `.cm-tooltip`.** Four of the five are the
  platform's own element doing the platform's own thing — a `<dialog>`
  opened with `showModal()`, a menu built on the Popover API, a tooltip
  revealed by `:hover` / `:focus-within` — so focus trapping, light
  dismiss, focus return and the ARIA live-region wiring are the
  browser's job and the library ships no code for them. Only the tablist
  needs script, because the platform has no tab widget and the roving
  `tabindex` is the one part of the ARIA contract that CSS cannot
  express. No dependency was added and no build step.
- **`--scrim`.** The one token the modal backdrop needs, and it is
  defined separately in every theme block including both
  `[data-cm-theme]` subtree scopes. The same alpha over near-black and
  over near-white does not dim the page by the same amount, so a single
  literal is wrong in one of the themes by construction.
- **`cliMono.toast(nodeOrString)` / `cliMono.dismissToast(node)`.** The
  toasts were the one piece of these that genuinely could not be CSS:
  "transient" is a contract, and a contract needs someone to honour it,
  so the runtime mounts a toast into a live region and retires it.
- **`[data-cm-open="<id>"]` opens a dialog.** A consumer writes a button
  and an id rather than a script tag.
- **A new `overlays` section in the showcase**, in the nav between
  states and prose, and a README section documenting all five.

- **`HeaderLink.astro`** — a nav link that knows whether it is the page you
  are on and marks itself `aria-current="page"` when it is. It owns path
  matching, which is the part every consumer gets wrong: trailing slashes,
  query strings, hashes and a `base` prefix are all normalised, and an
  external href is never treated as the current page. The component decides
  only the attribute; the appearance stays with the library's
  `.cm-header__link[aria-current='page']` rule.
- **`<Header>` can express the current page.** `Link` takes `active: true`
  and it renders `aria-current="page"`. The rule for that state has shipped
  in `components.css` since the beginning and nothing could reach it.

### Fixed

- **A toast's close button was dead on any toast created after `init()`.**
  The listener was bound once, inside the init pass, so it only ever
  reached toasts that existed in the initial markup. Every toast the
  showcase creates comes from a click handler, which means the control
  the component documents as "or immediately via its close control" did
  nothing — with no console error and with the contract suite green. The
  binding now happens where the node is created, and the init pass still
  covers hand-written markup. Found by driving the real page in a
  browser; the fake-DOM test that existed built its tree *before* init,
  which is precisely the case that works. There is now a test for the
  other order.
- **The showcase announced every toast twice.** The demo built its toasts
  with `role="alert"` inside a `role="status" aria-live="polite"` region,
  so the region announced the insertion *and* the alert announced itself.
  The region owns the announcement; the toast must not double up. This is
  the same class of bug the alert glyph shipped with earlier, and the test
  that catches it now scans the script as well as the markup, because a
  section-scoped check reads markup that never exists and passes forever.
- **The scroll-spy measured with `offsetTop`.** That is relative to the
  nearest *positioned* ancestor, so a consumer with any positioned wrapper
  around its sections got the wrong link lit. It now measures with
  `getBoundingClientRect()` against the document. The spy was unreachable
  (no component emitted `[data-cm-nav]`), which is why it went unnoticed.
- **The shipped-component test could not see a deleted file.** It asserted a
  filename appeared in a list, which is a statement about the list. It now
  asserts the file exists on disk.

### Changed

- **`Header` wires its links to the runtime scroll-spy.** It emits
  `data-cm-nav` and `data-cm-spy`; the spy id is inferred from a `#section`
  href, so a single-page site gets the spy without repeating `spy` on every
  link. The two nav states stay separate attributes on purpose: `active` says
  where you are, `is-active` says what you are reading, and on a one-page
  site both are true of the same link.

- **`.cm-cursor` was never guarded by `prefers-reduced-motion`.** Every
  other animation in the system was; the blinking prompt was not, and
  a screen that never stops blinking is a real accessibility failure.
- **The three alert variants carried no glyph**, only a border colour,
  so a greyscale print rendered all three identically. Each now ships a
  distinct `\25cf` / `\25b2` / `\2715`, escaped so the source stays
  ASCII.
- **The showcase drew each alert glyph twice** — once as literal text in
  the markup and once from CSS `::before`.

### Changed

- **The project is now `oem-ui`.** Renamed from `cli-mono` (GitHub
  `omiinaya/cli-mono` → `omiinaya/oem-ui`, local `/root/projects/cli-mono` →
  `/root/projects/oem-ui`, `package.json` name, all docs, and the showcase
  copy). The design system itself is unchanged: the `.cm-*` class prefix, the
  `cm-theme` storage key and the installed paths `src/styles/cli-mono/` +
  `src/js/cli-mono.js` are deliberately NOT renamed yet, because oem-links is
  live on them. Renaming the prefix is a separate, later pass.
  `/root/projects/cli-mono` remains as a symlink to the new path so existing
  references keep resolving.

### Added
- **Async state components.** `.cm-skeleton`, `.cm-skeleton__line`,
  `.cm-skeleton__block`, `.cm-spinner`, `.cm-alert` with
  `.cm-alert__mark` / `.cm-alert__body` / `.cm-alert__title` /
  `.cm-alert__text` and `--ok` / `--warn` / `--err` variants, plus
  `.cm-table-wrap`, `.cm-table`, `.cm-table td.num`,
  `.cm-table-wrap:focus-visible` and `.cm-spec__chip--tap`. A surface
  that does not own its own empty/loading/error states lets every
  consumer invent them.
- **A `states` section in the showcase** demonstrating all of them.
- **A foundation section that documents the design language.** Colour
  swatches, the type scale, the eleven-step spacing scale and shape/motion
  specimens, each rendered from the token it documents rather than typed
  beside it: a swatch paints `var(--ink-dim)`, a spacing bar is
  `width: var(--space-N)`. `.cm-swatch` and `.cm-spec` are library
  components, so a consumer can document its own tokens the same way.
- `--swatch-col`, the swatch column floor, derived from the font
  (`1.4em + --space-2 + 15ch`) rather than a magic rem value, so a token
  name that is longer than any we have today still fits its column.

### Fixed

- **`--space-05` renamed to `--space-0`.** A zero-padded first step next
  to plain `1` read as a different scale. The specimen table is what made
  it obvious. The step list and the spacing tests now parse the scale out
  of `tokens.css` instead of restating its names, so a rename cannot break
  them.
- **A token name could be truncated in a swatch.** `--accent-bright`
  rendered as `--accent-bri…`. The chip is now font-relative and the label
  never wraps or ellipsises: a token name is either shown whole or the
  specimen is not a specimen of anything.
- **A specimen row's value pill claimed the whole line once it wrapped**,
  so `--space-10` ballooned to 283px and made its own row taller for no
  reason. It now keeps the width its text needs.
- **The foundation section set `margin-bottom: 1.8rem` inline**, a
  spacing value that is not on the scale, in the one block whose job is to
  prove the scale is used. Now `var(--space-7)`.

### Added

- **Per-project theme storage key.** `<html data-cm-theme-key="...">`
  selects the localStorage key, and `data-cm-theme-legacy="a,b"` lists
  any key the site used before. A value found under an old key is
  honoured and folded into the current one, so renaming a key never
  silently drops a visitor's saved theme. Unconfigured projects keep
  `cm-theme`.
- The theme toggle binds `[data-cm-theme-toggle]` **and** the
  `.theme-toggle` / `.icon` markup the oem projects already ship.

### Fixed

- **The runtime never shipped.** A relative `<script src="../js/cli-mono.js">`
  is not an Astro build asset, so the tag was emitted verbatim and `dist/`
  contained zero JavaScript. In the showcase that meant the theme toggle
  and every runtime feature were dead in the one place that demos them.
  Import the file instead so Vite bundles it.
- **The FOUC guard was rendered inside `<header>`**, which lives in
  `<body>` and runs after the stylesheets have painted. It now belongs in
  `<head>` and is the first node there, before even the charset
  declaration.

### Added

- **`.cm-row__icon`** — a fixed-width slot that centres a glyph or SVG
  beside a row, so the icon column stays aligned down the list
  regardless of what sits in it.
- **`.cm-rows--column`** — the flex-column row body (title over
  description) for dense indexes. The existing `.cm-rows--stacked` stays
  a block for prose-style rows; the two no longer compete for
  `flex-direction`.

### Fixed

- The showcase demonstrated `.cm-kv__hint`, which has never existed in
  the library, with a hardcoded inline margin. A new test asserts every
  `cm-*` class the showcase demos is actually defined, which is how this
  surfaced.

### Added

- **A spacing scale: `--space-0` … `--space-10`** (0.125 → 6rem), the only
  legal vertical and inline rhythm. The two layers previously carried **69
  distinct spacing values**, which is why two heroes built a week apart
  could not share a rhythm and why a tightened gap was indistinguishable
  from a bug. All 37 raw rem values in the library now resolve to a step;
  the largest visual change anywhere on the showcase is **2.4px**, and the
  page is 19px shorter. A test rejects any future raw rem/px spacing value
  in `base.css` or `components.css`, and one asserts the scale stays
  theme-independent so the two themes cannot drift apart.

### Added

- **`scripts/check-design-sync.sh`** — detects when a consumer project's
  vendored files drift from oem-ui source. With no arguments it scans every
  project under `/root/projects`; given paths it checks those. Exits 1 and
  names the fix command. Covered by two tests, both mutation-checked: the
  checker is executable, and it *fails* on a deliberately broken consumer.

  This exists because drift is silent. oem-links kept building and rendering
  fine for a week while 177 lines stayed stale, so every fix made in oem-ui
  after the initial migration was invisible there.

- **Layout regression tests.** The page had two left rails (content at 40px,
  header at 20px) because `main` reserves the gutter in `max-width` and then
  adds horizontal padding on top. Six new tests assert one left rail, one
  corner radius per surface, no doubled card padding, hanging indents, no
  mid-identifier wrapping, and nav separators between items only.

- **Checkbox/radio tap targets.** The drawn box is ~17px by design (it is a
  mark, not a target), but the row around it was only 17px tall too. The
  `.cm-field label` now has `min-height: var(--tap)`, so the whole row is a
  44px target on touch.

### Fixed

- **The drawn checkbox/radio still stretched on iOS.** Verified in real
  WebKit (the iOS engine) rather than Chromium: the box measured
  16.8×44, ratio 0.38 — a clear oval. `min-height: 0`, `align-self: center`
  and `aspect-ratio: 1` pin it to a square mark. The label row keeps the
  44px tap target; the control is the mark, the row is the target.
- `-webkit-appearance: none` now sits alongside `appearance: none`; the
  bare alias is ignored by older WebKit for form controls.

- **Drawn checkboxes and radios stretched into slabs.** Inside a label row
  carrying `min-height: var(--tap)`, a fixed-height child still stretched:
  measured 17x44 (ratio 2.62) instead of 17x17. Now `min-height: 0`,
  `align-self: center` and `aspect-ratio: 1`.
- **The unchecked state was invisible.** `--line` against the fieldset
  surface measured **1.25:1**; WCAG 1.4.11 requires 3:1 for a UI
  component's own edge. Now `--ink-dim` at 6.88:1.
- **The tick rendered as a dot.** Two 44-56% diagonal gradients inside a 3px
  inset shadow left a ~2px band on a 17px box. Replaced with a rotated
  pseudo-element.

- **Checkboxes and radios fell back to Arial.** `appearance: none` removes the
  native control and its font, so every drawn box rendered in Arial inside an
  all-mono design system. They now set `font-family: var(--font-mono)`.
- **Nav links hid their own headings.** The header is `position: sticky` with
  a z-index above the content, so jumping to `#buttons` resolved to top:63px
  while the header bottom was 61px — the heading rendered underneath it.
  `html` now has `scroll-padding-top` driven by a real `--header-h` token
  that the runtime publishes from the measured header via a `ResizeObserver`
  (the header wraps to two rows on a phone: 165px vs 61px, so no static value
  is correct).
- **The demo form mixed input types in one fieldset.** "listed in nav" and
  "pinned" are checkboxes while "public" and "unlisted" were radios in the
  same fieldset, implying a relationship that does not exist. Split into
  `visibility` (checkboxes) and `access` (radios).


- **Form controls.** `input`, `textarea`, `select`, `label`, `fieldset` and
  `legend` are now element defaults in `base.css`, so a bare `<input>` with
  no class is already on-brand — which is the form every one of the 59
  files across the fleet that uses a text field was re-declaring. Text is
  floored at 16px so iOS does not zoom on focus, and every control clears
  `--tap` on a coarse pointer. Checkboxes and radios are drawn rather than
  native, and the `select` arrow is CSS because the platform one vanishes
  against a dark surface.
- **Form layout:** `.cm-field`, `.cm-field__label`, `.cm-field__help`,
  `.cm-field__error`, `.cm-field__req`, `.cm-field-row` (two columns that
  collapse to one), `.cm-form`, `.cm-form__actions` (right-aligned, full
  width and stacked below 520px).
- The showcase is reachable from the LAN. `dev` and `preview` now bind
  `0.0.0.0` (set in both `astro.config.mjs` and the npm scripts) instead of
  Astro's `127.0.0.1` default, which refused connections from any other
  device. A contract test fails if either location loses the bind.
- `scripts/install.sh`. The repo is private and unpublished, so every
  install path the README documented was a 404: `raw.githubusercontent` is
  not readable anonymously, `npm i oem-ui` was never published, and the
  URLs pointed at branch `main` while the default branch is `master`.
  The installer copies the four files into one fixed layout (`--flat` for
  projects serving from a static dir), idempotently, and two tests keep the
  docs honest — one fails if Install prescribes a dead path, the other runs
  the real installer and diffs the result against the source.
- Mobile ergonomics belong to the shared layer. On coarse pointers every
  text-bearing component now floors at `--min-font` (12px) and interactive
  targets meet `--tap` (44px), so a new component inherits both by existing
  rather than by remembering to opt in. The floor is checked exhaustively:
  any selector declaring text under 12px must be covered, so the next
  small-text component cannot ship unfloored.
- `tests/mobile-check.html`, a dev-only harness that renders the built
  showcase at four device widths at once.

### Changed

- The header is styled in `components.css` rather than inside
  `Header.astro`'s `<style>` block. With the CSS scoped to the Astro file,
  every other framework got an unstyled header — the exact opposite of a
  reusable system. A test fails if the rules appear in both layers.

### Fixed

- The invalid form state never applied. `:not()` counts its argument for
  specificity, so the base `input:not(…):not(…):not(…)` rule landed at
  (0,3,1) and beat a plain `[aria-invalid]` at (0,1,1) — the state was
  written and silently lost in the cascade. The rule now matches the base
  selector's specificity, and a test asserts the counts. The state is
  carried by border weight and colour, since the palette is greyscale and
  hue would be the only cue available to a colourblind reader.
- The kicker's `~/` prefix rendered as `~ /`. The parent's `letter-spacing`
  is inherited by generated content, so tracking was applied between the two
  glyphs; the pseudo-element now zeroes it and restores the same gap as a
  margin, so the space after the prefix still matches the rest of the line.
- Inline `code` inside prose and key-value lists rendered at 11.81px on a
  phone. It is sized in `em`, which compounds below the floor, and was not
  matched by the `pre > code` rule; it is now floored at its definition.

- `pre` no longer widens the page on narrow viewports. A long line inside a
  flex or grid column stretched the document instead of scrolling inside the
  block, producing ~21px of horizontal overflow at 380px. `max-width: 100%` and
  `min-width: 0` on both `pre` and `pre > code` contain it; the block now
  scrolls internally.
- The header nav and link row can shrink (`flex-wrap: wrap` + `min-width: 0`),
  so a long nav wraps instead of forcing horizontal page scroll. A mid-range
  breakpoint tightens the link metrics so five links plus the brand stay on one
  row instead of stranding the last one.
- The key-value grid stacks below 520px. The two-column layout gave the value
  cell ~118px on a phone, which wrapped file paths through the middle of an
  identifier.

## [0.1.0] - 2025-09-26

Initial release. The design system behind oem/log, pulled apart into reusable
layers.

### Added

- `tokens.css` — layout, type, motion and color tokens for dark (default) and
  light, plus `data-cm-theme` scoping for subtree theming.
- `base.css` — element defaults, prose rhythm, themed scrollbar, focus rings,
  `prefers-reduced-motion`, `.cm-sr-only`.
- `components.css` — `.cm-*` components: buttons, list rows, status strip,
  page head, byline, list head, list-more, prose, media, cursor, rule,
  terminal panel, key-value grid, tag, footer.
- `cli-mono.js` — zero-dependency runtime: theme (FOUC-safe, persisted),
  sticky header scroll state, scroll-spy, copy-to-clipboard, footer year,
  external link hardening, Astro `astro:page-load` re-init.
- `src/astro/` — optional Astro components: `Head`, `Header`, `Footer`,
  `PageHead`, `PostHead`, `PostRow`, `StatusStrip`, plus `config.ts` as the
  single site-identity source.
- Contract test suite (`npm test`) asserting WCAG AA contrast from the real
  hex values, token single-sourcing, row truncation order, reduced-motion and
  focus-indicator presence, runtime dark-default and theme persistence, and
  that no Astro component hardcodes site identity.
- Showcase site rendering every component.

### Fixed

- Every text token passes WCAG AA (4.5:1) against every surface it renders on,
  in both themes. The original `--ink-faint` values failed (2.66:1 dark,
  3.31:1 light) while carrying real content (row descriptions, dates,
  key-value terms).
- List rows keep title and description on a shared baseline flex row. As
  inline text they collided, and the description overran the date column.
- Only the description truncates in a row. The title is the primary label and
  is never the thing the reader loses.
- Theme persistence uses a single `cm-theme` storage key and is applied
  before first paint, so a light-theme user no longer sees a black flash on
  load.

### Notes

- A frontmatter `import` of `cli-mono.js` in Astro is tree-shaken away and
  the runtime silently does nothing. Use a `<script src>` tag. Documented in
  the README and the test suite.
