## Unreleased — CSS QA crawl fixes (css7)

### Fixed

- **Seven geometry defects from the 2026-12-05 QA crawl, in both styles.**
  Each carries a contract check in `tests/run.mjs` (`css7-1` … `css7-7`)
  that failed before its fix and passes after; the browser evidence is
  in the commit messages.
  - The tab and tight-input small-target hits were FINE-pointer
    crawl readings (39px/35px and 29px/26px at 390px on a fine
    pointer); on a coarse pointer both already take the 44px floor
    from base.css's element default (`[role='tab']`, bare `input`).
    No CSS came with this branch for them - what changed is that the
    suite now pins the negative (no ungated floor on the component)
    and the coarse defaults, so the distinction cannot regress.
  - `--msglist-gutter-narrow` is 2.75rem, so the nowrap timestamp fits
    its track on narrow screens.
  - `pre > code` sizes to its longest line (`min-width: max-content`),
    so a long code line scrolls inside the block instead of clipping.
  - The small button's coarse-pointer floor already existed at the
    base commit - it is the component's own coarse rule in
    `components.css`, because base.css's element default for
    `<button>` loses the cascade to `.cm-btn--sm { min-height: 0 }`.
    The crawl's 16-32px hit is the fine-pointer step-down working as
    designed in a dense row; this branch adds no CSS for it and pins
    the floor instead (scope guard: exactly one coarse block may set
    it, from `var(--tap)`).
  - The scrolling header link strip fades at its cut edge, and the
    mask is cleared under forced colors.
  - `[id]` targets carry `scroll-margin-block-start` from
    `--header-h`, so anchors inside nested scrollers clear the sticky
    header too. At 1440px and up the rail forces `--header-h` to 0,
    so the margin there resolves to the `--space-2` term alone and
    the target sits at the viewport top by the rail's design.
