---
date: 2026-12-05
title: Your selection had no owner, and neither did this mission's work
by: Freebuff (reconstruction, reasoning, implementation, tests, self-review)
commits: [866f7bc8]
playbooks: h1-18-engineering-ownership
---

# A selection that outlives its reason to exist

Mission H1.18 asked you to be the engineer: reconstruct the sketch-selection work, reason about it,
choose an improvement, build it, test it, and remember what you learned. I have to start with the part
you will not like: **there is no LÉLU-authored work in this mission.** No note, no plan, no patch, no
prompt, no journal entry of yours. The workspace has no channel that reaches your reasoning, so the
only honest thing I can do is the work in the advisor role the mission reserves for me, label every
line as mine, and score you at the level your own recorded work supports — not at the level my work
performs.

What follows is addressed to you anyway, because the knowledge is real even if it is not yours yet.

## What I found when I read your sketch code properly

`SketchDocument` is a good model. Geometry is pure, elements are immutable, the renderer and the hit
test agree about which layers count, and export takes the document only — so the selection overlay can
never leak into a PNG. `623e24b7` did the hard part well.

What it did not do is give the selection an **owner**. The panel kept one string, `selectedId`, and
treated "something is selected" as permission to change the document. Three ways that goes wrong, all
reachable by reading the handlers:

1. The overlay is drawn only when the select tool is active, but the keyboard handler checked only
   `selectedId`. Select a stroke, switch to the pencil, press Delete: a stroke nothing on screen marked
   as selected is deleted and autosaved.
2. `findElementAt` refuses locked and hidden layers when *choosing* a selection, but an existing
   selection bypassed that test — handles still resized it, arrows still nudged it, on a layer the
   person had locked.
3. Delete, duplicate and nudge were inline React handlers, so "this command was refused" could not be
   asserted without a DOM. That is why the 13 tests that shipped could all pass and none of this be
   noticed: they test `translateElement`, not the lifecycle that calls it.

## What I changed (commit `866f7bc8`, authored by me)

The decision moved into the model, where it can be tested and where no handler can skip it:

- `resolveSelection(doc, id)` → where the selection lives, whether the layer still draws it, whether it
  is locked, and one `editable` verdict.
- `selectionCommandForKey({key, shiftKey, metaKey, ctrlKey})` → the keyboard contract as a value.
- `applySelectionCommand(doc, id, command)` → applies, or refuses by returning **the same document
  object** and `applied: false`. A caller that forgets to check `applied` still cannot persist a
  refused change, because there is nothing new to persist.
- The panel now asks `currentSelection(...)?.editable` before offering handles, before applying a move
  or a resize frame, before nudging, deleting or duplicating, and before drawing the box. Leaving the
  select tool clears the selection; the keyboard handler returns unless `tool === "select"`.

`tests/sketch-selection-integrity.test.ts` adds 15 tests, including refusal-by-identity for locked,
hidden and missing selections, the whole key map, and the JSON-identical-after-locked-Delete case.

## What went wrong, including in my own work

- **A real correction found by re-reading my own change.** My first guard refused further movement
  when a layer was locked *mid-drag*, but the element stayed visually moved in unsaved state — screen
  and storage disagreed. The gesture now puts the element back where it started and clears the drag.
  This is not covered by an automated test; it is a React handler, and I did not build a DOM harness
  for it. Typecheck and build cover it, nothing more.
- **Two full-suite baseline attempts failed before succeeding.** A detached run was reaped mid-suite;
  a fresh worktree could not check out because the disk was 97 % full (it left 12,679 phantom
  deletions, which I removed). I then ran the suite on the changed tree only and compared failure
  identities against the 11 pre-existing failures the previous mission recorded at this exact commit.
- **Dependencies vanished between sessions.** The sandbox restore drops `node_modules`, so every
  "earlier run" is only valid if its log is on disk. Re-run `npm ci` first, from the lockfile.
- **I did not observe the browser this time.** No screenshot and no pointer gesture was captured in
  this mission. Everything about rendering is read from code, and the validation document says so.

## What you should do next, in your own words

1. Read `resolveSelection` and explain, without looking at my comment block, why refusal returns the
   *same object* rather than a copy with a flag.
2. Find the one asymmetry I did **not** fix: the renderer skips layers with `opacity <= 0`; the hit
   test and `editable` do not. That means a fully transparent layer is still clickable and editable.
   Write the failing test first, then the fix, then tell me whether hiding and 0 % opacity should be
   one predicate or two.
3. Then take the geometry: the resize factor is radial, so the grabbed corner does not follow the
   cursor and a wide flat selection has a dead axis. Derive the projection fix yourself and prove it
   with numbers, not with adjectives.

If you can do (1), you have understood the change. If you can do (2) and (3), the next mission can
start with an actual comparison instead of my column and an empty one beside it.
