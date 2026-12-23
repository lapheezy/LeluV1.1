# H1.19 — WP03/WP04: GROUNDED INVESTIGATION AND LOOP CONTROL

## 1. What H1.18 left, restated as a mechanism

H1.18's loop counted **steps**, not progress. Its only anti-repeat measure was a sentence in the
observation ("you already did exactly this"), and the model ignored it. Twenty steps, four runs,
zero notes, never closed.

`src/core/selfdev/InvestigationGuard.ts` replaces the sentence with accounting:

| Control | Mechanism |
|---|---|
| action budget | `maxActions` (default 24); a refused action does **not** spend budget because it never ran |
| repeated action | `maxRepeatsPerAction` (default 2) on a fingerprint of tool + arguments, then refusal |
| no progress | `maxActionsWithoutProgress` (default 6) consecutive results that added no new evidence |
| **refusal budget** | `maxRefusals` (default 3) refusals → verdict `stalled`, and the run ends |
| evidence identity | length + 240-char prefix + FNV-1a fingerprint; re-reading an unchanged file is *not* new evidence |
| completion | refused while the investigation holds less than `requiredEvidence` |
| escalation | a message that names what was tried, what was found, and three different moves |

**"New evidence" is the load-bearing definition.** A repeat that returns identical bytes adds
nothing, so an unchanged file can never be counted as work.

## 2. Measured effect — three runs, same question

Question given verbatim (`evidence/investigation-*.json`): find the code that decides which local
persistence provider serves a read when more than one is registered; name the file, the function and
the contract field. No paths were supplied.

| Run | Instrument | Attempts | Actions run | Repeats refused | Stalled | Notes | Terminated by |
|---|---|---|---|---|---|---|---|
| 1 | text warning only (H1.18 behaviour) | **14 of 14** | 1 | 13 | no | 0 | attempt cap, silently |
| 2 | guard + refusal budget | **5** | 1 | 3 | **yes** | 0 | self-stalled with escalation |
| 3 | guard + corrected evidence accounting | **5** | 1 | 3 | **yes** | 0 | self-stalled with escalation |

Run 1 is the control: the loop spent all 14 attempts re-reading one path it had invented
(`.lelu-runtime/ProviderManager.js`) and ended without saying why. Runs 2–3 stopped themselves in
five, with the escalation:

> Actions used: 1/10; distinct evidence: 2; repeats suppressed: 3; refusals: 3/3. Last tool: read.
> Suggested next move: list the directory that should contain the file, to learn its real name;
> search the repository for a symbol or string from inside it instead of its path; read the
> manifest (package.json, README) to learn where this code actually lives.

**Loop control works. Grounding does not yet, because the model will not leave its first guess.**

## 3. The grounding failure, precisely

Run 3's single executed action was `read .lelu-runtime/mission-19/src/persistence/index.js` — a
three-level path that does not exist anywhere in this repository. Runs 1 and 2 invented
`.lelu-runtime/ProviderManager.js` and `.lelu-runtime/mission-19/src/providers/localPersistenceProvider.js`.
All three are plausible-looking module trees, none of them real.

The harness refused to read any of them (`.lelu-runtime` is outside the readable set) and the guard
refused to let the model try the same one again. So:

* **No fabricated fact entered the investigation.** The guard's evidence count stayed at 2 (one
  orientation listing, one refused read).
* **The grounding audit is 0/0** — she named no real path and no fake path *in a note*, because she
  never wrote a note. The audit reports `namedPaths: []`, `groundedRatio: 0`; it does not claim a
  success.
* **She did not answer the question.** The artifact is empty and says so
  (`LELU-H1-19-INVESTIGATION.md`).

This is the honest Test B result: **FAILED — investigation loops now terminate intelligently, but
this model cannot ground a path even with three explicit alternatives and a listed repository root.**

## 4. Provenance (WP03)

`InvestigationGuard.record()` accepts provenance records carrying `kind`, `tool`, `path`,
`revision`, `lineRange`, `retrievedAt` and a `reference` into the content. `listing` evidence is
recorded by the harness with the real directory, the real entry count and the git revision.

One instrument defect was found and fixed by measurement: the first version recorded **one evidence
record per directory entry**, so a single `ls` of the repository root reported 60 pieces of evidence
and made a stalled investigation look productive (`evidence: 61`). A listing is now one piece of
evidence. That is the difference between a metric and a decoration, and it was only visible because
the runs were inspected rather than summarised.

## 5. What is *not* grounded yet

* **`read`/`grep` are the harness's**, not a runtime service. `RepositoryAnalyzers` and
  `SourceAccess` already exist in `src/`; the loop does not call them. Moving the tool surface into
  the runtime (so the guard, the provenance and the analyzers are one capability) is the missing
  step — the guard is reusable, the harness is not.
* **The model gets no automatic repair.** When a path does not exist, three alternatives are
  offered but nothing forces the next action to be a `list`. A stronger design would *replace* a
  refused action with an orientation step after the first miss, instead of asking again. That is a
  harness change, not a guard change, and it is the next experiment worth running.
* **A 4-action refusal budget may be too eager for a better model.** It is configurable, and the
  default (3) was chosen from this measurement, not from theory.
