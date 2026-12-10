## Unreleased — CSS QA crawl fixes (css7)

### Fixed

- **Seven geometry defects from the 2026-12-05 QA crawl, in both styles.**
  Each carries a contract check in `tests/run.mjs` (`css7-1` … `css7-7`)
  that failed before its fix and passes after; the browser evidence is
  in the commit messages.
  - Tabs and the tight inline input now take the 44px tap floor from
    their own component rules instead of relying on base.css's
    coarse-pointer element default, which a tab or input that is not
    the matched element never received (39px/35px and 29px/26px at
    390px).
  - `--msglist-gutter-narrow` is 2.75rem, so the nowrap timestamp fits
    its track on narrow screens.
  - `pre > code` sizes to its longest line (`min-width: max-content`),
    so a long code line scrolls inside the block instead of clipping.
  - The small button's coarse-pointer floor is asserted as base.css's
    element default: restating it on `.cm-btn--sm` would hide the
    documented fine-pointer step-down.
  - The scrolling header link strip fades at its cut edge, and the
    mask is cleared under forced colors.
  - `[id]` targets carry `scroll-margin-block-start` from
    `--header-h`, so anchors inside nested scrollers clear the sticky
    header too.
