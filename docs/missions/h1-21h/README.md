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

## Part 6 — the window, the gate, and the last suppression

**The window now carries whole declarations by name.** `declaredBlocks` and `namedDeclarationBlocks` in `src/core/engineering/InternalEngineeringWorkflow.ts` find every top-level declaration with its real line span, and a long file sends the whole of every declaration the objective names. Proof, `logs/window-proof.txt`:

```
window characters: 21713
declaration span: 779 - 1035 of 2479
signature: export function applyGeneratedEdits(
closing line: "}"
window has the whole-declaration header: true
window has the signature: true
window has the closing line: true
lines of the function inside the window: 257 of 257
PROOF: whole function is inside the window
```

Two defects had to be fixed to get there: a one-line `const` with a regex in it was read as an opening brace and swallowed the rest of the file (so `applyGeneratedEdits` never appeared in the list), and the symbol budget was smaller than the function, so the first named block was dropped. Both are fixed; the first named declaration is always sent whole.

**The gate has a second path.** `TestAcceptance.ts` accepts a change that removes a type suppression as its own kind (`suppression-removed`), with the typecheck on the same bytes as the proof. Her run `internal-mxmppwlt-p1v16a` was accepted with: "removes 1 type suppression(s) (2 before, 1 after). The proof is the typecheck on the same bytes".

**Her commits.** `540e51a9` (removed `as any` from the response object, typed the task as `CodingTask`) and `6ce69809` (removed the `@ts-ignore`; acceptance: "1 before, 0 after"). Both author LÉLU Engineering, both applied by the loop after the approval. One `any` remains: `global.fetch = async (_url: string, init?: any) => {` at `tests/OpenCodeBackend.test.ts:8`.

**The progress line was not captured.** Both applies finished in under 350 ms, so the counter never had a second to show. The line is in the page and typechecks; I did not see it on screen.

**The h1-10 item is still open.** With the whole function in her window she named the cause correctly again ("apply every create edit first, then the rest"), and her edit was refused by the edit validator with a false positive: "the replacement uses \"whole\" before its declaration at line 1246" — `whole` is a local in `budgetedWindows`, not in the function she edited. That validator is the next thing to fix.

## Part 7 — the validator's scope, and the last `any`

**The validator now binds names to their scope.** `usesLaterDeclaration` in `src/core/engineering/InternalEngineeringWorkflow.ts` only treats a declaration as a candidate when it is visible at the edit point: at module scope, or inside the same top-level declaration the edit sits in. A local of another function is not a candidate; a real use-before-declaration in the same function is still refused. Two tests in `tests/h1-21h-edit-scope.test.ts` pin both sides, and `logs/validator-tests.txt` shows `ℹ tests 10`, `ℹ pass 10`, `VALIDATOR_EXIT:0`:

- `a local of another function is not a use-before-declaration` — her `whole` case: the edit inside `first` uses `whole`, declared later inside `second`; the check returns null and the edit applies.
- `a real use-before-declaration in the same function is still refused` — `return later` above `const later` in the same function is reported at line 4 and the edit is refused.

**Her h1-10 attempts, all kept.** With the whole function in her window she named the cause correctly every time. The refusals moved on to the next guard each time: a 245-line range ("more than one reviewable edit (60)"), then an edit to the wrong file (`ProjectEdit.ts`, which broke its syntax). `tests/h1-10-mutation.test.ts` is still 9 pass, 1 fail.

## Part 8 — the unit of review is the declaration, and the window names the file

**The 60-line limit is gone as a unit.** `coversOnlyOneDeclaration` in `src/core/engineering/InternalEngineeringWorkflow.ts` accepts a long range when it is exactly one top-level declaration, with only its own comment and blank lines around it. Everything else keeps the real limit: a file-wide or multi-declaration rewrite, or a partial declaration, is still refused. `logs/limit-probe.txt` shows the accepted and refused spans on this very file:

- `797-1066 (270 lines) -> true` — her declaration.
- `787-1069 (283 lines) -> false` — code before it.
- `797-1046 (250 lines) -> false` — half a declaration.
- `797-1403 -> false` — two declarations.

Two tests in `tests/h1-21h-edit-limit.test.ts` pin it: a 123-line declaration is replaced as one edit, and a 1-127 range across two declarations is refused.

**A name in prose is not a use.** Her revision said "creates are used first" and was refused because another function declares `let used = 0`. The check now strips comments and string literals, and picks the innermost declaration to find a name's scope (an over-wide outer span was swallowing whole functions). `tests/h1-21h-edit-scope.test.ts` has a third test for it.

**The window names the failing test and its file.** `failingTestDigest` puts this at the top of the first block: the test path, the function it calls, the module that function lives in, its import lines and the assertion at the named line. `logs/window-header-proof.txt` shows the real header for this objective.

## Part 9 — one lexer, and a provider that names itself

**Braces are counted in code only.** `scanCode` in `src/core/engineering/InternalEngineeringWorkflow.ts` is one lexer for comments, single and double quotes, template literals (with `${}` kept as code) and regex literals. It returns the same length and the same line breaks, so `declaredBlocks` and the prose check in `usesLaterDeclaration` now share one answer. Real spans on this file, from `logs/spans-part9.txt`:

- `extractJsonObject 334-365 (32 lines)` — was 334-2605.
- `applyGeneratedEdits 808-1077 (270 lines)`.
- `numberedWindow` no longer swallows a thousand lines; the longest declaration left is `runInternalEngineering` at 1196 lines, which really does run to the end of the file.

A test in `tests/h1-21h-edit-limit.test.ts` puts a `{` in a template literal, a `}` in a string and braces in a comment, and checks that the two declarations still report 1-6 and 8-10.

**OpenRouter's real answer.** `logs/openrouter-live-part9.txt` and the run record show it plainly: HTTP **200**, one choice, message present, `finish_reason: length`, and no content. Its hidden reasoning was charged out of `max_tokens` and ate the whole budget. The reasoner now reads the body once, names the status, the model, the choice count, the finish reason and the first 500 characters, and retries once with double the budget (capped at 16,000). A 429 is named as a limit with its reset time, taken from `x-ratelimit-reset`. Three tests in `tests/h1-21h-provider-diagnostics.test.ts` pin all of it; none disables a provider.

