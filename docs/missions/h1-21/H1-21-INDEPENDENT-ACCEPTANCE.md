# H1.21 — Independent Engineering Ownership: operational report

Branch `freebuff/54030455d45ef9f3b92fef34` (started from `mission/h1-20-operational-autonomy` @ `378830a1`).
Everything below is checkable in the tree and in `docs/missions/h1-21/evidence/`.

## 0. What this mission changed in her, and what it did not

| | Status |
|---|---|
| She selects her own objectives from measured evidence | **yes** (c1, c2 — `evidence/c1/discovery.json`, `evidence/c2/discovery.json`) |
| She decomposes her own work into executable steps | **yes** (c1 3 steps, c2 4 steps, each validated with target + verification + acceptance) |
| She writes the code | **yes** — every applied change in c1 came from her workflow; I wrote none of it |
| She diagnoses her own failures | **yes** — 8 diagnoses, each naming a real cause; see §5 |
| She learns and the learning changes the next choice | **yes** — enforced by a validator, not asserted (§6) |
| One improvement fully completed end-to-end by her | **partial** — the utility + one consumer + tests landed; two consumers did not |
| 24/7 autonomy | **no** — every process was operator-invoked. No daemon exists and none is claimed |

## 1. Provenance of every objective

**c0 — directed, disclosed as directed.** `docs/missions/h1-21/directive-c0.txt`, source recorded in
`evidence/c0/discovery.json` as `"H1.21 section 1 (mission-assigned)"` and in the cycle state as
`mode: "directed"`. No discovery reasoning was performed for it. Target files were resolved mechanically
(`git grep -l` for the symbol the directive names), not chosen by me.

**c1 — independent.** From `evidence/c1/evidence.json` (46 measured signals) she produced three candidates
with her own scores (weights `impact 4.5 / urgency 3.0 / feasibility 2.5`, minus 4 per dependency — arithmetic
over *her* numbers, recomputable from the candidate alone):

| score | candidate | outcome |
|---|---|---|
| 69 | Inconsistent TODO/FIXME detection logic | **selected** (rank 1) |
| 64 | Empty catch blocks swallowing errors | rejected: "fixing all 200 instances is not feasible in one small change" |
| 57 | Unverified journal entries | rejected: "a process defect rather than a code defect … less impactful than fixing a code inconsistency" |

**c2 — independent.** Same probe, 48 signals:

| score | candidate | outcome |
|---|---|---|
| 80 | Inconsistent TODO/FIXME detection logic | **selected** (rank 1) |
| 80 | Empty catch blocks swallowing errors | rejected: "a large task … less feasible in one small change" |
| 70 | Unverified journal entries | rejected: "more of a process issue than a code defect" |

Her selection reason for c2, verbatim: *"The lesson from c1 (d1bb53bc…) emphasized that consolidating logic
into a shared utility is insufficient if the consuming modules are not updated. This influenced my decision
to ensure that all relevant modules (`plugins/labEngine.ts`, `src/core/cognition/StudyAgentRouter.ts`, and
`src/core/engineering/SandboxFS.ts`) are updated…"* — note the third module: she found a consumer she had
not seen in c1.

## 2. Implementation and mutation evidence

### 2.1 The defect H1.21 §1 named, fixed by her

`src/core/selfdev/DevelopmentJournal.ts` (run `internal-mxaxpsj4-5ulfa7`, patch in
`evidence/c0/run-step1-a1.patch`):

```diff
+  private writeAttempted = false;
   private persist(): boolean {
+    this.writeAttempted = true;
-      durable = serving?.durable === true && this.lastPersist.ok;
+      durable = serving?.durable === true && (this.writeAttempted ? this.lastPersist.ok : true);
```

Verification, in the real tree, by byte comparison with the copy that passed the checks
(`evidence/c0/verify-step1-a1.json`): both files `realHash == copyHash`, `tsc` app + node exit 0.

Behavioural check in fresh processes (run by me as advisor; the script was a throwaway in `/tmp`, not committed):

