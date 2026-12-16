<p align="center">
  <img src="public/oem-ui-logo.svg" alt="oem/ui" width="280" />
</p>

# oem/ui

> terminal, refined — a zero-dependency mono/terminal design system.

Zero dependencies, no build step required. Three CSS layers, one small
runtime, and optional Astro components you can copy in. Extracted from
[oem/log](https://log.oem.ngo).

Live: [ui.mrx.sh](https://ui.mrx.sh) · Source: [github.com/oemasync/oem-ui](https://github.com/oemasync/oem-ui)

**Dark is the default. Light is an explicit choice.**

Install in three lines:

```bash
./scripts/install.sh <your-project-dir>
# FOUC guard must be inlined in <head> before any stylesheet (AGENTS.md rule 4)
# load order: tokens → [iris.tokens, iris.font] → base → components → [iris.css]
# (the bracketed style layers load only on an opted-in page; iris wins over
# tokens.css on SELECTOR SPECIFICITY — :root[data-cm-style='iris'] beats :root —
# so only iris.css has to come after components.css. See "Styles".),
# then <script src=".../cli-mono.js">
```

Design principles:

- Monospace, dark by default, square corners, greyscale — borders do the lifting.
- Surface ladder for depth: `bg` → `panel` → raised, with a machined inset highlight.
- Dramatic type scale: display heads, wide-tracked eyebrows.
- Subtle dot-grid texture; terminal-window specimen frames `[ name ]`.
- Indexed section heads `01 ── name`; inverted hover; blinking caret on the brand.
- No new hues.

---

## States

Every async surface needs three things: what it shows before it has
data, what it shows while it loads, and what it shows when it fails. The
system owns all three so no consumer has to invent them.

```html
<!-- empty -->
<div class="cm-state">
  <span class="cm-state__mark" aria-hidden="true">&#8709;</span>
  <p class="cm-state__title">Nothing here yet</p>
  <p class="cm-state__text">One line on what would fill this.</p>
</div>

<!-- loading: a skeleton for a shape you know, a spinner for an action -->
<div class="cm-skeleton" aria-hidden="true">
  <div class="cm-skeleton__line" style="width:60%"></div>
</div>
<span class="cm-spinner" role="status" aria-label="working"></span>

<!-- failure -->
<div class="cm-alert cm-alert--err">
  <span class="cm-alert__mark" aria-hidden="true"></span>
  <div class="cm-alert__body">
    <p class="cm-alert__title">build failed</p>
    <p class="cm-alert__text">What went wrong, and what to do next.</p>
  </div>
</div>
```

Two rules the tests enforce:

- **The alert mark is empty in the markup.** CSS injects the glyph per
  variant, so a literal glyph in the span renders twice.
- **State is never carried by colour alone.** Every alert variant ships
  a distinct glyph (`●` / `▲` / `✕`), and every animation in the system
  is listed together in one `prefers-reduced-motion` block.

## Spacing

**Never write a raw `rem`/`px` spacing value.** The system owns one scale,
`--space-0` (2px) through `--space-10` (96px), and a test rejects any
other number in `base.css` or `components.css`.

- `--space-0` `0.125rem` 2px — hairline nudges, icon to label
- `--space-1` `0.25rem` 4px — tight stacks, inside a control
- `--space-2` `0.5rem` 8px — **the default gap** between related items
- `--space-3` `0.75rem` 12px — label to its value
- `--space-4` `1rem` 16px — between blocks; the workhorse
- `--space-5` `1.25rem` 20px — group separation
- `--space-6` `1.5rem` 24px — between sections
- `--space-7` `2rem` 32px — between major blocks
- `--space-8` `3rem` 48px — between page sections
- `--space-9` `4rem` 64px — above a top-of-page head
- `--space-10` `6rem` 96px — page-level breathing room

### Vertical rhythm — `.cm-stack`

A token scale on its own does not give consistency; a token says *which
number*, not *who applies it*. With nothing owning the space between
blocks, every project picked its own value — and the same 0px gap between
a heading and the content under it showed up in every one of ours.

`.cm-stack` is the thing that owns that space. Put it on the page's main
flow element and the separation between its children becomes one value:

```html
<main class="cm-stack cm-stack--section">
```

```css
.cm-stack { display: flex; flex-direction: column; gap: var(--stack-gap); }
.cm-stack > * { margin-block: 0; }  /* the stack owns it, not the children */
```

A stack OWNS its spacing, so `gap` and child margins must not both apply —
hence the margin reset. That reset sits **last** in `components.css` on
purpose: at equal specificity, order decides, and placing it earlier loses
every tie to `.cm-head`, `.cm-status` and `.cm-section`.

| class | gap | use |
| --- | --- | --- |
| `.cm-stack` | `--stack-gap` (20px) | a plain run of related blocks |
| `.cm-stack--tight` | `--stack-tight` (12px) | a dense list |
| `.cm-stack--snug` | `--space-3` 12px | one step tighter |
| `.cm-stack--section` | `--stack-section` (**24px**) | the top-level rhythm of a page |
| `.cm-stack--airy` | `--space-7` 32px | a section that wants air |
| `.cm-stack--loose` | `--space-8` 48px | page-level separation |
| `.cm-stack--flush` | `0` | children that must touch — a row list whose rows carry their own dividers |

Retune a whole site from one line:

```css
:root { --stack-section: var(--space-7); }  /* 32px everywhere */
```

**Use `--flush` where rows carry their own separators.** `cm-rows` draws
dividers between its rows; stacking it with the default gap pulls the rows
apart and leaves a stray rule hanging in the margin.

The scale is theme-independent and lives in `:root` only. `em`, `calc()`,
`var()`, `auto` and `0` are exempt: those are relative to a font size or
a computed value, not to the rhythm.

### A sticky bar needs a bounded parent

`.cm-toolbar` is `position: sticky; bottom: 0`. That is correct — a bar
that acts on a selection belongs where the thumb already is. But sticky
positions resolve against their **containing block**, so a bar with
nothing above it inside a very tall parent pins to the viewport bottom for
the whole document. On the showcase that was measured over the prose and
every section below it, at every scroll position.

Give it a bounded box and the content it acts on:

```astro
<div class="cm-stack cm-stack--tight" style="min-height: 22rem; overflow: hidden">
  <ul class="cm-rows cm-rows--inline" style="flex: 1">
    <li class="cm-row"><span class="cm-row__title">api.example.com</span></li>
    <!-- ... -->
  </ul>
  <div class="cm-toolbar">
    <span class="cm-toolbar__count">3 items selected</span>
    <button class="cm-btn cm-btn--sm">enable all</button>
  </div>
</div>
```

`tests/verify-chrome-covers.py` checks the general case: it walks the
document in 400px steps and fails if any sticky or fixed element covers
text or a control.

## Keeping a consumer in sync



Vendored files go stale silently — the site still builds, still renders,
and just quietly keeps whatever bugs the library has already fixed. Check
and fix with:

```bash
./scripts/check-design-sync.sh                                # scan every project
./scripts/check-design-sync.sh /path/to/site
./scripts/install.sh /path/to/site                            # re-install
```

`check-design-sync.sh` exits 1 on drift and names the fix command. Run it
in CI if you can; until then, run it after any change to the three CSS
layers or the runtime.

## Why this exists

A good-looking design that lives inside one project is a design you have to
re-invent every time. This is the same system, pulled apart into layers that
any project can adopt:

- swap the tokens, keep the components
- copy five files, no package manager
- works in Astro, React, Svelte, Hugo, Django, or a plain HTML file

## Install

The repo is **private** and **not published to npm**, so the two paths below
are the only ones that work today. Everything on this fleet is local, so the
installer is the default.

### Option A — the installer (recommended)

```bash
./scripts/install.sh <your-project-dir>
```

Copies the five files into `<your-project-dir>`. Idempotent — re-run it any
time to pull the current library.

**A plain run updates the layout the target already vendors.** The installer
looks for copies the project has (`tokens.css` recognised by content share,
JS recognised by content or by being ours by name) and refreshes every one of
them — `web/src/…`, `plugin/…`, a flat root copy, a renamed `runtime.js`, a
`public/` verbatim copy. It creates the default `src/` layout only when it
finds nothing to update, which is what makes the checker's bare `fix:` line
correct for every layout instead of depositing a second, unserved copy.

```bash
# for a project that serves static files from a flat dir
./scripts/install.sh <your-project-dir> --flat

# for an Astro project that must serve the runtime VERBATIM
./scripts/install.sh <your-project-dir> --public
```

`--public` exists because Astro TREATS `<script src>` as a bundler asset
reference: when the src is a variable it cannot resolve, **the tag is
dropped from `dist/` entirely** while the HTML comment above it still ships,
so the page looks wired up and has no runtime. The fix is `is:inline`, which
needs the file in `public/` to have something to serve:

```astro
---
const base = import.meta.env.BASE_URL;   // never a leading "/"
---
<script is:inline src={base + "cli-mono.js"}></script>
```

Keep that copy **generated**. Hand-maintaining it is how oem-portfolio ended
up serving a runtime 140 lines behind the library while its own
`src/js/cli-mono.js` stayed byte-identical and every drift check passed —
the copy lived on a path the checker did not know about. `install.sh
--public` produces it from the same source as `src/js`, and
`check-design-sync.sh` now compares both.

### Option B — copy the files by hand

```bash
cp -r src/styles <your-project>/src/
cp src/js/cli-mono.js <your-project>/src/js/
```

### Option C — a consumer that cannot import the library globally

Some consumers cannot take `tokens.css` and `base.css` at all, and the
reasons are structural rather than preference:

- **`base.css` carries 52 bare-element rules** (`a`, `h1`, `table`…), and
  unlayered CSS outranks every Tailwind `@layer` *regardless of specificity*.
  A bundler that inlines `@tailwind base` into your stylesheet will let the
  library's `a` rules override your own utilities.
- **`tokens.css` declares its whole scale on a bare `:root`.** Import it and
  the library palette reaches your document root — where it collides with a
  consumer's own `--accent` and `--radius`.

That is the shape of a React + Vite + Tailwind app. For those, generate a
**scoped** entry point:

```bash
# vendor first, so the generator's import path resolves
./scripts/install.sh <your-project> --flat

node scripts/make-scoped-entry.mjs \
  --out <your-project>/src/cm-prose.css \
  --components ../cli-mono/components.css
```

That emits the consumer's `@import` of its own vendored `components.css`
**first**, then the theme-independent scale and the two `[data-cm-theme]`
colour blocks copied verbatim from `tokens.css`, all re-scoped to
`[data-cm-theme]`. `components.css` is the one stylesheet that is safe to
import directly — every rule in it is `.cm-*`-scoped or a non-`cm-` class only
ever emitted as a compound under a `.cm-` parent.

Then opt the subtree in, and **the generated file must be the first
statement in your main stylesheet**:

```html
<!-- 1. the @import, above every other statement -->
@import "./cm-prose.css";

@tailwind base;      <!-- 2. your own reset, after it -->
```

```jsx
// the library's own documented scoped hook: this subtree only
<div className="cm-prose article-content" data-cm-theme="dark"
     data-cm-table-labels>
```

Two things here fail *silently*, so both are worth stating:

- **`@import` after any other statement is dropped by PostCSS** with a
  warning. The build stays green and your CSS holds none of the library.
  Measured: `grep -c 'cm-prose-table' dist/assets/*.css` returned **0**.
  A comment above the `@import` still counts as a statement.
- **The generated file must not be hand-edited.** Re-run it; `--check`
  fails when it has drifted, which is what keeps a rebrand from silently
  missing the consumer:

```bash
node scripts/make-scoped-entry.mjs --check <your-project>/src/cm-prose.css \
  --components ../cli-mono/components.css
```

#### A scoped adoption brings no PAGE SURFACE, and that is the sharpest edge

This is the one thing the scoped entry cannot give you, and getting it wrong
renders an app **black text on a white page** while every token resolves
correctly — the tokens are present, nothing is painting them.

`base.css` is where the surface lives, and a scoped adoption cannot
import it — it is the bare `body` rule that sets
`background-color: var(--bg); color: var(--ink)`, plus 51 sibling element
defaults. (An earlier version of this section credited the paint to a
`cm-theme` class. **There is no such class.** `cm-theme` is the theme
*storage key* the runtime writes to `localStorage` — a string, not a
selector — and following that line sent the reader looking for a rule that
does not exist.) The `.cm-*` component classes are padding and colour
*within* a surface; none of them paints the page. **MEASURED** in WebKit at
1280×900 on spacetime-memory's web app after adopting `.cm-header-block` and
dropping the old `bg-neutral-950 text-neutral-100` from `<body>`: `html` and
`body` both computed `rgba(0,0,0,0)`, while `--bg: #0a0a0a` resolved
correctly inside the adopted subtree.

Use `.cm-surface`, which is that paint as a class:

```jsx
<div data-cm-theme="dark" className="cm-surface">
```

It carries the same declarations `base.css` puts on `body` — background,
vignette, ink, body font — so a scoped adoption and a full one paint the
same product, and there is a contract test holding the two in agreement.
It resolves only tokens the scoped entry already emits (`--bg`, `--ink`,
`--vignette`, `--font-body`, `--text`). Put it on the element that carries
`data-cm-theme`, so the paint and the tokens cannot drift apart.

**MEASURED** in WebKit on the showcase, both themes: with `.cm-surface` the
dark island computes `#e8e8e8` ink on `#0a0a0a` (**16.16:1**), the light
island `#111` on `#fafafa` (**18.09:1**). With the class stripped from the
same element in the live page, the island computes
`background-color: rgba(0, 0, 0, 0)` and the same `#e8e8e8` ink falls
through to the page behind it — **1.23:1** on a browser-white page. The
class is load-bearing, not decorative.

Use `.cm-surface--flat` if your app already paints its own fixed chrome, so
the library does not composite a second vignette over it.

#### `.cm-prose` renders identically on a scoped adoption (it did not before)

`.cm-prose` declares only `color` and `font-size` in `components.css`. Every
typographic declaration a reader actually sees — the heading ramp, the `p`
rhythm, `code`/`pre` fill and `pre > code`'s `display: block`, the blockquote,
the table's `border-collapse` and cell padding — lived in `base.css` as a
bare-element rule, which a scoped adoption cannot import.

**MEASURED**, the same classless prose fixture rendered both ways in WebKit at
390px and 1280px: **786 deltas across 38 properties**. `pre > code` lost
`display: block`, so six lines of code collapsed into a single paragraph; `td`
padding went `0.6em` → `0`; `blockquote`’s background went `--bg-2` →
transparent; and 74 of 76 elements read `font-family: -webkit-standard`
instead of the mono stack. That is not a degraded render of our design system,
it is a different one.

The generator now also emits those rules, extracted from `base.css` at build
time (the banners `/* ============ prose typography …` and
`/* ============ form controls …` are the block's boundaries, so the rules are
never retyped and cannot drift). The mirror renders **identically** — the same
fingerprint now reports **zero deltas** at both widths.

Three things worth knowing if you maintain the block:

- **`:where()` is doing real work.** `:where([data-cm-theme]) h2` contributes
  nothing to specificity, so it is still (0,0,1) — exactly what bare `h2` was.
  That is what makes the full install a pixel-level no-op. But `:where()`
  zeroes its **entire** argument, not just what it wraps, so
  `:where([data-cm-theme])` alone is **(0,0,0)** and loses to the theme block,
  and `pre > :where(code)` drops (0,0,2) to (0,0,1) and loses its own size.
  Both shapes were measured wrong before they were right.
- **It covers prose, not the page.** `body`, `main`, the scrollbar and the
  form controls are deliberately out — a scoped consumer owns its own page
  chrome. Use `.cm-surface` for the paint.
- **It is engine-verified, not just asserted.** `tests/verify-scoped-prose.py`
  renders the fixture both ways in WebKit and diffs 61 properties per element;
  a nonzero delta fails. `tests/mutate-scoped-prose.mjs` proves each contract
  check can actually fail.

#### A SPA no longer needs to call `init()` by hand

The runtime used to require it, and the README said so. As of the
`DOMContentLoaded` re-run fix it arms a bounded `MutationObserver` itself: a
document that already has library markup arms nothing, and the observer
disconnects once `init` has bound, so a static page pays no cost and a SPA
gets bound on its own commit. `cliMono.init(document)` is still safe to call
— `init()` is idempotent, every binder guards on a dataset flag — it is just
no longer required.

**MEASURED** in WebKit at 390×844, before and after: the burger went from
**0×0 and unclickable** to **44×44**, and the drawer from not opening to
781px tall with all 6 links on 6 distinct rows.

### Not available yet

- `curl https://raw.githubusercontent.com/...` returns **404** — a private
  repo is not readable anonymously. The README used to document this; it was
  wrong and the install silently produced nothing.
- `npm i oem-ui` returns **404** — never published. Publishing would also
  make the repo public, which is a deliberate choice, not an oversight.

Both become live the day this repo goes public, with no code change.

### Wire it up

```html
<html data-cm-theme-key="my-site-theme">
<head>
  <!-- 1. FOUC guard FIRST, inline, before any stylesheet.
          Without it a light-theme user sees a black flash.

          Read the key from <html> instead of typing it here. The guard
          runs BEFORE the runtime bundle exists, so it cannot ask the
          runtime which keys to use -- and a hand-typed list drifts the
          moment a project renames its key. Reading the same attribute
          the runtime reads makes that impossible. -->
  <script>
    (function () {
      try {
        var d = document.documentElement;
        var g = function (a) { try { return d.getAttribute(a); } catch (e) { return null; } };
        var k = (g('data-cm-theme-key') || 'cm-theme').split(',')
          .concat((g('data-cm-theme-legacy') || '').split(','));
        for (var i = 0; i < k.length; i++) {
          var s = localStorage.getItem(k[i].trim());
          if (s === 'light' || s === 'dark') {
            if (s === 'light') d.setAttribute('data-theme', 'light');
            return;
          }
        }
      } catch (e) {}
    })();
  </script>
  <link rel="stylesheet" href="/styles/tokens.css" />
  <link rel="stylesheet" href="/styles/base.css" />
  <link rel="stylesheet" href="/components.css" />
</head>
<body>
  <!-- ... -->
  <script src="/js/cli-mono.js"></script>  <!-- 2. runtime LAST -->
</body>
```

**Two rules the guard lives or dies by**, both of which have bitten a real
oem project:

- **It must be in `<head>`, in the component that owns `<head>`.** dev-blog's
  guard sat in `Header.astro`, which renders inside `<body>` — so it ran
  *after* the stylesheets had painted and the flash still happened. The
  guard is the only theme code that runs before the runtime exists, and it
  is useless anywhere else.
- **It must read `<html>`, not a literal.** A project that renamed its
  storage key declares `data-cm-theme-key` plus
  `data-cm-theme-legacy="old-key"`. A guard with one hardcoded key cannot
  see a theme saved under the old one, and that returning visitor is the
  exact person the guard exists to protect.

`<Head>` emits the same attribute-driven guard, so an Astro consumer does
not hand-write it.

### The guard is a FILE, because <head> cannot use the runtime

`cli-mono.js` exposes `themeInitScript()`, but you cannot use it to build
the guard: the guard runs *before* the runtime bundle exists, so anything
it read from the module would be empty at that moment. That is the
original bug — a guard that bakes its key list in at build time cannot see
a legacy value — and it is why every project that owned its own `<head>`
kept re-implementing the guard by hand.

So the guard ships as its own file, `cli-mono-theme-guard.js`, which
`install.sh` copies and `check-design-sync.sh` compares. One copy, so a
fix reaches every consumer.

**Astro consumer with its own `<head>`:**

```astro
---
import themeGuard from '../js/cli-mono-theme-guard.js?raw';
---
<head>
  <script is:inline set:html={themeGuard} />   <!-- before <meta charset> -->
```

**Plain HTML (`--flat` install):** reference it with a plain script tag
*before* every stylesheet. A blocking external script only beats the
stylesheet if it is placed first.

> **Do not put a script-closing tag or an HTML comment opener anywhere in
> that file, including in a comment.** It is inlined into `<head>`, and the
> HTML parser ends a script element at the first closing tag it sees
> *whether or not it is inside a JavaScript comment*. The first version of
> this file documented its own usage by writing the tag literally: the
> build went green, all contract tests went green, and every visitor got a
> page with **no guard at all**, because the parser cut the file at the
> comment. The suite now asserts on the built page, and
> `tests/verify-guard-webkit.py` seeds a legacy-key theme and measures the
> paint.

> **Astro gotcha:** import the runtime with a real `<script src="...">` tag at
> the bottom of `<body>`. A frontmatter `import '../js/cli-mono.js'` gets
> tree-shaken out of the bundle and the library silently does nothing. This
> cost an hour once; the test suite now guards the bundle, not just the source.

## Layers

| File | What it owns | When it changes |
|---|---|---|
| `tokens.css` | every color, size, motion value, both themes | rebrand |
| `base.css` | element defaults, prose rhythm, scrollbar, a11y | rarely |
| `components.css` | `.cm-*` component classes | adding components |
| `cli-mono.js` | theme, sticky header, scroll-spy, copy, year | rarely |
| `cli-mono-theme-guard.js` | the flash-of-wrong-theme guard, inlined into `<head>` | rarely |

Load in that order. Each layer assumes the one above it.

### Element defaults, not classes

Some things are **elements**, not components, so they are declared in
`base.css` and a bare tag with no class on it is already correct:

| element | what it gets | why not a class |
|---|---|---|
| `<input>`, `<textarea>`, `<select>` | mono field on a panel, 44px, 16px type | 59 files across the fleet use a text field and none of them had a class to put on it |
| `<strong>`, `<b>` | `--ink` at weight 700 | the browser default carries no colour step at all, so against `--ink-dim` prose there is nothing but weight to read — and every consumer re-declared it |
| `<label>` | the tap target for a drawn checkbox | the mark is ~17px; the row is the 44px target |

If a bare tag is already right, adding a class to get it right is the bug.
Classes are for the **arrangement around** an element, which is the actual
design decision.

## Components

### Buttons

```html
<a class="cm-btn">Default</a>
<a class="cm-btn cm-btn--primary">Primary</a>
<a class="cm-btn cm-btn--ghost">Ghost</a>
<a class="cm-btn cm-btn--outline">Outline</a>
<a class="cm-btn cm-btn--sm">Small</a>
<a class="cm-btn cm-btn--block">Block</a>
<div class="cm-btn-group">…</div>
```

Square corners, 1px borders, 0.12s transitions. The border carries the
weight, not a fill. Ghost is text-only and underlines on hover so it still
reads as a control.
`cm-btn--outline` is shadcn's outline variant: the border *is* the body,
and hover fills it with ink and inverts the text. The base button is
already transparent on a hairline, so the variant only owns that
inversion — class-name parity with shadcn markup, not a second button.


### List rows

The workhorse. One row shape for notes, docs, jobs, or anything enumerated.

```html
<ul class="cm-rows cm-rows--inline">
  <li>
    <a href="/note/1" class="cm-row">
      <span class="cm-row__idx">03</span>
      <div class="cm-row__body">
        <span class="cm-row__title">The title, never truncated</span>
        <span class="cm-row__desc">The description, which truncates</span>
      </div>
      <span class="cm-row__meta"><time datetime="2025-09-26">Sep 25, 2025</time></span>
      <span class="cm-row__sym" aria-hidden="true">▸</span>
    </a>
  </li>
</ul>
```

Add `.cm-rows--stacked` for the tall variant (title over description over
date), used on index pages.

Add `.cm-rows--inline` for the compact variant, where the title and the
excerpt are FIXED columns so every excerpt starts at the same offset
instead of wherever the previous title happened to end. The two measures
are tokens — `--measure-title` and `--measure-narrow` — so retuning the
column is a token change, not a search for a `ch` literal.

Both columns have to be readable at once, and there are two widths where
they are not: at **844px and below** there is no rail and the row body
runs out, and in the **1000-1055px rail band** `--rail-w` takes 232px out
of the content column. Below either edge the excerpt is *hidden*, not
squeezed. That distinction is the whole point: a fixed basis with
`flex-shrink: 0` means the excerpt is the only child that can absorb a
deficit, so it collapses to a 5px sliver — present, non-zero, and
unreadable, which reads as "fine" to any check that only asks whether the
column collapsed.

**The truncation rule:** the title is the primary label and never
ellipsizes — it pushes the description instead. Only pathologically long
titles (over 70% of the row) truncate. Do not "fix" this by truncating the
title; a reader scanning for a title must never lose it. This is also why
the inline title keeps `flex-shrink: 0`: it carries `overflow: hidden`,
which zeroes its automatic minimum, so any shrink factor lets it
ellipsize.

### Page head

```html
<header class="cm-head">
  <p class="cm-kicker">all notes</p>
  <h1>Index</h1>
  <p class="cm-head__sub">12 notes · newest first</p>
</header>
```

`--head-top` and `--head-h1` are the single source for the top-of-page start,
so every route begins its content at the same y. This is deliberate: the
thing that most reliably makes a site feel unpolished is content that jumps
between pages.

### Breadcrumb

The trail above a detail page. It is here because two consumers each
hand-rolled one and got it wrong in three measurable ways.

```html
<nav class="cm-crumbs" aria-label="Breadcrumb">
  <a class="cm-crumbs__link" href="/">plugins<span class="cm-crumbs__sep" aria-hidden="true">&rsaquo;</span></a>
  <a class="cm-crumbs__link" href="/?q=terminal">terminal<span class="cm-crumbs__sep" aria-hidden="true">&rsaquo;</span></a>
  <span class="cm-crumbs__here" aria-current="page">cli-mono</span>
</nav>
```

- **Every crumb is a `--tap` target.** Measured at 393x852 in WebKit on a
  coarse pointer: 44.00px. The hand-rolled version this replaces was bare
  text at `0.78rem`, i.e. 12.48px — a 31.5px shortfall on the first row a
  thumb touches.
- **The separator goes INSIDE its link.** It is its own flex child when it
  is a sibling, so `flex-wrap` can strand a lone `›` at a line start. As a
  child of the link, link+separator cannot be broken apart.
- **`aria-hidden="true"` on the separator is required, and a `::after`
  would NOT work.** Measured over CDP with `Accessibility.getFullAXTree`:
  a `::after` separator makes the link's accessible name `store›` — it is
  *spoken*, because generated content is part of name-from-content. The
  `aria-hidden` element reads `store`. Compare the shapes with
  `tests/measure-crumb-separator-ax.py`.
- **The current crumb is `aria-current="page"`**, the same attribute
  `.cm-header__link` uses. It is a `<span>`, never an `<a>`: the one crumb
  on the page that goes nowhere should not be a link.
- The trail **wraps, never scrolls** — a deep trail overflows a phone
  column, and the first crumb is the guaranteed way out.

### Forms

Controls are **element defaults**, not classes. A bare `<input>` is already
on-brand; you only add classes for the layout around it.

```html
<div class="cm-field">
  <label class="cm-field__label" for="url">url <span class="cm-field__req">*</span></label>
  <input id="url" type="url" placeholder="https://" aria-invalid="true" aria-describedby="url-err">
  <p class="cm-field__error" id="url-err">! must include the scheme.</p>
</div>

<div class="cm-field-row">…</div>          <!-- two columns, stacks on a phone -->
<form class="cm-form">
  <div class="cm-form__actions">…</div>    <!-- right-aligned, stacks below 520px -->
</form>
```

- Text is **16px minimum** so iOS does not zoom the viewport on focus. The
  mobile floor is 12px; forms deliberately sit above it.
- `aria-invalid="true"` gives a 2px border instead of 1px. The palette is
  greyscale, so the state is carried by weight, not hue — the only cue a
  colourblind reader would otherwise miss.
- `.cm-field__help` is the neutral hint; `.cm-field__error` is the failure
  message. Keep the `!` prefix so the state does not rely on colour alone.
- Checkboxes and radios are drawn in CSS; `select` has a CSS arrow, because
  the platform one disappears against a dark surface.
- `.cm-select` is that arrow **as a class**, and a **scoped** adoption needs
  it: a `make-scoped-entry.mjs` consumer gets `components.css` and cannot
  import `base.css` at all, so an element default never reaches it. Use
  `.cm-select--multi` on a list box — it drops the chevron (a `multiple`
  select opens no popup, so the arrow is a control that does nothing) and
  scrolls its own overflow.

```html
<select class="cm-select">…</select>
<select class="cm-select cm-select--multi" multiple size="4">…</select>
```

> **The arrow is a `background-image`, and a `background` SHORTHAND resets
> it.** This is not hypothetical: the library itself shipped
> `background: var(--bg-2)` on the shared field block for months, which
> silently reset the arrow to `none`, and the arrow rule was a bare `select`
> at (0,0,1) against the block's (0,1,1) — so source order could never have
> saved it. *MEASURED in WebKit at 390x844 and 1280x900, before the fix:
> `appearance: none` with `background-image: none`* — a control with no
> affordance in every consumer. If you restyle a select, use
> `background-color`, never the shorthand.

> **Specificity trap.** The base rule is
> `input:not([type=checkbox]):not([type=radio]):not([type=range])`, and
> `:not()` counts its argument — that is (0,3,1). A plain
> `input[aria-invalid='true']` is (0,1,1) and **loses silently**. Match the
> base selector when you add a state; a test asserts the counts.

### Range slider — `input.cm-slider`

```html
<label class="cm-field__label" for="f-vol">retention days <output for="f-vol">30</output></label>
<input id="f-vol" class="cm-slider" type="range" min="1" max="90" value="30" />
```

A native `input[type=range]` wearing house chrome — native keyboard, native
drag, native form value, no reimplementation. The rail is **framed** for the
same reason the progress track is: a bare `--bg-3` rail measures about 1.04:1
against its own panel. The fill reads `--cm-slider`, which the runtime mirrors
from `.value` at boot and on every `input` event, and it writes the value back
into a sibling `<output>` if the field has one. Without JS the slider still
works and simply shows an empty rail — the honest degradation rather than a
fill that lies about the value. The thumb is a square: every corner here is
sharp on purpose.

### Switch — `.cm-switch`

"This whole behaviour is on or off", as distinct from `cm-check` ("include
this row"). The control is a real `<input type="checkbox">`, transparent and
on top of the drawn track: it is the tap target, the focus target and the
form value. The knob's position carries the state, not its colour.

**A switch needs a name, and the label element alone does not give it one.**
`<label class="cm-switch">` wraps only the input and the drawn track, so a
switch whose words sit elsewhere in the row (the usual settings-row layout)
is an unnamed checkbox: axe reports it as `label` (critical), and a screen
reader says "switch, on" with nothing to say what is on. Point the input at
the visible words with `aria-labelledby`, and at the note with
`aria-describedby`:

```html
<div class="cm-row" style="justify-content:space-between">
  <div class="cm-row__title">
    <span id="sw-ws-name">WebSocket upgrade</span>
    <div class="cm-row__meta" id="sw-ws-note">rewrite the Host header</div>
  </div>
  <label class="cm-switch">
    <input type="checkbox" role="switch" checked
           aria-labelledby="sw-ws-name" aria-describedby="sw-ws-note" />
    <span class="cm-switch__track"><span class="cm-switch__knob"></span></span>
  </label>
</div>
```

When the words can live inside the label, put them there instead
(`<label class="cm-switch"><input …/> … WebSocket upgrade</label>`) and the
label names the input on its own. `role="switch"` is optional and allowed on
a checkbox; it makes assistive tech say "on/off" rather than
"checked/unchecked".

### Tabs, dialogs, toasts, dropdowns, tooltips

Five surfaces that sit **on top of** the page. Four of them are native
elements doing native things. There is no dependency and no framework
requirement; the only script is a roving-tabindex handler, and the
runtime is already loaded.

**`.cm-tabs`** — an ARIA-correct tablist. The whole relationship is
markup (`role` + `aria-controls` / `aria-labelledby`); the runtime owns
the one part CSS cannot express, which is the keyboard contract.

```html
<div class="cm-tabs">
  <div class="cm-tabs__list" role="tablist" aria-label="layer ownership">
    <button class="cm-tabs__tab" role="tab" id="t1"
            aria-selected="true"  aria-controls="p1">tokens</button>
    <button class="cm-tabs__tab" role="tab" id="t2"
            aria-selected="false" aria-controls="p2">base</button>
  </div>
  <div class="cm-tabs__panel" role="tabpanel" id="p1"
       aria-labelledby="t1" tabindex="0">…</div>
  <div class="cm-tabs__panel" role="tabpanel" id="p2"
       aria-labelledby="t2" tabindex="0" hidden>…</div>
</div>
```

- Arrow keys move, wrap, and select; `Home` / `End` jump to the ends.
- **One** tab is in the tab order at a time (roving `tabindex`), which is
  the WAI-ARIA pattern. Without it `Tab` walks the entire row.
- The runtime normalises the markup on bind: if two tabs claim
  `aria-selected="true"`, the first wins. A mismatch is a silent ARIA
  lie, and this way the component cannot ship one.
- A panel gets `tabindex="0"` so a keyboard user can scroll it.

**`.cm-dialog`** — a real `<dialog>`, opened with `showModal()`. The
focus trap, `Escape`, the top layer and the inertness of the page behind
are the browser's job; a hand-rolled modal gets every one of them
subtly wrong. Any `<form method="dialog">` inside closes it. A button
that is **not** inside such a form — which is every button in
`.cm-dialog__foot`, since the foot is a sibling of the head — closes the
dialog with `data-cm-close`.

```html
<button class="cm-btn" data-cm-open="confirm">open</button>

<dialog class="cm-dialog" id="confirm" aria-labelledby="confirm-title">
  <form method="dialog" class="cm-dialog__head">
    <h3 class="cm-dialog__title" id="confirm-title">Close the build?</h3>
    <button class="cm-toast__close" aria-label="Close" value="close">&times;</button>
  </form>
  <div class="cm-dialog__body"><p>…</p></div>
  <div class="cm-dialog__foot">
    <button class="cm-btn" value="cancel" data-cm-close>cancel</button>
    <button class="cm-btn cm-btn--primary" value="confirm" data-cm-close>confirm</button>
  </div>
</dialog>
```

- **A bare `<button>` closes nothing.** Outside a `method="dialog"` form
  it submits nothing and does nothing, silently, on every platform — and
  a phone has no `Escape`, so an undismissable modal then blocks every
  control behind it. `data-cm-close` is the attribute for that button;
  it takes the closest enclosing `<dialog>`, or a dialog id
  (`data-cm-close="other"`) when the trigger sits outside. Its `value`
  becomes `dialog.returnValue`, so the answer reads the same as it would
  from the form path. This is the same idiom as the toast's
  `data-cm-toast-close`.
- `::backdrop` paints `--scrim`, which is a **token with a different
  value per theme**. The same alpha over near-black and over near-white
  does not dim the page by the same amount, so one literal is wrong in
  one theme by construction.
- Do not use `role="dialog"` on a `<div>`. A test rejects it.
- Give it `aria-labelledby`; an unnamed dialog is announced as "dialog"
  and nothing else.
- `.cm-dialog` declares `margin: auto` on purpose: a consumer's
  `* { margin: 0 }` reset would otherwise pin the dialog to the corner.
- **The head and the foot are sticky to the dialog's own edges.** The
  dialog IS the scrollport (`max-height` + `overflow: auto`), so a long
  body scrolls between a title that stays and the actions that stay
  reachable - shadcn's sticky-header / sticky-footer behaviour with no
  consumer CSS. The head paints `--bg-2` because a sticky box over
  scrolled content with no background is a title floating over body
  text.

**`.cm-toast`** — a transient alert. Same border weights, same glyphs,
same `--ok` / `--warn` / `--err` words as `.cm-alert`, because a second
prettier alert component is how one system quietly becomes two. Two
states complete the vocabulary: **`info`** (a quiet `ℹ`, same grey as a
warning) and **`loading`** (a spinning `↻` - the one mark that moves -
plus `aria-busy`). Both draw their mark in CSS with the mark span left
EMPTY; a literal glyph beside an injected one renders twice. Mount one
into a live region:

```html
<div class="cm-toast-region" data-cm-toasts role="status" aria-live="polite"></div>
```

```js
const el = document.createElement('div');
el.className = 'cm-toast cm-toast--ok';
el.setAttribute('data-cm-toast', '');
el.textContent = 'saved';
cliMono.toast(el);          // mounts + schedules retirement
cliMono.dismissToast(el);   // immediate, idempotent

// or hand the library the message and the severity:
cliMono.toast('row deleted', 'info', {
  duration: 4000,                                   // per-toast lifetime
  action: { label: 'undo', onClick: () => restore() } // far edge, retires the toast
});
cliMono.toast('working\u2026', 'loading', { sticky: true }); // no timer - the work owns it

// ONE toast through an async job, not three racing:
cliMono.toast.promise(sync(), {
  loading: 'syncing the fleet\u2026',
  success: 'fleet in sync',
  error:   'sync refused',
});
```

- **Retires itself after 6s.** "Transient" is the contract, so somebody
  has to honour it; the close control is `data-cm-toast-close`.
  `duration` overrides the six seconds (`> 0`); `{ sticky: true }` is
  the explicit opt-in to no timer at all - a loading toast's lifetime
  belongs to the work it announces. `toast.promise` uses exactly that,
  then swaps the SAME node to `--ok` / `--err` on settlement, drops
  `aria-busy`, and hands it back to the normal retirement.
- **The action speaks `cm:action`.** The button dispatches the event
  while the node is still in the document, runs the callback you
  passed, then retires the toast - so a callback that fires its own
  toast never loses the announcement. Hand-written specimens must carry
  `data-cm-toast` (like every other authored toast) or `init()` never
  binds their close/action controls and they look live while doing
  nothing.
- The region is `pointer-events: none` and each toast is `auto`: a stack
  must never eat a click on the page behind it.
- **Do not put `role="alert"` on the toast.** The region already
  announces the insertion; an alert inside a live region is announced
  twice. The region owns the announcement.

**`.cm-dropdown`** — the native Popover API, so the runtime has nothing
to do with it. `popovertarget` on the trigger, `popover` on the panel,
which buys light-dismiss, `Escape` and focus return for free.

```html
<div class="cm-dropdown">
  <button class="cm-btn" popovertarget="menu1" aria-haspopup="menu">actions</button>
  <div class="cm-dropdown__menu" id="menu1" popover role="menu" aria-label="row actions">
    <button class="cm-dropdown__item" role="menuitem">rename</button>
    <hr class="cm-dropdown__sep" />
    <button class="cm-dropdown__item" role="menuitem" aria-disabled="true">delete</button>
  </div>
</div>
```

- Every item is a real `<button>` with `role="menuitem"`; a disabled
  item is `aria-disabled`, not just dimmed.
- `.cm-dropdown__menu:not(:popover-open) { display: none }` is not
  redundant. The UA sheet hides a closed popover, but any author
  `display` outranks it — without this rule a consumer's reset leaves a
  menu on screen that the author closed.

**`.cm-popover__emoji`** — the chooser half of a reaction picker, sized
to live inside the existing `.cm-popover` so the trigger supplies the
frame, light dismiss, `Escape` and focus return.

```html
<div class="cm-popover" id="pop-emoji" popover role="dialog" aria-labelledby="pop-emoji-title">
  <p class="cm-popover__title" id="pop-emoji-title">pick a reaction</p>
  <ul class="cm-popover__emoji">
    <li class="cm-popover__emoji-item">
      <button type="button" class="cm-popover__emoji-btn" aria-pressed="false" aria-label="thumbs up">👍</button>
    </li>
  </ul>
</div>
```

- A grid of square cells, not a list. The whole affordance is "pick one
  of these", so the cells must be equal and equidistant. Measured in
  WebKit at 390px: full-width rows forced a sideways scroll to reach the
  last one; a `repeat(auto-fill, minmax(--tap, 1fr))` grid wraps inside
  the popover's own `max-width`.
- The cell is `--tap`, so it is a real touch target at any root size with
  no coarse-pointer override, and the glyph is `calc(--tap * 0.55)` so it
  cannot overflow its cell.
- Every cell is a real `<button>` with an `aria-label`: a grid of `div`s
  would read as an image and take no keyboard focus. `aria-pressed` marks
  the key the reader has already chosen and carries the filled state, so
  the selection survives the popover closing.

**`.cm-tooltip`** — a real element, revealed by `:hover` and
`:focus-within`. No JavaScript at all.

```html
<span class="cm-tooltip">
  <button class="cm-btn" aria-describedby="tip1">hover or focus me</button>
  <span class="cm-tooltip__tip" id="tip1" role="tooltip">…</span>
</span>
```

- **A real element, not a `::after`.** `aria-describedby` must resolve
  to something in the accessibility tree, and generated content is not
  there — a `::after` tooltip is invisible to a screen reader no matter
  how good the text is.
- The trigger must be focusable, or `:focus-within` never fires and the
  tip is mouse-only.
- A hidden tip is `visibility: hidden` **and** `pointer-events: none`.
  Transparent-only leaves it swallowing clicks and still reachable by AT.
- Use `--end` when the trigger sits against the right edge; that is an
  edge case you name, not one the reader discovers.

### Stat tiles and timeline

A metric is not a key/value row and a work history is not a link list, so
both got their own component. Both are pure CSS: no runtime, no script.

**`.cm-stats`** is the grid, **`.cm-stat`** the tile. The column count is
`auto-fit` because the tile count is data — a fixed `repeat(3, …)` strands
a half-row at four tiles and an empty column at two.

```html
<ul class="cm-stats">
  <li class="cm-stat">
    <span class="cm-stat__val">5,000+</span>
    <span class="cm-stat__label">users and devices</span>
    <span class="cm-stat__note">global estate</span>
  </li>
</ul>
```

| Class | Role |
|---|---|
| `.cm-stats` | the list / grid container |
| `.cm-stat` | one tile; `height:100%` so a row matches |
| `.cm-stat__val` | the figure. 1.35rem, **capped below the section h2** so a tile is never the loudest thing in its own section |
| `.cm-stat__label` | what the number counts |
| `.cm-stat__note` | optional qualifier. The thing that makes the number honest |

**`.cm-timeline`** is a dated record with a rail. The rail and the dot are
drawn on the **item**, never on the list, so the line stops at the last
record through `:last-child` alone — no script, and no JS pass to trim it
when the data changes.

```html
<ul class="cm-timeline">
  <li class="cm-timeline__item cm-timeline__item--now">
    <span class="cm-timeline__period">Feb 2022 – present</span>
    <span class="cm-timeline__role">L2 Tech Analyst</span>
    <span class="cm-timeline__org">Richemont</span>
    <span class="cm-timeline__meta">Coral Gables, FL</span>
    <div class="cm-timeline__body">…</div>
  </li>
</ul>
```

| Class | Role |
|---|---|
| `.cm-timeline` | the list; draws nothing itself |
| `.cm-timeline__item` | one record. Owns `position:relative`, the rail and the dot |
| `.cm-timeline__item--now` | the record you are in now. **Fills** the dot with `--ink`, because the palette is greyscale and a second hue would be the only colour on the page |
| `.cm-timeline__period` | when, set in the `cm-term` uppercase micro-label style |
| `.cm-timeline__role` | the heading: the role, title or record name |
| `.cm-timeline__org` | the organisation, project or owner |
| `.cm-timeline__meta` | a sub-line for location or record type. Allowed to wrap |
| `.cm-timeline__body` | optional prose. Includes a rule that stops a wrapped line snapping back under the rail |

The dot is a square, for the same reason the checkbox is: a drawn mark
reads as drawn, and it is centred on the rail by a negative half-width so
the two can never drift apart.

### The drop target — `.cm-dropzone`

The surface you drop a file **onto**. It is a different thing from
`.cm-attach`, which is a file that has already been chosen: the attach
card is the result, the dropzone is the question.

A file target is a state machine, not a box, so the library owns all of
it: idle, over, picked, busy, err.

```html
<div class="cm-dropzone" role="button" tabindex="0">
  <span class="cm-dropzone__mark" aria-hidden="true">&#8595;</span>
  <p class="cm-dropzone__title">Drop a ROM to start</p>
  <p class="cm-dropzone__text">or press Enter to pick a file</p>
  <ul class="cm-dropzone__platforms">
    <li class="cm-chip">N64</li><li class="cm-chip">PSX</li>
  </ul>
  <p class="cm-dropzone__note">Read locally. Nothing is uploaded.</p>
</div>
```

Three decisions, each one a thing a naive version gets wrong:

- **The frame is dashed at rest and solid while a drag is over it.** That
  is the entire affordance. A solid box reads as a container you cannot
  drop into, so the resting state has to look *unfinished* and the over
  state has to look *ready*. `.cm-dropzone--over` (or `data-over="true"`)
  is the solid one.
- **Every state keeps the frame.** `picked`, `busy` and `err` change the
  mark and the copy, never the box, so the page does not jump under the
  pointer when a drop starts or fails.
- **The error edge is ink, not a hue.** `.cm-dropzone--err` takes
  `border-color: var(--ink)` and the mark carries a glyph, because this
  system carries severity by shape and weight, and greyscale print has
  to read it too.

It is a **control**, not a `div`: a keyboard user cannot drag, so the zone
takes focus (`tabindex="0"`, `role="button"`) and the consumer answers
Enter and Space. The library styles the focus ring; the consumer owns the
key handling.

**Give the zone no `aria-label`, and no `aria-labelledby` either.** A
`role="button"` takes its name from its content, so the name is the words on
screen: the title, the line under it, the platforms, the note. A separate
`aria-label` ("Import a ROM") replaced them ("Drop a ROM to start"), so a
voice-control user who says what they see hits nothing (axe:
`label-content-name-mismatch`, WCAG 2.5.3). Pointing `aria-labelledby` at the
title alone fails the same rule, MEASURED with axe-core in WebKit: the
visible text of the zone is all of its text, and a name that is only the
title does not contain it. Named by its content, the zone also follows its
state: a picked zone announces the file name, a failed one the error.

MEASURED in WebKit (Safari 26.6) at 320 / 375 / 390 / 402 / 768 / 1280:
the zone is 240–820px wide and 262–345px tall at every width, the
document never scrolls sideways, and `--over` computes a different frame
from the resting state. `tests/measure-dropzone-webkit.py` asserts all of
that, so a change to the geometry fails a check instead of shipping.

`.cm-mono` is the small sibling of this work: an address or a symbol set
in running text wants the mono face and **nothing else**. The code span
(`.cm-inline-code`) draws a box, which is right for a real code sample
and wrong for a bare address — a box reads as something you can click.

```html
<span class="cm-mono">192.168.1.104:8080</span>
```

### Cards and meters

A card is a unit of content with a title, so it needs more room than a
`.cm-kv` row and less ceremony than a whole page. `.cm-meter` is a number
that happens to be drawn.

**`.cm-cards`** is the grid, **`.cm-card`** one card. Pure CSS, no runtime.

```html
<ul class="cm-cards">
  <li class="cm-card cm-card--accent">
    <div class="cm-card__head">
      <h3 class="cm-card__title">A+ 220-1101</h3>
      <p class="cm-card__sub">taken 2022 · lapsed 2025</p>
    </div>
    <div class="cm-card__body">
      <p class="cm-card__text">What the exam asked, in prose.</p>
      <div class="cm-meters">
        <div class="cm-meter">
          <div class="cm-meter__top">
            <span class="cm-meter__label">Networking</span>
            <span class="cm-meter__val">23%</span>
          </div>
          <div class="cm-meter__track" aria-hidden="true">
            <span class="cm-meter__fill" style="--cm-meter-fill: 23%"></span>
          </div>
        </div>
      </div>
    </div>
    <div class="cm-card__foot">
      <a class="cm-card__link" href="…">exam objectives →</a>
    </div>
  </li>
</ul>
```

| Class | Role |
|---|---|
| `.cm-cards` | the grid. `auto-fit` + a `min()` floor, so any card count works and a long title cannot force overflow |
| `.cm-card` | one card. Owns `position:relative`, `height:100%` so a row matches, and `overflow:hidden` so `--accent` cannot escape the radius |
| `.cm-card--accent` | a 2px rule down the left edge. Marks the one card to read first — a **border**, not a hue, because the palette is greyscale |
| `.cm-card__head` | title block, separated by a `--line-soft` rule |
| `.cm-card__title` | the subject. An `<h3>` so a page of cards has a real outline |
| `.cm-card__sub` | optional second line: issuer, period, status |
| `.cm-card__body` | the content. `flex:1 1 auto` so a footer sits at the card bottom |
| `.cm-card__text` | optional prose paragraph |
| `.cm-card__foot` | optional action row on `--bg-2`. Pairs with the whole-card link |
| `.cm-card__link` | a link whose `::after` stretches to the whole card. On the **anchor**, not the card, so text stays selectable |

A whole card that is one link needs the `::after` stretch, or the target
is ~20px of footer text. The stretch lives on the anchor because an
overlay pseudo-element on the card itself would sit on top of the text.

**`.cm-meter`** is a labelled proportion bar. The Astro component takes
`pct` and throws at build time on anything outside `0-100`, so a bad
weighting fails the build instead of shipping a bar that quietly lies.

| Class | Role |
|---|---|
| `.cm-meters` | the stack of meters |
| `.cm-meter` | one meter |
| `.cm-meter__top` | label and value on one baseline, `space-between` |
| `.cm-meter__label` | what the proportion measures |
| `.cm-meter__val` | the number, as **text**, `tabular-nums` |
| `.cm-meter__track` | the empty bar. `aria-hidden`, because the value is already text beside it |
| `.cm-meter__fill` | the filled part. Width is `var(--cm-meter-fill, 0%)` — the caller sets it from the same number it printed |
| `.cm-meter--accent` | the dominant value, in `--accent` |
| `.cm-meter--faint` | the least interesting value, in `--line` |

The bar is a picture of a number, so the number has to exist as text and
the picture has to come from it. A `--cm-meter-fill` set independently of
the printed value is a chart that disagrees with its own caption.

**`.cm-gauge`** is one proportion as a circular arc — the meter's sibling
for a summary panel that leads with its score. The Astro `<Gauge>` takes
`label`, `value` (printed verbatim, e.g. `"82%"`), `pct` (0-100; it
throws outside that range, like `<Meter>`) and an optional `tone`. It
renders a real `<meter>` element: assistive tech reads the value and its
label from the element, the svg is `aria-hidden`, and the arc length is
computed from the same `pct`, so the ring and the number cannot
disagree.

| Class | Role |
|---|---|
| `.cm-gauge` | the figure. A `<meter>` element; `cm-tone--*` on it paints the arc |
| `.cm-gauge__ring` | the ring box. Sized by `--gauge-size` |
| `.cm-gauge__svg` | the two circles. `aria-hidden` — the value is already text |
| `.cm-gauge__track` | the empty part of the ring, in `--line` |
| `.cm-gauge__arc` | the filled part. Stroke is `var(--tone, --ink-dim)`, so with chroma off it is the grey of an untoned meter fill |
| `.cm-gauge__val` | the number, centred in the ring, `tabular-nums` |
| `.cm-gauge__label` | what the proportion measures |

**`<LogStream>`** renders the live-log panel — a `.cm-term` with the
follow controls — as a wrapper over the runtime that already binds it
(`initTermFollow`): the bar, the `aria-pressed` toggle, the polite
status line and the jump-to-tail button are emitted together, so the
hooks cannot drift away from the binder. Pass `lines` as
`[{ text, level? }]` (levels `debug | info | warn | error` paint
`.cm-term__line--<level>`) and stream more at runtime with
`cliMono.termAppend(body, text, level)` on the `[data-cm-term-body]`
element.

**`.cm-chip--skip` and `.cm-chip--manual`** are the two verdicts no
severity names: a check that never ran (hollow circle, no hue) and a
verdict a human entered by hand (dashed edge, hand glyph). Neither
takes a hue — a colour on a check that was never measured would
claim a reading nobody made. `<Chip variant="skip">` and
`<Chip variant="manual">` reach both.

### Code blocks and copy

A `<pre>` is an element default, so it is on-brand before you add a class.
`.cm-codebar` is the wrapper that gives it a label row and a place to put a
copy button, and `.cm-copy` is the button.

```html
<div class="cm-codebar">
  <div class="cm-codebar__bar">
    <span class="cm-codebar__lang"><span>bash</span></span>
    <button class="cm-btn cm-btn--sm cm-copy" type="button"
            data-cm-copy="#install" aria-label="Copy install command">
      <span class="cm-copy__state" aria-hidden="true"></span>
      <span data-cm-copy-label>copy</span>
    </button>
  </div>
  <pre id="install" tabindex="0"><code>curl -fsSL https://example.com/install.sh | sh</code></pre>
</div>
```

The runtime binds `[data-cm-copy]`. The value is EITHER a CSS selector (the
`id` of the block to copy, as above) OR the literal text to copy — the two are
told apart by trying to parse the value as a selector, falling back to the
literal when it does not parse or matches nothing. The literal form is what a
caller reaches for when the text is not already in the DOM, and it used to fail
silently: the value went straight to `querySelector`, so a message body read as
a selector syntax error and the button still flipped to `copied` with an empty
clipboard. Or use the component, which throws at build time if you forget the
`id` rather than shipping a button that copies nothing:

```astro
<CodeBlock id="install" lang="bash" code={`curl -fsSL https://example.com/install.sh | sh`} />
```

| class | for |
|---|---|
| `.cm-codebar` | the wrapper. Owns the radius, so the `<pre>` inside drops its own |
| `.cm-codebar__bar` | the label row |
| `.cm-codebar__lang` | the language name. Truncates with an ellipsis so a long one cannot push the button off the row |
| `.cm-copy` | the button. Composed from `.cm-btn .cm-btn--sm`, so it inherits the tap floor |
| `.cm-copy__state` | the glyph slot. `min-width` is reserved, so the label does not shift when the state changes |
| `.is-copied` | set by the runtime on success |
| `.is-error` | set by the runtime when the clipboard refused |

Three decisions that are not obvious from the CSS:

- **The copy listener is DELEGATED from the document, never bound per
  button.** A component framework that re-renders -- React, and the
  matrix-arrow client is React -- REPLACES the button node, so a listener
  attached at `init()` dies with the node it was attached to: the button is
  plainly on screen, the click does nothing, and the clipboard stays empty.
  MEASURED live: `parsed: true, bound: false` on every click. One delegated
  listener also removes the double-bind guard the per-button loop needed,
  because a second `init()` cannot add a second handler -- before, a re-init
  made one click write the clipboard twice and flicker the label through two
  state changes.
- **The button composes `.cm-btn`; it does not re-implement one.** A
  parallel skin would be a second button implementation, and the tap-floor
  bug `.cm-btn` already had would simply recur there.
- **The label lives in a `[data-cm-copy-label]` slot, not in the button's
  own text.** The runtime rewrites the label; writing `textContent` would
  replace the button's children and destroy the glyph slot on the first
  copy. Omit the slot and the runtime falls back to `textContent`, which is
  fine for a button that has no glyph.
- **A `<pre>` inside a bar is flattened.** `pre` is an element default with
  its own border, left accent rule and radius; inside `.cm-codebar` those
  are the panel's chrome, so `.cm-codebar > pre` turns them off. Without
  that the bar draws two borders.

The success state is a **non-hue cue on purpose**: this system has no
chroma, so `--ink` on `--bg-3` has to carry it, and it has to read in
greyscale.

#### The body of a code block

The bar was the shell. The body carries what shadcn's Code Block calls
Line Numbers, Start Line, Wrap and Highlighted Lines, plus a Floating
Action for a block with no bar at all.

```astro
<CodeBlock id="boot" lang="js" lineNumbers startAt={240}
           highlight={[242, 243]} code={src} />
```

| prop | for |
|---|---|
| `lineNumbers` | a gutter down the leading edge |
| `startAt` | the first line's number, for a snippet quoted mid-file |
| `highlight` | 1-based line numbers to mark as the lines under discussion |
| `wrap` | wrap long lines instead of scrolling |
| `floating` | pin the copy control over the code instead of putting it in the bar |

Three things that are not obvious from the CSS:

- **The gutter is MARKUP, not a CSS counter.** The elegant form is
  `counter-reset: cm-code-line attr(data-start-line)`, and it does not
  exist: untyped `attr()` is valid only in `content`, and the typed
  `attr(... type(<number>))` form is not implemented in WebKit. A counter
  would therefore have pinned every block to a start line of 1. The
  component emits the numerals instead, which is exact and costs one span
  per line.
- **The gutter is kept out of the clipboard.** It lives inside the `<pre>`,
  and `innerText` reflects what is RENDERED, not what is selectable - so
  `user-select: none` does not keep it out. The copy path clones the node,
  removes `.cm-code__ln`, and takes `textContent`, which is why each line
  emits an explicit newline: the structure has to survive without layout.
- **A floating action is always visible where there is no hover.** A
  control that can only be revealed by an event the device cannot emit is a
  control that does not exist, so `@media (hover: none)` pins it on rather
  than leaving it hidden behind a hover a phone will never produce.

### Auth surfaces

A sign-in screen is not its own design language. It is the card, the
field, the alert and the button above, arranged for credentials — so
only four classes are new here.

```html
<div class="cm-auth">
  <div class="cm-card cm-card--auth">
    <div class="cm-card__head">
      <h1 class="cm-card__title">sign in</h1>
      <p class="cm-card__sub">use your oem account.</p>
    </div>
    <div class="cm-card__body">
      <form class="cm-form">
        <div class="cm-field">
          <label class="cm-field__label" for="email">email</label>
          <input id="email" type="email" autocomplete="username" />
        </div>
        <div class="cm-alert cm-alert--err">
          <span class="cm-alert__mark"></span>
          <div class="cm-alert__body">
            <p class="cm-alert__text">that password was not recognised.</p>
          </div>
        </div>
        <div class="cm-field">
          <label class="cm-field__label" for="code">authenticator code</label>
          <input id="code" class="cm-code-input" type="text"
                 inputmode="numeric" pattern="[0-9]*" maxlength="6"
                 autocomplete="one-time-code" />
        </div>
        <div class="cm-divider">or continue with</div>
        <button class="cm-btn cm-btn--block">passkey</button>
        <button class="cm-btn cm-btn--primary cm-btn--block">sign in</button>
      </form>
    </div>
  </div>
</div>
```

| class | what it is |
|---|---|
| `.cm-auth` | the full-viewport centred frame — the consumer writes no CSS |
| `.cm-auth--wide` | the same frame at a larger measure (register, providers) |
| `.cm-card--auth` | card padding, and a head that is not separated by a rule |
| `.cm-code-input` | a one-time code: centred and tracked out |
| `.cm-divider` | a horizontal rule with a word in the middle |

Four decisions that are easy to get wrong:

- **The measure is on the child, not on the frame.** `max-width` on a
  box that also has padding and `width: 100%` overflows by exactly the
  difference; on the child, the frame can only ever hand out a card
  that fits inside it.
- **`100dvh`, not `100vh`.** A mobile URL bar cuts the bottom of a
  `100vh` page, and on a sign-in screen that is the submit button.
- **`.cm-code-input` declares three properties and no more.** The base
  input rule is `input:not([type=checkbox]):not([type=radio]):not([type=range])`,
  which is (0,3,1) because `:not()` counts its argument — so a (0,1,0)
  class rule **loses** on every property it restates. Measured in WebKit
  at 390px: deleting all ten restated properties leaves every computed
  value byte-identical and the box still 201.63×44. Restating them was
  ten declarations that could only ever drift from the thing they copy.
- **`text-indent` cancels `letter-spacing`.** Tracking pushes a centred
  string visibly left of centre, because the trailing gap after the last
  glyph has no counterpart at the start. Measured: 6.4px each way.
- **`pattern="[0-9]*"` beside `inputmode="numeric"`.** The input is
  `type="text"` on purpose (a `number` field drops leading zeros and grows
  spinner arrows), so nothing but `pattern` stops a pasted "12ab56" from
  validating, and older iOS Safari keys its digit pad off `pattern`, not
  `inputmode`.

### Article body — the three element defaults a reset erases

An article body is the one place the library's markup is **not written by
hand**: it comes out of a markdown renderer, so it arrives as bare `<ul>`,
`<ol>` and `<th>` with not one class on it. Three properties those elements
need are UA defaults, and every CSS reset in existence declares them to
nothing:

```css
ul, ol { list-style-type: disc; }
ol { list-style-type: decimal; }
th { font-weight: 700; }
```

MEASURED in WebKit at 390 and 375, this library's `base.css` with a Tailwind
v3 preflight loaded ahead of it:

| | library alone | behind a reset |
|---|---|---|
| `ul { list-style-type }` | `disc` | **`none`** |
| `ol { list-style-type }` | `decimal` | **`none`** |
| `th { font-weight }` | `700` | **`400`** |
| `td { font-weight }` | `400` | `400` |

Both failures are silent. The bullet list keeps its `padding-left: 1.4em`, so
it still reads as a deliberate indent with nothing in it; the header cell
keeps its background and its colour, so it still reads as a header while
every cell in the table weighs the same. Across hermes-articles' real corpus
that is 1,772 bullet items and 818 numbered ones in 35 articles.

What is *not* affected, checked rather than assumed:

- `.cm-rows`, `.cm-cards`, `.cm-stats`, `.cm-meters`, `.cm-swatch`,
  `.cm-projects` and `.cm-timeline` are `list-style: none` at (0,1,0) and stay
  markerless — measured `none` at every width, library-only and behind a reset.
  (the chips list class was listed here and no longer exists; the audit's
  stale-doc check is what caught it, which is why it is no longer named.)
- `.cm-table th` keeps its deliberate `400` and `.cm-prose-table th` its
  `600`; both outrank this (0,0,1) element rule.
- `li { margin-bottom }` and `li::marker` are untouched.

`revert` is deliberately not used: it resolves per-property against the
cascaded origin, so on a reset-based stack it hands the bullet back to
nothing. A declared value is what survives a reset.

**And a declared value is not automatically a surviving value.** `ul, ol` is
(0,0,1) and Tailwind v3 preflight's `ol,ul,menu{list-style:none}` is *also*
(0,0,1), so in a build that inlines the reset and the library into one
stylesheet the winner is decided by **source order**. Measured in WebKit at
390px: preflight-first → `disc`, preflight-after → `none`. Which file is
imported first, i.e. nothing the library controls.

`.cm-prose ul:not([class])` is (0,2,1) and closes that hole — it wins in
either order, and `:not([class])` is what keeps it from reaching a list that
carries a class. The obvious flat `.cm-prose ul` (0,1,1) also wins the reset
but **also beats every (0,1,0) markerless component**, measured: a `.cm-rows`
inside `.cm-prose` goes `none` → `disc`. Classed markup belongs to whoever
gave it the class, which is why the discriminator is the absence of one.

So the full picture for an article body on a reset-based stack:

| | bare rule | + `.cm-prose` | + `.cm-prose ul:not([class])` |
|---|---|---|---|
| reset loads first | `disc` | `disc` | `disc` |
| reset loads after | **`none`** | `disc` | `disc` |
| `.cm-rows` in prose | `none` | **`disc`** | `none` |

Verified three ways, each answering a different question:

- `tests/verify-article-defaults-webkit.py` — the **declaration** survives a
  reset (18 measurements, 390/375).
- `tests/measure-article-body-webkit.py` — the **section renders**, at the
  live LAN preview (54 measurements, 390/375/430). Its marker assertion is
  a differential (`list-style-position: inside` minus `outside`) rather than
  a computed keyword, because `outside` hangs the marker in the ul's padding
  where it shifts nothing: measured `markerDelta: 15` with the bullet, `0`
  without.
- `tests/measure-prose-list-webkit.py` — the **both orderings** claim, against
  a real preflight, with `.cm-rows` and Tailwind's `.list-none` as the
  counter-examples that a value-shaped test cannot see.
- `tests/verify-prose-list-webkit.py` — the same two halves on the **served
  page** at 375/390/402/1024, with `localStorage` cleared before each load.

### Media in a post — the elements a renderer emits bare

An article body is markup a **program** emits, so a screenshot arrives as
`<figure><img><figcaption>` and an embedded clip as `<video>` with not one
attribute on them. `img` was the only media rule this library had, so
everything else fell through to the platform. MEASURED in WebKit at 390px
on classless markup in a `.cm-prose` column, before this batch:

- `<video width="1200">` — `max-width` computed `none`, so it rendered **1200px wide in a 390px column** and took the document's scroll with it
- `<figure>` — box **310px** against the paragraph's **390px**, i.e. the UA's own 40px inline margin each side, so a framed image sat 40px off the rail its own paragraph is set to
- `<figcaption>` — `font-size: 16px`, `color: rgb(232,232,232)`: **byte-identical to body copy**, so a caption read as one more sentence

Three declarations, in the same place the list markers and the `th` weight
live:

```css
video:not([class]) { max-width: 100%; }
figure { margin: var(--space-6) 0; }
figure img { display: block; width: 100%; border-radius: var(--radius-sm); border: 1px solid var(--line); }
figcaption { font-size: max(var(--min-font), 0.9em); color: var(--ink-dim); }
```

`figure img` is the same box `.cm-media img` draws, so one picture reads the
same whether a renderer emitted it bare or the consumer opted into the
component. They are **bare element rules on purpose**: an element default
reaches markup that carries no class, and a class rule reaches markup that
carries one. `.cm-media` keeps its own box, and a consumer's own classed
figure is untouched. (The list-marker rule is scoped with `:not([class])`
for the opposite reason — a *markerless* list component would otherwise
grow a bullet; nothing in this library styles a classed `figure` as
markerless, so the discriminator is not wanted here.)

`video` is the one rule that carries `:not([class])`, because a consumer's
own player supplies its own box.

**Two places ship these, and shipping one is the silent half:**

- `base.css` for a full install.
- The **scoped twin** in the same file's prose block, because a scoped
  adoption gets `components.css` and cannot import `base.css` at all
  (unlayered CSS outranks every `@layer` in a Vite/Tailwind build). Without
  it a scoped consumer renders the library's media at the platform's
  defaults — the same divergence the block exists to close.
- `.cm-typeset` states them again inside its own block. Its rules are all
  zero-specificity `:where()`, and `figure img` **loses** to the
  `:where(*)` reset, so a rendered post would have lost the frame while
  `.cm-prose` kept it. Measuring only `.cm-prose` reported that half as
  fixed when it was not.

Verified by `tests/measure-prose-media-webkit.py` — 47 measurements over
`cm-prose` and `cm-typeset` at 320/390/1280, plus the `.cm-media`
non-regression direction, all reading **computed** values rather than the
source text. Suite coverage: five contract checks in `tests/run.mjs`.

### The media lattice — `.cm-media-grid`, previews a reader chooses between

`.cm-media` frames **one** picture a person wrote. A CMS and a renderer both
emit the other shape: **N previews the reader picks from**. `.cm-cards` is
the wrong host for that — it floors a column at 20rem, which is one column
on a phone *and* at 860px, so a gallery of twenty files reads as twenty
full-width plates. The lattice floors at 150px and fills the row.

```css
.cm-media-grid {
  --media-grid-min: 150px;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(var(--media-grid-min, 150px), 100%), 1fr));
  gap: var(--space-3);
  list-style: none; margin: 0; padding: 0; min-width: 0;
}
.cm-media-grid > li { min-width: 0; }
.cm-media-grid__thumb { aspect-ratio: 4 / 3; overflow: hidden; background: var(--bg-3);
  border: 1px solid var(--line); border-radius: var(--radius-sm); }
.cm-media-grid__thumb img { display: block; width: 100%; height: 100%; object-fit: contain; }
.cm-media-grid__name { font-size: max(var(--min-font), var(--text-xs));
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
```

Four things in that block are load-bearing rather than cosmetic:

- **`object-fit: contain`, not `cover`.** A thumbnail well under `cover` is
  the default everywhere and it is wrong here: `cover` crops whatever the
  source's ratio is not, so a 6:1 panorama inside a 4:3 well paints its
  middle 22%. The reader is *choosing between these tiles*, so a preview that
  hides its own edges defeats the component. The ratio lives on the **well**,
  not the image — under both `contain` and `cover` the `<img>` **box** fills
  the well, so a probe that compares boxes cannot tell them apart. What
  differs is the painting, which is why the harness asserts the *declared*
  fit together with a source whose own ratio is not the well's.
- **`min(var(--media-grid-min, 150px), 100%)`.** The `min()` is what keeps a
  320px screen from overflowing its own column; the `100%` is why the floor
  can never do it. Written with the fallback because a *scoped* install gets
  `components.css` and no `tokens.css`, so a bare `var()` would invalidate
  the whole declaration — the same trap `--fade-size` and the table cap
  document.
- **`auto-fill`, not `auto-fit`.** `auto-fit` collapses empty tracks, so a
  three-file gallery stretches into three fat plates and the 150px floor
  stops meaning anything.
- **`min-width: 0` on the grid ITEM as well as the tile.** A grid item's
  automatic minimum is its min-content, and the name is `nowrap`, so one
  long filename widens its own track past the `1fr` the floor asked for: the
  lattice stops being a lattice and the page gains a horizontal scroll. The
  showcase's third tile is exactly that filename.

The name **clips** rather than wraps for the same reason a table column
does: a wrapped name pushes everything below it out of line with its
neighbours in that column only, and the grid lining up is the whole point.
Both text parts carry `max(var(--min-font), …)`, so a coarse pointer gets
the same floor every other component does.

The well is 4:3 and the lattice is a `ul`, so the specimen is
`ul.cm-media-grid > li > .cm-media-grid__tile` — `.cm-prose`'s list rule is
`:not([class])`-scoped, so a classed list keeps its own box and no bullets
appear.

Verified by `tests/measure-media-grid-webkit.py` — four viewports
(320/390/860/1280), reading computed fit, the natural ratio against the
well's, distinct left edges for the column count, the one-line name, the
`--min-font` floor, and the page's own horizontal overflow. The painted
pixels get their own probe: `tests/probe-media-grid-fit.py` screenshots the
6:1 well and counts non-background rows — measured band 30.8px against the
29.3px contain arithmetic at 860, where `cover` would paint 132px. It is
also the negative control for the specimen's contrast: when the panorama's
canvas was `#1c1c1c` against the well's `rgb(22,22,22)`, contain and cover
were six levels apart and therefore indistinguishable in pixels. Suite
coverage: the batch-33 contract checks in `tests/run.mjs` (no count
stated — a hardcoded number rots the moment one is added, which is how
this section shipped saying "six" over seven).

### The audio frame — `.cm-audio`, a rendered track with its identity

`.cm-media` frames a picture; `.cm-audio` is the same shape for a track. A
generated song is a record — identity first, then the one thing you do with
it — so the frame follows the meter's layout: a pinned identity row
(`__name`, `__meta`) over the platform's own `<audio controls>`. The
element stays **bare inside**: it carries no class, because the base layer's
`audio:not([class])` default is what frames markup a renderer emits, and a
classed element would trip that default out of the component's own markup.
No hand-rolled scrubber — the system's rule is platform-first, and a custom
seek control is where focus trapping goes to die.

```html
<div class="cm-audio">
  <div class="cm-audio__id">
    <span class="cm-audio__name">ambient-04.wav</span>
    <span class="cm-audio__meta">10.0s · 32 kHz stereo</span>
  </div>
  <audio src="/track.wav" controls preload="metadata"></audio>
</div>
```

The **empty state** keeps the frame while there is no track yet (a render
still running, or one that failed): swap the `<audio>` for
`div.cm-audio__empty` with a `.cm-spinner` and the copy. The box does not
collapse, so the page does not jump the moment the track lands.

The element default is the bare-element twin of the video rule:
`audio:not([class]) { display: block; max-width: 100%; }` in `base.css`,
with the scoped `:where([data-cm-theme])` twin beside it. The name clips to
one line exactly as `.cm-media-grid__name` does — the meta is a separate
span so a long name does not eat the dimensions.

### The video frame — `.cm-video`, a rendered clip with its identity

`.cm-media` frames a picture, `.cm-audio` is the same shape for a track, and
`.cm-video` is the same shape for a clip. A generated clip is a record —
identity first, then the one thing you do with it — so the frame follows the
meter's layout: a pinned identity row (`__name`, `__meta`) over the platform's
own `<video controls>`. The element stays **bare inside**, for the same reason
the audio frame is bare: the base layer's `video:not([class])` default is what
frames markup a renderer emits, and a classed element would trip that default
out of the component's own markup. No hand-rolled player — the system's rule is
platform-first, and a custom seek control is where focus trapping goes to die.

```html
<div class="cm-video">
  <div class="cm-video__id">
    <span class="cm-video__name">clip-07.mp4</span>
    <span class="cm-video__meta">12.4s · 1080p</span>
  </div>
  <video src="/clip.mp4" controls preload="metadata"></video>
</div>
```

The **empty state** keeps the frame while there is no clip yet (a render
still running, or one that failed): swap the `<video>` for
`div.cm-video__empty` with a `.cm-spinner` and the copy. The box does not
collapse, so the page does not jump the moment the clip lands.

The element default is the bare-element twin of the audio rule:
`video:not([class]) { display: block; max-width: 100%; }` in `base.css`,
with the scoped `:where([data-cm-theme])` twin beside it. The name clips to
one line exactly as `.cm-media-grid__name` does — the meta is a separate span
so a long name does not eat the dimensions.

### Prose tables — `.cm-prose-table` vs `.cm-table`

Two different tables, and picking the wrong one is a real defect in each
direction:

| | `.cm-table` | `.cm-prose-table` |
|---|---|---|
| for | a log you scan **across** | a comparison **inside** a paragraph |
| cells | `white-space: nowrap` | wrap |
| header | `position: sticky` | not sticky |
| height cap | `30rem` scrollport | none — the page scrolls |
| below 760px | scrolls sideways | rows **stack** into labelled blocks |

```html
<table class="cm-prose-table">
  <caption>Benchmarks on the same host.</caption>
  <thead>
    <tr><th scope="col">Engine</th><th scope="col">Feasibility</th></tr>
  </thead>
  <tbody>
    <tr>
      <td data-label="Engine">Signal generation</td>
      <td data-label="Feasibility">Hard but achievable.</td>
    </tr>
  </tbody>
</table>
```

**`data-label` on every body cell is required, not optional.** Below
760px each row becomes a block and each cell prints its column name from
`content: attr(data-label)`, so a consumer cannot switch the layout on
without the text being there. The `thead` is **clipped**, not
`display: none`d, so it stays in the accessibility tree — which is
exactly why the labels have to exist.

#### Generated tables — `[data-cm-table-labels]`

A table a person hand-wrote carries `data-label` in the markup, as above.
A table a **program** wrote cannot: a markdown converter emits the header
row and the body rows and has nowhere to put a label it did not compute.
That is not a hypothetical gap — the consumer that motivated
`.cm-prose-table` (hermes-articles) renders **397 markdown pipe-tables
across 34 articles**, and every one of them would have stacked on a phone
into a list of values with no column names.

The header row is already in the markup, and it is the only source of
truth there is, so the runtime copies its text onto the body cells **by
index**:

```html
<section data-cm-table-labels>
  <table class="cm-prose-table">
    <thead><tr><th scope="col">Engine</th><th scope="col">Cold start</th></tr></thead>
    <tbody><tr><td>vLLM</td><td>~400ms</td></tr></tbody>
  </table>
</section>
```

Below 760px the `td`s print "Engine" and "Cold start" with no
`data-label` anywhere in the source. Three properties worth knowing:

- **It is opt-in.** `[data-cm-table-labels]` scopes the derivation,
  because rewriting cells in a document behind someone's back is not
  something to do to a table a person wrote.
- **It never overwrites.** An author's own `data-label` wins over
  anything derived, so a mixed table is fine.
- **Index, not position-matching.** A markdown row with an empty cell
  (`| a |  | c |`) still renders three `<td>`s, and a short row renders
  fewer than the header has columns. Walking the header in step with the
  row shifts every later label one column left — `c` renders under
  "Output". Indexing cannot.

Zero bytes of CSS: this is the runtime doing the only thing CSS cannot
(copy a sibling's text onto an attribute), and it runs from `init()`, so a
client-side route change re-labels.

```css
/* What you want for the size, not just the look */
.cm-prose-table { table-layout: fixed; }  /* width:100% is advisory without it */
```

Three things that are measured, not chosen:

- **`table-layout: fixed` is load-bearing.** `width: 100%` on a table is
  advisory against the cells' intrinsic min-content width. With
  `auto`, a six-column sentence table lays out at 1074px inside a 739px
  column — 335px past the edge, invisible in a screenshot of a narrow
  table.
- **`overflow-wrap: break-word`, never `word-break: break-word`.** The
  latter breaks *eagerly* at every character: measured rows of **44
  lines**, one word per line. The suite bans the `anywhere` value of
  `overflow-wrap` file-wide for the same class of reason (it splits
  identifiers mid-token), so the layout property does the sizing job.
- **The 760px stack breakpoint came from geometry.** Overflow is *not*
  the trigger — the table has 0px of overflow of its column at every
  width. It is legibility: at 700px six columns share 96px each, and a
  sentence in a 96px column is one unreadable line.

Verified in WebKit at 393 / 375 / 320 / 900px: 0px overflow of the
section's own column at every width, all cells labelled, and a long URL
broken inside its row rather than dragging the page wide.

### Page shapes

```html
<p class="cm-lede">The opening sentence under a page head.</p>

<div class="cm-split">
  <div>the main block</div>
  <aside class="cm-split__aside">
    <dl class="cm-kv"><dt>role</dt><dd>engineer</dd></dl>
    <a class="cm-back" href="/"><span class="cm-back__arrow" aria-hidden="true">&larr;</span><span>back</span></a>
  </aside>
</div>
```

A key/value row that is **one big link** — `.cm-kv--link`. Link only the
`<dt>` and the target is the term: measured **14px tall** in WebKit at an
iPhone viewport, because `<dt>` is inline and `min-height` is ignored on an
inline box. So the pair wrapper `<div>` owns the two columns and is the
44px row, and the `<a>` inside the `<dt>` is **stretched** over it (its
`::after` covers the row), so the whole row is the target.

```html
<dl class="cm-kv cm-kv--link">
  <div><dt><a href="/work">role</a></dt><dd>engineer</dd></div>
  <div><dt><a href="/work">since</a></dt><dd>2014</dd></div>
</dl>
```

Do not wrap the `<dt>`/`<dd>` pair in the `<a>`. A `<dl>` may hold only
`<dt>`, `<dd>` and a `<div>` of them, so an `<a>` around the pair is an
invalid list: assistive tech stops announcing it as a list of terms, and
axe reports `definition-list` and `dlitem`. The link's name is the term;
the value is read straight after it.

The padding is cancelled with an equal negative margin, so the 44px target
grows without pushing the text away from the row above it. Stacks to one
column below 520px, the same breakpoint as the base `.cm-kv`.

`.cm-lede` is wider and dimmer than body text, and `.cm-split` puts a
metadata column beside a content block. Two decisions are baked in
rather than left to the consumer:

- **The split stacks below 700px.** Two columns of text on a phone is
  two unreadable columns, so the single-column rule is the default and
  the two-column rule lives inside a `min-width` query.
- **The columns are `1.6fr / 1fr`, not `2fr / 1fr`.** The aside holds a
  label and a value, and at `1fr` the aside starts wrapping its own
  values.

Both take their width from the measure scale rather than a number:

| token | value | for |
|---|---|---|
| `--measure` | `68ch` | a reading column — prose, and the lede |
| `--measure-narrow` | `34ch` | one compact block that must not re-wrap |

A measure is a property of the type, not of a component, so it is
declared once in `:root` and is the same in both themes. Writing
`max-width: 68ch` in a rule instead is the bug this replaces: a
consumer that invents its own measure is a second implementation no
library fix can reach.

### Shape hooks — the values a second LOOK re-values

A style is a second LOOK, and it is independent of the theme. These
tokens are where the shape lives, so a style re-values them instead of
restating a component rule. Void's defaults are today's values, so a
consumer that installs no style sees no change.

| token | void | for |
|---|---|---|
| `--font-ui` | `var(--font-mono)` | the chrome face; code sites keep `--font-mono` |
| `--radius-lg` | `0` | surfaces |
| `--radius` | `0` | controls |
| `--radius-sm` | `0` | chips, tags, kbd |
| `--radius-pill` | `0` | switch, progress, dot, scrollbar |
| `--label-case` | `uppercase` | label and badge text |
| `--control-case` | `lowercase` | tabs and segmented options |
| `--label-track` | `1` | multiplier on a label's letter-spacing |
| `--control-track` | `1` | multiplier on a control's letter-spacing |
| `--leading-body` | `1.7` | body copy leading |
| `--head-weight` | `700` | heading weight |
| `--font-features` | `normal` | `font-feature-settings` for the whole document |
| `--primary` / `--primary-fg` | ink / bg | an inverted fill, per theme |
| `--control-hover-bg` / `--control-hover-fg` | ink / bg | the hover inversion, per theme |

The case and tracking tokens are multipliers and keywords rather than
lengths: a component writes `calc(0.18em * var(--label-track))`, so
void's `1` reproduces every literal tracking exactly and a style's `0`
removes it. The fill pairs are declared per theme block as hex, so the
suite can grade their contrast.

### Typeset — `.cm-typeset` (for bare-element markdown)

A styling system for rendered markdown: headings, paragraphs, lists and tables that arrive as BARE elements from a renderer, with no classes on them. Three controls, and every other value DERIVES from them.

```css
.cm-typeset {
  --cm-typeset-size: 1em;        /* follows the container */
  --cm-typeset-leading: 1.75;
  --cm-typeset-flow: 1.25em;     /* the single spacing knob */
}
```

Three presets, each a re-tuning of the same controls rather than a second set of rules:

- `.cm-typeset--docs` — roomier (1em, 1.9 leading, 1.5em flow, adjusted)
- `.cm-typeset--chat` — tighter (1em, 1.6, 1em)
- `.cm-typeset--roomy` — reader preference (1.0625em, 2, 1.75em)

Presets are document-level context, not viewport-width: the roomy preset is a reader preference, not a media query. On phones the base `.cm-typeset` receives a small bump via a media query to keep it readable.

Stream stability: spacing flows on the BLOCK-START side only (no `margin-bottom`, no `:last-child`/`:has()`/`:empty` in layout rules), so appending a block cannot move content already on screen. For wide tables, use `.cm-typeset-scroll` so the wrapper scrolls and the document does not.

The opt-out is a subtree escape hatch — `not-typeset` or `data-not-typeset` — which also closes a nested `.cm-typeset`:

```html
<div class="cm-typeset">
  <p>This is typeset.</p>
  <div class="not-typeset">
    <button>This is left alone.</button>
  </div>
</div>
```

Zero-specificity throughout (`:where()`), so a consumer's own class wins without `!important`.

The system demonstrates the derivation: heading sizes (`calc(em * ratio)`), list indents and the space under a heading are all derived from `--cm-typeset-flow`. A table inside typeset wraps (no `nowrap`), so six-column tables in a 68ch measure degrade gracefully.

### Prose beside an aside — `.cm-prose-measure` and `.cm-inline-link`

Two classes for prose that has company, both moved into the library from
oem-portfolio this cycle.

```html
<div class="cm-split">
  <div class="cm-prose cm-prose-measure">
    <p>A link inside a sentence <a href="/x/" class="cm-inline-link">stays tappable</a>
       and the line rhythm does not move.</p>
  </div>
  <aside class="cm-split__aside">…</aside>
</div>
```

`.cm-prose-measure` bounds the reading column to `--measure`. Without it,
prose in a `.cm-split` inherits `--maxw` — sized for a full-width column —
so the line length is set by the **page** rather than by the reader's
column. That is the case the measure token could not express on its own,
and it is why a consumer was found hardcoding `68ch`.

`.cm-inline-link` is a link that runs inside a sentence, and it exists
because of a measured bug rather than a style. `base.css` puts
`min-height: var(--tap)` on bare `a` — and **min-height does nothing on
an inline box**, so every link inside running prose escaped the tap
floor. Measured in WebKit at an iPhone viewport: **34px**.

```css
.cm-inline-link {
  display: inline-block;   /* the only display that honours the height */
  min-height: var(--tap);
  padding: var(--space-3) 0;
  margin: calc(var(--space-3) * -1) 0;  /* cancel it out of the line box */
  text-decoration: underline;
  text-decoration-color: var(--ink-faint);
}
```

Two things here are easy to get wrong, and both are invisible to a
value-shaped test:

- **The negative margin is load-bearing.** Measured on the showcase at
  390px, paragraph height ÷ line-height is `10.9988` with the margin and
  `11.8321` without — 4.83px of padding pushed past the last line. Both
  builds wrap to eleven lines, so a line-count assertion passes the
  broken one.
- **The underline is the affordance.** `a` is `--ink-dim` and `.cm-prose`
  is `--ink`, so the link measured **2.24:1 against its own paragraph**
  (2.13:1 in light) while clearing AA against the *page* at 7.21:1. Only
  the first number describes whether a reader sees the link, and an
  AA-against-the-background check cannot see this at all.

### Callout — an in-prose admonition

`.cm-alert` is a dismissible app banner; a callout is the opposite shape —
a static admonition that sits *inside* `.cm-prose`'s reading flow, the way
GitHub-flavoured markdown's `> [!NOTE]` reaches for one. Note / Tip /
Warning / Important, written the way an article or an API doc actually
needs them.

```html
<div class="cm-prose">
  <p>Some paragraph of running text.</p>

  <div class="cm-callout cm-callout--info">
    <p class="cm-callout__title"><span class="cm-callout__mark" aria-hidden="true"></span>Note</p>
    <div class="cm-callout__body">
      <p>Body content — one paragraph or several.</p>
    </div>
  </div>

  <p>The paragraph after it keeps the same rhythm as the one before.</p>
</div>
```

Four variants, same tone vocabulary as the rest of the library:
`--ok` (Tip), `--warn` (Warning), `--err` (Important), `--info` (Note).
`data-cm-chroma` colours the edge and the mark exactly the way it colours
`.cm-alert`'s — the four selectors are listed beside `.cm-alert`'s in the
chroma gate, so no new token was needed.

Two things make it fit *reading flow* specifically, where `.cm-alert` does
not:

- **`.cm-prose .cm-callout` carries `margin: 0 0 1.1em`** — the same
  bottom-margin-only rhythm `base.css` gives `p`. A callout dropped between
  two paragraphs needs no spacing rule at the call site; outside `.cm-prose`
  it carries no margin of its own, same as `.cm-alert`.
- **`.cm-callout__body > :first-child` / `:last-child` reset their own
  margin.** The body is free-form prose — often more than one paragraph —
  and without the reset a `p`'s own `1.1em` bottom margin would add a second
  gap on top of the box's own padding.

It is not dismissible and carries no `role="alert"`: a static admonition in
an article is not a live region announcing a change, so it is a plain
`<div>`, read in document order like the paragraph beside it.

The showcase's own prose section hand-typed this markup three times over to
prove the shape in CSS; `<Callout>` is the component a post or an API doc
actually calls:

```astro
---
import Callout from '../astro/Callout.astro';
---

<Callout variant="info" title="Note">
  <p>Body content — one paragraph or several.</p>
</Callout>
```

`variant` has no default — every real admonition names one, so a silent
default would hide a caller forgetting to. The glyph is never a prop: it
comes only from the CSS `::before` rule for the variant, exactly as it does
in the raw markup above. `title` is a plain string (the one-line label); the
body is a `<slot />`, not a string prop, because it routinely carries more
than one paragraph and inline markup (`<code>`, a link) that a string prop
could not express without either rendering the tags as visible text or
needing raw HTML from the caller.

### Small native components: keys, pages, people, disclosure

```html
<span class="cm-kbd-group"><kbd class="cm-kbd">Ctrl</kbd>+<kbd class="cm-kbd">K</kbd></span>

<nav class="cm-pager" aria-label="Pagination">
  <ul class="cm-pager__list">
    <li><span class="cm-pager__link cm-pager__link--off" aria-disabled="true">Previous</span></li>
    <li><a class="cm-pager__link" href="?page=1" aria-current="page">1</a></li>
    <li><a class="cm-pager__link" href="?page=2">2</a></li>
    <li><span class="cm-pager__gap" aria-hidden="true">…</span></li>
    <li><a class="cm-pager__link" href="?page=12">12</a></li>
  </ul>
</nav>

<span class="cm-avatar" role="img" aria-label="Omar Minaya">om</span>
<span class="cm-avatar-group" role="group" aria-label="Collaborators">
  <span class="cm-avatar" role="img" aria-label="Omar">om</span>
  <span class="cm-avatar" role="img" aria-label="Ciel">ci</span>
</span>

<div class="cm-accordion">
  <details class="cm-disclosure" name="faq">
    <summary class="cm-disclosure__summary">A question</summary>
    <div class="cm-disclosure__body">An answer.</div>
  </details>
  <details class="cm-disclosure" name="faq">
    <summary class="cm-disclosure__summary">Another question</summary>
    <div class="cm-disclosure__body">Another answer.</div>
  </details>
</div>

<div class="cm-ratio" style="--cm-ratio: 4 / 3"><img src="image.jpg" alt="Description" /></div>
```

The pager uses real links; the disabled edge is a span, not a dead link.
The current page uses `aria-current="page"`; the inset underline does not
change its dimensions. The avatar is square, with initials as its fallback;
put an `<img>` inside it to cover the initials when a photo is available.
`cm-avatar--sm` and `cm-avatar--lg` change its size. For an exclusive
accordion, give every `<details>` in one group the same `name`; native
browser behaviour closes the other panels, with no JavaScript. Use a
*different* name for each independent group. `cm-ratio--square` is the
1:1 shortcut; the default is 16:9. All borders keep the house's sharp
corners.

### Number stepper — `.cm-number`

A number field with its own minus and plus, in one frame:

```html
<span class="cm-number" data-cm-number>
  <button type="button" class="cm-number__btn" data-cm-number-dec aria-label="Decrease cost">&minus;</button>
  <input class="cm-number__input" type="number" inputmode="numeric" min="0" max="10" value="2" aria-label="Cost">
  <button type="button" class="cm-number__btn" data-cm-number-inc aria-label="Increase cost">+</button>
</span>
```

Why not an input group with two buttons: that draws the parts, but the
minus stays live at the minimum and the plus at the maximum, so a press
does nothing and says nothing. It also draws three frames and three focus
rings. The stepper owns one frame and one ring (`:focus-within`), and the
runtime disables each button at the field's own `min` / `max`.

- A step goes through the native value setter, then fires `input` and
  `change`, so React and friends see a step exactly as they see typing.
- `step` is honoured and rounded to its own decimal places: a `0.1` step
  lands on `0.6`, not `0.6000000000000001`.
- Typing re-syncs the buttons. After changing the value from script, call
  `cliMono.syncNumber(wrap)`.
- `.cm-number--wide` gives the field 7ch instead of 4ch.
- On a coarse pointer each button is `--tap` wide.

### Repeater — `.cm-repeater`

An ordered list the reader edits: add a row, remove one, move one up or
down. Each row holds its own fields, and a row may hold another repeater.

```html
<div class="cm-repeater" data-cm-repeater data-min="1" data-max="8">
  <div class="cm-repeater__head">
    <span class="cm-repeater__title">Actions</span>
    <span class="cm-repeater__count" data-cm-repeater-count>1</span>
  </div>
  <ol class="cm-repeater__list" data-cm-repeater-list>
    <li class="cm-repeater__item" data-cm-repeater-item>
      <div class="cm-repeater__bar">
        <span class="cm-repeater__index" data-cm-repeater-index>1</span>
        <span class="cm-repeater__label">Strike</span>
        <span class="cm-repeater__tools">
          <button type="button" class="cm-icon-btn cm-icon-btn--bare" data-cm-repeater-up aria-label="Move action 1 up">&uarr;</button>
          <button type="button" class="cm-icon-btn cm-icon-btn--bare" data-cm-repeater-down aria-label="Move action 1 down">&darr;</button>
          <button type="button" class="cm-icon-btn cm-icon-btn--bare" data-cm-repeater-remove aria-label="Remove action 1">&times;</button>
        </span>
      </div>
      <div class="cm-repeater__body"><!-- the row's own fields --></div>
    </li>
  </ol>
  <p class="cm-repeater__empty">No actions.</p>
  <template data-cm-repeater-template><!-- one <li> for "add" --></template>
  <button type="button" class="cm-btn cm-btn--sm cm-repeater__add" data-cm-repeater-add>+ Action</button>
</div>
```

The runtime keeps four things true after every change, and only these:
the row numbers and the count; the first row's up and the last row's down
disabled; remove disabled at `data-min` and add at `data-max`; and focus.
Focus never falls to `<body>`: after a remove it goes to the remove button
now at that position, then the one before it, then the add button. After a
move it stays on the tool that moved the row. After an add it goes to the
first control in the new row.

Every change is OFFERED first, as a bubbling, cancelable event on the
repeater: `cm:repeater-add` (`detail.index`), `cm:repeater-remove`
(`detail.index`, `detail.item`) and `cm:repeater-move` (`detail.from`,
`detail.to`, `detail.item`). An app that keeps the list in its own state
calls `preventDefault()`, updates its state, redraws, and calls
`cliMono.syncRepeater(rep)`. A static page leaves the event alone and the
runtime writes the DOM from the `<template>`.

Everything is scoped to the nearest repeater: an inner list's buttons
never renumber, recount or empty the outer list. The first number in each
tool's `aria-label` is rewritten with the row's position, so a screen
reader hears "Remove action 2" after a reorder. The empty state shows
through `:has()` whenever the list holds no item, by any route. Nested
lists drop their panel and, from the third level, become a rule down the
side, so depth reads as "belongs to" instead of as more boxes.

### Dense workbench — `.cm-dense`

A scope, not a variant: put it on a tool palette, an inspector or any
region of a workbench, and every field, select, textarea, `.cm-btn` and
`.cm-seg__opt` inside it drops the `--tap` floor and takes `--text-xs`, so
forty controls share one screen.

```html
<aside class="cm-dense">
  <select aria-label="Terrain">…</select>
  <input type="text" aria-label="Monster">
  <button type="button" class="cm-btn">Place</button>
</aside>
```

Only on a fine pointer. On touch the floor is the point, and a field under
16px makes iOS zoom the page on focus, so a coarse pointer keeps the
library's sizes inside `.cm-dense` too.

### Property list — `.cm-props`

A record of any shape, edited in place: one row per field with its key, its
control and its tools; a field that holds a record or a list folds open
into another `.cm-props`. For editors drawn from data rather than from a
hand-written form.

```html
<div class="cm-props cm-dense">
  <div class="cm-props__row">
    <span class="cm-props__key">key</span>
    <div class="cm-props__value"><input type="text" aria-label="Key"></div>
    <span class="cm-props__tools"><button class="cm-icon-btn cm-icon-btn--bare" aria-label="Remove key">&times;</button></span>
  </div>
  <details class="cm-props__group">
    <summary class="cm-props__summary">
      <span class="cm-props__key">goals</span>
      <span class="cm-props__peek">(requirement: Any, conditions: […])</span>
    </summary>
    <div class="cm-props">…</div>
  </details>
</div>
```

The key is the row's title and wraps; the peek is a one-line preview and
truncates, and hides while the group is open. Depth is a rule down the
side rather than another frame. Below 40rem the key takes its own line.

#### A disclosure with a row action

A delete or edit button for the row goes **beside** the `<summary>`, never
inside it. The summary is already a button (it toggles the panel), so a
button inside it is a control nested in a control: assistive tech reads the
pair as one, and axe reports `nested-interactive`. It cannot go after the
summary inside the `<details>` either, because that content is hidden while
the panel is closed. `.cm-disclosure-wrap` holds the two and lays the action
over the far end of the summary row; the summary reserves its width.

```html
<div class="cm-disclosure-wrap">
  <details class="cm-disclosure">
    <summary class="cm-disclosure__summary">
      <span class="cm-disclosure__mark" aria-hidden="true">&#9656;</span>
      <span class="cm-disclosure__title">10.0.0.0/8</span>
      <span class="cm-chip cm-chip--ok">allow</span>
    </summary>
    <div class="cm-disclosure__body">…</div>
  </details>
  <button type="button" class="cm-icon-btn cm-icon-btn--bare cm-disclosure__action"
          aria-label="Delete rule 10.0.0.0/8">&#215;</button>
</div>
```

Name the action after the row it acts on ("Delete rule 10.0.0.0/8", not
"Delete"): it is no longer inside the row's text, and a list of rows is a
list of identical "Delete" buttons otherwise.

### Hover card and input group

```html
<span class="cm-hovercard">
  <a class="cm-inline-link" href="#">omiinaya</a>
  <span class="cm-card cm-hovercard__panel" role="tooltip">…</span>
</span>

<span class="cm-input-group cm-input-group--framed">
  <span class="cm-input-group__addon">https://</span>
  <input type="text" placeholder="ui.mrx.sh" />
</span>
```

The hover card's panel is `visibility: hidden` at rest, not merely
`opacity: 0` — an invisible-but-hittable panel is a trap for a stray
touch — and it opens on `:hover` **and** on `:focus-within`, which is the
half a hover-only implementation always drops. The input group joins an
addon to a field with one collapsed hairline: the collapse lives on the
addon, because the base input rule is `(0,3,1)` and a group selector at
`(0,1,0)` would lose that cascade silently. Negative margins are out
anyway — the suite forbids raw spacing values, and it is right to.

### OTP input and command palette

```html
<div class="cm-otp" role="group" aria-label="verification code">
  <input class="cm-otp__cell" maxlength="1" inputmode="numeric"
         autocomplete="one-time-code" aria-label="digit 1" />
  <!-- one more per digit -->
</div>

<button class="cm-btn" data-cm-open="cmd-demo">command palette <kbd class="cm-kbd">&#8984;K</kbd></button>
<dialog class="cm-dialog cm-command" id="cmd-demo" aria-label="command palette">
  <form method="dialog">
    <div class="cm-command__bar">
      <input class="cm-command__input" aria-label="command" aria-controls="cmd-list" />
    </div>
    <div class="cm-command__list" role="listbox" aria-label="commands" id="cmd-list" tabindex="0">
      <div class="cm-command__group" role="group" aria-labelledby="cmd-g-goto">
        <span class="cm-command__label" role="presentation" id="cmd-g-goto">go to</span>
        <div class="cm-command__item" role="option" id="cmd-dash" aria-selected="false">…</div>
      </div>
    </div>
    <p class="cm-command__empty" hidden>no matches.</p>
  </form>
</dialog>
```

The list is a `div[role=listbox]` whose children are `div[role=group]`s
of `div[role=option]`s. It used to be a `ul` holding `li[role=group]`, and
`group` is not a role an `li` may take (axe `aria-allowed-role`). The
heading is the group's name through `aria-labelledby`, not a second copy
in `aria-label`. The list is a scroller, so it carries `tabindex="0"`: a
scroll region with no focusable child is one a keyboard cannot reach
(axe `scrollable-region-focusable`). Focus starts in the input; Tab moves
it to the list, and the runtime writes the active row's id to
`aria-activedescendant` on BOTH the input and the listbox, so either one
announces the row Enter would run, and the same Up/Down/Enter work from
both. Every move calls `scrollIntoView({block: 'nearest'})` on the row it
lands on.

**`⌘K` / `Ctrl+K` is wired**, not decorative: the runtime binds one
`keydown` for `metaKey`/`ctrlKey` + `k`, toggles the native dialog (the
same `showModal()` path the button takes), and lets the palette's own
`close` listener clear the query - so a keyboard close leaves the next
open starting clean. The glyph on the trigger and the handler behind it
are asserted together; one without the other is a promise the page
cannot keep.

The OTP cells are ordinary inputs, so the form value, the caret and the
platform's autofill are untouched; script only moves focus. A digit
**replaces** the cell it lands in rather than appending, because
`maxlength=1` makes the native insert a no-op on a cell that is already
filled - and because `preventDefault()` there means no `input` event
follows, the advance has to happen in `keydown` too, not in the input
handler that never fires. Backspace clears a filled cell before it ever
retreats. A paste of six digits fills the whole group.

The palette is a `<dialog>`: open, focus trap, Escape, the top layer and
an inert page behind it are the platform's. Script owns exactly two
things - which rows match, and which row Enter would take - and mirrors
the active row to `aria-activedescendant`. Two traps worth naming: an
author `display: flex` outranks the UA's `[hidden] { display: none }`,
so a filtered row keeps its box until you say `display: none` yourself;
and a *prefix* match turns "inst" into "no matches" for *copy install
command*.

### Carousel and stepper

```html
<!-- the track is the scrollport: snap lands a slide whole, and the
     marks are tap-sized even though the painted square is 8px -->
<div class="cm-carousel" data-cm-carousel>
  <div class="cm-carousel__track">
    <div class="cm-carousel__slide">...</div>
    <div class="cm-carousel__slide">...</div>
  </div>
  <div class="cm-carousel__bar">
    <button type="button" class="cm-btn cm-btn--sm" data-cm-carousel-prev>prev</button>
    <div class="cm-carousel__pages" aria-label="slides">
      <button type="button" class="cm-carousel__page" aria-label="slide 1" aria-current="true"></button>
      <button type="button" class="cm-carousel__page" aria-label="slide 2"></button>
    </div>
    <button type="button" class="cm-btn cm-btn--sm" data-cm-carousel-next>next</button>
  </div>
</div>

<!-- opt-in: clicking a step moves aria-current and marks the rest done -->
<ol class="cm-stepper" data-cm-stepper>
  <li><button type="button" class="cm-step is-done"><span class="cm-step__marker" aria-hidden="true">&#10003;</span><span class="cm-step__label">plan</span></button></li>
  <li><button type="button" class="cm-step is-current" aria-current="step"><span class="cm-step__marker" aria-hidden="true">2</span><span class="cm-step__label">build</span></button></li>
</ol>
```

The carousel scrolls with the finger and the buttons only move that scroll
position - nothing is transformed, so a half-scrolled row never renders at
half scale. The track owns its arrow keys: a focused scroll container is
line-scrolled by the UA, not slide-scrolled, and one slide per press is the
promise. The stepper's connector hangs off the `<li>`, because each
`.cm-step` is the only child of its own `<li>` and `:not(:last-child)` on
the button can never match.

### Trace — `.cm-trace`

A record of what a run DID, one step per line. Not `.cm-timeline` (a CV:
period, role, org) and not `.cm-stepper` (a wizard: numbered, linear, one
current) - a trace is a log you read downwards.

```html
<ol class="cm-trace">
  <li>
    <div class="cm-trace__item is-done">
      <span class="cm-trace__icon" aria-hidden="true">&#10003;</span>
      <button class="cm-trace__trigger" type="button" aria-expanded="false"
              aria-controls="step-1">
        <span class="cm-trace__title"><span class="cm-sr-only">done: </span>measured the live list</span>
      </button>
      <div class="cm-trace__body" id="step-1" hidden>
        <p>fetched with a real Safari user agent...</p>
      </div>
    </div>
  </li>
</ol>
```

| piece | for |
|---|---|
| `.cm-trace__item` | one step. Carries `is-running`, `is-done`, `is-error`, or none for idle |
| `.cm-trace__icon` | the marker, which is the state: outline is idle, filled is working, glyph is finished. It is `aria-hidden`, so it carries the state for the eye only |
| `.cm-sr-only` state word | the state for assistive tech: "done", "running", "failed" or "not started", first thing in the title so a trigger's name starts with it |
| `.cm-trace__trigger` | the title, as a real `<button>` when the step can expand |
| `.cm-trace__body` | the detail. Shipped `hidden` until it is opened |

Three decisions:

- **The rail is drawn on the ITEM, not on the list.** It then stops at the
  last step on its own, with no `:last-child` counter-rule on a wrapper -
  the same reason `.cm-timeline` does it this way.
- **The state is a shape and a weight, not a hue.** This system has no
  chroma, so idle/working/done/failed are carried by fill and glyph, which
  survive greyscale. Neither a class nor an `aria-hidden` glyph reaches a
  screen reader, so each step also says its state in words, visually
  hidden, at the start of its title. The first draft reached for `border-radius: 50%` and
  the house corner check stopped it: a status dot is not geometry carrying
  meaning the way a spinner's rotation does, so it does not earn a circle.
- **The disclosure is DELEGATED from the document, once**, exactly like the
  copy listener: a component framework replaces the trigger node on every
  re-render, and a per-node listener dies with it - the button then looks
  live and does nothing. A trigger whose `aria-controls` points at nothing
  is left alone rather than flipping to an "open" that reveals nothing.

Proof lives in `tests/verify-codeblock-trace.py` (WebKit, 20 assertions)
and `tests/mutate-codeblock-trace.mjs`.

`<Trace>`/`<TraceStep>` is the wrapper - the exact markup above, with the
state-to-glyph and state-to-class maps owned by the component instead of
retyped at every call site:

```astro
---
import Trace from '../astro/Trace.astro';
import TraceStep from '../astro/TraceStep.astro';
---
<Trace>
  <TraceStep state="done" title="measured the live list">
    fetched with a real Safari user agent&hellip;
  </TraceStep>
  <TraceStep state="running" title="diff against the pinned ledger" />
  <TraceStep state="idle" title="author the two components" />
  <TraceStep state="done" title="shadcn added code-block and trace" id="trace-detail-1">
    <p>the pinned ledger cannot see this&hellip;</p>
  </TraceStep>
</Trace>
```

`title` is plain text (a step's label is log output, not authored prose);
the body is a `<slot />` because the real detail content carries `<code>`
and multiple paragraphs. A step becomes a disclosure (a real `<button>`
with `aria-expanded`/`aria-controls`, a body hidden by default) only when
it is given BOTH an `id` and slot content - one without the other falls
back to a plain row, so a trigger can never point at an empty body.

### Popover and combobox

```html
<!-- a card anchored to its trigger: the button is a toggle, not a submit -->
<div class="cm-btn-group">
  <button type="button" class="cm-btn" popovertarget="pop-demo" aria-haspopup="dialog">deploy</button>
</div>
<div class="cm-popover" id="pop-demo" popover role="dialog" aria-labelledby="pop-demo-t">
  <p class="cm-popover__title" id="pop-demo-t">Ship to production</p>
  <p class="cm-popover__body">every push runs the gates first.</p>
  <div class="cm-popover__actions">
    <button type="button" class="cm-btn" popovertarget="pop-demo" popovertargetaction="hide">cancel</button>
    <button type="button" class="cm-btn cm-btn--primary" popovertarget="pop-demo" popovertargetaction="hide">deploy</button>
  </div>
</div>

<!-- the list never pushes the form: it is absolutely placed over it,
     and at rest it has no box at all (display:none beats its own flex) -->
<div class="cm-combobox">
  <input class="cm-combobox__input" type="text" placeholder="pick a runtime"
         role="combobox" aria-expanded="false" aria-controls="f-fw-list"
         aria-autocomplete="list" autocomplete="off">
  <ul class="cm-combobox__list" id="f-fw-list" role="listbox" hidden>
    <li class="cm-combobox__option" role="option" data-value="node"><span>node 22</span><span class="cm-combobox__hint">lts</span></li>
    <li class="cm-combobox__option" role="option" data-value="deno"><span>deno 2</span><span class="cm-combobox__hint">secure</span></li>
  </ul>
</div>
```

The card is the platform's `popover`: the top layer, the focus return, the
Escape and the light-dismiss are all the browser's, and the runtime only owns
alignment - left-aligned to its trigger, flipped above it when it will not fit
below, clamped inside the gutter. Anchoring runs *on* the scroll event, never
in a deferred callback: an earlier version debounced through
`requestAnimationFrame`, and the callback that eventually ran carried the
page's old position, leaving the card 276px short of its trigger for good.

The combobox takes the label span, not the whole row: `optionLabel()` skips the
hint so `deno 2` never becomes `deno 2secure`, and a `choosing` flag holds the
list shut while the field takes focus back after a click - WebKit does not blur
a focused field when you click elsewhere, so that click would otherwise reopen
what the choice just closed. The option value comes from `data-value`, falling
back to the label: the row's text is presentation (a hint lives in it), the
attribute is the wire.

### Context menu and menubar

```html
<!-- MANUAL: light dismiss closes the interaction the menu was born in,
     so the mouseup of the right-click shut it 2ms after it opened -->
<div class="cm-card">
  <p data-cm-ctx="ctx-demo" aria-haspopup="menu" tabindex="0">right-click this row</p>
</div>
<div class="cm-dropdown__menu cm-ctx" id="ctx-demo" popover="manual" role="menu">
  <button type="button" class="cm-dropdown__item" role="menuitem">rename</button>
  <button type="button" class="cm-dropdown__item" role="menuitem">duplicate</button>
</div>

<!-- the words are the tabs: Left/Right walk them, Down opens one.
     ONE of them is in the tab order - initMenubar writes that, so an
     author who writes none (or three) still gets one stop. -->
<div class="cm-menubar" data-cm-menubar role="menubar">
  <button type="button" class="cm-menubar__trigger" popovertarget="mb-file" aria-haspopup="menu" tabindex="0">file</button>
  <div class="cm-dropdown__menu cm-menubar__menu" id="mb-file" popover role="menu">
    <button type="button" class="cm-dropdown__item" role="menuitem">new</button>
  </div>
  <button type="button" class="cm-menubar__trigger" popovertarget="mb-edit" aria-haspopup="menu" tabindex="-1">edit</button>
  <div class="cm-dropdown__menu cm-menubar__menu" id="mb-edit" popover role="menu">...</div>
</div>
```

The context menu reuses the menu panel and rows and differs only in where it
opens: at the pointer. It is a `popover="manual"` because light dismiss
treats the interaction that OPENED it as an outside one - measured, the
panel opened 2,469ms in and closed at 2,471ms when the right-click's
`mouseup` landed. Dismissal is therefore the runtime's: an outside
pointerdown (the opening press has already ended, so it can never be
mistaken for one), Escape, and scroll - a point anchor has no trigger to
re-follow when the page moves. Because a manual popover gets no focus
return either, the runtime stashes what the menu interrupted and hands it
back on close. The context-menu key carries no pointer, so `clientX/Y` of
0,0 anchors to the focused element instead of the corner.

The menubar is the menu-bar pattern: Left/Right and Home/End walk the
words when nothing is open, ArrowDown opens the focused word (Enter and
Space are the platform's, ArrowDown is not), and while a menu is open the
same keys walk to the **neighbouring menu** instead of the items - the
second half is the whole difference between a menubar and four dropdowns
in a row. Panels hang from the left edge of their own word, because a
word, unlike a chevron, is not something the menu hangs off the right
side of. The platform does not manage `aria-expanded` on `[popover]`, so
the toggle handler mirrors it onto whichever `[popovertarget]` also carries
`aria-haspopup`.

**The bar is ONE tab stop.** `.cm-menubar` roves, the same rule
`.cm-tabs` already applies: `Tab` enters the bar on a single word and the
arrows walk from there. `initMenubar` WRITES the `tabindex` rather than
reading the author's — three authored `tabindex="0"`s still resolve to
one tabbable word, because a stop derived from authoring is a stop the
first consumer gets wrong. Clicking or tabbing onto a word moves the stop
with it, so the next `Tab` leaves the bar where the reader is looking.

**A disabled word is refused by every door.** The walk list is filtered
ONCE, in `menubarTriggers`, on `aria-disabled` — arrows, Home/End and the
roving stop all inherit that invariant instead of each re-deriving it.
The refusal is structural, not cosmetic: a stop parked on a disabled word
hands the bar a tab stop the arrows can never come back from. It reads
`--ink-faint` and carries no `aria-expanded`.

**Panels compose the dropdown's own parts.** A group label, an icon slot,
a shortcut hint, a checkbox row (`menuitemcheckbox` + `data-cm-check`) and
a radio group (`menuitemradio` + `data-cm-radio`, scoped by `setRadio()`
to its own panel so two bars on a page never fight over a selection) are
all `.cm-dropdown__*` in a bar panel. **No new class was invented for any
of it** — the depth was already there; the bar is a new place to stand.

A submenu can hang off a row inside a panel: `ArrowRight` (or Enter)
opens it, `ArrowLeft` closes it and returns focus to the row. The bar
takes `ArrowLeft` everywhere EXCEPT inside an open submenu, where
stepping out is the only way back — checked at event time by
`closeSubmenu()`, not by a second submenu implementation in the bar. The
bar also stands down entirely when a key has already been consumed inside
a panel, so a submenu that swallows `Left` cannot turn "walk to the
previous menu" into "close, then press again".

Proven by six `shadcn-parity: menubar` checks, the WebKit harness
`tests/verify-menubar-parity.py` (402x667) and 18 mutation patterns in
`tests/mutate-menubar-parity.py`.

### The server rail and the message composer

Two components whose shape comes from a client, not from this library:
`matrix-arrow-client` renders a Discord-shaped shell, and the names below
are the **binding contract** between the two repos
(`matrix-arrow-client/docs/contract.md`, sections 1 and 3). The class names
and the markup structure are fixed; sizes, tokens, hover feel and dividers
are this library's call. Anything the contract calls "consumer JS" is
documented here and **implemented by the client, not by us** — the CSS owes
a control that is still correct when the consumer does none of it.

```html
<!-- The rail. One <span class="cm-tooltip"> per square, so the tip can
     anchor off the square without a second wrapper class. -->
<nav class="cm-guildrail" aria-label="Servers">
  <span class="cm-tooltip">
    <button type="button" class="cm-guildrail__item cm-guildrail__item--home"
            aria-current="true" aria-label="Direct messages">
      <span class="cm-guildrail__pill" aria-hidden="true"></span>
      <span class="cm-guildrail__icon" aria-hidden="true">◇</span>
    </button>
    <span class="cm-tooltip__tip" role="tooltip">Direct messages</span>
  </span>

  <span class="cm-guildrail__sep" role="separator"></span>

  <span class="cm-tooltip">
    <button type="button" class="cm-guildrail__item" aria-label="OEM HQ">
      <span class="cm-guildrail__pill" aria-hidden="true"></span>
      <span class="cm-guildrail__icon" aria-hidden="true">OH</span>
      <span class="cm-guildrail__badge" aria-hidden="true">3</span>
    </button>
    <span class="cm-tooltip__tip" role="tooltip">OEM HQ</span>
  </span>
</nav>

<!-- The composer. The reply strip sits ABOVE the bar and is toggled with
     the `hidden` attribute - the library styles [hidden], the consumer
     only flips it. -->
<form class="cm-composer" data-cm-composer>
  <div class="cm-composer__reply" hidden>
    <span class="cm-composer__replytext">Replying to <strong>Ciel</strong></span>
    <button type="button" class="cm-icon-btn cm-composer__replyclose" aria-label="Cancel reply">✕</button>
  </div>
  <div class="cm-composer__bar">
    <button type="button" class="cm-icon-btn cm-composer__attach" aria-label="Attach a file">＋</button>
    <textarea class="cm-composer__input" rows="1" placeholder="Message #general" aria-label="Message"></textarea>
    <div class="cm-composer__tools">
      <button type="button" class="cm-icon-btn" aria-label="Emoji">☺</button>
      <button type="button" class="cm-icon-btn cm-composer__send" aria-label="Send message">➤</button>
    </div>
  </div>
</form>
<p class="cm-composer__typing">
  <span class="cm-marker cm-shimmer" role="status">Ciel is typing…</span>
</p>
```

#### The rail owns its own scroll

`.cm-guildrail` is a flex **column** with `overflow-y: auto`, a
`min-block-size: 0` so the item can shrink below its content, and
`max-block-size: 100%` so there is a box to scroll against. Without the
bound the rail's box IS its content, the grid row stretches with the server
list, and the `auto` scrolls nothing — the exact failure the rail exists to
prevent. The showcase specimen is capped at `16rem` for that reason: a rail
that fits has proven nothing.

**The tip escapes to the right of the rail, and that is a token, not a
coincidence.** A scrollport clips everything painted past its padding box,
and `overflow-clip-margin` — the one property that widens that box — is not
implemented in WebKit at all (`CSS.supports('overflow-clip-margin','20px')`
→ `false`). So the padding box is widened by hand: the rail declares
`inline-size: calc(var(--guildrail-w) + var(--guildrail-bleed))`, cancels
the width with a matching negative `margin-inline-end` so the grid still
sees a `--guildrail-w` margin box, and pads out to `--guildrail-bleed` —
which is also the tip's own cap, `min(18rem, 52vw)`. Those two numbers
agreeing is the **whole** reason the tip survives: measured one pixel past
the padding box and the fill is gone. Tying the cap to the token makes that
a declaration instead of a coincidence, and a consumer who narrows the bleed
narrows the tip with it.

The trailing hairline is a `linear-gradient(var(--line), var(--line))`
clipped to the content box rather than a `border`: a border would be drawn
at the padding box too, i.e. 18rem to the right of where it belongs.

#### States

- **Active** — `aria-current="true"` **and** a visible `.cm-guildrail__pill`.
  The pill is `aria-hidden`; the state is carried by `aria-current`, never by
  colour alone. The square reads in greyscale: a `--surface-raised` fill,
  the `--ink` on it, and a full-height pill (hover gives a short tick). The
  idle ink is `--ink-faint`, so the difference is contrast and not hue.
- **Unread** — `.cm-guildrail__badge` (a count) **or**
  `.cm-guildrail__unread` (a dot when there is no count). Never both on one
  item. The badge is width-bounded at `--tap` so a two-digit count cannot
  break the 44px square; the dot is square and carries no text, so a dot
  with a zero in it is not expressible.
- **Home / add** — `--home` wears a frame (`--line`), a shape difference
  rather than a hue, because this palette has none. `--add` only changes the
  ink: it inherits the item's whole box rather than hand-rolling a second
  square.
- **Tap floor** — every square is `--tap` on **both** axes, on every
  pointer, not just a coarse one, with `flex: 0 0 auto` so layout cannot
  squeeze a control whose size *is* the measurement.
- **Focus** — `outline-color: var(--focus)`; the tip opens on
  `:focus-within` as well as hover, so a keyboard user gets the name too.
  The monogram is `aria-hidden` and `aria-label` is mandatory on the button.

The tip is centred by hand: the stock answers all point back over the rail
or above the viewport. `inset-inline-start: 100%` puts its leading edge
exactly where the rail's content ends, and the `translateY(-50%)` lives in
this rule rather than in a `:hover` copy, because the base tip settles to
`translateY(0)` and would drop the tip half its own height.

#### The composer's frame is the focus affordance

`.cm-composer__bar` is a hairline frame on `--panel-nested` that switches to
`--focus` on `:focus-within`. The textarea inside carries **no** ring of its
own — no border, no padding, no background — so the bar is the only thing
telling a keyboard user where they are. The field is selected as
`.cm-composer__bar > textarea.cm-composer__input` on purpose: `base.css` owns
the field's width at `(0,2,1)` and a two-class rule is `(0,2,0)` and loses it
outright, leaving a textarea claiming the whole row instead of the space left
between the attach button and the tools.

Nothing caps the field's height. `max-block-size: none` is deliberate: the
contract's six-line limit is the consumer's auto-grow, and a `max-block-size`
here would clip line seven and make the library the thing that broke the
scroll. `base.css` reserves `2 × --tap` on a form textarea; a composer's
reservation is its row count plus the `--tap` floor, so the field clears the
floor on its first row and grows from there.

#### States

- **Read-only room** — `[disabled]` on the textarea. The box dims to
  `--line-soft` and send drops to `--ink-faint` with `cursor: not-allowed`.
  It reaches the frame through `:has()`, the same idiom the header row uses
  for the badge it wraps: the disabled element is a grandchild, and no
  sibling combinator can see it.
- **Send in flight** — `data-cm-sending` on the **form**, never a `disabled`
  on the input: the contract says the input stays usable mid-send. The send
  glyph is made `transparent` rather than removed (the box must not resize
  under the pointer), and a `::before` spinner is stacked over it with
  `position: absolute; inset: 0`.
- **Reply strip** — a flex row above the bar, shown by removing `hidden`.
  Because the component declares `display: flex` on it, the UA's
  `[hidden] { display: none }` is outranked outright, so the component owes
  its own `[.cm-composer__reply[hidden]]` rule.
- **Typing line** — `.cm-composer__typing` is **layout only** (the spacing
  under the bar). The semantics stay on the composed `.cm-marker` inside it,
  exactly as the marker docs require, and no colour, size or border is set
  on the wrapper.

#### Consumer JS — documented, not implemented

Nothing in `src/js/` knows these two components exist. The client owns:

| behaviour | who | what the library owes |
|---|---|---|
| **Enter sends** | consumer | a real `<form>` so the client can bind a keydown; the library never binds one |
| **Shift+Enter inserts a newline** | consumer | nothing — the textarea is native, so the newline is already the platform's |
| **auto-grow to ~6 lines, then scroll** | consumer | `max-block-size: none` and `overflow-y: auto`, so a grown field scrolls instead of clipping. Reset the height before measuring on send |
| reply strip toggle | consumer | `[hidden]` styling on `__reply`; the consumer only flips the attribute |
| send / read-only state | consumer | `data-cm-sending` on the form, `[disabled]` on the textarea, both fully styled |

Proven by `tests/verify-guildrail-composer.py`, a real-WebKit harness that
asserts the tap floor at 402×667 and that the tooltip lands to the **right**
of the rail without overlapping it, by 22 `batch 29:` checks in
`tests/run.mjs`, and by 74 mutation patterns in `tests/mutate-guildrail.py`
/ `tests/mutate-composer.py`.

### Tree and resizable panels

```html
<!-- STRUCTURE is the platform's: native details/summary, so click,
     keyboard and assistive tech all come for free -->
<ul class="cm-tree cm-tree--root" data-cm-tree role="tree">
  <li>
    <details class="cm-disclosure" open>
      <summary class="cm-disclosure__summary cm-tree__row" tabindex="0">
        <span class="cm-disclosure__mark" aria-hidden="true">▸</span>src/
      </summary>
      <ul class="cm-tree" role="group">
        <li><a class="cm-tree__row" tabindex="-1" href="#tokens">tokens.css</a></li>
      </ul>
    </details>
  </li>
</ul>

<!-- ONE knob paints the split and reports it: aria-valuenow is the
     same number the CSS custom property is set to -->
<div class="cm-resize" data-cm-resize style="--cm-resize: 58%;">
  <section class="cm-resize__panel">left</section>
  <div class="cm-resize__handle" role="separator" tabindex="0"
       aria-orientation="vertical" aria-valuenow="58"
       aria-valuemin="20" aria-valuemax="80"
       aria-label="Resize the panes"></div>
  <section class="cm-resize__panel">right</section>
</div>
```

The tree keeps NO state of its own: open/closed is the `<details>`, so a
plain click, the platform's own disclosure keyboard, and `aria-expanded`
all keep working without the runtime writing any of them. What the
runtime adds is the part the platform does not do - arrow keys that walk
**visible rows only**, with one roving `tabindex` so the tree is a single
tab stop. "Visible" is `checkVisibility()`, not `getClientRects()`:
WebKit lays out rows behind a closed branch (they report a perfect
rect) while painting and hit-testing nothing, so the cheaper test walks
you into rows no one can see - proven by a harness check that steps the
cursor over a closed branch. ArrowRight on a closed branch opens it and
lands on its first child; on an open one it steps inside; ArrowLeft
closes, or steps out to the parent row when there is nothing to close.
Expansion goes through `.click()` on the summary rather than assigning
`open`, so a consumer listening for clicks hears the keyboard too. Leaves
are real links - the pager's rule - and a branch summary and a leaf link
are the *same* row class, because a tree where the two are styled
separately grows a visual grammar nobody asked for. Depth comes from
nesting (`padding-left` per level, the root unindented): a depth written
into a style attribute is a lie the moment something filters or reorders
the tree.

The resizable group turns one knob, `--cm-resize`, into both the painted
split and the reported one: `aria-valuenow` is set from the same `pct`
the custom property is written with, so the handle cannot describe a
layout that is not on screen. The drag uses pointer capture, which is
what makes mouse, pen and touch the *same* code path, plus
`touch-action: none` so the browser scrolls instead of dragging on a
phone. The axis comes from the group's `flexDirection`, not from a
second implementation: under 640px the panels stack, the seam turns
horizontal, and the same number now measures height - while
`aria-orientation` flips to match, because a separator that says
"vertical" while sitting flat on a phone is describing another layout.
Keyboard steps are **16px per arrow**: a pixel step is the same gesture
at any width, a percent step is not. Home and End jump to the declared
`aria-valuemin`/`max`, and the value is clamped to that range on every
input - pointer or key - so the painted split, the reported number and
the markup's initial value are one fact stated three ways.

### Calendar

```html
<!-- ONE mode each. The state machine is the data-* attrs; the grid is
     rebuilt from them, so markup and runtime cannot disagree. -->
<div class="cm-cal-pair">
  <div class="cm-cal" data-cm-cal data-cm-cal-mode="single"
       data-cm-cal-month="2026-10" data-cm-cal-selected="2026-10-15">
    <div class="cm-cal__bar">
      <button type="button" class="cm-cal__nav" data-cm-cal-prev aria-label="previous month">&#8249;</button>
      <span class="cm-cal__title" data-cm-cal-title>october 2026</span>
      <button type="button" class="cm-cal__nav" data-cm-cal-next aria-label="next month">&#8250;</button>
    </div>
    <table class="cm-cal__grid" role="grid" aria-label="october 2026">
      <thead>
        <tr role="row"><th role="columnheader" scope="col" abbr="Sunday">su</th>... seven ...</tr>
      </thead>
      <tbody>
        <tr role="row">
          <td role="gridcell"><button type="button" class="cm-cal__day"
             data-cm-day="2026-09-27" data-outside tabindex="-1">27</button></td>
          ...
        </tr>
      </tbody>
    </table>
  </div>

  <div class="cm-cal" data-cm-cal data-cm-cal-mode="range"
       data-cm-cal-month="2026-10"
       data-cm-cal-start="2026-10-12" data-cm-cal-end="2026-10-16"
       data-cm-cal-disabled="2026-10-22">
    ... same structure ...
  </div>
</div>
```

**Three modes, one attribute.** `data-cm-cal-mode` is `single` (the
default), `range`, or `multiple` — and `data-cm-cal-selected` is "what is
selected" in every one of them. In `single` it is one day; in `range` it is
unused (the pair reads `data-cm-cal-start` / `-end`); in `multiple` it is a
space-separated **set**, and a pick toggles its own day:

```html
<div class="cm-cal" data-cm-cal data-cm-cal-mode="multiple"
     data-cm-cal-month="2026-10" data-cm-cal-selected="2026-10-05 2026-10-27">
```

The set lives on the **attribute**, never on the day cells, and that is
load-bearing rather than tidiness: `calRender` rebuilds `tbody` wholesale on
every pick and on every month step, so a selection stamped onto a cell is one
`PageDown` from gone. The same reason the roving tab stop is re-derived from
the attribute each render — a set still has exactly ONE tab stop, placed on
its earliest picked day in the visible month. A multiple pick is a toggle
(a second press removes the day), asks for no "first then second" gesture,
and `Escape` clears the whole set the way it clears the single selection.

`range` is asked for **by name** in the renderer, not as "not single": the
old `mode === 'single' ? … : (range)` test is exactly what made a third mode
impossible, since it silently sent `multiple` down the range branch.

A month is a **table**: rows and columns are how the eye reads one and how
a screen reader announces one, and every day is a real `<button>` inside a
`role="gridcell"`, so focus and activation are the platform's for free.
The runtime draws the grid from `data-cm-cal-month` on every change and
gives exactly one day the tab stop (roving, over VISIBLE days - the
`checkVisibility()` lesson from the tree). Left/Right walk days, Up/Down
walk weeks, Home/End take the Sunday and Saturday of the week, PageUp/
PageDown move a month under the same date (Shift moves a year), Escape
clears. **Enter and Space are deliberately absent from the handler**: a
button already clicks on them, and reimplementing them would be the second
code path for a thing the platform gives away.

Selection reports itself three ways - `aria-selected`, the `data-*` the
markup reads back, and the inverted cell the eye sees - because those three
disagreeing is how a dead calendar and a live one look identical.
`aria-selected` sits on the **`<td role="gridcell">`**, not on the button:
ARIA allows it on a gridcell and not on a button, so a button that carries
it is an invalid attribute a screen reader may ignore. A hand-written day is
`<td role="gridcell" aria-selected="true"><button class="cm-cal__day" ...>`,
and the CSS paints it through `[aria-selected='true'] > .cm-cal__day`. The
range has exactly three transitions, the ones DayPicker has: a pick on a
COMPLETE range starts a new one (the finished range is not editable), a
pick after an open start stretches the end, and a pick BEFORE that start
re-anchors rather than demanding left-to-right. Today comes from the clock
at render time, never from the specimen - a gallery that pins "today" to
the day it was written is lying a week later.

`aria-disabled`, not `[disabled]`: a date the reader cannot pick is still
a date they must be able to REACH with the arrows, so the button stays
focusable and `calPick` is the one that declines. The pitch is DECLARED -
`width: calc(var(--tap) * 7)` - because a table asked for `max-content`
negotiated its way to 45px cells with a 44px day inside them; draw the
card wider and the columns still do not move (asserted). Below the card's
own width the grid scrolls INSIDE the card; the page never scrolls
sideways because of it (asserted differentially at 320px). After a pick
the grid is rebuilt, which REPLACES the button under the cursor, so focus
follows the pick back onto the new button - without it every click would
drop focus to `<body>` and the next arrow would land nowhere.

### Drawer and field wiring

```html
<!-- a drawer: the bottom sheet plus a grab strip you can pull -->
<button type="button" class="cm-btn" data-cm-open="drawer-demo">open drawer</button>
<dialog id="drawer-demo" class="cm-dialog cm-dialog--sheet cm-dialog--sheet-bottom cm-drawer">
  <div class="cm-drawer__handle" aria-hidden="true"></div>
  <form method="dialog" class="cm-dialog__head">
    <div class="cm-dialog__title">drawer</div>
    <button type="submit" class="cm-btn cm-btn--sm cm-btn--ghost" value="close">Close</button>
  </form>
  <div class="cm-dialog__body">...</div>
</dialog>

<!-- a field: the runtime fills the wiring the markup should not repeat -->
<div class="cm-field">
  <label class="cm-field__label">url <span class="cm-field__req">*</span></label>
  <input type="url" aria-invalid="true" aria-describedby="f-url-scheme" />
  <span id="f-url-scheme" class="cm-sr-only">include the scheme: https://</span>
  <span class="cm-field__error">must include the scheme.</span>
</div>
```

**Drawer** (`.cm-drawer`, additive to the sheet-bottom classes). The frame
is still the native `<dialog>` - focus trap, Escape, top layer, inert page -
so this adds only the strip and the gesture:

- **The strip is the only handle.** 44px tall (the tap minimum), a
  square-ended 48px bar in `--ink-faint`. Rounded is what every other
  drawer ships; sharp is what this library ships.
- **Only the strip drags.** A gesture that starts in the body would fight
  the content's own scroll, so the listeners bind to the handle - and the
  handle sets pointer capture, so the drag survives leaving it.
- **The drag has no easing of its own:** the transform is written straight
  from the pointer's Y, so the sheet sits under the finger. Release is the
  decision: past the threshold (96px or 40% of the sheet's height) the
  dialog `close()`s for real - focus returns where `showModal()` took it
  from - and short of it the sheet snaps home. An upward pull clamps at
  zero instead of lifting the sheet off the screen.
- **Escape mid-drag** is the same close path: a `close` listener clears the
  inline transform, so the next open never inherits a sheet hanging
  mid-screen.
- The body's bottom padding is `max(--space-5, env(safe-area-inset-bottom))`
  so the last line clears the home indicator. The contract suite pins that
  rule - `env()` resolves to 0 in desktop WebKit, where a harness cannot
  tell it from no rule at all.

**Field wiring** (`cmInitFields`, runs for every `.cm-field` at init and
again when a consumer calls `cliMono.init(document)`). Three relations a
screen reader can only act on when they are ids in the DOM:

- a missing `id` gets `cm-field-N`, a missing `for` gets that id - a
  consumer's own ids always win;
- `aria-describedby` is BUILT by merging: whatever the control already
  points at (a hand-written hint, a tooltip) is kept, and the help/error
  nodes are appended - never overwritten;
- a `.cm-field__req` asterisk without a native `required` sets
  `aria-required="true"`. Native `required` already exposes it, so the
  runtime does not say it twice.

**The static dialog specimens used to paint nothing.** A `<dialog>` the page
lays out itself (`position: static`) is still `dialog:not([open])` to the
user agent, which is `display: none` - every preview in the sheet section
was invisible while its section described it. `cm-dialog--spec` re-shows
exactly those, and the harness reads their height so it cannot regress
silently.

### Date picker and scroll area

The date picker is a **composition, not a new mechanism**: the calendar
lives inside a `[popover]` panel wearing the `.cm-popover` frame, so
anchoring, `aria-expanded`, light dismiss and Escape are the popover
machinery this library already has. What the composition owes is the two
things neither half knows, and both live in `calPick` (the one path a
pick takes):

- the picked day is written into the field's input as ISO, read back
  *after* the pick so re-clicking the selected day clears it;
- a completed pick closes the panel - month navigation never reaches
  that branch, so paging the calendar keeps the panel open.

`popovertarget` on the caret opens the panel declaratively. The field
itself is bound by `cmInitDatepickers`: MEASURED in WebKit, a UA only
invokes a popover from an element with an activation behavior, so
clicking the readonly input with `popovertarget` set opens nothing.
`click` fires after the pointerdown a light dismiss judges, so the
opening press cannot dismiss what it opened.

Opening moves focus to the **day**, not to the first button (APG date
picker dialog): the grid's roving stop, which is the selected day, else
today, else the 1st of the shown month. Focus used to land on "previous
month", where the arrows do nothing and Enter pages the calendar instead of
picking.

```html
<div class="cm-field cm-datepicker">
  <label class="cm-field__label" for="dp-input">ship date</label>
  <div class="cm-field__control">
    <input id="dp-input" type="text" readonly placeholder="pick a date"
           aria-haspopup="dialog" popovertarget="dp-panel" />
    <button type="button" class="cm-icon-btn" aria-label="pick a date"
            popovertarget="dp-panel">&#9662;</button>
  </div>
  <div id="dp-panel" popover class="cm-popover cm-datepicker__panel">...</div>
</div>
```

The scroll area is one knob and three declarations: `overflow-y: auto`,
`max-height: var(--scroll-h, 18rem)`, `overscroll-behavior: contain` -
the box scrolls its own content, and the end of the list cannot drag
the page behind it. Same containment a capped table wrapper gets, as a
class you can put on any list.

```html
<div class="cm-scrollarea" tabindex="0" role="region" aria-label="Hosts"
     style="--scroll-h: 14rem">...</div>
```

**A scroll box a keyboard can reach.** A box that scrolls but holds
nothing focusable is a dead end for a keyboard user: the arrow keys scroll
the page, not the box, and the content past the fold is unreachable (axe:
`scrollable-region-focusable`). Give every scroll box `tabindex="0"`, and
because a focusable box has to say what it is, `role="region"` with an
`aria-label` naming the content. The same three attributes go on a
`.cm-scroll-fade` scrollport, a `.cm-table-wrap`, and a long `<pre>` that
scrolls sideways at a phone width. A box whose content already contains
links or buttons is reachable through them and does not need it.

At 360px and below, a calendar cannot hold seven 44px taps inside any
padded box (MEASURED at 320: card content 214-240px). The tiny
viewport is where the fixed-layout columns and the day buttons give
(`calc(100% / 7)` and `min(var(--tap), 100%)`) - the grid FITS instead
of pushing a 308px card out of a 320px screen. Everything wider keeps
44px columns to the pixel.

### Interactive primitives

The runtime opts into managed segmented controls only when requested:

```html
<div class="cm-seg" role="group" aria-label="Directive" data-cm-seg="single">
  <button type="button" class="cm-seg__opt" aria-pressed="true">allow</button>
  <button type="button" class="cm-seg__opt" aria-pressed="false">deny</button>
</div>
<div class="cm-seg" role="group" aria-label="Methods" data-cm-seg="multi">
  <button type="button" class="cm-seg__opt" aria-pressed="true">get</button>
  <button type="button" class="cm-seg__opt" aria-pressed="false">post</button>
</div>
```

`single` keeps one pressed; `multi` toggles each. Either mode dispatches a
bubbling `cm-seg-change` event on the group with `event.detail.values`
(an array of pressed `data-value` strings, falling back to button text).
A group without `data-cm-seg` is **not managed**; consumer state remains
authoritative. The popover dropdown focuses its first enabled menu item
when opened, and handles Up/Down/Home/End, skipping disabled items.
Escape and light-dismiss remain the browser's job. A `.cm-search__clear`
button now empties its sibling `.cm-search__input`, dispatches a bubbling
`input` event (so a listener can update its model), and returns focus to
that input. The button is always in the markup and is `hidden` while the
field is empty: `<Search>` renders it hidden unless `value` is set, and a
delegated `input` listener keeps it in step after that, so typing into an
empty field shows the X and a clear (by the X or by hand) hides it.

### Finding in a long timeline

`.cm-search` is a field. Searching a transcript needs three more things, and
they are not a new visual idea - so `.cm-findbar` adds no new shape:

- `.cm-findbar` wraps the field with `.cm-findbar__count` and
  `.cm-findbar__steppers`. It is a flex row at the tap floor.
- `.cm-findbar__count` is **text** ("3 of 12"), not a dot or a chevron pair.
  A reader who has just typed a term needs to know whether the timeline held
  anything, and "0 of 0" is the answer that stops them retyping. It is
  `role="status"` `aria-live="polite"`: without it a screen-reader user
  presses Enter and hears nothing at all. Tabular numerals, so stepping
  12 -> 13 does not shift the steppers sideways by a digit's width.
- `.cm-findbar__hit` marks a match with a background wash plus an
  `--ink-faint` underline (3:1 or more on every surface; the wash alone is
  1.09:1), never a hue alone - the current match is often
  scrolled off screen while every other match is still visible, which is
  exactly when a colour-only distinction is the only thing left to read.
- `.cm-findbar__hit--current` is the match the reader is ON. It is
  distinguished by the **weight of the rule** and by weight on the text,
  not by swapping its colour, so it survives greyscale and stays obvious
  when two marks sit adjacent.

### Sortable columns

```html
<table class="cm-table" data-cm-sort>
  <thead>
    <tr>
      <th scope="col" aria-sort="ascending">
        <button type="button" class="cm-table__sort">Time</button>
      </th>
      <th scope="col" aria-sort="none">
        <button type="button" class="cm-table__sort">Host</button>
      </th>
      <th scope="col">Status</th>
    </tr>
  </thead>
  <tbody>…</tbody>
</table>
```

Sorting is **opt-in per table** (`data-cm-sort`): a table whose framework
already sorts its rows must not have the runtime re-ordering them behind
its back. The button inside the `th` is the control — a `<th onclick>`
cannot be focused and Enter does nothing to it. A click sorts that
column ascending, the next click reverses, and the state moves on the
`th` where the accessibility tree reads it (`aria-sort`), with every
other sorted column going back to `none`. The triangle the stylesheet
paints reads the same attribute, so the mark and the announced state
cannot drift apart.

A column that **declares** `ascending` or `descending` on load is sorted
into that order at load: a declared state that is not true on screen is a
lie the glyph keeps repeating. Values come from `data-cm-sort-value` when
the cell carries one, otherwise from its text; a cell that reads as one
number sorts as one (`7 < 99 < 1,024`), and everything else is compared
with numeric collation, so `2s ago` precedes `10s ago`. Rows are moved,
never rebuilt, and each `tbody` sorts independently.

### Section head row — `.cm-head-row`

The line that opens a block: a title (with an optional badge) and, at the
far end, a count or an action. It wraps, and when it wraps the trailing
part tucks under the title on the title's own start edge rather than
sitting alone against the margin.

```html
<div class="cm-head-row">
  <div class="cm-head-row__text">
    <span class="cm-head__badge" aria-hidden="true">●</span>
    <h3 class="cm-section__title">Certificates</h3>
  </div>
  <span class="cm-tag cm-head-row__meta">24 total</span>
  <!-- or: <div class="cm-head-row__action"><button class="cm-btn">add</button></div> -->
</div>
```

| class | for |
|---|---|
| `.cm-head-row__text` | the title group; it shrinks, the trailing part does not |
| `.cm-head-row__meta` | a count or a tag at the end, centred on the title line |
| `.cm-head-row__action` | one or more controls at the end |

### Count tiles — `.cm-tile`

A bucket count inside a panel: a label, a value, an optional note. Set them
in `.cm-cards` (`.cm-cards--balance` for three over three).

```html
<div class="cm-cards cm-cards--balance">
  <div class="cm-tile">
    <div class="cm-tile__label">Healthy</div>
    <div class="cm-tile__val">24</div>
    <div class="cm-tile__note">&gt;30 days</div>
  </div>
  <div class="cm-tile cm-tile--warn">
    <div class="cm-tile__label">Expiring soon</div>
    <div class="cm-tile__val">2</div>
  </div>
  <div class="cm-tile cm-tile--err">
    <div class="cm-tile__label">Expired</div>
    <div class="cm-tile__val">1</div>
  </div>
</div>
```

The tier is a modifier that defaults to unmarked, so a healthy page shows
no severity anywhere. `--warn` puts ▲ before the label and `--err` puts ✖,
and both take the status hue (see "Status colour"); the shape tells the two
apart in greyscale. `.cm-tile--empty` is the bucket with nothing in it.

### Project cards — `.cm-project`

One card per project inside a `.cm-projects` grid (`auto-fit` over
`minmax(17rem, 1fr)`, so the column count follows the width). `Project.astro`
renders it; the markup is:

```html
<ul class="cm-projects">
  <li>
    <a class="cm-project" href="/work/oem-ui">
      <span class="cm-project__top">
        <span class="cm-project__name">oem-ui</span>
        <span class="cm-project__period">2025–now</span>
      </span>
      <span class="cm-project__blurb">The design language every oem site is built on.</span>
      <span class="cm-project__note">private — the repo is not public</span>
      <span class="cm-project__stack"><span class="cm-tag">css</span><span class="cm-tag">astro</span></span>
    </a>
  </li>
  <li>
    <div class="cm-project cm-project--pending" aria-hidden="true">…</div>
  </li>
</ul>
```

The em dash before the blurb is `::before`, so a caller cannot double it.
The tag rows of a row of cards end on one line (`margin-top: auto` in a
full-height card). `--pending` is a reserved slot: a `<div>`, no hover, no
tab stop, hidden from assistive tech, because there is nothing to go to.

### Post head and byline — `.cm-post-head`, `.cm-byline`

The block above an article: kicker, title, byline. `PostHead.astro` renders
it.

```html
<header class="cm-head cm-post-head">
  <p class="cm-kicker">note</p>
  <h1>··· Shipping the guide grid ···.md</h1>
  <div class="cm-byline">
    <span>Omar</span>
    <time datetime="2026-11-20">Nov 20, 2026</time>
    <span>updated Nov 21, 2026</span>
  </div>
</header>
```

`.cm-byline` is a wrapping mono row; the `·` between its parts is
generated (`> *:not(:first-child)::before`), so it is never spoken and a
wrapped line never ends with one.

### Inline edit — `.cm-inline`

A value you change in place. The display half is a dotted underline, not a
box (a box on every cell turns a table into a form); the edit half is
`.cm-inline__input`.

```html
<span class="cm-inline" tabindex="0">app.example.com</span>
<span class="cm-inline cm-inline--wide" tabindex="0">a-very-long-forward-hostname.example.com</span>
<input class="cm-inline__input" value="app.example.com" aria-label="hostname">
```

The display span truncates with an ellipsis at 22rem (`--wide`: 32rem) and
keeps `tabindex="0"` so a keyboard reaches it; the consumer swaps it for the
input on Enter or click and back on Escape or blur. Give the input an
`aria-label` (or a `<label>`): it has no visible label of its own.

### Table row action — `.cm-table__action`

The cell that opens the row: a real `<button>` (or a link) that looks like
the cell text, reaches the tap floor, and slides an arrow in on hover and
focus.

```html
<td>
  <button type="button" class="cm-table__action">
    plex.mrx.sh
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
         aria-hidden="true"><path d="M7 17 17 7M8 7h9v9" /></svg>
  </button>
</td>
```

When the visible text is not the row's name ("actions"), add the name in a
visually hidden span inside the button (`actions<span class="cm-sr-only">
for oem-ui</span>`) so every row's control is distinct.

### Attachment parts and upload states

The `.cm-attach` card is four parts and five states:

```html
<div class="cm-attach cm-attach--uploading">
  <span class="cm-attach__media" aria-hidden="true">CSV</span>
  <span class="cm-attach__content">
    <span class="cm-attach__title cm-shimmer">quarterly-export.csv</span>
    <span class="cm-attach__desc">uploading · 1.1 of 3.8 MB</span>
  </span>
  <span class="cm-attach__actions">
    <button class="cm-attach__action" type="button"
            aria-label="Cancel quarterly-export.csv upload">×</button>
  </span>
</div>
```

| part | for |
|---|---|
| `.cm-attach__media` | the type badge or a thumbnail (`.cm-attach--image`); decoration, `aria-hidden` |
| `.cm-attach__content` | `__title` (the file name) and `__desc` (size, progress, or the error reason) |
| `.cm-attach__actions` | icon-only `__action` buttons, each with an `aria-label` that names the file |
| `.cm-attach__trigger` | optional: a full-card button or link painted above the content and below the actions |

| state | what changes |
|---|---|
| none | a file that is attached |
| `--uploading`, `--processing` | the title dims and shimmers (`.cm-shimmer`); the desc says how far |
| `--error` | the double rule in the err hue; the desc keeps the reason in words |
| `--done` | the media box takes the ok hue; the desc says it is stored |

Sizes are `--sm` and `--xs`, `--vertical` stacks the media over the content,
and `.cm-attach-group` is a snapping horizontal strip of cards.

### Page table of contents — `.cm-doc__toc`

The "on this page" column beside a long document, from 1180px up (hidden
below, where it would squeeze the text). The page renders the rows; the
runtime's scroll spy (`data-cm-toc`) only marks the one in view, so with
scripting off the list still reads and navigates.

```html
<nav class="cm-doc__toc" aria-label="On this page" data-cm-toc>
  <p class="cm-doc__toc-label">on this page</p>
  <ul class="cm-doc__toc-list">
    <li><a class="cm-doc__toc-link" href="#install" data-cm-spy="install">install</a></li>
    <li><a class="cm-doc__toc-link" href="#tokens" data-cm-spy="tokens">tokens</a></li>
  </ul>
</nav>
```

The row in view gets `.is-active` (the spy's class, shared with the header
nav): an inline-start rule and full ink.

### Everything else

```html
<button class="cm-btn cm-btn--danger">Delete</button>   <!-- cross + heavier rule; never a hue -->
<span class="cm-btn-group cm-btn-group--joined" role="group" aria-label="View">
  <button class="cm-btn">Day</button><button class="cm-btn">Week</button>
</span>
<dialog class="cm-dialog cm-dialog--sheet cm-dialog--sheet-left">…</dialog>   <!-- also -top, -bottom; plain --sheet is right -->
```

```html
<div class="cm-status cm-status--ok"><span class="cm-status__label">status</span><span class="cm-status__value">…</span></div>
<div class="cm-list-head">Index / latest</div>
<div class="cm-section cm-section--pad">…</div>
<div class="cm-prose">…</div>          <!-- long-form, adds the ## marks -->
<div class="cm-media"><img …></div>   <!-- bordered figure -->
<span class="cm-cursor"></span>        <!-- blinking block -->
<div class="cm-rule"><span class="cm-rule__label">next</span></div>
<div class="cm-term">…</div>          <!-- terminal window panel -->
<dl class="cm-kv"><dt>k</dt><dd>v</dd></dl>
<span class="cm-tag">tag</span>
<footer class="cm-footer">…</footer>
```

### The mention typeahead

An `@`-autocomplete that hangs off a caret **inside a field the reader is
already typing in**. The combobox is the other shape — a standalone input
whose value *is* the answer; here the field is a message, the list completes
one token inside it, and the key that commits a mention is the key the
field's own behaviour already wants for itself.

```html
<div class="cm-mention__anchor" data-cm-mention data-cm-mention-source="msg">
  <textarea class="cm-composer__input" id="msg" rows="1"
            role="combobox" aria-autocomplete="list"
            aria-expanded="false" aria-controls="mention-list"></textarea>
  <ul class="cm-mention" id="mention-list" role="listbox" aria-label="people" hidden>
    <li class="cm-mention__option" role="option" id="m-0"
        data-cm-mention-value="alex">
      <span class="cm-mention__name">alex</span>
      <span class="cm-mention__hint">idle · 3m</span>
    </li>
  </ul>
</div>
```

- **It opens upward.** `bottom: calc(100% + 4px)`. A composer lives at the
  foot of the window, so a list placed below the caret is off screen for
  every mention anyone types — the one placement that is wrong for the only
  place this is used.
- **`.cm-mention__anchor` is the measuring box.** The list is `absolute`, so
  without it the list resolves against the nearest positioned ancestor and
  opens wherever that happened to be. The anchor wraps the **field**, so the
  list follows the field when the field grows on a newline. `.cm-composer__bar`
  is not positioned, which is why the anchor is the consumer's to add.
- **The list is hidden by attribute** — `.cm-mention[hidden] { display: none }`
  is load-bearing, not redundant: an author `display` outranks the UA's own
  `[hidden]` rule, so without it a closed roster paints under every composer.
- **The rows are re-rendered by the consumer**, so every listener binds to the
  anchor and the field, never to a row. A re-render costs no re-bind; calling
  `cliMono.init(document)` again is safe.
- **A row is a name *and* a hint.** The runtime commits
  `data-cm-mention-value` (or `.cm-mention__name`) and **never** the row's
  text — a hand-rolled version sends `alex idle 3m` as somebody's handle.

#### Consumer JS — documented, not implemented

| behaviour | who | what the library owes |
|---|---|---|
| **the roster of people** | consumer | the listbox markup; the library does not know who is in the room |
| **the query and the filter** | library | reads `@token` from the caret back to whitespace, filters rows, opens and closes the list |
| **commit a name** | library | replaces the token, **restores the caret** (WebKit leaves it at the end of a programmatic value write, so the reader's next keystroke would land after the rest of the message), fires `cm:mention` on the anchor |
| **keys** | shared | arrows/Enter/Tab/Escape are consumed **only while the list is open**. Enter is the consumer's send key, so a handler that swallowed it unconditionally would leave the reader unable to send for the rest of the session — and nothing would throw |
| **what to do with the choice** | consumer | nothing, if it wants the DOM write. Listen for `cm:mention` (`detail.value`) to own the state instead |

The runtime is in the library (unlike the composer's send behaviour) because
the roster is data and the token/caret arithmetic is not a design decision —
every hand-rolled attempt gets the caret and the commit-value wrong in the
same two ways.

### The image viewer

A native `<dialog>`, so the top layer, `Escape`, the backdrop and focus
trapping are the platform's. The runtime binds **one** delegate for the whole
document, so a timeline of a thousand thumbnails costs one listener.

```html
<figure class="cm-media">
  <button type="button" class="cm-media__zoom"
          data-cm-lightbox="full.png"
          data-cm-lightbox-target="lb"
          data-cm-lightbox-alt="A described image.">
    <img src="thumb.png" alt="" />
  </button>
</figure>
<dialog class="cm-lightbox" id="lb" aria-label="image viewer">
  <div class="cm-lightbox__body"><img class="cm-lightbox__img" src="" alt="" /></div>
  <button type="button" class="cm-lightbox__close" data-cm-close aria-label="Close">close</button>
</dialog>
```

- The thumbnail **is** the control: `.cm-media__zoom` drops its chrome so the
  button disappears into the picture, while keeping the keyboard and pointer
  reachable — which a bare `<img>` is not.
- `data-cm-lightbox-target` names the dialog. Without it the runtime takes the
  **first** `dialog.cm-lightbox` on the page, skipping specimens.
- `data-cm-lightbox-alt` describes the enlarged image. Falling back to empty
  keeps the `<img>` decorative rather than announcing a URL.
- **A `<dialog>` specimen needs an override or it paints nothing.**
  `dialog:not([open]) { display: none }` is a UA rule and does not care about
  `position: static`. `.cm-lightbox--spec` re-shows it as a bounded frame;
  the modifier is never set by the runtime, so it cannot reach a live viewer.

### Every class is rendered, and every rendered class is styled

Both directions are contract-tested against the **built** page
(`dist/index.html`), not the source:

- a class defined in the stylesheet and rendered nowhere is a failure. A
  class nothing renders is a promise nobody can check.
- a class rendered on the page and styled by no rule is a failure. This is
  the renamed-without-selector bug: the markup moves to a new name, the
  rule keeps the old one, and the element renders unstyled behind a green
  build.

Reading the built page is the whole point. Grepping the showcase source is
wrong twice over: `class:list` in an Astro component never puts the string
in `index.astro`, and a class named in a comment reads as alive. Every new
component ships with a specimen in the showcase for exactly this reason.

`.cm-tag` carries `max-width: 100%`, `min-width: 0` and
`overflow-wrap: break-word` so a long single word in a narrow column wraps
instead of pushing 26px past its row. It is `break-word` and not
`anywhere`: `anywhere` also shrinks min-content sizing and splits `.cm-*`
identifiers mid-token.

#### Utilities: scroll-fade + shimmer

**`.cm-scroll-fade`** (and **`-y`**, **`-x`**) masks a scrollport's own
edges off its OWN scroll position: `animation-timeline: scroll(self ...)`
maps scroll progress onto one registered number (`@property --sf-p` -
registration is what lets the gradient stops interpolate instead of
flipping), and the mask stops are `calc()` formulas over it. Crisp edge
at rest, both edges mid-scroll, sharp end at the end. No scroll
listeners exist anywhere in the runtime for this - the scroll IS the
timeline.

- Modifiers: `--t` / `--b` / `--l` / `--r` (and logical `--s` / `--e`)
  pin one side's fade off; `--4` `--8` `--16` `--32` are px steps;
  `--none` removes the mask entirely. Sizes otherwise come from
  `--fade-size` (default `min(12%, 40px)`, shadcn's 12% with the 40px
  cap) - a static stylesheet cannot know an arbitrary
  `scroll-fade-<n>` class, so the custom property is the real knob.
- The mask exists only while the timeline drives it: every fade length
  is multiplied by a second registered number, `--sf-on`, which only the
  running animation sets to 1. A box whose content fits (its scroll
  timeline is inactive), an engine without `animation-timeline`, and
  reduced motion all get no mask at all, so a fade never covers the
  last column of a table that does not scroll. `.cm-table-wrap` now wears
  `.cm-scroll-fade-x`, replacing the hardcoded static gradient.
- Composition is the point: the scrollarea specimen is
  `.cm-scrollarea .cm-scroll-fade` - the box from one, the edges from
  the other.
- The fade is paint, not reachability: the scrollport still needs
  `tabindex="0" role="region" aria-label="…"` (see the scroll area above),
  or a keyboard user can see the faded edge and never scroll to it.

```html
<div class="cm-scrollarea cm-scroll-fade" tabindex="0" role="region"
     aria-label="Recent activity" style="--scroll-h: 12rem">...</div>
```
- Under `prefers-reduced-motion` the timeline stops (`animation: none`,
  listed in the single RM block) and the mask goes with it: a mask
  frozen at its rest state would hide the end edge even at the scroll
  end. The scrollbar is still the affordance. Keep the timeline
  and the shorthand in SEPARATE rules - the minifier folds them
  together and WebKit then rejects the whole declaration.

**`.cm-shimmer`** sweeps a highlight derived from `currentColor`
(`color-mix` toward `--accent-bright`, the theme's strongest ink) across
`background-clip: text` glyphs. The gradient is solid `currentColor`
outside the sweep, so text is fully readable at every frame - the sweep is
an addition, never the thing keeping the words alive. The glyph fill is
hidden with `-webkit-text-fill-color: transparent` and `color` is left
alone, so `currentColor` stays the ink: put the class on an element whose
own rule sets a colour (a marker's content, an uploading attachment title)
and that colour becomes the ink of the sweep. Modifiers `--once`, `--reverse`, `--none`;
knobs `--shimmer-duration` (2s), `--shimmer-spread`, `--shimmer-angle`.
The whole rule sits behind `@supports (background-clip: text)` - an
unsupporting engine keeps plain readable text instead of invisible
transparent text - and the animation is listed in the single
reduced-motion block.

### Validating forms

`form[data-cm-validate]` opts a form into native-first validation: the
browser's own `checkValidity()` reads the constraints the author wrote
(`required`, `type`, `pattern`) and the runtime renders them the way
shadcn's forms guide documents them - `aria-invalid` on the control,
`data-invalid` on the `.cm-field` wrapper, the platform's message
unhidden in `.cm-field__error` (whose id `cmInitFields` already merged
into `aria-describedby`), focus moved to the first offender, and a
polite live-region count of what needs attention.

- Modes map to the guide's table: default `submit` (onSubmit),
  `data-cm-validate-mode="blur"` (onBlur), `"input"` (onChange).
- `novalidate` silences the browser's own bubbles so this display is
  the single voice; nothing re-implements an email regex.
- Success fires a toast (override with
  `data-cm-validate-toast="..."`); `reset` clears every mark after the
  platform restores the values.

### Chat: bubble, message, marker

The conversation family is **pure composition** - no runtime, no script.
`cm-bubble` is the surface: seven tones (the base class *is* the strong
default; `--secondary --muted --tinted --outline --ghost --danger`), sizes
to content up to `--bubble-max` (80% of the row, their documented cap),
and `--ghost` drops the frame *and* the cap for full-width assistant text.
Tones are border and ink treatments, never hues - the docs themselves say
to pair variants with text or alignment, and the house takes that
literally. `--danger` carries the same double-rule mark as
`cm-btn--danger`. `cm-bubble--end` flips a bubble to the user's side.

Reactions (`cm-bubble__reactions`, `--end` to anchor the other side)
overlap the bubble edge with negative space, exactly as their layout note
describes. Label the row `role="img"` with one `aria-label`: a screen
reader announcing a row of emoji glyph by glyph is noise. Interactive
bubbles are REAL links or buttons - put `cm-bubble__content` on the
anchor and the text becomes the accessible name.

`cm-msg` is the row: the avatar anchors to the **bottom** of the message,
the body carries header / bubble / footer, and `--end` flips the columns,
the body alignment, and the footer's actions together (the footer follows
the message side). `cm-msg-group` stacks consecutive same-sender rows;
earlier rows carry an **empty** `cm-msg__avatar` so the avatar rhythm
holds. `cm-msg__action` is the bare footer button (copy, retry).

`cm-marker` is the system note: inline and centered by default,
`--border` for a full-width status row, `--separator` for a labeled
divider. The icon slot is `aria-hidden` in the markup; the row itself is
presentational, so the author supplies the role (`role="status"` for
streaming). It composes with the utilities: `.cm-shimmer` on the content
sweeps "typing..." text.

### Message scroller

The transcript frame completes the chat family. `cm-scroller` is a
labelled, keyboard-focusable scroll region (`role="region"`,
`aria-label`, `tabindex="0"`) whose `data-scrollable` tokens drive
everything: the status line, the pill, and the jump buttons - a button
with nothing to scroll toward goes `inert` with `tabindex="-1"` and
`data-active="false"`, so it never becomes an extra focus stop. Rows
carry `data-message-id` (addressable from the outline via
`scrollToMessage`, which parks a row near the top with a peek of the
previous turn) and ship `content-visibility: auto` so off-screen rows
skip paint work while staying selectable and announceable. The content
is a `role="log"` with `aria-relevant="additions"`. State mirrors
exactly where their docs say styling should read it:
`data-scrollable`, `data-following` (the live edge pins growing content
while you are on it), and `data-current-anchor` (the anchored turn,
kept after it scrolls above the viewport). Visible-row tracking runs
only while something subscribes - the outline does, with an
IntersectionObserver, and marks rows on screen.

```html
<div class="cm-scroller" data-cm-scroller data-track-visible data-start-at-end>
  <div class="cm-scroller__bar">
    <span class="cm-scroller__status" data-scroller-status>live edge</span>
    <span class="cm-scroller__bar">
      <button class="cm-btn cm-btn--sm" type="button" data-scroller-start
              data-active="false" tabindex="-1">jump to start</button>
      <button class="cm-btn cm-btn--sm" type="button" data-scroller-end
              data-active="true">jump to latest</button>
    </span>
  </div>
  <div class="cm-scroller__viewport" role="region" aria-label="Messages"
       tabindex="0" data-scrollable="">
    <div class="cm-scroller__content" role="log" aria-relevant="additions">
      <div class="cm-scroller__item cm-msg" data-message-id="m1" data-scroll-anchor>…</div>
      <div class="cm-scroller__item cm-msg" data-message-id="m2">…</div>
    </div>
  </div>
  <div class="cm-scroller__bar">
    <button class="cm-btn cm-scroller__pill" type="button" data-scroller-pill
            hidden>1 new message - jump to the live edge</button>
  </div>
  <div class="cm-scroller__outline">
    <span class="cm-scroller__outline-title">transcript outline</span>
    <button class="cm-scroller__link" type="button" data-jump-to="m1">deploy the branch?</button>
  </div>
</div>
```

| hook | on | what the runtime does with it |
|---|---|---|
| `data-cm-scroller` | the frame | binds the scroller once (guarded), and is the scope every hook below is looked up in |
| `.cm-scroller__viewport` | the scroll box | the element that scrolls. Required: without it the frame is left alone. It carries `role="region"`, an `aria-label` and `tabindex="0"` so a keyboard reaches it |
| `.cm-scroller__content` | inside the viewport | the rows; its growth is what pins the live edge (ResizeObserver) |
| `data-scrollable` | viewport (written) | `start`, `end`, both or empty: which ways there is more to scroll |
| `data-following` | frame (written) | `true` while the reader is on the live edge, so new content keeps them there |
| `data-current-anchor` | frame (written) | the `data-message-id` of the anchored turn at the top of the viewport |
| `data-message-id` | a row | the row's address for `scrollToMessage(id)` and `data-jump-to` |
| `data-scroll-anchor` | a row | marks a turn that can become the current anchor |
| `data-scroller-start` / `data-scroller-end` | a button | jump to the first / the latest message; `inert` + `tabindex="-1"` + `data-active="false"` while there is nothing that way |
| `data-scroller-pill` | a button | shown (`hidden` removed) while the reader is away from the live edge; click jumps there |
| `data-scroller-status` | any text | rewritten with where the reader is ("up only - at the latest message") |
| `data-jump-to="<id>"` | a button, anywhere in the frame | click scrolls that row into view; the link for the current anchor gets `aria-current="true"` |
| `data-track-visible` | the frame | opt-in: an IntersectionObserver marks each `data-jump-to` whose row is on screen with `data-visible="true"` |
| `data-start-at-end` | the frame | open at the live edge, with no flash of the top |

`frame.__scroller` exposes the same commands to script: `scrollToMessage(id)`,
`scrollToStart()`, `scrollToEnd()`, `atStart()`, `atEnd()`.

### Message list

`cm-msglist` is the flat timeline the chat family renders when the
transcript reads as a LOG rather than a stack of turns: the day divider
`.cm-msglist__day`, a four-track row, continuation rows that drop their
header, the unread rule `.cm-msglist__unread`, a mention and a system
note. It lives INSIDE `.cm-scroller` and
owns none of that frame - the labelled viewport, the `role="log"`
content and the `data-message-id` addressing are the scroller's, which
is why every row also wears `cm-scroller__item` and keeps
`content-visibility: auto`.

```html
<div class="cm-msglist">
  <div class="cm-msglist__day" role="separator"><span class="cm-msglist__daylabel">Today</span></div>
  <article class="cm-scroller__item cm-msglist__msg" data-message-id="m1">
    <span class="cm-msglist__gutter"><time datetime="2026-10-10T11:12">11:12</time></span>
    <span class="cm-avatar cm-msglist__avatar" aria-hidden="true">AB</span>
    <div class="cm-msglist__main">
      <header class="cm-msglist__meta"><span class="cm-msglist__author">alex</span>
        <time class="cm-msglist__stamp" datetime="2026-10-10T11:12">Today at 11:12 AM</time>
        <span class="cm-msglist__sent cm-msglist__sent--seen">Seen</span>
      </header>
      <div class="cm-msglist__text">branch is cut - review the migration step.</div>
        <div class="cm-msglist__reactions">
          <button class="cm-msglist__reaction" aria-pressed="false">👍 <span class="cm-msglist__count">2</span></button>
          <button class="cm-msglist__reaction cm-msglist__reaction--mine" aria-pressed="true">🚀 <span class="cm-msglist__count">1</span></button>
      </div>
    </div>
    <div class="cm-msglist__actions"><button class="cm-icon-btn" aria-label="Add a reaction">+</button></div>
  </div>
</div>
```

A row is `.cm-msglist__msg`. Inside it: `.cm-msglist__gutter` (the
timestamp column), `.cm-msglist__avatar` composing `.cm-avatar`, and
`.cm-msglist__main`, which holds the `.cm-msglist__meta` line - the
`.cm-msglist__author` beside its `.cm-msglist__stamp` - over the
`.cm-msglist__text` and a `.cm-msglist__reactions` row of
`.cm-msglist__reaction` chips, each carrying its `.cm-msglist__count`.
A continuation row has no header, so its time lives in the gutter as
`.cm-msglist__hoverstamp`; the day divider labels itself with
`.cm-msglist__daylabel` and the unread rule with `.cm-msglist__unreadlabel`.
The row's modifiers are `.cm-msglist__msg--grouped`,
`.cm-msglist__msg--mention` and `.cm-msglist__msg--system`; the
reader's own chip is `.cm-msglist__reaction--mine`.

`.cm-msglist__sent` is delivery state and belongs to the reader's OWN
rows: it rides the meta line, which is where a row already says when it
was sent, so that is where it says whether anyone has seen it. It is
text rather than a tick - a tick is unreadable at `--text-micro` and
silent to a screen reader, and this is a state that has to survive
both. Absent, not empty, when nothing is known: a row nobody has read
has no state to announce. `.cm-msglist__sent--seen` is the one that
settles, at `--ink` against the dim meta.

Media rows sit in the same `main` column as the text: an image is
`.cm-msglist__media` (a `<figure>` capped to `--measure-narrow`, hairline
frame, no radius), a file is `.cm-msglist__file` (a chip capped to
`--measure-title` with `.cm-msglist__filetitle` and
`.cm-msglist__filenote`). The chip is a real link so a file opens without
a second reader.

A row that carries formatted text puts `.cm-msglist__md` on its
`.cm-msglist__text`. It exists because `.cm-prose` is the WRONG shape
for a message: `.cm-prose` is a long-form reading column that owns
heading marks (`h2::before '## '`), a table and a `--measure` cap, and a
row is none of those. What `.cm-msglist__md` adds is only what inline
chat text needs, and it is deliberately flat:

- a **link** keeps the `--tap` floor. `.cm-inline-link` already carries
  it, but that rule is registered against `.cm-prose a`, so a row outside
  a prose container would fall back to the bare-`a` treatment and could
  not be reliably hit on a phone. The rule is repeated so the class is
  self-sufficient; the negative margin is what stops the floor from
  opening the row's line spacing.
- **inline code** is a chip - mono, a hairline box, `--text-xs` floored
  at `--min-font` - because monospace alone does not separate code from
  the words around it at a glance.
- a **code block** (`pre`) wraps and caps at 10rem rather than growing
  the row forever, and the scope states NO width: the row grid's
  `min-width: 0` is what keeps it inside the column.
- a **blockquote** is a left rule, not a box - a framed quote would draw
  a second frame inside a row that already has one.
- **`.cm-msglist__mention`** marks a mention with weight and a pill
  rather than a hue. A hue is the one signal that does not survive a dark
  theme, greyscale print or a red-green colour deficiency, and the text
  inside must still clear AA at `--min-font`.

Sharp corners only: the chat family carries no radius, which is why the
code chips here use no `border-radius` even though `--radius-sm` is `0`.

The row grid is `--msglist-gutter` (the timestamp column) ·
`--msglist-avatar` (the avatar column) · the message · a **reserved**
`.cm-msglist__actions` track. Every part is placed explicitly on its
track rather than left to auto-flow, so the grid still lines up when a
row ships fewer children than its neighbour:

```html
<div class="cm-scroller__item cm-msglist__msg cm-msglist__msg--grouped" data-message-id="m2">
  <span class="cm-msglist__gutter"><time datetime="2026-10-10T11:13">11:13</time></span>
  <span class="cm-msglist__avatar"></span>
  <div class="cm-msglist__main"><div class="cm-msglist__msg">
    <p class="cm-msglist__text">continuation - no header, so the gutter stamps it.</p>
  </div></div>
</div>
```

- **`cm-msglist__msg--grouped`** omits the header and tightens the
  block padding. The **empty `.cm-msglist__avatar`** is not decoration:
  it is the element that keeps the message column where the row above
  put it, and the row grid would land correctly with it missing only by
  luck of auto-placement. Ship it on every continuation row.
- **`cm-msglist__msg--mention`** carries a mark AND a tint - a 2px
  `border-inline-start` with the padding it eats handed back, over a
  `--panel-nested` surface. Colour never carries the meaning alone, and
  the border must not slide the message column against its neighbours.
- **`cm-msglist__msg--system`** collapses the row to one full-width
  track and holds a `.cm-marker` (bordered, separator or inline) -
  compose the marker, do not write a second system-note style.
- **`cm-msglist__reaction--mine`** is the reader's own reaction: a
  heavier edge and a raised fill, plus `aria-pressed="true"` on the
  button, so the state is announced rather than implied. The count is
  always real text in a `.cm-msglist__count` span - selectable,
  copyable, never generated by `content:`.
- **Timestamps: one stamp per row.** Both stamps exist in the markup
  (`.cm-msglist__gutter` and the `.cm-msglist__meta` line) and CSS
  chooses which paints: an ungrouped row is stamped by its meta line
  and its gutter goes `visibility: hidden`, a grouped row has no header
  so its gutter stamps it. Author the gutter on EVERY row and let the
  rule decide - two visible stamps on one row is the bug.
- **`.cm-msglist__reply`** is a reply quote: the message this one answers,
  shown above its text inside `.cm-msglist__main` so it lines up under the
  author rather than under the gutter. `.cm-msglist__replyname` is the
  anchor the reader scans for; `.cm-msglist__replypreview` takes what is
  left and is **ellipsised, not wrapped** - a long quote must never push
  the real message out of the first screenful.
- **The action toolbar is ONE button**, and it ships `opacity: 0;
  pointer-events: none` in a column that already exists. It returns on
  `:hover` and on `:focus-within`. The column is the point: revealing
  it by adding a track is what makes the text jump when the pointer
  arrives, and `display: none` is what would take the button out of the
  tab order and leave the reveal for a keyboard that can never fire it.

**Grouping is the consumer's job** - CSS styles, the consumer groups.
A row is `cm-msglist__msg--grouped` when it follows a row from the
same author within ~5 minutes (the usual window; pick your own and
stick to it); `.cm-msglist` never inspects an author, a clock or a
message body, and ships no script that could. The library's whole
responsibility is that the grouped row it is handed aligns with the
ungrouped one above it.

### Attachment and questionnaire

`cm-attach` is the composed file card - media, content, icon-only
actions, a full-card `cm-attach__trigger` that paints above the content
but below the actions (so activating the card never steals a click from
`remove`), five upload states where in-progress titles **shimmer** and
`error` is the house double-rule with the reason kept in text, three
sizes, two orientations, an image variant, and a snapping
`cm-attach-group` that composes `cm-scroll-fade` from the batch-15
utilities. The questionnaire (`data-cm-quiz`, bound by `init` and the
late-markup observer) is a one-question wizard over a real form:
`fieldset`+`legend` per item, a named progressbar, native radio and
checkbox keyboard, a freeform answer beside fixed choices, letter and
number shortcuts, an explicit skip on optional items, validation that
jumps to the first unanswered required item and focuses an answer
control, and a submit that toasts and wipes with a full `form.reset()`.
Successful navigation focuses the new legend; failed validation keeps
focus in the field that failed. The letter shortcuts stand down while the
reader is typing: a keydown in a text input, a textarea, a select or a
contenteditable (or mid-composition) is text, so typing "bd" in the free
answer no longer ticks "b" and then "d". The binder guards on
`data-cm-quiz-bound`.

### Dropdown depth

The menu already anchors as a `[popover]`, steps with the arrow keys and
honours `aria-disabled`; this slice adds the item kinds shadcn documents
alongside it. A **submenu** item owns a nested popover - `aria-haspopup` +
`aria-controls`, opened by Right or Enter, closed by Left, which returns
focus to the parent row (the reader's way back is the parent, not Escape
guessing). Hover opens it too, but only while a menu is already open, so a
pointer crossing the trigger cannot flicker panels on the way. **Checkbox
and radio items** (`role=menuitemcheckbox` / `menuitemradio` with
`aria-checked`) sit in the same arrow-key list as plain items and are
stepped over without flipping; radio is the APG exception where moving the
selection is the point. The **icon slot** is fixed width and carries the
check or dot glyph itself, so a toggle never shifts the label column. The
**shortcut** hint is right-aligned and `aria-hidden` - "rename Ctrl R"
read aloud is noise. **Typeahead** walks to the next item starting with
the typed characters, wrapping, on a buffer that resets on any other key.

**Placement** is the piece CSS cannot express: in the top layer a nested
panel's insets resolve against the document, so percentage anchoring put
the submenu at the viewport's left edge, *on top of its own parent* - the
vision pass caught it after 560 tests had read `openSubmenu` and none of
them could. The submenu goes through the mechanism every panel already
uses, `anchorPopover`'s submenu branch: `position: fixed`, right of the
host panel, level with its owner row, flipped to the other side or
clamped flush inside the viewport when 320px leaves no room beside it.
Pins are per-popover - opening a submenu used to evict its own parent's
scroll pin, leaving the parent still while the page scrolled under it.
**Left** closes one level per press: deepest open child first, then the
menu itself, the owner row found through `aria-controls` and falling back
to `popovertarget`, so the library never depends on markup it does not
own. Every `onX` handler is asserted to be bound - the Arrow keys were
dead for one build because a `document.addEventListener` line went
missing in a refactor, and nothing noticed.

No runtime was added for any of it: the handlers are delegated from the
document, so a menu re-rendered by a consumer keeps working.

### Data table depth

`Table + sort` was a grid; this is the tool around it. The same section
now carries the four controls shadcn's DataTable is built from.
**Filtering** is a delegated `input` on `data-cm-filter` - bare is the
global search, a column id scopes it to that column - live with no
debounce, because a stale frame between keystroke and row is a lie the
count line would repeat. **Pagination** disables both ends from the same
page math the footer prints, keeps the reader's position when the page
size changes (kept, then clamped: page 3 at size 10 becomes 2 of 2 at
size 20, never a kick back to page one under them), and hides
first/last below 760px - the same call shadcn makes - while next/prev
stay. **Column visibility** is a menu of `menuitemcheckbox` rows that
stays open for multi-toggle and flips on Space as well as click; cells
are matched by `getAttribute`, so a column id with a quote in it cannot
break a selector. **Selection** writes `aria-selected` onto the row -
state in the DOM, so a tbody a framework rewrites wholesale keeps every
row's state - and the count line reads selected-*among*-filtered while
the header box covers the current page: the two models shadcn prints.

**One refresh per scope:** filter, sort, page, size and selection all
decide the same two things - which rows show, what the footer says - so
every handler ends in the same pass instead of redrawing its own half.
The bug this needed the hard way: that pass writes the page index back
as `data-cm-page` on the *table*, and the page handler looked for
`closest('[data-cm-page]')` - which matched the table from every click
inside it. A stray refresh ran between select-all's native toggle and
its change event and unchecked the box again, so filtering, paging and
sorting all worked while "select all" silently did nothing. The control
selectors are `button[data-cm-page]`, element-qualified, in both sites,
and the harness clicks the box for real and asserts the checked state
HOLDS.

No runtime per control: every listener is on `document`, so a filter
input a consumer appends at runtime and a tbody replaced wholesale both
keep working - the harness proves both, and the class-coverage audits
caught the rows-per-page label rendering unstyled on first pass.

**Proof:** suite 564/0 (2 new contracts);
`tests/verify-data-table.py` drives it all in WebKit at 402x667: 36/36;
`tests/mutate-data-table.py`: 34/34 killed, 0 survived - including the
select-all killer reverted as pattern 1.

The markup, cut down to one row (the `#data-table` specimen is the full
version):

```html
<section data-cm-datatable>
  <div class="cm-table__bar">
    <input class="cm-input" type="search" data-cm-filter aria-label="filter rows">
    <button type="button" class="cm-btn cm-btn--sm" popovertarget="dt-cols"
            aria-haspopup="menu">columns</button>
    <div class="cm-dropdown__menu" id="dt-cols" popover role="menu" aria-label="toggle columns">
      <button type="button" class="cm-dropdown__item" role="menuitemcheckbox"
              aria-checked="true" data-cm-col="status">status</button>
    </div>
  </div>
  <div class="cm-scroll-fade-x cm-table-wrap">
    <table class="cm-table" data-cm-sort data-cm-size="10">
      <thead><tr>
        <th class="cm-table__check" scope="col">
          <input type="checkbox" data-cm-selectall aria-label="select all rows on this page">
        </th>
        <th scope="col" data-col="status">status</th>
        <th scope="col" data-col="size" class="cm-table__sortcol cm-table__num" aria-sort="none">
          <button type="button" class="cm-table__sort">size kb</button>
        </th>
        <th scope="col"><span class="cm-sr-only">actions</span></th>
      </tr></thead>
      <tbody>
        <tr aria-selected="false">
          <td class="cm-table__check"><input type="checkbox" data-cm-select aria-label="select oem-ui"></td>
          <td data-col="status"><span class="cm-chip cm-chip--ok">live</span></td>
          <td class="cm-table__num" data-col="size">412</td>
          <td><button type="button" class="cm-table__action" aria-label="oem-ui actions">actions</button></td>
        </tr>
        <tr data-cm-empty hidden><td colspan="4">no results.</td></tr>
      </tbody>
    </table>
  </div>
  <div class="cm-table__foot">
    <span data-cm-selcount aria-live="polite">0 of 23 rows selected</span>
    <select data-cm-pagesize class="cm-select" aria-label="rows per page">…</select>
    <span data-cm-pageinfo>page 1 of 3</span>
    <button type="button" class="cm-btn cm-btn--sm" data-cm-page="prev" aria-label="previous page">&#8249;</button>
    <button type="button" class="cm-btn cm-btn--sm" data-cm-page="next" aria-label="next page">&#8250;</button>
  </div>
</section>
```

| hook | on | what it does |
|---|---|---|
| `data-cm-datatable` | a wrapper around bar + table + foot | the scope: every control below finds its own table inside it, so a page can hold several |
| `data-cm-filter` | an input | bare: a global search across every cell. `data-cm-filter="<col>"`: that column only. Substring, case-insensitive; a row must pass every filter in the scope |
| `data-col="<col>"` | a `th` / `td` | names the column a cell belongs to, for a column filter and for column visibility |
| `data-cm-col="<col>"` | a `menuitemcheckbox` | shows or hides every `[data-col="<col>"]` cell from its `aria-checked` |
| `data-cm-select` | a row's checkbox | toggles `aria-selected` on its `tr` (the state lives on the row) |
| `data-cm-selectall` | the header checkbox | selects or clears the rows on the CURRENT page; checked / indeterminate follow the page |
| `data-cm-selcount` | any text | rewritten "N of M rows selected", counting selected rows among the FILTERED ones |
| `data-cm-size` | the `table` | rows per page (default 10) |
| `data-cm-pagesize` | a `select` | writes its value into `data-cm-size` |
| `data-cm-page` | the `table` (written) | the current page index, 0-based |
| `button[data-cm-page="first\|prev\|next\|last"]` | a button | moves the page; disabled at the matching end. Element-qualified on purpose (see above) |
| `data-cm-pageinfo` | any text | rewritten "page N of M" |
| `data-cm-empty` | a full-width `tr` | shown only when the filters leave no rows |
| `data-cm-sort` + `button.cm-table__sort` | the `table`, a `th` | the sortable columns (see "Sortable columns") |

### Sidebar

shadcn's Sidebar is a layout, not a widget: a panel that knows which
side it is on, what it collapses to, and whether it is a sheet yet -
and every one of those facts is an *attribute*, so opening is one
`setAttribute` and the CSS does the rest. The scope (`data-cm-sidebar`)
owns the five knobs the docs carry as props: `data-side`, `data-variant`,
`data-collapsible`, open state, and its phone-sized twin
(`data-mobile-open`).

On the desktop the **rail** on the panel's edge clicks to collapse
(icon mode: labels step aside, `aria-label` keeps the name) and drags to
resize - anchored at the press and signed by `data-side`, so a drag
never reads a width that a CSS transition is mid-way through painting.
`⌘B` / `Ctrl+B` is wired through one delegated keydown, the same path
`⌘K` already takes, and editors keep their B. Groups and submenus are
**disclosures** - `aria-expanded` and `hidden` move together, and the
markup is honest with no JS at all - so this component never re-enters
the placement machinery it does not own. At 767px the same panel
becomes a **sheet** over a scrim, which is why the trigger starts
itself with `aria-expanded` off the *viewport*: a phone's sheet is
closed even while the state attribute still reads a desktop `expanded`.

Two things the proof found that the code did not say out loud. The
drag grows the panel *under the pointer*, so the cursor crosses a menu
link mid-gesture, WebKit starts a native link-drag, and the pointer
stream dies with no `pointerup` and no `pointercancel` - the resize
froze at whatever width the last delivered move computed (measured:
+40 of an intended +80). The rail gesture now vetoes the native drag it
would otherwise trip over. And the phone inset inherited the engine's
own 20px `main` margin - a fresh `<main>` in the console shows it -
so the inset zeroes its own box instead of trusting the UA sheet.

**`.cm-sidebar__badge--mention`** is the one badge that has to outrank
the channel it sits on: it is an obligation, not a status. It is marked
by weight and the ink rather than by a second fill, because forced
colours drops the distinction between two fills and a mention nobody
can see is a mention nobody answers.

`tests/verify-sidebar.py` drives the whole surface at 1280 and 402;
`tests/mutate-sidebar.py` seeds 44 faults. The first proof run came
back 41/44, and all three survivors were oracle holes rather than
escapes: the desktop offcanvas was never driven (only its phone-sheet
cousin), the icon-mode check counted labels leaving without asserting
that what stays *centers*, and the group disclosure was driven by
`querySelector('[data-cm-sidebar-group]')` - the first match - so a
rename on group 1 slid the selector to group 2, which still routes. The
harness now drives each disclosure by the panel its button *owns*
(`aria-controls`, the contract a rename cannot touch), and the suite
pins every group label as routed, counted rather than sampled. Re-run:
44/44 killed.

### Select, tabs, accordion: depth

The three were in the catalog as classes; this batch is the behavior
shadcn documents, feature by feature.

**Select** is `.cm-dropdown` wearing a value. `setRadio` - the one
function the pointer and the keyboard already shared - now mirrors the
picked label into the trigger and retires the placeholder, so a select
whose trigger never shows the selection is no longer a menu. The
opt-in is structural: only a trigger carrying the value/placeholder
pair is written, which is why the toolbar's density menu and every
other radio menu are untouched. The panel opens with the **checked
row over the trigger** (`data-cm-align-item` opts in, and the step
lives inside `anchorPopover`, the single placer, so scroll re-pins are
idempotent). Long lists **scroll inside the panel** - `max-height:
60vh`, `overflow-y: auto`, `overscroll-behavior: contain` - and the
placer pins the panel to the viewport floor when neither side fits.
A radio pick retires the menu the way every native radio menu does;
arrow arrival does not, because browsing while open is the APG
pattern and the two doors are not the same door.

**Tabs** gained `data-orientation="vertical"`: the keydown reads it
once, Up/Down move (Left/Right keep working in both orientations),
and the list flips at any width. The vertical marker is a shared
transparent 2px left border - every row pays it, so selecting one
shifts nothing, and the selected row lights it from the ink token.
A **disabled tab** is skipped by every door: the wrap-around walk,
Home/End, and the click handler all step over it, and `selectTab`
refuses a disabled target as the shared invariant. Bind-time
normalisation prefers the selected *enabled* tab, so a frozen tab the
author marked `aria-selected` is overruled rather than trusted.

**Accordion** kept its platform story - exclusive single-open is the
native `name` attribute, drop `name` and several stand open together -
and gained the one thing `<details>` has no attribute for: an
**`aria-disabled` summary is frozen by a veto** at the summary itself.
`preventDefault` in one capture-phase listener kills both the pointer
click and the click the engine fires for Space/Enter; there is no
second toggler, because a `toggle` veto would fight the platform's own
`name` closing and loop.

Proof: suite 584/0 · `tests/verify-select-tabs.py` 40/40 ·
`tests/mutate-select-tabs.py` 45 patterns, killed=45 survived=0. The
first proof run found an oracle hole of its own - the harness had no
nonzero exit, so every kill only it could see would have been
recorded as a survivor. The run was aborted, the half-eaten tree
restored from git, the exit path added, and the proof re-run from a
clean build.


### Navigation menu depth

The bar shipped in the navigation-menu batch with panels, a drawn
chevron and a measured indicator; this batch is the behavior shadcn
documents on top of it.

**Delayed hover.** Hover a word for **200ms** and its panel opens;
inside an open bar the move to the next word is immediate, because the
delay is for *getting in*, not for walking. Leaving the bar starts a
**300ms grace** — the panel is a jump away, and a panel that vanishes
under the pointer mid-cross is a panel nobody can use — and then
closes **only what the hover opened**: `onNavmenuClick` releases
ownership, so a clicked panel is sticky until its reader dismisses it,
and the hover's own 200ms timer claims nothing on a panel that is
already open (the first wording did, and the harness caught it closing
a click-opened panel from under its reader). The gate is
`(hover: hover) and (pointer: fine)` read **at event time** — a media
query is state, and a bind-time capture is a lie the first time the
state changes — and the trigger's hover recolor moved under the same
media query in CSS, so the paint and the behaviour agree about what a
pointer is. Touch never enters the module.

**One shared viewport.** Both words point at ONE panel
(`data-cm-navmenu-viewport` on the bar, `data-cm-navmenu-content` on
each word naming a `<template>`), and the fill lives inside
`onPopoverToggle` — the single task every door runs through — so the
list lands in the same task the panel opens in, before paint.
`data-state="open"/"closed"` is the fingerprint (the house form:
`data-active` on the scroller, `data-checked` on the glyph), and a
close stamps **every** word false, because `popTrigger()` can only
ever find the first of two triggers sharing an id. The platform's
`popovertarget` invocation is a *toggle*, so a click on a different
word cancels it and swaps synchronously while the current word's click
still closes; the arrow walk fills, aria-moves and re-anchors in one
task — an unanchored swap is a panel sitting at the last word's
coordinates. The per-trigger panels still ship and still work; the
specimen carries both models.

**`data-orientation="vertical"`.** The list stacks from the
attribute — the same attribute the painter reads, so neither derives
the orientation from anywhere else — and `navPaintIndicator` now
writes both knob pairs (`--cm-navmenu-w/x` and `--cm-navmenu-h/y`);
the vertical indicator leaves the flex column and rides height/top.
One painter, two axes, no second mechanism.

Proof: suite 587/0 · `tests/verify-navmenu.py` 35/35 ·
`tests/mutate-navmenu-depth.py` 31 patterns, killed=31 survived=0
(the 23 batch-20 checks held; two were re-read when the specimen
grew to three bars — indicator counts are now per bar, because a
global count passes on a bar with two marks as long as another has
none, and the wrap oracle scopes its walk to the bar it means
rather than collecting every bar's words).

### Navigation menu submenu

A bar that opens panels could not nest. Radix's `NavigationMenu.Sub` lives inside Content and its docs say what it does — "Supports submenus" — and shadcn links Radix as its variant, with `delayDuration 200` and `skipDelayDuration 300`, which are the constants this bar already runs. A sub root is not a second component: it is a root nested in the parent's Content, with its own list, its own viewport and its own indicator, and the bar machinery is unchanged.

Markup is the same three parts, with `data-cm-navmenu-sub` marking the nested one:

```html
<div class="cm-navmenu cm-navmenu--sub" data-cm-navmenu data-cm-navmenu-sub
     data-cm-navmenu-viewport="nav-sub-viewport" data-orientation="vertical"
     role="group" aria-label="product submenu">
  <button class="cm-navmenu__trigger" role="menuitem" popovertarget="nav-sub-viewport"
          data-cm-navmenu-content="#nav-sub-tpl-depth" aria-haspopup="true">
    deep dive <span class="cm-navmenu__chev" aria-hidden="true"></span>
  </button>
  <div class="cm-dropdown__menu cm-navmenu__panel cm-navmenu__subpanel"
       id="nav-sub-viewport" popover data-cm-viewport data-state="closed"></div>
  <template id="nav-sub-tpl-depth">…</template>
</div>
```

**Inside a `role="menu"` panel the sub root is a `group` and its words are `menuitem`s.** A menu may own only items and groups of items (APG menu pattern), so a nested `role="navigation"` there is a broken accessibility tree — axe `aria-required-children`, critical — and a word that is not an item is one the panel's arrow walk never reaches (measured: ArrowDown cycled the three links and skipped "deep dive", which only Tab could find). As items, the words join the parent panel's Up/Down walk, and ArrowRight on an open word still steps into its submenu.

Three things follow from a bar being able to nest, and all three are load-bearing:

**Every own-element read is scoped.** A bar that contains another bar cannot ask `bar.querySelector('.cm-navmenu__trigger')` and get its own rows — it gets the nested ones too, and the walk, the spy, the idle gate and the indicator all read the wrong bar's state. `navOwn(bar, selector)` filters to `el.closest('[data-cm-navmenu]') === bar`, and every trigger and mark read goes through it.

**Placement asks the submenu's owner for its own word.** A panel opened from a top-level trigger is anchored under the bar; a nested one is anchored to the word that opened it, beside it where there is room and below it on a phone. Asking `aria-controls` alone leaves the owner `null` and the panel hangs off the parent's top-left corner — measured at 402px, a word at y=488 with its submenu at y=196, straight over the parent's own links. The sub panel is also narrower than the panel it hangs off (16rem against 20rem): a second full-width wall stacked on the first buries the page it sits over.

**A hover record cannot decide a hover.** `__cmNavHoverLast` remembers the last hovered word and is cleared only by a `pointerout` whose target is itself a trigger — a pointer that leaves for the bar's own padding, or for the sticky header, or leaves the window, never produces one. Measured in WebKit: a word whose panel a click had closed was then dead to the pointer for the rest of the session, because a second guard answered the same keypress with the bare record and every later hover returned before the 200ms timer could re-arm. The arrival is answered once, about what the hover **did** — a timer pending, or this word's panel open — and the one thing that legitimately holds a word is a click, scoped to while that click's own panel is open.

**Keyboard.** ArrowDown on an open top-level word moves focus into its panel's first row (the `into` branch now runs before the bar's "no next word" bail-out, which used to swallow it). ArrowRight on an open nested word steps into the submenu's first row; on an outer word it still roves sections, because a key has one meaning per bar. ArrowLeft is the dropdown's: from inside a submenu it closes it and returns to the row that owns it, and a second press steps out to the parent word — one level per press.

**Proof:** suite 587/0 · navmenu 52/52 stable 3/3 · mutation 11/11 killed, one pattern cut as a mutation-proved equivalent and documented in `tests/mutate-navmenu-sub.py` · select-tabs 40/40 · sidebar 34/34. The mutator's first run is what found the hover bug above — it was shipped code, not a test weakness.

### Charts

shadcn's Chart is a wrapper over Recharts, and the parity gap it leaves is
not an API gap — it is a *behaviour* gap. This library's charts are drawn
in hand-rolled SVG with **no runtime dependency**: the axis ladder, the
path and arc generation, the hit-testing and the keyboard cursor are each
a few tens of lines, and the whole module is `chartMarkup()` in
`src/js/cli-mono.js`. Six types ship, all six documented by shadcn:
`area`, `bar` (grouped and stacked), `line`, `pie`, `radar`, `radial`.

**`.cm-chart`** is the container:

```html
<div class="cm-chart cm-chart--bar" id="reads"
     data-cm-chart data-cm-chart-type="bar" data-cm-chart-h="240"
     data-cm-chart-title="…" data-cm-chart-desc="…" data-cm-chart-state="idle">
  <style class="cm-chart__style">/* one property per series */</style>
  <div class="cm-chart__plot">
    <svg class="cm-chart__svg" viewBox="0 0 640 240" role="img"
         aria-labelledby="reads-title reads-desc" aria-describedby="reads-data"
         tabindex="0"></svg>
    <div class="cm-chart__tooltip" data-cm-chart-tip role="status"></div>
  </div>
  <ul class="cm-chart__legend" role="list">…</ul>
  <div class="cm-sr-only" id="reads-data">
    <table class="cm-chart__table">…</table>
  </div>
</div>
```

One function renders it — `chartMarkup({type, data, series, …})` — so the
specimens in the showcase and the runtime re-render after a resize are the
same bytes, and the parity of the built page is countable rather than
assumed.

**`.cm-chart__style` is shadcn's ChartStyle, in the house idiom.** A
presentation attribute cannot take a `var()`, so a token can only reach an
SVG path through a *rule*. The style block binds each series key to a
component-scoped property — `--cm-chart-reads: var(--chart-c1)` — and then
rewrites every mark that carries that key to read it, plus the
`url(#uid-g-key)` gradient ids the area fill needs. Two charts on one page
cannot collide, because the id carries the figure's own uid, and a theme
switch repaints every series with no script at all.

**Colour is five grey steps: `--chart-c1`…`--chart-c5`.** They are declared
per theme in `tokens.css` (light and dark carry different steps, not one
inverted set), and a consumer restyles a series by setting its
`--chart-c3` — nothing else. No hex appears anywhere in the chart's JS.

**The axis is a nice-number ladder, and the tooltip is exact.** Two
formatters on purpose: `chFmt` prints `6k` next to its neighbours where a
glance is the reading mode, and `chExact` prints `1,860` in the tooltip and
the data table, where a reader came for the figure. Measured on this page's
own specimen, the rounded one said `1.9k` about the month whose table row
reads `1,860` four inches below it.

**Sharp corners, and a chart does not join the exception list.** A bar is a
`<rect>`, a slice is an arc between two radii, a radar mark is a polygon —
all with `stroke-linejoin`/`stroke-linecap` left at `miter`/`butt`. The
sanctioned radius exceptions in this library are the radio, the spinner and
`.cm-term__dot`; a rounded bar is the one mark whose shape carries no data,
so rounding it costs meaning and buys nothing. The harness reads the
computed join and cap of every mark in every chart and requires none of
them to be round, rather than trusting the stylesheet to say so.

**Accessibility is three layers, not one attribute.** The `<svg>` is
`role="img"` with a `<title>` and a `<desc>` it names through
`aria-labelledby`, and it takes `tabindex="0"` so a keyboard reader can
reach it at all. Arrow keys move a cursor across the bands; the tooltip is
`role="status"` with `aria-live="polite"`, so the focused category and its
values are announced rather than only drawn. And behind both, a
visually-hidden **`.cm-chart__table`** carries every number the chart
draws — the same table the tooltip and the axis derive from, so the text
alternative cannot drift from the marks.

**Fit.** Measured in WebKit at 320/360/390/402/768/1280: every chart's box
stays inside the viewport (widest at 320 is 221.63px against a 320px
viewport), and the chart family adds no sideways scroll of its own. The
chart block in `components.css` sits *before* the stack-ownership block
and before `.cm-auth`, and its component-scoped properties are all written
`var(--x, default)`.

**The sparkline is the same family with the furniture removed.** One series,
no axes, no grid, no legend, no tooltip, no runtime: the points arrive in
the markup, so a hundred rows cost a hundred shapes and no script. It is
not a small `.cm-chart` — the chart owns a plot, a legend, a table fallback
and a script, and a hundred of those in a hundred cells is the defect the
component exists to avoid. The scale is computed in the component, because
an SVG's own coordinate system is the only thing that can place a point
*between* two samples; a flat series would divide by zero, so it gets one
unit of headroom and lands in the middle of the box, and an empty series
draws a hairline and the words "no data" rather than a flat line that would
claim "steady" for data that does not exist.

The series is drawn in the chart scale (`--chart-c1`, `--chart-c2` for
`dim`, `--chart-c4` for `muted`), never a new colour, so a sparkline and the
chart it was cut from cannot disagree about what the first series looks
like. The line is the mark that carries the meaning and clears 3:1 against
every surface it is drawn on in both themes (measured worst case: 12.98:1
dark, 15.98:1 light); the area is the 6% tint the chart gradient fades to
(`--accent-glow`), and a tint is not asked to clear 3:1 because the line
above it already carries the value. The height is `--spark-h`, and the
stroke is `vector-effect: non-scaling-stroke` so it stays 2px when the
viewBox is stretched to the cell. The last-value dot is the same ink drawn
as a zero-length line with a round cap, width `--spark-dot` and
`non-scaling-stroke`: a circle's `r` would be an ellipse once the viewBox
is stretched (about 9.6x3.2px in a 300px cell), and the dot is round at
120px and 300px alike.

**A sparkline has no text in it, so its name and its trend are required
props.** `label` is the accessible name and `summary` is the trend in
words; ONE wrapper carries both as `role="img"` named
"`label`: `summary`", the `<svg>` and the visible "no data" text are
`aria-hidden`, and a visually hidden copy of the summary sits inside the
wrapper — a reader who cannot see the line still hears "trending down,
from 412 to 210", not the word "image" twice. The empty state is the same
form: a centred hairline (`.cm-spark--empty .cm-spark__line`, which the
empty branch really renders) beside the words "no data". In forced colors
the line and dot take `CanvasText` and the area takes `Canvas`, so the
mark survives the mode that drops every fill.

Class table: `.cm-chart` and its `--bar` / `--pie` / `--radar` /
`--radial` variants; `.cm-chart__plot`, `__svg`, `__style`, `__grid`,
`__grid--vertical`, `__tick`, `__tick-label`, `__line`, `__area`,
`__stop`, `__bar`, `__bar--stacked`, `__slice`, `__slice--active`,
`__ring`, `__radar`, `__spoke`, `__marker`, `__cursor`, `__hit`,
`__tooltip`, `__tip-title`, `__tip-row`, `__tip-dot`, `__tip-name`,
`__tip-val`, `__legend`, `__legend-item`, `__legend-dot`,
`__legend-label`, `__table`.

The sparkline block adds `.cm-spark`, `.cm-spark__svg`, `__line`, `__area`,
`__dot`, `__label` and the `--dim` / `--muted` / `--empty` modifiers.

Proof: suite 587/0 · `tests/verify-chart.py` 65/65 (stable across three
consecutive runs) · `tests/mutate-chart.py` 7 patterns, killed=7
survived=0. The mutation sweep found two real defects worth naming, both
in the harness: one claim compared a "4k" label against a tallest value
that had also been divided by 1000, so a top tick of 4k under a tallest of
4,180 passed as "above"; and the sideways-scroll check never waited for
the smooth scroll, so it read frame 0 and called the page unscrollable
while a hand probe moved it 146px. Both fixed, both measured, both in the
commit messages.

## shadcn/ui parity status

The standing goal is component parity with
[shadcn/ui](https://ui.shadcn.com/docs/components) in the established
theme. The catalog is 66 components as of this writing, and this library
implements **all 64**.

**Implemented (66):** Accordion, Alert, Alert Dialog (a Dialog carrying
`role="alertdialog"` and `closedby="closerequest"`, so an outside click
is a no-op while Escape still closes - both declarative, and measured on
real WebKit), Aspect Ratio, Attachment, Avatar, Badge, Breadcrumb, Bubble, Button (including
destructive, outline and joined), Button Group, Calendar (single, range and
multiple in one component), Card, Carousel, Chart (six hand-rolled SVG types - see *Charts* above; no
Recharts, no runtime dependency), Checkbox, Code Block (line numbers with a start line, highlighted lines, wrap, and a floating action - the gutter is markup rather than a CSS counter, because the typed attr() form is not implemented in WebKit), Collapsible, Combobox, Command (palette), Context
Menu, Data Table (filter, pagination, column visibility, row selection), Date Picker, Dialog, Direction (the `dir`-aware half only - see *Direction* below; there is no
provider, because a framework-free library has no context to provide
through), Drawer, Dropdown
Menu, Empty, Field (label/help/error wiring), Hover Card, Input, Input
Group, Input OTP, Item, Kbd, Label, Marker, Menubar (roving single tab stop, disabled-word refusal, submenus, checkbox/radio rows, group labels + icons + shortcut hints), Message, Message Scroller, Native Select (a styled
`<select>`), Navigation Menu (a real one - see *Navigation menu* below; the
rail + sticky header remain the house pattern for this site's own pages), Pagination, Popover, Progress, Questionnaire, Radio Group, Resizable, Scroll Area, Select, Separator, Sheet, Sidebar, Skeleton, Slider, Spinner, Switch, Table, Tabs, Textarea, Toast, Toggle, Toggle
Group, Tooltip, Trace (a run's steps, each with a state, an optional description, and detail that expands in place), Typography.

Three of those were once listed as missing or substituted, and the
reasons they are not any more are worth keeping:

Chart was listed because shadcn's Chart is a wrapper over Recharts, so
the catalog item looked like a dependency rather than a component. That
reason does not survive the question "what does a consumer actually get?".
shadcn documents six chart types and a container, a style pass-through, a
tooltip and a legend - BEHAVIOUR, all of it - and none of that needs
Recharts to be drawn. `.cm-chart` now exists as six types in hand-rolled
SVG with its own showcase section, a WebKit harness and a mutation runner —
documented in *Charts* above.

Navigation Menu was once listed here as a *substitution*: this site's own
pages use the desktop rail and the sticky header, which remains the house
pattern for them. That left the COMPONENT unbuilt, so a consumer needing a
desktop nav had nothing to use - a substitution is not an implementation.
`.cm-navmenu` now exists as a real component with its own showcase section,
a WebKit harness and a mutation runner. Every
portable component above is proven by a WebKit harness plus a mutation
runner per batch; the `shadcn-parity: *` blocks in `tests/run.mjs` pin
the contracts.

Direction is the one that took the longest to see, because the first
answer was "not applicable". shadcn's Direction is a React context
provider plus a `useDirection()` accessor, and a framework-free library
has no context to provide through - so it was declined as a *component*.
What makes it real is the half that needs no framework, and that half was
on this page as a *baseline* long before it had a name.

The baseline is that **every directional declaration in the stylesheets
is LOGICAL**: `margin-inline-start`, `padding-inline-end`,
`border-inline-start` and its longhands, `inset-inline-start` /
`inset-inline-end`, `text-align: start` / `end`. A consumer who flips
`dir="rtl"` gets mirrored layout with no extra code, and three checks in
`tests/run.mjs` hold it (source scan, permit list, built CSS) while
`tests/mutate-logical-props.py` reverts all 153 logical declarations one
at a time to prove they are caught. Three declarations stay physical,
each commented at its rule: the hover card's runtime-written `left`
(`cmClampHovercards()` writes viewport pixels), the nav-menu chevron's
glyph border (a rotated caret is geometry, not an axis), and the chart
tooltip's anchor (an offset derived from SVG user space, which has no
logical axis).

**The gap was in the script.** Logical CSS only covers what the
stylesheet positions. One overlay computes its room in JS - the tooltip
clamp - and it read the physical `left` / `right` while the stylesheet
pinned `--start` / `--end` logically. In an RTL subtree that measured the
space *behind* the tip: `--start` was capped against the room on the side
it does not grow into, which for the specimen below works out to a 20px
cap - narrower than the word "tooltip". The clamp now reads the RENDERED
direction off the host (`getComputedStyle(host).direction`, a read and
never a written declaration, so the baseline stays intact) and derives
which physical edge each variant pins to, because RTL swaps them:
`--start`/`--end` pin to the inline start/end, not to left/right.

That is the whole of what a Direction component can mean without a
framework: direction is declared in the DOM by the consumer, and the
runtime READS it rather than owning a parallel copy that can disagree.

```
<!-- the consumer declares it, once, anywhere above -->
<p class="cm-btn-group" dir="rtl">
  <span class="cm-tooltip cm-tooltip--start">
    <button type="button" class="cm-btn" aria-describedby="tip-rtl-start">--start</button>
    <span class="cm-tooltip__tip" id="tip-rtl-start" role="tooltip">
      Pinned to the trigger's leading edge - which is the RIGHT edge in RTL.
    </span>
  </span>
</p>
```

Proven by `tests/verify-direction-rtl.py`, a real-WebKit harness whose
assertions are built to FAIL on the old formula rather than merely pass on
the new one: for each of four fixtures it recomputes BOTH candidate rooms
from live geometry and requires the applied cap to match the
direction-aware one *and* to miss the LTR-only one, so a refactor that
drops the read cannot pass by accident. With the LTR-only formula the
`rtl --start` tip is capped at 20.2px; with the read it is 202.8px.
`tests/mutate-direction.py` proves the checks bite, including the sneaky
mutant that keeps the `direction` read and discards its answer - a check
that merely scanned for the read would pass it.


## Navigation menu

The nav that opens **panels**, not lists - the desktop bar shape. It is not
`.cm-menubar`: the difference is a measured behaviour pair.

```html
<nav class="cm-navmenu" data-cm-navmenu role="navigation" aria-label="documentation">
  <a class="cm-navmenu__trigger" href="#install">
    install <span class="cm-navmenu__chev" aria-hidden="true"></span>
  </a>
  <div class="cm-navmenu__item">
    <button type="button" class="cm-navmenu__trigger" popovertarget="nav-api"
            aria-haspopup="true" aria-expanded="false">
      api <span class="cm-navmenu__chev" aria-hidden="true"></span>
    </button>
    <div class="cm-dropdown__menu cm-navmenu__panel" id="nav-api" popover
         role="menu" aria-label="api">
      <a class="cm-navmenu__link" href="#props" role="menuitem">
        <span class="cm-navmenu__col">
          <span class="cm-navmenu__label">props</span>
          <span class="cm-navmenu__desc">every option, with its default</span>
        </span>
      </a>
    </div>
  </div>
  <span class="cm-navmenu__indicator" aria-hidden="true"></span>
</nav>
```

A **word is a link** when it navigates and a **button** when it only opens a
panel: a `<button>` is announced as "button" for a control whose job is to
send you to a URL. The panel is the dropdown's own `[popover]` element, so
light dismiss, Escape and focus return stay the platform's.

**The two behaviours that separate this from a menubar.** A `.cm-menubar`
is a *focused menu*; a `.cm-navmenu` sits in a page the reader is scrolling,
and the difference has to be in the code:

- **An idle bar does not take the arrow keys.** The walk runs only while
  one of the bar's own panels is open, and the decision is made *before*
  focus moves - an idle bar is untouched, not walked and then put back.
- **An opening panel does not pull focus into itself.** That is inherited
  menu-button behaviour and it is right for a dropdown, but a reader walking
  a nav *bar* has their focus on the bar. MEASURED in WebKit: Right moved
  focus to the next word and the panel then took it to the first link, so
  the bar was unreachable in one press. `.cm-navmenu__panel` is exempt from
  the auto-focus; its links are one Tab away, in document order.

**The indicator is measured, never authored.** The runtime reads the section
each word points at, moves the mark to the one the reader has reached, and
sets `aria-current` on that trigger and no other. A word with no `href`
opens a panel and points at nothing, so it is never a candidate. Two
measured details are load-bearing: the scrollport is resolved by *walking up
for an overflow ancestor* rather than by asking which element "is" the
scroller (`document.scrollingElement` is not reliably the page in WebKit,
and a listener on a box that never scrolls is a mark that never moves), and
the section's position is `rect.top + the scroll of the box that moved it` -
adding an offset to a client rect is off by **5px** on this page, which
selects the wrong section at a boundary. At the end of a page the last
tracked section wins, because a short final section never crosses the scroll
line (measured: 250px below it at maximum scroll).

The trigger takes the `--tap` floor on a coarse pointer only - 44px for a
thumb, 32px at a desk.



## State chips

`.cm-tag` is a chip with no state. When a chip has to *report* state — a
table cell that says scored, warming, failed, or "this value was set" —
use `.cm-chip` and one modifier.

```html
<span class="cm-chip">cold</span>
<span class="cm-chip cm-chip--ok">scored</span>
<span class="cm-chip cm-chip--warn">warming</span>
<span class="cm-chip cm-chip--err">error</span>
<span class="cm-chip cm-chip--info">queued</span>
<span class="cm-chip cm-chip--set">set</span>
<button class="cm-chip cm-chip--err cm-chip--action">retry</button>
```

The palette is greyscale, so **a modifier may never be the only thing
carrying the state**. Each one adds a non-hue cue on top of the contrast
step: `--ok` / `--warn` / `--err` / `--info` hang a `::before` glyph
(●, ▲, ✕, ℹ) the way `.cm-status` and `.cm-toast` already do, and `--set` goes dashed for
"this is not the default", which the value itself cannot say. A contract
test fails the build if two states share a glyph, so the shapes cannot
collapse into each other.

**The base is a mark, not a target, and it does not reach `--tap`.** A chip
sits inline in a run of non-target text inside a table cell, which is the
case WCAG 2.5.8 exempts ("size is otherwise constrained by the
line-height of non-target text"). Measured in WebKit at 390px, forcing the
floor on the base inflates the row from **39.6px to 60.5px** to make
something that is not a control look tappable. When the chip *is* the
target, use `.cm-chip--action`, which carries `min-height: var(--tap)` from
the token.

## Status colour

Green is good, yellow is a warning, red is bad, blue is a notice. Every
component that names a state already has a glyph or a word for it, and
it now also takes that state's hue, in both themes. It is on by default.

| severity | means | token | dark | light |
| --- | --- | --- | --- | --- |
| ok | good, passing, done, created | `--chroma-ok` | `#4ade80` | `#166534` |
| warn | warning, degraded, pending | `--chroma-warn` | `#facc15` | `#854d0e` |
| err | bad, failing, invalid, destructive, deleted | `--chroma-err` | `#ff7b72` | `#a4161a` |
| info | a notice, queued, in review | `--chroma-info` | `#79b8ff` | `#1d4ed8` |

Each one also has a `-soft` (the tint behind a chip) and a `-line` (the
hairline around it). They live in `tokens.css` beside the greys, in both
themes, in the `[data-cm-theme]` blocks, and in the print block, which
uses the light set because the dark-theme green is 1.74:1 on white.
Retune them the way you would retune any token.

To put a page, or one part of it, back in grey:

```html
<html data-cm-chroma="off">
```

`data-cm-chroma="off"` works on any element and covers everything inside
it. Each rule below is written `var(--tone, <grey>)`, and the grey is the
one the library used before colour was on, so an "off" subtree renders
exactly as it used to. The bare `data-cm-chroma` attribute from the
opt-in release still works and no longer changes anything.

What takes the hue:

| markup | what turns colour |
| --- | --- |
| `.cm-chip--ok` `--warn` `--err` `--info` | text, glyph, tint and hairline |
| `.cm-chip.cm-tone--ok` `cm-tone--warn` `cm-tone--err` `cm-tone--info` | the same chip colours without a glyph, for a chip whose word already is the state ("in progress") |
| `.cm-alert--*`, `.cm-callout--*` | the left edge and the mark. The title and the text stay ink |
| `.cm-toast--ok` `--warn` `--err` `--info` | the left edge and the mark |
| `.cm-status--ok` `--warn` `--err` | the glyph before the value |
| `.cm-tile--warn` `--err` | the label glyph and the value's underline |
| `.cm-status-code--ok` `--warn` `--err` | the code |
| `.cm-method--delete` | the method name (the underline stays) |
| `.cm-btn--danger`, `.cm-bubble--danger` | the double rule, and the button's hover fill |
| `.cm-dropdown__item--danger` | the label and its icon |
| `.cm-field__error`, `.cm-code[aria-invalid='true']` | the message, and the invalid field's edge |
| `.cm-dropzone--err`, `.cm-attach--error`, `.cm-attach--done` | the edge (error: the double rule; done: the media box) |
| `.cm-trace__item.is-done`, `.is-error` | the filled step marker |
| `.cm-diff__row[data-op='create']`, `[data-op='delete']` | the `+` / `−` and the underline / strike |
| `.cm-term__line--info` `--warn` `--error` | the log-level rule |
| `.cm-dot.cm-tone--*` | a filled square in the hue |
| `.cm-stat.cm-tone--*` | the tile's top edge |
| `.cm-meter.cm-tone--*` | the fill |
| `.cm-meter__seg.cm-tone--*` | one share of a stacked meter |

**A hue is never the state alone.** It sits on top of a glyph or a
word. `.cm-tone--*` on a bare element does nothing, on purpose, because
a colour with no other cue says nothing in greyscale, on a one-ink
printout, or to a reader who cannot tell red from green. In Windows High
Contrast the hues give way to system colours, and the glyphs and rules
still carry every state.

Contrast, lowest case per hue, computed by the suite from the token
values (4.5:1 is the floor):

| | as text on a surface | on its own tint |
| --- | --- | --- |
| dark ok / warn / err / info | 9.13 / 10.39 / 6.31 / 7.66 | 6.78 / 7.44 / 5.04 / 5.82 |
| light ok / warn / err / info | 6.04 / 5.80 / 6.56 / 5.67 | 5.25 / 5.04 / 5.55 / 4.89 |

A filled marker (a done trace step, the danger button on hover) prints
`--bg` on the hue, which is the same pair the other way round, so it
holds the same ratio.

The tint goes only behind text set in the same hue. Grey text on a tint
does not hold (`--ink-dim` on the dark ok tint is 4.3:1), which is why
an alert keeps its panel background and colours only its edge and mark.

### Stacked meter

Several shares of one total on one track. Each segment takes its width
from `--cm-meter-fill`, the same property the single fill reads, so the
bar is drawn from the numbers printed beside it.

```html
<div class="cm-meter">
  <div class="cm-meter__top">
    <span class="cm-meter__label">150 tasks</span>
    <span class="cm-meter__val">60% done</span>
  </div>
  <div class="cm-meter__track cm-meter__track--stack" aria-hidden="true">
    <span class="cm-meter__seg cm-tone--ok" style="--cm-meter-fill: 60%"></span>
    <span class="cm-meter__seg cm-tone--info" style="--cm-meter-fill: 10%"></span>
    <span class="cm-meter__seg cm-tone--warn" style="--cm-meter-fill: 20%"></span>
    <span class="cm-meter__seg" style="--cm-meter-fill: 10%"></span>
  </div>
  <ul class="cm-meter__legend">
    <li><span class="cm-dot cm-tone--ok" aria-hidden="true"></span>done <span class="cm-meter__count">90</span></li>
    <li><span class="cm-dot cm-tone--info" aria-hidden="true"></span>in review <span class="cm-meter__count">15</span></li>
    <li><span class="cm-dot cm-tone--warn" aria-hidden="true"></span>in progress <span class="cm-meter__count">30</span></li>
    <li><span class="cm-dot" aria-hidden="true"></span>not started <span class="cm-meter__count">15</span></li>
  </ul>
</div>
```

Segments are parted by a 1px gap in the track colour. Without chroma the
first three step down the grey ramp, and a segment with no tone class is
grey in both modes, which is the right look for "not started".

A stacked meter needs `.cm-meter__legend`. The track is `aria-hidden`
and a segment is only a colour and a width, so the legend is where the
names and the counts are printed. Keep its entries in the order the
segments are drawn: with the hues off, order is what ties an entry to
its share. Do not put the breakdown in `.cm-meter__val`. That element
does not shrink, and a long value there scrolled a 390px page 91px
sideways before the legend existed.

Two limits. The attribute is presence only, so there is no way to turn
the hue back off inside a subtree that has it. And a tone loses to a
variant that already sets the same property with more weight, such as
`.cm-meter--accent`.

## Method badge

`.cm-method` is the HTTP method at the head of an endpoint row: a badge,
then the path. The library is greyscale and a hue is the one signal that
fails in greyscale, so the badge carries the system's FILL vocabulary
instead of a colour. The hand-drawn version of this mark (camofox-browser's
`docs/api.html`) reaches for five hue tokens, one per method, and themes
them with a JS config object. That is a palette, and a palette is a second
design system.

The five treatments are five of the same marks the library already uses
elsewhere, so a reader who knows the system reads the badge without a
legend:

```html
<span class="cm-method cm-method--get">GET</span>
<span class="cm-method cm-method--post">POST</span>
<span class="cm-method cm-method--put">PUT</span>
<span class="cm-method cm-method--patch">PATCH</span>
<span class="cm-method cm-method--delete">DELETE</span>
```

| method | treatment | the signal it reuses |
| --- | --- | --- |
| `GET` | outline, `var(--line)` border, `ink-dim` text | the base: a mark at rest |
| `POST` | filled, `var(--ink)` on `var(--bg)` | the primary action |
| `PUT` | raised, `var(--surface-raised)` fill | the "inside a surface" step |
| `PATCH` | dashed border | the chip's "set" signal |
| `DELETE` | underlined, full `var(--ink)` | the `cm-status-code--err` destructive pair |

Mono, uppercase, floored at `--min-font`. Inline mark, not a target, so it
carries no tap floor, the same exemption the chip base documents. Both
contexts a docs page uses are demonstrated in the showcase: the rail row
(badge beside a path) and the endpoint title (badge beside the path it
labels, at the path's own size).

## Endpoint row

`.cm-endpoint` is the line every API docs entry starts with: the method
badge, then the path it labels. `.cm-endpoint__path` is the path itself
(mono, full ink, able to break inside its own box on a phone instead of
pushing the whole row off the edge), and `.cm-endpoint__param` marks each
`{token}` inside it one step down in ink - the slot a reader fills, not a
literal part of the path.

```html
<div class="cm-endpoint">
  <span class="cm-method cm-method--get">GET</span>
  <span class="cm-endpoint__path">
    /v1/foxes/<span class="cm-endpoint__param">{id}</span>
  </span>
</div>
```

Hand-building that markup means every docs page re-implements the same
`{token}` split. The `<Endpoint>` wrapper does it once: pass the method
and the path as a plain string, and every `{token}` segment is wrapped
as a slot automatically.

```astro
---
import Endpoint from '../astro/Endpoint.astro';
---

<Endpoint method="patch" path="/v1/foxes/{id}/comments/{commentId}" />
```

`method` is one of the five `cm-method` treatments (`get` / `post` /
`put` / `patch` / `delete`), rendered uppercase regardless of the case
it is passed in. `path` is the literal path; every `{...}` segment
becomes a `cm-endpoint__param` slot, and a path with no `{...}` renders
as plain text with nothing wrapped. The showcase's endpoint-row section
renders it beside the hand-written specimens, so the two stay provably
equivalent rather than merely similar.

## Parameter / response row

`.cm-param` is one row of an API docs parameter OR response table - the
two share the shell because a response is read the same way a
parameter is: one identifying mark, then what it means.

```html
<!-- a parameter: name, required mark, type, in-location, description -->
<div class="cm-param">
  <span class="cm-param__name">id<span class="cm-param__req">*</span></span>
  <span class="cm-param__type">string</span>
  <span class="cm-param__in">path</span>
  <span class="cm-param__desc">The fox's id.</span>
</div>

<!-- a response: a status code instead of a name, nothing else -->
<div class="cm-param">
  <span class="cm-status-code cm-status-code--err">500</span>
  <span class="cm-param__desc">Something went wrong on our end.</span>
</div>
```

`<Param>` is the wrapper: one component, two mutually-exclusive modes,
so a docs page never hand-builds either row.

```astro
---
import Param from '../astro/Param.astro';
---

<Param name="id" type="string" in="path" required>The fox's id.</Param>

<Param status={500} tier="err">Something went wrong on our end.</Param>
```

`name` mode takes `name` (required), `type`, `in`
(`path`/`query`/`header`/`body`/`cookie`) and `required`. `status` mode
takes `status` (an HTTP code) and `tier` (`ok`/`warn`/`err`, `cm-status-code`'s
own treatment). Passing `name` and `status` together, or neither, throws -
a row is always exactly one or the other. The description is a slot, not a
string prop, so a parameter whose meaning references another field's name
in `<code>` renders that reference live instead of as literal angle brackets.

## Tree

`.cm-tree` is a nested file/record tree built on `<details>`/`<summary>`,
so a branch opens with no JavaScript and a summary is already focusable.
The runtime only walks an open tree with the arrow keys (`data-cm-tree`);
expansion itself is never JS-owned.

```html
<ul class="cm-tree cm-tree--root" data-cm-tree aria-label="repository">
  <li>
    <details class="cm-disclosure" open>
      <summary class="cm-disclosure__summary cm-tree__row">
        <span class="cm-disclosure__mark" aria-hidden="true">&#9656;</span>
        src/
      </summary>
      <ul class="cm-tree">
        <li><a class="cm-tree__row" href="#">index.ts</a></li>
      </ul>
    </details>
  </li>
</ul>
```

Hand-nesting that three levels deep is exactly the markup a file-browser or
docs-nav page keeps retyping. `<Tree>` takes the same shape as data and
recurses into itself for every branch, so a consumer's tree is proven
equivalent to the hand-built one rather than merely similar.

```astro
---
import Tree from '../astro/Tree.astro';
---

<Tree
  label="repository"
  nodes={[
    {
      label: 'src/',
      open: true,
      children: [{ label: 'index.ts', href: '/src/index.ts' }],
    },
    { label: 'LICENSE', href: '/LICENSE' },
  ]}
/>
```

`nodes` is a list of `{ label, href?, open?, children? }`. A node carrying
`children` (even an empty array) renders as a `<details>` branch; a node
with no `children` key renders as a plain `cm-tree__row` link. `open` only
matters on a branch and defaults to closed, matching the platform default
for an unmarked `<details>`. `href` only matters on a leaf; a leaf given no
`href` still renders as a real, focusable, tappable row (`href="#"`)
rather than a dead span. `label` is the root's `aria-label` and is required
on the outermost call - an unlabelled tree reads as an anonymous nested
list to a screen reader. The wrapper recurses into itself for a branch's
children, gating `cm-tree--root`, `data-cm-tree` and the `aria-label` to
the outermost call only, so no nested `<ul>` repeats the root's own
binding attribute or label.

## Icon buttons

`.cm-icon-btn` is a square button that holds one glyph. On a phone it is
`--tap` on **both** axes, from the token.

```html
<!-- its own frame says "press me" -->
<button class="cm-icon-btn" type="button" aria-label="Filter">
  <span aria-hidden="true">&#9673;</span>
</button>

<!-- a bare glyph, sharing a surface with other glyphs -->
<button class="cm-icon-btn cm-icon-btn--bare" type="button"
        data-cm-theme-toggle aria-label="Toggle theme">
  <span data-cm-theme-icon aria-hidden="true">&#9728;</span>
</button>
```

Use `--bare` when the button sits on a surface that already carries other
glyphs — a header row, a toolbar. An outlined button next to an unoutlined
icon reads as a mistake rather than a control. The variant drops the border
and the radius and nothing else; the box, the floor and the hover state are
the base component's.

`data-cm-theme-toggle` is the runtime's hook: it syncs the glyph between
☾ and ☀, keeps `aria-pressed` and the label honest, and persists the
choice. Without the attribute the button renders but does nothing, so ship
the attribute with the class.

**Do not hand-roll the box.** The tap floor has to reach *both* dimensions.
Measured in WebKit at an iPhone viewport, two live sites (oem-log,
oem-links) each carried their own 32×32 theme toggle; the coarse-pointer
floor in `base.css` gives `button` a `min-height`, so the glyph box's
explicit width won on one axis and the result measured **32×44** — tall
enough to pass a height-only check, still 12px too narrow to hit. The
class already pins both, so naming it is the whole fix.

## The desktop nav rail

A reference document with twenty sections in its nav is not a website menu,
it is an index. At 1280px the horizontal bar wrapped into **seven rows**, and
six of those rows were a continuation of the same line of links. So the
header becomes a **rail**: a fixed column down the leading edge, above
`1000px`.

The rail is **opt-in**, and deliberately so. `links`, `oem-portfolio` and
`dev-blog` all consume `cm-header` and none of them asked for a rail — a
default change would break all three on deploy.

```astro
---
import { Header } from 'oem-ui/astro';
import SITE from 'oem-ui/config';
---
<Header brand={SITE.title} homeHref="/" links={links} rail />
<main class="cm-shell cm-shell--rail">
  ...
</main>
```

`rail` adds exactly one class, `cm-header--rail`. Nothing else is implied.
Pair it with `cm-shell--rail` around the content, or set the class yourself.

Three things this cost to get right, each of them measured:

- **`main` kept `margin: 0 auto` and slid under the rail.** Centring on the
  VIEWPORT is wrong once a rail owns the left edge: the first section
  overlapped it by 58px at 1440. The offset is `padding-left` on a
  full-width box, and the `--maxw` measure is re-imposed on the inner
  children so the column centres in the space the reader actually has
  (104px left / 84px right of air at 1280).
- **`>` in the link rule is load-bearing.** `.cm-header__link` also appears
  in the showcase as a *specimen*. A descendant selector restyled those
  seven demo links as rail rows, which is how the last link measured at
  `y=3640` inside a 900px rail.
- **The active tick drew at `x=0`** and the viewport edge shaved it, so the
  current section was invisible. The row is now inset by `--space-2`.

The rail is bounded (`height: 100vh`, `overflow: hidden`) and the link list
scrolls (`overflow-y: auto`, `min-height: 0`). Twenty links at the 44px tap
floor is 880px, which does not fit a 900px rail once the brand is in it, so
the list scrolls rather than painting outside the column.

Below `1000px` nothing changes: the burger and its drawer are exactly as
they were, and the burger is hidden in rail mode because the links it opens
are already permanently on screen.

The contract is pinned by `tests/mutate-rail.py` (17 mutations, 0
survived).

## Verifying the published site

`tests/verify-live-deploy.py` fetches the real URL and asserts the page is
the build rather than the repository. It exists because a green workflow
is not evidence that anything was published: Pages was configured to serve
the repo root, so `README.md` was rendered as the homepage and every deploy
reported success for three days. The interesting detail is that the stale
page still contained the string `cm-header__links` -- inside a `<code>`
documentation specimen -- so counting occurrences reported a header where
there was none. The check counts an ELEMENT, not a substring.

Run it directly, or point it anywhere with `BASE_URL`:

```
python tests/verify-live-deploy.py
BASE_URL=http://192.168.1.68:4401/ python tests/verify-live-deploy.py
```

## The bar between the drawer and the rail

Between the phone drawer (640px) and the rail (1000px) the header is still a
horizontal bar, but it has more links than the width can hold in one row. The
row does not wrap: a wrapped row would render below the bar's fixed height and
over the page, because the bar and the list are `overflow: visible`. Instead the
row scrolls sideways with the scrollbar suppressed, and the brand and theme
toggle are pinned so the row is what gives way. Every link stays reachable.

Above 1000px the rail takes over. `tests/verify-bar-containment.py` checks all
three bands by hit-testing the region under the header.

## Mobile nav

Under 640px the header nav collapses behind a burger. Nothing to wire up:
`<Header>` renders the toggle whenever it has links to disclose, and the
runtime binds it on load.

    <Header links={links} />

**It is progressive, not JS-dependent.** The panel only collapses once the
runtime has set `.cm-js` on `<html>`, which happens only after it has found
both the toggle and its panel. A reader with JavaScript disabled, or on a
runtime that failed to load, gets every link inline in a wrapping row. A
JavaScript toggle that hides content and then fails is a dead site.

**What the runtime handles:** `aria-expanded` and `aria-controls` stay in sync,
tapping a link closes the panel (or it covers the section you just asked for),
Escape closes it and returns focus to the button, a click outside the header
closes it, and rotating back to a desktop width clears the state so a stale
`data-open` cannot leak into the next phone-width view.

**If you write your own toggle**, copy the class contract rather than the
markup: `.cm-nav-toggle` (hidden by default, revealed under 640px only under
`.cm-js`), `.cm-nav-toggle__bars` with two `aria-hidden` edge bars, one real
`.cm-nav-toggle__bar` child, and `.cm-header__links[data-open]` on the panel.

One trap worth naming: **the middle bar is the only real child of
`.cm-nav-toggle__bars`**, because `::before` and `::after` are pseudo-elements
and do not count toward `:nth-child()`. A `:nth-child(2)` selector for it
matches nothing, the bar falls back to `top: 0` and lands on top of the
`::before` bar, and the burger draws two lines - which reads as an arrow.

**The drawer cannot live under a filtered ancestor.** The panel is
`position: fixed`, and any ancestor with `backdrop-filter`, `filter`,
`transform`, `perspective`, `contain` or `will-change` becomes the
containing block for fixed descendants. `top: 0` and `bottom: 0` then
resolve against that ancestor instead of the viewport and the panel
collapses to 0px tall - the scrim appears, the button becomes an X, and
the menu is simply not there. `.cm-header` and `.cm-header__nav` (the
panel's own parent) are both asserted clean of those properties, and
`--header-bg` is solid in both themes because the header has no blur to
frost it. A rule-level test cannot see this: the panel's CSS is identical
whether or not an ancestor traps it. `tests/verify-burger-webkit.py`
measures the live panel's height and offsetTop.

## Theming

Change the tokens, keep the components.

```css
:root[data-theme='light'] {
  --bg: #ffffff;
  --ink: #000000;
  --accent: #5b8cff;   /* the one place a brand color goes */
}
```

To theme a subtree (an iframe, an embedded widget, a shadow root) use
`data-cm-theme` so you don't fight the document-level theme:

```html
<div data-cm-theme="light">…</div>
```

### Hero and gradient text

`.cm-hero` is the landing composition, and it exists because the library's
`main` is a READING column (`--maxw: 860px`). That is right for an article
and wrong for a landing page: a hero's line length is a choice, not an
inherited value. Every consumer that needed one re-declared `main`, which is
the drift this library removes. So the width decision lives on the block
that wants it — `.cm-hero` is self-sizing and centred, `main` keeps its
reading measure, and a page applies the class rather than widening the page.

`.cm-grad-text` is the system's one painted-surface primitive. It is the
mechanism of a gradient headline — the clip, the safe fallback — and the
COLOUR is yours. The library is deliberately zero-chroma (`--accent` is a
grey ramp), so it never ships a stop; you set the pair:

```html
<div class="cm-hero">
  <p class="cm-kicker cm-kicker--plain">oem-ui</p>
  <h2 class="cm-hero__title">
    Your headline, <span class="cm-grad-text">with a gradient you own</span>.
  </h2>
  <p class="cm-lede cm-hero__lede">One sentence on what this is.</p>
  <div class="cm-hero__actions">
    <a class="cm-btn cm-btn--primary" href="/docs">Read the docs</a>
    <a class="cm-btn" href="/components">Browse</a>
  </div>
</div>

<!-- the two stops, per-theme, set on the span or any ancestor -->
<h2 style="--cm-grad-from:#7a4bd0; --cm-grad-to:#2ea3c7">
  <span class="cm-grad-text">Gradient headline</span>
</h2>
```

- `--cm-grad-from`, `--cm-grad-to`, `--cm-grad-angle` are the knobs. They
  fall back to `var(--ink)`, so an unset stop is flat ink rather than
  nothing - never `currentColor`, which this rule sets to `transparent`.
  Set them on the span or any ancestor and they follow `data-theme` for
  free - one rule, both themes. The library rule declares none of its own:
  a declaration on `.cm-grad-text` would override the stops you set on an
  ancestor, and the gradient would never paint.
- The two stops are a PAIR. A gradient whose leading stop fails contrast on
  the page is a bug with a smooth edge: the half that passes is the half that
  hides it. Check the leading step, not the trailing one.
- The rule lives inside an `@supports (background-clip: text)` gate. The
  mechanism needs `color: transparent`, which without the clip is INVISIBLE
  TEXT. The gate is the guarantee.
- `.cm-grad-text--none` is the stop sign, for forced colours, print, or any
  engine without the clip: it paints the text in ink.

The title is the library's first fluid ramp, floored at `--head-h1` and
capped at `4rem`. A page title must not shift between routes, so `--head-h1`
is fixed; a hero title is the one element allowed to be large.

### Diff rows — `cm-diff`

Word-level diff for preview-then-apply surfaces (Config Sync reconcile,
profile previews). The operator is carried by a **prefix glyph** and a
**text decoration** — never by colour alone. `same` rows collapse behind a
platform `<details>` fold; the count is real text the app writes.

```css
/* The block */
ul.cm-diff { font-family: var(--font-mono); }

/* One row = op gutter + value column. The grid gives long values
   a hanging indent: continuation lines align at the text edge. */
li.cm-diff__row {
  display: grid;
  grid-template-columns: 2.2em 1fr;
}

/* Prefix glyph. `content` is paint — the op word is real text
   in .cm-diff__op (sr-only) so a screen reader reads "foo, create"
   not "plus foo". */
.cm-diff__row[data-op='create']::before { content: '+'; }
.cm-diff__row[data-op='update']::before { content: '~'; }
.cm-diff__row[data-op='delete']::before { content: '−'; }
.cm-diff__row[data-op='same']::before   { content: ' '; }

/* Second half of "not colour alone": text-decoration survives
   greyscale print. */
.cm-diff__row[data-op='create'] .cm-diff__val {
  text-decoration: underline;
}
.cm-diff__row[data-op='delete'] .cm-diff__val {
  text-decoration: line-through;
}

/* Word-level spans. The app computes the diff; the component styles it. */
.cm-diff__ins { text-decoration: underline; font-weight: 600; }
.cm-diff__del { text-decoration: line-through; opacity: 0.72; }
```

```html
<ul class="cm-diff">
  <li class="cm-diff__row" data-op="create" aria-label="create: new field">
    <span class="cm-diff__op">create</span>
    <span class="cm-diff__val">new field: <code>api_key</code></span>
  </li>
  <li class="cm-diff__row" data-op="update" aria-label="update: url base">
    <span class="cm-diff__op">update</span>
    <span class="cm-diff__val">
      url base: <del class="cm-diff__del">http://old</del> →
      <ins class="cm-diff__ins">https://new</ins>
    </span>
  </li>
  <!-- same rows collapse behind a platform <details> -->
  <li class="cm-diff__fold">
    <details>
      <summary>3 unchanged</summary>
      <!-- same rows go here, collapsed by default -->
    </details>
  </li>
</ul>
```

`<Diff rows={[...]} foldLabel="unchanged" />` is the wrapper - the exact
markup above, plus one guarantee it is impossible to get wrong by hand: the
fold's "N unchanged" count is DERIVED from the rows that actually land in
the fold, never a number the caller supplies, so it can never drift from
what is collapsed. Every value is interpolated as plain data (never
`set:html`) because a diff's values are computed from live system state,
not hand-authored prose - the opposite contract from `<Kbd>`'s `key`.

```astro
---
import Diff from '../astro/Diff.astro';
---
<Diff
  rows={[
    { op: 'create', label: 'new field', value: 'api_key' },
    { op: 'update', label: 'url base', from: 'http://old', to: 'https://new' },
    { op: 'delete', label: 'legacy_port' },
    { op: 'same', label: 'log_level', value: 'info' },
  ]}
  foldLabel="unchanged"
/>
```

Each row's shape depends on its `op`: `create`/`same` take an optional
`value` (shown after `label: `, wrapped in `<code>` for `create`, plain
text for `same`); `update` requires `from` AND `to` together (a value with
nothing new to show is a `delete`, not an update with an empty `to`) and
renders as `<del>`/`<ins>`; `delete` shows `label` alone. Omit `foldLabel`
to show `same` rows inline instead of collapsing them.

The fold is a `<details>` element — expansion is the platform's. The runtime
never owns it, so there is no `data-cm-diff` attribute and no JS init.

### Revert banner — `cm-revert`

The countdown-undo banner for RevertGuard-armed writes (host, port, URL base,
restores) and any destructive operation the plan marks reversible. The banner
offers **Undo** (cancel the pending write) or **Apply now** (fire it early).
The countdown pauses while focus is inside — a user reading the copy or tabbing
through controls must not be rushed.

```html
<div class="cm-revert" data-cm-revert data-cm-revert-seconds="10">
  <div class="cm-revert__body">
    <p class="cm-revert__message">
      Writing new host: <code>192.168.1.50</code>.
      The change will apply in
      <span data-cm-revert-countdown aria-live="polite">10s</span>.
    </p>
    <div class="cm-revert__actions">
      <button data-cm-revert-undo>Undo</button>
      <button data-cm-revert-apply>Apply now</button>
    </div>
    <p data-cm-revert-status hidden></p>
  </div>
</div>
```

The runtime (`initRevert`) ticks the countdown once per second, dispatches
`cm-revert:expire` / `cm-revert:undo` / `cm-revert:apply` on resolution, and
leaves the banner in place as a resolved notice — a vanishing banner would
leave the reader unable to tell whether the write happened.

### Guide grid — `cm-guide`

The EPG guide: channels × time. One row per channel, fixed time scale, a
vertical "now" line whose position is computed from a single injected
timestamp (`--guide-now-x`). The guide is a native scroll box: give it
`tabindex="0"` and a keyboard user tabs to it and pans it with the arrow
keys. There is no runtime and no cell-to-cell navigation, so the roles are
`table` / `row` / `rowheader` / `cell`, never `grid` (a grid promises arrow
keys between cells, and a grid without `row` children is an error a screen
reader cannot walk). On mobile (≤640px) the grid collapses to a
single-channel agenda list — the grid is never squeezed.

```html
<div class="cm-guide" role="table" aria-label="TV guide" tabindex="0"
     style="--guide-hours: 4; --guide-now-x: 9.5rem;">
  <div class="cm-guide__row" role="row">
    <div class="cm-guide__channel-label" style="--guide-row: 1;" role="rowheader">KEXP-HD</div>
    <div class="cm-guide__program" role="cell"
         style="--guide-row: 1; --guide-col-start: 2; --guide-col-span: 2;">
      Morning Edition
    </div>
    <div class="cm-guide__program cm-guide__program--now" role="cell" aria-current="time"
         style="--guide-row: 1; --guide-col-start: 4; --guide-col-span: 2;">
      The Midday Show<span class="cm-sr-only">, on now</span>
    </div>
  </div>
  <div class="cm-guide__now-line" aria-hidden="true"></div>
</div>
```

The app sets `--guide-hours` (number of time slots) and `--guide-now-x` (the
now-line's x offset in rem, computed from the current time and slot width).
Each program cell uses `--guide-col-start` and `--guide-col-span` to place
itself; the now-line is sticky so it scrolls with the timeline.
`.cm-guide__row` is `display: contents`: it exists for the `row` role and
draws nothing, so every cell stays an item of the one guide grid.

The programme on air carries `aria-current="time"` and a visually hidden
"on now" as well as the `--now` fill, because the fill is the only other
cue and the now-line is hidden at 640px and below.

### Terminal follow mode — `cm-term`

The live log tail. A terminal panel grows a controls bar with a follow toggle
that disengages when the user scrolls up (the user wants to read history, and
yanking them back on every append fights them), and a "jump to tail" button
that re-engages it. Log lines carry level classes
(`.cm-term__line--debug/info/warn/error`) with a left border and weight —
colour is not the only signal (a11y). The DOM is bounded by virtualised
windowing: the body keeps at most 1000 rows and drops from the top when
appends overflow, so a 100k-line buffer holds without layout collapse.

```html
<div class="cm-term">
  <div class="cm-term__bar">
    <span class="cm-term__dot"></span>
    <span class="cm-term__title">pipeline.log</span>
  </div>
  <div class="cm-term__controls" role="toolbar" aria-label="Log controls">
    <button type="button" class="cm-term__follow-toggle" aria-pressed="true"
            data-cm-follow-toggle>
      <span class="cm-term__follow-indicator" aria-hidden="true"></span>
      <span>Follow</span>
    </button>
    <span class="cm-term__status" aria-live="polite">Following tail</span>
  </div>
  <div class="cm-term__body cm-term__body--following" data-cm-term-body
       tabindex="0" role="region" aria-label="pipeline.log">
    <pre><span class="cm-term__line cm-term__line--info">[INFO] Starting pipeline</span
    ><span class="cm-term__line cm-term__line--warn">[WARN] Cache miss</span
    ><span class="cm-term__line cm-term__line--error">[ERROR] Timeout</span></pre>
  </div>
  <button type="button" class="cm-term__jump-tail" aria-hidden="true"
          data-cm-jump-tail>
    <span aria-hidden="true">⬇</span>
    <span>Jump to tail</span>
  </button>
</div>
```

The app calls `window.cliMono.termAppend(text, level)` to append lines; the
runtime keeps the DOM bounded and auto-scrolls only while following.

Only the **reader** pauses follow. A scroll event does not say who caused
it, and the runtime's own jump to the tail, a font swap or a late layout all
fire one - counted as "scrolled up", follow used to pause itself on load
with no input and again on every append. A scroll now disengages only
within a short window after real input on the body (wheel, touch, a key, a
press on its scrollbar); any other scroll away from the tail is put back
while following. The jump to the tail is instant, never smooth. The body is
a scroll box in both states (`overflow-y: auto; max-height: 25rem` keyed on
`[data-cm-term-body]`, not only on `--following`), so scrolling back to the
bottom always has somewhere to go and re-engages. The binder guards on
`data-cm-term-bound`.

Two markup rules the follow body depends on:

- **No whitespace between the lines.** Each `.cm-term__line` is a block, and
  the `<pre>` keeps every newline and tab between them, so source
  indentation becomes blank rows (the showcase specimen rendered every log
  line three rows apart that way) and tab runs wide enough to scroll a 390px
  phone sideways. Break the source line inside the closing tag
  (`</span` + newline + `>`), as above, or emit the spans back to back.
- **The scroller is focusable and named.** The follow body is a scroll box,
  so it carries `tabindex="0" role="region" aria-label="…"`, the same as any
  `.cm-scrollarea`. A plain `.cm-term__body` (no follow) does not scroll, and
  its `<pre>` does: a long command line scrolls the `<pre>` sideways at a
  phone width, so a `<pre>` that can be wider than the screen takes the same
  three attributes:

```html
<pre tabindex="0" role="region" aria-label="install script">curl -fsSL …</pre>
```

### Artwork tiles — `cm-artwork`

Fixed-aspect artwork for library grids, discover strips, detail headers and
poster walls (PLAN-01 Gap 5). Three facts the component guarantees:

1. **Aspect is enforced on the frame**, not the image — `aspect-ratio` on
   `.cm-artwork__frame`, so a lazy image that loads late never shifts the
   grid. Poster 2:3, backdrop 16:9, square 1:1.
2. **No-art is a designed state.** `.cm-artwork__fallback` is a positioned
   fill over the frame — absence of art never shows the browser's
   broken-image glyph. Ship the tile without an `<img>` and the fallback
   renders. (Deliberately no `onerror` swap: the app knows which rows have
   art; it decides, the CSS doesn't guess.)
3. **The overlay slot is composition, not feature.** `.cm-artwork__overlay`
   sits over the bottom of the frame with the scrim gradient; the app puts
   whatever belongs there — a quality `cm-chip`, a watched-progress
   `cm-progress` strip, a `cm-dot` availability marker.

```html
<div class="cm-artwork">
  <div class="cm-artwork__item">
    <!-- with art: lazy, async, aspect lives on the frame -->
    <div class="cm-artwork__frame cm-artwork__frame--poster">
      <img class="cm-artwork__img" src="poster.webp" alt=""
           loading="lazy" decoding="async">
      <div class="cm-artwork__overlay" aria-hidden="true">
        <span class="cm-chip cm-chip--ok">1080p</span>
        <span class="cm-progress" style="--cm-progress:62%">
          <span class="cm-progress__fill"></span>
        </span>
      </div>
    </div>
    <div class="cm-artwork__meta">The Long Afternoon</div>
  </div>

  <div class="cm-artwork__item">
    <!-- no art: no <img>, the fallback IS the state -->
    <div class="cm-artwork__frame cm-artwork__frame--square">
      <div class="cm-artwork__fallback">
        <span class="cm-artwork__fallback-mark" aria-hidden="true">HL</span>
        <span class="cm-artwork__fallback-label">No artwork yet</span>
      </div>
    </div>
    <div class="cm-artwork__meta">Untitled draft</div>
  </div>
</div>
```

`--artwork-shade` and `--artwork-fade` are the only knobs the overlay
gradient exposes; the fade stops use `--shade` so they follow the theme.

#### Choosing one tile — `cm-artwork__pick`

For a grid the reader picks ONE from: candidate covers, generated
variants. Wrap each tile in `label.cm-artwork__pick` with a
`.cm-artwork__radio` as its first child. The control is a real radio, so
the arrow keys, the form value and the focus come from the platform, and
the whole picture is the click target.

```html
<ul class="cm-artwork" role="radiogroup" aria-label="Generated variants">
  <li>
    <label class="cm-artwork__pick">
      <input class="cm-artwork__radio" type="radio" name="art" value="1" checked>
      <span class="cm-artwork__item">
        <span class="cm-artwork__frame cm-artwork__frame--poster">
          <img class="cm-artwork__img" src="v1.webp" alt="Variant 1">
        </span>
      </span>
    </label>
  </li>
</ul>
```

Chosen is drawn twice, as a 3px ring and a check mark in the corner,
because the palette is greyscale and a ring alone is a thin difference
between two pictures. The ring is an overlay (`::before`), not the tile's
own inset shadow: an inset shadow paints under the frame and its picture,
so it was invisible. Keyboard focus is a separate signal, the library
outline outside the tile, so "this one is chosen" and "you are here" can
both be read. `tests/measure-builder-webkit.py` measures all three.

### Reading progress — `cm-readbar`

The fixed sibling of the progress bar: the same fill, a line pinned to
the top of the viewport instead of a bar in the content. A consumer
writes it once in its layout; the runtime drives it from the document
scroller:

```html
<div class="cm-readbar" role="progressbar" aria-valuenow="0"
     aria-valuemin="0" aria-valuemax="100" aria-label="Reading position">
  <span class="cm-readbar__fill"></span>
</div>
```

Three facts the component guarantees:

1. **The track is empty without JS.** `--cm-readbar` starts at 0, so a
   page that loads with no runtime shows a bare line, not a full bar
   claiming 100%. A page that cannot scroll reads 0 — there is no
   distance to read — not the 100 the in-content bar uses for a source
   that holds everything on screen.
2. **It is chrome, not a control.** `pointer-events: none` keeps the
   line from blocking the header it pierces, and `--z-readbar` (120)
   sits above `--z-header` (100) and under popover (150) and toast
   (200) chrome. `initReadbars` (in `init()`) pairs every write:
   `--cm-readbar` and `aria-valuenow` always read the same number.
3. **The fill is a transform, never a width.** `scaleX` on the custom
   property rides the compositor, and the one reduced-motion guard
   silences the transition. On paper the line is chrome, so it joins
   the print hide list beside `[data-cm-progress]` — a fixed element
   would otherwise repeat on every page.

The bar finds itself by class, not by a selector attribute: there is
exactly one scroller a pinned line can track (the document's), so there
is nothing to resolve per bar. Late markup re-binds through
`cliMono.init(root)` like everything else; the per-bar guard makes a
double `init` a no-op.

### Relative time — `data-cm-ago`

A post head's "3m ago" is a lie by the time the reader finishes the
post. The library now owns the clock: a `<time>` with a parseable
`datetime` binds at init, rewrites the visible text to a relative
form, and keeps aging while the page is open.

```html
<time datetime="2026-11-15T05:00:00Z" data-cm-ago>3m ago</time>
```

Four facts the component guarantees:

1. **The static text is the no-JS fallback.** Binding needs a
   parseable `datetime`; a hand-written date without one is left
   alone, not clobbered. A page with no runtime shows exactly what
   the build wrote.
2. **One clock, one interval.** Every bound time on the page repaints
   from a single shared clock on a single module-level
   `setInterval` (30s), armed once. A re-init never arms a second
   one, and N posts is not N timers. The clock is injectable —
   `cliMono.setAgoNow(fn)` — so a test pins "now" and asserts exact
   strings without sleeping real seconds; `cliMono.agoRefresh(root)`
   repaints on demand.
3. **The full date rides on `title`.** Hover or focus answers "which
   day exactly", which the relative form cannot. The title requests
   `year: 'numeric'`, so every locale carries a 4-digit year — the
   fingerprint that separates a full date from a relative label that
   happens to contain a digit.
4. **A future `datetime` keeps the absolute date.** A scheduled post
   or a timezone edge is not "in 5m"; the `ts > now` branch prints
   the date, never an inverted relative read.

The ramp reads the LARGEST unit that still counts ≥ 1 — 40 days is
"1 mo ago", never the "0 mo ago" a fixed-unit cascade would print.
Sub-minute is seconds; under 60s reads "now".

### Saved views — filter chips and view toggles

Library-scale lists (Library touches 10k entities, Decisions explodes) need
a filter state that is visible, removable, and **recallable** — URL state
alone is invisible and unrecoverable. The toolbar carries two presentational
slots; the app owns the filter algebra and the persistence (saved views are a
column on the user row, the same contract as the theme):

- `.cm-toolbar__filters` — the chip row. A removable chip is a `cm-chip`
  containing a real `<button class="cm-chip__x">` with an `aria-label`
  ("Remove filter: …"). The ✕ glyph is decoration; the button is the control.
- `.cm-toolbar__views` — the saved views. Each is a real
  `<button class="cm-toolbar__view">` carrying `aria-pressed`, so the active
  view's state is announced, not just tinted. `.cm-toolbar__view-save` opens
  a naming step (dashed, never pressed); `.cm-toolbar__view--clear` drops all
  filters. Long names ellipsize via `.cm-toolbar__view-label`.

```html
<div class="cm-toolbar">
  <div class="cm-toolbar__filters">
    <span class="cm-chip cm-chip--warn">status: failing
      <button class="cm-chip__x" type="button"
              aria-label="Remove filter: status failing">✕</button>
    </span>
  </div>
  <div class="cm-toolbar__views">
    <button class="cm-toolbar__view" type="button" aria-pressed="true">
      <span class="cm-toolbar__view-label">failing deep</span>
    </button>
    <button class="cm-toolbar__view" type="button" aria-pressed="false">
      <span class="cm-toolbar__view-label">all open</span>
    </button>
    <button class="cm-toolbar__view cm-toolbar__view-save" type="button">
      save this view</button>
    <button class="cm-toolbar__view cm-toolbar__view--clear" type="button">
      clear</button>
  </div>
</div>
```

What the library guarantees: slot layout, chip-removal affordance, pressed
view styling, real buttons everywhere. What it deliberately does not touch:
which filters exist, view naming, or where views are stored.

### The notification bell — `cm-bell` (Gap 7: composition failed)

The gap's instruction was compose-then-decide: build a bell family ONLY if
`cm-popover` + a count chip fails the states or the a11y bar. It fails both,
so the decision is recorded here, once:

1. **The count cannot overflow.** A chip inside a button stays inside the
   button; every topbar count sits ON the corner. `.cm-bell__count` is
   absolutely positioned to the inline-end corner.
2. **Disconnected is a state with no existing marker.** `.cm-bell--off`
   draws it with the dashed "provisional" border the chips use.
3. **The a11y bar:** the count is real text, AND the button's
   `aria-label` folds it in ("Notifications, 3 unread") — a badge's text
   is not the button's name. Fold in the count **exactly as it is
   painted**: the disconnected bell shows `99+`, so its label is
   "Notifications, disconnected, 99+ unread". A label that drops the
   visible text ("Notifications, disconnected") leaves a voice-control
   user saying "99+" to nothing (axe: `label-content-name-mismatch`).

Three states: unread (badge), all-read (no badge, quiet), disconnected
(`--off`, capped `99+` whose width is pinned so 9 and 100 do not reflow
the topbar). The PANEL is not this family — it is a `cm-popover` filled
with app data.

### The keyboard layer — `data-cm-key`, and a map built from it

Every app hand-rolls the same forty lines of shortcut code, and every one of
them gets the same three things wrong. The library ships one document
listener instead, and the bindings are declared in markup:

```html
<body data-cm-keys>                             <!-- a GLOBAL scope -->
  <a href="#library" data-cm-key="g l"
     data-cm-key-label="Go to Library">Library</a>

  <button type="button" data-cm-key="/" data-cm-key-focus="#q">search</button>
  <button type="button" data-cm-key="?" data-cm-keys-help>keyboard map</button>
</body>
```

- **A scope is local unless it says otherwise.** `[data-cm-keys]` on `<body>`
  or `<html>`, or any element carrying `data-cm-keys-global`, fires anywhere.
  Every other scope fires only while focus is inside it — which is what lets
  a page render forty specimens without stealing the reader's keys.
- **A binding is a chord (`mod+k`) or a SEQUENCE (`g l`).** Chords in a
  sequence must arrive in order, within `1000ms` of each other; the window is
  the only state the layer keeps, and a late chord starts over rather than
  completing a sequence you abandoned.
- **Three actions:** click the element, `data-cm-key-focus="#id"`, or
  `data-cm-key-href="…"`. A link is a link, so the default (click) is enough
  for one.
- **A tap does what the chord does.** An ACTION-bearing binding — the map's
  help trigger, a `data-cm-key-focus` control, a `data-cm-key-href` control —
  is also bound to `click`, because a phone has no keyboard to press: the
  visible button and the key are one control, not two. A bare chord-only
  binding keeps its own click, and the layer never re-dispatches `click()` on
  itself (that is how a naive binder recurses forever).

Three guards, each one a bug a hand-rolled layer ships:

1. **A caret keeps its plain keys.** A plain key never fires from an
   `<input>`, `<textarea>`, `<select>` or contenteditable — `/` types a slash
   instead of jumping. A chord with `mod` or `alt` still fires, so `mod+k`
   works while you are typing.
2. **Shift is the character's, not the author's.** `?` is Shift+/ on a US
   layout, so a printable key matches by the character it produced and needs
   no `shift+` prefix; a NAMED key (`enter`, `escape`, `arrowdown`) compares
   Shift exactly. Lowercasing the comparison instead would make Shift+G fire
   a plain `g` binding.
3. **Hidden and disabled controls are not in the map.** A closed drawer keeps
   its links in the DOM, so the layer asks `checkVisibility()` — not
   "does a rect exist" — and skips `disabled` / `aria-disabled="true"`.

`aria-keyshortcuts` is published on every single-chord binding, spelled with
the platform modifier (`Control+K`, `Meta+K`), because that is what assistive
technology reads. A sequence publishes nothing: the attribute has no syntax
for one, so inventing a spelling would announce a shortcut nobody can press.

`data-cm-keys-help` builds the map — a `<dialog class="cm-dialog cm-keys">`
appended on first use and refilled from the scope's live bindings on every
open. It is DERIVED, so it cannot document a key that no longer exists, and a
label comes from `data-cm-key-label`, then `aria-label`, then the element's
own text. `data-cm-keys-title` sets the sheet's heading.

### Print — the page a reader keeps

Print is a render mode, and the library owns it the way it owns the dark
theme: in the layer, not in each consumer's stylesheet. `@media print` in
`components.css` (plus the print palette in `tokens.css` and one `@page`
rule) is what turns `File → Print` and `Save as PDF` into a page worth
keeping.

Five decisions, each one a defect that shipped before this existed, all
measured in WebKit on the showcase:

1. **Paper is light.** Browsers print with backgrounds OFF, so the page
   arrives on white paper carrying the SCREEN's text colour — dark's
   `--ink` is `#e8e8e8`, which is **1.23:1** against paper, i.e. blank.
   Under print the ink family resolves the LIGHT palette, value for value:
   one ink-on-light ramp to maintain, not a third set of greys that can
   drift from both themes. The selector list repeats the theme blocks'
   specificity (`:root[data-theme='dark']`, `:root[data-theme='light']`)
   because `:root` alone is (0,1,0) and loses to them in either load order.
2. **What scrolls prints whole.** A scroll container prints its VISIBLE
   window: `.cm-scrollarea` held 747px of content in a 222px box, so 525px —
   70% of the table — never reached the page. Scroll containers are
   unclipped (`max-height: none` **and** `overflow: visible`; either one
   alone leaves the box cutting or scrolling), and a printed `pre` wraps
   (`white-space: pre-wrap`) instead of losing the tail of a long line. The
   unclipping does not widen the page: measured at A4, 806px before and
   after, and the 12px is a table's own min-content width.
3. **Chrome does not print.** Header, burger, scrim, drawer, search field,
   copy buttons, reading-progress bar, pager, bell and the armed revert
   banner are `display: none !important`. The `!important` is load-bearing:
   a state rule like `.cm-js .cm-nav-toggle` is (0,2,0) and would otherwise
   keep the burger on paper. A RESOLVED revert notice still prints — the
   banner is the countdown, the notice is the record.
4. **An inverted fill keeps its text.** `.cm-btn--primary`, `.cm-bubble`,
   `.cm-term__jump-tail` and a selected calendar day paint `--ink` behind a
   `--bg` label; with backgrounds dropped the label prints white on white.
   `print-color-adjust: exact` and its `-webkit-` twin (WebKit is the engine
   verified here) keep the fill that carries the contrast. Only the four
   blocks MEASURED inverted are listed — the terminal is not among them,
   because the print palette already prints it light.
5. **A link prints where it went.** `.cm-prose a[href^="http"]::after` adds
   ` (url)` in `--text-micro`. Absolute http(s) only: `attr(href)` on a bare
   `a` would print `/blog` and `#top` as if they were addresses.

Plus the page-break hygiene every printed document needs: rows, cards, code
blocks, terminals and table rows are `break-inside: avoid`, and a prose
heading is `break-after: avoid` so it is never left alone at the foot of a
page. `@page { margin: 14mm 12mm }` gives the printer its gutter — in
millimetres, because a page context has no element, so `var()` cannot reach
it.

**What it costs.** The armed revert banner is hidden (a printed "revert in
10s" is a lie), the header's identity is gone (the footer still carries
it), and a table wider than the page still overflows by its own min-content
width — CSS cannot scale a table, and clipping it would be worse.

`tests/measure-print-webkit.py` drives the real page:
`emulate_media(media='print')` at an A4 page box, then reads the computed
palette, the chrome list, the scroll containers, the exact-fill list and a
link fixture. It is the other half of `tests/mutate-print.py`, which proves
each source check can fail.

### JS API

```js
cliMono.getTheme();      // 'dark' | 'light'
cliMono.applyTheme('light');
cliMono.toggleTheme();
cliMono.getStyle();      // 'void' | 'iris' | ... whatever <html> offers
cliMono.applyStyle('iris');   // sets data-cm-style AND persists it
cliMono.cycleStyle();    // next offered style, wrapping
cliMono.init(rootEl);    // re-bind after client-side navigation
```

#### Styles: a second look, independent of the theme

A *style* is the whole look at once — typeface, radii, palette. `void` is
the terminal look and stays the default; `iris` is the dashboard look.
A style is **independent of the theme**, so `data-cm-style` never writes
`data-theme`: a site can offer iris in dark and in light.

A page opts in by naming what it offers, once, on the root element:

```html
<html data-cm-styles="void,iris">          <!-- offered, in cycle order -->
      data-cm-style="void">                <!-- optional: the author's pick -->
      data-cm-style-key="my-site-style">   <!-- optional: storage key, default cm-style -->
```

**A page that declares no `data-cm-styles` has exactly one style and the
whole axis is inert.** `getStyle()` reports `void`, `applyStyle()` refuses
anything, and the guard below writes nothing — which is why every existing
consumer is byte-identical after this change.

Resolution order, highest first, and the same order in the guard and in
`getStyle()`, so a reload cannot disagree with the first paint:

1. `?cm-style=iris` in the URL. **Never persisted** — a compare view puts
   one style in each iframe and the two frames must not share a choice.
2. the stored choice, under `data-cm-style-key` (default `cm-style`).
3. the author's own `data-cm-style` attribute.

A value the list does not offer is ignored at every step, so a typo cannot
brick the next visit into a style with no CSS behind it.

`applyStyle(name)` fires a `cm:style` event on `<html>` with
`detail.style`, and keeps the `theme-color` meta in step by re-reading
`--bg` — the chrome colour follows the style's palette, not a literal.

A button opts in with `data-cm-style-toggle`; the runtime labels it with
the style it will switch **to** (`aria-label="Switch to iris style"`) and
keeps `aria-pressed` honest when there is a second style to be pressed
away from. Binding is per element via `data-cm-style-toggle-bound`, so a
second `init()` is still a no-op.

#### The style FOUC guard

`src/js/cli-mono-style-guard.js` is the style half of the head guard, and
a **separate file** from `cli-mono-theme-guard.js`: that one is byte-synced
into consumers and is asserted to touch `data-theme` and nothing else.

```astro
---
import styleGuard from '../js/cli-mono-style-guard.js?raw';
---
<head>
  <script is:inline set:html={themeGuard} />
  <script is:inline set:html={styleGuard} />   <!-- after the theme guard, before CSS -->
```

`cliMono.styleInitScript()` returns the same code as a string, for a
consumer that copied only the runtime. It is a copy, so
`tests/styles/runtime.mjs` compares the two byte for byte and fails on any
difference.

Run the style tests on their own with `node tests/styles.mjs` (or
`node tests/styles/runtime.mjs`); `npm test` runs them after the contract
suite.

`init()` can be called as often as a page likes. It binds each element once,
and it lets go of what it bound for elements that have since left the
document: a listener on `window`, `document` or a media query that was
attached on behalf of an element is removed the next time `init()` runs, or
the first time it fires, whichever comes first. So a client-side navigation
that swaps the body and calls `init()` ends with the same number of
listeners it started with.

```bash
npm run build && npm run preview &
OEM_UI_URL=http://127.0.0.1:4321/ python3 tests/verify-init-idempotent.py
OEM_UI_URL=http://127.0.0.1:4321/ python3 tests/mutate-init-idempotent.py
```

## Styles

A *style* is a second LOOK — typeface, radii, palette — and it is
**independent of the theme**. `data-cm-style` never writes `data-theme`,
so a site can offer iris in dark and in light, and a subtree can be void
inside an iris page. Two styles ship today:

- **`void`** — the terminal look, and the default. A page that declares
  no `data-cm-styles` has exactly this one style and the whole axis is
  inert, so every existing consumer is byte-identical.
- **`iris`** — the dashboard look: Inter for the chrome and the body,
  rounded corners, the zinc palette. In this repo the three files live at
  `src/styles/styles/iris.tokens.css`, `src/styles/styles/iris.font.css`
  and `src/styles/styles/iris.css`; an install flattens them (below).

### Load order

```
tokens.css → iris.tokens.css → iris.font.css → base.css → components.css → iris.css
```

```html
<link rel="stylesheet" href="/styles/cli-mono/tokens.css" />
<link rel="stylesheet" href="/styles/cli-mono/iris.tokens.css" />
<link rel="stylesheet" href="/styles/cli-mono/iris.font.css" />
<link rel="stylesheet" href="/styles/cli-mono/base.css" />
<link rel="stylesheet" href="/styles/cli-mono/components.css" />
<link rel="stylesheet" href="/styles/cli-mono/iris.css" />
```

That is the **installed** layout (`install.sh --styles iris`, below), where
the iris files sit flat beside `tokens.css` with no `styles/`
subdirectory. The oem-ui repo itself keeps them under
`src/styles/styles/`.

The iris tokens win over `tokens.css` on **specificity**, not order:
`iris.tokens.css` declares `:root[data-cm-style='iris']` — (0,2,0) —
against `tokens.css`'s `:root` — (0,1,0). The iris font file only
declares an `@font-face`. Only `iris.css` must load **after**
`components.css`: it is the delta, and a delta that loads before
`components.css` is a delta `components.css` overrides. Drop the three
`iris.*` lines and the page is void; the base layers never change.

### The two guards

Both FOUC guards are inlined in `<head>`, the **theme guard first, then
the style guard**, both before the charset and before any stylesheet:

```html
<head>
  <script is:inline set:html={themeGuard} />   <!-- data-theme -->
  <script is:inline set:html={styleGuard} />   <!-- data-cm-style -->
  <meta charset="utf-8" />
  <!-- stylesheets follow -->
</head>
```

They are separate files on purpose: `cli-mono-theme-guard.js` is
byte-synced into consumers and the suite asserts it touches `data-theme`
and nothing else, so style persistence lives in its own
`src/js/cli-mono-style-guard.js`. The style guard is a no-op on a page
whose `<html>` declares no `data-cm-styles`.

### Install a style

```bash
./scripts/install.sh /path/to/project --styles iris
```

Beside the five default files, that lands in
`<project>/src/styles/cli-mono/`:

```
iris.tokens.css
iris.css
iris.font.css
fonts/OFL.txt
fonts/inter-latin-wght-normal.woff2
```

plus `src/js/cli-mono-style-guard.js` beside the runtime. Without
`--styles` the install is byte-identical to a run from before styles
existed.

### Astro: the `styles` prop

`<Head styles={['void', 'iris']} stylesHref="/styles/global.css">`
inlines the style guard right after the theme guard and links
`iris.tokens.css`, `iris.font.css` and `iris.css` in the order above.
`<Header styles={['void', 'iris']}>` renders a style toggle beside the
theme toggle. The page still owns `<html data-cm-styles="void,iris">`:
the prop drives the stylesheets, the attribute drives the guards and the
runtime, and the two must agree.

The three iris files hang off one directory, `irisBase`, and the
optional `stylesDir` prop is how a page says which:

- **Omit `stylesDir`** (the default, and what this repo's own showcase
  does): `irisBase` is the `styles/` subdirectory of `stylesHref`'s own
  directory. With `stylesHref="/styles/global.css"` that is
  `/styles/styles/iris.*.css` — the **repo** layout, where the style
  files live under `src/styles/styles/`.
- **Pass `stylesDir`** for the installed layout. `install.sh --styles
  iris` copies the three files FLAT, BESIDE `tokens.css`, so there is no
  `styles/` subdirectory and the default would link three 404s and iris
  would never paint. A page installed that way passes the tokens' own
  URL directory: `<Head … stylesHref="/cli-mono/tokens.css"
  stylesDir="/cli-mono">` links `/cli-mono/iris.tokens.css`,
  `/cli-mono/iris.font.css` and `/cli-mono/iris.css`.

Two details of the prop. It is a URL prefix, not a filesystem path: a
leading slash is kept as given, anything else resolves against the page
like `stylesHref` does, and a trailing slash is dropped, so `stylesDir=""`
is the site root. And the iris links need a page sheet to hang off, so
they are emitted only when `stylesHref` is set — `stylesDir` on its own
links nothing.

### Scoped adoption

A subtree carries both attributes, because the theme of a subtree is
`data-cm-theme` and never `data-theme`:

```html
<div data-cm-style="iris" data-cm-theme="dark">…</div>
```

### The hook tokens a style re-values

A new style re-values the shape hooks instead of restating component
rules — the [Shape hooks](#shape-hooks--the-values-a-second-look-re-values)
table above lists each one with void's default (`--font-ui`,
`--radius-lg` / `--radius` / `--radius-sm` / `--radius-pill`,
`--label-case` / `--control-case`, `--label-track` / `--control-track`,
`--leading-body`, `--head-weight`, `--font-features`, and the per-theme
`--primary` / `--primary-fg` and `--control-hover-bg` /
`--control-hover-fg` pairs).

### Add a new style

A style is four things, or it is not a style:

1. **A tokens file**, `src/styles/styles/<name>.tokens.css`, declaring
   every colour void declares as a hex in each theme block, with the
   hook tokens re-declared.
2. **A deltas file**, `src/styles/styles/<name>.css`. Its rules are in
   [AGENTS.md](AGENTS.md): every selector starts with
   `:where([data-cm-style='<name>'])`, no colour properties, values are
   keywords, `0` or `var()` only, logical properties only.
3. **A `tests/styles/` check**, so the palette is graded the way
   `tests/styles/tokens.mjs` and `tests/styles/delta.mjs` grade iris.
4. **The per-style harness sweeps**: `tests/verify-status-colour.py`
   and `tests/verify-forced-colors.py` read the offered list from
   `<html data-cm-styles>` and loop over it, so a new name is measured
   in both themes without a harness change.

## Astro components

Copy from `src/astro/` and set your identity in `config.ts`:

| Component | Renders |
|---|---|
| `Head.astro` | meta, canonical, OG, FOUC guard |
| `Header.astro` | sticky nav, brand, theme toggle |
| `HeaderLink.astro` | one nav link, `aria-current` when it is this page |
| `Gauge.astro` | radial score ring (`<meter>`, `pct` must be 0-100) |
| `LogStream.astro` | live log panel (`.cm-term` + follow hooks) |
| `Footer.astro` | meta row + status line |
| `PageHead.astro` | kicker / title / sub block |
| `SectionHead.astro` | the heading that opens a section, at the second scale step. `sub` and `action` are slots |
| `PostHead.astro` | article head with byline |
| `PostRow.astro` | one list row |
| `StatusStrip.astro` | label / value status line |
| `Stat.astro` | one metric tile inside a `.cm-stats` list. `tone` (`ok`/`warn`/`err`/`info`) adds `.cm-tone--<tone>`, the status hue on the top edge |
| `TimelineItem.astro` | one dated record, with the `now` variant |
| `Card.astro` | one card inside a `.cm-cards` grid. Slots for head, body and foot |
| `Project.astro` | one project card inside a `.cm-projects` grid. `name` / `period` / `blurb` / `note` / `stack` (array of tag strings) / `href`; the blurb is a plain string prop, the em dash is CSS. `pending` renders a non-interactive `aria-hidden` reserved slot instead of a link |
| `Kv.astro` | a key/value list. `entries` (array of `{ term, value, href? }`), plus `flush` and `link` modifiers; owns the `display: contents` pair wrapper and the value link |
| `Meter.astro` | one labelled proportion bar. Throws on a `pct` outside 0-100. `tone` (`ok`/`warn`/`err`/`info`) adds `.cm-tone--<tone>`, the status hue on the fill |
| `Sparkline.astro` | one series, no axes, for a table cell. `label` and `summary` are required: the shape is meaningless without a name and the trend in words |
| `Progress.astro` | one linear progress bar. `value`/`max`/`label`, and `scroll` (true or a selector) hands the bar to the runtime's reading-progress driver. `label` is required: it is the `progressbar`'s name, and an unnamed progressbar announces a number with nothing it measures |
| `CodeBlock.astro` | a `<pre>` with a language label and a copy button. Throws on a missing `id` |
| `Diff.astro` | a split/unified diff. `rows` (array of `{ kind, text, old?, new? }`); the marker is a glyph plus a hidden word, never colour alone |
| `Trace.astro` | the `<ol class="cm-trace">` wrapper for a run log. Pairs with `TraceStep.astro` |
| `TraceStep.astro` | one `<li>` of a trace. `state` (`idle`/`running`/`done`/`error`) picks the glyph AND the hidden state word; `id` + slot content make it a real disclosure |
| `Tree.astro` | a nested file/record tree. `nodes` (array of `{ label, href?, open?, children? }`), `label` required on the root call; recurses into itself for a branch's children |
| `Back.astro` | the `.cm-back` link above a detail page. `href` required; `label` (or the slot; "back" when neither) and `arrow` (default ←, `aria-hidden`) |
| `Chip.astro` | one `.cm-chip`. `variant` (`ok`/`warn`/`err`/`info`/`set`) adds the glyph and the status hue; `action` makes it a tap-floor control. The slot text is the accessible text: there is no label override |
| `Crumbs.astro` | a `.cm-crumbs` breadcrumb `nav`. `items` (array of `{ label, href? }`; the last one is `aria-current="page"`), `ariaLabel` (default "Breadcrumb"; give a second trail on one page its own) |
| `Field.astro` | a `.cm-field`: label, the control (slot), help and error. `label` required; `for`, `required` (draws the `*`), `help`, `error` (emitted `hidden`; `data-cm-validate` or the consumer reveals it) |
| `Kbd.astro` | a `<kbd class="cm-kbd">` from `key` or the slot, or a `.cm-kbd-group` chord from `keys` (an array, or a space-separated string) |
| `Alert.astro` | a `.cm-alert`. `variant` (`ok`/`warn`/`err`/`info`/`loading`, default `info`), `title`, `text` and the slot, and `role` (defaults to `alert` for `err`, `status` otherwise) |
| `Pager.astro` | a `.cm-pager` nav of real links. `total` required; `current`, `href` (a template with `{page}`), `ariaLabel`. Without `ariaLabel` the name is derived ("Pagination, page 2 of 12") so two pagers on a page are two distinct landmarks |
| `State.astro` | an empty / loading / error `.cm-state` block. `title` required; `mark`, `body` (the paragraph), `text` (the one-line hint), an `actions` slot, `id`, `class` |
| `Avatar.astro` | a square `.cm-avatar`: `initials`, or `src` + `alt` for a photo; `size` (`sm`/`md`/`lg`) |
| `DataTable.astro` | a `.cm-table` from `columns` (`{ key, label, align?, sortable? }`) and `rows`. A `sortable` column renders `th scope="col" aria-sort` with a `button.cm-table__sort` and opts the table into `data-cm-sort`. Per-row cell content is the default slot as a function: `{(row, key) => …}`; return nothing to fall back to the value |
| `Search.astro` | the `.cm-search` field with its clear button. `placeholder`, `value`, `wide`, `id`, `clearLabel`, `autocomplete` |
| `Tabs.astro` | a `.cm-tabs` widget the runtime drives. `tabs` (labels or `{ label, disabled }`), `orientation`, `ariaLabel`, and `id`, the prefix of every tab and panel id (unique per render when omitted, so two `<Tabs>` on a page never share `aria-controls` targets). Panels are the `panel-0`, `panel-1` … slots |
| `Dialog.astro` | a native `<dialog class="cm-dialog">`: head (title + `head` slot), body (default slot), `foot` slot. `variant` `''` / `alert` / `sheet`; `alert` renders `role="alertdialog"` so the decision is announced as one. `title`, `ariaLabel`, `open` (specimens only) |
| `Callout.astro` | the in-prose `.cm-callout`. `variant` (`ok`/`warn`/`err`/`info`) and `title` required; the slot is the body. The mark is the variant's `::before`, never a prop |
| `Endpoint.astro` | the method badge + path row heading an API entry. `method` (`get`/`post`/`put`/`patch`/`delete`) and `path`; each `{token}` in the path renders as `.cm-endpoint__param` |
| `Param.astro` | one parameter or response row (`.cm-param`). `name`, `type`, `in`, `required` for a parameter; `status` + `tier` for a response; the slot is the description |

```astro
---
import Header from '../components/Header.astro';
import HeaderLink from '../components/HeaderLink.astro';
import Footer from '../components/Footer.astro';
---
<Header
  links={[{ href: '/blog/', label: 'notes' }, { href: '/about/', label: 'about' }]}
  homeHref="/"
/>
<slot />
<Footer items={['astro', 'static']} contactHref="mailto:you@example.com" />
```

### The two nav states

A nav link can be in two states at once, and they answer different questions.
Keep them as two attributes or the first scroll event will erase the other.

- **`active`** — *where you are.* Set it on the `Link` (or let `<HeaderLink>`
  decide), and it renders `aria-current="page"`.
- **`is-active`** — *what you are reading.* The runtime's scroll-spy sets it
  on the link whose section you are in. It needs a `[data-cm-nav]` container
  and a target per link, and `<Header>` emits both: the spy id is inferred
  from a `#section` href, so a one-page site gets it for free.

```astro
<!-- multi-page: the current page -->
<HeaderLink href="/blog/">notes</HeaderLink>

<!-- section pages: keep it lit while you read one -->
<HeaderLink href="/docs" matchSegment>docs</HeaderLink>

<!-- one-pager: hand the links to the scroll-spy -->
<Header links={[{ href: '#intro', label: 'intro' }, { href: '#api', label: 'api' }]} />
```

`<HeaderLink>` normalises trailing slashes, query strings, hashes and the
site `base` before comparing, and never marks an external href as current.
It emits only the attribute — the look stays with
`.cm-header__link[aria-current='page']`, so a hand-rolled nav and this
component cannot drift apart.

No component hardcodes site identity — everything comes from `config.ts` or
props, so one library serves many projects.

## Accessibility

- Every text color passes **WCAG AA (4.5:1)** against every surface it lands
  on, in both themes. The test suite computes this from the real hex values,
  so a future tweak that breaks it fails `npm test`.
- Focus is always visible. The house style is a dim 1px outline that
  brightens on interaction; never remove it without replacing it. The ring
  is `--focus`, an alias of `--ink-faint`, so it clears 3:1 against every
  surface in both themes and `npm test` computes that from the token values.
- `prefers-reduced-motion` disables the cursor blink and all transitions.
- Decorative glyphs (`▸`, `●`, the cursor) are `aria-hidden`.
- **Forced colors** (Windows High Contrast) keeps every state and every
  drawn mark. That mode repaints each background to the system canvas and
  drops each box-shadow, which is how this library says "selected" and how
  it draws a meter. One block at the end of `components.css` answers it
  with system colours: `CanvasText` for a mark that is drawn (a meter or
  progress fill, the reading bar, the burger's bars), `Highlight` and
  `HighlightText` for the one that is selected (tab, segment, pager link,
  calendar day, list row, table row). Text and chips on a selected surface
  take the same pair. Not covered: a chart's series are told apart by grey
  level alone, so they are one colour in this mode, and the slider's filled
  portion is a gradient, which the mode drops.

  ```bash
  npm run build && { npm run preview & }
  OEM_UI_URL=http://127.0.0.1:4321/ python3 tests/verify-forced-colors.py
  OEM_UI_URL=http://127.0.0.1:4321/ python3 tests/mutate-forced-colors.py
  ```

  The first flips each state on a live specimen and requires the picture
  to change, and measures every piece of text on a selected surface against
  what is behind it. The second removes each rule in turn and requires a
  named check to fail.

### The `hidden` attribute

`hidden` always hides, on any element, whatever the component declares.
The browser implements the attribute with a low-priority
`[hidden] { display: none }`, which any `display` in a stylesheet
overrides, so a `<div class="cm-alert" hidden>` used to paint an empty
bordered box. The base layer now carries

```css
[hidden]:not([hidden='until-found']) { display: none !important; }
```

and the components layer carries the same rule for elements with a
`cm-` class, for a scoped adoption that does not load `base.css`. A
consumer only flips the attribute. `hidden="until-found"` is left to the
platform, because it has to stay findable.

## Development

```bash
npm install
npm run dev       # showcase on the LAN at http://<lan-ip>:4321
npm run build     # static build
npm test          # contract tests (contrast, tokens, runtime, a11y, LAN bind)
```

Both `dev` and `preview` bind `0.0.0.0`, so the showcase is reachable from any
device on your network. Astro's default is `127.0.0.1`, which gives you a
"connection refused" from a phone or laptop no matter what port you open, so
the bind is set in `astro.config.mjs` **and** in the npm scripts, with a test
that fails if either one loses it. Verify on the LAN IP, not localhost:

```bash
hostname -I | awk '{print $1}'                    # your LAN IP
curl -s -o /dev/null -w '%{http_code}\n' http://$(hostname -I | awk '{print $1}'):4321/
```

This is a static showcase with no write routes and no credentials, so it is
fine unauthenticated inside your own network. It is bound to the LAN only: no
DNS record points at it and no port is forwarded on the router.

The `showcase/` and `src/pages/[...family].astro` pages render every component, so
`npm run build` is a real compile of the whole library.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). In short: tokens are the contract,
new components ship with a test, and if it changes the look of an existing
component, it goes in `CHANGELOG.md`.

## License

MIT

## Documenting the design language

The showcase's foundation section exists so the system can be read, not
just copied: colour swatches, the type scale, every spacing step and the
shape/motion tokens, each rendered from the token it documents. A swatch
paints `var(--ink-dim)`; a spacing bar is `width: var(--space-N)`. Nothing
in that block is typed as a literal, so the page cannot drift away from the
system it demos — and a test enforces that.

`.cm-swatch` and `.cm-spec` are library components, not showcase-local, so
a consumer can document its own tokens the same way.
