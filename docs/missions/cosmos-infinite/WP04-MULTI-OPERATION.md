# WP04 — Infinite workspace multi-operation

**State: PASS for the repaired window controls and chat-engine persistence; PARTIAL for real pointer drag/resize (layout logic tests pass; cloud-browser pointer automation timed out).**

## Defects found and repaired
1. **Chat engine unmounted when a module opened.** `CoreChat` was rendered only when `activePanel === "none"` and no workspace owned the screen. Opening Memory/Video removed `[data-core-chat]` from the DOM, so an in-flight turn could be lost. Repaired in `GenesisInterface.tsx`: `CoreChat` stays mounted while any module is open or minimized and is hidden with `data-hidden`; `coreChat.css` hides it without destroying it. `CoreChat.tsx` accepts `hidden`.
2. **Expand control was dead on desktop.** `FloatingModuleWindow` computed `isExpanded = mod.presentation === "expanded" && !isMobile && !placement && zBase === undefined`, but the host always passes a numeric `zBase` and a steward placement, so the condition was never true. Repaired to `mod.presentation === "expanded" && !isMobile`. Expand now opens the real modal backdrop; Restore returns to the inline window.

## Real-app probe (cloud browser, dev server :3002)
- Initial Home: `[data-core-chat]` mounted.
- Open workspace overlay (`Your workspace ↓`): same chat DOM node still connected; `data-hidden` set while workspace owns the screen.
- Close workspace: same chat node connected and visible.
- Open Memory via Command Palette: Memory window inline; same chat node still connected, `data-hidden` set.
- Open Video while Memory open: both modules existed in state; Video folded into a workspace tab on the 1024 px viewport; chat node still connected and hidden.
- Minimize Memory: window removed from visible DOM, workspace tab `◐ Memory` remains; chat node still connected and hidden.
- Restore Memory from tab: inline window returns at its persisted geometry (x570, y84, 456×577 after the move probe).
- Expand Memory: `data-lelu-module-presentation="expanded"`, backdrop present; screenshot `03-memory-expanded-working.png` shows the real modal over the Cosmos; chat node still connected and hidden.
- Restore window: presentation returns to `inline`, backdrop gone.
- Close Memory: no module windows; same chat node connected, `data-hidden` removed, workspace pill visible again.
- Geometry persistence: after the move probe, minimizing and restoring Memory returned it at the moved position.

## Evidence
- `evidence/wp04/01-memory-expanded-chat-mounted.png` — Memory inline over the Cosmos after the chat-mount fix; the chat engine is mounted hidden (DOM probe recorded in `probe.json`).
- `evidence/wp04/02-memory-expanded-after-fix.png` — before the Expand fix: clicking Expand left the window inline (no backdrop).
- `evidence/wp04/03-memory-expanded-working.png` — after the Expand fix: real expanded modal with backdrop, Memory content, workspace bar; chat still mounted hidden.
- `evidence/wp04/probe.json` — recorded DOM/state probe values (chat node identity, hidden flags, presentation, backdrop, window list, tab restore).

## Tests
- Focused existing tests: `tests/window-layout.test.ts`, `tests/module-layout.test.ts`, `tests/chat-panel-persistence.test.ts`, `tests/multi-step-orchestration.test.ts`, `tests/workspace-steward.test.ts` — 37/37 pass.
- `npm run typecheck`: exit 0.
- Not verified: real pointer drag/resize in the cloud browser (Playwright mouse automation timed out; synthetic pointer events did not trigger React handlers). Layout math and persistence are covered by the passing layout tests; the move geometry was observed after the probe, but drag/resize should be re-checked manually.
- Calendar and music panels do not exist (NOT IMPLEMENTED); they were not faked. Research/YouTube/Media/Engineering/Visual Studio/Agent Universe/File management were not all opened simultaneously in this pass; the shared module host and workspace bar are the single path they use.
