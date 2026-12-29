# H1-29 — Project Intelligence, Creative Workspaces & Learning Through Failure

**Verdict: PASS.** Both creative projects now carry their own direction, advance it by decision
rather than by questionnaire, and are demonstrated in the running app at desktop and phone widths.
No project is primary: the hub opens with nothing selected, other craft projects work unchanged, and
"run project" no longer guesses. The controlled learning experiment produced measurable results —
including a real failure, with a control that proves the instrument works and the change was never
promoted.

| | |
|---|---|
| Branch | `mission/h1-20-operational-autonomy` |
| HEAD at start | `a195160567a974d0c59fcf9a8a2c12e82b2a182d` |
| Worktree at start | clean |
| Remote at start | `378830a143551d085e8df34943f4600c8677587a` (unchanged; nothing pushed) |
| H1.28 evidence present | `docs/missions/h1-28/H1-28-ACCEPTANCE.md`, `evidence/`, journal, playbook |
| Code + tests commit | `82724a75813a16fd0a5f2ffc05589dcf91e60f12` |
| Records commit | the commit containing this file |
| Provider policy | local Ollama `qwen2.5-coder:3b` only, `allowCloud: false`, zero credits spent |
| New tests | 27 (18 atelier, 9 hierarchy) + 1 existing assertion corrected |

## 1. Baseline verified before editing

Branch, full SHA, clean worktree and remote state matched the brief exactly, and the H1.28
acceptance report, evidence directory, journal and playbook were all present. No reset, merge,
cherry-pick, push or deployment was performed. Vite and Ollama were both down after a prior runner
restart; both were restarted locally.

## 2. What was actually wrong

Measured, not assumed:

* `ProjectStore.seedDefaults()` created **only** Fashion and Jewelry, with generic descriptions and
  no objective. They were the entire registry on a fresh install.
* `GenesisProjectsPanel` adopted `store.list()[0]` on mount — the most recently updated project, so
  a project's data decided what the workspace opened on.
* The panel was a CRUD form: rename, description, agent chips, note/file/reference attachments, a
  flat item list. No purpose, no concepts, no suggestions, no history of choices.
* `MemoryBridge.formatProjects()` skipped any project with `items.length === 0` and rendered only
  `name — description (N items)`. A project with a real direction and next step was invisible to
  cognition, which is how “Fashion has no defined next outcome” could keep being asked.
* `ProjectResolver.findProjectFromText()` answered a bare "run project" by running whichever project
  was most recently updated — a routing default nobody chose.

## 3. Criterion 1 — the two projects function as creative workspaces (PASS)

`src/core/projects/ProjectAtelier.ts` (new, deterministic, no network, no model):

* **Fashion** — functional modular clothing: one 30 mm two-way attachment interface with a 12 mm
  storm flap and three anchors; an oversized bomber shell in 320 gsm cotton-nylon ripstop with a
  detachable storm hood on a raglan seam; cargo trousers with a 25 mm zip-off lower leg and a knee
  patch placed above the zip; a reversible quilted liner (80 gsm wadding, 180 gsm merino / 40 gsm
  ripstop, four-point placket); four configurations from one purchase; hardware weight reduction;
  colour on the swap parts; a fourteen-day wear log that decides the next module.
* **Jewelry** — copper-woven and copper-wrapped pieces: a wrapped 26 mm cabochon on a 1.5 mm square
  frame with 0.6 mm half-round binding and a tucked tail; a 24-gauge 3-2-3 woven 12 mm band annealed
  every 30 mm; a hammered cuff from a 0.8 mm coiled disc; the 0.6 / 0.8 / 1.5 mm gauge family; a
  wire-wrapped bail with filed ends and a riveted terminal; liver-of-sulfur patina tested on
  offcuts; what copper does to skin, stated before sale; a three-stone capsule in one frame.
* **Advances, does not ask.** `decisions.length` is the cursor into the pack, so the three
  suggestions after a decision are the three that build on it and cite it (`basedOn`). Every
  suggestion carries `detail`, `why` (grounded in the decision count and the last decision) and a
  concrete `nextAction`. Tests assert no suggestion title or next action ends in a question mark.
