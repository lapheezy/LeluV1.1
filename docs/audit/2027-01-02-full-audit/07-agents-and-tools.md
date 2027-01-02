# 07 Agents and tools — tool sweep fault settled

## The fault the first pass found
116 of 228 tools registered, 44 NOT REACHABLE, 24 refuse with a reason, 2 HUNG, sweeps exit 124.

## Verdict with evidence: test harness fault, not app fault
Root cause in `scripts/proof/tools-sweep.mts`: `stepOf` used `.find()` and returned the **first** step named `services`, which is a permanent `PENDING` placeholder pushed by deferred startup; the real `services` result is appended after it. The script waited 60 s for `services === "FAILED"` (never true in a browser), so it skipped loading the 30 deferred registrars. Only 116/228 tools registered; the rest were reported NOT REACHABLE. That is the harness, not the app.

Fix: `stepOf = (...steps ?? []).filter(x => x.step === name).at(-1)`.
Re-run (4 shards, server on :4173, each shard exit 0, ~5 s, no exit 124):

| Number | Before (broken harness) | After (fixed) |
|---|---:|---:|
| Tools registered | 116 / 228 | **287** |
| Tools with an executor | – | **254** |
| Worked | – | **94** |
| Refused with a reason | 24 | **160** |
| NOT REACHABLE | 44 | **0** |
| HUNG | 2 | **0** |
| THREW / EMPTY / LOOSE | – | **0 / 0 / 0** |
| Registrars loaded | 30 skipped | **30 / 30** |

- Slowest calls: `avatar.move` 20,008 ms (refused with a reason), `avatar.gesture` 6,009 ms, `diagnostics.run` 1,827 ms, `resources.audit` 1,448 ms, `research.board` 1,056 ms.
- Refusals are answers, not silence: each has a reason text (e.g. `research.web` says it needs the router's provider registry and memory brain and was called without them).
- Raw rows: `data/tools-sweep-fixed.json` (254 rows).
- Unit suites for tools passed in this pass (tool availability, calling, discovery, schema scoping inside the 96 passing tests).

## Re-run on the fixed harness (second pass, 4 shards, server on :3000)
- Same result, exit 0 on all 4 shards, 287 tools registered, 254 with an executor, 30/30 registrars loaded after 613 ms (loaded directly): **93 worked, 161 refused with a reason, 0 NOT REACHABLE, 0 HUNG, 0 THREW, 0 EMPTY, 0 LOOSE**.
- Raw rows: `data/tools-sweep-rerun.json` (254 rows).
- One row differs from the first pass: `world.export` was `worked` before ("Exported 2 objects as STL … 5,673 bytes") and is `refused with a reason` now ("Nothing to export: this environment has no objects.", 1,895 ms). The new browser page had no world objects yet; the refusal is a clear answer, not silence, and the tool is reachable. All other 253 verdicts match the first pass.

**Verdict: app tools are reachable; the 116/228 result was a harness timing/wait bug. Fixed and re-run: 254 reachable/answering, 0 NOT REACHABLE, 0 HUNG.**
