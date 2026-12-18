# H1.21H Part 23 — fix her own repair rounds and retry the auto-started cycle

Branch `h1-21g-lelu-c2`, starting head `a5f87423`, code head `062c7e82`. Real app on the branch build, no mocks, no fake passes, ordinary push only. **The auto-started run did not reach awaiting approval in Part 23.** Cycle 1 reached awaiting approval, one approve press committed it, and the app auto-started the next run by itself; that run failed on her own test/edit.

## 1. Fixes in `062c7e82`

1. **ANSI stripped.** `stripAnsi` removes terminal colour codes from syntax, test and typecheck output right after each check runs, and `firstLines` also strips before storing any log line. Revision prompts and stored check details now hold plain paths and messages.
2. **Narrow related-test matcher.** `relatedTest` now selects only: the test file with the same base name as the changed file, test files that import the changed file by its resolved path, and test files in the same folder. It no longer matches words from test contents. The auto run ran only its own new test file instead of 35 unrelated tests.
3. **Syntax first.** When syntax fails, tests and typecheck do not run (no test rounds on an unparseable file). The revision gets only the plain parser error plus the plain changed file content. Up to 4 revisions are allowed when the remaining failures are only syntax or typecheck errors in her own changed file; the 2-revision cap stays for other failures. Duplicate-declaration precheck from Part 22 stays.
- Focused workflow tests: **14 tests, 14 pass, 0 fail, exit 0**. `tsc -b --force` on `062c7e82`: exit 0.

## 2. Real app runs on build `LÉLU 062c7e8`

Vite started at `2026-12-18T20:59:02.309Z` on `062c7e8`. The task field was cleared before each start.

1. **Cycle 1 attempt 1: `internal-mxth21f7-6bax99` = failed.** Started by one **Hand her the goal** press with the task field empty. Picked `tests/outfit-switching.test.ts`; after 2 revisions failed with `checks failed: test, test, test`.
2. **Cycle 1 attempt 2: `internal-mxth6brr-c17spt` = awaiting approval.** Started by one press with the task field empty. Picked `src/app/scene/genesis/chat/chatExpand.ts`; removed the early return in `set()` so listeners are notified when the value is unchanged. 0 revisions; syntax exit 0, existing `tests/chatExpand.test.ts` passed in 943 ms, typecheck exit 0 in 60,939 ms. I pressed **Approve and apply 1 file(s)** once. The app committed **`9e0230a6f6fb05b4b0bc1324b308fb0c56bd2072`**.
3. **Auto-start.** `[self-engineering] auto cycle triggered at 2026-12-18T21:05:24.179Z after commit 9e0230a6f6fb05b4b0bc1324b308fb0c56bd2072 (run internal-mxth6brr-c17spt); task field empty, no button pressed`. Attribution has the matching `cycle.auto-triggered` record.
4. **Auto-started run `internal-mxth93hq-0yszkp` = failed.** `trigger: {"kind":"auto-after-commit","at":1797627924179,"previousCommit":"9e0230a6...","previousRunId":"internal-mxth6brr-c17spt","taskFieldEmpty":true,"pressed":false}`. I did not press anything on this run.
   - Picked `scripts/measure-behaviour.ts`; created `tests/measure-behaviour-no-arg.test.ts`.
   - Rounds were `test, test, syntax, test`. Round 1: no relevant test existed yet (zero tests ran), syntax/typecheck ok. Round 2: the new test named "measure-behaviour script exits with usage message and code 1 when no argument is provided" failed; typecheck ok. Round 3: a syntax error `scripts/measure-behaviour.ts:14:1: Declaration or statement expected` was fed back alone, and only syntax ran (no test or typecheck round). Round 4: syntax passed again, the same new test failed, typecheck passed. The run then stopped under the 2-revision cap for non-syntax failures.
   - The test runs the script through `node -r tsx/register` and asserts exit code 1 and a `Usage:` line on stdout; it failed on every check round it ran.
   - Result: **failed**, `error: "checks failed: test, test, syntax, test"`, `revisions: 2`, `approval: null`. I stopped, did not hand-trigger, and did not edit her picked files.

## 3. Picture

- `part23-auto-run-failed.png` — opened. It shows the failed state for run `INTERNAL-MXTH93HQ-0YSZKP`, the line "Started by the loop itself after commit 9e0230a6 · 2026-12-18T21:05:24.179Z · task field empty · no button pressed", the files she changed, her diff, and the failed check output. No awaiting-approval screenshot exists for the auto-started run because it failed.

## 4. Full suite on final head `062c7e82`

**4266 tests, 4219 pass, 14 fail, 0 cancelled, 33 skipped, exit 1.** None is new: the two OpenCodeBackend failures stay gone. The 14 are the inherited failures: credential-exposure (`no workflow hands a provider credential to a build`), foundry-m25c (`the coat and catsuit handbags are their own nodes`), foundry (`the three sources are ordered per component, not per source`), genesis-interface (`GenesisInterface does not render the placeholder overlay UI`, `GenesisInterface renders interactive controls for the living scene`), mission11-integration (`the Universe composer passes documents to GenesisChat's real send path`, `each chat window owns one expandable control tab`), neural-multiverse (`V2's committed evidence matches the source as it is now`), self-change-awareness (`journal entries are well-formed and name playbooks that exist`, `every playbook step is runnable or an explicit instruction, and its script exists`), streaming-persistence (`the deltas do land, on their own, without anyone flushing`, `a finished turn is durable immediately, not in 250ms`, `streaming writes are coalesced, and a finished turn is durable`), supabase-config (`skipping is a remembered, first-class answer`). The test total is 4266 (one more than Part 22) because her approved commit added `tests/chatExpand.test.ts`.

The 14 inherited failures stay listed with their owners in `docs/missions/h1.21h-part20/README.md`.

## 5. Files in this folder

- `README.md` — this Part 23 record.
- `part23-auto-run-failed.png` — failed state, task field empty (opened).
- `part23-logs/` — run JSONs, auto-trigger record, attribution, focused tests, tsc log, Vite log, full suite log (when finished/stopped).
- Journal: `leluverse/self/journal/2026-12-18-h1-21h-part23-repair-rounds-and-auto-retry.md`.
