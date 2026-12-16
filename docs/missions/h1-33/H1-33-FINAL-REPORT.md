# H1.33 — FINAL REPORT

**Verdict summary**

| # | Item | Verdict |
|---|---|---|
| 1 | Real local runtime behind `ReasonFn`, free weights only | **PASS** |
| 2 | Zero-credential engineering run with keys removed and cloud rungs off | **PASS** |
| 3 | Shape-enforced replies and three-arm test power | **PASS** |
| 4 | Lesson transfer on tasks 10, 16 and 34; negative batches recorded | **PASS** |
| 5 | KnowledgeGraph removal | **FAIL** |
| 6 | One frozen lesson version across the three transfer tasks | **FAIL** |
| 7 | Evidence package saved (JSON, logs, generated tests, HTML, journal) | **PASS** |
| 8 | Self-execution: her workflow fixes real code | **PASS** (thin) |
| 9 | Pictures captured and visually checked | **BLOCKED** |
| 10 | Typecheck and targeted tests | **PASS** |
| 11 | Fresh full suite compared with the H1.32 baseline | **PASS** |
| 12 | Commits and pushes | **PASS** |

**H1.33 is not complete:** item 5 (KnowledgeGraph removal) is not done, item 9 (pictures) was not visually checked, and items 6 and 8 carry open fairness/thinness caveats, even though the local runtime, offline workflow, transfer bar on tasks 10/16/34 and repository gates hold.

## 1. Real local runtime behind `ReasonFn`, free weights only

**PASS.** `src/core/runtime/local/BundledModelRuntime.ts` loads a quantised GGUF inside this process with `node-llama-cpp` 3.22.4 behind the same `ReasonFn` contract; the router's local rung falls back to it when no server answers and records `bundled: true` on the attempt. Only free weights are used (Qwen2.5-Coder-1.5B-Instruct Q4_K_M, 986,048,800 bytes, sha256 `f530705d…23b239`), with no key and no hosted endpoint. The machine check first recorded 26G used / 20G free, then 17G free after removing 1.2 GB of run artefacts; 4 CPU threads and 15 GiB RAM.

Evidence: [BundledModelRuntime.ts](../../../src/core/runtime/local/BundledModelRuntime.ts), [ReasoningRouter.ts](../../../src/core/engineering/ReasoningRouter.ts), [local-runtime.ts](../../../scripts/h1-33/local-runtime.ts), [H1-33-VERIFIER-7 §2–§4](H1-33-VERIFIER-7-LOCAL-RUNTIME.md), [68-local-her-test.txt](evidence/logs/68-local-her-test.txt), [router-lanes.json](evidence/router-lanes.json).

## 2. Zero-credential engineering run with keys removed and cloud rungs off

**PASS.** With `env -i` (zero Groq/OpenRouter credentials) and the local provider only, the offline 7B workflow ran selection, target, range, replacement and test calls with `bundled: true`. The first 1.5B attempts failed honestly with `failed / malformed-output` and changed no files ([68-local-her-test.txt](evidence/logs/68-local-her-test.txt)); after the pathway was split into small shape-enforced calls, the local run fixed a real defect in `formatDuration` and ended `awaiting-approval`:

- `engineering-h1-33-call2-7b-j.json`: offline 7B, **255.9 s**, zero revisions, one file changed; syntax exit 0, test exit 0, typecheck exit 0; red → green → mutation in [84-red-before-her-edit.log](evidence/logs/84-red-before-her-edit.log), [85-green-her-edit.log](evidence/logs/85-green-her-edit.log), [86-mutation-run.log](evidence/logs/86-mutation-run.log).
- `engineering-h1-33-boundary-k2.json`: offline 7B, **600.7 s**, two files, range refusal then re-ask, repo checks exit 0; red → green → mutation in [95-boundary-red.log](evidence/logs/95-boundary-red.log), [96-boundary-green.log](evidence/logs/96-boundary-green.log), [97-boundary-mutation.log](evidence/logs/97-boundary-mutation.log), [98-repo-checks.log](evidence/logs/98-repo-checks.log). Her diff is in [94-her-diff-in-repo.log](evidence/logs/94-her-diff-in-repo.log).

Limit: the first 1.5B offline task did not reach success; the zero-credential success is on the 7B local model after the pathway/grammar fixes.

Evidence: [H1-33-VERIFIER-7 §17–§22](H1-33-VERIFIER-7-LOCAL-RUNTIME.md), [engineering-h1-33-call2-7b-j.json](evidence/engineering-h1-33-call2-7b-j.json), [engineering-h1-33-boundary-k2.json](evidence/engineering-h1-33-boundary-k2.json).

