# preset-picker

## Purpose

A preset list for studio apps: choose, save and manage named presets
(a saved set of settings owned by the host app), grouped by kind with
search, dirty tracking and inline save/rename/delete. It deliberately
does not see the settings themselves, persist anything, or change its
own list — every action is a cancelable request event and the host
answers by writing new data back through properties. Suitable for any
host app that offers named, reusable configurations.

## Markup

Minimal HTML an integrator writes (see `PresetPicker.astro`):

```html
<cm-preset-picker
	class="cm-preset-picker"
	data-testid="preset-picker"
	data-presets='[{"id":"draft-wide","name":"Draft Wide","kind":"Session"}]'
	data-current="draft-wide"
	data-dirty="false"
>
	<noscript>Enable JavaScript to choose, save and manage presets.</noscript>
</cm-preset-picker>
<script src="../js/studio/preset-picker.js"></script>
```

Compact mode adds the `compact` attribute; the same list then opens in
a platform popover from a single-row trigger. Load order:
`tokens → style tokens/font → base → components → preset-picker.css →
[style.css]`. The runtime MUST be loaded with a `<script src>` tag,
never a frontmatter import (Astro tree-shakes side-effect-only
imports; the component would silently never upgrade).

## Attributes/props

| Name | Type | Default | Meaning |
| ---- | ---- | ------- | ------- |
| `presets` (property) / `data-presets` (JSON) | array of `{id, name, kind, description?, builtin?}` | `[]` | The preset list. Malformed records are skipped with a `console.warn`; the component never throws. |
| `current` (property) / `data-current` | string id or null | `null` | The current preset; marked `aria-selected` with a visible “current” word. Unknown ids become null. |
| `dirty` (property) / `data-dirty="true"` | boolean | `false` | Host live settings differ from the current preset. Shows the word “modified” and enables Update. |
| `busy` (property) | boolean | `false` | Host work in flight; disables every action with a reason. |
| `error` (property) | string or null | `null` | Host-reported failure; renders the error part and `data-state="error"`. |
| `compact` (attribute) | boolean attribute | absent | Single-row select-like trigger opening the list in a popover. |
| `data-label` | string | `Presets` | Visible label text above the list. |
| `data-testid` | string | `preset-picker` | Root test id; parts are `<root>.<part>`. |
| `label` (Astro prop) | string | `Presets` | Forwards to `data-label`. |

## State attributes

- `data-state` on the root: `idle` (list shown), `empty` (no presets
  or no search matches), `busy` (host work in flight; also sets
  `aria-busy="true"` and blocks the list), `error` (host set `error`,
  or `data-presets` was invalid JSON).
- `aria-selected="true"` on the `role="option"` item that is current;
  a visible “current” word carries the same fact without colour.
- `aria-disabled="true"` + `disabled` on Update/Save/Rename/Delete
  when unavailable, each with the reason in `aria-describedby`
  (built-ins: “Built-in presets cannot be renamed or deleted.”).
- `aria-expanded` on the compact trigger; `aria-invalid="true"` on an
  inline name field that failed validation.
- `data-id` on every item (the preset id); `data-dirty="true"` on the
  current item while the host reports dirty.

## Events

