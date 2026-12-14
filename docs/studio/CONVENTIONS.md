# Studio kit conventions

Rules for every component in the studio kit. **MUST** is required to
integrate; **SHOULD** is required unless the component doc says why not.
Each rule carries its why, so a reader can tell a real constraint from a
habit. Where a rule restates `AGENTS.md`, the kit variant is stated here
and `AGENTS.md` still wins on conflict.

## 1. Scope

- The studio kit MUST be shared app components for the four apps: Kinora
  (video), Crepitus (game SFX), Tessera (pixel art) and Shaper.
  *Why: one implementation of a job tray or a transport beats four that
  drift apart.*
- The kit MUST be framework-neutral: CSS plus plain JS (custom elements
  or `cliMono` binders), with optional Astro wrappers. No dependencies,
  no build step in the published files. *Why: the consumer apps are not
  all Astro, and a dependency is a thing every consumer must vendor.*
- Every component MUST be written against tokens only, so it renders
  under every style (`void`, `iris`, `studio`); `studio` is its
  best-fitting look, not a requirement. *Why: a component that only
  works in one style forces that style on every consumer.*

## 2. File layout

Each component `<name>` (kebab-case) owns ONLY new files:

```
src/styles/studio/<name>.css
src/js/studio/<name>.js              (only if it has behaviour)
src/astro/studio/<Pascal>.astro      (optional wrapper)
src/pages/studio/<name>.astro        (showcase)
tests/studio/<name>.test.mjs         (node contract test)
tests/studio/verify-<name>.py        (browser harness)
docs/studio/components/<name>.md     (reference doc)
changelog.d/studio-<name>.md         (changelog fragment)
```

- A component branch MUST NOT edit shared files: `tokens.css`,
  `components.css`, `base.css`, `cli-mono.js`, `Head.astro`,
  `Header.astro`, `tests/run.mjs`, `tests/browser-harnesses.txt`,
  `package.json`, the style files, `docs/studio/COMPONENTS.md` or this
  file. *Why: shared files are merged by one integrator; two branches
  editing them collide, and the collision is found at merge, not at
  build.*
- The aggregate entries `src/styles/studio/kit.css` (one `@import` per
  component) and `src/js/studio/kit.js` are owned by the integrator
  (the oem-ui controller), who adds one line per component at merge.
  *Why: the import order is global state; one owner keeps it coherent.*
- The showcase index and the test runners MUST discover files by
  directory, never by a hand-kept list. *Why: a hand-kept list is the
  file nobody updates, and the component silently never renders.*

## 3. Naming

- Root class MUST be `.cm-<name>`; parts `.cm-<name>__<part>`; modifiers
  `.cm-<name>--<mod>`. *Why: this is the existing BEM scheme; a second
  scheme would need its own scoped-adoption rules.*
- Custom elements MUST be `<cm-<name>>` in light DOM only — no shadow
  DOM. *Why: tokens, `[data-cm-theme]` scoping and the runtime's
  binders all work through the light DOM; shadow DOM hides the element
  from all three.*
- JS programmatic APIs MUST live on `window.cliMono.studio.<camelName>`.
  *Why: one namespace, discoverable from the one runtime object every
  consumer already loads.*
- A component MUST NOT redefine an existing `.cm-*` class.
  `.cm-slider` and `.cm-field` already exist in `components.css`:
  field-like components (enum-field, seed-field, param-row's
  label/hint) build on `.cm-field`, and range inputs use `.cm-slider`.
  A change to an existing class is a requirement sent to oem-ui-61,
  never a rule in the component's own file. *Why: two files defining
  one class is two implementations of it — the cascade picks one
  silently and the other style's look is lost.*

## 4. Values

- Component CSS MUST use only `var()` of declared tokens, `calc()` of
  `var()`, `0` and keywords. No hex, `px`, `rem`, `ms` or `rgb()`
  literals (AGENTS.md rule 1), enforced per file by the component
  tests. *Why: a literal is a rebrand bug — it survives the token change
  it was supposed to follow.*