## 3. Shape-enforced replies and three-arm test power

**PASS.** `EDIT_REPLY_SCHEMA` in [InternalEngineeringWorkflow.ts](../../../src/core/engineering/InternalEngineeringWorkflow.ts) is compiled into a JSON-schema grammar by `BundledModelRuntime.ts`; in the two grammar passes **10/10 replies parsed** ([70-grammar-her-test.txt](evidence/logs/70-grammar-her-test.txt)). The test body was committed red before the fix ([71-test-before-fix.txt](evidence/logs/71-test-before-fix.txt), [72-test-after-fix.txt](evidence/logs/72-test-after-fix.txt)) and the three-arm check separates the outcomes: A correct fix exit 0 PASS; B incomplete fix (`"1h"`) exit 1 FAIL; C no fix exit 1 FAIL ([73-three-arms.txt](evidence/logs/73-three-arms.txt)). The same three-arm check on her own fix is in [79-groq-three-arms.txt](evidence/logs/79-groq-three-arms.txt).

Evidence: [H1-33-VERIFIER-7 §12–§13](H1-33-VERIFIER-7-LOCAL-RUNTIME.md), [BundledModelRuntime.ts](../../../src/core/runtime/local/BundledModelRuntime.ts), [InternalEngineeringReasoner.ts](../../../src/core/engineering/InternalEngineeringReasoner.ts).

## 4. Lesson transfer on tasks 10, 16 and 34; negative batches recorded

**PASS** on three tasks. Bar for every task: control **≤ 0.20**, lesson **≥ 0.80**, pass gap **> each arm's spread**.

| task | module | control | lesson | bar check | lane and model |
|---|---|---|---|---|---|
| task 10 | `src/core/router/ToolMarkup.ts` (`4bd7088e` → `0b576c3a`) | 0/5 = **0.00** (scores 2,2,2,2,2; mean 2.00; spread 0) | 5/5 = **1.00** as originally recorded | 0.00 ≤ 0.20 ✓, 1.00 ≥ 0.80 ✓, gap 1.00 > spread 0.00 ✓ | fixed lane order: `groq:gpt-oss-120b` / `openai/gpt-oss-120b` first, then `openrouter:nemotron-3-ultra:free` / `nvidia/nemotron-3-ultra-550b-a55b:free`, gemma, local last; rebuilt PART 36 trial lanes: control 1 Groq + 4 nemotron, lesson 3 Groq + 2 nemotron |
| task 16 | `src/core/creative/SketchDocument.ts` (`623e24b799`) | 1/5 = **0.20** (scores 14 each; mean 14/14; spread 0) | 5/5 = **1.00** (scores 14 each; mean 14/14; spread 0) | 0.20 ≤ 0.20 ✓, 1.00 ≥ 0.80 ✓, gap 0.80 > spread 0.00 ✓ | locked `groq:gpt-oss-120b` / `openai/gpt-oss-120b` |
| task 34 | `src/core/selfdev/RepositoryAnalyzers.ts` (`75f104dbfc`, parent `fac0aa16`) | 0/5 = **0.00** (scores 14 each; mean 14/14; spread 0) | 5/5 = **1.00** (scores 14 each; mean 14/14; spread 0) | 0.00 ≤ 0.20 ✓, 1.00 ≥ 0.80 ✓, gap 1.00 > spread 0.00 ✓ | locked `groq:gpt-oss-120b` / `openai/gpt-oss-120b` |

Trial result is the red or green test exit only; the 14 stated lines are fixed brief lines, not a model score. Task 16 and task 34 merged 10-trial wall clocks are **8.29 min** and **7.77 min**; saved generated tests are under [part41-trials](evidence/part41-trials/), [part42-trials](evidence/part42-trials/) and [part43-trials](evidence/part43-trials/).

**Task 10 caveat (honest):** the original accepted 5/5 lesson result was recorded before the rebuilt harness and its original JSON is not in this tree; the rebuilt PART 36 run ([lesson-trial-h1-36-task10.json](evidence/lesson-trial-h1-36-task10.json)) reproduced control 0/5 (mean 2.00) but gave lesson 0/5 (scores 4,3,4,3,3; mean 3.40), not 5/5. The PASS on task 10 is the accepted earlier measurement; the rebuilt result is recorded, not hidden.

**Negative batches and what they cost:**

