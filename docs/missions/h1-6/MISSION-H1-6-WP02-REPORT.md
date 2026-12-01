# MISSION H1.6 — WP02: AUTONOMOUS ENGINEERING COGNITION

Date: 2026-11-30
Branch: `mission/h1-6-autonomous-self-development`
Base: `9fe83ceece01793cd2622560582f38df57793cbf` (H1.5.1 head)
Delivery commit: the commit containing this record; shown by `git log -1`.
Work package: WP02 only. WP03 (the implementation of the selected improvement) is deliberately **not** started.

---

## 1. Verdict

| Proof requirement | Result | Evidence |
| --- | --- | --- |
| Inspected actual repository code | **PASS** — 1,296 source files, 387 test files, 18.8 MB, 383,236 lines read in one process | `engineering-cognition.json` → `run.inspection.repository` |
| Discovered weaknesses not supplied by the operator | **PASS** — 57 findings produced by five detectors; the operator named none of them, and one whole class was *ruled out* by the code | `run.selection`, `census`, `ruledOut` |
| Distinguished verified defects from speculation | **PASS** — 23 verified, 19 observed, 15 speculative; speculation is a different class and is excluded from selection | `confidenceCounts`, `run.selection.excluded` |
| Independently prioritized an improvement | **PASS** — `persistence-bypass@src/app/scene/genesis/GenesisCore.tsx`, 71/100, chosen by a written rule from 57 candidates | `run.selection` |
| Produced a technically grounded implementation plan | **PASS** — one affected file, six exact lines, owner subsystem, four risks, dependencies, four verification steps, scope | `run.plan` |
| Identified measurable before-and-after success criteria | **PASS** — four numeric criteria, three of them a change (6→0 calls, 0→6 sites covered, detector 6→0) | `run.hypothesis.successCriteria` |
| Used her existing systems rather than parallel ones | **PASS** — `SourceAccess` (adapter), `ArchitectureMap`, `CapabilityRegistry`, `ImprovementQueue`, `EngineeringMemory`, `DevelopmentJournal`, `AutonomyGate` | `run.persistence`, source imports |
| Findings survive in memory and journal | **PASS** — proposal `68a7fd49…`, journal entry `bb467b6b…`, memory entry `0972a387…`, journal entry re-read from the runtime store file by a second PID | `persistenceProof`, `engineering-cognition-verify.json` |
| Evidence is content-driven, not hardcoded | **PASS** — two defects injected into an in-memory copy of a real file were detected at lines 288 and 289, and the two class findings appeared (+1 each) | `sensitivity` |
| Reproducible | **PASS** — same tree digest (`44211dc25a1b7040`), same 57 ranked ids, same selection from a second process | `reproducibility`, `engineering-cognition-verify.json` |

**Scope statement.** This work package proves that LÉLU can inspect herself, measure weaknesses from her own bytes, rank and choose one, and write a verifiable plan. It does **not** implement the change, does not run the full test suite, and does not re-verify her UI in a browser. §11 states what remains unproven.

---

## 2. What was built

Three modules, one adapter, one evidence harness, one test suite — all inside the existing self-development subsystem. No new package dependency.

| Path | Role |
| --- | --- |
| `src/core/selfdev/RepositoryAnalyzers.ts` | Five detectors over real source. Masking keeps offsets and newlines, so every reported line can be re-read. Also builds the relative import graph (fan-in, transitive importers) and hashes function bodies for duplication. |
| `src/core/selfdev/AutonomousEngineeringCognition.ts` | Inspect → attribute → rank → select → hypothesise → plan → persist. Contains the scoring arithmetic, the selection rule, and the proposal/journal/memory writers. |
| `src/core/selfdev/EngineeringCognitionTypes.ts` | The record's vocabulary: evidence site, confidence class, score axis, finding, hypothesis, plan, run. No service imports, so tests and the headless harness use it directly. |
| `src/core/selfdev/SourceAccessRepository.ts` | Adapter from the existing `SourceAccess` door to the cognition's ports. Live runtime walking first, build-time snapshot second, origin reported. |
| `scripts/h1-6/run-cognition.ts` | Two-process evidence (cognition + verify), the sensitivity probe, determinism pass, JSON evidence writer. |
| `scripts/h1-6/run-verification.sh` | Runs both phases, records exit codes and wall time. |
| `tests/h1-6-autonomous-engineering-cognition.test.ts` | 14 tests: detector rules, removal reactivity, ranking bounds/monotonicity, selection rule, real-tree invariants, hypothesis/plan completeness, persistence. |