## Part 10 — she sees the error, and the ask gets smaller

**The repair briefing.** On a failed check she now gets, first in the prompt: the compiler's message, the file, the line, the column, ten lines around that line as the file now stands, and her own last diff with the failing lines marked `>>>`. Then: "return ONE edit only: the smallest range that removes the error". `parseCheckErrors` reads both `path:line:col: message` and `path:line:col - error TSxxxx: message`, and it strips tsc's colour codes — without that, every real error named no file at all. `logs/repair-briefing-sample.txt` is the text produced from a real `tsc` run on a file with the same extra brace she wrote; three tests in `tests/h1-21h-repair-briefing.test.ts` pin it.

**The ask is smaller.** The revision prompt asks for one edit and says a short complete answer beats a long cut-off one. A starved or empty reply is retried with the narrow contract (one edit, 2,500 tokens, a third of the context), not with a bigger budget; the doubling in the reasoner is gone, because a 12k reply starves too.

**A small probe is not a lane.** At 04:56 a 5-token Groq request answered `HTTP 200`, so the next run was started: it failed with `Used 198342, Requested 8521` — 1,658 of 200,000 tokens were left, enough for a one-word probe and nothing like a revision. Groq's own message names the wait (49 minutes); OpenRouter's free allowance is spent until 00:00Z on 15 December. The server restart also cleared a 15-minute quota cooldown that was still skipping Groq, which is why the same run that was skipped now reached the provider.

**Her runs, all stopped by the lanes.** Groq is at its daily token limit (`Used 198066` of `200000`, reset in 47 minutes) and OpenRouter's free daily allowance is spent until 00:00Z on 15 December. Her first attempt wrote the right file and passed syntax and typecheck, then failed the test; the revision could not be generated. No apply ran, so the counter is still unphotographed.

**She reached the file this time.** Her run on 2026-12-14 04:05 changed `src/core/engineering/InternalEngineeringWorkflow.ts` only, passed syntax and typecheck, and the test still failed; the revision then could not be generated because Groq hit its daily token limit (429, 39 minutes) and OpenRouter returned no usable text. So h1-10 did not land.

**The progress line.** A dev-only pause exists now (`LELU_APPLY_DELAY_MS`, unset by default, changes no decision and no file), but no apply ran while it was set, so the counter was still not photographed. It is not claimed to work.

## Part 11 — measured room, and the wiring that hid a working key

**The room is measured with the ask a revision really makes, not a token probe.** `logs/part11-lane-room.txt` is a live request to each Groq key: `openai/gpt-oss-120b`, `max_tokens: 8500`, `temperature: 0`. All three keys answered `HTTP 200`, with `x-ratelimit-remaining-tokens` 7,8xx of the 8,000-token minute. A probe also says which model exists: `llama-3.3-70b-versatile` is retired and answers `404 model_not_found`; `openai/gpt-oss-120b` is the model this seam uses (`src/core/ProviderModels.ts`).

**Owner accounts are separate budgets.** OpenRouter's free allowance is spent on the first two keys (`429 free-models-per-day`, reset `2026-12-15T00:00:00Z`) and `OPENROUTER_API_KEY_7` answered `200` with real content in the same minute. The credential chain only looked at slots 1 to 4, so a working key sat unused while the run failed: the run record says "2 configured credential(s) were tried". `ProviderCredentials.ts` now reads slots 1 to 8, and `plugins/selfEngineeringApi.ts` fills every Groq and OpenRouter name into the process, not just two Groq names. `logs/part11-lane-after-run.txt` is the three-way measurement.

**A reasoning model is charged for its thinking out of `max_tokens` — on both providers.** Measured on Groq: a 6,000-token implementation reply came back `finish_reason: length` after rewriting the function, and a 1,200-token repair came back with an empty choice. Measured on OpenRouter: the same shape, and a 1,200-token repair call that answered `535` tokens with content once `reasoning_effort: "low"` was sent. OpenRouter's catalogue lists `reasoning_effort` for the free models this seam uses, so the seam now sends it (`logs/part11-openrouter-effort.txt`). The implementation, repair and revision asks all say `reasoningEffort: "low"`: a small edit does not need a long internal debate, and the debate was eating the answer.

**The test the objective names is now read.** Her run changed `InternalEngineeringWorkflow.ts`, the objective named `tests/h1-10-mutation.test.ts`, and the run EXCLUDED that test — "does not reference any changed module (none)" — then refused acceptance with `no-test-file`, because only inspected source files had content. The workflow now reads every test path the objective names (`objectiveTests`) for the window and for the relatedness check, and leaves it out of `originals`, so an edit that targets a test file is still refused as "was not inspected".

**Two prompt defects from the same run.** The repair call was asked for one edit with no file list and invented `applyEdits.ts`; the whole set was then refused as "targets a file that was not inspected" and her change was lost. The repair prompt now names the inspected files and says the path must be copied from them. And a revision that was shown the whole 270-line function restated the whole function, so it was cut off at 6,000 tokens and again at 3,000 with no complete edit; every revision now asks for one edit of at most 25 lines.

**What the runs did with all of that.** Seven runs on 2026-12-14 between 05:57Z and 07:17Z, recorded under `.lelu-runtime/self-engineering/runs/`:

- Her closest attempt (`internal-mxmwggol-nzaxk4`) applied a real change to `applyGeneratedEdits` — a first pass over every `create` edit, then a second pass over the rest, exactly her own plan. Syntax passed, typecheck passed, the failing test still failed, and the revision could not be generated: Groq was at its daily limit and OpenRouter returned an empty choice with `finish_reason: length` at a 2,500-token budget.
- Her next attempt (`internal-mxmxpjng-u88dn4`) was refused by a guard that works: it named lines 808-1065 (258 lines) as one edit, and the declaration ends at 1077, so the range was not the whole declaration and was refused with that fact. `files: []` and the run ended there.
- One attempt (`internal-mxmwv83k-6yc7it`) invented an `async applyGeneratedEdits(edits, copy)` API that does not exist; the edit was refused for a missing `replace` string.

