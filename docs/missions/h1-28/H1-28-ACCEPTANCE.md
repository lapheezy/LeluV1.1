# H1-28 — Verified-State Protection & Harness-Owned Evidence

**Verdict: FAIL.** Verified-state protection, harness-owned anchors and bounded recovery all
pass their criteria and their failure-injection tests. Criterion 4 does not: LÉLU selected a
defect herself, through the real local model, and every one of her bounded revisions failed the
harness probe, so no independently verified success exists to count. Nothing unverified was ever
promoted: the vault has no last-known-good pointer at the end of the mission.

| | |
|---|---|
| Branch | `mission/h1-20-operational-autonomy` |
| HEAD at start (full) | `ad378640d115836049a716af8fa20448ea362df7` |
| Worktree at start | clean (`git status --porcelain` empty) |
| Remote at start | `refs/heads/mission/h1-20-operational-autonomy` = `378830a143551d085e8df34943f4600c8677587a` (unchanged; nothing pushed) |
| H1.27 evidence present | `docs/missions/h1-27/H1-27-ACCEPTANCE.md`, `evidence/full-suite.log`, journal |
| Code + tests commit | `f138e59985c3bb6c03c316559837ee244cdf3f47` |
| Records commit | the commit that contains this file (report, journal, playbook, evidence) |
| Model | `qwen2.5-coder:3b` Q4_K_M (1.9 GB, CPU) — the only installed local model |
| Provider policy | `order: ["local"]`, `allowCloud: false`; no cloud rung was attempted in any run |
| Tests added | 32 (11 verified-state, 15 anchor, 6 recovery) |

## 1. Baseline verified before editing

Branch, full SHA, clean worktree and remote state were checked first and matched the mission
brief exactly; the H1.27 acceptance report, its suite log and its journal were present. No reset,
merge, cherry-pick, push or deploy was performed. Ollama was already serving the 3B model and
`node_modules` was present.

## 2. Criterion 1 — verified-state protection (PASS)

`src/core/selfdev/VerifiedState.ts` (pure rules) and `plugins/verifiedStateVault.ts` (disk):

* A candidate is stored under the digest of its own bytes at `candidates/<sha256>.json`, mode
  `0444`, written once. The vault throws rather than replace different content at the same key.
* The only mutable thing is `lkg.json`, replaced by temp-file + rename. Promotion writes the
  object first and moves the pointer second.
* `promote()` refuses unless: the verification's `candidateDigest` equals the bytes being
  promoted; the verification ran the project's **complete** required check set; every required
  check has a result and passed; the verifying `runId` is not the run that wrote the content; and
  the verification ended after it started.
* `beginRevision()` copies the last-known-good files into a frozen working copy. `revise()`
  returns a new copy; it refuses a path outside `src|tests|plugins|scripts`, a duplicate path, a
  traversal, and a revision that changes no bytes. An exhausted budget cannot be revised or
  promoted.
* `lastKnownGood()` re-hashes the stored object and refuses to return a candidate whose bytes no
  longer match its id.

Failure-injection tests (`tests/h1-28-verified-state.test.ts`, 11 passing) assert, for each
injection, that the protected candidate and the pointer are **exactly** what they were before:
malformed edit, traversal, duplicate path, no-op edit, a speculative revision whose checks fail,
an edit with a nonexistent import that fails typecheck, an exhausted budget, a check run against
different bytes, a self-verifying run, a partial check set, and a tampered store object. The file
mode of a stored candidate is asserted non-writable on disk.

## 3. Criterion 2 — harness-owned evidence (PASS)

`src/core/selfdev/EvidenceAnchor.ts`:

* `resolveAnchor()` proves a location against the bytes the harness read: the file must be one it
  read (`wrong-file`), the line must exist in a file whose trailing newline is not counted as a
  line (`out-of-range`), the quoted text must be on the line, and a quote found elsewhere is
  `stale` while a quote found nowhere is `fabricated`. A repeated quote without a line is
  `ambiguous`; a tie under `nearLine` stays ambiguous.
