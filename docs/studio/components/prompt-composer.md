# prompt-composer

## Purpose

`<cm-prompt-composer>` is the multi-line text entry used to describe what
to generate: an auto-growing prompt field, an optional negative-prompt
field, tag insertion, history recall, a character counter and
submit/cancel controls. It is shared by the studio apps. It does not
submit anywhere, validate content, or talk to a network: the host owns
the work and listens for the submit event. Example data on the showcase
is invented and generic.

## Markup

A host writes the element with configuration attributes and optional
toolbar/footer slot content; the runtime builds the parts. The
canonical server-rendered form is the Astro wrapper
(`src/astro/studio/PromptComposer.astro`):

```html
<cm-prompt-composer
  data-testid="prompt-composer-main"
  name="prompt"
  maxlen="140"
  value="a lighthouse keeper at dawn"
  data-tags='[{"id":"storm","label":"storm","kind":"weather"}]'
  data-history='["a lighthouse keeper at dawn, wide shot"]'
>
  <span slot="toolbar"><code>.cm-chip</code>…</span>
  <span slot="footer">host meter: 3 slots free</span>
</cm-prompt-composer>
```

Load order on the page: `tokens.css` → style tokens/font → `base.css`
→ `components.css` → style deltas → `prompt-composer.css` last, then
the runtime as a real script source
(`<script src="../js/studio/prompt-composer.js"></script>` — never a
frontmatter import, which Astro tree-shakes).

## Attributes/props

| Name | Type | Default | Meaning |
| ---- | ---- | ------- | ------- |
| `testid` / `data-testid` | string | `prompt-composer` | Root test id; parts are `<root>.<part>`. |
| `name` | string | — | Form field name. The value takes part in a form via ElementInternals (`setFormValue` with a `FormData`), guarded by feature detection. |
| `negative-name` | string | — | Form field name for the negative value (raw element only; the Astro wrapper does not expose it). |
| `value` | string | `''` | Initial prompt text. A property setter mirrors it. |
| `negative` | boolean attribute | absent | Shows the negative-prompt field and its toggle. |
| `negative-value` | string | `''` | Initial negative text. A panel that starts with a value starts open. |
| `maxlen` | integer | none | Character limit. Over it, the counter gains "over limit" and the error state derives. |
| `trigger` | string | `@` | One character that opens the tag list when typed. |
| `data-tags` | JSON array | `[]` | `[{id, label, kind}]` offered for insertion. Bad JSON falls back to `[]` with a warning, never a throw. |
| `data-history` | JSON array | `[]` | Previous prompts, oldest first. |
| `data-strings` | JSON object | `{}` | §7.11 string overrides (camelCase keys). Bad JSON falls back to `{}` with a warning. |
| `progress` | number 0..1 | — | Busy progressbar value. Unset = indeterminate (no `aria-valuenow`). |
| `data-state` | `idle\|busy\|error\|disabled` | `idle` | Initial state. `error` sets the explicit error (see below). |
| `disabled` | boolean | absent | Same as `data-state='disabled'`. |
| `slot="toolbar"` | slot | — | Host controls rendered before the field, relocated into the toolbar part at bind. |
| `slot="footer"` | slot | — | Host meters rendered in the footer, relocated at bind. |

Properties (on the element, and via `set`/`get` below): `value`,
`negative`, `tags`, `history`, `state`, `strings`, `progress`. Setters
return the element (or a Promise a host may await). Bad host data never
throws: malformed tags/history are dropped with a `console.warn` naming
the component.

## State attributes

- `data-state` — the *effective* state the component paints:
  `idle`, `busy`, `error`, `disabled`. Precedence: explicit error →
  disabled → busy → over-limit → idle. Setting `state='error'`
  (property or attribute) sets the explicit error; typing out of the
  over-limit ends the derived error.
- `aria-busy="true"` only while busy. Submit is replaced by Cancel;
  both fields are read-only; tag/history buttons are disabled.
- `aria-invalid` on the field is `"true"` exactly in the error state,
  with `aria-describedby` pointing at the error word (removed
  otherwise — a resting composer does not announce an empty error).
- `aria-expanded`: the field is a `role="combobox"` with
  `aria-haspopup="listbox"`, `aria-autocomplete="list"` and
  `aria-controls` naming the open popup; `Insert tag` / `History`
  carry their own `aria-expanded`. `aria-activedescendant` names the
  active option's id while a list moves.
- `data-popup="tags"|"history"` on the root while a list is open;
  absent when closed. Options carry `role="option"`,
  `aria-selected`, `data-active` and `data-id`.
- `data-over="true|false"` on the counter when over the limit.
- The negative toggle's `aria-expanded` always mirrors the panel,
  including the starts-open case where a value shipped with the
  markup.
- `data-cm-prompt-composer-bound="true"` — the per-element bind guard
  (CONVENTIONS §8). Re-binding is a no-op.
- `data-value` — the current prompt text, mirrored on the root so an
  agent reads it without reaching into the field.

## Strings

