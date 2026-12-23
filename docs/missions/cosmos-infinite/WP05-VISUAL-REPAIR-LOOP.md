# WP05 — Visual acceptance and autonomous repair loop

**State: PASS for the bounded observe → diagnose → repair → verify loop and real before/after repairs.**

## Loop implementation
- `src/core/visual/VisualRepairLoop.ts`: `runVisualRepairLoop` and `runVisualProbeSuite` record before observation, diagnosis, repair attempt, after observation, state (`verified`, `repaired`, `failed`, `blocked`), timestamps and a summary. Retries are bounded; a missing/repair-error probe is `blocked`; success requires a post-repair observation.
- `tests/cosmos-infinite-visual-loop.test.ts`: 6/6 pass.

## Real failure probes and repairs
| Probe | Fault made | Detected | Repair | Before / after evidence |
|---|---|---|---|---|
| Missing data | Removed the opening briefing node from the open workspace | `detectedMissing:true` | Reloaded app and reopened workspace | `evidence/wp05/01-missing-briefing-fault.png` → `02-missing-briefing-repaired.png` (8 confirmed, 1 assumed, 2 missing) |
| Broken navigation | Removed the "Your workspace ↓" pill from Home | `detectedMissing:true` | Reloaded app | `evidence/wp05/03-broken-navigation-fault.png` → `04-broken-navigation-repaired.png` |
| Unresponsive control | Expand on a steward-placed Memory window stayed inline, no backdrop | `pres:inline, backdrop:false` | Fixed `isExpanded` in `GenesisModuleHost.tsx` | `evidence/wp04/02-memory-expanded-after-fix.png` → `03-memory-expanded-working.png` |
| Failed message delivery risk | Opening a module unmounted `CoreChat` | `[data-core-chat]` absent with module open | Kept `CoreChat` mounted and hidden while modules own the screen | `evidence/wp04/probe.json`; DOM node stayed connected through module open/minimize/close |
| Rendering defect — overlap | Composer covered the fourth opening-briefing row | Screenshot | Briefing top offset in `cosmosWorkspace.css` | `evidence/wp02/03-before-composer-overlap.png` → `04-opening-briefing-after-fix.png` |
| Rendering defect — broken frame | Upcoming video had no public preview frame and rendered a broken image | Screenshot | Unavailable-frame placeholder, playable-video selection, honest `LOGIN_REQUIRED` fallback | `evidence/wp03/01-youtube-analysis-nasa.png` → `03-youtube-analysis-nasa-honest.png` |

## Evidence paths
- `docs/missions/cosmos-infinite/evidence/wp05/01`–`04`, `probe.json`
- `docs/missions/cosmos-infinite/evidence/wp04/01`–`06`, `probe.json`
- `docs/missions/cosmos-infinite/evidence/wp02/03`, `04`
- `docs/missions/cosmos-infinite/evidence/wp03/01`, `03`, `06`

## Regression tests
- `tests/cosmos-infinite-visual-loop.test.ts` 6/6 pass; `npm run typecheck` exit 0; full `npm test` counts in WP08.
