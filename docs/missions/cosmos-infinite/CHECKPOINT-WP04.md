# Checkpoint WP04 update

- Drag verified with real title-bar pointer handlers: Browser window moved `(96,64)` → `(112,156)`, and reload restored `(112,156)`.
- `setPointerCapture` in `GenesisModuleHost.tsx` wrapped in try/catch so a rejected capture cannot abort drag/resize.
- Evidence: `docs/missions/cosmos-infinite/evidence/wp04/04-window-before-drag.png`, `05-window-after-drag.png`.
- Resize still NOT VERIFIED: Playwright mouse automation hits its 30 s limit; dispatched resize events did not change geometry.
