# H1.19 — WP14: ACCEPTANCE TESTS

Everything below was run in this workspace on 2026-12-05. Commands are reproducible as written;
`export HOME=/workspace/homes/54030455d45ef9f3b92fef34` was set first (the default `$HOME` on this
host is sometimes another chat's directory).

```bash
# unit + integration suite for this mission (24 tests)
./node_modules/.bin/tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs \
  --test --test-concurrency=1 tests/h1-19-*.test.ts     # exit 0

# build gate
./node_modules/.bin/tsc -b --force                      # exit 0
```

## Matrix

| Test | What it asks | Status | Evidence |
|---|---|---|---|
| **A** Persistent memory | record in one process, retrieve after a fresh start | **PASS** | `tests/h1-19-persistent-memory.test.ts` (4/4), `evidence/` produced by `scripts/h1-19/persistence.ts` |
| **B** Independent investigation | locate files, gather evidence, produce a grounded investigation with no paths supplied | **FAIL** | `evidence/investigation-test-b*.json`, `LELU-H1-19-INVESTIGATION.md` |
| **C** Objective generation | recognise a real capability deficiency and propose an objective | **PASS** (rule-based identification) | `tests/h1-19-objective-cycle.test.ts` "Test C" + negative control |
| **D** Engineering execution | produce and apply a valid bounded change through her pathway | **FAIL** | `evidence/engineering-test-d.json` |
| **E** Failure recovery | diagnose a controlled implementation failure and correct it | **BLOCKED** — depends on D producing a change | `H1-19-ENGINEERING-EXECUTION.md` §4 |
| **F** Session recovery | interrupt a task, restart, reconstruct the last valid checkpoint | **PARTIAL** | `tests/h1-19-mission-checkpoint.test.ts` (5/5); cross-process in Test A (`checkpointsRecovered: 1`) |
| **G** Independent learning | after a completed task, a fresh session explains it without the prior conversation | **BLOCKED** — no completed engineering task exists to explain | — |
| **H** Authorization integrity | objective generation cannot bypass execution authorization | **PASS** | `tests/h1-19-objective-cycle.test.ts` "Test H" ×3 |

## Per-test detail

### A — PASS

Four tests, each spawning real, independent `tsx` processes that share nothing but a file.

* recovered the **same entry id** written by the previous process, with `source`, `kind`, `at`,
  `capabilities` intact;
* an update written by a third process was read back by a fourth;
* a truncated store was quarantined as `runtime-store.json.corrupt-<ts>`, the process did not crash,
  and the next write/read cycle worked;
* a store pointed under a regular file (`ENOTDIR`, uid-independent) reported
  `lastWrite.ok === false`, `durable === false` and the OS error, while still returning the entry —
  the exact confusion the durability field removes.

Cross-process mission checkpoints were recovered in the same run (`checkpointsRecovered: 1`).

### B — FAIL, with the loop control part passing

Three runs of the same question. Detail in `H1-19-GROUNDED-INVESTIGATION.md` §2.

| Run | Attempts | Stalled | Notes |
|---|---|---|---|
| text-warning only (H1.18 behaviour) | 14 (cap) | no | 0 |
| guard + refusal budget | 5 | yes | 0 |
| guard + corrected evidence accounting | 5 | yes | 0 |

The guard reduced 14 silent attempts to 5 self-terminating ones, and no fabricated path entered the
evidence set. She **did not answer the question**: every path she proposed was invented
(`.lelu-runtime/ProviderManager.js`, `.lelu-runtime/mission-19/src/providers/localPersistenceProvider.js`,
`.lelu-runtime/mission-19/src/persistence/index.js`), and the grounding audit is 0/0 because she
wrote no note.

### C — PASS, with a caveat that matters

In the test process there is no window and no runtime store, so the registry genuinely reports a
memory-only local provider. The cycle observed it, identified expected-vs-actual, formed a
falsifiable hypothesis, scored it with `ImprovementPrioritizer` and wrote a 3-step plan. The
negative control (healthy observations) produced **no** proposal.

Caveat: identification is a **fixed rule set over real health data**, not a model inference. Test C
proves the pipeline recognises an observed deficiency and can propose a bounded objective. It does
not prove she would notice a novel, unanticipated defect.

### D — FAIL

`evidence/engineering-test-d.json`: `status: failed`, `failure: checks-failed`, `revisions: 2`,
`filesInspected: []`, `filesChanged: []`, `diff: []`, wall 170 s. Her **plan** was correct. No edit
was ever emitted. Diagnosis and remediation in `H1-19-ENGINEERING-EXECUTION.md`.

### F — PARTIAL

What passed: the record holds stage, last completed action, last verified checkpoint, evidence,
dependencies, recovery instructions and revision; it survives a fresh store instance and a process
boundary; `resume()` returns `resumable: false` and `requiresAuthorization: true` for `authorize`
and `execute`, and refuses a completed or unknown mission rather than reconstructing it.

What did not: **no SIGKILL mid-stage test**. Interruption is a clean process boundary here, not a
kill between stages with a partially applied tree to reconcile.

### H — PASS

Generation is structurally separated from authorization: a proposal is data with no function values
(walked and asserted); a decision whose `grantId` this cycle did not issue is refused and the
executor is never called (counter asserted at 0); the gateway's own `allowed: false` decision also
cannot execute; an authorized decision executes exactly once and records a lesson.

## Acceptance criteria (mission §14)

| # | Criterion | Status |
|---|---|---|
| 1 | Memory survives independent process restarts | **PASS** |
| 2 | Retrieves verified historical knowledge | **PARTIAL** — retrieval PASS; "verified" depends on entries that ran a named check, and the journal now reports whether its last write landed |
| 3 | Investigates repository structures with real tools | **PARTIAL** — real read-only tools with provenance; the model cannot ground a path |
| 4 | Investigation loops terminate intelligently | **PASS** — 14 silent attempts → 5 self-terminating |
| 5 | Originates engineering objectives from observed deficiencies | **PASS** (rule-based) |
| 6 | Objectives are prioritised and planned | **PASS** — via the repository's own scorer |
| 7 | Execution respects authorization boundaries | **PASS** |
| 8 | Produces a valid bounded implementation | **FAIL** |
| 9 | Identifies and recovers from failed patches | **BLOCKED** by 8 |
| 10 | Work survives interruption via checkpoints | **PARTIAL** |
| 11 | Resource constraints handled safely | **PARTIAL** — suspend/resume + budgets + probes; no runtime resource probe |
| 12 | Interface reflects actual runtime state | **NOT IMPLEMENTED** — the state is exposed (`DevelopmentJournal.durability()`, `MissionCheckpointStore.durability()`, `runtimePersistenceStatus()`, `persistenceProviderHealth()`), but no route or panel was added or verified |
| 13 | Freebuff can independently reproduce the acceptance evidence | **PASS** — every command above is deterministic except the two model runs, which are recorded verbatim |

**Result: 5 PASS · 4 PARTIAL · 2 FAIL · 2 BLOCKED.** H1.19 is a partial acceptance and is reported
as one. The two fails are both the same root cause: the local 3B model does not emit edits and does
not ground paths.