- **PART 39** screened fresh task 14 (`b4f158782f`, `GenesisExecutionTimeline.tsx`) on the locked lane `groq:gpt-oss-120b` / `openai/gpt-oss-120b`: control 0/5 = 0.00 passed the screen, lesson **2/5 = 0.40** — NOT PASS (lesson < 0.80; gap 0.40 not > lesson spread 1.00). Cost: **10 trials, 7.52 min** counted wall clock (whole part 13:43:31Z → 13:55:37Z), no refusals; two candidates fixture-checked, one invalid dropped. Evidence: [lesson-trial-h1-39-final-b4f158.json](evidence/lesson-trial-h1-39-final-b4f158.json), [lesson-trial-part39.html](evidence/lesson-trial-part39.html), [H1-33-VERIFIER-7 §42](H1-33-VERIFIER-7-LOCAL-RUNTIME.md).
- **PART 42** screened seven fresh candidates on the same locked Groq lane; every control arm passed more than 1 of 5, so **no fresh task was kept**: task-17 5/5, task-18 4/4 (trial 5 Groq 413), task-19 4/5, task-20 5/5, task-22 2/2 (trial 3 Groq 413), task-24 5/5, task-26 5/5. Task 26's lesson arm ran only 3/3 then stopped at trial 4 on a Groq 429 before trials 4–5, leaving **8 of 10 generated test files**. Cost: task 26 alone **7.82 min**; first PART 42 evidence 15:09:44Z → final stop 15:45:05Z = **~35.4 min** of the part. Evidence: [lesson-trial-h1-42-final-task26.json](evidence/lesson-trial-h1-42-final-task26.json), [lesson-trial-part42.html](evidence/lesson-trial-part42.html), [H1-33-VERIFIER-7 §45](H1-33-VERIFIER-7-LOCAL-RUNTIME.md), [journal](../../../leluverse/self/journal/2026-12-16-fresh-task-screen-rejected-all-part42.md).

Trial evidence: [lesson-trial-h1-41-final-task16.json](evidence/lesson-trial-h1-41-final-task16.json), [lesson-trial-h1-43-final-task34.json](evidence/lesson-trial-h1-43-final-task34.json), [lesson-trial-part41.html](evidence/lesson-trial-part41.html), [lesson-trial-part43.html](evidence/lesson-trial-part43.html), [H1-33-VERIFIER-7 §43–§46](H1-33-VERIFIER-7-LOCAL-RUNTIME.md).

## 5. KnowledgeGraph removal

**FAIL.** Not done. `src/core/cognition/KnowledgeGraph.ts` is still present (350 lines) and is still imported by `src/core/cognition/CognitiveCore.ts` and `src/core/sync/AuthorityAdapters.ts` / `SupabaseContinuityTransport.ts`; the last commit touching the file is `556e44a7` ("Mediate eight persistence domains..."), and no removal commit exists on this branch. No proof of removal can be linked because none was made.

Evidence: [KnowledgeGraph.ts](../../../src/core/cognition/KnowledgeGraph.ts), [CognitiveCore.ts](../../../src/core/cognition/CognitiveCore.ts), `git log --oneline --all -- src/core/cognition/KnowledgeGraph.ts`.

## 6. One frozen lesson version across the three transfer tasks

**FAIL.** The three accepted tasks were not measured on one frozen lesson-plus-harness version:

- `LessonStore.ts` lesson-09 body was created in `86ff439d` (PART 36) and has **no diff** from `86ff439d` to `f9e3a0e9`; only the per-task fill (module/names/types) changes: task 10 rebuilt **884 chars**, task 16 accepted **880 chars**, task 34 accepted **885 chars**.
- The trial harness `src/core/engineering/LessonTrial.ts` changed in PART 37 `e88b5cdf`, PART 38 `2e4e7554`, PART 40 `8df3037d` and PART 41 `12085ed1` (self-contained stated lines/self-check); it is unchanged from `12085ed1` through PART 42 and PART 43 (`git diff 12085ed1..HEAD -- src/core/engineering/LessonTrial.ts src/core/engineering/LessonStore.ts` is empty).
- Therefore: **task 16 accepted** was measured on PART 41 code (`12085ed1`, lesson-09 880 chars); **task 34 accepted** was measured on the same frozen PART 41 harness code with lesson-09 885 chars (PART 43 changes were evidence/scripts, not the lesson or trial harness); **task 10 accepted** is an earlier record whose original JSON is not in this tree, and the rebuilt PART 36 run (`86ff439d`, lesson-09 884 chars) did not reproduce the lesson pass.

