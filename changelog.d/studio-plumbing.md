## Unreleased — style plumbing generalised to any list of styles

### Added

- **`<Head>` links every style in the `styles` prop, not just iris.**
  The hard-coded `hasIris` / iris link block is a loop over the declared
  list minus `void`, and each style's layers are emitted in the plan
  order — tokens, font, page sheet, delta — so a page that offers
  `['void', 'iris', 'studio']` gets all three styles' layers instead of
  one. Which files a style ships is decided by a build-time
  `import.meta.glob` over `src/styles/styles/*.css`, with the new
  `styleFiles` prop as the override for a flat install where the files
  are served but not on disk next to the component; `stylesDir` still
  picks the directory. A missing optional file is never linked, so a
  style that ships tokens but no font (or no delta) cannot produce a 404
  in `<head>`. With `['void', 'iris']` the output is byte-identical to
  the hard-coded iris links it replaced.

- **A segmented style toggle for three or more styles.** `<Header>`
  renders a cycling button only for two styles, unchanged. For three or
  more it renders a `role="group"` of options, one button per style, each
  carrying `aria-pressed` for its own state and a roving `tabindex`; the
  group carries `data-testid="style-toggle"` and each option
  `data-testid="style-toggle.option"` and `data-id="<style>"`. The
  runtime moves the selection with the arrows, Home/End and Enter/Space
  and writes `aria-pressed` / `tabindex` after every change. The group is
  `role="group"` rather than `role="radiogroup"` because the options are
  buttons with `aria-pressed` — a `role="radio"` option carrying
  `aria-pressed` is invalid, and `components.css` has no ARIA-attribute
  rules to key a selected state off.

- **`scripts/install.sh --styles <list>` and
  `scripts/make-scoped-entry.mjs` accept any number of styles.** The
  installer refuses an unknown or path-like name and keeps the
  single-`iris` behaviour. The scoped-entry generator skips a lane whose
  files have not landed yet, so a page axis can build before a lane's
  files exist; the installer remains the validator for a name the library
  does not carry. `tests/install-layout.test.mjs` covers a synthetic
  third style, an unknown name and a path-like name; the N-style verifier
  covers the skipped lane and the installer's refusal.

- **A `/studio/` page and `StudioPage` layout** with the kit entry
  points (`src/styles/studio/kit.css`, `src/js/studio/kit.js`) as
  scaffolding: the layout offers `void`, `iris` and `studio`, links a
  style only when its tokens file exists, and loads `kit.css` after the
  components layer and `kit.js` with a plain `<script src>` after the
  runtime, per the no-side-effect-import rule.

### Changed

- `tests/styles/{components,showcase,compare,runtime}.mjs` iterate over
  the styles a page declares (or the discovered `src/styles/styles/*.css`)
  instead of naming iris, and add a three-style case built from a
  synthetic `demo` style copied from iris's files plus a `ghost` style
  that ships nothing, so the suite passes without any particular style
  landing. The segmented toggle's markup and aria are asserted on built
  HTML: `role="group"`, three options with `data-id`, exactly one
  `aria-pressed="true"`, no `aria-checked`, no `role="radio"`.

### Notes

- `tests/run.mjs`'s compare-page check now reads the page's own `STYLES`
  constant and requires the built page to carry it plus one iframe per
  style, instead of hard-coding the old two-style string.