### 2.1 Integration points (existing systems, not duplicates)

- **Repository access** — `SourceAccess` is the only door; the adapter adds a flat listing and a runtime probe, nothing else.
- **Architecture** — `ArchitectureMap` supplies the subsystem that owns the affected file, its declared capabilities and its dependents. `staleDeclaredPaths()` is used to check the map against the tree (0 stale paths in this run).
- **Capabilities** — `CapabilityRegistry` supplies the capability count and the owner's capability ids.
- **Work** — the selected finding becomes one `ImprovementQueue` proposal at `Proposed`, carrying `origin.kind = "engineering-cognition"` with the finding id, run id and tree digest. Approval and development keep the existing autonomy gates; nothing auto-executes.
- **Memory** — `EngineeringMemory` records the finding and its ranking as an `architecture` entry, retrievable by topic.
- **Journal** — `DevelopmentJournal` records the reasoning with the finding id, the affected modules and the tree digest, `verified: false` because no change was measured yet.
- **Autonomy** — proposing is checked against `AutonomyGate.can(1)`; the run reports a refusal instead of bypassing it.

`ImprovementQueue`'s `origin` field became a union (`ProposalOrigin`) so an engineering-cognition proposal is traceable without overloading the self-study fields. `SelfStudyEngine` narrows through `isSelfStudyOrigin()` — no behaviour change.

---

## 3. What she inspected

Recorded in `run.inspection`:

| Dimension | Measured |
| --- | --- |
| Source | 1,296 `.ts`/`.tsx` files, 383,236 lines, 18,837,616 bytes, 56.9% under `src/core` |
| Tests | 387 test files; 612 source modules imported directly by a test |
| Architecture | 13 subsystems, 77 declared files, 0 stale declared paths, 26 known capabilities |
| Dependencies | 43 runtime + 14 development declared in `package.json` (read, not assumed) |
| Runtime behaviour | `npx tsc -b --force` → exit 0 in 29,348 ms, through the runtime port |
| Performance of the inspection | 2,322 ms for the whole scan, 558 files/second |

Origin: `REPOSITORY FILESYSTEM — the working tree on this machine, read directly (headless run, no browser).`

---

## 4. Detectors and what their evidence supports

| Kind | Rule (exact) | Confidence |
| --- | --- | --- |
| `silent-failure` | a `catch` body containing **no statement and no comment** | verified |
| `persistence-bypass` | a literal `localStorage`/`sessionStorage` call outside `src/core/storage/KvStore.ts` and `src/core/persistence/` | verified |
| `untested-module` | a `src/core` module with direct fan-in ≥ 4, at least one failure/persistence marker, and no import from any test file | observed |
| `duplicated-helper` | identical normalised function body (≥ 140 normalised chars, ≥ 6 lines) in ≥ 2 files | verified |
| `structural-hotspot` | ≥ 1,200 lines and ≥ 60 conditional branches | **speculative** |

### 4.1 The class that was ruled out

This is the strongest evidence that the findings are not generated:

- The scanner found **387** catch blocks whose body contains no statement.
- **387 of 387** carry a comment — a documented decision on record.
- **0** contain no comment and no statement.