So h1-10 has not landed, no apply has run, the counter is still unphotographed, and her last `any` (`tests/OpenCodeBackend.test.ts:8`) is untouched. The lanes are the reason: Groq's 200,000-token day was spent again by 06:26Z (`Used 196965`, reset `07:11Z`), OpenRouter's free allowance is `50` requests per account per day and its first two keys are at `0`, and `OPENROUTER_API_KEY_7` answers only while the prompt is small enough that the model's reasoning does not use the whole output budget.

## Part 12 — the cause before the edit, and the counter at last

**The ordering theory was wrong, and it was measured before she was asked again.** `logs/part12-h1-10-cause.txt` prints what `applied` really held for the three edits in `tests/h1-10-mutation.test.ts:136-160`:

```json
{"ok":false,"error":"Edit 1 on src/app/scene/thread/ThreadStage.tsx: lines 2-2 already read exactly as the replacement, so this edit changes nothing. Nothing was applied from this edit set; replace the lines that change."}
```

The same three edits without the no-op returned `ok: true` and both files; the same three edits with the no-op LAST were refused in the same words. So the cause was never the order: edit 1 states `expectFirst` and replaces line 2 with itself — a confirmation, not a change — and the guard refused the whole set for it, so the real change on line 8 and the new file were never looked at.

**She landed it herself.** Her run `internal-mxn26r9z-f78akl` proposed one three-line change inside the no-op guard of `applyGeneratedEdits` (skip a range that states a non-empty `expectFirst` and already reads as its replacement), syntax and typecheck passed, the test passed in 660 ms, and after the owner pressed **Approve and apply** the app wrote the file and committed it: `8e7260b8`, authored `LÉLU Engineering <engineering@lelu.local>`, `Approval: local-dev:owner (local-development, ui-press)`. `tests/h1-10-mutation.test.ts` now runs **10 tests, 10 pass, 0 fail** (`logs/part12-h1-10-after.txt`, exit 0); it was 9 pass / 1 fail before (`logs/part12-h1-10-before.txt`, exit 1). No test was weakened and no cast was added.

**The counter is photographed.** `LELU_APPLY_DELAY_MS=9000` was set for that one apply; `part12-apply-counter-2s.png` and `part12-apply-counter-6s.png` show the button reading "Applying and committing… 2 s" and "… 6 s" under her diff and the three passed checks. The delay is unset again.

**The window is small now.** Every implementation ask used to send the whole 270-line declaration. A declaration longer than 60 lines is now NAMED and only the region the objective's words land on is sent, with the declaration's real range in the header: for the h1-10 objective that is `applyGeneratedEdits` lines 970-1029 (`logs/part12-window.txt`, 14,029 characters for the whole window with the head of the file and the failing test's assertion at lines 149-153). The anchor is the line with the longest run of words shared with the objective — a count of shared words sent it to the wrong refusal twice — and a `file:line` that names another file no longer anchors this one.

**A repair is sized by its ask.** `answerOutputTokens` and `revisionOutputTokens` compute the budget from the prompt plus the answer: 25 lines of replacement is about 750 tokens, and the rest is room for the reasoning. The analysis ask had no `reasoning_effort` and a fixed 2,400 tokens, and answered an empty choice with `finish_reason: length`. An empty reply at the limit is now retried ONCE with the same ask and 3,000 more tokens, and both outcomes are recorded. A real revision that came back with text is in `logs/part12-revision-text.txt`: revision 1 was empty at 4,000 tokens, and the same ask with 7,000 returned 1,029 characters and `finish_reason: stop`.

**Selection was reading the test's fixture.** The ranker offered `src/app/scene/genesis/chat/thread/ThreadStage.tsx` — the fixture path the test builds in memory — and her edit to the module the test imports was refused as "not inspected". The imports of the test the objective names are now read and offered first (`test.module`), and a second run named `src/core/engineering/OpenCodeBackend.ts` correctly.

**A test the objective asks to CHANGE is editable; a test it asks to PASS is not.** The `init?: any` objective names line 8 of the test itself, and the loop refused it as uninspected. The named test is now editable when the objective does not describe it as failing, and `weakensTest` refuses any edit that removes an assertion, removes a test or adds a skip. The acceptance gate also counts `: any` as a type suppression, so removing it is accepted by the existing `suppression-removed` rule, whose proof is the typecheck on the same bytes.

**Her last `any` is typed.** Run `internal-mxn2lcnd-wyoiw4` changed `tests/OpenCodeBackend.test.ts` to `init?: RequestInit`, syntax and the test and the typecheck passed, the acceptance read `tests/OpenCodeBackend.test.ts removes 1 type suppression(s) (1 before, 0 after). The proof is the typecheck…`, and the owner approved it in the app. It is `21f19b86`, hers, `ui-press`. `node_modules/typescript/bin/tsc -b --force` is exit 0 (`logs/part12-tsc-after-init.txt`). She also deleted the comment line `// Mock global fetch` (1 insertion, 2 deletions), which the objective did not ask for.

**Checks.** `logs/part12-final-tests.txt`: 29 tests, 29 pass, 0 fail across `h1-10-mutation`, `OpenCodeBackend`, `h1-21g-pipeline-acceptance` and `self-awareness`; exit 0.

## Part 13 — a clean record, a smaller window, and her own task

**Her commit is hers alone.** Part 12's `8e7260b8` showed 264 insertions because the app's work was uncommitted when she pressed apply. The app's work went in first (`51ca9c64`), her guard came out again on clean bytes (`081c4319`, h1-10 back to 9 pass / 1 fail), and she landed it again: `83fdf966`, one file, **4 insertions, 0 deletions**, `10 pass / 0 fail` (exit 0).

**The line she was not asked about is now reported.** `unrequestedChanges` compares every added and removed line with the objective's own words; a line that shares none of them is recorded as `change.extra-line` with its file, line and text. It reported two of her lines in her own task's revision. It is a record, not a refusal. `tests/h1-21h-part13-record.test.ts` pins both directions.

**The comment is restored.** `// Mock global fetch` is back above the typed line; `verifyChangedTestAssertions` still answers `suppression-removed` with `removes 1 type suppression(s) (1 before, 0 after)`, and `tsc` is exit 0.

**The window is 4,717 characters over 78 lines** (was 14,029). When a declaration is what the objective is about, the 150-line anchored region beside it is not sent: `logs/part13-window.txt` shows the declaration's range 999-1058 of 834-1127 and the failing assertion at 149-153.

**The lanes are counted.** Every ask writes what its provider said it used to `.lelu-runtime/self-engineering/lanes/<day>.json` and a note beside it; `docs/missions/h1-21h/lanes/2026-12-14.md` is today's, from `scripts/lane-room.mjs`, which measures every key with an 8,500-token ask. A refusal about room is waited out once (at most 120 s, honouring the lane's own "try again in") and the same ask is made again — her own run recorded `waiting 120s (the lane asked for 992s)`.