```
{"phase":"before-any-write","durability":{"providerId":"runtime-file","mediated":true,"durable":true,
 "lastWrite":{"ok":false,"at":0,"detail":"No write has been attempted in this process."}}}
{"phase":"after-accepted-write","durability":{"providerId":"runtime-file","durable":true,
 "lastWrite":{"ok":true,"at":1796508977360,...}}}
# second, independent process:
{"phase":"second-process","durability":{"providerId":"runtime-file","durable":true},
 "entries":["fresh-process check"]}
```

So the three states the directive asked for are distinguished: no write attempted → provider decides;
write accepted → provider decides; write refused → `false` (that third branch is covered by the existing
`tests/engineering-memory-persistence-failure.test.ts`, not by a new test — see §7).

### 2.2 The improvement she discovered herself

`src/core/utils/technicalDebt.ts` — created by her (`evidence/c1/run-step1-a1.patch`): one pattern
(`/\b(TODO|FIXME|XXX|HACK|not implemented|placeholder)\b/gi`) and `countTechnicalDebtMarkers` /
`findTechnicalDebtLines`, with the `lastIndex` reset the global regex needs.

`src/core/cognition/SelfStudy.ts` — migrated to it (`evidence/c1/run-step2-a1.patch`), with her own test
`tests/selfStudyTechnicalDebt.test.ts`, which **passes 5/5 in the real tree**:

```
ℹ tests 5  ℹ pass 5  ℹ fail 0
```

Verified applied (`evidence/c1/verify-step2-a1.json`): `SelfStudy.ts` and her test both byte-identical to
the verified copy, declared target changed, `tsc` app + node exit 0.

### 2.3 What she did not finish

`plugins/labEngine.ts`, `src/core/cognition/StudyAgentRouter.ts`, `src/core/engineering/SandboxFS.ts` still
hold their own regexes. Three separate runs targeted them; each failed its typecheck with the same shape —
the usage replaced, the import not added — and each time her diagnosis named that correctly. The declared
target check (`verify-step3-*.json`) records the shortfall rather than a green tick.

## 3. Test and build results

- `tsc -p tsconfig.app.json --noEmit` → exit 0; `tsc -p tsconfig.node.json --noEmit` → exit 0.
- Targeted suites, 77/77 passing:
  `h1-21-independent-cycle` (11), `engineering-workflow-recovery`, `engineering-apply`, `engineering-workspace`,
  `engineering-chain`, `selfStudyTechnicalDebt` (hers), `development-journal` (hers), `h1-19-mission-checkpoint`,
  `h1-19-objective-cycle`, `h1-19-persistent-memory`, `persistence-provider`, `selfdev-observations-health`,
  `selfdev-reconcile`.
- Her c0 test file `tests/development-journal.test.ts` passes; it tests the flag, **not** the three-state
  durability behaviour, because the test she designed for that did not land.
- ~390 of 402 test files were not run. This is a limitation, not a claim of full-suite health.

## 4. The pathway defects that had to be fixed (and why they were mine to fix)

Her failures were diagnosed from her recorded replies. Six of them were not her capability but the pathway:

1. **A 429 with an input-token budget was treated as an outage.** `isContextOverflow` only matched 413, so an
   ITPM refusal (`Used 3951, Requested 6470`) blocked the run instead of shrinking the request. 429/ITPM now
   routes into the same shrink-and-retry path.
2. **A procedure-shaped objective produced a narrated tool call.** Objectives saying "read the file, then
   append a test, save it" yielded `no-edits` in under five seconds, twice. `IMPLEMENTATION_SYSTEM` now states
   that there are no tools, that the caller reads and applies.
3. **An invented import path is not a design failure, it is missing information.** New "MODULES THE OBJECTIVE
   NAMES" block resolves identifier tokens against the copy's real exports and prints the exact specifier from
   the file being written.
4. **The persistence stack's real import surface is now in the prompt** (5 modules, their exports, the
   specifier from the target). Three consecutive invented paths (`runtimeFileProvider`, `persistence`,
   `selfdev/persistence/MediatedStore`) preceded it.
5. **A line range that cuts through a block comment is refused with the comment's span.** This had corrupted
   `labEngine.ts` three times in a row, each time with the same cause.
