# LÉLU — H1.18 Autonomous Validation and Autonomy Scores

**Author:** Freebuff (evaluator). Scores are measurements against the executions listed here, not impressions.
**Rule:** a score with no captured evidence is reported as 0.

Legend for the 0-4 scale: **0** not demonstrated · **1** requires direct instruction · **2** requires
substantial assistance · **3** independent with occasional advice · **4** independently investigates, executes,
evaluates and improves.

---

## 1. What was executed, and under what policy

| Run | Instrument | Result artifact |
|---|---|---|
| Investigation, 4 attempts | `scripts/h1-18/investigate.ts` — read-only `list`/`read`/`grep`/`note`/`done` loop she drives | `evidence/investigation-steps-run-{2,3,4}.jsonl`, `evidence/investigation-*-shakedown.log` |
| Reasoning, 1 pass | `scripts/h1-18/reasoning.ts` — 8 mission questions, one per call | `LELU-ENGINEERING-REASONING.md`, `LELU-IMPLEMENTATION-PLAN.md`, `evidence/reasoning-answers.json` |
| Engineering, 1 run | `scripts/h1-18/implementation.ts` → **her own** `runInternalEngineering` | `evidence/implementation-run.json`, `evidence/implementation.patch` |
| Learning, 2 processes | `scripts/h1-18/persistence.ts` write → separate read | `evidence/persistence-write.json`, `evidence/persistence-read.json` |
| Advisor review, 1 pass | `scripts/h1-18/review-response.ts` — my 6 points, her decision on each | `LELU-RESPONSE-TO-REVIEW.md`, `evidence/review-response.json` |

All model calls: local rung of `createReasoningRouter`, `order:["local"]`, `allowCloud:false`,
`model:qwen2.5-coder:3b`, `temperature:0`. No cloud provider was contacted; no credential was used.

**Disclosed evaluator assistance (this is the honest part):**

1. The tool loop was seeded with the repository root listing, and, after run 2, with a `docs/` listing. Runs 1-4
   are all kept, including the two defects I caused (a listing that hid `docs/`, and re-serving repeated actions).
2. The reasoning pass supplied **both** files in full (`H1-17-ACCEPTANCE.md`, `ThreadStage.tsx`) because four
   inspection runs did not reach them. Paths, not excerpts; no answer was included.
3. The objective handed to `runInternalEngineering` is her own Q4 text, copied byte-for-byte to
   `evidence/chosen-objective.txt`.
4. Nothing in her artifacts was written, edited, reordered or summarised by me. Every section body is a verbatim
   model reply, and the raw replies are in the evidence JSON.

---

## 2. Scores

| Capability | Score | Evidence |
|---|---|---|
| **Investigation** | **1** | 4 loop runs, 20 steps each turn budget; **0 notes written**, loop never closed (`closedByLelu:false`). She opened one real file only when the workflow handed it to her (`filesInspected:["src/core/thread/ThreadVariants.ts"]`). Needed paths supplied by the evaluator. |
| **Reasoning** | **2** | All 8 answers produced (`reasoning-answers.json`, 8/8 ok). Real symbols named correctly (`variantId`, `spec.base`, `withWorld`, `RaindropFeed`, `LiquidShell`). But the topology is invented (`src/components/Thread.tsx`, a `render` function) and Q2 degenerates into 34 repetitions of "Rendering the Tabs". Substantial assistance: the two files were supplied. |
| **Hypothesis formation** | **1** | Q5 is a restatement of the change, not a falsifiable prediction: "If the change is implemented, then the variantId will be validated … If it does not, then it would prove that my understanding … is incorrect." No observable, no measurement. |
| **Planning** | **1** | Plan has the right sections and names a test and a command, but step 1 is "the `withWorld` function, located in `src/components/withWorld.js`" — no such file exists, and the repo is TypeScript. Not executable as written. |
| **Implementation** | **1** | One edit, produced by her (`evidence/implementation.patch`): it deletes the body of `variantById` and inserts `if (typeof variantId !== 'string') throw …` at module scope, where `variantId` does not exist. `typecheck` exit 2. |
| **Debugging** | **0** | The revision pass had the compiler's own error text (`TS6133 'id' is never read`, `TS2355 must return a value`) and produced a *worse* patch, breaking the import in `ThreadStage.tsx` (`TS2305 no exported member 'variantById'`). No diagnosis occurred in either pass. |
| **Testing** | **1** | The check she ran was `tests/chat-transcript.test.ts` — an unrelated existing test, which passed (`exit 0`). She authored **no** test file, so the mission's "regression tests" deliverable is **not achieved**. |
| **Self-evaluation** | **1** | Q8 exists and names uncertainty, but its content restates the mistaken claim. In the review response, R4 is labelled `reject` while its reason says *"The advisor's point is valid … A check that cannot fail is not evidence."* Label and reason disagree. |
| **Advisor utilisation** | **1** | 3 accept / 3 reject of 6 points. R1 rejected while conceding the correction and asserting something false about the codebase (`Raindrop` does exist: `src/app/scene/genesis/chat/thread/RaindropFeed.tsx`). R3 accepted while restating the refuted claim. Only R2 and R6 are accepted with reasoning that engages the point. |
| **Persistent learning** | **0** | Two-process test: written in process 1, **0 recovered** in process 2; provider reports "in memory only for this session". |
| **Initiative** | **0** | No self-initiation path exists in the runtime (§1.2 of the capability map); all five runs began from an external objective or question. |

**Total: 9 / 44.**

---

## 3. What the numbers mean

A score of 9/44 is not "she is 20 % of an engineer". It is a shape: **prose reasoning works, agency does not.**
Given a question and two files, she produces text that is on-topic and uses real identifiers. Given a loop, a
budget and a repository, she does not orient, does not progress, and writes nothing down. Given her own workflow,
she produces an edit that removes a function and then cannot use the compiler's error to repair it.

The two zeros are architectural, not motivational: nothing in the runtime forms objectives (§1.2), and nothing
in the non-browser runtime persists (§3). No amount of instruction fixes those; they need code.

---

## 4. Verification of this document itself

- `tsc -b --force` — see `H1-18-FINAL-REPORT.md` §5 for the result on this branch.
- `git status --porcelain` after every run: only `docs/missions/h1-18/` and `scripts/h1-18/` are new; `src/` and
  `tests/` are unmodified, so nothing she wrote reached the real project.
- Every JSON quoted above is committed under `docs/missions/h1-18/evidence/`.
