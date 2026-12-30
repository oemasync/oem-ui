# model-picker

## Purpose

A local studio app offers several generative models for an operation, and
the user must choose which one serves it. The choice is not a bare name:
a model may not be installed yet, may be downloading, may have failed, and
may not fit in the machine's memory at all. A picker that shows only names
hides exactly the facts the decision needs, and a picker that downloads
for the host takes over a job the host owns.

`cm-model-picker` therefore renders the host's model list grouped by
family, with install status, size and memory needs, and a fit verdict on
every row, and it turns every user action into a cancelable request event.
The host answers by setting new data. The component never downloads
anything and never performs a network request.

## Markup

The element is light DOM only: no shadow root, no slot projection tricks.
The JS builds its internals; the host supplies data and listens.

```html
<cm-model-picker
	data-testid="model-picker"
	data-models='[{"id":"example-video-a","name":"Example Video A","family":"Example Video","operations":["text-to-video"],"status":"ready","size_bytes":8589934592,"vram_mb":8192,"ram_mb":16384,"fit":"yes"}]'
	data-available='{"vram_mb":12288,"ram_mb":32768}'
	current="example-video-a"
	data-strings='{"searchLabel":"Find a model"}'  <!-- optional overrides -->
></cm-model-picker>
```

Rendered internals (compact mode swaps the toggle for the panel):

```html
<cm-model-picker class="cm-model-picker" data-state="idle">
  <button class="cm-model-picker__toggle" data-testid="model-picker.toggle" hidden>
    <span class="cm-model-picker__trigger-summary">
      <span class="cm-model-picker__summary-name">Example Video A</span>
      <span class="cm-model-picker__status cm-tone--ok" data-tone="ok">
        <span class="cm-model-picker__glyph" aria-hidden="true">●</span><span class="cm-model-picker__word">ready</span>
      </span>
      <span class="cm-model-picker__fit cm-tone--ok" data-tone="ok">
        <span class="cm-model-picker__glyph" aria-hidden="true">●</span><span class="cm-model-picker__word">fits</span>
      </span>
    </span><span class="cm-model-picker__toggle-mark">▾</span>
  </button>
  <div class="cm-model-picker__panel" data-testid="model-picker.panel">
    <div class="cm-model-picker__head">
      <div class="cm-model-picker__search cm-field">
        <input class="cm-model-picker__search-input" type="search" aria-label="Search models" data-testid="model-picker.search" />
      </div>
    </div>
    <div class="cm-model-picker__summary" data-testid="model-picker.summary">
      <span class="cm-model-picker__summary-name">Example Video A</span>
      <span class="cm-model-picker__status cm-tone--ok" data-tone="ok">…</span>
      <span class="cm-model-picker__fit cm-tone--ok" data-tone="ok">…</span>
    </div>
    <div class="cm-model-picker__list" role="listbox" aria-label="Models" data-testid="model-picker.list">
      <div class="cm-model-picker__group-wrap" role="group" aria-label="Example Video">
        <div class="cm-model-picker__group">Example Video</div>
        <div class="cm-model-picker__row" role="option" data-id="example-video-a"
             data-status="ready" data-fit="yes" aria-selected="true" tabindex="0"
             data-testid="model-picker.row" aria-label="Example Video A, ready, fits">
          <span class="cm-model-picker__main">
            <span class="cm-model-picker__name-row">
              <span class="cm-model-picker__name">Example Video A</span>
              <span class="cm-chip cm-model-picker__badge cm-chip--warn" data-tone="warn" data-testid="model-picker.row.badge">experimental</span>
            </span>
            <span class="cm-model-picker__meta">
              <span class="cm-model-picker__status cm-tone--ok" data-tone="ok" data-testid="model-picker.row.status"><span class="cm-model-picker__glyph" aria-hidden="true">●</span><span class="cm-model-picker__word">ready</span></span>
              <span class="cm-model-picker__fit cm-tone--ok" data-tone="ok" data-testid="model-picker.row.fit"><span class="cm-model-picker__glyph" aria-hidden="true">●</span><span class="cm-model-picker__word">fits</span></span>
              <span class="cm-model-picker__meta-item">8 GB on disk</span>
              <span class="cm-model-picker__meta-item">8 GB VRAM</span>
              <span class="cm-model-picker__meta-item">16 GB RAM</span>
            </span>
          </span>
          <span class="cm-model-picker__actions">
            <button class="cm-model-picker__action cm-model-picker__action--primary" data-action="main" data-testid="model-picker.row.select" aria-pressed="true" aria-label="Select Example Video A" disabled>Selected</button>
            <button class="cm-model-picker__action" data-action="details" data-testid="model-picker.row.details" aria-label="Details for Example Video A">Details</button>
          </span>
        </div>
        <!-- …more rows… -->
      </div>
    </div>
    <div class="cm-model-picker__state" data-testid="model-picker.state" hidden>
      <p class="cm-model-picker__state-title">No models</p>
      <p class="cm-model-picker__state-body">The host has not supplied any models.</p>
    </div>
  </div>
</cm-model-picker>
```