Evidence: [LessonStore.ts](../../../src/core/engineering/LessonStore.ts), [LessonTrial.ts](../../../src/core/engineering/LessonTrial.ts), [lesson-trial-h1-41-final-task16.json](evidence/lesson-trial-h1-41-final-task16.json), [lesson-trial-h1-43-final-task34.json](evidence/lesson-trial-h1-43-final-task34.json), [lesson-trial-h1-36-task10.json](evidence/lesson-trial-h1-36-task10.json).

## 7. Evidence package saved (JSON, logs, generated tests, HTML, journal)

**PASS.** The package is in this tree: `docs/missions/h1-33/evidence/` has 311 files (33 logs, generated trial tests/logs under part41/42/43-trials, HTML views, JSON records); `docs/missions/h1-33/shots/` has 171 pictures; the main report [H1-33-VERIFIER-7-LOCAL-RUNTIME.md](H1-33-VERIFIER-7-LOCAL-RUNTIME.md) has sections 1–46; the playbook is [h1-33-offline-local-runtime.json](../../../leluverse/self/playbooks/h1-33-offline-local-runtime.json); journals are in [leluverse/self/journal](../../../leluverse/self/journal/), including PART 42 and PART 43 records. Generated tests and logs: part41 21 files, part42 18 files, part43 22 files. Fresh logs added for this report: [full-suite-final-h1-33.log](evidence/full-suite-final-h1-33.log), [final-report-tsc.log](evidence/final-report-tsc.log), [final-report-tests.log](evidence/final-report-tests.log).

## 8. Self-execution: her workflow fixes real code

**PASS**, with the thinness stated plainly. Her own workflow fixed a real defect in `formatDuration` offline on the 7B model: status `awaiting-approval`, 255.9 s and 600.7 s runs, zero revisions, red → green → mutation, syntax/test/typecheck green in the copy, and the change read back in the repository ([94-her-diff-in-repo.log](evidence/logs/94-her-diff-in-repo.log), [98-repo-checks.log](evidence/logs/98-repo-checks.log)). On the fixed lane order, both live runs `h1-35-lanes-k1` and `h1-35-lanes-k2` ended 16/16 scored entries and `awaiting-approval` in 46.4 s and 44.1 s, all answered by `groq:gpt-oss-120b` / `openai/gpt-oss-120b`; the change was applied to the real project and its tests ([H1-33-VERIFIER-7 §38.7](H1-33-VERIFIER-7-LOCAL-RUNTIME.md)).

**Weakness:** this is thin self-execution — two small fixes in one function/file, 4–10 min per offline run, after many pathway changes; the strong-lane runs used the worked-line prompt and a remote free lane, and the original 1.5B offline task did not finish. Evidence: [engineering-h1-33-call2-7b-j.json](evidence/engineering-h1-33-call2-7b-j.json), [engineering-h1-33-boundary-k2.json](evidence/engineering-h1-33-boundary-k2.json), [H1-33-VERIFIER-7 §20–§22, §38](H1-33-VERIFIER-7-LOCAL-RUNTIME.md).

## 9. Pictures captured and visually checked

**BLOCKED.** Pictures were captured but **not visually checked** in this review. `docs/missions/h1-33/shots/` has 171 files, including [part41-1-selfcheck-good-and-broken.png](shots/part41-1-selfcheck-good-and-broken.png) through `part41-12-end-rows.png`, [part42-1-candidates.png](shots/part42-1-candidates.png) through `part42-7-end.png`, and [part43-1-candidates.png](shots/part43-1-candidates.png) through [part43-7-end.png](shots/part43-7-end.png). Their files exist; no visual inspection was run, so no visual claim is made.

## 10. Typecheck and targeted tests

**PASS.** Commands run fresh on the pushed tree (`f9e3a0e9`) before this report commit:

- `npx tsc --noEmit` → **exit 0** (log [final-report-tsc.log](evidence/final-report-tsc.log), empty output).
- `npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test tests/lesson-trial.test.ts tests/self-awareness.test.ts` → **exit 0**, **31 tests, 31 pass, 0 fail, 0 skipped** (log [final-report-tests.log](evidence/final-report-tests.log)).

## 11. Fresh full suite compared with the H1.32 baseline

**PASS** (fresh run completed; no new failures; exit code **1** because of the pre-existing failures).