| Name | detail | Cancelable | When |
| ---- | ------ | ---------- | ---- |
| `cm:preset-picker-apply` | `{id}` | yes | Apply requested (name, Apply button, or Enter). Preventing it leaves the list and current preset unchanged. |
| `cm:preset-picker-save` | `{name, kind}` | yes | Inline save confirmed with a valid, non-duplicate name. `kind` is inherited from the current preset (first preset's kind if none, else `general`). |
| `cm:preset-picker-update` | `{id}` | yes | Update clicked while dirty with a current, non-built-in preset. |
| `cm:preset-picker-rename` | `{id, name}` | yes | Inline rename confirmed with a valid, non-duplicate name. |
| `cm:preset-picker-delete` | `{id}` | yes | Delete button, or `Delete` key on a focused, non-built-in preset. |

All are `CustomEvent`s with `bubbles` and `composed` true and an
object `detail`. The component changes nothing itself; the host
answers by setting `presets` / `current` / `dirty` / `busy` / `error`
(properties or JSON `data-` attributes). After a non-prevented
request the component shows a one-tick busy state that the host's
answer (or its explicit `busy` property) resolves.

## Keyboard

| Key | Action |
| --- | ------ |
| `↑` / `↓` | Move through the preset list (roving tabindex; one tab stop) |
| `Home` / `End` | First / last preset in the list |
| `Enter` | Apply the focused preset (also the preset name and Apply button) |
| `F2` | Rename the focused preset inline (also the Rename button) |
| `Delete` | Delete the focused preset (also the Delete button). `Backspace` never deletes. |
| `Escape` | Leave inline editing; in compact mode close the popover and return focus to the trigger |

Every action is also a visible button: Apply, Rename, Delete per
preset; Update and Save current as preset in the bar. Built-in
presets disable Rename/Delete/Update with the reason in the
accessible description.

## Test ids

Root: `preset-picker` (overridable via `data-testid` / `testid` prop).
Parts (prefixed with the root id): `.search`, `.save`, `.update`,
`.trigger`, `.panel`, `.list`, `.item` (with `data-id`), `.item.apply`,
`.item.rename`, `.item.delete`, `.item.current`, `.item.modified`,
`.item.builtin`, `.save-form`, `.save-input`, `.save-confirm`,
`.save-cancel`, `.save-error`, `.rename-form`, `.rename-input`,
`.rename-confirm`, `.rename-cancel`, `.rename-error`, `.error`,
`.status`, `.hint`, `.empty`. Showcase log:
`<output data-testid="preset-picker.events">`.

## Strings

| Key | Default | Placeholders |
| --- | ------- | ------------ |
| `searchPlaceholder` | `Search presets` | — |
| `searchLabel` | `Search presets` | — |
| `update` | `Update` | — |
| `saveCurrent` | `Save current as preset` | — |
| `hint` | `Enter applies · F2 renames · Delete deletes (built-ins are protected).` | — |
| `currentBadge` | `current` | — |
| `modifiedBadge` | `modified` | — |
| `builtinBadge` | `built-in` | — |
| `apply` | `Apply` | — |
| `rename` | `Rename` | — |
| `delete` | `Delete` | — |
| `applyLabel` | `Apply preset {name}` | name |
| `renameLabel` | `Rename preset {name}` | name |
| `deleteLabel` | `Delete preset {name}` | name |
| `savePreset` | `Save preset` | — |
| `saveName` | `Save name` | — |
| `cancel` | `Cancel` | — |
| `newPresetName` | `New preset name` | — |
| `renamePresetName` | `New name for preset {name}` | name |
| `presetList` | `Preset list` | — |
| `noPresetSelected` | `No preset selected` | — |
| `modifiedSuffix` | ` (modified)` | — |
| `triggerLabel` | `Current preset: {label}. Activate to choose a preset.` | label |
| `busy` | `Working…` | — |
| `statusError` | `Error: {error}` | error |
| `noMatch` | `No presets match your search.` | — |
| `noPresets` | `No presets yet.` | — |
| `defaultLabel` | `Presets` | — |
| `noMatchQuery` | `No presets match "{query}".` | query |
| `getStarted` | `No presets yet. Save the current settings as a preset to get started.` | — |
| `dataError` | `Preset data could not be read. {detail}` | detail |
| `builtinNames` | `Built-in presets cannot be renamed or deleted.` | — |
| `builtinRename` | `Built-in presets cannot be renamed.` | — |
| `builtinDelete` | `Built-in presets cannot be deleted.` | — |
| `builtinUpdate` | `Built-in presets cannot be updated.` | — |
| `busyReason` | `Busy. Wait for the current request to finish.` | — |
| `noCurrent` | `No current preset to update.` | — |
| `notDirty` | `No changes to save. Update the current preset after you change settings.` | — |
| `emptyNameSave` | `Enter a name for the new preset.` | — |
| `emptyNameRename` | `Enter a name for this preset.` | — |
| `duplicateName` | `A preset with that name already exists. Choose a different name.` | — |
| `saveCancelled` | `Save was cancelled.` | — |
| `renameCancelled` | `Rename was cancelled.` | — |

Override any key via the `strings` property (`el.strings = { searchLabel: '…' }`)
or the `data-strings` JSON attribute. A missing key falls back to the English
default below and logs a `console.warn`.

## Tokens used/requested

Used: `--measure`, `--space-0/1/2/3/5/8`, `--tap`, `--tap-sm`,
`--radius-sm`, `--radius`, `--radius-pill`, `--hairline`, `--text-micro/xs/sm`,
`--min-font`, `--field-font`, `--font-ui`, `--leading-tight/snug/body`,
`--label-track`, `--label-case`, `--ink`, `--ink-dim`, `--ink-faint`,
`--bg-2`, `--panel`, `--line`, `--control-border`, `--control-hover-bg/fg`,
`--selected-bg/fg`, `--focus`, `--focus-width`, `--focus-width-coarse`,
`--focus-offset`, `--z-popover`, `--tone`, `--tone-line`
(via existing `cm-tone--warn` / `cm-tone--info` setters), system
colours in forced colors only.

Requested (not yet declared; the component works without them):
`--label-spacing` — a single tracking length for micro labels, so
components stop restating the `calc(0.18em * var(--label-track))`
idiom per file; `--preset-picker-panel-min-w` — a minimum width for
the compact popover list, currently derived from spacing tokens.

## Forced colors

The file ends with its own `@media (forced-colors: active)` block in
system colours only. The selected row paints `Highlight`/
`HighlightText` and keeps its visible “current” word; the modified
badge keeps its bullet and word (`.cm-tone--warn` hues the word only);
focus rings use `Highlight`; disabled actions read `GrayText`; the
error glyph stays visible without colour. No state is a fill alone.

## Agent recipe

1. Mount `<cm-preset-picker data-presets='[…]' data-current="…" data-dirty="false">` (or set `el.presets` / `el.current` / `el.dirty`).
2. Listen for `cm:preset-picker-apply|save|update|rename|delete` on the element; `preventDefault()` to refuse.
3. Answer by writing new data back; read `data-state`, `aria-selected` and item `data-id`s to verify.
4. Drive it by clicking `[data-testid="<root>.item.apply"]` or by `F2`/`Enter`/`Delete` on the focused item; check the events output.