A downloading row adds a progress element (`role="progressbar"`,
`aria-valuenow` when known, `aria-valuetext` always) and carries
`aria-busy="true"`. An error row shows the model-supplied reason and a
Retry button. A missing row's primary button reads Download.

## Attributes/props

Host-supplied. Attributes are the declarative surface; the property
surface is the same fields by JS.

| Attribute / property | Type | Meaning |
| --- | --- | --- |
| `models` (`data-models` JSON) | array | Model objects: `{id, name, family, operations: string[], status, progress?, size_bytes?, vram_mb?, ram_mb?, speed_note?, quality_note?, fit, reason?, badge?: {label, tone}}`. |
| `strings` (`data-strings` JSON) | object | Built-in text overrides, keyed by the camelCase keys in the Strings section; `{placeholder}` interpolation applies. A missing key falls back to the English default and logs a `console.warn`. |
| `current` | string \| null | Id of the selected model, or null. |
| `operation` | string \| null | Optional filter: only models whose `operations` include it are listed. |
| `available` (`data-available` JSON) | `{vram_mb, ram_mb} \| null` | Machine memory, used only to compose fit reasons when a model omits its own `reason`. |
| `compact` | boolean | Single-row control; the list opens in a popover panel. |
| `testid` (`data-testid`) | string | Root test id; children derive from it. Default `model-picker`. |

Status is one of `ready`, `missing`, `downloading`, `error`, `unknown`;
fit is one of `yes`, `tight`, `no`, `unknown`. An unknown status renders
as `unknown` and warns; an unknown fit renders as `fit unknown` and warns.
A model with no usable `id`, or a non-object entry, is skipped with a
warning. A non-array `models`, or malformed `data-models` JSON, renders
the error state. None of this throws.

| Method | Meaning |
| --- | --- |
| `setData(data)` | Set any of `models`, `current`, `operation`, `available`, `strings` at once. Returns the element. |
| `getData()` | Snapshot of the normalised data plus `query` and `state`. |
| `refresh()` | Re-render from current data. Idempotent. |
| `select(id)` | Run the row's main action (select, fetch, or retry) for that model. |

Programmatic API: `window.cliMono.studio.modelPicker` exposes
`init(scope)`, `create(props)`, `setData(target, data)`, `getData(target)`,
and `formatBytes` / `formatMemory` helpers. `setData` accepts a `strings`
object too. `create` returns a detached element; pass `parent` to append it.

## State attributes

| Attribute | Where | Values |
| --- | --- | --- |
| `data-state` | root | `idle` (rows showing), `empty` (none match), `error` (unreadable host data). |
| `data-status` | each row | `ready`, `missing`, `downloading`, `error`, `unknown`. |
| `data-fit` | each row | `yes`, `tight`, `no`, `unknown`. |
| `aria-selected` | current row | `true` \| `false`. |
| `aria-busy` | downloading row | `true`. |
| `aria-valuenow` | downloading progress | number 0–100 when `progress` is known; absent (indeterminate) otherwise. |
| `aria-expanded` / `aria-haspopup="listbox"` | compact toggle | `true`/`false`; the panel is a `popover="auto"` element. |

Each row's primary button carries `data-action="main"`; the details
button carries `data-action="details"`.

## Events

All four are `CustomEvent`, bubbling, composed and cancelable, with
`detail` always an object: `{id}`.

| Event | Fired when | Default action when unprevented |
| --- | --- | --- |
| `cm:model-picker-select` | A `ready` model is activated (button, Enter/Space, or `select(id)`). | Marks the row current; in compact mode closes the panel. |
| `cm:model-picker-fetch` | A `missing` model is activated through its Download control. Never emits select. | Moves the row to `downloading` at 0% (display only; the host owns the real download). |
| `cm:model-picker-retry` | An `error` model is activated through Retry, or `r` on its row. | Moves the row to `downloading` at 0%. |
| `cm:model-picker-details` | The Details button, or `d` on a row. | None; the host answers by showing details however it likes. |

