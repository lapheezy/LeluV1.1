# H1.21 — Repository Awareness & Autonomous Execution Restoration

**Branch:** `mission/h1-21-repository-awareness`
**Started from:** `b2161cbc12ef4bf8fcc04c81f672d79a8fa2d215` (H1.20 head)
**Date:** 2026-12-05
**Role split:** LÉLU is the primary investigator and engineer. Freebuff wrote instrumentation, installed the missing seams, and independently verified every claim below.

---

## Verdict summary

| Phase | Verdict | One-line reason |
|---|---|---|
| 1 — Reconcile and protect | **PASS** | Started exactly at `b2161cbc`, clean tree, no sibling worktree touched. |
| 2 — Restore real repository awareness | **PASS** | Headless cognition went from 0 files/0 findings/refusal to **1,299 source + 405 test files, 386,547 lines, 57 findings**, with every selected evidence line verified by hand against the real source. |
| 3 — Restore investigation convergence | **PARTIAL** | Ranked search, repeat refusal and evidence-gated closure all work; she located the right module and wrote her first grounded note; she did **not** close the investigation inside the budget. |
| 4 — Connect cognition to engineering | **PARTIAL** | Discovery → objective → plan → selection → isolated-copy edit → checks → authorization → apply-attempt is one runnable pathway. Her **plan's file list was not reaching the mutation stage** (now fixed), so two completed samples edited the wrong file. |
| 5 — Live autonomous acceptance | **FAIL** | No verified change reached the real tree. With a provider actually answering (runs 5 and 7) she now edits the correct file and then deletes its exported `ThreadMessage` interface, failing syntax and typecheck in both revisions, twice, with a byte-identical patch. |
| 6 — Interruption and recovery | **PASS** | Three real process boundaries: the investigation resumed at steps 11 and 23, the cycle skipped a completed discovery on resume, and `--interrupt-after=engineer` was exercised (runs 5–7 exited `99` with state on disk, and each resume restarted only the blocked stage). |
| 7 — Visual acceptance | **BLOCKED** | The app renders this exact branch (`b2161cb+dirty · mission/h1-21-repository-awareness`), but the engineering surface is behind cloud sign-in: `/api/engineer/status` returns **401** in the browser. No owner credentials were used. |

**Overall: PARTIAL.** Repository awareness is genuinely restored and independently verified. Autonomous execution is not: she has not yet produced a change that both addresses her own objective and survives application.

---

## Phase 1 — Reconcile and protect

Observed before any edit:

```
branch   mission/h1-20-operational-autonomy-acceptance
HEAD     b2161cbc12ef4bf8fcc04c81f672d79a8fa2d215
status   ?? .mission/          (untracked only)
```

The directive named `mission/h1-20-autonomous-runtime-acceptance`; no such ref exists. H1.20 was delivered on
`mission/h1-20-operational-autonomy-acceptance` at exactly the requested commit
(`git ls-remote` confirms `b2161cbc…  refs/heads/mission/h1-20-operational-autonomy-acceptance`), so the
specified commit, not the specified name, was used as the starting point. The new branch was created at that commit.
`git worktree list` shows nine sibling worktrees; none were modified. The H1.20 sibling
(`mission/h1-20-operational-autonomy`, `378830a`) was left untouched and unmerged.

## Phase 2 — Restore real repository awareness

### The blocker, precisely

`SourceAccessRepository` delegates every call to `SourceAccess`, which has two rungs: the served
engineering API, and a build-time `import.meta.glob` snapshot. Headless, the API is unreachable
(`Failed to parse URL from /api/engineer/status`) and the snapshot is **empty** because `import.meta.glob`
does not exist outside Vite. The cognition therefore read zero files and threw
`"The repository inspection produced no findings; that is a detector failure..."` at line 983.

### What was built

| File | Kind | Purpose |
|---|---|---|
| `src/core/selfdev/WorkspaceRepository.ts` | new | `node:fs` implementation of the existing `EngineeringRepositoryPort` **and** `EngineeringRuntimePort`. Root confinement (`..`, absolute escape and out-of-root symlinks refused), 2 MB read cap, ranked `search()` that reaches past `.agents/`. |
| `src/core/selfdev/HeadlessPorts.ts` | new | Type-only registry. Imports nothing but types, so the browser bundle is unaffected. |
| `src/core/selfdev/headlessWorkspace.ts` | new | `installWorkspace(root)` — the headless entry point that registers the ports, mirroring `installHeadlessMemory()`. |
| `src/core/selfdev/SourceAccessRepository.ts` | modified | Three rungs, in order: **served runtime → installed filesystem → snapshot**. `describe()` names which one answered and why. |
| `tests/workspace-repository.test.ts` | new | 7 tests on a real temporary tree. |

The served-runtime pathway is unchanged and still wins when reachable. Nothing registers a headless port in
a browser, so the UI behaves exactly as before.

### Measured before / after