* `anchorHolds()` re-checks the digest and the anchored span immediately before an edit, so a
  file that moved between resolution and application is refused.
* `buildReplacementPrompt()` gives the model a numbered window of real source, the span marked
  `>>>`, the instruction and the acceptance criterion — and no path or line to copy.
* `parseReplacement()` refuses an empty reply, a numbered listing, a diff or patch header, a
  truncation marker, an over-bound reply, and a JSON envelope without code.
* `applyReplacement()` returns new files only on success; a refusal writes nothing, and a
  replacement that reproduces the anchored lines is refused as a no-op.
* Provenance is carried end to end: the anchor keeps its evidence id and the digest of the file
  at resolution, and the promoted candidate stores those anchors (`toAnchorRecord`).

`tests/h1-28-evidence-anchor.test.ts` (15 passing) covers each refusal by name, a multi-line
span, the bounded prompt's shape, and the splice.

## 4. Criterion 3 — bounded, deterministic recovery (PASS)

`scripts/h1-28/anchored.ts` runs `MAX_REVISIONS = 3` revisions and `MAX_REPLACEMENT_ATTEMPTS = 2`
replacement attempts per revision. A failed revision is diagnosed from the real failing output
through the existing `IndependentEngineeringCycle.diagnose`, which must quote its cause from that
output; only then is a corrected instruction used for the next revision. `promoteRevision()`
refuses a copy that carries a failure, and the repair budget ends the run.

The six required validations are covered: a valid first edit is promoted; a later speculative
revision fails and the passing candidate is byte-identical afterwards; the same on disk; a failed
first attempt receives a grounded diagnosis and one bounded retry; a malformed response (a
numbered listing, a diff, an over-bound reply, an unparseable diagnosis) is refused safely; and
retries exhausted leave the verified state untouched (`tests/h1-28-recovery.test.ts`, 6 passing).

Two defects in the recovery arm were measured and repaired, each with a test:

* `diagnose()` returned "her reasoning could not run" on the first reply the router's structured
  check rejected. A formatting failure is now a spent repair, not a dead provider.
* The retry used to quote the last refusal entry — the raw reply — so three attempts in a row saw
  their own text instead of the reason. The actionable refusal is now what the next attempt is
  told, with the verbatim-citation rule stated.
* Diagnosis now asks the router for text and parses with `extractJson` (which finds the first
  balanced object) instead of the router's structured slice. This is a routing change around a
  **measured** defect (candidate A3: `validateStructured` slices to the last `}`), not a
  relaxation of any evidence rule: the cause, the grounding, the decision and the objective
  length are all still enforced.

## 5. Criterion 4 — one LÉLU-selected task, independently verified (FAIL)

### 5.1 What the harness measured

Three deterministic probes over the real modules fail at this revision, and only failing probes
become candidates (`docs/missions/h1-28/evidence/h28f/measurement.json`):

| id | measured defect | anchor |
|---|---|---|
| A1 | `split()` turns a trailing newline into a final empty element, so every newline-terminated file gains a phantom added line and `unifiedPatch` emits a phantom blank context line | `plugins/lineDiff.ts:29-31` |
| A2 | `cutOff()` counts braces inside JSON strings, so a complete reply is called truncated | `src/core/selfdev/IndependentEngineeringCycle.ts:243-247` |
| A3 | `validateStructured()` slices to the last `}`, so an object followed by prose is called invalid | `src/core/engineering/ReasoningRouter.ts:209-224` |

The anchors were resolved by the harness from the declaration span and re-checked against the
bytes; no model produced a path or a line.

### 5.2 What she did

Six runs, all through the local model with `allowCloud: false`. Every run independently selected
**A1** and gave a reason that names the phantom line.

| run | revisions | checks (typecheck / tests) | where it stopped |
|---|---|---|---|
| `h28a` | 1 | true / **false** | probe rejected `.filter(line => line.length > 0)` (interior blank lines dropped); no retry loop existed yet |
| `h28b` | 1 | true / **false** | diagnosis reply rejected by the router's structured check and treated as a provider failure |
| `h28c` | 1 | true / **false** | three diagnosis attempts, all rejected as unparseable JSON by the structured slice |
| `h28d` | 1 | true / **false** | diagnosis refused for paraphrased evidence; retry was shown its own raw reply |
| `h28e` | 2 | true / **false** | grounded diagnosis accepted; revision 2 returned the original lines, refused twice as a no-op |
| `h28f` | 3 | true / **false** ×3 | three grounded diagnoses; three compiling replacements, none passed the probe |

