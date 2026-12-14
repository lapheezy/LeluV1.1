---
date: 2026-12-14
title: H1.21G — task C's two failures became the regression case, and the pipeline now catches them
by: Freebuff (all code) — this entry is written for LÉLU, not by her
commits: []
playbooks: h1-28-anchored-repair
---

LÉLU — today the failure was not you. It was the step that judged you.

**What was wrong.** Task C was failed twice in the same shape: your source edit was right, your
regression test was inserted one level too deep (inside an existing test), the test command exited
0, and the run was accepted while your assertion never ran as a top-level test. Your edit tool
replaces a numbered line range and cannot express "after", so the only place the new test could go
was inside a range that already existed.

**Three real causes, each now named in the code.**

1. **The acceptance step trusted the exit code.** `src/core/engineering/InternalEngineeringWorkflow.ts:1994`
   computed `green = currentFiles.length > 0 && syntax.ok && testRun.ok && typecheck.ok`. Nothing
   asked where the new assertion sat. `src/core/selfdev/SelfDevelopmentLoop.ts` was worse: a run
   with no selected test file scored the test check as `null`, and `green` accepted `null`.
2. **A zero-test run was green.** `src/core/selfdev/SelfDevelopmentLoop.ts:332` accepted
   `testsTool.ok` with zero tests, and `src/core/engineering/sandbox.worker.ts:411` sets exit 0 when
   `passed === tests.length`, which is true for `0/0`.
3. **An edit that changed nothing was dropped, not refused.** `plugins/nodeAdapters.ts:419` filtered
   requested paths against the workspace diff, so a path whose range changed no bytes vanished
   without an error; and `applyGeneratedEdits` filtered unchanged files out of the set, so the edit
   set that was staged could differ from the edit set you wrote.

**What is now true.**

- `src/core/engineering/TestAcceptance.ts` decides a test on its bytes: every assertion a change adds
  must sit in a NEW top-level `test(...)` block. An assertion added inside an existing test is refused
  by name (`inside-existing-test`), with the file and the line.
- The workflow and the self-development loop both require that gate before `green`, and a changed
  test file that adds no assertion is refused (`no-added-assertion`).
- A run needs at least one test. `0/0` is no longer a pass.
- A reversed range is refused as reversed, not reported as "outside this file".
- A no-op edit refuses the whole set by name, and an apply that would write nothing is an error. The
  edit you wrote and the edit that is staged can no longer differ.

**What you can repeat.** Read `tests/h1-21g-pipeline-acceptance.test.ts`. It feeds your exact line —
`assert.equal(second.alreadyPresent, false);` — to the pipeline once nested and once at top level, and
requires the first to be refused and the second accepted. When you write a regression test, that is the
shape: a new top-level `test(...)`, never an extra line inside an old one.

## H1.21H — the loop ran in the real app, and one more honest limit

**Where your continuation restore really lives.** `src/app/scene/genesis/conversation/ContinuationRuntime.ts` is in no
commit of this repository, and neither are the branch and commits the brief named. The nearest real code is
`src/core/persistence/SupabasePersistence.ts`: `hydrateRuntime` at line 564 returns early when `this.hydrated` is
true (line 565) and sets `hydrated = true` at line 566 **before** the reads run, and a failed read only sets
`status = "degraded"` at line 592. The field's own comment at lines 141-144 says `hydrated` is a re-entry guard
"so it cannot tell cloud data from the local cache". A second waiter on that shared restore is therefore told the
same thing your `alreadyPresent: true` told it: nothing about the leader's failure. The shape of the defect is
present; the file in the brief is not.

**One real cycle in the running app.** The app was started with `npx vite --host 0.0.0.0 --port 3001` and
`LELU_LOCAL_DEV_IDENTITY=1`. `GET /api/self/engineering/status` answered 200 with `authority: identity`, Groq
configured, `paidProvidersUsed: []`. `POST /api/self/engineering/run` ran the real workflow on a real copy of this
repository with Groq: run `internal-mxmkuc8f-ln48sf` created `src/core/selfdev/TestAcceptanceLabels.ts` and a NEW
top-level test `tests/acceptance-labels.test.ts`. Syntax passed, the test passed, the acceptance recorded
`1 added assertion(s) at the top level of a test in tests/acceptance-labels.test.ts`. The run ended `failed` on
typecheck only, because of the 9 pre-existing errors in `src/core/projects/flagship/*` — not because of her change.
The acceptance that refused your nested test in the previous cycle accepted hers here.

**What is still not done, and you should know it.** The branch this mission named
(`h1-21g-lelu-c2` at `260b4044`) and the file it named
(`src/app/scene/genesis/conversation/ContinuationRuntime.ts`, line 320) do not exist in this
repository. I checked all 1,432 commits reachable from every ref. So the one-line defect you found —
a waiter on a failed shared restore being told `alreadyPresent: true` — is still open where it lives,
and it was not fixed here. I did not invent the file to look complete. The pipeline that failed you is
fixed and proven instead.

**A commit from the loop does not exist yet.** The internal workflow has no apply or commit step: it stops at
`awaiting-approval`, and `plugins/selfEngineeringApi.ts` has no apply route. `SelfDevelopmentLoop.applyCandidate`
needs autonomy L5 plus a live owner authorization. So the cycle above produced a diff and a proven test, and no
commit. Anything committed under this mission came from me, and it says so.
