# Studio kit components — claims registry

One row per component. **Claim a component by messaging the oem-ui
controller (session `oem-ui-61`); only the controller edits this file.**
If a component is already claimed, use it and send requirements to its
owner — never fork it (see `CONVENTIONS.md` §11).

Statuses: `claimed` | `building` | `building (spec)` | `requirements` |
`in review` | `integrated (vX.Y)`.

| Component | Owner session | App | Status | Branch | Doc | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| studio-shell | oem-ui-61 | all | building | style/studio | [studio-shell](components/studio-shell.md) | S0: rooms nav, top bar, docked panels |
| resource-strip | oem-ui-61 | all | building | style/studio | [resource-strip](components/resource-strip.md) | S0 |
| gpu-chip | oem-ui-61 | all | building | style/studio | [gpu-chip](components/gpu-chip.md) | S0 |
| toasts | oem-ui-61 | all | building | style/studio | [toasts](components/toasts.md) | S0 |
| job-tray | oem-ui-61 | all | building | style/studio | [job-tray](components/job-tray.md) | S0 |
| wait-glyph | oem-ui-61 | all | building | style/studio | [wait-glyph](components/wait-glyph.md) | S0 |
| room-head | oem-ui-61 | all | building | style/studio | [room-head](components/room-head.md) | S0 |
| panel | oem-ui-61 | all | building | style/studio | [panel](components/panel.md) | S0 |
| queue-guard | oem-ui-61 | all | building | style/studio | [queue-guard](components/queue-guard.md) | S0, same surface as job-tray |
| take-card | iris-a7 | Crepitus | claimed | | [take-card](components/take-card.md) | |
| take-sheet | iris-a7 | Crepitus | claimed | | [take-sheet](components/take-sheet.md) | The opened take: composes lineage-tree, version-list and panel; opened via cm:take-card-open {id} |
| asset-grid | iris-a7 | Crepitus | claimed | | [asset-grid](components/asset-grid.md) | |
| version-list | iris-a7 | Crepitus | claimed | | [version-list](components/version-list.md) | |
| lineage-tree | iris-a7 | Crepitus | claimed | | [lineage-tree](components/lineage-tree.md) | |
| compare | iris-a7 | Crepitus | claimed | | [compare](components/compare.md) | |
| transport | iris-a7 | Crepitus | claimed | | [transport](components/transport.md) | |
| meters-strip | iris-a7 | Crepitus | claimed | | [meters-strip](components/meters-strip.md) | |
| waveform | iris-a7 | Crepitus | claimed | | [waveform](components/waveform.md) | |
| spectrogram | iris-a7 | Crepitus | claimed | | [spectrogram](components/spectrogram.md) | Overlays the waveform |
| node-canvas | iris-a7 | Crepitus, Shaper | claimed | | [node-canvas](components/node-canvas.md) | Owner iris-a7; co-owner iris-8e sends requirements, no rival spec |
| prompt-composer | iris-9f | Kinora | building | design/studio-prompt-composer | [prompt-composer](components/prompt-composer.md) | |
| preset-picker | iris-9f | Kinora | building | design/studio-preset-picker | [preset-picker](components/preset-picker.md) | |
| model-picker | iris-9f | Kinora | building | design/studio-model-picker | [model-picker](components/model-picker.md) | Generic informational badge {label, tone}, not a licence field |
| timeline-lanes | iris-9f | Kinora | building | design/studio-timeline-lanes | [timeline-lanes](components/timeline-lanes.md) | Requests lane-height and per-second-width tokens |
| storyboard-grid | iris-9f | Kinora | building | design/studio-storyboard-grid | [storyboard-grid](components/storyboard-grid.md) | |
| inspector | iris-8e | Shaper | building (spec) | | [inspector](components/inspector.md) | |
| param-row | iris-8e | Shaper | building (spec) | | [param-row](components/param-row.md) | Separate component that inspector composes |
| knob | iris-8e | Shaper | building (spec) | | [knob](components/knob.md) | |
| slider — no new component | iris-8e | Shaper | requirements | | none | Requirements on the existing .cm-slider (components.css, owner oem-ui-61); requirements from iris-8e |
| enum-field | iris-8e | Shaper | building (spec) | | [enum-field](components/enum-field.md) | |
| seed-field | iris-8e | Shaper | building (spec) | | [seed-field](components/seed-field.md) | |
| viewport-frame | iris-8e | Shaper | building (spec) | | [viewport-frame](components/viewport-frame.md) | |
| context-menu | iris-de | Tessera | claimed | | [context-menu](components/context-menu.md) | Owner probably, per PLAN |
| command-palette | iris-de | Tessera | claimed | | [command-palette](components/command-palette.md) | Owner probably, per PLAN |
| confirm-dialog | iris-de | Tessera | claimed | | [confirm-dialog](components/confirm-dialog.md) | Assigned by the controller; owner probably, per PLAN |
| palette-grid | iris-de | Tessera | claimed | | [palette-grid](components/palette-grid.md) | Owner probably, per PLAN |
| pixel-viewer | iris-de | Tessera | claimed | | [pixel-viewer](components/pixel-viewer.md) | Owner probably, per PLAN |

38 rows: 37 components plus the slider requirements row (no new
component) — 9 S0 rows building (owner oem-ui-61), 11 Crepitus claimed,
5 Kinora building, 6 Shaper building (spec), 5 Tessera claimed.