| | H1.20 (headless) | H1.21 (headless) |
|---|---|---|
| origin | `STATIC SNAPSHOT … 0 build-time file(s)` | `NODE FILESYSTEM — the served engineering runtime is unreachable … real files under "<root>"` |
| source files read | 0 | **1,299** |
| test files read | 0 | **405** |
| lines | 0 | **386,547** |
| findings | 0 (then a thrown refusal) | **57** — 13 persistence-bypass, 18 untested-module, 17 structural-hotspot, 9 duplicated-helper |
| typecheck probe | `available: false` | `available: true, exitCode 0, 41,166 ms` |

### Independent verification of her claim

She selected `persistence-bypass@src/app/scene/genesis/chat/thread/ThreadStage.tsx` (confidence `verified`,
score 63/100). Freebuff checked every claimed site against the file:

| Her line | Her key | Real line in the file |
|---|---|---|
| 140 | `lelu.browser.pending-url` | `window.sessionStorage.setItem("lelu.browser.pending-url", url);` |
| 456 | `lelu.thread.immersive` | `useState(() => … localStorage.getItem("lelu.thread.immersive") …)` |
| 472 | `lelu.thread.immersive` | `localStorage.setItem("lelu.thread.immersive", String(!v));` |
| 482 | `lelu.thread.fx` | `useState<"full" \| "light" \| "auto">(() => … localStorage.getItem("lelu.thread.fx") …)` |
| 506 | `lelu.thread.fx` | `localStorage.setItem("lelu.thread.fx", next);` |

`grep` counts exactly 5 storage calls in a 645-line file. **Every path, line and key she reported is real.**

## Phase 3 — Investigation convergence

### Why H1.20 failed, from its own evidence

- **local 3B:** step 1 read `.inspect.mjs`; steps 2–8 repeated it. The harness *detected* the repeat, *described*
  it, and executed the same read again.
- **groq:** grepped the whole tree; the first 40 hits were `.agents/skills/*.md`. The tool returned filesystem
  walk order, which is not relevance.

### Mechanical fixes (no hardcoded answers)

1. **Ranked search** — `src/` first, `tests/` next, docs last; 4 hits per file; true total reported; agent-instruction
   directories excluded.
2. **A repeat is refused, not re-served** — the action is not executed; three consecutive refusals end the run as
   `STALLED` rather than handing her a conclusion.
3. **Closing needs evidence** — `done` is refused with no notes, and refused while a note cites a path never read
   *or* never displayed in a search hit.
4. **Hypotheses are tracked** with the files they rest on.
5. **`search` tells her how to follow its own output** (`-> read path#L1-L2`), and warns after three searches
   without a read.
6. **Parser fixed** — gpt-oss-120b writes `ACTION:` at the end of the THOUGHT line; a line-anchored regex swallowed
   it and reported three well-formed intentions as `unparsed`. Fields are now located anywhere, last match wins.

### Measured result

The objective given to the loop was **hers**, read verbatim from her cognition's
`hypothesis.proposedSolution` (`docs/missions/h1-21/evidence/chosen-objective-after.txt`).

- Run 1 (`groq`): 12 steps, located the correct file by step 2, **0 notes**.
- Run 2 (`groq`): 14 steps, read a real file, **0 notes**.
- Run 3 (three processes, `groq` → rate-limited): 30 steps, **1 grounded note, not closed.**

Her note (`Pending URL Direct Calls`) correctly identifies `EnvironmentStages.tsx:178-181`,
`ThreadStage.tsx:140` and the `PENDING_URL_KEY` constant. Repeat refusals fired at steps 9, 11 and 12 —
the H1.20 loop is no longer possible.

**Verdict: PARTIAL.** Convergence mechanics work; closure is limited by provider availability (Groq returned
"no usable text" for long stretches and the local rung became unavailable mid-mission — the `ollama` binary is
gone from the environment, so `Local (on-device) skipped=not available` is an honest probe, not a bug).

## Phase 4 — Cognition connected to engineering

`scripts/h1-21/cycle.ts` runs the existing components as one pathway and persists every stage:

`discover → engineer → authorize → apply → verify → memory`

**The integration gap this phase found.** Her plan named `ThreadStage.tsx`, but `rankCandidatePaths()` built the
mutation shortlist from *objective keywords* only, so her own chosen file never reached the model. Two independent
samples then "solved" a storage objective by editing `src/core/access/LeluSession.ts` instead.

Fix: optional `WorkflowDeps.focusFiles`, pinned to the front of the shortlist and labelled in the prompt as **her
plan's** decision. Backward compatible; no existing caller changes behaviour.

A second, harness-level fix: an approval-ready change that does not touch her selected file is now a **failed**
engineering stage, not a completed one.

## Phase 5 — Live autonomous acceptance