A prevented event leaves the component's state unchanged: the host can
refuse an action (a licence check, a confirmation) and the picker does
not move. The host answers an accepted event by setting new data with
`setData` or by property; the component's own optimistic move is
display state only and is overwritten by the next host set.

Activating a missing model never selects it. A model whose fit is `no`
can still be selected when ready; its row states the consequence.

## Keyboard

Roving tabindex across rows; the ends do not wrap.

| Key | Effect |
| --- | --- |
| `↑` / `↓` on a row | Move between rows. |
| `Home` / `End` on a row | First / last row. |
| `Enter` or `Space` on a row | The row's main action: select (ready), download (missing), retry (error). A downloading row does nothing. |
| `d` on a row | Request details. |
| `r` on an error row | Retry. |
| `↓` in the search field | Focus the first row. |
| Typing in search | Filters by name, family and id. |
| `Tab` | Search field, focused row, then each visible row button in DOM order. |

Button activation (click, Enter, Space on the button itself) follows the
platform button behaviour and runs the same actions.

## Test ids

Root `data-testid` defaults to `model-picker`; every child derives from
it (`<root>.row`, `<root>.panel`, …). Rows repeat the root-derived id —
scope by row `data-id` when several rows share it.

| Id | Element |
| --- | --- |
| `<root>` | the `cm-model-picker` element |
| `<root>.toggle` | compact-mode trigger |
| `<root>.panel` | list panel (the popover in compact mode) |
| `<root>.search` | search input |
| `<root>.summary` | current-model summary line |
| `<root>.list` | the listbox container |
| `<root>.state` | empty/error state box |
| `<root>.row` | one model row (`data-id`, `data-status`, `data-fit`) |
| `<root>.row.badge` | informational badge, when the host supplies one |
| `<root>.row.status` | status word + glyph |
| `<root>.row.fit` | fit word + glyph |
| `<root>.row.select` | Select button (ready rows) |
| `<root>.row.download` | Download button (missing rows) |
| `<root>.row.retry` | Retry button (error rows) |
| `<root>.row.downloading` | disabled Downloading button |
| `<root>.row.details` | Details button |
| `<root>.row.progress` | progressbar (downloading rows) |

## Tokens used/requested

Read through `var()` only; values live in the token files.

| Token | Used for |
| --- | --- |
| `--hairline` | hairline borders |
| `--line` | borders, dashed state box |
| `--panel` | root background |
| `--surface-raised` | compact popover panel background |
| `--bg-2` | search field and row hover background |
| `--bg-3` | progress track |
| `--ink`, `--ink-dim`, `--ink-faint` | text tiers |
| `--selected-bg`, `--selected-fg` | current-row treatment |
| `--primary`, `--primary-fg` | primary action button |
| `--control-border` | search input border |
| `--meter-fill` | progress fill |
| `--font-ui` | all component text |
| `--text-micro`, `--text-xs`, `--text-sm`, `--text` | type sizes |
| `--min-font` | search input floor via `max()` |
| `--space-0`, `--space-1`, `--space-2`, `--space-3`, `--space-4` | spacing |
| `--radius-sm`, `--radius-pill` | corners |
| `--tap` | minimum interactive target (44px) |
| `--focus-width`, `--focus`, `--focus-offset-inset` | focus ring |
| `--tracking-wide`, `--label-track`, `--label-case` | group/state title casing |
| `--head-weight` | name and summary weight |
| `--measure`, `--measure-narrow` | panel and state widths |
| `--compare-frame-min-h` | list scroll height |
| `--z-popover` | compact panel layer |
| `--shadow-card` | compact panel shadow |
| `--tone`, `--tone-soft`, `--tone-line` | status/fit words, badges, errors (via the `cm-tone--*` / `cm-chip--*` tone classes) |

Requested (not yet declared):

None. Type, spacing, z-index, tap, radius, measure, shadow and tone all
exist on the token files, so the component ships without new tokens and
without any literal `var()` fallback. Two notes for the integrator, not
requests:

- `--tap-sm` was removed from the scale as a no-op in an earlier round;
  the compact toggle and row actions therefore use `--tap` (44px), which
  is also the WCAG 2.5.5 target.
- Density (`data-cm-density`) has no spacing tokens to revalue on this
  branch, so it does not change this component's metrics. It remains a
  documented shell-level attribute, not a component promise.

## Strings

