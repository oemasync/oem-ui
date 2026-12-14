# storyboard-grid

## Purpose

An ordered grid of storyboard panels grouped into scenes, each panel
carrying a thumbnail (or a word-carrying placeholder), a caption, a
running number, a length and a production status. The component does
not own the data: every change is a cancelable request event and the
host app answers by setting new data. It is built for a host app that
edits a board of frames shot-by-shot, and for the same board shown
read-only as a contact sheet. It deliberately does not render,
thumbnail or persist anything itself.

## Markup

The minimal HTML an integrator writes (the runtime must be loaded
with a `<script src>` tag, never an Astro frontmatter import):

```html
<cm-storyboard-grid
	class="cm-storyboard-grid"
	data-testid="storyboard-grid"
	aria-label="Storyboard">
</cm-storyboard-grid>
<script src="../js/studio/storyboard-grid.js"></script>
```

Then set the data as properties:

```js
const board = document.querySelector('cm-storyboard-grid');
board.scenes = [
	{
		id: 'scene-1',
		label: 'Scene 1 — Arrival',
		panels: [
			{ id: 'p1', thumb: 'data:image/svg+xml,…', caption: 'Wide: the light at dawn.', length_s: 8, status: 'final' },
		],
	},
];
board.selected = ['p1'];
```

Every scene, panel, thumb well, caption row, status word, reason,
badge and control carries the `.cm-storyboard-grid*` classes from
`src/styles/studio/storyboard-grid.css` (loaded after
`components.css`, before the style sheet). With no script the
element is a labelled empty shell whose server-rendered copy (see
`StoryboardGrid.astro`) is the page content.

## Attributes/props

| Name | Type | Default | Meaning |
| ---- | ---- | ------- | ------- |
| `scenes` | `Scene[]` | `[]` | `{id, label, panels:[{id, thumb?, caption, length_s, status, reason?, badges?}]}`. `status` is `planned | keyframed | drafted | picked | final | failed | locked`; anything else renders as `unknown` and warns. |
| `selected` | `string[]` | `[]` | Ids of the selected panels. |
| `readonly` | boolean | `false` | Contact-sheet use: only select and open remain; the toolbar and the per-panel move controls are not rendered. |
| `state` | `'idle' \| 'empty' \| 'loading' \| 'error'` | `'idle'` | Board-level state. `loading`/`error` paint their message; an empty scene list paints the empty message and reports `data-state="empty"`. |
| `strings` | object | English defaults | §7.11 overrides, set as a property or a `data-strings` JSON attribute. See the Strings table. |
| `data-testid` | string | `storyboard-grid` | The root test id. Parts derive from it (§7.1). |

Programmatic API on the element (all return a boolean: whether the
request event was allowed):

```js
board.select(ids);          // cm:storyboard-grid-select
board.open(id);             // cm:storyboard-grid-open
board.move(id, dir);        // cm:storyboard-grid-reorder, dir -1 | 1
board.add(afterId);         // cm:storyboard-grid-add
board.remove(ids?);         // cm:storyboard-grid-remove
```

Plain helpers exported on `window.cliMono.studio.storyboardGrid`
and as ES-module named exports: `create, ensure, register, init,
formatLength, flattenScenes, findPanel, planMove, planAdd,
planRemove, nextFocusIndex, columnsForWidth, STATUSES,
STRINGS_DEFAULTS, version`.

## State attributes

State lives in attributes (§7.4): reading the DOM gives the full
state without importing internals.

| Attribute | Where | Values |
| --- | --- | --- |
| `data-state` | root | `idle` (board shows panels), `empty` (no panels anywhere), `loading`, `error`, as set through the `state` property |
| `data-readonly="true"` | root | present only in readonly mode |
| `data-cm-storyboard-grid-bound="true"` | root | present after the runtime bound the element; removed by `destroy()` |
| `aria-selected` | panel | `true` / `false` |
| `data-status` | panel, status word | the panel's status (`unknown` for an unrecognised one) |
| `aria-disabled="true"` | panel | a `locked` panel |
| `disabled` | Move earlier/later buttons | a `locked` panel |
| `tabindex` | panel | `0` on exactly one panel (roving tabindex), `-1` elsewhere |
| `role="status"` + `aria-live="polite"` | the live region (test id `<root>.live`) | refusals and move confirmations |
Scene headers read `<label>` plus `<count> · <total length>` (for
example `4 panels · 30s`). Panel accessible names are
`Panel <number>: <caption or Untitled panel>, <length>, <status>`
with `, locked.` appended for a locked panel; the caption paragraph
is clamped to two lines and the full text lives in that name.

