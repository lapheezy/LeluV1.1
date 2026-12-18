# H1.21H Part 21 — test import rewrite, cycle 1 approval, and failed auto-started run

Branch `h1-21g-lelu-c2`, starting head `28881073` (pushed at the start of this window), final code head `997fc3a1`. The real app ran the branch build with no budget overrides, no mocks and no fake provider. **The zero-press auto-started cycle reaching awaiting approval is NOT proven in Part 21.** Cycle 1 reached awaiting approval and one approve press committed it, and the app auto-started the next run by itself. That auto-started run failed on her own edit, so it did not reach awaiting approval.

## 1. Fixes in this window

### `28881073` (already pushed at the start, from the previous window)
- One-line precheck fix: `TOP_LEVEL_TEST` accepts a top-level `await test(...)` / `it(...)` / `describe(...)` call.

### `997fc3a1` — test imports relative to `tests/`
- `rewriteTestImports(content)` rewrites every test import that points at `src/` or `scripts/` to the real path from `tests/`. `../../src/app/...` and `src/app/...` both become `../src/app/...`; `../src/...` stays the same. It runs in `applyGeneratedEdits` for every test file the model writes (first edit, test-only repair, and revision).
- `resolveImportPath` now returns `null` when `..` goes above the repository root, instead of silently treating it as the root.
- `testImportBlocker` runs in `precheckChangedFiles` before any check: it resolves every `src/` or `scripts/` test import and fails with a clear message if the path is not relative, resolves outside the repository, or resolves to a file that does not exist in the copy.
- Prompt lines now tell the model that a test in `tests/` imports a source file as `"../"` plus its repo path.
- No other rule was loosened.
- `npx tsc -b --force` on `997fc3a1`: exit 0 (`part21-logs/part21-tsc-final.txt`).

## 2. Cycle 1 on build `LÉLU 997fc3a` — run `internal-mxtf5pzi-xg21q6` = awaiting approval

Vite started at `2026-12-18T20:05:58.772Z` on `997fc3a`. I cleared the task field and pressed **Hand her the goal** once at `2026-12-18T20:06:47.496Z` (`trigger: manual-goal, taskFieldEmpty: true, pressed: true`).

- Filter skipped 11 files that cannot be tested under plain Node (`part21-logs/part21-auto-candidate-filtered.txt` and the run JSON).
- Chose `plugins/integration/opencode.ts`; changed `baseUrl()` to return `"http://localhost"` instead of `""` when `OPENCODE_BASE_URL` is unset.
- Checks: syntax exit 0 in 1,245 ms; test passed in 631 ms (one existing test file, unchanged); typecheck exit 0 in 49,382 ms.
- Status `awaiting-approval`, `revisions: 0`, `approval` requested at the approval boundary.
- I pressed **Approve and apply 1 file(s)** once at about `2026-12-18T20:08:11Z`. The app applied the file and committed **`162b95679b41662d9531146acda259fb07fa5981`**. The approval record says `Approval: local-dev:owner (local-development, ui-press)`.

## 3. Auto-start and the auto-started run — run `internal-mxtf7jzy-g59uhw` = failed

- The apply route logged `[self-engineering] auto cycle triggered at 2026-12-18T20:08:13.027Z after commit 162b95679b41662d9531146acda259fb07fa5981 (run internal-mxtf5pzi-xg21q6); task field empty, no button pressed` (`part21-logs/part21-auto-trigger.txt`).
- The attribution file has `cycle.auto-triggered`: "Commit 162b9567... of run internal-mxtf5pzi-xg21q6 finished; the loop starts the next cycle by itself at 2026-12-18T20:08:13.027Z; the task field was empty and no button was pressed."
- `internal-mxtf7jzy-g59uhw` has `trigger: {"kind":"auto-after-commit","at":1797624493027,"previousCommit":"162b9567...","previousRunId":"internal-mxtf5pzi-xg21q6","taskFieldEmpty":true,"pressed":false}`. I did not press anything on this run.
- Picked file: `src/core/avatar/outfitCommand.ts`. New test: `tests/outfit-reset.test.ts`. The import rewrite worked: the test file imported `../src/core/avatar/outfitCommand`.
- Result: **failed** at `2026-12-18T20:10:55.753Z` after 2 revisions, `error: "checks failed: test, test, test, typecheck"`, `failure.kind: "checks-failed"`, `approval: null`.
- Exact failure by round:
  1. Syntax passed; `tests/outfit-switching.test.ts` failed 2 of 3 tests ("a chat request switches her look through the real wardrobe, coat ↔ catsuit" and "she changes on her own by occasion, and keeps a look a person chose"); typecheck passed.
  2. Syntax passed; the new test "parser returns reset command for reset input" failed and the same two `outfit-switching` tests failed; typecheck passed.
  3. Syntax passed; the test run failed with `Transform failed with 2 errors` — `Multiple exports with the same name "parseOutfitCommand"` at `src/core/avatar/outfitCommand.ts:67:16`; typecheck failed with `TS2323 Cannot redeclare exported variable 'parseOutfitCommand'` and `TS2393 Duplicate function implementation`.
- I stopped after this failure. I did not hand-trigger another run, did not fake a pass, and did not edit the picked file.

## 4. Pictures

- `part21-auto-start-log.png` — opened. It shows the log line: `[self-engineering] auto cycle triggered at 2026-12-18T20:08:13.027Z after commit 162b95679b41662d9531146acda259fb07fa5981 (run internal-mxtf5pzi-xg21q6); task field empty, no button pressed`.
- The requested picture of the auto-started run at awaiting approval with the task field empty does **not** exist because the auto-started run failed. No substitute picture is claimed.
- `part21-cycle1-failed.png` (from the previous window, build `2888107`) remains as earlier evidence only.

## 5. Full suite

Full suite on final head `997fc3a1`: **4265 tests, 4216 pass, 16 fail, 0 cancelled, 33 skipped, exit 1, duration 748,266 ms** (`part21-logs/part21-full.txt`).

Two failures are new in `tests/OpenCodeBackend.test.ts` (OpenCode server adapter) and come from her approved cycle-1 commit `162b9567` (`baseUrl()` now returns `"http://localhost"` when unset):
- `an unset base URL reports not_configured and contacts nothing`
- `a task is refused, not redirected to another engine, when unconfigured`

`tests/h1-21h-part18-rungs.test.ts` passes now (its Part 20 fix held). The 14 inherited failures remain recorded with their owners in `docs/missions/h1.21h-part20/README.md`: credential-exposure, foundry-m25c, foundry, genesis-interface ×2, mission11-integration ×2, neural-multiverse, self-change-awareness ×2, streaming-persistence ×3, supabase-config. This run has those 14 plus the 2 new OpenCode failures.

## 6. Files in this folder

- `README.md` — this Part 21 record.
- `part21-auto-start-log.png` — picture of the auto-trigger log line (opened).
- `part21-cycle1-failed.png` — earlier window failure picture (build `2888107`).
- `part21-logs/` — run JSONs (cycle 1 and auto run), attribution records, auto-trigger log, candidate filter log, tsc log, full suite log, Vite log, commits.
- Journal: `leluverse/self/journal/2026-12-18-h1-21h-part21-filter-and-failed-cycle.md`.