| Run | Discovery | Change generated | Checks in copy | Apply | Verdict |
|---|---|---|---|---|---|
| 1 | 1,299 files, 57 findings, her selection | 2 files, +73 lines (`LeluSession.ts`, new test) | syntax / test / typecheck **green** | **refused**: principal scope did not cover `src/core/access/LeluSession.ts` | FAIL — change never touches `ThreadStage.tsx`; all 5 sites remain |
| 2 (with gate) | same | 2 files (`LeluSession.ts`, `tests/lelu-session.test.ts`) | — | not attempted | FAIL — gate: "the change does not touch the file her own selection named" |
| 3/4 | reused (resume) | — | — | — | BLOCKED — `Groq returned no usable text`; local rung unavailable |

Sample 1's change added `readStorage`/`writeStorage`/`removeStorage` to a session module — three **new** generic
wrappers around `localStorage`/`sessionStorage`, i.e. a new bypass abstraction rather than the existing owner, and
nothing imports them. That is a genuine engineering failure, caught by verification rather than reported as success.

### Runs 5–7: the provider was never asked, and then the failure moved into her code

The three provider-dead runs had a cause worth fixing, and it was ours: `scripts/h1-21/cycle.ts` never read the
project's environment files, so `createReasoningRouter` resolved **zero** credentials while `.env.local` held three
Groq keys and three OpenRouter keys. The harness now calls the project's own loader
(`plugins/loadEnvFilesIntoProcess`, the one the standalone runtime uses) and logs the credential **names** it found,
never the values. That is instrument repair, and it is the difference between "the provider failed" and "the
provider was never called with a credential".

| Run | Rung | Change generated | Checks in the isolated copy | Verdict |
|---|---|---|---|---|
| 5 | Groq (`openai/gpt-oss-120b`) | `ThreadStage.tsx` — **her selected file** (+3 / −10) | syntax ✗, typecheck ✗ · syntax ✗, typecheck ✗ · syntax ✓, typecheck ✗, test ✓ | FAIL (her code) |
| 6 | OpenRouter | none | — | BLOCKED — `OpenRouter returned no usable text` |
| 7 | Groq, same model, fresh run | **byte-identical patch to run 5** | identical failure sequence | FAIL (her code, reproducible) |

What she wrote, twice, identically:

- **deleted the exported `ThreadMessage` interface** (imported by other modules) and left a fragment of it dangling
  at line 53 — `scripts/syntax-check.mjs` reported 5 errors on revision 1, 1 error on revision 2;
- added two module-level `MediatedStore.getInstance().get(...)` constants — read at import time, before any browser
  storage exists — and used them for neither goal (`TS6133` twice on the final revision);
- replaced `useState` initialisers with those constants, i.e. treated a *hook* read as a *module* read.

The workflow feeds the real check output back between revisions and she did not recover inside the two allowed.
Because both Groq samples produced the same patch at temperature 0, this is a capability result rather than a draw
of luck. The import specifier she chose (`../../../../../core/persistence/MediatedStore`) was in fact correct — the
defect is what she did with it.

The focus-file fix held: she edits the file her own selection named, so the objective-touch gate had nothing to
refuse. Nothing reached the real tree, which means `apply`, `verify` and `revertAppliedRun` are **still unexercised**.

Steps 7–12 (produce, apply, run regressions, correct, verify, save memory) were therefore never reached on a
correct change. **Do not read this as acceptance.**

## Phase 6 — Interruption and recovery

- **Investigation:** three separate OS processes on one state file. Process 2 began at step 11 and process 3 at
  step 23, with notes and step history intact; earlier steps were not repeated.
- **Cycle:** run 4 resumed with `completed stages: discover` and went straight to the blocked stage — her
  1,299-file inspection was **not** repeated.
- `--interrupt-after=<stage>` is **exercised**: runs 5, 6 and 7 each exited `99` at the `engineer` checkpoint after
  writing `evidence/interrupt-after-engineer.json` and the state file, and each following `--resume` printed
  `completed stages: discover` and restarted only the blocked stage.

## Phase 7 — Visual acceptance

The app was built and served on this branch and opened in the cloud browser. It renders and identifies itself as
`LÉLU b2161cb+dirty · mission/h1-21-repository-awareness · development` (`evidence/ui-02-scene.png`).

`GET /api/engineer/status → 401`. The engineering surface is behind cloud identity, so no self-development panel
state (repository visibility, investigation progress, execution status) could be observed without signing in as the
owner. **No credentials were requested or used.** This is a real limitation, not a pass.

## What this mission changed, and what it did not prove

Changed: three new source modules + one test (repository awareness), a three-rung port selection, `focusFiles`
threading in the engineering workflow, the project's own env-file loader wired into the mission cycle, and three
mission scripts.

Proved: headless repository awareness, honest path confinement, ranked grounded search, repeat refusal,
evidence-gated closure, cross-process resume, and that the authorization/apply/rollback boundary actually refuses
changes it should.

Not proved: that LÉLU can independently produce a change that fixes her own selected defect and survive regression
testing. Two further samples on the correct target file (runs 5 and 7) narrow the gap precisely: file selection is
fixed and reproducible; the remaining failure is code generation under real check feedback.