## Events

All five are `CustomEvent`s, `bubbles: true`, `composed: true`,
`cancelable: true`, with an object `detail` (§7.5). A prevented
event leaves everything as it was: the component updates only if
the event was not prevented, and even then it only repaints from
the properties the host sets.

| Name | detail | Cancelable | When |
| ---- | ------ | ---------- | ---- |
| `cm:storyboard-grid-select` | `{ids}` | yes | Click, Ctrl/Cmd+click, arrow or Shift+arrow navigation asks for a new selection. |
| `cm:storyboard-grid-open` | `{id}` | yes | The panel's Open button or Enter. |
| `cm:storyboard-grid-reorder` | `{id, scene, index}` | yes | Move earlier/later or Alt+Arrow; `index` is the landing index in the destination scene, across scene boundaries. |
| `cm:storyboard-grid-add` | `{scene, after}` | yes | Add panel button or `+`; `after` is the panel id to insert after, or `null`. |
| `cm:storyboard-grid-remove` | `{ids}` | yes | Remove selected button or Delete. |

Refusals never fire an event: a locked panel, a move past either
end, an unknown panel id and removing with nothing selected each
announce their reason in the live region instead (§7.8/§7.9).

## Keyboard

| Key | Action |
| --- | ------ |
| `Arrow Left` / `Right` | Move focus and selection one panel earlier/later, across scene boundaries. |
| `Arrow Up` / `Down` | Move focus one visual row earlier/later (column count read from the painted lattice). |
| `Shift` + arrows | Extend the selection from the anchor to the panel focus lands on. |
| `Ctrl` / `Cmd` + arrows | Move focus without changing the selection. |
| `Ctrl` / `Cmd` + click | Toggle the clicked panel in the selection. |
| `Home` / `End` | First / last panel on the whole board. |
| `Enter` | Open the focused panel. |
| `Alt` + `Arrow Left` / `Right` | Move the focused panel earlier/later, across scene boundaries. |
| `+` | Add a panel after the focused one. |
| `Delete` / `Backspace` | Remove the selected panels (or the focused one). |

Clicking a panel selects it; the visible Open / Move earlier /
Move later buttons and the toolbar's Add panel / Remove selected
cover every keyboard action (§7.3). In `readonly` mode the move,
add and remove keys do nothing and their controls are not rendered.

## Test ids

Root: `data-testid="<root>"`, overridable by the host attribute
(default `storyboard-grid`). Parts are `<root>.<part>` (§7.1);
repeated panels also carry `data-testid="<root>.panel"` plus
`data-id="<panel id>"`, and their buttons carry `data-panel="<panel
id>"`.

| Test id | Element |
| --- | --- |
| `<root>` | the `<cm-storyboard-grid>` host |
| `<root>.live` | the polite live region |
| `<root>.toolbar` | the actions toolbar |
| `<root>.toolbar.add` | Add panel button |
| `<root>.toolbar.remove` | Remove selected button |
| `<root>.scene` | each scene section (plus `data-id="<scene id>"`) |
| `<root>.panel` | each panel (plus `data-id="<panel id>"`) |
| `<root>.panel.open` | the panel's Open button |
| `<root>.panel.earlier` | the panel's Move earlier button |
| `<root>.panel.later` | the panel's Move later button |

A component composed inside a host board sets this root to
`<parent-root>.<slot>.<instance>` (for example
`board.grid.main`), and every part above derives from that base.

## Tokens used/requested

