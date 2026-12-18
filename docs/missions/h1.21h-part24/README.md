# Part 24 — script tests, child streams, revision caps

Clock: started 2026-12-18T21:17:27Z, hard stop 2026-12-18T21:42:27Z.
Branch `h1-21g-lelu-c2`, starting head `43ccef6f`, final code head `b9e88705`.

## 1. Real reason `node -r tsx/register` failed

In the Part 23 workspace (`internal-mxth93hq-0yszkp`), with Node `v24.22.1` and tsx `v4.23.1`:

```
node -r tsx/register scripts/measure-behaviour.ts
exit 1, stdout empty
stderr: Error [ERR_PACKAGE_PATH_NOT_EXPORTED]: Package subpath './register' is not defined by "exports" in .../node_modules/tsx/package.json
```

Existing passing script tests use `node_modules/.bin/tsx` directly; `tests/h1-19-persistent-memory.test.ts` does:

```ts
const TSX = path.join(ROOT, "node_modules", ".bin", "tsx");
const result = spawnSync(TSX, [SCRIPT, mode], { cwd: ROOT, encoding: "utf8", timeout: 180_000 });
```

Verified in the Part 23 workspace: `node_modules/.bin/tsx scripts/measure-behaviour.ts` exits 1 with stdout `Usage: node measure-behaviour.ts <file>` and empty stderr. In the repo, `scripts/verify-attention-bounds.ts` exits 0 and prints `Seeding 220 memories...`.

## 2. Changes in `b9e88705`

- Added exported `scriptTestGuide(scriptPath)` in `src/core/engineering/InternalEngineeringWorkflow.ts`: exact working `spawnSync(path.join(ROOT, "node_modules", ".bin", "tsx"), [SCRIPT], { cwd: ROOT, encoding: "utf8", timeout: 180000 })` pattern, assertions that include child `stdout` and `stderr` in every failure message, assert script exit code and printed line, and a rule not to change the script's normal behaviour for the test.
- Prompt uses the guide when the picked/current file is under `scripts/` (implementation prompt, test-only repair prompt, revision prompt).
- Test failure output kept longer: test output tail 6000 chars and revision failure text 9000 chars, so child stderr/stdout in assertion messages reaches the revision prompt.
- Revision caps: 3 when the only failure is a test created in this run (`onlyCreatedTestFailing`), 4 own-file syntax/typecheck as before, otherwise 2.
- Focused test `tests/h1-21h-part24-script-spawn.test.ts` verifies the guide's spawn command runs existing `scripts/verify-attention-bounds.ts`, asserting exit 0 and printed line.

## Checks

- Focused `tests/h1-21h-part24-script-spawn.test.ts`, `tests/h1-4-internal-engineering.test.ts`, `tests/h1-21g-pipeline-acceptance.test.ts`: 15 tests, 15 pass, 0 fail, exit 0 (`part24-logs/part24-focused-tests.txt`).
- `npx tsc -b --force`: exit 0 (`part24-logs/part24-tsc.txt`).
- Full suite on `b9e88705`: tests 4267, pass 4220, fail 14, skipped 33, exit 1 (`part24-logs/part24-full.txt`). The 14 are the inherited failures:
  1. no workflow hands a provider credential to a build
  2. the coat and catsuit handbags are their own nodes
  3. the three sources are ordered per component, not per source
  4. GenesisInterface does not render the placeholder overlay UI
  5. GenesisInterface renders interactive controls for the living scene
  6. the Universe composer passes documents to GenesisChat's real send path
  7. each chat window owns one expandable control tab
  8. V2's committed evidence matches the source as it is now
  9. journal entries are well-formed and name playbooks that exist
  10. every playbook step is runnable or an explicit instruction, and its script exists
  11. the deltas do land, on their own, without anyone flushing
  12. a finished turn is durable immediately, not in 250ms
  13. streaming writes are coalesced, and a finished turn is durable
  14. skipping is a remembered, first-class answer

## Real-app cycles

- Attempt 1 `internal-mxthws0c-xt6zgk`: failed rev=2, checks `test,test,test`, files `src/core/avatar/outfitCommand.ts`, `tests/outfit-switching.test.ts` (`part24-logs/internal-mxthws0c-xt6zgk.json`).
- Attempt 2 `internal-mxti1fa3-swzivq`: reached `awaiting-approval` rev=1, files `plugins/integration/opencode.ts`; checks syntax:true, test:false, typecheck:true, syntax:true, test:true, typecheck:true (`part24-logs/internal-mxti1fa3-swzivq.json`). The page was reloaded to inspect it, which reset the in-page run panel. The apply endpoint later refused it with 409 `Run "internal-mxti1fa3-swzivq" has no changed files to apply` after a newer run became active.
- Attempt 3 `internal-mxti9a23-77mi42`: clear-field goal run blocked rev=0: Groq 429 daily TPD limit, OpenRouter returned HTTP 200 with empty choice (finish_reason length). Not approved, no auto-start.

Auto-started run reached awaiting approval: **NO**. No auto-start was triggered because no awaiting run could be approved in the live page state before the clock stop. No auto-run screenshot exists; `part24-blocked-not-auto.png` is the blocked goal-run screen.

Slowest step: attempt 2 cycle (21:27:28Z → 21:31:10Z, about 3m42s including 55s typecheck); attempt 3 ran until 21:38Z before reasoning rungs failed.

## Needed from you

A fresh 25-minute window with reasoning tokens available: approve the awaiting-approval run in the live page without reloading, then observe and screenshot the auto-started run. Also re-run the full suite on the post-approval head after a successful apply (the suite above ran on `b9e88705`, before any apply commit).
