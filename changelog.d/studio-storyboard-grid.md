## Unreleased — storyboard-grid

### Added

- **`storyboard-grid`, a studio-kit component:** an ordered grid of
  panels grouped into scenes — running number, thumbnail or
  status-word placeholder, clamped caption with the full text in the
  accessible name, length, status word plus glyph through `--tone`,
  failure reason and badges. The component owns no data: open, move,
  add, remove and select are cancelable `cm:storyboard-grid-*`
  request events the host app answers by setting new data, and a
  prevented event leaves the board as it was. Selection is a roving
  gridcell with two-dimensional arrow navigation across scenes;
  locked panels refuse moves and removal with the reason in a live
  region; the `readonly` contact-sheet mode renders only select and
  open. Built-in text comes from a `strings` property /
  `data-strings` (§7.11), test ids derive from the overridable root
  (§7.1), and the sheet carries its own forced-colors block.

### Changed

- Panels render with `content-visibility: auto`, so a long board
  (12 scenes x 40 panels) skips layout and paint for cards the reader
  has not reached. On the same saturated host, first render of 480
  panels went from about 2.9 s to about 1.6 s. Grid order, focus and
  the two-column phone layout are unchanged.

New files only: `src/styles/studio/storyboard-grid.css`,
`src/js/studio/storyboard-grid.js`, `src/astro/studio/StoryboardGrid.astro`,
the showcase page, the node contract test, the WebKit harness
(`tests/studio/verify-storyboard-grid.py`) and the doc.