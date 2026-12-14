## Unreleased — Studio kit: prompt-composer

### Added

- **`<cm-prompt-composer>` — the shared prompt entry.** A light-DOM
  custom element in the studio kit: an auto-growing prompt field, an
  optional collapsible negative-prompt field, tag insertion (the
  `trigger` character opens a listbox, and a visible Insert tag button
  opens the same list), history recall (a visible History button plus
  Alt+ArrowUp/Down with wrap), a character counter whose over-limit
  state derives the error, and submit/cancel controls with busy and
  disabled states. Toolbar and footer are named slots the host fills.
  Form-associated through ElementInternals where supported; the
  programmatic API lives at `window.cliMono.studio.promptComposer`
  and as properties on the element. State hue goes through `--tone`
  on the error word and glyph, never colour alone, and the stylesheet
  ends with its own forced-colors block. New files only:
  `src/styles/studio/prompt-composer.css`,
  `src/js/studio/prompt-composer.js`,
  `src/astro/studio/PromptComposer.astro`,
  `src/pages/studio/prompt-composer.astro`,
  `tests/studio/prompt-composer.test.mjs`,
  `tests/studio/verify-prompt-composer.py`, and this fragment. Works
  under every style on this branch (`void`, `iris`) with existing
  tokens; nothing is requested.