6. **The context window is sized to fit instead of cut afterwards**, an objective that says "line 273" anchors
   the window there, and the top of the file (imports) accompanies the anchored region. Before this, the
   window was elided in the middle — exactly where the anchor was — and the model reported it could not see
   the lines it was told to change.

Each fix has a measured failure behind it in `docs/missions/h1-21/evidence/*/run-*.json`.

## 5. Her diagnoses (verbatim, from `evidence/*/diagnosis-*.json`)

| label | her cause | decision |
|---|---|---|
| c0/step2-a1 | "the test file was truncated … the mocks did not correctly simulate the `writeAttempted` state" | retry |
| c0/step2-a2 | "the test file imports `persistenceProviderHealth` from `../src/core/model/ProviderHealth` … these modules do not exist" (wrong — corrected in §6 note 1) | retry |
| c0/step3-a2 | "hallucinated import path (`src/core/persistence/persistence`) that does not exist" | retry |
| c1/step3-a1 | "`countTechnicalDebtMarkers` returns a `number` … downstream expects an array to call `.length`" (true, and her corrected objective fixed it) | retry → next run green |
| c2/step2-a1 | "lines 1-10 included the opening of a JSDoc comment block … invalid syntax" (true) | retry |
| c2/step3-a3 | "the provided context window (lines 155-204) did not include the target line 273 … the agent hallucinated a workaround by creating a new test file" (true, and it is what motivated pathway fix 6) | retry |

## 6. Advisor interventions (every one recorded with its reason)

| # | where | reason |
|---|---|---|
| 1 | `docs/missions/h1-21/advisor-note-01.md` | her diagnosis blamed a missing module; the real cause was the provider registry. Explained `persistenceProviderHealth`, why a bare test process holds only the non-durable local provider, and named the in-repo test that installs a durable one. No test code supplied. |
| 2 | `advisor-note-02.md` | **disagreement**: her replanned step said `durable` should ignore `lastPersist.ok`, which would report durability after a refused write. Challenged against the directive; her decision, not mine. |
| 3 | `advisor-note-03.md` | `mock.method` cannot patch an ESM module namespace; quoted the verbatim in-repo durability test pattern. |
| 4 | `advisor-note-04.md` | a step objective cannot be "read the file": the pathway has no read step. Stated as a platform fact. |
| 5–7 | `mark` records in the cycle states | steps whose declared change was already in the tree and verified were marked abandoned with that reason instead of being re-executed (c0 ×2, c1 ×1, c2 ×1). |
| 8 | `--reset-attempts` records | attempts that failed on a *pathway* defect or a provider refusal were not charged to her. |

I did not write any code that she applies, choose any objective, or decompose any objective. The four notes
explain infrastructure and correct wrong assumptions; the marks and resets record decisions about *whether to
run*, not what to build.

## 7. Process recovery and continuity

A real interruption: her c2 step 3 was started, then the process was killed 50 seconds in (`SIGTERM` to the
runner and its children; log empty). A **separate** process then read the durable state
(`evidence/c2/status.json`):

```
checkpoint 5bfc11e3 status=active stage=execute revision=6
lastCompletedAction: "Implementing step 3: Update StudyAgentRouter.ts to use shared utility"
resume: { resumable: false, nextStage: "execute", requiresAuthorization: true,
          refusal: "The next stage is \"execute\", which changes the real repository.
                    A checkpoint is not an authorization: this needs a live approval before it may run." }
steps: 1:abandoned 2:pending 3:pending 4:pending
```

The fresh process knew where she stopped, what she had already done, and that it could not continue a
privileged stage on its own authority. The operator-authorized `step` command then continued the same step.
Memory is durable: `runtime-file` at `.lelu-runtime/h1-21/runtime-store.json`, `durability().durable === true`
before the first write (her fix) and in every later process.

## 8. Learning that reached a decision

Lessons are written by her `reflect` step from the measured cycle, not from optimism:

- c0 `c4c644fe…` — "conflated implementing the fix with verifying the fix … verify the current state of the
  target files" (verified: false)
- c1 `d1bb53bc…` — "consolidating logic into a shared utility is insufficient if the consuming modules are not
  actually updated … the 'verified copy' status masked the fact that the target files were not modified"
  (verified: false)
