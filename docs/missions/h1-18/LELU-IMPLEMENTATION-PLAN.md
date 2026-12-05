# LELU-IMPLEMENTATION-PLAN

> **PROVENANCE — READ FIRST.**
> This plan, the code that follows it, and every document in this directory were written by
> **Freebuff**, not by LÉLU. Mission H1.18 asks LÉLU to be the engineer and Freebuff to advise.
> No LÉLU execution channel is reachable from this workspace (see
> `LELU-FREEBUFF-ENGINEERING-COMPARISON.md` §0 and `H1-18-FINAL-REPORT.md` §1), so the only honest
> option is to do the work myself and label it as mine. **Nothing here is evidence of LÉLU's
> autonomy.** The autonomy scorecard in the final report scores her at the level her own recorded
> work supports, not at the level this document performs.

**Mission:** H1.18 — Autonomous Engineering Ownership
**Starting branch:** `mission/cosmos-creative-runtime-integration`
**Starting commit:** `95a5f4a76d4c2969ec50ecc68d252fea230f25d6` (verified local = `origin`, clean tree)
**Mission branch:** `mission/h1-18-autonomous-engineering-ownership`
**Baseline on the starting commit:** `tsc -b --force` exit 0; `vite build` exit 0.

> **Correction made after the fact.** This plan originally said a full suite had been launched at
> `95a5f4a7` before any edit. That run was **reaped** by the host and has no exit marker, so it is not
> evidence; a second attempt to obtain a pristine baseline in a separate worktree failed because the
> disk was 97 % full. The comparison in `LELU-AUTONOMOUS-VALIDATION.md` therefore uses the full-suite run
> the previous mission recorded at `ff2e858a` plus a failure-identity diff, and says so.

---

## 1. Problem statement

Mission H1.17 added selection, move, resize, nudge, delete and duplicate to the sketch document. The
geometry is sound and tested. The **ownership** of the selection is not: the panel tracks a single
`selectedId` string and treats "something is selected" as sufficient permission to mutate the
document. Three consequences follow, all reachable by reading the code and none covered by
`tests/sketch-selection.test.ts` (which tests the model functions, not the selection lifecycle):

1. **A selection survives the tool that shows it.** The overlay is drawn only when
   `tool === "select"` (`GenesisSketchPanel.tsx:663`), but the keyboard handler does not check the
   tool at all (`:361`, first line `if (!selectedId) return;`). Select a stroke, switch to the
   pencil, press `Delete`: an element that nothing on screen marks as selected is deleted and
   autosaved. Arrow keys and Cmd/Ctrl+D do the same.
2. **A selection survives its layer becoming locked or hidden.** `findElementAt` refuses locked and
   hidden layers when *choosing* a selection, but an existing selection bypasses that test:
   `beginSelection` (`:274`) uses the selected element unconditionally, so its corner handles still
   resize it, and `nudgeSelection` (`:353`) still moves it. The layer lock is presented to the person
   as a guarantee; the selection path does not honour it.
3. **The mutation policy is not testable.** Delete, duplicate and nudge are inline React handlers
   (`:334`–`:358`). There is no way to assert "this command was refused" without a DOM, which is why
   the failure modes above were never asserted in H1.17.

This is a **selection-integrity** defect, not a geometry defect. It is bounded: it touches the
selection lifecycle and the keyboard contract, not hit-testing, not scaling mathematics, not the
renderer, not export.

## 2. Evidence

Gathered by reading the shipping code at `95a5f4a7`, not from documentation. Paths are pre-change.