**Her own task, with no help.** Run `internal-mxn3cnrl-7ppjrg`, the app's goal objective. She chose: *"OpenCodeBackend.run() accepts an AbortSignal parameter but never passes it to fetch() … Fix: thread the signal into the fetch options. Add a test that verifies the signal is respected."* Her first edit was refused for quoting lines that already read as they were; her one revision then wrote an object literal without its braces and the compiler named it (`OpenCodeBackend.ts:131:29 - error TS1442`). The run ended failed after 1 revision: no passing test, nothing to approve, no commit. Nothing was finished for her. `DEFAULT_MAX_REVISIONS` is 2 now.

**Pictures.** `part13-step1-objective.png` (her h1-10 objective in the field), `part13-step2-diff-and-checks.png` (awaiting approval, her plan, her diff), `part13-step3-commit.png` (`applied and committed 83fdf966`), `part13-step5-her-run-result.png` (run failed, her plan and the compiler errors). The field in that last picture still holds an old task from an earlier session; her real objective is the goal text in the run record.

**Checks.** `logs/part13-final-tests.txt`: 34 tests, 34 pass, 0 fail (h1-10-mutation, h1-21g-pipeline-acceptance, h1-21h-part13-record, OpenCodeBackend, self-awareness); `tsc -b --force` exit 0 (`logs/part13-tsc.txt`).

## Part 14 — a quote is not a refusal, and her task finished alone

**The guard her own task died on is gone.** Part 13's run chose a real defect and its first edit quoted `OpenCodeBackend.ts` lines 80-84 as they already read; the whole set was refused, so the real edit never ran, and one revision was not enough to answer the syntax error her only revision made. A range whose replacement equals the range is now a confirmation — skipped, with the rest of the set applied — whether or not it states `expectFirst`. A set that writes nothing is still refused, and names every range that only quoted the file back. The repair prompt now says: when a range already reads exactly as your replacement, state `expectFirst`.

**Tests.** `tests/h1-21h-part14-guards.test.ts` pins the no-op quote followed by a real edit, the same with a new file, the all-confirmations refusal, and a stale `expectFirst`. `tests/h1-21g-pipeline-acceptance.test.ts` asserted the old rule (one no-op edit refuses the whole set) and now asserts the new one; it is the only test whose expectation changed, and the refusal of a set that writes nothing is still asserted there.

**The window is only the code.** The head of the file and the file's total line count are gone: **3,659 characters over 77 lines** (was 4,717), the assertion at 149-153 and the declaration's part at 1099-1158 (`logs/part14-window.txt`).

**The page and the run agree.** Handing her the goal clears the objective field. `part14-step1-cleared-goal.png` shows the field empty while the run is `running`.

**Her own task, finished alone.** Lane `GROQ_MODEL=qwen/qwen3.8-27b` on Groq: its own bucket answered a real 8,500-token ask in 455 ms (`logs/part14-qwen.txt`) while `openai/gpt-oss-120b` was at 196,537 of 200,000 and OpenRouter key 7 was at its free daily limit. Run `internal-mxn441zw-uvm0kc`, **0 revisions, no refusal**, `provider: Groq`, `model: qwen/qwen3.8-27b`. She chose: *"The normalizePath function is a security-critical path containment check but is module-private, making it impossible to unit-test in isolation. Exporting it is the smallest honest change that closes this testability gap."* She exported `normalizePath` from `src/core/engineering/SandboxFS.ts` (one line) and wrote `tests/SandboxFS.normalizePath.test.ts` (24 lines, 12 assertions, 3 tests). Syntax exit 0, test passed in 838 ms, typecheck exit 0 in 47,754 ms, acceptance "12 added assertion(s) at the top level of a test". The owner pressed approve: **`1fa499a5`**, hers, `+25 / -1`, two files, `ui-press`. On the real tree the test is 3 of 3 and `tsc -b --force` is exit 0 (`logs/part14-her-test.txt`, `logs/part14-tsc-after.txt`).

**Pictures.** `part14-step1-cleared-goal.png` (field cleared, run started), `part14-step2-her-plan-and-diff.png` (awaiting approval, `Groq / qwen/qwen3.8-27b`, her plan, her two files), `part14-step3-her-checks.png`, `part14-step4-her-commit.png` (her diff, the three checks, the acceptance line, `Applied 2 file(s) and committed 1fa499a5`).

## Part 15 — the loop picks its model; her behaviour run did not land

**The lane choice is the app's.** The day ledger is keyed by `provider:model`, because one provider is not one budget. `chooseLane` skips every lane whose own refusal says it is closed, takes the open lane that answered most today, and the run record carries the choice with the reason and the room: `lane.chosen :: Groq qwen/qwen3.8-27b has room (20 token(s) used today, 1 answered, 0 refused, no limit stated); it answered 1 time(s) today.` When nothing has room the run stops before the copy and says the seconds: `no lane with room: the first one frees in 1140s`. `tests/h1-21h-part15-lane.test.ts` pins the owner's case — `gpt-oss-120b` spent, `qwen` with room, `qwen` chosen — plus the per-model keys, the candidate order, the refusal with seconds and a limit still in the future. Suite 43 of 43, `tsc -b --force` exit 0 (`logs/part15-tests.txt`, `logs/part15-tsc.txt`). One existing test changed: the part 13 ledger test is keyed by model now. A parser fault fell out of the test: `try again in 2h45m0s` parsed as no refusal, so a spent lane looked open; hours are read now.

