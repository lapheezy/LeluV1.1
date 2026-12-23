# Split View compatibility

## What Split View is on this branch

The workspace composition model is the theme line's: `WorkspaceBar` +
`arrangeWorkspace` + `WorkspaceStewardStore` + `moduleLayout.ts`, with modes
`auto`, `tile`, `split`, `focus`, `stack`, `fullscreen` and a phone divider
(`PhoneDivider`) that re-arranges live as it is dragged. Windows are modules
with a presentation (`inline`, `minimized`, `closed`), a z-index and a rect;
`ModuleLayoutStore` persists rects and manual placement.

Mission 44.3 did **not** implement a competing composition model. Its only
spatial interfaces are the navigator and the laboratory panel; the laboratory is
a tab in `GenesisSelfDevPanel`, i.e. one more module inside whatever
composition the steward lays out.

## Ownership boundaries after the merge

| Concern | Owner | 44.3's contribution |
|---|---|---|
| Which windows are shown and where | `arrangeWorkspace` / `moduleLayout` | none — uses the API |
| Window state (inline/minimized/closed) | `ModuleLayoutStore` | none |
| Panel content | `GenesisSelfDevPanel` | the Laboratory tab |
| What paints, and how often | `SceneRenderBudget` + profile | the profile guard (see renderer-lifecycle) |
| Navigation | `SpatialNavigator` (radial dial) | none after reconciliation |

## Conflict and resolution

`SpatialNavigator.tsx` (9 hunks) and `spatialNav.css` (3 hunks) collided because
Mission 44.3's checkpoint carried the canonical worktree's **earlier** navigator
(the `lso-*` orbit markup) and the theme line had replaced it with the radial
dial (`lsn-*`, `RadialMenu`). Taking 44.3's copy would have reverted the dial and
broken Split/nav coexistence. Resolved in favour of the theme line, with the
migration recorded, because the checkpoint's own commit message says those 95
paths were accumulated uncommitted work from Missions 41–44.2 — not a feature of
Mission 44.3.

Consequence, stated plainly: `src/app/scene/spatial/orbitLayout.ts` is now used
by tests only (the live navigator is the dial). It was kept rather than deleted
— the geometry is still tested and it belongs to an earlier mission's work — and
is recorded as a dead-code risk in the main report.

## Checks

| Check | Result |
|---|---|
| Split/tile/stack/focus geometry, resize, hides | `window-layout`, `module-layout`, `home-layout-overlap` — pass |
| layout restore and manual placement | `module-layout` — pass |
| covered pane does not paint | `scene-test-mode`, `render-architecture` — pass |
| the dial and the workspace bar do not both claim navigation | `cosmos-navigation`, `spatial-chat` — pass |
| laboratory inside a split composition | browser validation, see `browser-evidence.md` |

## What was NOT verified

* Two independent browser profiles side by side (multi-window on two monitors)
  — **NOT RUN**.
* Physical iPhone Split (the theme line verified it on an emulated iPhone;
  this mission did not repeat it) — **NOT RUN**.