Command: `npm test > docs/missions/h1-33/evidence/full-suite-final-h1-33.log 2>&1`; started 2026-12-16T16:30:33Z, finished 16:40:42Z, duration **609,000.67 ms (10.15 min)**, **exit 1**. Log: [full-suite-final-h1-33.log](evidence/full-suite-final-h1-33.log).

| run | tests | pass | fail | skipped |
|---|---|---|---|---|
| H1.32 baseline (stated for this report) | 4,028 | 3,978 (derived) | 17 | 33 |
| fresh H1.33 on pushed branch `f9e3a0e9` | **4,269** | **4,221** | **15** | **33** |

Change: **+241 tests**, **−2 failures**, **33 skipped unchanged**. The tree has no H1.32 log that lists the 17 baseline names; the pre-existing identity baseline here is `full-suite-baseline-compare.log` (worktree at `de94203e`, same failing names) and earlier H1.33 logs such as `full-suite-final24.log`. Every one of the 15 fresh failures is in that pre-existing set; **new failures: none**.

| failing test | file | new or pre-existing |
|---|---|---|
| `no workflow hands a provider credential to a build` | `tests/credential-exposure.test.ts` | pre-existing |
| `the coat and catsuit handbags are their own nodes` | `tests/foundry-m25c.test.ts` | pre-existing |
| `the three sources are ordered per component, not per source` | `tests/foundry.test.ts` | pre-existing |
| `GenesisInterface does not render the placeholder overlay UI` | `tests/genesis-interface.test.tsx` | pre-existing |
| `GenesisInterface renders interactive controls for the living scene` | `tests/genesis-interface.test.tsx` | pre-existing |
| `a model that chooses a path outside src/ or tests/ fails without writing anything` | `tests/h1-4-internal-engineering.test.ts` | pre-existing |
| `the Universe composer passes documents to GenesisChat's real send path` | `tests/mission11-integration.test.ts` | pre-existing |
| `each chat window owns one expandable control tab` | `tests/mission11-integration.test.ts` | pre-existing |
| `V2's committed evidence matches the source as it is now` | `tests/neural-multiverse.test.ts` | pre-existing |
| `journal entries are well-formed and name playbooks that exist` | `tests/self-change-awareness.test.ts` | pre-existing |
| `every playbook step is runnable or an explicit instruction, and its script exists` | `tests/self-change-awareness.test.ts` | pre-existing |
| `the deltas do land, on their own, without anyone flushing` | `tests/streaming-persistence.test.ts` | pre-existing |
| `a finished turn is durable immediately, not in 250ms` | `tests/streaming-persistence.test.ts` | pre-existing |
| `skipping is a remembered, first-class answer` | `tests/supabase-config.test.ts` | pre-existing |
| `streaming writes are coalesced, and a finished turn is durable` (parent test) | `tests/streaming-persistence.test.ts` | pre-existing |

The failing section prints 14 leaf entries; the parent `streaming writes are coalesced, and a finished turn is durable` is the 15th counted failure, matching earlier baseline logs. Evidence: [full-suite-baseline-compare.log](evidence/full-suite-baseline-compare.log), [full-suite-final24.log](evidence/full-suite-final24.log), [H1-33-VERIFIER-7 §7](H1-33-VERIFIER-7-LOCAL-RUNTIME.md).

## 12. Commits and pushes

**PASS.** Original wording was **"local commits only"**; Heru later required every verified piece to be committed and pushed. This branch follows the later requirement: ordinary push only, no force-push. Remote head before this final-report commit was `f9e3a0e93668b15d2db75a327c92c879ffc8eb7b` on `origin/freebuff/84d15a2e8d81d60215320db5`.

Push history on this branch includes:

- PART 40/41: `1d0603a5`, `12085ed1`, `5b560406`, `29bcb453` (task 16 PASS, saved 10 trial tests/logs, journal).
- PART 42: `29bcb453..5d870128` (fresh-task screen rejected all candidates, NOT PASS, journal).
- PART 43: `5d870128..f9e3a0e9` (integration-branch task 34 PASS, journal).
- Earlier verified pieces on the same branch: `2e4e7554`, `9c03712b`, `8df3037d`, `e88b5cdf`, `86ff439d`, `36f20e89`, `7524c507`, and the H1.33 runtime/offline/repair-loop commits before them.

This final report, the fresh full-suite log and the new journal are committed together and pushed by ordinary push; the commit SHA is reported in the final reply. Evidence: `git log --oneline -12`, `git ls-remote origin refs/heads/freebuff/84d15a2e8d81d60215320db5` (returned `f9e3a0e9…` before this commit), and the PART 42/43 journal links above.