* **Memory that is state.** `recordDecision()` writes a real `note` item (`Decision · …`) and moves
  the project's `objective`, `actionableTasks[0]` and `checkpoint.nextAction`. Because those are the
  fields `ProjectIntent.resolveIntent` reads first, cognition now derives work instead of asking;
  because `ProjectStore.contextFor` renders items and tasks, chat-side context carries the decision.
* **Connection to LÉLU.** `MemoryBridge.formatProjects()` no longer skips a direction-only project,
  and its line now carries the objective and `next:` step — the same fields the atelier writes.
* **Nothing invented.** A project of another craft gets `null`: no atelier section, no objective, no
  direction. Verified in the app with a new "Ceramics" project (`08-other-project-ceramics.png`).

## 4. Criterion 2 — hierarchy and visibility (PASS)

* The hub is the default view: `projectId` starts `null`, and the subscription no longer falls back
  to `next[0]`. Navigation still focuses a project explicitly via `store.focus()`.
* The hub renders every project as a card — name, status, atelier label, objective, next move, item
  and agent counts — and selects none. Verified after a full page reload
  (`09-hub-after-reload.png`).
* `findProjectFromText()` no longer picks a project for an unnamed command; `handleRun` answers
  "Which project?" and lists the active ones.
* `ProjectStore` timestamps are strictly monotonic (`stamp()`), and `list()` breaks legacy ties by
  `createdAt` then id, so "newest first" is a total, deterministic order and the list cannot
  reshuffle between reads.
* Seeds keep their names and ids (no existing project is replaced); they gain a real objective and a
  description that states their craft, because an empty seed is what produced the repeated question.
  Seeding still happens only when the registry is empty.
* Independence is asserted, not claimed: writing to one project (objective, tasks, notes) leaves
  another byte-identical; two projects may share a name and remain distinct; a patch cannot change a
  project's id or creation time; archiving preserves items; there is no `primary` field.

## 5. Criterion 3 — demonstrated in the running app (PASS)

Real Chrome through the Cloud browser against the Vite dev server on `0.0.0.0:3010`, build
`a195160+dirty · mission/h1-20-operational-autonomy`. Thirteen screenshots in
`docs/missions/h1-29/evidence/`, with the store dump they were produced from (`ui-run.json`):

| screenshot | what it shows |
|---|---|
| `02-hub.png` | hub, 2 projects, both labelled, neither selected |
| `03-fashion-atelier.png` | Fashion: purpose, concepts, three suggestions, first move |
| `04-fashion-developed.png` | after Develop →: plan advanced, history written |
| `05-fashion-third-decision.png` | 3 decisions · 3 records read · committed concepts · next |
| `06-jewelry-atelier.png` | Jewelry: copper purpose, 1 decision, next · woven band 3-2-3 |
| `08-other-project-ceramics.png` | a different craft: no atelier, no invented direction |
| `09-hub-after-reload.png` | reload → hub again, nothing selected |
| `10-mobile-hub-390x844.png` | 390×844: single-column list, 2-column card grid, nothing clipped |
| `11-mobile-fashion-390x844.png` | 390×844: selected project stacks under the list |
| `12-mobile-atelier-390x844.png` | 390×844: concept chips and a suggestion card wrap inside the panel |

Observed end state (from `localStorage["lelu.projects.v1"]`): Fashion 3 items / 3 decisions / next
"Quilt a 400 × 400 mm sample both ways…"; Jewelry 2 items / 1 decision / next "Weave 40 mm, anneal,
weave another 40 mm…"; Ceramics 0 items, no objective. No cross-contamination.

**Limit of this evidence:** the three Fashion and one Jewelry decisions were taken by clicking
Develop on the atelier's own first suggestion. That demonstrates the workspace and the state
pipeline; it is not evidence of autonomous design judgement, and it is not counted as such.

## 6. Criterion 4 — controlled learning experiment (PASS, with a model failure recorded)

`scripts/h1-29/learning.ts`, reusing H1.28's `VerifiedState`, `EvidenceAnchor` and the diagnosis
arm without modifying them. Evidence in `docs/missions/h1-29/learning/`.

* **Task measured first.** `cutOff()` (`src/core/selfdev/IndependentEngineeringCycle.ts:243-247`)
  counts braces inside JSON strings, so a complete reply containing `{` is called truncated. Probe
  `cutOff('{"text":"a { b"}')` → `true`, expected `false` — verified failing before the run.
* **Her selection.** LÉLU chose that candidate herself from the measured set, with a reason and a
  hypothesis drawn from the evidence.
