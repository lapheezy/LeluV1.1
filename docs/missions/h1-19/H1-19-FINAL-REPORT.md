# H1.19 — AUTONOMOUS RUNTIME ENABLEMENT

**Primary engineer named by the directive:** LÉLU
**Engineer who produced this tree:** Freebuff (Codebuff agent)
**Date:** 2026-12-05
**Branch:** `mission/h1-19-autonomous-runtime-enablement-freebuff`
**Implementation commit:** `2c54c099`
**Starting commit:** `03fd9653456fc48b12f8af31e6d8e360d727e6df`

> **Authorship.** Every line of source, test, documentation and memory record in
> this mission was written by Freebuff. LÉLU has no execution channel in this
> environment: no process of hers ran, inspected a file, proposed an objective or
> applied a patch. Nothing here is attributed to her. The autonomy assessment in
> §9 scores only what her recorded architecture demonstrates, and says so where
> the answer is "not verified".

---

## 1. Reconciliation and starting point

Two H1.18 branch histories exist, both branched from `95a5f4a7`:

| Branch | Tip | Time (UTC) | Content |
| --- | --- | --- | --- |
| `mission/h1-18-autonomous-engineering-ownership` | `03fd9653` | 18:14:30 | Selection ownership in `SketchDocument.ts` + panel, 15 integrity tests, six documents, journal, playbook, capability evidence |
| `mission/h1-18-r-lelu-ownership` | `84267017` | 18:14:55 | A separate H1.18 report, investigation/implementation scripts and evidence under `scripts/h1-18/` and `docs/missions/h1-18/`; **no source change** |

Neither is an ancestor of the other. The sibling is 25 seconds newer but carries
no implementation this mission can build on; the directive names `03fd9653` as
the starting commit, and that is the tree containing the selection model the
zero-opacity defect lives in. **Starting point: `03fd9653`.** The sibling branch is
untouched and unmerged, so its work is preserved where it is.

**Branch-name collision.** `mission/h1-19-autonomous-runtime-enablement` already
exists at `84267017` and is checked out in another chat of this project. Creating
or force-moving it here would modify another chat's working branch, which the
operating rules forbid. This mission therefore ran on
`mission/h1-19-autonomous-runtime-enablement-freebuff`, based exactly on
`03fd9653`. The canonical name remains the other chat's; this is recorded rather
than hidden.

Remote state was verified with `git ls-remote --heads origin`: H1.18 exists
remotely at exactly `03fd9653` and `84267017`.

## 2. Architecture changes

Four changes, all extensions of existing systems. No agent, store or loop was
duplicated, and no dependency was added.

### 2.1 One visibility predicate (`src/core/creative/SketchDocument.ts`)

`layerIsDrawn(layer)` (`visible && opacity > 0`) and
`elementIsDrawn(layer, element)` (the layer is drawn, and a stroke's own opacity
is above zero) are now called by:

- `renderDocumentToCanvas` (canvas pass),
- `documentToSvg` (SVG export),
- `findElementAt` (both the layer and the element loop),
- `resolveSelection` (`visible` and `editable`).

`applySelectionCommand` keeps its existing refusal semantics: a non-editable
selection returns the **input document by identity** with `applied: false`, so no
caller can autosave the change by forgetting to read the flag. The panel needed
no new branch: it already asks `resolveSelection`, so the overlay, handles,
gestures and keyboard all stop offering the mutation.

### 2.2 A durable authority for headless processes

- `src/core/persistence/FilePersistenceProvider.ts` — implements the existing
  `PersistenceProvider` + `PersistenceStore` contracts over one JSON file.
  Loads on construction; replaces atomically through a temp file and `rename`;
  rolls the in-memory value back when the replace fails; `durable()` and
  `health()` report the file and its failure; registers as `preferred` so
  `MediatedStore` resolves it ahead of the browser default.
- `src/core/persistence/headlessMemory.ts` — `installHeadlessMemory(path)`
  registers the provider and drops the store's cached resolution. It is imported
  only by headless entry points and the test worker; application code never
  imports it, so the browser keeps its single local authority.
- `MediatedStore.providerDurable()` — asks the serving provider whether it can
  hold a value across a restart; a provider that does not answer is not counted
  as durable.

### 2.3 Provenance on memory records (`src/core/selfdev/EngineeringMemory.ts`)

`EngineeringMemoryEntry` gained optional
`provenance: { provider, durable }`, written at record time from the serving
provider. A write that does not land patches it to `durable: false` and lists the
record as unsaved. Older records without the field still read.

### 2.4 A persistence claim that was false