| # | Evidence | Location |
|---|---|---|
| E1 | Overlay is gated on the tool; selection state is not | `GenesisSketchPanel.tsx:663` vs `:110`, `:361` |
| E2 | Keyboard handler's only precondition is `selectedId` | `:361` |
| E3 | Resize/move use the selected element with no layer check | `:274`–`:300` |
| E4 | Nudge commits and autosaves with no layer check | `:353`–`:358` |
| E5 | Layer lock is toggled without touching the selection | `:533` `updateLayer`, `:1010` lock button |
| E6 | `findElementAt` refuses locked/hidden layers — the rule exists, one layer down | `SketchDocument.ts:204`–`:223` |
| E7 | H1.17 tests call model functions only; no test constructs a selection lifecycle | `tests/sketch-selection.test.ts` (13 tests) |
| E8 | Autosave writes on every mutation (`mutate` → `store.save`), so a stray keypress is persisted, not just rendered | `GenesisSketchPanel.tsx:184`–`:189` |

A locked layer is also a **data-integrity** promise, not only a UX convention: the layer panel offers
a lock, so anything that edits through it is a contract violation.

## 3. Technical hypothesis

> If the decision "may this selection be changed?" is expressed once, in the document model, as a
> function of `(document, elementId, command)` — returning the document **by identity** when the
> answer is no — then the three failure modes above become impossible to reach from any panel
> handler, and each can be asserted without a DOM.

Sub-hypotheses, each independently falsifiable:

- **H1** `resolveSelection(doc, id)` reports the layer, visibility, lock state and an `editable`
  verdict, and returns `null` for an id that is not in the document.
- **H2** `applySelectionCommand(doc, id, command)` returns `{ doc, selectedId, applied: false }` with
  the **same document object** for a locked, hidden or missing selection — so no caller can persist
  a refused change even by accident.
- **H3** The keyboard contract can be expressed as a pure mapping from key + modifiers to a command,
  so `Delete`, `Backspace`, arrows, `Shift`+arrow, `Cmd/Ctrl+D` and `Escape` are testable as data.
- **H4** Clearing the selection on tool change is sufficient on its own to close E1; gating the
  keyboard handler on `tool === "select"` is the second, independent barrier.

## 4. Proposed solution (bounded)

**Model — `src/core/creative/SketchDocument.ts`** (pure, no DOM, no new dependency):

- `SketchSelection` — `{ layerId, element, visible, locked, editable }`.
- `resolveSelection(doc, elementId)` — the one place that answers "is this selection real and
  editable?".
- `SelectionCommand` — `nudge` / `delete` / `duplicate` / `clear`.
- `selectionCommandForKey({ key, shiftKey, metaKey, ctrlKey })` — the keyboard contract as a value.
- `applySelectionCommand(doc, elementId, command)` — applies or refuses; refusal returns the input
  document **by identity** and `applied: false`.

**Panel — `src/app/scene/genesis/GenesisSketchPanel.tsx`** (wiring only):

- `selectedElementOf` → `currentSelection`, which uses `resolveSelection`.
- `beginSelection` requires `currentSelection(...)?.editable` before offering handles or a move.
- `continueSelection` / `finishSelection` refuse to apply or autosave when the selection stopped
  being editable mid-gesture.
- `deleteSelection` / `duplicateSelection` / `nudgeSelection` collapse into one
  `runSelectionCommand` that delegates the decision to the model.
- `handleSurfaceKeyDown` returns unless `tool === "select"`, and uses `selectionCommandForKey`.
- `selectTool` clears the selection when leaving the select tool.
- `selectionBox` renders only for an editable selection.

**Explicitly out of scope** (recorded so the boundary is auditable): no change to hit-testing
tolerance, no change to `scaleElementAbout`, no free/aspect-locked resize, no multi-select, no
rotation, no renderer/export change, no new dependency, no new persistence key, no change to the
`SketchDocument` wire format.

## 5. Expected behaviour

| Path | Before | After |
|---|---|---|
| Select stroke → pencil → `Delete` | stroke deleted and saved | nothing happens; selection was already cleared by the tool change |
| Select stroke → lock its layer → drag handle | element resizes on a locked layer | no handles drawn; pointer hit-testing finds nothing (locked layers are skipped) |
| Select stroke → hide its layer → arrow key | element moves while invisible | refused; document unchanged by identity |
| Select stroke → `Delete` | deleted, undo restores | unchanged behaviour |
| `Escape` with a stale id | deselects | deselects |
| `Cmd/Ctrl+D` with a locked selection | duplicates onto a locked layer | refused, no copy |

