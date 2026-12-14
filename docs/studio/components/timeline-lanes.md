# timeline-lanes

## Purpose

`timeline-lanes` is a generic multi-lane timeline for a host app that edits
time-based material on several parallel lanes: picture, dialogue, music and
caption tracks in a video app, layered sound events in a sound app. The
component draws a ruler, a lane header per lane, a horizontally scrollable
track area, a playhead, markers and an optional loop region, and it owns no
data. The host supplies `lanes`, `duration`, `zoom`, `snap`, `playhead`,
`markers`, `loop` and `selected`; every user action is dispatched as a
cancelable `cm:timeline-lanes-*` request event, and the host answers by
setting new data. A prevented event leaves everything as it was. If the host
does not prevent the event, the component applies the change to its mirror of
the data and the host may still answer with its own value; every detail
carries absolute values (new start/end, new loop, new zoom), so applying both
is idempotent.

Geometry is the stylesheet's problem, and that split is what keeps
AGENTS.md rule 1 intact. The script writes UNITLESS host numbers as data
custom properties (`--t-start`, `--t-end`, `--t-len`, `--t-t`, `--t-dur`,
`--t-zoom`); the stylesheet multiplies them by tokens in `calc()`. The script
never writes a length and the stylesheet never reads a raw host number, so
every length the host controls flows through a declared token. The `--t-*`
properties are a data channel, exactly like `data-start`/`data-end`, not
values. Padding and gaps come only from the `--space-*` scale; colours only
from the declared surface, ink and state tokens; state hue only through
`--tone` on a glyph or a word (§6).

This component has no network surface (it never fetches) and no animation of
its own, so it adds no `prefers-reduced-motion` block: `base.css` already
carries the global freeze, and there is no spinner or progress indicator to
adapt (§7.7 as corrected).

## Markup

Render the element in light DOM and set the data by property or by the JSON
`data-*` attributes the Astro wrapper writes:

```html
<cm-timeline-lanes
	data-testid="timeline-lanes"
	data-label="Timeline"
	data-duration="60"
	data-zoom="1"
	data-snap="1"
	data-playhead="5"
	data-lanes='[{&quot;id&quot;:&quot;picture&quot;,&quot;label&quot;:&quot;Picture&quot;,&quot;kind&quot;:&quot;video&quot;,&quot;items&quot;:[{&quot;id&quot;:&quot;p1&quot;,&quot;start&quot;:0,&quot;end&quot;:12,&quot;label&quot;:&quot;Opening shot&quot;}]}]'
	data-markers='[{&quot;id&quot;:&quot;m1&quot;,&quot;t&quot;:30,&quot;label&quot;:&quot;Segment&quot;}]'
	data-selected='["p1"]'
></cm-timeline-lanes>
```

In Astro, prefer the wrapper (the runtime must be loaded by the page with a
`<script src>`, never a frontmatter import — a side-effect-only import is
tree-shaken and silently does nothing):

```astro
---
import TimelineLanes from '../astro/studio/TimelineLanes.astro';
---
<TimelineLanes
	testId="timeline-lanes"
	lanes={[{ id: 'picture', label: 'Picture', kind: 'video', items: [{ id: 'p1', start: 0, end: 12, label: 'Opening shot' }] }]}
	duration={60}
	zoom={1}
	snap={1}
	playhead={5}
	markers={[{ id: 'm1', t: 30, label: 'Segment' }]}
	selected={['p1']}
/>
<script src="../js/studio/timeline-lanes.js"></script>
```

`data-loop` is written only when a loop exists; omit it (or set the `loop`
property to `null`) for no loop. `data-strings` carries the §7.11 string
table as JSON, for example `data-strings='{"muteLabel":"Silence"}'`.

