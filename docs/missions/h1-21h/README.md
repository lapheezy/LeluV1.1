# H1.21H — the loop in the app, and two cycles LÉLU chose herself

Everything here is output of real commands and real runs. The logs are the commands' own stdout.

## Logs (committed)

| File | What it is |
|---|---|
| `logs/tsc.txt` | `npx tsc -b --force` with the User-Agent and token-budget fixes in place. Last line: `TSC_EXIT:0`. |
| `logs/tsc-after-cycles.txt` | `npx tsc -b --force` after both of her commits. Last line: `TSC_EXIT:0`. |
| `logs/full-suite.txt` | the full suite: `ℹ tests 4197`, `ℹ pass 4146`, `ℹ fail 18`, `SUITE_EXIT:1`. Every failing test name is inside it. |

The `tsc` log contains no compiler output because a clean run prints nothing; the exit code line is the result.

## What changed (not by her)

- The nine flagship type errors: real shapes (`computed` basis in the coverage row, `toleranceStacks` instead of the absent `fits`, `computed.verdict` instead of a verdict on the stack, the obsolete `fits` key removed from the pendant package).
- `/self-engineering` page and the palette command "Open Self Engineering — run the loop, approve, commit". After the apply the page shows `applied and committed <sha>` and the approve button is gone.
- The applier checks the real principal: `src/core/engineering/InternalEngineeringScope.ts` holds the one rule, `plugins/engineeringPrincipalStore.ts` reads the record from the runtime's file store (`.lelu-runtime/runtime-store.json`, key `lelu.engineering.principal.v1`) with no session, and `plugins/engineeringApply.ts` refuses a path the recorded scope does not cover. The principal is installed by the apply route when absent.
- The vest's fits now have test-plan rows (`t-v-33` … `t-v-38` in `spec/testplans.ts`); the coverage test is strict again for both packages.
- Two infrastructure fixes that unblocked reasoning: a `User-Agent` header (Groq behind Cloudflare answered `403 error code: 1010` without one) and a larger selection budget (2,400 tokens; replies were cut off at 1,200 and died as "unparseable analysis").

## The two cycles she drove

Both started from the same goal, with no task from anyone: judge her own engineering quality from the repository's real state, choose one real defect, say why it matters.

| # | Her choice and her reason | Her files | Her test | Acceptance | Commit |
|---|---|---|---|---|---|
| 1 | `OpenCodeBackend.health()` reported `contacted` from a response field, so a healthy 200 with no such field read as "not contacted" (run `internal-mxmn6tka-6fpdfb`) | `src/core/engineering/OpenCodeBackend.ts` | `tests/open-code-backend.test.ts` | "1 added assertion(s) at the top level of a test" | `54480715` |
| 2 | `OpenCodeBackend.run()` never sent the task's code in the request body (run `internal-mxmzfzuz-dwg96p`) | `src/core/engineering/OpenCodeBackend.ts` | `tests/OpenCodeBackend.test.ts` | "2 added assertion(s) at the top level of a test" | `3e83d4b1` |

Her checks in the isolated copy: `syntax: exit 0`, `test: passed`, `typecheck: exit 0` on both runs.

Attempts kept and refused or failed, in `.lelu-runtime/self-engineering/runs/`:
`internal-mxmmzmj8-dxow2s` (chose `SandboxRuntime.ts`, `SandboxFS.ts`, `TestAcceptance.ts`; reasoning failed),
`internal-mxmn1oki-z0t3o6` and `internal-mxmndjlx-94rsi2` (Groq/OpenRouter returned no text),
`internal-mxm49af-ol9uad` (`SandboxFS` path normalization; analysis cut off),
`internal-mxm8fpg-jqtlk7` (`SandboxFS` traversal check; no text),
`internal-mxmndjl`-series (`walk` regex; acceptance refused: "No selected test file changed").

## The honest split

Mine: the page, the route, the identity rule, the principal port, the vest rows, the two provider fixes, every screenshot, every log, this file, the journal entry, the playbook.

Hers: the two decisions above, both diffs, both tests, and both commits (`54480715`, `3e83d4b1`, author `LÉLU Engineering <engineering@lelu.local>`, made by the apply path, recorded in `approvals/<runId>.json` and `attribution.jsonl`).

Nothing in her diffs or her tests was written by me. Her code uses `as any` and her second test uses `@ts-ignore`; I did not edit them.

## What her work broke

Her first change makes `contacted` true whenever the socket answered, so a `not_configured` answer now reads as contacted. Two tests that were green before now fail:

- `tests/opencode-integration.test.ts:97` — `health is transported from the server route, including not_configured` (`true !== false`).
- `tests/opencode-integration.test.ts` — suite `OpenCode backend registration` fails because of it.

I did not revert or patch it. That is her change and her next piece of work.

## The 18 failing tests in the full suite

16 of them failed before this work too (proven by running the same files at `e7cb5140` in a clean worktree: 16 failures, 187/203 pass). Files from the log:

