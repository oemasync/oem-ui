## Unreleased — the studio style

### Added

- **The `studio` style** (`src/styles/styles/studio.tokens.css`): a third
  LOOK independent of theme — warm dark (`#121010` family) and paper
  light (`#f6f1e9` family), Space Grotesk display over Inter body from
  the self-hosted woff2, 4/7/11px radii (radius-sm 4px in block 1 only),
  13px base type, no label tracking, and the kit hooks at studio sizes
  (`--playbar-h 7rem`, `--tray-w 20rem`, `--inspector-w 18.75rem`,
  `--rail-w 3.5rem`, `--lane-h 3.5rem`, `--knob-size 2.25rem`,
  `--thumb-min 7rem`). Its dark block carries the dark palette and its
  light block the paper one; `tests/styles/tokens.mjs` now grades that
  directly (dark `--bg` darker than light `--bg`, every style).
- **Kit hook tokens in every style** (`src/styles/tokens.css` void,
  iris block 1): `--playbar-h`, `--tray-w`, `--inspector-w`,
  `--rail-w`, `--lane-h`, `--knob-size`, `--thumb-min`, `--select-bar`,
  `--control-h`, `--control-h-compact`, `--font-display`,
  `--display-weight`, plus the `--cm-t*` motion steps, declared at each
  style's own values. Void and iris keep their rendered look (nothing
  reads the new hooks yet); the void-in-style block restates them at
  void values, and `tests/styles/tokens.mjs` checks every style's
  block-1 names against it.
- **The density switch** (`[data-cm-density='compact'|'cozy']`):
  re-values `--control-h` at `:root` scope so it works in every style;
  `--control-h-default` is the style's own rung and `--control-h-compact`
  the compact one. No attribute = the declared values, byte-for-byte.
  The switch deliberately does not re-value the `--space-*` ladder:
  `tests/run.mjs` asserts each step is declared once, in the plain
  `:root`, and any density block that redeclared `--space-2..5` would
  fail that invariant — so the spacing rung stays a decision for the
  check that owns the invariant, not for this fragment.
- **Waveform hooks per theme block**: `--wave-ink`, `--wave-played`,
  `--wave-cursor` at each style's own palette, including iris's print
  blocks (dark ink and light ink in their respective print themes).