- c2 `7d61259b…` — "the plan assumed a greenfield creation of a shared utility, but the codebase already
  contained the artifact … always run a file existence check before planning a creation"
  (verified: false)

The link is enforced, not asserted: `parseDiscovery` refuses a discovery that cites no lesson when the journal
holds one, and refuses an id that is not in the journal (`tests/h1-21-independent-cycle.test.ts`, 11 tests).
c2's selection cites `d1bb53bc…` and its candidate list changed as a result.

## 9. Acceptance scorecard (H1.21 §7)

| requirement | verdict | evidence |
|---|---|---|
| One independently discovered and completed engineering improvement | **partial** | discovered and begun by her (c1: shared utility + `SelfStudy.ts` + her 5/5 test, verified in the real tree); the full consolidation she scoped (3 consumers) is not complete |
| One independently decomposed multi-step objective | **met** | c1 (3 steps), c2 (4 steps), each with target, verification and acceptance; refusals recorded when a step was not executable |
| One self-diagnosed and corrected implementation failure | **met, with a caveat** | c1 step 3: she diagnosed a `number`-vs-array mismatch, rewrote her objective, and the next run passed its checks — but it applied a test file rather than her declared target, which the target check now records as `failed` |
| One durable learning record influencing a later decision | **met** | c2 cites `d1bb53bc…`; the citation is validated against the journal and the candidate set changed (she added the two untouched consumers and found `SandboxFS.ts`) |
| One successful interruption and recovery | **met** | §7: killed mid-step, fresh process reconstructed the checkpoint and refused the privileged stage, then continued under live authorization |
| Two successive self-selected cycles without Freebuff supplying objectives or implementation | **met for objectives and code** | c1 and c2 both selected, ranked, planned and edited by her; no applied line in either cycle was written by me |

## 10. Remaining limitations

1. **Her regression test for the journal fix did not land.** Eight attempts (two runs, two replans, four
   advisor notes). The fix itself is in the tree and behaviourally verified; the test she designed is not.
   The behavioural check in §2.1 is mine, and is labelled as mine.
2. **Two of three consumers remain inconsistent.** `labEngine.ts`, `StudyAgentRouter.ts` (and `SandboxFS.ts`,
   which she found in c2) still hold their own regexes. Her c2 diagnosis of the last attempt is correct and
   the work is queued, not done.
3. **The loop is throttle-bound on a free tier.** Groq's 7,000 input-tokens-per-minute window forces a full
   cycle (~10 model calls) to be spaced across minutes; several attempts were lost to 429s before the
   shrink-and-retry repair existed.
4. **No persistent execution mechanism.** Each stage is a process the operator starts. There is no daemon, no
   scheduler and no claim of 24/7 operation.
5. **Cycle state shape.** `replan` replaces a cycle's steps, so an earlier step's label survives only in the
   evidence trail (this is why c0's state shows a step marked `abandoned` whose `applied` files are real).
6. **~390 test files not run.** Only the targeted set in §3 was executed.
7. **Not committed.** The mission did not ask for a commit; the work sits in the worktree with its evidence.

## 11. Where the evidence is

```
docs/missions/h1-21/
  directive-c0.txt              the mission-assigned objective, with its source label
  advisor-note-0{1..4}.md       every intervention and its reason
  evidence/c0|c1|c2/
    evidence.json               the measured probe (signals, inventory, HEAD)
    discovery.json              candidates, scores, selection, rejections, lessons used
    plan.json / replan-*.json   her decomposition (and her re-decomposition after an explanation)
    run-step*-a*.json / .patch  every model reply, every edit, every check, the diff
    diagnosis-*.json            her reading of each real failure and her decision
    apply-*.json / verify-*.json  the applier's verdict and the real-tree verification
    reflection.json / status.json  her lesson and the durable state a fresh process sees
.lelu-runtime/h1-21/
  runtime-store.json            the durable journal + checkpoints (provider `runtime-file`)
  cycles/c0|c1|c2.json          the cycle state each stage reads and writes
  runs/, workspaces/, backups/  the applier's inputs, the isolated copies, the rollback points
```