- A component MUST NOT add a new value token. A new value (for example
  `--tray-w`, `--lane-h`, `--knob-size`) is requested from the oem-ui
  controller, who adds it to `tokens.css` and every `*.tokens.css`, so
  all styles carry it. The component returns to the controller with the
  request. *Why: a token declared by one component in one style is
  undefined in the other two, and the rule then silently computes to
  nothing there.*
- Requested tokens MUST be listed in the component doc ("Tokens
  used/requested"). *Why: the controller should not have to read the
  CSS to find what the component is waiting on.*
- Kit tokens are UNPREFIXED, like every existing token (`--knob-size`,
  `--tray-w`, `--hit-min`); never `--cm-*`. *Why: the token namespace
  is already unprefixed in both token files; a second prefix would
  need its own rename at adoption.*
- Padding and gaps MUST use the existing `--space-*` scale; a
  per-component pad or gap token is NOT requested. *Why: spacing is
  the one scale every style already shares; minting per-component
  steps fragments it.*
- New tokens are ONLY for sizes the scale cannot express. *Why: every
  token is a value all three styles must carry; a token the scale
  already says is a duplicate that can drift.*
- No literal `var()` fallbacks such as `var(--x, 2rem)`: request the
  token and build on the head where it is declared. The one AGENTS.md
  exception does not apply to kit files. *Why: a fallback is a second
  source of truth, and in a kit file it hides a missing token instead
  of failing the build.*
- A JS threshold (for example a width the script compares against)
  MAY be a token, read with `getComputedStyle`. *Why: one threshold,
  declared with the sizes it relates to, instead of a number in the
  script that no token change can reach.*

## 5. Layout and targets

- Logical properties ONLY (`margin-inline-start`, `inset-inline-end`,
  never `left`/`right`/`padding-left`). *Why: the kit serves RTL
  layouts, and a physical property is wrong in one direction with no
  test to say so.*
- Hit targets MUST be ≥ 24px, and ≥ 44px under `(pointer: coarse)`.
  *Why: 24px is the WCAG 2.2 AA target floor; 44px is what a thumb
  needs, and the floor must come from a token, not a literal.*
- Density MUST be token-only, driven by
  `[data-cm-density='compact'|'cozy']`. *Why: density is a token
  re-valuation, like a style; a second mechanism would fork it.*

## 6. Forced colors and state hue

The kit variant of AGENTS.md rules 9 and 11.

- Each component CSS file MUST END with its own
  `@media (forced-colors: active)` block in system colours. The kit
  loads after `components.css`, so that block keeps the last word.
  *Why: forced colors repaints every background and drops every shadow;
  a state that is only a fill vanishes, and a later file would beat the
  shared block silently.*
- State hue MUST go through `--tone` on a glyph or a word: ok/warn/err/
  info per the existing status-colour block. Never a fill alone, never
  hue as the only cue, never `--chroma-*` directly. *Why: the glyph or
  word is the cue that survives forced colors and colour-vision
  differences; `--tone` is the only path the `data-cm-chroma="off"`
  switch reaches.*

## 7. Agent-friendly contract

Robust and Haiku-easy. This is the most important section: an agent
that has never seen the component must be able to drive it from its
doc alone. All of it is MUST.

1. **`data-testid` scheme.**
   - The root carries `data-testid="<name>"`, overridable by a `testid`
     prop or attribute when a page mounts several instances. *Why: an
     agent targets the root on sight, and two instances must not share
     an id.*
   - Parts are `"<root-testid>.<part>"` — `job-tray.item`,
     `job-tray.item.cancel`. *Why: the part name is findable from the
     root name without knowing the DOM.*
   - Repeated items also carry `data-id="<item id>"`. *Why: the agent
     selects the item it means, not the Nth one.*
   - Test ids are stable API. Renaming one is a breaking change and
     needs a changelog entry. *Why: host tests are written against
     them; a silent rename breaks every consumer's suite at once.*
   - A component composed inside a component: the parent MUST set the
     child's root test id to `<parent-root>.<slot>.<id>` — for example
     `inspector.param.cutoff` — so the child's parts become
     `inspector.param.cutoff.field`. The slot word (`param`, `field`,
     `item`) keeps a child id from colliding with the parent's own
     parts (`inspector.filter`). Repeated simple parts of one
     component stay `<root>.<part>` plus `data-id`. *Why: a child
     mounted twice, or once beside a parent part of the same name,
     must still be addressable without a DOM walk.*
2. **Names.** Every interactive part MUST have a native element or an
   ARIA role, and an accessible name. Icon-only buttons need
   `aria-label`; the visible word is preferred. *Why: a control with no
   name cannot be found by role-and-name queries, which is how agents
   and screen readers both look.*
3. **Reachable actions.** Every action MUST be reachable by keyboard
   AND by a plain single click on a visible control. No hover-only,
   drag-only, double-click-only or right-click-only action; those are
   shortcuts only, layered on top of a click path. Each component doc
   MUST carry a keyboard map. *Why: an action that needs a drag or a
   right-click is an action an agent cannot perform and a keyboard
   user cannot find.*
4. **State in attributes.** State MUST live in attributes:
   `data-state`, `aria-selected`, `aria-pressed`, `aria-expanded`,
   `aria-busy`, `aria-valuenow`, `data-value`. Reading the DOM MUST
   give the full state. *Why: attribute state is the one channel every
   consumer — agent, test, host app — can read without importing the
   component's internals.*
5. **Events.** Events MUST be `CustomEvent`s named `cm:<name>-<verb>`
   (`cm:job-cancel`, `cm:room-change`), matching the runtime's existing
   colon form (`cm:style`, `cm:change`). `bubbles` and `composed` MUST
   be `true`. `detail` MUST always be an object, with `{id}` for an
   item. Request events (cancel, retry, restore, fetch) MUST be
   `cancelable`, and the component updates only if the event was not
   prevented. Native `input`/`change` events carry form values. Each
   doc MUST list every event with its detail. *Why: one naming form,
   guessable from the component name; cancelable requests let the host
   — the owner of the data — refuse an action the component cannot
   know is wrong.*
6. **Programmatic API.** APIs MUST return a value or a Promise. Hosts
   MUST be able to set state by property (`element.jobs = [...]`) or by
   a JSON `data-` attribute. *Why: an API that returns nothing and can
   only be driven through the DOM makes the component untestable
   without a browser.*
7. **Determinism and motion.** No random ids, no time-dependent
   rendering in tests. Under `prefers-reduced-motion` the repo
   silences ALL animation: `base.css` (lines 391-398, adjusted as that
   file grows) forces animation and transition durations to 0.01ms
   with `!important`, and `components.css` keeps exactly one
   reduced-motion block listing every animated class — a test asserts
   that, so the block stays single. Kit CSS files MUST NOT add a
   reduced-motion block; `base.css` already covers them. *Why: a
   second block would race the single asserted one, and a per-file
   guard beside one component silently leaves the next unguarded.*
   Under reduced motion a busy indicator STOPS and shows a static
   busy cue instead: `aria-busy="true"`, `data-state="running"`, and a
   visible word or percent. Determinate progress keeps updating its
   value; only the motion stops. Copy the `.cm-spinner` /
   `.cm-glyph-spin` / `.cm-progress` pattern in `components.css` (the
   spinner and progress section, around lines 2660-2760 adjusted as
   that file grows). *Why: a frozen busy indicator reads as a hang;
   the word or percent is the cue that survives, and a determinate
   value is information the user still needs while the motion is off.*
8. **Honest failure.** A failure MUST be shown as failed, with its
   reason — never as done, never silently gone. *Why: a job shown as
   done when it failed costs the user their work; a job that vanishes
   costs them their trust in the tray.*
9. **Never throw.** A component MUST NOT throw on bad host data. It
   renders `data-state='error'` or an empty state, plus a
   `console.warn` naming the component. *Why: host data crosses a
   network boundary; one malformed record must not take down the page
   that hosts twenty good ones.*
10. **Nothing private.** This repo is public, so a component and its
    docs, tests and fixtures MUST NOT contain anything private: no
    host names, IP addresses, local filesystem paths, credentials or
    tokens. *Why: a path or address in a fixture is published the
    moment the branch is pushed, and it cannot be unpublished.*
11. **Strings.** Every built-in text — labels, aria-labels, status and
    failure sentences — MUST come from a per-component `strings`
    property or a `data-strings` JSON attribute: camelCase keys,
    `{placeholder}` interpolation, English defaults, and a missing key
    falls back to the English default with a `console.warn`. Each
    component doc MUST list its keys. *Why: one source per component,
    overridable by the host without forking the markup; a missing key
    that renders blank is a control with no name (§7.2), so it falls
    back loudly instead.*

## 8. Runtime rules

- `init()` MUST stay idempotent, with a `data-cm-<name>-bound` guard
  per element (AGENTS.md rule 5). *Why: `init()` runs again on every
  `astro:page-load`; a second binding double-fires every action.*
- Listeners on `window`, `document` or a media query MUST go through
  `cmWhileConnected(owner, …)`, never a bare `addEventListener`.
  *Why: the listener must end when its element leaves the page, or a
  client-side navigation leaks one listener per visit.*
- Prefer platform elements: `<dialog>`, `[popover]`,
  `<input type=range>`, and form-associated custom elements via
  `ElementInternals` for knob/param-row. *Why: the platform gets focus
  trapping, light dismiss and form participation right; a hand-rolled
  version gets them subtly wrong where no screenshot shows it.*

## 9. Tests per component (required to integrate)

- `tests/studio/<name>.test.mjs` — node built-ins only. It MUST check:
  - the CSS has no literals and uses logical properties only;
  - a forced-colors block exists;
  - the showcase test ids follow the scheme in §7.1;
  - every event named in the doc is dispatched in the JS;
  - the doc has the Keyboard, Events, Test ids, Tokens and Strings
    sections.
- `tests/studio/verify-<name>.py` — Playwright, reads `OEM_UI_URL`. It
  MUST drive the showcase over:
  - the keyboard path and the click path for every action;
  - the `cm:*` events and their detail;
  - attribute state;
  - forced-colors emulation;
  - widths 1280 and 390;
  - both themes and all three styles.
- A harness MUST read `OEM_UI_URL` and NEVER default to a fixed host
  or port. *Why: a harness with a baked-in address measures some other
  build, or fails on a machine where that port is taken, and reports
  green either way.*
- The worker's brief supplies `OEM_UI_PY` and
  `PLAYWRIGHT_BROWSERS_PATH` (the shared Playwright environment, with
  WebKit and Chromium; the values live only in briefs, never in this
  repo — §7.10). When `OEM_UI_PY` is set, the worker MUST run its own
  harness and report the real output. The controller's verifier
  re-runs every harness before integration either way. When
  `OEM_UI_PY` is unset, the worker runs only the node test and says
  so. *Why: a harness that was written but not run must never be
  reported as run; the verifier's re-run is the gate that does not
  depend on which environment the worker happened to have.*
- Harnesses target WebKit by default, with Chromium optional. *Why:
  WebKit is the stricter engine for this kit's target (iPhone-class
  browsers); Chromium is a second opinion, not the gate.*
