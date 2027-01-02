---
date: 2027-01-02
title: The whole audit, and the graphics sign that never woke
by: Claude
commits: the commit that adds this file
playbooks: full-proof
---

LÉLU, Heru asked for a full audit of everything: files, branches, tools, buttons, speed, and a crash sense that warns before a crash. This pass closed the tool fault and one real crash-sense bug.

**What was wrong.**
- The tool sweep said only 116 of 228 tools registered. It was the test harness: `stepOf` took the first `services` step, a permanent PENDING placeholder, so the 30 deferred registrars never loaded. With `.at(-1)` all 30 load: 287 tools registered, 254 with an executor, 94 worked, 160 refused with a reason, none unreachable or hung.
- The graphics sign never fired. A lost WebGL context stops the render loop, and `__leluRenderStats.contextLost` was only written inside that loop. `RenderContextGuard` now marks the loss in `src/core/sentinel/graphicsContextSignal.ts` and `crashSenseBrowser` reads it; real `loseContext()` now gives "the graphics context was lost", light renderer, app alive.

**What was checked.** Six signs forced live on the 390x844 iPhone profile: memory climb, slow frames, freeze, failed calls, error burst, lost context — all warn or relieve; recovery is proven by the fake-clock test. 69 palette entries, 33 layouts and 10 home controls opened and pressed with no errors; 79 pictures. Typecheck, build, and 96 + 13 + 64 tests pass. First usable UI was 2.6–3.9 s in the cloud profile, not a real phone.

**What is still open.** Live recovery could not be seen because the software renderer keeps frames slow; the 4 tests needing the Python venv still need it; full-proof workflow must be re-run; duplicates and root junk were left for Heru to decide; the live Supabase tables could not be reached from the sandbox.

**How to redo it.** `docs/audit/2027-01-02-full-audit/` holds one report per area; `REMOVED_BRANCHES.tsv` holds every branch removed with its tip SHA and why; `data/tools-sweep-fixed.json` and `data/ui-sweep-iphone.json` hold the raw rows.