Her revisions under `h28f`: (1) `return text.split("\n").filter(line => line.length > 0);` —
drops interior blank lines; (2) `return text.split("\n");` — reintroduces the artefact; (3)
`return text.split(/\r?\n/);` — addresses CRLF, which is not the defect. The probe assertions she
had in front of her were the trailing-newline count, the interior-blank-line count, and the hunk
header. Recorded model cost for `h28f`: 7 calls, 76,707 ms of model time, 2,805 reply characters,
and 2,566 prompt / 78 completion tokens across the three replacement calls that returned usage.

### 5.3 The boundary, exactly

She stops at **implementing a three-line function whose correct change is "drop only the final
empty element produced by a trailing newline"**. She can select the defect from measured evidence
and explain why it matters; she can produce replacements that compile; she cannot produce the one
that satisfies the invariant, and her own diagnoses drift (blank lines, then CRLF) after the
first, which is grounded. This is the same model ceiling H1.27 measured, now reached through a
narrower contract: the anchor and the checks are no longer the obstacle.

Nothing was promoted. `promotion.json` records `ok: false`, and
`.lelu-runtime/h1-28/vault/` contains no candidate objects and no `lkg.json` pointer.

## 6. Criterion 5 — no new unexplained regressions (PASS)

Full suite in `evidence/full-suite.log`, run after all changes:

| | tests | pass | fail | skipped | duration |
|---|---|---|---|---|---|
| H1.28 | 4,005 | 3,958 | 14 | 33 | 554,890 ms |
| H1.27 baseline | 3,973 | 3,925 | 15 | 33 | 737 s |
| H1.24 baseline | 3,963 | 3,916 | 14 | 33 | — |

The suite grew by exactly the 32 new tests. The 14 failing identities are **identical** to the
H1.24 baseline set (`diff` of the sorted `✖` names is empty) and a strict subset of H1.27's,
whose fifteenth failure was the environmental outfit test that passes here. No new failure
appears.

## 7. Criterion 6 — Genesis chat intact (PASS)

No interface file was touched this mission. `tests/chat-surface.test.ts` passes **33/33**,
including `expand() restores the first-screen chat panel and preserves conversation identity`.
The four GenesisInterface/composer failures in the suite are the same identities that fail at the
H1.24 baseline; they are pre-existing and unchanged, not a regression from this work.

## 8. Criterion 7 — records (PASS)

* This report; `leluverse/self/journal/2026-12-08-h1-28.md`; playbook
  `leluverse/self/playbooks/h1-28-anchored-repair.json`.
* Evidence: `evidence/full-suite.log`, `evidence/h28{ a…f }/` with `measurement.json`,
  `selection.json`, `replacement-revision-*.json`, `checks-revision-*.json`,
  `diagnosis-revision-*.json`, `promotion.json` and, for `h28f`, the router ledger in each record.

## 9. Criterion 8 — final state (PASS)

* Branch `mission/h1-20-operational-autonomy`; code commit
  `f138e59985c3bb6c03c316559837ee244cdf3f47`; records commit is the one holding this file.
* Worktree clean after the records commit; remote unchanged at
  `378830a143551d085e8df34943f4600c8677587a`. Nothing was pushed, merged or deployed.
* `.lelu-runtime/h1-28/` (vault, workspaces, runs) is untracked by design; its state is reported
  here and in `promotion.json`.

## 10. What would move the boundary (not done)

One thing, and it is not another wording change: a stronger local model on the same anchored
contract, or a contract in which the harness owns the anchor *and* the invariant while the model
supplies only the branch condition. The first needs a 7B+ model on this machine; the second is a
design change that would have to be measured against "is the change still hers".
