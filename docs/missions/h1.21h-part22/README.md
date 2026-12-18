# H1.21H Part 22 — fix the two OpenCode failures and retry the auto-started cycle

Branch `h1-21g-lelu-c2`, starting head `ffdcd0d7`, final head `3b279fa0`. Real app on the branch build, no mocks, no fake passes, ordinary push only. **The auto-started run did not reach awaiting approval in Part 22.** Cycle 1 reached awaiting approval, one approve press committed it, and the app auto-started the next run by itself; that run failed on her own edit.

## 1. Why her picked change was wrong (`a61bd798`)

Cycle 1 in Part 21 (`162b9567`) changed `plugins/integration/opencode.ts` so `baseUrl()` returned `"http://localhost"` when `OPENCODE_BASE_URL` was unset. That broke the adapter's stated contract at the top of the same file: an unset base URL must report `not_configured`, contact nothing, and never substitute the local engine. It made two tests fail in `tests/opencode-integration.test.ts`.

I restored `baseUrl()` to return `""` when unset, leaving the rest of the picked change intact. `tests/opencode-integration.test.ts`: **7 tests, 7 pass, 0 fail, exit 0**. I did not change those test expectations. Commit `a61bd798`.

## 2. Root cause in the approving check (`3b279fa0`)

Cycle 1's check ran only the test the model named (`tests/OpenCodeBackend.test.ts`, which does not cover the adapter), not the existing `tests/opencode-integration.test.ts` that imports `plugins/integration/opencode.ts` directly.

- `InternalEngineeringWorkflow` now reads every runnable test file in the copy and adds to `relevantTests` every existing test that covers a changed module (name match or content reference) and every test that imports it directly. A green check now means the covering tests still pass.
- A focused test fixture in `tests/h1-4-internal-engineering.test.ts` was changed to hold no covering test, so the "zero tests ran is a failure" rule is still tested.
- Focused workflow tests: **14 tests, 14 pass, 0 fail, exit 0**. `tsc -b --force` on the final head: exit 0.
- Commit `3b279fa0`.

## 3. Auto-started failure on `outfitCommand.ts` (`3b279fa0`)

- The revision prompt now receives the raw failing test output (last 3,500 chars), the raw typecheck output (last 3,500 chars), and the raw syntax output, up to 7,000 chars total, instead of short summaries. The duplicate-export error (`Transform failed`, TS2323, TS2393) and failing test names are therefore fed into the next revision.
- `precheckChangedFiles` now rejects a changed file that adds a duplicate function or duplicate exported declaration before any check runs, naming the duplicate.

## 4. Real app runs on build `LÉLU 3b279fa`

Vite started at `2026-12-18T20:34:30.144Z` on `3b279fa`. The task field was cleared before each start.

1. **Cycle 1 attempt 1: `internal-mxtg5yq1-ggn890` = failed.** Started by one **Hand her the goal** press with the task field empty. Picked `scripts/measure-behaviour.ts`; created `tests/measure-behaviour-no-arg.test.ts`. After 2 revisions it failed with `checks failed: test, test, test, test`: the new test expected exit 0 and a usage line, but the script exited non-zero; typecheck passed every round.
2. **Cycle 1 attempt 2: `internal-mxtgdwbx-xuss9c` = awaiting approval.** Started by one press with the task field empty. Picked `src/app/scene/genesis/chat/chatExpand.ts` and created `tests/chatExpand.test.ts`. Revision 1 fixed a syntax error at line 77; final checks: syntax exit 0 in 1,239 ms; test passed in 767 ms; typecheck exit 0 in 51,915 ms; acceptance: 1 added assertion at top level of a test. I pressed **Approve and apply 2 file(s)** once. The app committed **`8698cd835e7b538f0ce48093cfdd03d4717ae377`**.
3. **Auto-start.** The apply route logged: `[self-engineering] auto cycle triggered at 2026-12-18T20:44:15.824Z after commit 8698cd835e7b538f0ce48093cfdd03d4717ae377 (run internal-mxtgdwbx-xuss9c); task field empty, no button pressed`. The attribution file has the `cycle.auto-triggered` record with the same detail.
4. **Auto-started run `internal-mxtghwtr-khzg5c` = failed.** `trigger: {"kind":"auto-after-commit","at":1797626655824,"previousCommit":"8698cd83...","previousRunId":"internal-mxtgdwbx-xuss9c","taskFieldEmpty":true,"pressed":false}`. I did not press anything on this run. Picked `src/core/asre/character/shape.ts`. After 2 revisions it failed with `checks failed: syntax, test, typecheck, syntax, test, typecheck, syntax, test, typecheck` (and a third revision attempt was rejected/narrow). In all three rounds syntax failed with `src/core/asre/character/shape.ts:130:1: '}' expected`; typecheck failed with `TS1005: '}' expected` at line 130 and `nearestColor` at line 76:40; the related-test run covered 35 test files and did not pass. `approval: null`. I stopped, did not hand-trigger, and did not edit her picked file.

## 5. Picture

- `part22-auto-run-failed.png` — opened. It shows the real app's failed state (`run ended failed`) with the task field empty. This is the failed-state screenshot requested when the auto-started run fails. No awaiting-approval screenshot exists for the auto-started run because it failed.

## 6. Full suite on final head `3b279fa0`

**4265 tests, 4218 pass, 14 fail, 0 cancelled, 33 skipped, exit 1.** The two OpenCodeBackend failures are gone and the count is back to the 14 inherited failures (credential-exposure; foundry-m25c; foundry; genesis-interface x2; mission11-integration x2; neural-multiverse; self-change-awareness x2; streaming-persistence x3; supabase-config).

The 14 inherited failures stay listed with their owners in `docs/missions/h1.21h-part20/README.md`.

## 7. Files in this folder

- `README.md` — this Part 22 record.
- `part22-auto-run-failed.png` — failed state, task field empty (opened).
- `part22-logs/` — run JSONs, auto-trigger record, attribution record, focused tests, tsc log, full suite log (when finished/stopped).
- Journal: `leluverse/self/journal/2026-12-18-h1-21h-part22-fixes-and-auto-retry.md`.