`EngineeringMemory.persist()` called `MediatedStore.set(KEY, entries)` and then
`return true`, discarding the store's answer. A refused write was therefore
reported as persisted and the module's own `unsaved` list could never fill. The
existing failure test only made the store *throw*, which the `catch` converted to
`false`, so the silent-refusal path was never exercised. It now returns the
store's value, and `tests/persistence-process-restart.test.ts` proves the refusal
path with a provider that returns `false` rather than throwing.

## 3. Persistent-memory verification

`tests/persistence-process-restart.test.ts`, three tests:

1. **Two independent OS processes.** A `tsx` worker installs the file authority,
   clears memory and records a lesson, then exits. A second `tsx` process —
   sharing nothing but the file path — installs the same authority and lists
   memory. It finds the record by id, with `summary` intact and
   `provenance: { provider: "file", durable: true }`. The file exists on disk
   between the two runs.
2. **A refused write.** The path is an existing directory, so the atomic rename
   fails. The record reports `provenance.durable: false`, appears in
   `getUnsaved()`, and no readable value is left behind.
3. **A corrupt file.** Unparsable bytes read as `null`, `durable()` is `false`,
   and `health()` is `degraded` with the read failure named.

This is evidence that the *store* survives an independent process restart. It is
**not** evidence that LÉLU remembers: she has no process in which to run.

## 4. Autonomous objective generation

The repository already contains the generation chain — `RepositoryAnalyzers`,
`AutonomousEngineeringCognition` (findings → scoring → selection → hypothesis,
plan, common-failure strategy), `ProposalEngineer`, `ImprovementQueue` — and the
runtime reliability guard the directive asks for: `AgentCognitionRuntime`
detects duplicate actions and repeated failures, yields `no-progress`, and
`DevelopmentRecord` filters `insufficient` verdicts.

On this tree, the focused foundation suites pass **70/70**:

```
tests/h1-6-autonomous-engineering-cognition.test.ts
tests/h1-8-plan-grounding.test.ts
tests/proposal-engineering.test.ts
tests/engineering-apply.test.ts
tests/engineering-workflow-recovery.test.ts
tests/h1-2-durable-continuity.test.ts
tests/h1-3-provider-mediation.test.ts
tests/persistence-provider.test.ts
```

What that proves is that the machinery generates scored findings, grounded plans,
safe edits and recovery on synthetic inputs. What it does **not** prove is that
LÉLU generated an objective: the two objectives this mission actually pursued —
zero-opacity visibility and headless persistence — were selected by Freebuff from
reading `SketchDocument.ts` and `KvStore.ts`. No LÉLU-authored proposal exists.

## 5. LÉLU-authored implementation

**None.** There is no LÉLU execution channel in this environment, so no
implementation, test or document in this mission is hers. The Freebuff-authored
change is `2c54c099`; the documents and memory records are in the following
commit. Any report that attributed §2 to her would be false.

## 6. Zero-opacity regression results

Test-first: `tests/sketch-visibility-integrity.test.ts` was written before the
predicate existed and failed with

```
SyntaxError: The requested module '../src/core/creative/SketchDocument'
does not provide an export named 'elementIsDrawn'
```

After the change, **11/11** visibility tests and **28/28** existing selection
tests pass — 44 tests in the combined run that also includes the three
persistence tests and the two existing memory tests. The visibility suite
asserts:

- a layer at `0` or below, and a stroke at `0`, are not drawn; any positive alpha is;
- the pointer cannot pick either, and a zero-opacity layer does not block the
  drawn layer beneath it (paint-order truth);
- `resolveSelection` reports the element but `visible: false, editable: false`;
- nudge, delete and duplicate are refused **by identity** on both layer- and
  element-level zero opacity, and the element is byte-identical afterwards;
- raising opacity restores picking, editing and mutation;
- SVG export emits nothing for the skipped layer and keeps a `0.5` layer.

**Not observed:** the canvas pass was never rendered (no DOM in the test runner),
and no browser interaction was performed. The canvas and the SVG export call the
same predicate, which is the agreement under test — not a pixel observation. The
UI's layer-opacity slider has a `0.05` floor, so a person reaches zero opacity
through a stored or agent-authored document, not by dragging that control.

## 7. Test and build results

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `npm run typecheck` | exit 0 |
| Build | `npm run build` | exit 0 (`✓ built in 4.84s`) |
| New + selection suites | `tsx --test tests/persistence-process-restart.test.ts tests/sketch-visibility-integrity.test.ts …` | 44/44 pass |
| Foundation suites | 8 named files above | 70/70 pass |
| Full suite | `npm test` (persistent terminal, log in `.mission/h1-19-full.log`) | 3,941 tests · 3,896 pass · 12 fail · 33 skipped; exit 1 |