| Test | File |
|---|---|
| LÉLU works a real objective end to end with a real model, learns from it, and resumes it after a restart | `tests/autonomy-end-to-end.test.ts` |
| no workflow hands a provider credential to a build | `tests/credential-exposure.test.ts` |
| the coat and catsuit handbags are their own nodes | `tests/foundry-m25c.test.ts` |
| the three sources are ordered per component, not per source | `tests/foundry.test.ts` |
| GenesisInterface does not render the placeholder overlay UI | `tests/genesis-interface.test.tsx` |
| GenesisInterface renders interactive controls for the living scene | `tests/genesis-interface.test.tsx` |
| line-addressed edits | `tests/h1-10-mutation.test.ts` |
| applies a line edit and a new file in one set | `tests/h1-10-mutation.test.ts:152` |
| the Universe composer passes documents to GenesisChat's real send path | `tests/mission11-integration.test.ts` |
| each chat window owns one expandable control tab | `tests/mission11-integration.test.ts` (stack: `tests/mission37-runtime-recovery.test.ts:305`) |
| V2's committed evidence matches the source as it is now | `tests/neural-multiverse.test.ts` |
| journal entries are well-formed and name playbooks that exist | `tests/self-change-awareness.test.ts` |
| every playbook step is runnable or an explicit instruction, and its script exists | `tests/self-change-awareness.test.ts` |
| streaming writes are coalesced, and a finished turn is durable | `tests/streaming-persistence.test.ts` |
| the deltas do land, on their own, without anyone flushing | `tests/streaming-persistence.test.ts:132` |
| a finished turn is durable immediately, not in 250ms | `tests/streaming-persistence.test.ts:147` |
| skipping is a remembered, first-class answer | `tests/supabase-config.test.ts` |
| she changes on her own by occasion, and keeps a look a person chose | `tests/outfit-switching.test.ts` |

Causes, as far as the evidence shows: the two `opencode-integration` failures are a real defect from her change; `outfit-switching` is unattributed (it did not fail in the earlier suite of this mission, and her change cannot reach it — most likely a time-dependent flake); the rest are pre-existing and are about the chat/interface surface, the streaming durability path, the playbook/journal checker, and the real-model autonomy run, not about the loop.

## Screenshots

`artifacts/h1-21h/`: `03` page idle, `04` run awaiting approval, `05` commit `b2ec34f3` from part 2B, `08`/`09` cycle 1 before and after approval, `10`/`11` cycle 2 before and after approval, `12` her regression fix awaiting approval, `14` the Genesis scene page, `16`/`17` the command palette with "Open Self Engineering — run the loop, approve, commit" visible.

Part 4 added: `logs/opencode-integration-before.txt` (7 tests, 6 pass, 1 fail, `TEST_EXIT:1`), `logs/opencode-integration-after.txt` (7/7, `TEST_EXIT:0`), `logs/her-opencode-tests.txt` (2/2), `logs/outfit-switching.txt` (two runs, both red, and no import of her file), `logs/outfit-switching-cause.txt` (red with the runtime file, green without it), `logs/full-suite-after-her-fix.txt`.

## Part 4 — her regression fix

Her own words before her third attempt: "Replace the hard‑coded `contacted: true` in the successful health response with logic that uses the server‑provided `contacted` flag when present, defaulting to true only when absent." Her diff, one line:

```
-      contacted: true,
+        contacted: typeof body.contacted === "boolean" ? body.contacted : true,
```

Her first two attempts failed their own checks: the first planned only "Fix health logic to not mark not_configured as contacted" and changed nothing in `health()`; the second changed the `run()` signature and left `health()` alone. Commit `8b58fa0d`, applied by the loop after the approval, recorded in `approvals/internal-mxmo0co0-dm7f8f.json`.

She did not remove the `as any` in `run()` or the `@ts-ignore` in `tests/OpenCodeBackend.test.ts`; both remain. Her tests pass (`logs/her-opencode-tests.txt`, 2/2).

## Part 5 — her casts, the panel, one backlog item

**Her `as any` is gone, by her.** `code?: string` added to `CodingTask` (`src/core/engineering/EngineeringOrchestrator.ts:46`) and `code: task.code ?? ""` in `src/core/engineering/OpenCodeBackend.ts:89`. Commit `a9f52b4d`, author LÉLU Engineering. Four attempts: two edits refused by the validator (search text inside a line), one refused by the acceptance gate (a test file changed with no new assertion). Her typecheck in that run: `typecheck: exit 0`.

**Her `@ts-ignore` is still there** (`tests/OpenCodeBackend.test.ts:8`). Her attempt was refused by the gate (`no-added-assertion`), and the provider failed on the follow-up. Not done.

**The missing panel.** There is no render defect: measured now, the apply answer took 14,883 ms and the commit line appeared 13 ms later (`applyMs: 14883`, `shown: 14896`). The part-4 wait of 90 s was a slow apply under a running full suite with nothing on screen. The page now counts the seconds during an apply. `13-commit-panel.png` is that panel on her cleanup commit `a9f52b4d`; the original 13 moment was not captured.

**The backlog item she took: `tests/h1-10-mutation.test.ts:152`.** Before: `ℹ tests 10`, `ℹ pass 9`, `ℹ fail 1`, `TEST_EXIT:1` (`logs/h1-10-before.txt`). She named the cause correctly twice (line edits applied before creates in one edit set), but both runs ended without a diff. Her last words: "The applyGeneratedEdits function is not visible in the provided file window (lines 77-226 of 2359)". That is true: the function is in `src/core/engineering/InternalEngineeringWorkflow.ts`, a 2,359-line file, and her window did not include it. So the failure stands and the blocker is the context window, not her judgement.

## Why `outfit-switching` is red

It is not her code: the test file does not import `OpenCodeBackend`, and it passes 3/3 at `8381f7f2`. It fails twice in a row now, and the cause is the file the running app writes: `leluverse/assets/characters/lelu_character/manifests/live-state.json`. Move that file away and it passes 3/3; put it back and it fails. The test reads mutable runtime state, so it is not hermetic.

## Palette and scene page under automation

The scene page loads but needs about 28 seconds before it takes input, and synthetic `Ctrl+K` did not open the palette. The real trigger is a `<button>` in the dock header; a forced click on it opens the palette with the command visible (`17-palette-self-engineering.png`). No app change was needed: the button works, the keyboard shortcut did not fire under automation.