* **Attempts — 4/4 no-op refusals.** Every replacement reproduced the anchored lines unchanged and
  was refused by `parseReplacement` as a no-op, including after the task statement said in words
  that the lines must change. No approach change was measurable because no change was attempted.
* **Diagnoses — 4/4 unusable, cause correct.** Each diagnosis named the real cause and quoted the
  refusal, but the reply embedded unescaped quotes/braces, so no JSON object parsed and each was
  refused. The harness recorded the refusal rather than accepting a free-text explanation.
* **Control — passes.** The harness applied the correct deterministic fix in a fresh disposable copy:
  probe `testsOk: true`, `typecheckOk: true`. Labelled `countedAsLeluAchievement: false`.
* **Verdict: model limitation on this task, evidenced.** The probe fails on the untouched tree, the
  same probe passes with the harness's own fix, and every check executed — so tooling, context and
  execution are excluded as causes.
* **Nothing promoted.** `promotion.json` records `ok: false, reason: "no revision passed the complete
  checks within 4"`; the vault has no candidate and no pointer. Protection held.
* **Usage.** 21 model calls, 206,913 ms of model time, 7,128 prompt / 494 completion tokens across
  the calls that reported usage. Local provider only; no cloud rung attempted; no credits spent.
  Two earlier arms (`h129b`, `h129d`) are preserved under `learning/` and are not counted.

## 7. Tests

`npm run typecheck` exit 0. New: `tests/h1-29-atelier.test.ts` (18) and
`tests/h1-29-hierarchy.test.ts` (9), both passing; `tests/fashion-scenario.test.ts` (15) and
`tests/chat-surface.test.ts` (33) unaffected and passing; `tests/self-awareness.test.ts` 11/11 with
the new journal and playbook.

Full suite (run 2, after the assertion correction below) is `evidence/full-suite.log`; run 1 is
kept as `evidence/full-suite-run1.log`.

| | tests | pass | fail | skipped |
|---|---|---|---|---|
| H1.29 run 2 (final) | 4,032 | 3,985 | 14 | 33 |
| H1.29 run 1 (before the assertion fix) | 4,032 | 3,984 | 15 | 33 |
| H1.28 baseline | 4,005 | 3,958 | 14 | 33 |

The suite grew by exactly the 27 new tests. The **14 failing identities are identical to the
H1.28 baseline** (`comm -13` of the sorted `✖` names is empty), so this work adds no failure. Exit
status is 1 because those pre-existing failures remain.

### One regression, found and diagnosed

Run 1 showed **one** new failing identity against H1.28:
`cognition turns a derived next step into an objective the real runtime can run`. Cause, measured:
the seeded Fashion and Jewelry projects now state real objectives, so cognition legitimately derives
one objective for each of them in the same cycle, and the test's assertion
`objectives.list().length === before + 1` was a **global** count. The assertion was replaced with the
stricter invariant it was standing in for — exactly one objective *for the project under test* — and
the file now passes 13/13. No product code was changed to make a test green.

## 8. Freebuff interventions (recorded because they are not her achievement)

1. Wrote `ProjectAtelier` (domain packs, cursor, brief, `ensureDirection`, `recordDecision`).
2. Reworked the Projects panel: neutral hub, atelier section, concept/decision rendering.
3. `ProjectStore` monotonic stamps + total ordering; seed objectives; `MemoryBridge` project line;
   `ProjectResolver` unnamed-run refusal.
4. Wrote the 27 tests and corrected the one existing assertion described above.
5. Fixed my own type error: `findProjectFromText` briefly returned a `ProviderResult` into callers
   expecting a `LeluProject`; the unnamed-run answer moved into `handleRun`.
6. Built and ran the learning harness arm (`scripts/h1-29/learning.ts`) and its control.
7. Drove the browser and captured all thirteen screenshots.

## 9. What is still not true

* The atelier is authored domain knowledge with a deterministic cursor; it does not reason about a
  garment or a wire form, and it cannot yet reject a suggestion by arithmetic (seam lengths, wire
  length per weave). That is the next real capability, not a polish item.
* `MemoryBridge.formatProjects()` still caps at four projects; a fifth active project is not in the
  context line, by design of the existing budget.
* The full suite still has the pre-existing failures listed in the log; they are not from this work.