**Her behaviour run did not land.** Six goal runs on `qwen/qwen3.8-27b`, no edits, no commit. She named the defect and the file (`normalizePath` in `SandboxFS.ts`) and could not reach the function: the selection ask chose a file she only meant to inspect, a file she named was not read (`source.followed` now does), and the window for that 288-line file showed lines 83-165 and left out line 57 where the function is (a file of a few hundred lines with no anchor is sent whole now). With the file in front of her the ask died on the output budget: Groq answered HTTP 200 with an empty choice (`finish_reason: length`), then OpenRouter answered 402, "you requested up to 6000 tokens, but can only afford 848" (`part15-step2-run-framed.png`).

**No proof.** There is no red run, no green run, no mutation run and no checks picture, because no diff and no check ever existed. `part15-step1-her-run.png` and `part15-step2-run-framed.png` are the run and its failure.

## Part 16 — the lane sizes the ask, the window finds the function, her task landed

**The output budget is lane-aware.** `laneBudget` reads the chosen lane's own numbers: OpenRouter's 402 "can only afford 848" (parsed as `affordableTokens`) and Groq's tokens-per-day remainder (`Limit 200000, Used 199921` → 79). A smaller affordance caps `max_tokens` and the file characters in proportion and turns off the whole-file ask; `ask()` clamps every ask to the lane cap; the run records `lane.budget`. `budgetedWindows` sends a whole small file only when the lane allows it and the file fits the prompt share. `tests/h1-21h-part16-budget.test.ts` pins the 848 and 79 cases, the default ask, and the window.

**The window contains the function the objective names.** The window now sees her own issue and plan as well as the goal; `numberedWindow` anchors on a top-level declaration named in that text when no line is named; `declarationSources` searches the sources for the declaration her statement names and reads the file that holds it (`source.searched`). `tests/h1-21h-part16-budget.test.ts` pins that the named declaration is sent (line 57 of a 288-line file, not lines 83-165) and that the file declaring `normalizePath` is found from her statement.

**The header prints the chosen lane.** The status route reads today's ledger and runs `chooseLane`; the page shows `loop ready · identity · reasoning Groq qwen/qwen3.8-27b` instead of the default `openai/gpt-oss-120b` (`part16-step1-run.png`).

**Her behaviour task landed.** First run `internal-mxrnah3y-cpeny8` selected `SandboxRuntime.ts` and stopped with "normalizePath … is in a module whose source is not included"; the declaration code search was added. Run **`internal-mxrnebdh-pq9l60`**, lane `Groq qwen/qwen3.8-27b` (`lane.chosen` room: 3513 tokens used today, 2 answered, 0 refused), prompt 11,509 chars / max 6,000 tokens, finish `stop`. She chose `src/core/engineering/SandboxFS.ts`: *"The normalizePath function in SandboxFS.ts returns an empty string whenever ANY path segment is '..', which incorrectly rejects legitimate paths like 'a/b/../c' that should resolve to 'a/c'."* She rewrote `normalizePath` with a stack (first round test failed on the root clamp; revision 1 fixed it) and rewrote `tests/SandboxFS.normalizePath.test.ts` (4 tests). Checks in the isolated copy: syntax exit 0, test passed in 561 ms, typecheck exit 0 (round 2). The owner pressed **Approve and apply 2 file(s)** once; the app applied and committed **`cbf1d0aa`**, author `LÉLU Engineering <engineering@lelu.local>`, 2 files, +23/−23, `Approval: local-dev:owner (local-development, ui-press)`.

**The proof, real commands and exit codes** (`logs/`, committed with `git add -f`):

| Run | Command | Result |
|---|---|---|
| red | her test on the old code | exit 1, 2 pass, 2 fail (`logs/part16-red.txt`) |
| green | her test on her change | exit 0, 4 pass, 0 fail (`logs/part16-green.txt`) |
| mutation | her test on `resolved.pop()` changed to `resolved.push(part)` | exit 1 (`logs/part16-mutation.txt`) |

**Tests and typecheck.** `logs/part16-tests.txt`: 30 tests, 30 pass, 0 fail (h1-21h-part16-budget, part15-lane, part13-record, h1-10-mutation); `logs/part16-tsc.txt`: exit 0.

**Pictures.** `part16-step1-run.png` (full page: loop state `reasoning Groq qwen/qwen3.8-27b`, awaiting approval, run card with her statement and two files), `part16-step2-header.png` (page header), `part16-step3-run-card.png`, `part16-step4-her-diff.png` (her diff), `part16-step5-checks-framed.png` (the checks section alone), `part16-step6-commit.png` (applied and committed `cbf1d0aa`), `part16-step7-applied-full.png`. No provider refusal occurred in part 16 (day ledger 2026-12-17: 5 answered, 0 refused).

**Honest faults left in the record.** (1) The page picked the FIRST `check.test-acceptance` record and showed round 1's refusal while the run was awaiting approval; fixed after the screenshot, so `part16-step5-checks-framed.png` still reads `no-test-file` at the bottom while the final record is `4 added assertion(s) at the top level of a test`. (2) The apply route took the first `test` check for the commit message, so `cbf1d0aa`'s message says `test failed`; the route takes the last check now. (3) Her rewrite of the test file removed the old tests; `normalizePath("a\\..\\b")` now returns `"b"` instead of `""`, and the acceptance gate accepted the rewrite as 4 added assertions.

## Part 17 — close the part 16 faults, then a second cycle

Branch `h1-21g-lelu-c2`. Fix commits: **`5e40a9ac`** (gate, restored coverage, doc comment, automatic next cycle), **`aced7677`** (revision reads existing test files first; rotation), **`a59d1491`** (rotation excludes paths touched or read in the last two runs, goal wording no longer ranks `ImprovementCycle.ts`). Her commits: **`bc867dce`** (cycle 1, `src/core/router/spatialNavCommand.ts`, `tests/spatialNavCommand.test.ts`) and **`97bdad53`** (cycle 2, `src/core/persistence/PersistenceState.ts`, `tests/persistence-state-signed-out.test.ts`), both author `LÉLU Engineering <engineering@lelu.local>` and approved once in the page.

