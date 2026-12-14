# preset-picker (studio kit)

New shared studio-kit component `<cm-preset-picker>`: a preset list
grouped by kind with search, current/dirty marking, inline
save/rename/delete with validation, built-in protection, cancelable
request events (`cm:preset-picker-apply|save|update|rename|delete`),
compact popover mode, and a programmatic API on
`window.cliMono.studio.presetPicker`. Token-only CSS with its own
forced-colors block; no new tokens (two requested in the doc).

## Added

- `src/styles/studio/preset-picker.css` — component styles
- `src/js/studio/preset-picker.js` — light-DOM custom element runtime
- `src/astro/studio/PresetPicker.astro` — Astro wrapper
- `src/pages/studio/preset-picker.astro` — showcase
- `tests/studio/preset-picker.test.mjs` — node contract test
- `tests/studio/verify-preset-picker.py` — Playwright harness
- `docs/studio/components/preset-picker.md` — component doc