## 6. Regression risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Refusing a legitimate edit because `editable` is computed from the *layer* while the element lives elsewhere | low | `resolveSelection` scans every layer and returns the owning layer; tested |
| Overlay disappearing for a valid selection on the active layer | low | `editable` is `visible && !locked`; tested on a normal layer |
| Keyboard handler stopping working when focus is on the canvas but the tool is select | none | the gate is the tool, not focus |
| Double prevention of default (scroll) | none | `preventDefault` only after a command matches |
| Undo noise from refused commands | none | `commit()` is called only when `result.doc !== document_` |
| Dead imports after removing inline handlers | medium | typecheck (`noUnusedLocals`) and lint |
| Model change breaking `CreativeToolInterface` | low | additive exports only; no signature changed |

## 7. Test plan

New file `tests/sketch-selection-integrity.test.ts`, model-level (Node `node:test`, same harness as
`tests/sketch-selection.test.ts`), covering:

1. `resolveSelection` — null id, unknown id, element on a middle layer, locked layer, hidden layer.
2. **E6/E3 regression** — an element on a locked layer is still resolvable (so the panel can refuse)
   even though `findElementAt` will not select it.
3. `selectionCommandForKey` — arrows ±1, `Shift` ±10, `Delete`, `Backspace`, `Cmd+D`, `Ctrl+D`,
   uppercase `D`, `Escape`, an unhandled key.
4. `applySelectionCommand` — nudge applies; delete removes and clears the id; duplicate offsets and
   selects the copy; clear needs no selection.
5. **Refusal by identity** — locked, hidden and missing selections return the same document object,
   `applied: false`, and keep `selectedId`.
6. **E1 regression, model side** — after `locked: true`, `Delete` leaves the document
   `JSON.stringify`-identical to before.

Plus, for the change as a whole: the existing `tests/sketch-selection.test.ts` (13 tests) must stay
green, `tsc -b --force` must exit 0, `vite build` must exit 0, and the broader suite must be compared
against the baseline failure list captured on `95a5f4a7`.

**What this test plan cannot establish:** whether the rendered overlay actually disappears, and
whether pressing a key in a browser does nothing. Those are DOM-level facts. They are either
observed in the running app and reported as observation, or reported as not verified. No screenshot
or interaction claim will be made from a unit test.

## 8. Implementation plan (ordered)

1. Add the four model exports + `SketchSelection` to `SketchDocument.ts`; run `tsc -b`.
2. Rewire the panel handlers onto them; run `tsc -b` (catches dead imports).
3. Add `tests/sketch-selection-integrity.test.ts`; run it and `tests/sketch-selection.test.ts`.
4. Run `npm run typecheck`, `npm run build`.
5. Compare the full suite against the pre-change baseline, separating pre-existing failures.
6. Exercise the refusal path in the running app if the browser can drive this page; otherwise record
   the exact reason it could not, and make no visual claim.
7. Write `LELU-AUTONOMOUS-VALIDATION.md` from captured output only, then the comparison, the memory
   records and the final report.

## 9. Acceptance criteria for this bounded change

- [ ] `resolveSelection` and `applySelectionCommand` exist and are pure.
- [ ] A refused command returns the input document by identity.
- [ ] Leaving the select tool clears the selection.
- [ ] A locked or hidden layer's selection cannot be nudged, moved, resized, duplicated or deleted.
- [ ] 13 existing selection tests still pass; new integrity tests pass.
- [ ] `tsc -b --force` exit 0 and `vite build` exit 0.
- [ ] No new dependency, no new storage key, no wire-format change.
- [ ] Every claim in the validation document traces to captured output.