**1. The acceptance gate refuses dropped assertions.** `verifyChangedTestAssertions` now reads every test file an edit targets from the copy before work starts (`originals`, `test.before-read`), including test files a revision names for the first time. `testCoverage` counts test cases and assertions in the before and after text; `removedTestCoverage` refuses with `removed-assertion`, naming every removed or renamed test case and every removed or changed assertion with its old line, and says a contradictory change needs a human decision. The run stops at once (`status: failed`, `error: removed-assertion`, `failure.kind: removed-assertion`, `revisions: 0`) and the gate's test check has `exitCode: 1`. Added test cases/assertions are still allowed (all old cases kept). `tests/h1-21h-part17-gate.test.ts` (6 tests) proves the refusal on the exact cbf1d0aa rewrite (3 tests/12 assertions → 4/4; names `normalizePath rejects path traversal with .. segments`, `normalizePath normalizes valid paths`, `normalizePath handles backslashes` and 12 old assertions), refusal of an in-place assertion change with its line, acceptance of an extended file (+1 assertion), acceptance of a new file, the workflow stop on a rewritten test file (no revisions), and the recorded automatic trigger.

**2. Old coverage and doc comment restored.** `tests/SandboxFS.normalizePath.test.ts` keeps her 4 new cases and restores every old case that still holds: `../../etc/passwd`, `a/../../b`, `..`, `a/b/../../../c` → `""`; valid path cases; backslashes; and the old `a\\..\\b` case now `"b"`, with the change stated in its test name (`normalizePath resolves a\..\b to b (changed from empty when any .. was rejected)`). The doc comment above `normalizePath` now describes `..` popping and root clamping instead of "any `..` returns empty". `cbf1d0aa` was not amended or reverted.

**3. Fresh pictures from the fixed page.** Code committed before capture, build stamp clean (`a59d149`). `part17-cycle1-run.png` (cycle 1 run card and empty task field), `part17-cycle2-acceptance.png` and `part17-cycle2-diff.png` (her diff for cycle 2; checks: syntax exit 0, test passed, typecheck exit 0; **Acceptance: 2 added assertion(s) at the top level of a test in `tests/persistence-state-signed-out.test.ts`**; the two files are the same frame because the page scroll container did not move), `part17-cycle2-auto-trigger.png` (run card line `Started by the loop itself after commit 97bdad53 · 2026-12-17T15:16:28.618Z · task field empty · no button pressed`). Commit messages quote the final passing round: `bc867dce` → `Test: passed in 651ms`; `97bdad53` → `Test: passed in 4114ms`. The commit card was replaced by the automatic next run before a commit-state screenshot could be taken; commit messages are in `logs/part17-cycle1-commit.txt` and `logs/part17-cycle2-commit.txt`.

**4. The next cycle starts itself after a commit.** The apply route schedules `startRun(GOAL_OBJECTIVE, trigger)` after a successful commit with `trigger.kind: auto-after-commit`, `at`, `previousCommit`, `previousRunId`, `taskFieldEmpty: true`, `pressed: false`; the workflow records `cycle.started` and the run keeps its `trigger`; the log has `[self-engineering] auto cycle triggered at ... after commit ...; task field empty, no button pressed`; the page shows `Started by the loop itself after commit ... · <ISO time> · task field empty · no button pressed` and follows `/api/self/engineering/run/latest` with no goal typed and no press. Proof: after `bc867dce`, run `internal-mxrp2x72-wcq0ef` has `trigger {"kind":"auto-after-commit","at":1797520140660,"previousCommit":"bc867dcef19fc50941bb6104e24574ac48188d59","previousRunId":"internal-mxrp11ds-puljzo","taskFieldEmpty":true,"pressed":false}` and `cycle.started` says *"started this cycle by itself after commit bc867dce...; started at 2026-12-17T15:09:00.660Z; the task field was empty and no button was pressed"* (`logs/part17-cycle1-auto-trigger.txt`, `docs/missions/h1-21h/part17-logs/part17-cycle1-auto-trigger.txt`). After `97bdad53`, run `internal-mxrpciud-nv7nal` started itself at `2026-12-17T15:16:28.618Z` with the same trigger (`logs/part17-cycle2-auto-trigger.txt`, `docs/missions/h1-21h/part17-logs/part17-cycle2-auto-trigger.txt`, pictured in `part17-cycle2-auto-trigger.png`). **Both automatic runs failed on the provider** (`Groq replied HTTP 200 with an empty choice`, reasoning consumed the budget; OpenRouter 402, can only afford 397 tokens), so the successful cycle 2 run was started by pressing **Hand her the goal** once more after the automatic run failed. The automatic start itself is proven; its runs did not land because of provider replies.

**5. Cycle 1 and cycle 2 (real fixes, both with red/green/mutation proof).**

| Cycle | Run | Her statement / change | Red | Green | Mutation | Checks | Commit |
|---|---|---|---|---|---|---|---|
| 1 | `internal-mxrp11ds-puljzo` | `parseSpatialNavCommand`: a comma after "please" ("Please, show the spatial bar") was not stripped; `please\s+` → `please[,\s]+`; new test file | exit 1, 1 pass 2 fail (`part17-cycle1-red.txt`) | exit 0, 3 pass (`part17-cycle1-green.txt`) | back to `please\s+`: exit 1, 2 fail (`part17-cycle1-mutation.txt`) | syntax 0, test passed 651ms, typecheck 0 | `bc867dce` |
| 2 | `internal-mxrpaj4z-9zlf27` | `PersistenceState.describe`: `signed_out` reported `cloud: false` although cloud is configured; `cloud: false` → `cloud: true`; new test file (her `issue` text talked about `||` vs `??`; her plan and patch fixed the `signed_out` `cloud` field) | exit 1, 1 pass 1 fail (`part17-cycle2-red.txt`) | exit 0, 2 pass (`part17-cycle2-green.txt`) | back to `cloud: false`: exit 1, 1 fail (`part17-cycle2-mutation.txt`) | syntax 0, test passed 4114ms, typecheck 0 | `97bdad53` |

