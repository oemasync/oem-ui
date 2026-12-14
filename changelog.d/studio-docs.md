## Unreleased — Studio kit conventions and claims registry

### Added

- **The studio kit's contract, in two docs.** `docs/studio/CONVENTIONS.md`
  states the rules every shared app component is built under — tokens
  only, no shared-file edits, the `data-testid` scheme, the `cm:*`
  event contract, state in attributes, per-file forced-colors blocks,
  and the tests and showcase a component must ship to integrate — each
  with its why, and the component-doc template the contract tests
  check for. `docs/studio/COMPONENTS.md` is the claims registry: 37
  components across the four apps, plus one requirements row (the
  slider: requirements on the existing `.cm-slider`, no new component);
  the nine S0 foundation rows oem-ui-61 is building include
  `queue-guard`, and there is no wishlist. Docs only; no CSS, JS or
  showcase change, so every existing page is byte-identical.
- **Controller decisions added to the conventions:** composed-part test
  ids (`<parent-root>.<slot>.<id>`), unprefixed kit tokens on the
  `--space-*` scale with no literal `var()` fallbacks, a per-component
  Strings contract (`strings` / `data-strings`, `{placeholder}`
  interpolation, English defaults), the corrected reduced-motion rule
  (kit files add no block; a busy indicator stops to a static
  `aria-busy` cue), harness facts (no Playwright in the worker
  containers — the controller's verifier runs the browser harness;
  WebKit by default; no real-clipboard dependence), the product name
  "Shaper", and the new `take-sheet` registry row.
