# LÉLU — H1.18 Capability Map

**Author:** Freebuff (evaluator). This document is **not** LÉLU's work: it records what her runtime was measured
doing. Every claim below names a file and line, or an evidence artifact produced during this mission.

**Measured on:** branch `mission/h1-18-r-lelu-ownership` at `95a5f4a76d4c2969ec50ecc68d252fea230f25d6`,
Node v24.22.1, local Ollama 0.40.19, model `qwen2.5-coder:3b`, `LELU_ALLOW_CLOUD=0` (zero credentials).

**Rule used throughout:** a capability is reported from an execution that was captured, never from a name, a
route existing, or a document claiming it.

---

## 1. Which runtime actually performs engineering reasoning

There are **three** distinct engineering paths in this repository. They are not the same capability, and only
one of them is hers end-to-end.

### 1.1 The internal engineering workflow — real, reachable, externally driven

| | |
|---|---|
| Entry (production) | `POST /api/self/engineering/run` → `runInternalEngineering(objective, { copyFactory, reason, now })` — `plugins/selfEngineeringApi.ts:321` |
| Reasoner (production default) | `createReasoningRouter().reason` — `plugins/selfEngineeringApi.ts:160` (local rung first, cloud rungs only when `allowCloud`) |
| Copy isolation | `createIsolatedCopyFactory({ adapter })` — `plugins/isolatedCopy.ts`, writes under `.lelu-runtime/self-engineering/workspaces` |
| Authorisation | `LELU_ENGINEER_TOKEN` (fail-closed: 503 when unset, 401 when absent/wrong, `plugins/engineerAuth.ts`), or a verified identity holding the engineering capability; cross-origin refused (`isCrossOrigin`) |
| Apply path | **none.** `appliedToRealProject: false` is returned in the payload (`selfEngineeringApi.ts:336`), and the module has no callback that writes outside the copy |
| Approval | `POST /api/self/engineering/approve` requires an owner session and explicitly refuses the local-development identity (`selfApprovalRefused: true`) |
| Verified this mission | `evidence/implementation-run.json` — a full run, `status: failed`, `failure: checks-failed`, 3 replies, 1 file changed, 2 revision passes, 6 checks |

So the workflow is real and it is **hers to run**, but the objective is a parameter: it executes only when
somebody posts one.

### 1.2 The investigation path — does not exist

There is no route, scheduler, cron, or agent loop that forms an objective from her own state.

- `/api/self/*` surface (`src/core/cognition/SelfTools.ts`) exposes read-only `self.changes`, `self.journal`,
  `self.playbooks`, `self.playbook.run`, `self.run.status`.
- `runInternalEngineering` callers in the whole tree: `plugins/selfEngineeringApi.ts:321`, `tests/`
  (`engineering-workflow-recovery`, `h1-4-internal-engineering`), and `scripts/h1-*` harnesses. Nothing else.
- `AutonomousExecutionRuntime` is loaded only when `LELU_INTERNAL_AUTONOMY` is truthy, and its own boot bridge
  states: *"It starts nothing. It asks the runtime to issue the process lease … then LÉLU waits for work that
  an operator declared."* (`plugins/autonomyExecutionBoot.ts`).

**Consequence, measured:** every artifact in this mission required an externally supplied objective or question.
That is a structural fact about the runtime, not a judgement about her.

### 1.3 The self-development path — delegates writing to an external service

`SelfDevelopmentLoop.developProposal()` → `EngineeringWorkspace` → `/api/engineer/*`
(`plugins/engineerApi.ts`, `plugins/engineerAuth.ts`). This path asks an **external engineering service** to
produce a change. It is not her reasoning, and it was not used in this mission.

---

## 2. Capability verdicts

Legend: **YES** (demonstrated in an execution captured here) · **NO** (measured absent or failed) ·
**PARTIAL** (worked in part, with the limit named).