Cycle 2 is a different file and defect from `normalizePath`: `PersistenceState.describe("signed_out")` now reports that cloud persistence is configured (`cloud: true`) while unauthenticated, and still reports `cloud: false` for `disabled`. Each cycle needed one **Approve and apply** press in the page; the app applied the files and made her commit. The fixed gate ran on both cycles: both added a new test file with no existing test edits (`3 added assertion(s)` and `2 added assertion(s)`).

**6. Logs and evidence.** `docs/missions/h1-21h/part17-logs/`: `part17-gate-tests.txt` (30 tests, 30 pass, 0 fail, exit 0), `part17-tsc.txt` (exit 0), `part17-cycle1-{red,green,mutation,commit}.txt`, `part17-cycle2-{red,green,mutation,commit}.txt`, `part17-cycle1-run.json`, `part17-cycle2-run.json`, `part17-cycle1-auto-trigger.txt`, `part17-cycle2-auto-trigger.txt`, `part17-full-before.txt`, `part17-full-after.txt` (4257 tests, 4209 pass, 15 fail, exit 1). Branch baseline full suite before part 17 (`part17-full-before.txt`): **4244 tests, 4197 pass, 14 fail, exit 1** — failures already present on the branch: `credential-exposure` no credential to a build; `foundry-m25c` coat/catsuit handbags own nodes; `foundry` sources ordered per component; `genesis-interface` 2; `mission11-integration` 2; `neural-multiverse` V2 evidence matches source; `self-change-awareness` journal `playbooks: []` parsing and runnable playbook step; `streaming-persistence` 2; `supabase-config` skipping remembered. Full suite after part 17 (`part17-full-after.txt`): **4257 tests, 4209 pass, 15 fail, exit 1**. 13 tests were added. The 14 inherited failures remain, and **one new failure was introduced**: `an objective that creates a file that does not exist is no longer refused` in `tests/engineering-workflow-recovery.test.ts` (expected `awaiting-approval`, got `failed` after 2 revisions: test, test, test). This is not fixed; the part 17 pre-read of existing test files treats that fixture's stub `tests/brand.test.ts` as existing, and that path needs a correction.

**Still not clean.** (1) The automatic next-cycle runs (`internal-mxrp2x72-wcq0ef`, `internal-mxrpciud-nv7nal`) failed on provider empty-choice / 402 replies; the loop starts the cycle itself but the provider must answer for it to land. (2) Several manual retries also failed the same way (empty choice, no edits, or 413 on a large revision prompt); the successful cycle 2 needed one extra press after the automatic run failed. (3) The commit-state screenshot for cycle 2 was missed because the automatic next run replaced the page state; commit messages are recorded in the logs. (4) All 14 baseline failures remain; they existed before part 17. (5) **One new failure**: `tests/engineering-workflow-recovery.test.ts` — `an objective that creates a file that does not exist is no longer refused` fails on the branch now (4257 tests, 4209 pass, 15 fail); it is caused by part 17's pre-read of existing test files in that fixture and was not fixed before the report deadline.

## Part 18 — per-rung clamping, empty-choice refusal, and the suite failure fixed

Branch `h1-21g-lelu-c2`. Fix commits: **`123a58f6`** (clamp every reasoning rung to its own model and affordable tokens; record empty-choice refusals), **`c4ef9250`** (map routed attempt labels to ledger providers; keep the OpenRouter 397 cap), **`2001246c`** (keep the proven lane on a smaller ask after an empty choice).

**1. Empty choice with `finish_reason "length"` is a lane refusal.** `LaneLedger` records `emptyChoices` and `emptyChoiceTokens`; `applyLaneUse` detects an empty choice with `finish_reason length` and records what it spent. `laneBudget` halves the next ask for that lane (largest ask 6000 → 3000, floor 400) and disables whole-file asks. `InternalEngineeringReasoner` includes usage, completion tokens, finish reason, truncation and the actual model in the failure. `ReasoningRouter` tries each rung with its own model and `min(request.maxTokens, rung cap)`, so an empty choice on Groq falls through to the next rung. `InternalEngineeringWorkflow.noteLane` records every routed attempt with provider mapped from `provider`/`label`/`backend`, so refusals are no longer filed under `unknown:`.

**2. Every rung is clamped to its own affordable tokens.** `ReasonRequest.rungs` carries per-rung model and token allowances built from the ledger; the router applies each rung's own model and cap. The OpenRouter rung uses the account-wide affordable cap (including the legacy `unknown:` entry with 397 affordable tokens), so a fallback with 397 affordable is asked for at most 397, never 6000.

**3. Tests.** `tests/h1-21h-part18-rungs.test.ts` (4 tests): an empty choice is recorded, halves the next ask and is not chosen the same way again; a router fetch-stub test proves a Groq empty choice falls through to OpenRouter answered with its own model `nvidia/nemotron-3-ultra-550b-a55b:free` and `max_tokens` 397 (not 6000); the workflow builds rung allowances Groq 6000 / OpenRouter 397; an unlisted test file create is refused. Focused run: 33 tests, 33 pass, 0 fail (`part18-logs/part18-focused-tests.txt`); `tsc -b --force` exit 0 (`part18-logs/part18-tsc.txt`).

**4. Part 17 suite failure fixed.** Both pre-read loops in `InternalEngineeringWorkflow` now require the path to be in `copy.list("tests")` (`listedTestFiles`) before treating it as an existing test file. The recovery fixture's stub copy returns bytes for any `tests/` path while listing only `tests/only.test.ts`; the unlisted file is now treated as new, so `an objective that creates a file that does not exist is no longer refused` passes. Full suite after (`part18-logs/part18-full.txt`): **4263 tests, 4216 pass, 14 fail, exit 1** against the **4244 / 4197 / 14** baseline. The 14 failures are the same inherited ones (no new failure); 19 tests were added.