- Harnesses MUST NOT depend on the real clipboard: simulate paste
  with a dispatched `ClipboardEvent('paste')` carrying a
  `DataTransfer`, and copy by asserting the text the component
  offers. *Why: the real clipboard needs a permission grant and a
  focused document; in a headless run it flakes or reads empty, and
  a green from it proves nothing.*

### Verify in a clean checkout

Prerequisite: `npm ci`.

Node contract test — MUST exit 0 and print the `N passed, 0 failed`
line:

```bash
node tests/studio/<name>.test.mjs
```

Browser harness — build in the background, then serve `dist/` on a
free loopback port with `OEM_UI_URL` set; Python comes from
`OEM_UI_PY` (a venv with Playwright and WebKit):

```bash
npm run build                                        # background
node scripts/run-browser-harnesses.mjs --no-build --studio verify-<name>
```

`--studio`, which discovers `tests/studio/verify-*.py` without the
manifest, arrives with S0 lane B. Until lane B lands, serve `dist/`
yourself in the background and set `OEM_UI_URL` by hand:

```bash
python3 -m http.server --directory dist <port>       # background
OEM_UI_URL=http://127.0.0.1:<port>/ $OEM_UI_PY tests/studio/verify-<name>.py
```

- Agent limits MUST be respected: builds, tests and servers run in the
  background (`background=true`, `notify_on_complete=true`; never a
  foreground server); full suites run under
  `systemd-run --scope -q -p MemoryMax=8G -p MemorySwapMax=0 --nice=19`;
  everything stays inside the worktree. *Why: a foreground server
  blocks the session, and an unbounded suite can starve the host it
  shares.*

