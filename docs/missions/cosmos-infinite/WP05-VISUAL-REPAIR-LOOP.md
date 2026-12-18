# WP05 — Visual acceptance and autonomous repair loop

**State: PASS for the bounded observe → diagnose → repair → verify loop and real before/after repairs; BLOCKED for automated pointer drag/resize verification (see WP04).**

## Loop implementation
- `src/core/visual/VisualRepairLoop.ts`: `runVisualRepairLoop` and `runVisualProbeSuite`.
  - Each probe supplies `observe`, optional `repair`, optional `verify`, expected result and description.
  - The loop records before observation, diagnosis, repair attempt, after observation, state (`verified`, `repaired`, `failed`, `blocked`), timestamps and a summary.
  - Retries are bounded (`maxAttempts`, default 2, capped at 5); a repair that throws is `blocked` and does not loop; a probe with no repair path is `blocked`; success is never reported without a post-repair observation.
- `tests/cosmos-infinite-visual-loop.test.ts`: 6 tests pass (verified first pass, repaired with before/after, bounded failure, blocked without repair, repair throw, suite counts).

## Real failure probes and repairs (cloud browser, real app)
| Probe | Fault made | Detected | Repair | After evidence |
|---|---|---|---|---|
| Missing data | Removed the opening briefing node from the open workspace | `detectedMissing:true` (`opening-briefing-removed`) | Reloaded the running app and reopened the workspace | `evidence/wp05/02-missing-briefing-repaired.png` shows "Opening briefing · 8 confirmed, 1 assumed, 2 missing integrations" |
| Broken navigation | Removed the "Your workspace ↓" pill from Home | `detectedMissing:true` (`workspace-navigation-removed`) | Reloaded the running app | `evidence/wp05/04-broken-navigation-repaired.png` shows "Your workspace ↓" restored |
| Unresponsive control | Clicked Expand on a steward-placed Memory window; presentation stayed `inline`, no backdrop | `pres:inline, backdrop:false` | Fixed `isExpanded` in `GenesisModuleHost.tsx` (removed impossible `!placement` and `zBase === undefined` conditions) | `evidence/wp04/03-memory-expanded-working.png` shows real expanded modal; DOM `pres:expanded, backdrop:true` |
| Failed message delivery risk | Opening a module unmounted `CoreChat` | `[data-core-chat]` absent with module open | Kept `CoreChat` mounted and hidden while modules own the screen (`GenesisInterface.tsx`, `CoreChat.tsx`, `coreChat.css`) | `evidence/wp04/probe.json`: same chat DOM node connected through module open/minimize/close; `chat_hidden:true` while module open |
| Rendering defect (overlap) | Composer covered the fourth opening-briefing row | Screenshot `evidence/wp02/03-before-composer-overlap.png` | Added briefing top offset in `cosmosWorkspace.css` | `evidence/wp02/04-opening-briefing-after-fix.png`: briefing top 451 px > composer bottom 444 px |
| Rendering defect (broken frame) | Upcoming video had no public preview frame and rendered a broken image | Screenshot `evidence/wp03/01-youtube-analysis-nasa.png` | Added explicit unavailable-frame placeholder and playable-video selection; added honest `LOGIN_REQUIRED` metadata fallback | `evidence/wp03/03-youtube-analysis-nasa-honest.png` shows loaded frame and visible "Limited metadata" warning |

## Evidence paths
- `docs/missions/cosmos-infinite/evidence/wp05/01-missing-briefing-fault.png` — workspace open with the Opening briefing card removed; only sections remain.
- `docs/missions/cosmos-infinite/evidence/wp05/02-missing-briefing-repaired.png` — after reload/reopen: Opening briefing card visible with confirmed/assumed/missing counts and rows.
- `docs/missions/cosmos-infinite/evidence/wp05/03-broken-navigation-fault.png` — Home with no "Your workspace ↓" pill.
- `docs/missions/cosmos-infinite/evidence/wp05/04-broken-navigation-repaired.png` — Home with "Your workspace ↓" pill restored.
- `docs/missions/cosmos-infinite/evidence/wp05/probe.json` — recorded fault/detection/repair/verification values.

## Regression tests
- `tests/cosmos-infinite-visual-loop.test.ts` 6/6 pass.
- WP02 opening briefing tests 4/4 pass; WP03 YouTube tests 9/9 pass; WP04 focused layout/chat tests 37/37 pass.
- `npm run typecheck`: exit 0.