**5. Real app attempts and what still fails.** The dev server was restarted with a clean build stamp (`LÉLU 2001246 · h1-21g-lelu-c2 · development · built 2026-12-17 15:59Z`). Provider state during the attempts: Groq `qwen/qwen3.8-27b` answered with the halved 3000-token ask but sometimes returned empty choices on selection/revision; Groq `openai/gpt-oss-120b` was at its token limit (429, 199205/200000); OpenRouter free `nvidia/nemotron-3-ultra-550b-a55b:free` was at its daily free-model limit (429 on keys 1/2; the router path saw HTTP 200 with an empty body). Runs recorded in `part18-logs/`: `part18-run-empty-choice.json` (blocked before the provider mapping fix), `part18-run-no-edits.json` (qwen answered at 3000 but found no defect in the chosen file), `part18-run-gate-refusal.json` (qwen changed `SandboxFS.normalizePath` to throw, old tests failed, revision returned empty), `part18-run-avatar-no-edits.json` (no edits), `part18-run-test-acceptance-failed.json` (edits refused, tests failed). **No Part 18 behavior run reached `awaiting-approval`, so no commit landed and the zero-press auto-started cycle could not be proven in this part.** The automatic trigger code from Part 17 is unchanged; the blocker is provider answer quality/availability, not the trigger.

**Still not clean.** (1) The zero-press auto-started run reaching approval is not proven in Part 18: no behavior run reached awaiting-approval before the deadline, so no commit and no automatic next cycle followed. (2) Groq qwen still returns empty choices at 3000 on some prompts; gpt-oss and OpenRouter free models were rate-limited. (3) The 14 inherited failures remain.

## Part 19 — ask fit, lane probes, and the zero-press auto cycle

Branch `h1-21g-lelu-c2`. Fix commits: **`4bd4054b`** (fit the ask to 3000 tokens and clear expired lane limits), **`0b81c3fb`** (prefer the lane that has answered today; cap retries at 3000), **`b0974575`** (shrink the implementation prompt), **`c570dddd`** (cut the implementation prompt to 2200 chars and stop ranking state files). Her commit: **`cd7eefca`** (cycle 1, `scripts/env-files-check.ts`).

**1. Lane probes, once each.** `part19-logs/part19-lane-probes.txt`: Groq `qwen/qwen3.8-27b` HTTP 200 in 647ms (47 completion tokens, 39 reasoning); Groq `openai/gpt-oss-120b` HTTP 200 in 205ms (21 completion tokens, 7 reasoning); OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` HTTP 429, free-models-per-day. Later gpt-oss hit its daily token limit during the automatic revision loop (198592/200000, 429 TPD until 17:20:30Z).

**2. Ask fit.** `refreshExpiredLimits` drops `usedTokens`/`limitTokens` once `limitedUntil` has passed, so a fresh day is not asked for 795 tokens. `chooseLane` prefers a lane that has answered today, then the model with no empty choices. `tests/h1-21h-part19-askfit.test.ts` proves the reset handling (2 tests). Selection, implementation and revision prompts now state the exact JSON shape, ask for one short edit, and ask for at most 3000 tokens; the implementation prompt was cut from 10985 to about 6500 chars (window 2200 chars, module notes capped). One quick trial with `openai/gpt-oss-120b` at 3000 tokens returned a parsed one-edit JSON in 563ms with 9 reasoning tokens (`part19-logs/part19-askfit-trial.txt`).

**3. Real queued runs.** First cycle `internal-mxrsa2o1-vtebfs` reached awaiting-approval on its own with `openai/gpt-oss-120b` at 3000 tokens: selection 335 chars, implementation 394 chars, checks syntax 0 / test passed 651ms / typecheck 0, diff on `scripts/env-files-check.ts` (`continue` → `process.exit(1)` for a missing `.env` file). Picture: `part19-cycle1-awaiting.png` (task field empty, awaiting your approval, her diff). One press of **Approve and apply** made commit `cd7eefca` (`part19-logs/part19-cycle1-commit.txt`). The apply route then started the next cycle by itself: `[self-engineering] auto cycle triggered at 2026-12-17T16:40:13.485Z after commit cd7eefca...; task field empty, no button pressed` (`part19-logs/part19-auto-trigger.txt`). **The auto-started run did not reach approval.** It chose `plugins/integration/state.ts`, added an extra `}` (syntax error), then gpt-oss-120b hit its daily token limit during the revision loop (198592/200000, 429 TPD). With gpt-oss closed, later cycles ran on Groq qwen at 3000 tokens; qwen answered selection and implementation at 3000 but produced runs with no edits (the defect was outside the shown window), empty choices, or failed checks (`part19-logs/part19-run-*.json`). No auto-started run reached awaiting-approval with zero presses in Part 19; no picture of that state exists, so it is not claimed.

**4. Suite status.** `tsc -b --force` exit 0 (`part19-logs/part19-tsc.txt`); focused tests 35/35 pass (`part19-logs/part19-focused-tests.txt`). The full suite was not rerun inside the Part 19 window; the last full run is Part 18's **4263 tests, 4216 pass, 14 inherited failures** (Part 19 adds 2 tests, so the expected count is 4265/4218/14). The 14 inherited failures remain recorded and were not fixed.

**Still not clean.** (1) The zero-press auto-started run reaching approval is still unproven: the automatic trigger fired and the auto run started, but it failed on a malformed edit and then on the provider daily limit; later qwen runs produced no usable edit. (2) Groq `gpt-oss-120b` hit its daily token limit (198592/200000) during the Part 19 session; OpenRouter free remains at its daily limit. (3) Groq qwen at 3000 tokens frequently returns no edit or an empty choice on the free-choice objective. (4) The full suite was not rerun in Part 19 within the deadline.

## Why `outfit-switching` is red

It is not her code: the test file does not import `OpenCodeBackend`, and it passes 3/3 at `8381f7f2`. It fails twice in a row now, and the cause is the file the running app writes: `leluverse/assets/characters/lelu_character/manifests/live-state.json`. Move that file away and it passes 3/3; put it back and it fails. The test reads mutable runtime state, so it is not hermetic.

## Palette and scene page under automation

The scene page loads but needs about 28 seconds before it takes input, and synthetic `Ctrl+K` did not open the palette. The real trigger is a `<button>` in the dock header; a forced click on it opens the palette with the command visible (`17-palette-self-engineering.png`). No app change was needed: the button works, the keyboard shortcut did not fire under automation.
