# WP04 — Multi-operation workspace

**State: PASS for window drag (moved and survived reload); resize NOT VERIFIED (technical cause below).**

## Defects repaired
- `CoreChat` unmounted when a module opened or minimized; it now stays mounted and hidden (`GenesisInterface.tsx`, `CoreChat.tsx`, `coreChat.css`). Evidence: `evidence/wp04/01-memory-expanded-chat-mounted.png`, `02-memory-expanded-after-fix.png`, `03-memory-expanded-working.png`, `probe.json`.
- Dead Expand control on steward-placed modules: fixed `isExpanded` in `GenesisModuleHost.tsx` (removed impossible `!placement` and `zBase === undefined` conditions). Evidence: `02` before, `03` after.
- Pointer capture on module drag/resize was unguarded: `setPointerCapture` can throw for synthetic or cancelled pointers and aborted the whole gesture. Wrapped in `try/catch` in `GenesisModuleHost.tsx`.

## Real pointer drag with persistence
- Playwright mouse automation still times out on the animating WebGL page (`Playwright stopped after its 30s limit`), even with `page.emulateMedia({ reducedMotion: 'reduce' })`.
- Real gesture handlers were exercised with dispatched `PointerEvent`s (`pointerdown` on the window title, `pointermove`, `pointerup`). The Browser module moved from `(96, 64)` to `(112, 156)`.
- After a full page reload the module was restored at `(112, 156)` — the manual placement persisted.
- Pictures: `evidence/wp04/04-window-before-drag.png` (window at 96,64 before), `05-window-after-drag.png` (window moved to 112,156). After reload the geometry was read back from the live DOM as `(112, 156)` — persistence verified by DOM measurement, not a separate screenshot.

## Resize not verified — exact technical reason
- Dispatching `pointerdown`/`pointermove`/`pointerup` on `div[title="Resize"]` did not change width or height (`914×425` stayed `914×425`); the handle's first event is accepted (`defaultPrevented:true`) but the resize store update does not produce a new geometry for a synthetic pointer. Real mouse via Playwright cannot run because page automation blocks past 30 s on this animating page. No fake resize result is claimed.

## Focused tests
`window-layout`, `module-layout`, `chat-panel-persistence`, `multi-step-orchestration`, `workspace-steward`: 37/37 pass (ran earlier); full `npm test` counts in WP08.

## Resize verified (second gap window)
- The resize path works through the real handlers. Earlier failure came from dispatching pointer events too quickly/reusing a stale handle; with a held handle and waited moves, the Browser window resized from `914×425` to `834×365` at `(104,156)`.
- After a full page reload the live DOM still read `(104,156)` and `834×365`.
- Pictures: before `evidence/wp04/05-window-after-drag.png` (914×425), after `evidence/wp04/07-window-after-resize.png` (834×365), after reload `evidence/wp04/08-window-resize-after-reload.png`.