So the `silent-failure` class produced **zero** findings on this tree, and the record says why (`ruledOut[0]`). A run that had been written to produce a headline would have reported "387 silent failures". The alternative rule (judging whether each comment's wording is a "good enough" reason) was rejected: a phrase heuristic must not decide whether a defect exists. Documentation is objective; the detector requires it.

The class still works: the sensitivity probe appended `} catch {}` to a real file in memory and the detector produced `silent-failure@src/core/selfdev/DevelopmentJournal.ts` at line 288.

### 4.2 Census

| Detector | Matched | Produced findings |
| --- | --- | --- |
| silent catch (documented) | 387 | 0 |
| direct storage calls outside the owner | 41 | 15 (one per module) |
| duplicate helper bodies | 8 groups | 8 |
| high-fan-in untested core modules | 19 | 19 |
| structural hotspots | 15 | 15 |

Total: **57 findings** — 23 verified, 19 observed, 15 speculative.

---

## 5. Findings and ranking (top 10)

Scores are out of 100 across severity (30), impact (30), feasibility (25) and dependencies (15). Every axis carries its measured inputs in the record.

| # | Finding | Score | Sites | Class | Confidence |
| --- | --- | --- | --- | --- | --- |
| 1 | `persistence-bypass@src/app/scene/genesis/GenesisCore.tsx` | **71** | 6 | persistence | verified |
| 2 | `persistence-bypass@src/og/components/universe/ChatPanel.tsx` | 65 | 6 | persistence | verified |
| 3 | `persistence-bypass@src/app/scene/genesis/chat/thread/ThreadStage.tsx` | 63 | 5 | persistence | verified |
| 4 | `persistence-bypass@src/core/voice/VoiceEngine.ts` | 62 | 3 | persistence | verified |
| 5 | `persistence-bypass@src/og/components/core/WindowManager.tsx` | 60 | 2 | persistence | verified |
| 6 | `persistence-bypass@src/og/components/core/panels/VoicePanel.tsx` | 60 | 3 | persistence | verified |
| 7 | `persistence-bypass@src/core/interface/WorkspaceSteward.ts` | 59 | 1 | persistence | verified |
| 8 | `persistence-bypass@src/app/scene/genesis/chat/stage/EnvironmentStages.tsx` | 59 | 2 | persistence | verified |
| 9 | `persistence-bypass@src/app/scene/genesis/chat/universe/UniverseChatWindow.tsx` | 59 | 2 | persistence | verified |
| 10 | `persistence-bypass@src/app/scene/genesis/GenesisBrowserPanel.tsx` | 59 | 2 | persistence | verified |

The selected finding's arithmetic, verbatim:

| Axis | Value | Measured inputs | Reason |
| --- | --- | --- | --- |
| severity | 23/30 | kindWeight 0.9, maxSitesPerModule 6, maxFanIn 72 | 6 sites in one module; 72 modules import it directly, 613 reach it transitively |
| impact | 12/30 | sites 6, modules 1, maxFanIn 72 | 6 measured sites; site count is weighted above fan-in |
| feasibility | 21/25 | sites 6, largestModuleLines 2,668, owner exists | 6 sites; a 2,668-line module; the persistence owner already exists |
| dependencies | 15/15 | distinctFamilies 1, owner exists | reuses `KvStore`/`MediatedStore`; no new dependency |

Runner-up, for comparison: `ChatPanel.tsx` 65 (severity 20, impact 5, feasibility 25, dependencies 15). GenesisCore wins on **severity** because 72 modules import it directly versus the runner-up's much smaller fan-in; it loses 4 feasibility points for a 2,668-line module.

Reach (transitive importers) is recorded but **not scored**: at this tree's density almost every core module reaches almost everything (613 for both candidates), so scoring it saturated the axis and ranked by cheapest work. That decision and its reason are written into the code and into each finding's axes.

### 5.1 Selection rule (as executed)

> Exclude speculative findings while a measured defect exists; exclude feasibility < 8/25; take the highest total; break ties by fewest sites, then by id.

57 considered; 15 structural findings excluded as speculation; 41 competitors recorded with their totals (22 inline, the rest counted). No human chose the outcome.

---

## 6. The selected weakness, grounded in the code

`src/app/scene/genesis/GenesisCore.tsx` lines 871–928 contain a **second persistence implementation** inside the UI shell:

```ts
const WORKSPACE_KEY = "lelu.workspace";
// ...
const v = window.localStorage.getItem(WORKSPACE_KEY);   // 887
// ...
const v = window.sessionStorage.getItem(WORKSPACE_KEY); // 893
// ...
if (window.name === `lelu:${WORKSPACE_KEY}:genesisv2`)  // 899
// ...
window.localStorage.removeItem(WORKSPACE_KEY);          // 910
window.localStorage.setItem(WORKSPACE_KEY, workspace);  // 912
window.sessionStorage.removeItem(WORKSPACE_KEY);        // 919
window.sessionStorage.setItem(WORKSPACE_KEY, workspace); // 921
window.name = workspace === null ? "" : …               // 927
```

Six of those are the literal storage calls the finding counts; the `window.name` write is the third backend. This is not a style observation:

1. **It bypasses the owner.** `KvStore` is the module that knows the key prefix, every backend, quota/exception handling, write acknowledgement and the storage partition. A direct call has none of that context and cannot report a failed write.
2. **It contradicts a decision already made elsewhere.** `KvStore` deliberately stopped *writing* `window.name` (it measured 7.9 ms on a 422 KB payload, is readable across origins, holds one key, and is not durable); GenesisCore still writes it on every layout change.
3. **It is not covered by sync or partition scoping.** The value cannot participate in the cloud-sync path or the origin scoping the persistence layer implements; the same logical setting can be durable in one place and lost in another.
4. **It duplicates failure handling three times.** Each backend is separately `try/caught`; a failed write is invisible, and read precedence (`localStorage` → `sessionStorage` → `window.name`) exists only in this file.

The 41 direct calls across 15 modules show this is a pattern, not one slip; GenesisCore is the highest-severity instance because 72 modules import it directly.

---

## 7. Hypothesis

> 6 direct browser-storage call(s) in `src/app/scene/genesis/GenesisCore.tsx` (3 via localStorage and 3 via sessionStorage) address key `WORKSPACE_KEY` outside `src/core/storage/KvStore.ts` (with `src/core/persistence/MediatedStore.ts`). Those calls bypass the key namespace, quota and exception handling, origin scoping and cloud sync the owning layer implements, so the same logical setting can be durable in one place and silently lost in another.

**Mechanism.** The owning layer is the only code that knows every backend, the prefix, the write acknowledgement and the failure reporting. A direct call has none of that context and cannot report that a write failed.

**Proposed solution.** Replace each direct call with the owning layer's read/write/remove, keeping `WORKSPACE_KEY` exactly as written so stored values are still read, and preserve the existing backend precedence (localStorage first, sessionStorage as the in-tab fallback). Where a value is deliberately session-only, say so explicitly at the call site.

**Expected outcome.** All storage in `GenesisCore.tsx` goes through one authority, so quota failure, private-mode blocking and partitioning are reported instead of disappearing.

### 7.1 Measurable before/after

| Criterion | Before | After | How it is measured |
| --- | --- | --- | --- |
| direct storage calls outside the persistence owner | **6** | **0** | re-run the detector over the file |
| call sites exercised by a migration test | **0** | **6** | new test forces the read/write/remove path and asserts the value survives |
| workspace typecheck exit code | 0 | 0 | `npx tsc -b --force` (a guard, not a change) |
| detector count for this finding | **6** | **0** | `npx tsx scripts/h1-6/run-cognition.ts` |

**Falsification.** If a migrated key reads back a different value after reload — or loses its value where it was previously kept — the migration changed behaviour and the hypothesis is wrong for that key.

---

## 8. Implementation plan (for WP03 — not executed here)

**Affected file:** `src/app/scene/genesis/GenesisCore.tsx` — 6 sites at lines 887, 893, 910, 912, 919, 921.

**Owner:** `ui` (Frontend & interface), curated by the architecture map; capability `ui`/`navigation`/`chat-ui`; dependent: Visual environment.

**Existing systems to reuse:** `src/core/storage/KvStore.ts`, `src/core/persistence/MediatedStore.ts`.

**Risks (as generated and grounded):**

| Risk | Severity | Evidence |
| --- | --- | --- |
| Moving a key changes where the value lives unless the exact key is preserved | high | the owner prefixes keys; the migration must keep existing values readable |
| The same key is written through two backends today, so collapsing them into one authority changes which value wins after reload | high | 3 localStorage + 3 sessionStorage calls, same key expression |
| A 2,668-line module concentrates many responsibilities, so a mechanical edit is harder to review than its size suggests | medium | measured file length |
| Verification is typecheck + targeted tests, not a full runtime replay | low | the typecheck probe ran; no browser was available |

**Dependencies:** `KvStore`, `MediatedStore`, capabilities `ui`/`navigation`/`chat-ui`, **no new package dependency**.

**Verification:**

1. `npx tsc -b --force` → exit 0, no new diagnostics.
2. `tsx … --test tests/h1-6-autonomous-engineering-cognition.test.ts` → the cognition suite passes.
3. `npx tsx scripts/h1-6/run-cognition.ts` → this finding's primary metric reaches 0.
4. `npx tsx scripts/h1-6/run-cognition.ts --verify` → tree digest and selection reproduce.

**Out of scope:** dependency upgrade, new service, changes to the owner's key namespace beyond the migrated sites, background scheduling.

**Acceptance for WP03:** all four criteria above; plus a test that proves the stored value still wins after reload when both legacy backends disagree, and an explicit statement of the chosen precedence. The legacy `window.name` value must remain readable once (migration), not silently dropped.

---

## 9. What is verified, observed, and speculative

| Class | Count | Meaning in this record |
| --- | --- | --- |
| verified | 23 | mechanically reproduced from the bytes: a literal call outside the owner, an identical body, an undocumented silent catch |
| observed | 19 | a real measurement whose consequence is not proven: fan-in and test coverage, no test imports |
| speculative | 15 | structural inference from size and branches; **never selected** while a measured defect exists |

The record's own limitations are part of the honesty: `confidenceReason` on every finding says what its evidence supports.

---

## 10. Provenance, reproducibility and persistence

- **Run:** `cognition-mx3x9lo7-dhfo8`, base commit `9fe83cee…`, tree digest `44211dc25a1b7040`, generated 2026-11-30T23:48Z, PID recorded in the evidence.
- **Operator input:** `findingsProvided: 0` — the operator supplied the mission and its constraints only.
- **Sensitivity:** defects injected in memory into `src/core/selfdev/DevelopmentJournal.ts` were found at the exact lines (288 silent, 289 storage), and both class counts rose by exactly 1.
- **Determinism:** second process, same digest, same 57 ranked ids, same selection, same totals.
- **Persistence:** proposal `68a7fd49-498c-4cca-86d9-da3f72f626ed` (status `Proposed`, origin `engineering-cognition`), journal `bb467b6b-3241-4160-879f-4f766ebbffd8`, memory `0972a387-6bbf-41e2-928e-faa77c015878`. The journal entry was re-read from `docs/missions/h1-6/evidence/runtime-store.json` by the verifier process (7 entries in the store).
- **Independent verifier:** `engineering-cognition-verify.json` — 8/8 checks pass, exit 0.

---

## 11. Limitations — stated, not hidden

1. **Headless origin.** The run read the working tree through a filesystem port, not the browser `SourceAccess` runtime. The adapter exists and reports origin honestly, but it was not exercised in a browser in this work package.
2. **Typecheck only.** The 387-file suite was **not** run for this change; only the new 14-test suite. "No regression" is not claimed.
3. **Digest, not proof of immutability.** The tree digest is a 64-bit FNV-style hash for cheap comparison; the verifier re-reads the tree rather than trusting it.
4. **Syntactic detectors.** They miss constructs their masking cannot see (e.g. code inside template-literal expressions) and under-report rather than invent. A zero count for a class is a statement about the rule, not about the absence of the risk.
5. **Silent catches are documented, not recorded.** 387 bodies explain themselves in comments and none records the failure anywhere observable. That class produced no defect under this rule; whether "commented tolerance" is good enough is a separate engineering judgement, not smuggled into the finding set.
6. **Stage 1 selection.** The proposal waits at `Proposed`; H1.5 governance (approval, autonomy gate) is untouched. This is intentional.
7. **Evidence size.** The 30 highest-ranked findings carry their sites inline (the whole ranked list is one re-run away); `run.findings` in the evidence is that head, `findingIndex` is complete.

---

## 12. Hand-off to WP03

**Selected improvement:** `persistence-bypass@src/app/scene/genesis/GenesisCore.tsx` — route the workspace-layout persistence through the existing persistence owner.

WP03 should:

1. Read `KvStore`/`MediatedStore` and decide which authority the layout value belongs to (the plan names both because the owner is theirs, not the plan's).
2. Replace the six direct calls; keep `lelu.workspace` readable, including the existing `window.name` legacy value (read once, migrated, never dropped).
3. State and test the precedence: today `localStorage` wins, `sessionStorage` is the in-tab fallback, `window.name` is last. Collapsing to one store is a behaviour change and must be justified and tested.
4. Add the migration test (6 sites), run the four verification steps, then re-run the cognition and confirm the finding's primary metric is 0.
5. Write her journal entry and update the playbook.

Do not widen the scope to the other 40 direct calls in this work package; they are ranked and recorded, and each is one module's worth of work.

---

## 13. Reproduce

```bash
bash scripts/h1-6/run-verification.sh
npx tsc -b --force
./node_modules/.bin/tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs \
  --test tests/h1-6-autonomous-engineering-cognition.test.ts
```

Evidence: `docs/missions/h1-6/evidence/engineering-cognition.json`, `…-verify.json`, `runtime-store.json`, `verification-run.log`, `verification-runs.tsv`.

---

## 14. WP03 outcome (2026-11-30)

The improvement selected in §5 was implemented. Its proposal (`68a7fd49-498c-4cca-86d9-da3f72f626ed`) now carries an `implementation` record and the status `Integrated` in the H1.6 runtime store; the six direct storage calls in `GenesisCore.tsx` are 0, the repository-wide count fell 41 → 35, and the detector no longer produces this finding. The hypothesis's four criteria were all met; one behaviour changed deliberately (no `window.name` write when both storages are blocked) and is documented in the WP03 report. The plan's second owner (`MediatedStore`) was rejected after reading it, with the evidence recorded in `wp03-implementation.json`.

Full record: `docs/missions/h1-6/MISSION-H1-6-WP03-REPORT.md`.