Built-in text lives in the `strings` property or the `data-strings` JSON
attribute. Keys are camelCase; `{placeholder}` values interpolate.
Missing keys fall back to the English default and log a `console.warn`
naming the component. Status and fit words are the visible cue beside
hue (CONVENTIONS section 6), so they are strings too.

| Key | Default | Placeholders |
| --- | ------- | ------------ |
| `searchLabel` | Search models | — |
| `listLabel` | Models | — |
| `noModelSelected` | No model selected | — |
| `statusReady` | ready | — |
| `statusMissing` | not installed | — |
| `statusDownloading` | downloading | — |
| `statusError` | error | — |
| `statusUnknown` | unknown | — |
| `statusNone` | none | — |
| `fitYes` | fits | — |
| `fitTight` | tight | — |
| `fitNo` | does not fit | — |
| `fitUnknown` | fit unknown | — |
| `rowLabel` | {name}, {status}, {fit} | name, status, fit |
| `sizeOnDisk` | {value} on disk | value |
| `vramMeta` | {value} VRAM | value |
| `ramMeta` | {value} RAM | value |
| `vramNeededAvailable` | {needed} VRAM needed, {available} available | needed, available |
| `ramNeededAvailable` | {needed} RAM needed, {available} available | needed, available |
| `doesNotFitReason` | Does not fit on this machine. It can still be selected. | — |
| `progressLabel` | Downloading {name} | name |
| `progressUnknown` | unknown | — |
| `progressDownloaded` | {percent}% downloaded | percent |
| `downloadFailed` | Download failed. | — |
| `selectLabel` | Select | — |
| `selectedLabel` | Selected | — |
| `selectLabelFor` | Select {name} | name |
| `downloadLabel` | Download | — |
| `downloadLabelFor` | Download {name} | name |
| `retryLabel` | Retry | — |
| `retryLabelFor` | Retry download of {name} | name |
| `downloadingLabel` | Downloading | — |
| `downloadingLabelFor` | Downloading {name} | name |
| `detailsLabel` | Details | — |
| `detailsLabelFor` | Details for {name} | name |
| `errorTitle` | Models unavailable | — |
| `errorBody` | The host supplied model data that could not be read. | — |
| `noMatchesTitle` | No matches | — |
| `noMatchesBody` | No model matches "{query}". | query |
| `noModelsTitle` | No models | — |
| `noModelsForOperation` | No model serves the "{operation}" operation. | operation |
| `noModelsBody` | The host has not supplied any models. | — |

## Forced colors

The kit loads after `components.css`, so its own forced-colors block
must win; it is the last block in `model-picker.css` and uses system
colours only. Selection becomes `Highlight` on `HighlightText` (with
`forced-color-adjust: none` on the row so the highlight survives);
progress becomes a `CanvasText` fill on a `CanvasText`-outlined track;
status and fit keep their words and glyphs in `CanvasText` (never colour
alone); the primary action keeps a `ButtonFace` fill with `ButtonText`;
the compact panel becomes `Canvas` / `CanvasText` with no shadow. Every
state still carries its word.

## Agent recipe

```html
<!-- host app: own the data, answer the requests -->
<cm-model-picker data-testid="picker" current="example-video-a"></cm-model-picker>

<script src="studio/model-picker.js"></script>
<script>
	const picker = document.querySelector('[data-testid="picker"]');
	picker.models = MODELS;                 // host data, normalised defensively
	picker.available = { vram_mb: 12288, ram_mb: 32768 };

	picker.addEventListener('cm:model-picker-select', (e) => {
		pickModel(e.detail.id);              // host commits the choice
		picker.current = e.detail.id;        // host answers by setting data
	});
	picker.addEventListener('cm:model-picker-fetch', (e) => {
		startDownload(e.detail.id);          // host fetches; component never does
	});
	picker.addEventListener('cm:model-picker-retry', () => {
		/* resume the failed download */
	});
	picker.addEventListener('cm:model-picker-details', (e) => {
		showDetails(e.detail.id);
	});
	// Refuse an action the component cannot know is wrong:
	picker.addEventListener('cm:model-picker-select', (e) => {
		if (!licenceAllows(e.detail.id)) e.preventDefault();
	});
</script>
```

For the Astro wrapper, render `<ModelPicker models={...} current={...} />`
from `src/astro/studio/ModelPicker.astro` and answer the same events.
Load the runtime with a plain `<script src>` tag — a frontmatter import
compiles fine and silently does nothing, because Astro tree-shakes
side-effect-only imports.
