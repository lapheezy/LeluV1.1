# Overlapping see-through panels — fix written, checks not yet run (2026-12-21 ~20:30–20:37 UTC)

## Cause
- Module windows (`[data-lelu-module-window]`, including NEW CHAT / Chat workspace / variants / Cosmos / Browser) took their background from the theme glass panel (`var(--lelu-surface-bg, genesisTheme.glass.panel)`) with a backdrop blur. That panel is see-through, so the Chat Universe header, chat list and Earth behind it read through the top window.
- The Chat Universe stayed visible and tappable underneath an inline module window, so three layers stacked and only the top one took taps.

## Fix written (`src/index.css`)
- `[data-lelu-module-window]` is now opaque: background `rgba(11, 5, 29, 0.97)` with an opaque gradient, no backdrop blur.
- Inner `.genesis-window-frame`, `.lcu-win-body` and `.lst-root` are transparent so the solid window is the one surface.
- While a module window is present and not folded (`html:has([data-lelu-module-window]:not([aria-hidden]))`), `.lcu-main`, `.lcu-head`, `.lcu-rail`, `.lcu-rail-scrim`, `.lcu-timeline`, `.lcu-filters`, `.cosmos-workspace` and `.cw` are `visibility: hidden` and `pointer-events: none`.

## Checks NOT yet run (stopped at the 5 minute clock)
- No elementFromPoint 9-point result per view, no 20-point panel opacity/contrast numbers, no before/after pictures at 1024 and 390x844, no close-up, and no tap-then-mount log run after this CSS change.
- Views affected: NEW CHAT, Chat workspace, each chat variant, Cosmos, workspace, Browser panel. None are verified clean yet.
