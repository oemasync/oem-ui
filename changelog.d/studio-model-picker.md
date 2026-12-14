- Add `model-picker` to the studio kit: `<cm-model-picker>`, a grouped model
  list with search, per-row install status, size and memory needs, a fit
  verdict, an optional informational badge, request events
  (`cm:model-picker-select`, `-fetch`, `-retry`, `-details`), a compact
  popover mode, and a forced-colors treatment. The component never
  downloads; the host answers each event by setting new data.