Rendered structure (all parts are created by the runtime; the light-DOM
children the host writes are the element's own content and are left alone):

- `.cm-timeline-lanes__bar` — transport groups: Playhead (Start, End,
  Marker), Loop (Loop in, Loop out, Clear loop), Zoom (Zoom out, Zoom in).
  Every button is a `.cm-timeline-lanes__btn` with an aria-label naming its
  key.
- `.cm-timeline-lanes__viewport` — horizontally scrollable; holds the ruler
  row and the grid.
  - `.cm-timeline-lanes__ruler-row` — the corner (`.cm-timeline-lanes__ruler-corner`,
    the `data-label` word or the `laneWord` string) plus
    `.cm-timeline-lanes__ruler`, which holds the tick labels
    (`.cm-timeline-lanes__tick`, `.cm-timeline-lanes__tick--major`), the
    marker chips (`.cm-timeline-lanes__marker`), the loop band
    (`.cm-timeline-lanes__loop`) and the playhead slider
    (`.cm-timeline-lanes__playhead`, an `<input type="range">`).
  - `.cm-timeline-lanes__grid` — `role="grid"`, one
    `.cm-timeline-lanes__row` (`role="row"`) per lane: a
    `.cm-timeline-lanes__lanehead` (`role="rowheader"`: label, kind, mute and
    lock buttons) and a `.cm-timeline-lanes__track` (`role="presentation"`)
    holding the items.
    - `.cm-timeline-lanes__item` (`role="gridcell"`, roving tabindex) with
      `__item-text` (the label, truncated) and `__item-state` (the state
      word; the glyph is `aria-hidden`, the word carries the meaning).
      An empty lane shows `.cm-timeline-lanes__empty-lane`.
- `.cm-timeline-lanes__strip` — the selection strip, shown when an item is
  selected: the selected item's name and times, plus eight buttons
  (`move-earlier`, `move-later`, `move-up`, `move-down`,
  `trim-start-earlier`, `trim-start-later`, `trim-end-earlier`,
  `trim-end-later`). Disabled while the lane is locked or the item times are
  invalid.
- `.cm-timeline-lanes__msg` — the visible status line: the empty-state
  sentence or the error-state sentence (`__msg--error` for the error tone).
- `.cm-timeline-lanes__live` (`.cm-timeline-lanes__sr-only`) — the polite
  live region. Refusals (locked lane, no lane there, invalid times, loop
  rule) are spoken here; the error state also writes here on render.

Markup that looks like an icon font must not ship. The item state glyph is
drawn with `content` in the stylesheet (a CSS `content` glyph is paint, not
an icon font), and every such glyph sits beside the word that says what it
means.

## Attributes / props

All times are seconds as numbers. `zoom` is unitless (`1` = default scale);
`snap` is seconds (`0` = off).

| Name | Type | Notes |
| --- | --- | --- |
| `lanes` | `[{id, label, kind, locked?, muted?, items: [{id, start, end, label, tone?, state?}]}]` | `kind` is one of `video`, `audio`, `frames`, `events`, `captions`; an unknown kind falls back to `events`. `label` falls back to `id`. `tone` is one of `ok`, `warn`, `err`, `info`. `state` is a host word (for example `done`, `working`, `failed`) carried on `data-state` and spoken in the item name. |
| `duration` | number | Total seconds. `0` when the host has no programme yet. |
| `zoom` | number | Unitless, clamped to `0.25`–`8`. |
| `snap` | number | Snap step in seconds; `0` = off. When off, the keyboard and button step is `1` second. |
| `playhead` | number | Current playhead position in seconds, clamped to `[0, duration]`. |
| `markers` | `[{id, t, label}]` | Marker positions in seconds. |
| `loop` | `{start, end} \| null` | The loop region; `null` = no loop. A loop with `end <= start` is ignored with a `console.warn`. |
| `selected` | `[itemId, ...]` | Selected item ids. The last id is the primary (the one the strip edits). |
| `strings` | object | §7.11 overrides, camelCase keys; see the Strings section. |
| `data-lanes`, `data-markers`, `data-loop`, `data-selected`, `data-strings` | JSON | Parsed at connect; a property set afterwards wins over the attribute. |
| `data-duration`, `data-zoom`, `data-snap`, `data-playhead` | number strings | Parsed at connect. |

Imperative API (instance methods, plus `window.cliMono.studio.timelineLanes`):

| Method | Effect |
| --- | --- |
| `setData(partial)` | Shallow-merge host data keys into the mirror and re-render. |
| `getData()` | The sanitised model currently rendered. |
| `selectItem(id, extend)` | Dispatch the `select` request for one item. |
| `seekTo(t)` | Dispatch the `seek` request. |
| `setZoom(z)` | Dispatch the `zoom` request. |
| `moveSelected(delta)` | Dispatch `item-move` for the primary selection by `delta` seconds. |

`window.cliMono.studio.timelineLanes` exposes `define()`, `init(root)`,
`create(props)`, `NAME`, `TAG`, `BOUND`, `pure` (the time functions) and
`strings` (the English defaults).

## State attributes

On the root element:

| Attribute | Values | Meaning |
| --- | --- | --- |
| `data-state` | `idle` · `empty` · `error` | `empty` when there are no lanes or no items; `error` when any item has invalid times (bad data never throws — the item renders hatched and worded, the root carries the error status and a `console.warn` names the lane and item). |
| `data-zoom` | number string | The rendered zoom factor. |
| `data-playhead` | number string | The rendered playhead position in seconds. |
| `data-cm-timeline-lanes-bound` | `1` | Set by `init()` once bound; `init()` is idempotent. |

On items: `aria-selected` (`true`/`false`), `data-state` (the host state
word, when present), `data-start`/`data-end` (seconds, `"0"` for an invalid
item) and `--t-start`/`--t-end`/`--t-len` (unitless data properties). Invalid
items also carry `.cm-timeline-lanes__item--invalid` and the `cm-tone--err`
class. A host `state` word maps to a tone class (`done`/`ok`/`ready` → ok,
`working`/`warn`/`warning` → warn, `failed`/`error` → err); an explicit
`tone` is used when the state word maps to nothing. The hue is set by
`components.css` (`--tone`) and always sits beside the word.

On lanes: `data-kind`, `data-muted` (`true`/`false`), and
`aria-disabled="true"` while the lane is locked. The row's `aria-label` is
the lane label. Items in a locked lane carry `, lane locked` in their name.

aria-valuetext on the playhead slider is `"{now} of {total}"` with the times
spelled by `formatTime` (seconds, or minutes and seconds).

## Events

Every event is a `CustomEvent` on the element, `bubbles: true`,
`composed: true`, `cancelable: true`, with an object `detail` carrying
absolute values. Preventing an event leaves everything as it was.

| Event | Detail | When |
| --- | --- | --- |
| `cm:timeline-lanes-select` | `{ids: [itemId, ...]}` | Click, Enter/Space, or arrow navigation changes the selection. |
| `cm:timeline-lanes-item-move` | `{id, lane, start, end}` | Nudge, lane move, keyboard, or pointer drag commits a move. `lane` is the target lane id. |
| `cm:timeline-lanes-item-trim` | `{id, start, end}` | Trim start or end by one step. |
| `cm:timeline-lanes-seek` | `{t}` | Ruler click, slider commit, Home/End, comma/period, Start/End buttons. |
| `cm:timeline-lanes-zoom` | `{zoom}` | Zoom buttons, `+`/`-`, `setZoom`. Clamped to `0.25`–`8`. |
| `cm:timeline-lanes-loop` | `{start, end}` (both `null` to clear) | Loop in/out set both edges at the playhead; Clear loop sends `null`s. |
| `cm:timeline-lanes-marker-add` | `{t}` | Marker button or `M`. The mirror does not duplicate a marker at the same time. |
| `cm:timeline-lanes-lane-toggle` | `{id, prop, value}` | Mute or lock button; `prop` is `muted` or `locked`, `value` the new boolean. |

Refusals dispatch no event. They write the reason to the live region:
moving or trimming in a locked lane, moving to a lane that does not exist,
trimming or moving an item with invalid times, and setting a loop end with
no usable loop (see Keyboard). Pointer drag is a shortcut only: it previews
by moving `--t-start` while the pointer is down and dispatches the same
`item-move` on release; keyboard and buttons reach every action without it.

## Keyboard

Focus the component, then:

| Key | Action |
| --- | --- |
| `Tab` | Roving tabindex: the focused item, else the first selected item, else the first item, is the one tab stop. |
| `ArrowLeft` / `ArrowRight` | Move selection to the previous/next item in the lane. |
| `ArrowUp` / `ArrowDown` | Move selection to the same column (or nearest item) in the lane above/below. An empty target lane refuses with a spoken reason. |
| `Shift` + arrows | Extend/toggle the selection instead of replacing it. |
| `Home` / `End` | First/last item in the lane (on an item); playhead to start/end (anywhere else in the component). |
| `Enter` / `Space` | Select the focused item (with `Shift`, toggle it). |
| `Alt+ArrowLeft` / `Alt+ArrowRight` | Move the selected item one snap step earlier/later. |
| `Alt+ArrowUp` / `Alt+ArrowDown` | Move the selected item to the lane above/below. Refused for a locked lane, with the reason in the live region. |
| `Alt+Shift+ArrowLeft` / `Alt+Shift+ArrowRight` | Trim the start one snap step earlier/later. |
| `Alt+Shift+ArrowUp` / `Alt+Shift+ArrowDown` | Trim the end one snap step earlier/later. |
| `,` / `.` | Step the playhead one snap step back/forward. |
| `[` | Set the loop start at the playhead. |
| `]` | Set the loop end at the playhead. With no loop start set first, this is refused with a spoken reason; a loop end that is not after its start is also refused (both edges at one point are not a region). |
| `0` | Clear the loop. |
| `M` | Add a marker at the playhead. |
| `+` / `-` | Zoom in/out (also `=` / `_`). |

While the playhead slider holds focus, the slider owns its keys (arrows,
`Home`, `End`, `PageUp`/`PageDown`); the component's transport keys are
suppressed there so the two never fight. Every action above also has a
visible button: Start/End/Marker and Loop in/out/Clear loop and Zoom in/out in
the bar, Earlier/Later/Lane up/Lane down and Start −/+/End −/+ in the strip,
Mute/Lock in the lane header.

## Test ids

Root: `data-testid="timeline-lanes"`. Simple parts are `<root>.<part>`;
repeated parts (lanes, items, lane mute/lock buttons) stay
`<root>.<part>` on every instance and carry `data-id` naming the lane or
item, per §7.1. This component is not composed into another studio
component, so no `<parent-root>.<slot>.<id>` form appears here.

| Test id | Element |
| --- | --- |
| `timeline-lanes` | root element |
| `timeline-lanes.bar` | transport bar |
| `timeline-lanes.viewport` | scroll viewport |
| `timeline-lanes.ruler-corner` | ruler corner |
| `timeline-lanes.ruler` | ruler track |
| `timeline-lanes.playhead` | playhead slider |
| `timeline-lanes.grid` | lanes grid |
| `timeline-lanes.lane` | one lane row (`data-id` = lane id) |
| `timeline-lanes.lane-mute` | one lane's mute button (`data-id` = lane id) |
| `timeline-lanes.lane-lock` | one lane's lock button (`data-id` = lane id) |
| `timeline-lanes.item` | one item (`data-id` = item id) |
| `timeline-lanes.loop` | loop band, when a loop exists |
| `timeline-lanes.strip` | selection strip |
| `timeline-lanes.strip-label` | selected item's name and times |
| `timeline-lanes.status` | visible status line |
| `timeline-lanes.live` | live region |

Static buttons (no `data-id`):

| Test id | Element |
| --- | --- |
| `timeline-lanes.seek-start` | Start button |
| `timeline-lanes.seek-end` | End button |
| `timeline-lanes.marker-add` | Marker button |
| `timeline-lanes.loop-start` | Loop in button |
| `timeline-lanes.loop-end` | Loop out button |
| `timeline-lanes.loop-clear` | Clear loop button |
| `timeline-lanes.zoom-out` | Zoom out button |
| `timeline-lanes.zoom-in` | Zoom in button |
| `timeline-lanes.move-earlier` | Earlier button |
| `timeline-lanes.move-later` | Later button |
| `timeline-lanes.move-up` | Lane up button |
| `timeline-lanes.move-down` | Lane down button |
| `timeline-lanes.trim-start-earlier` | Start − button |
| `timeline-lanes.trim-start-later` | Start + button |
| `timeline-lanes.trim-end-earlier` | End − button |
| `timeline-lanes.trim-end-later` | End + button |

## Tokens used/requested

Used (declared on this branch, per style): `--panel`, `--surface-raised`,
`--line`, `--line-soft`, `--ink`, `--ink-dim`, `--ink-faint`, `--accent`,
`--radius`, `--radius-sm`, `--font-ui`, `--text`, `--text-sm`,
`--leading-snug`, `--focus`, `--focus-width`, `--focus-offset`, `--tap`, and
the `--space-*` scale (`--space-1` … `--space-6`) for every padding and gap.
State hue is read only through `--tone` (set by `components.css`
`.cm-tone--*` rules), never `--chroma-*` directly. `--focus` is the focus
colour; in forced colors the ring steps to `Highlight`.

Requested from the controller (§4: this component MUST NOT declare new value
tokens, and MUST NOT hide them behind literal `var()` fallbacks). Both names
are FINAL; the controller adds them to `tokens.css` and to every
`*.tokens.css`. Until then the geometry does not compute — deliberately: a
fallback literal would hide a missing token instead of failing loudly.

| Token | void | iris | Why |
| --- | --- | --- | --- |
| `--lane-h` | `3rem` | `2.75rem` | Lane height. A lane row and its item heights both derive from it. The spacing scale cannot express a lane height: every scale step is a padding/gap step, and reusing one would couple lane height to whichever spacing a future scale revision moves — exactly what a named size prevents. Value per style: void's denser type (`--text-sm`) takes the taller lane; iris takes the marginally tighter one. |
| `--lane-px-s` | `72px` | `64px` | Pixels per second at zoom `1`. The track width is `--t-dur × --lane-px-s × --t-zoom`; no spacing step lands on a per-second width, and every position is this token times a unitless host number. At the showcase duration (60s) void gives a 4320px track and iris 3840px, both scrollable. |

The `--t-*` properties and `--lane-px` are not tokens. `--t-*` are the
unitless data channel described in Purpose; `--lane-px` is a local derived
quantity (`calc(var(--lane-px-s) * var(--t-zoom))`), and `--tlane-head` is a
derived lane-header width (`calc(var(--space-6) * 8)`), both defined by this
file from the tokens above and the spacing scale.

Hit targets: buttons carry a fine-pointer floor of `calc(var(--space-6) * 2)`
(a spacing-scale size, §5's "tokens alone" rule) and step to `--tap` under
`(pointer: coarse)`.

## Strings

Every built-in text — labels, aria-labels, status and refusal sentences —
comes from the `strings` property or the `data-strings` JSON attribute
(§7.11), camelCase keys, `{placeholder}` interpolation, English defaults. A
missing key falls back to the English default with one `console.warn` per
key per element; it never renders blank. Setting `strings` after mount
re-applies the static texts (bar, strip, slider, corner) without
remounting, so a host can relabel the component in place.

| Key | Default | Placeholders |
| --- | --- | --- |
| `label` | `Timeline` | — |
| `gridLabel` | `Timeline lanes` | — |
| `laneWord` | `lanes` | — |
| `playhead` | `Playhead` | — |
| `groupPlayhead` | `Playhead` | — |
| `groupLoop` | `Loop` | — |
| `groupZoom` | `Zoom` | — |
| `seekStartLabel` | `Start` | — |
| `seekStartAria` | `Playhead to start (Home)` | — |
| `seekEndLabel` | `End` | — |
| `seekEndAria` | `Playhead to end (End)` | — |
| `markerAddLabel` | `Marker` | — |
| `markerAddAria` | `Add marker at playhead (M)` | — |
| `loopStartLabel` | `Loop in` | — |
| `loopStartAria` | `Set loop start at playhead ([)` | — |
| `loopEndLabel` | `Loop out` | — |
| `loopEndAria` | `Set loop end at playhead (])` | — |
| `loopClearLabel` | `Clear loop` | — |
| `loopClearAria` | `Clear loop (0)` | — |
| `zoomOutLabel` | `Zoom out` | — |
| `zoomOutAria` | `Zoom out (-)` | — |
| `zoomInLabel` | `Zoom in` | — |
| `zoomInAria` | `Zoom in (+)` | — |
| `moveEarlierLabel` | `Earlier` | — |
| `moveEarlierAria` | `Move selected item earlier (Alt+ArrowLeft)` | — |
| `moveLaterLabel` | `Later` | — |
| `moveLaterAria` | `Move selected item later (Alt+ArrowRight)` | — |
| `moveUpLabel` | `Lane up` | — |
| `moveUpAria` | `Move selected item to the lane above (Alt+ArrowUp)` | — |
| `moveDownLabel` | `Lane down` | — |
| `moveDownAria` | `Move selected item to the lane below (Alt+ArrowDown)` | — |
| `trimStartEarlierLabel` | `Start −` | — |
| `trimStartEarlierAria` | `Trim selected item start earlier (Alt+Shift+ArrowLeft)` | — |
| `trimStartLaterLabel` | `Start +` | — |
| `trimStartLaterAria` | `Trim selected item start later (Alt+Shift+ArrowRight)` | — |
| `trimEndEarlierLabel` | `End −` | — |
| `trimEndEarlierAria` | `Trim selected item end earlier (Alt+Shift+ArrowUp)` | — |
| `trimEndLaterLabel` | `End +` | — |
| `trimEndLaterAria` | `Trim selected item end later (Alt+Shift+ArrowDown)` | — |
| `muteLabel` | `Mute` | — |
| `muteAria` | `Mute lane {label}` | `label` |
| `unmuteLabel` | `Unmute` | — |
| `unmuteAria` | `Unmute lane {label}` | `label` |
| `lockLabel` | `Lock` | — |
| `lockAria` | `Lock lane {label}` | `label` |
| `unlockLabel` | `Unlock` | — |
| `unlockAria` | `Unlock lane {label}` | `label` |
| `emptyLane` | `empty` | — |
| `emptyState` | `No items yet. The host supplies lanes and items; nothing is drawn until it does.` | — |
| `errorState` | `Some items are invalid and shown in an error state.` | — |
| `invalidTimes` | `invalid times` | — |
| `itemName` | `{label}, {times}` | `label`, `times` |
| `itemNameState` | `{label}, {times}, {state}` | `label`, `times`, `state` |
| `itemNameLocked` | `{label}, {times}, lane locked` | `label`, `times` |
| `itemNameStateLocked` | `{label}, {times}, {state}, lane locked` | `label`, `times`, `state` |
| `timesRange` | `{from} to {to}` | `from`, `to` |
| `playheadOf` | `{now} of {total}` | `now`, `total` |
| `stripName` | `{label} — {times}` | `label`, `times` |
| `stripState` | `{label} — {times} ({state})` | `label`, `times`, `state` |
| `lockedMoveRefusal` | `Lane "{label}" is locked, so the item was not moved.` | `label` |
| `lockedTrimRefusal` | `Lane "{label}" is locked, so the item was not trimmed.` | `label` |
| `noLaneRefusal` | `There is no lane there.` | — |
| `noLaneAboveRefusal` | `There is no lane above "{label}".` | `label` |
| `noLaneBelowRefusal` | `There is no lane below "{label}".` | `label` |
| `emptyLaneRefusal` | `Lane "{label}" is empty.` | `label` |
| `invalidMoveRefusal` | `"{label}" has invalid times and cannot be moved.` | `label` |
| `invalidTrimRefusal` | `"{label}" has invalid times and cannot be trimmed.` | `label` |
| `invalidSeekRefusal` | `The requested time is outside the timeline ({duration}), so the playhead did not move.` | `duration` |
| `loopFirstRefusal` | `Set a loop start first (the [ key or the Loop in button), then set the loop end.` | — |
| `loopRangeRefusal` | `The loop end must be after its start ({from} to {to} is not a loop). Move the playhead and try again.` | `from`, `to` |
| `invalidItemWarn` | `lane "{lane}" item "{id}" has invalid times (start={start}, end={end}); rendered in an error state` | `lane`, `id`, `start`, `end` |
| `invalidLoopWarn` | `ignoring invalid loop; expected {start, end} with end after start, or null` | — |
| `invalidJsonWarn` | `ignoring invalid JSON in {attr}: {error}` | `attr`, `error` |
| `missingKeyWarn` | `missing string "{key}"; English default used` | `key` |
| `secondWord` | `second` | — |
| `secondsWord` | `seconds` | — |
| `minuteWord` | `minute` | — |
| `minutesWord` | `minutes` | — |

## Forced colors

The `@media (forced-colors: active)` block at the end of
`src/styles/studio/timeline-lanes.css` is the last block in the file, in
system colours only (§6). Windows High Contrast repaints every background
and drops every box-shadow, so a state that was a fill becomes nothing there:
the selected item keeps `Highlight`/`HighlightText`, the invalid item keeps a
dashed `CanvasText` outline (its label and the spoken "invalid times" word
carry the meaning without colour), the loop edges step to `Highlight`, the
markers become `Canvas` chips with a `CanvasText` border, the playhead
slider takes `Highlight` accent, pressed lane buttons take a `Highlight`
outline, and focus takes a `Highlight` outline at `outline-offset: 1px`.
No `outline: <colour>` shorthand anywhere (AGENTS.md rule 10).

## Agent recipe

1. Import the three kit layers, then this component's CSS after
   `components.css`, and load the runtime with `<script src>` (never a
   frontmatter import):
   `src/styles/tokens.css` → style tokens/font → `base.css` →
   `components.css` → style deltas → `src/styles/studio/timeline-lanes.css`.
2. Render `<cm-timeline-lanes>` (or the Astro wrapper) and set `lanes`,
   `duration`, `zoom`, `snap`, `playhead`, `markers`, `loop`, `selected`.
   All times are seconds as numbers; `zoom` is unitless, `1` = default.
3. Listen for `cm:timeline-lanes-*`. Each detail carries absolute values.
   Answer by setting new data; prevent the event to refuse the change.
   If you do nothing, the component applies its own mirror so it stays
   usable standalone.
4. Select items by setting `selected` (item ids). The last id is the
   primary the strip edits.
5. Keep `duration` truthful: snapping, clamping, tick labels and the
   slider's valuemax all derive from it.
6. To localise, set the `strings` property or the `data-strings` JSON
   attribute with camelCase keys; missing keys fall back to English with a
   `console.warn`.
7. Request `--lane-h` and `--lane-px-s` values from the controller per style
   (see Tokens used/requested); do not declare them in the component and do
   not add literal `var()` fallbacks for them.