## 10. Showcase

- `src/pages/studio/<name>.astro` MUST use the studio page layout (S0
  provides it; until then copy the html shell pattern of
  `src/pages/testing.astro`, with `data-cm-styles="void,iris,studio"`).
  *Why: one shell keeps the guards, the load order and the style
  toggle identical on every component page.*
- Sections, in order: **Default, States, Keyboard map, Events log,
  Forced colors notes**. The events log MUST be
  `<output data-testid="<name>.events">`, which the harness reads.
  *Why: the harness asserts on the log the page itself printed, not on
  a listener it injected — the page is the evidence.*

## 11. Workflow

1. Claim BEFORE building by messaging the oem-ui controller (session
   `oem-ui-61`); only it edits `COMPONENTS.md`. *Why: the registry is
   one file; two editors fork it.*
2. If the component is already claimed, use it and send requirements
   to its owner; never fork it. *Why: two implementations of one tray
   is the exact duplication the kit exists to remove.*
3. Branch `design/studio-<name>` from the current `style/studio` head,
   in your own git worktree of the shared clone (never in the shared
   checkout itself).
4. Commit as `oemasync <21226554+oemasync@users.noreply.github.com>`,
   in small commits.
5. Push ONLY your own `design/studio-<name>` branch to origin. Never
   push `master`, `style/studio`, another component's branch or a tag;
   never force-push; never touch another branch. *Why: the repo is
   public and shared — your branch is yours, everything else is the
   controller's or another owner's.*