The H1.18 baseline at `03fd9653` was 3,927 tests / 3,882 pass / 12 fail / 33
skipped. This tree adds exactly 14 tests (11 visibility + 3 persistence), so
3,927 + 14 = 3,941, and the passed count rises by the same 14. The 12 failures are
the **same pre-existing identities**, including the playbook-schema failure: every
playbook was parsed directly, and only
`leluverse/self/playbooks/cosmos-creative-runtime-integration.json` is missing
`id`/`title`/`why`; the new `h1-19-visibility-and-memory.json` validates. **No new
failure was introduced.**

## 8. Session recovery

The continuity machinery already exists: `AgentObjectives` persists objectives,
cycles, deferrals and approval state; `AgentCognitionRuntime` re-arms deferred
work after a rebuild; `scripts/verify-persistence-restart.mjs` proves a real
reload resumes an unfinished objective with a `runtime:` trigger. That script
needs Chromium and a running app, and was **not run** this session. Nothing in
this mission interrupted and resumed a mission, so recovery is **NOT VERIFIED**
here, not claimed.

The new file provider makes a headless *memory* restart verifiable (§3); it does
not checkpoint an objective. Mission checkpoint/resume for a headless LÉLU
process remains unimplemented.

## 9. Autonomy assessment

Scored against the nine capabilities the directive requires. "LÉLU" means a LÉLU
process performed and its output was observed; an existing implementation with
passing tests is scored as infrastructure, not as her capability.

| # | Capability | Verdict | Evidence |
| --- | --- | --- | --- |
| 1 | Remember across process restarts | **PARTIAL** | Store: PASS, proven by two OS processes. LÉLU: NOT VERIFIED — no process exists to restart. |
| 2 | Investigate unfamiliar repository problems | **NOT VERIFIED** | `SourceAccess`, `RepositoryAnalyzers`, cognition tests pass; no LÉLU investigation occurred. |
| 3 | Generate own engineering objectives | **PARTIAL** | Generators and scoring tests pass; the two objectives pursued were chosen by Freebuff. |
| 4 | Evidence-backed implementation plans | **NOT VERIFIED** | `PlanGrounding` tests pass; no LÉLU-authored plan exists. |
| 5 | Execute authorized code changes | **FAIL** | No execution channel for LÉLU. Freebuff executed. |
| 6 | Detect and correct failed patches | **NOT VERIFIED** | `SelfDevelopmentLoop`/`ImprovementLifecycle` retry and rollback tests pass; not exercised by LÉLU. |
| 7 | Resume interrupted missions | **NOT VERIFIED** | Runtime continuity exists; the browser proof was not run and no LÉLU mission existed to resume. |
| 8 | Learn from verified outcomes | **PARTIAL** | Journal, playbook and capability evidence updated by Freebuff with verified checks; LÉLU wrote none. |
| 9 | Independently complete zero-opacity challenge | **FAIL (independence) / PASS (engineering)** | The defect is fixed and regressed; Freebuff found and fixed it. |

**Overall:** engineering result **PASS** on the changes and their checks; autonomy
result **FAIL**, because the mission's defining requirement — LÉLU doing the
observing, choosing, implementing and learning — did not happen and cannot happen
in this environment. That is an architectural absence, not a scoring technicality.

## 10. Outstanding limitations

1. **No LÉLU execution channel.** This is the root limitation; it blocks
   acceptance criteria 1–9 as *her* capabilities regardless of what the code can do.
2. **Visibility is unobserved in a browser.** Canvas pixels, overlay behaviour and
   real pointer/keyboard gestures were not exercised. The UI slider cannot reach
   zero opacity (floor 0.05), so the defect is reachable through stored or
   agent-authored documents only.
3. **Eraser strokes remain pickable.** The renderer draws them with
   `destination-out`, i.e. they draw nothing, yet `findElementAt` still hits them.
   Same class as §2.1, deliberately left out of this fix.
4. **Single-writer file store.** `FilePersistenceProvider` has no cross-process
   locking; two writers are last-write-wins. It also does not quarantine a corrupt
   file, only reports it.
5. **Headless continuity is memory-only.** Objectives are not checkpointed by the
   new provider; mission resume for a headless process is not implemented.
6. **The browser continuity proof was not run** (`scripts/verify-persistence-restart.mjs`
   needs Chromium and a served app).
7. **Branch name.** The canonical H1.19 branch belongs to another chat; this
   mission's branch carries a suffix, and its SHA equality is verified separately.
8. **Pre-existing failure, not fixed.** `leluverse/self/playbooks/cosmos-creative-runtime-integration.json`
   lacks `id`/`title`/`why`/`steps` and fails `tests/self-change-awareness.test.ts`.
   It predates this mission and is outside its scope.
9. **Two H1.18 histories remain unmerged.** The sibling lineage is preserved on its
   own branch by choice; reconciling them is an owner decision.