Used (all declared in `tokens.css` and `iris.tokens.css`): `--ink`,
`--ink-dim`, `--ink-faint`, `--line`, `--bg-3`, `--panel`, `--panel-2`,
`--radius-2`, `--shadow-1`, `--space-1` … `--space-4`, `--tap`,
`--selected-bg`, `--selected-fg`, `--control-checked`,
`--focus-width-coarse`, `--hairline`, `--tracking-wide`. `--tone` is not declared here: it is set by
the core sheet's status block and only read, with the grey it would
have had as its fallback (`var(--tone, var(--ink-dim))` etc.), so a
hue is never the only cue and `data-cm-chroma="off"` reaches it.

No token is requested. The panel track floor is
`calc(var(--tap) * 3)` — a derivative of an existing token, not a
new one (§4: new tokens only for sizes the scale cannot express) —
and at phone widths that floor alone yields two columns, so there
is no media-query literal to keep in step. If the controller later
declares a real panel step, it replaces the derivative; nothing
here hides behind a literal `var()` fallback.

## Strings

Every built-in sentence (§7.11) comes from this table. Set
`element.strings = {...}` or `data-strings='{"addPanel":"…"}'`; a
missing key falls back to the English default with a
`console.warn`, and malformed `data-strings` JSON falls back to all
defaults with a warning.

| Key | Default | Placeholders |
| --- | ------- | ------------ |
| `empty` | No panels yet. | — |
| `loading` | Loading board… | — |
| `error` | The board could not be loaded. | — |
| `toolbarLabel` | Storyboard actions | — |
| `addPanel` | Add panel | — |
| `removeSelected` | Remove selected | — |
| `openPanel` | Open | — |
| `moveEarlier` | Move earlier | — |
| `moveLater` | Move later | — |
| `panelName` | Panel {number}: {caption}, {length}, {status} | `{number}` `{caption}` `{length}` `{status}` |
| `panelLockedSuffix` | locked | — |
| `untitledPanel` | Untitled panel | — |
| `sceneLabel` | Scene {number} | `{number}` |
| `panelCountOne` | {count} panel | `{count}` |
| `panelCountMany` | {count} panels | `{count}` |
| `movedTo` | Panel {from} moved to position {position} in Scene {scene}. | `{from}` `{position}` `{scene}` |
| `lockedCannotMove` | Panel {number} is locked and cannot be moved. | `{number}` |
| `lockedCannotRemove` | Locked panels cannot be removed: {ids}. | `{ids}` |
| `nothingSelected` | Nothing is selected. | — |
| `panelNotOnBoard` | Panel {id} is not on the board. | `{id}` |
| `alreadyFirst` | Panel {number} is already first. | `{number}` |
| `alreadyLast` | Panel {number} is already last. | `{number}` |
| `noSceneToAdd` | There is no scene to add a panel to. | — |

Status words (`planned`, `keyframed`, …) are data vocabulary, not
copy: they come from the host data and are always shown as a word
plus a glyph, never colour alone.

## Forced colors

Under `forced-colors: active` the sheet's own block (system colours
only, never `!important`, so the style sheet cannot erase it)
repaints by role, not by hue: the selected panel takes the
`Highlight` fill with `HighlightText` ink and a double border, the
status word and its glyph fall back to `ButtonText`, a locked
panel takes `ButtonText` at reduced opacity, and focus outlines
use `Highlight`. Selection is also `aria-selected`, status is also
a word, and locked is also `aria-disabled`, so no state is a fill
alone (§9 of AGENTS.md). The sheet adds no `prefers-reduced-motion`
block (§7.7): `base.css` silences all animation and transition
durations, and this component animates nothing — there is no busy
indicator to freeze, so no static busy cue is needed.

## Agent recipe

1. Set `element.scenes` and `element.selected`, then read state
   from attributes: `data-state`, each panel's `aria-selected`,
   `data-status` and `tabindex`.
2. Act by clicking the visible control (`<root>.panel.open`,
   `.panel.earlier`, `.panel.later`, `<root>.toolbar.add`,
   `<root>.toolbar.remove`) or with the keyboard map above.
3. Answer each `cm:storyboard-grid-*` event (or prevent it to
   refuse) and set the new data back as properties.
4. Read refusals from `<root>.live`, and every fired event from
   the showcase output's `data-lines` feed.