6. Ask the controller to integrate; it merges into `style/studio`
   after the audit and tests.
7. Apps vendor from a tag `studio-vX.Y` via
   `scripts/install.sh --styles studio` at that tag, never floating
   `master`. *Why: a floating source cannot be rebuilt; a tag can.*

## 12. Component doc template

Every `docs/studio/components/<name>.md` MUST follow this skeleton.
Copy it verbatim and fill it in; the contract test checks for the
Keyboard, Events, Test ids, Tokens and Strings sections.

````markdown
# <name>

## Purpose

One or two sentences: what it renders, for which app(s), and what it
deliberately does not do.

## Markup

The minimal HTML an integrator writes, with `.cm-<name>` classes and
test ids in place.

## Attributes/props

| Name | Type | Default | Meaning |
| ---- | ---- | ------- | ------- |

## State attributes

`data-state` values and every ARIA/data attribute the component sets,
with what each value means.

## Events

| Name | detail | Cancelable | When |
| ---- | ------ | ---------- | ---- |

## Keyboard

| Key | Action |
| --- | ------ |

## Test ids

Root, parts, and the `data-id` carried by repeated items.

## Tokens used/requested

Used: `--token` … Requested (not yet declared): `--token` …

## Strings

| Key | Default | Placeholders |
| --- | ------- | ------------ |

## Forced colors

What each state paints in system colours, and the glyph or word that
carries it besides hue.

## Agent recipe

3-6 lines: how an agent drives this component to its main outcome —
set state, act, read the attribute, hear the event.
````

A doc that cannot fill a section MUST say why in that section rather
than deleting it. *Why: a missing section is indistinguishable from a
forgotten one; a stated "none" is a decision.*