| # | Can she… | Verdict | Verified evidence |
|---|---|---|---|
| 1 | perform engineering reasoning herself | **YES, weakly** | 8/8 answers produced through `createReasoningRouter` local rung with `allowCloud:false`; `evidence/reasoning-answers.json` |
| 2 | initiate an investigation herself | **NO** | §1.2: no self-initiation path; all 5 runs in this mission began from an evaluator-supplied objective/question |
| 3 | inspect repository files | **YES, when handed paths** | Tool loop: 20 steps, `list`/`read`/`grep` all executed (`evidence/investigation-steps-run-4.jsonl`); workflow inspection: `filesInspected: ["src/core/thread/ThreadVariants.ts"]` |
| 3b | find the files on her own | **NO** | runs 1-4: 20 steps without opening the two artifacts; repeated `list src/app` and guessed `src/app/mission/MISSION-22.1.tsx` after being told it does not exist |
| 4 | formulate a hypothesis | **PARTIAL** | `LELU-ENGINEERING-REASONING.md` §4 exists and is well-formed, but it is tautological and rests on a premise the code contradicts |
| 4b | retain a hypothesis across runs | **NO** | no entry survives a process restart (§3) |
| 5 | create an implementation plan | **PARTIAL** | `LELU-IMPLEMENTATION-PLAN.md` is structured (problem/change/non-change/files/test/command) but names `src/components/withWorld.js`, which does not exist |
| 6 | execute an authorised change | **PARTIAL** | one real edit written into the isolated copy (`evidence/implementation.patch`), never applied to the real project (`git status` clean for `src/` and `tests/`) |
| 6b | produce a change that compiles | **NO** | `typecheck` failed on both passes: `TS6133 'id' is declared but never read`, `TS2355 must return a value`, then `TS2305 no exported member 'variantById'` after the revision |
| 7 | run tests and interpret failures | **NO** | she chose to run `tests/chat-transcript.test.ts` (unrelated); it passed; the typecheck error that named her own broken function was not diagnosed — the revision deleted the function instead of fixing it |
| 8 | maintain an engineering journal | **YES in memory, NO across runs** | `src/core/selfdev/DevelopmentJournal.ts` records and reads back in-process; see §3 |
| 9 | distinguish her own work from advisor contributions | **NO** | `attribution[]` records actors (`lelu-reasoning`, `automated-validation`, `external-harness`), but her account of H1.17 (Q1) invented a history — she does not read the record she is given |
| 10 | use the advisor's review as evidence | **PARTIAL** | 6 points: 3 accept, 3 reject — but 2 rejects state agreement with the point they reject (R4, R1) and 1 acceptance restates the refuted claim (R3). `LELU-RESPONSE-TO-REVIEW.md` |

---

## 3. Persistent learning — what is actually there

**Architecture (verified by reading, then by running):** `DevelopmentJournal` composes `MISSION_LEDGER`,
`VersionHistory`, `ImprovementQueue`, `EngineeringMemory`, `DailyRecord` and its own `explicit` entries. Only
`explicit` entries are written through `MediatedStore` → `KvStore` under `lelu.selfdev.journal.v1`.

**Execution (two separate OS processes, `scripts/h1-18/persistence.ts`):**

| Process | Result |
|---|---|
| 1 — `record()` | entry created, id `e37c352a-…`, `entriesBefore: 3 → entriesAfter: 4`, `readBackInSameProcess: true` |
| 2 — fresh `node`, same working directory | `totalEntries: 3`, `explicitEntries: 0`, `recoveredFromPreviousProcess: 0` |
| provider health (both) | `local`: *"Local persistence is in memory only for this session; no durable storage is available."* · `supabase`: `unconfigured` |
| runtime facts | `hasWindow: false`, `hasLocalStorage: false`, `hasIndexedDB: false` |

**Verdict:** a discovery recorded in one process is **gone** in the next. Persistence is architecturally present
and operationally absent in the CLI/server runtime, and her own provider says so. This is the same class of
failure H1.17 could not have noticed, because it never recorded anything.

---

## 4. What is missing, in architecture terms

1. **No objective derivation.** Nothing turns her journal, capability gaps or diagnostics into an objective.
   Every engineering act needs an operator or a harness. (§1.2)
2. **No durable store in the non-browser runtime.** `KvStore` needs `window`; the fallback is an in-process
   `Map` that reports `durable: false`. A file-backed provider registered in `defaultProviders.ts` would make the
   journal, the improvement queue and the memory real across restarts. (§3)
3. **No investigation loop as a product capability.** The workflow's pipeline is selection → plan → edit → check
   → revise. It has no free-form inspection, no orientation step, no repetition detection, and no way to write
   down what it learned. The harness in `scripts/h1-18/investigate.ts` demonstrates the shape that is missing.
4. **No capability floor on the reasoning model.** `qwen2.5-coder:3b` answered single-turn prose questions
   acceptably and failed at multi-turn tool agency (4 runs, 0 notes). A minimum tool-use competence gate is
   required before autonomy is declared, not after.

The remediation plan is in `H1-18-FINAL-REPORT.md` §7.