Every built-in text comes from the `strings` property or the
`data-strings` JSON attribute (CONVENTIONS §7.11). Keys are camelCase;
`{placeholder}` values interpolate from the call site. A host that
supplies some strings but not others gets one `console.warn` per
missing key (never per render) and the English default; a host that
supplies none is the ordinary case and stays silent. Host-supplied
text (tag labels, history entries, the host's own error message) is
never routed through here.

| Key | Default | Used for |
| --- | ------- | -------- |
| `label` | `Prompt` | The field's visible label. |
| `negativeLabel` | `Negative prompt` | The negative field's label and `aria-label`. |
| `insertTag` | `Insert tag` | The tag-list button. |
| `history` | `History` | The history-list button. |
| `tagsAriaLabel` | `Tags` | The tag listbox `aria-label`. |
| `historyAriaLabel` | `History` | The history listbox `aria-label`. |
| `submit` | `Submit` | The submit button. |
| `cancel` | `Cancel` | The cancel button (busy). |
| `negativeToggle` | `Negative prompt` | The negative-panel toggle button. |
| `noMatches` | `No matches` | The empty popup row. |
| `errorTooLong` | `Too long — {count} of {maxlen} characters` | Over-limit error word. |
| `errorGeneric` | `Please check the prompt.` | Explicit error without a host message. |
| `overLimit` | `over limit` | Counter suffix while over. |
| `countLimited` | `{count} / {maxlen}` | Counter with a limit. |
| `countUnlimited` | `{count} characters` | Counter without a limit. |
| `busy` | `Working…` | Busy word and progressbar `aria-label`. |

## Events

| Name | detail | Cancelable | When |
| ---- | ------ | ---------- | ---- |
| `cm:prompt-composer-submit` | `{value, negative, tags: [id…]}` | yes | Submit button or Ctrl/Cmd+Enter. A `preventDefault()` vetoes nothing else — the host owns submission; the component only reacts to the veto. `tags` lists ids whose `trigger+id` or `trigger+label` token is present in the value; bare prose words do not count. |
| `cm:prompt-composer-cancel` | `{}` | yes | Cancel button while busy. Unless vetoed, the composer returns to idle. |
| `cm:prompt-composer-tag-insert` | `{id}` | no | A tag was inserted at the caret. |
| `cm:prompt-composer-history-pick` | `{index, value}` | no | A history entry was picked (list or Alt+arrows). |

Native `input` fires as the user types (the value is the field's);
`change` fires when a tag insert, history pick or form reset commits a
new value. The component performs no network requests.

## Keyboard

| Key | Action |
| --- | ------ |
| Ctrl+Enter / Cmd+Enter | Submit (works with a list open) |
| `@` (the `trigger` char) then type | Open the tag list, filtered to the typed query |
| ↑ / ↓ in an open list | Move the active option (clamped at the ends) |
| Enter in an open list | Insert the active tag / pick the active history entry |
| Esc | Close the open list (a second Esc does nothing) |
| Alt+↑ / Alt+↓ | Step through history; stepping past either end wraps |

Every action is also on a visible click path: the Insert tag and
History buttons open the same lists; options pick on click; Submit and
Cancel are buttons.

## Test ids

Root: `prompt-composer` (overridable by `testid`/`data-testid`).
Parts are `<root>.<part>`:

- `.field` — the prompt textarea (combobox).
- `.negative` — the negative-prompt textarea.
- `.negative-wrap` — the panel the toggle controls (`aria-controls`).
- `.negative-toggle` — the "Negative prompt" button.
- `.insert-tag` — the tag-list button.
- `.history-button` — the history-list button.
- `.tags` / `.history` — the two listboxes.
- `.submit`, `.cancel` — the action buttons (only one visible).
- `.busy` — the busy cue: spinner, busy word, determinate
  `progressbar` (no `aria-valuenow` while indeterminate).
- `.count` — the character counter.
- `.error` — the error word (also `.cm-field__error`, so its ✕ glyph
  comes from the shared block).
- `.toolbar` — the toolbar part hosting `slot="toolbar"` content and
  the negative toggle.

Repeated options carry `data-id` (tag id, or history index as string).

## Tokens used/requested

Used: `--tap`, `--space-1`, `--space-2`, `--space-3`, `--space-4`,
`--ink`, `--ink-faint`, `--surface-raised`, `--control-border`,
`--hairline`, `--radius-sm`, `--shadow-1`, `--z-popover`,
`--focus-offset`, `--font-ui`, `--field-font`, `--text-xs`,
`--text-sm`, `--text-micro`, `--min-font`, `--label-case`,
`--label-track` (as `calc(0.12em * var(--label-track))`, the shared
label precedent), `--selected-bg`, `--selected-fg`, and the state hue
system `--tone` / `--tone-soft` / `--tone-line` over `--chroma-err` /
`--chroma-err-soft` / `--chroma-err-line` (set through a `:where()`
setter on the error part only — never `--chroma-*` directly in a rule).

Requested (not yet declared): none. The component works under every
style on this branch (`void`, `iris`) with tokens that already exist;
when a `studio` style lands, its tokens re-value it with no CSS change
here.

## Forced colors

The stylesheet ends with its own `@media (forced-colors: active)`
block in system colours, which loads after `components.css` and keeps
the last word. State is never a fill alone:

- **Error** — the ✕ glyph plus the "Too long — N of M characters"
  word (from `.cm-field__error`), painted `CanvasText` with a
  `Highlight` inline-start border; the invalid field gets a
  `Highlight` outline.
- **Active option** — a `Highlight` outline on the active option in
  addition to its `aria-selected`/`data-active` attributes.
- **Disabled** — `CanvasText` ink (no opacity tricks in forced colors).
- **Counter** — `CanvasText`; the over-limit fact is the word in the
  counter and the error string, not colour.

## Agent recipe

1. Find the root: `[data-testid="prompt-composer"].` set
   `el.value`, `el.tags = [{id,label,kind}]`, `el.history = [...]`
   (or `cliMono.studio.promptComposer.set(el, {...})`); read back
   `get`/`el.state`.
2. Act: click `[data-testid="root.insert-tag"]` or type the trigger
   char; ArrowDown/Enter to insert; Alt+ArrowUp for history;
   click `[data-testid="root.submit"]` or Ctrl+Enter.
3. Read the event: `{value, negative, tags}` on
   `cm:prompt-composer-submit`; state in `data-state` / `aria-*`.
4. Veto with `preventDefault()` on submit/cancel; the host owns the
   outcome.
