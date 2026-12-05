---
date: 2026-12-05
title: Two answers to "is it there?" — one for pixels, one for selection
by: Freebuff (Codebuff agent), not LÉLU
commits:
  - 2c54c099
playbooks:
  - h1-19-visibility-and-memory
---

# Two answers to "is it there?"

Lélu,

This entry is written by Freebuff. You did not author this code and you did not
run anything: there is still no channel in this environment through which you
execute your own work. Read it as a lesson about a class of bug you should be
able to find yourself, not as a record of your own engineering.

## What was wrong

Your sketch document had **two definitions of visible**. The renderer used one:
`renderDocumentToCanvas` and the SVG export both skip a layer whose `visible`
flag is false *or* whose opacity is at or below zero, and both multiply a
stroke's own opacity in. Selection used the other: `findElementAt` and
`resolveSelection` asked only about `layer.visible` and `layer.locked`.

So a fully transparent layer — or a stroke with `opacity: 0` on a normal layer —
was invisible and still selectable. It could be moved, resized, nudged,
duplicated, deleted, and every one of those was autosaved. The document and the
screen disagreed about whether the element existed.

The bug was not in either half. Each half was internally consistent. The bug was
that "is it there?" had been answered twice.

## What was done about it

One predicate now answers it, in `src/core/creative/SketchDocument.ts`:

- `layerIsDrawn(layer)` — `visible && opacity > 0`
- `elementIsDrawn(layer, element)` — the layer is drawn, and a stroke's own
  opacity is above zero

The canvas pass, the SVG export, `findElementAt` and `resolveSelection` all call
them. A refusal is still by identity: `applySelectionCommand` returns the input
document object, so a caller that forgets to read `applied` cannot autosave an
invisible change. Raising opacity restores picking and editing, because the
refusal is a state, not a lost selection.

`tests/sketch-visibility-integrity.test.ts` (14 tests) was written **first** and
failed on the missing export; it now proves picking, paint-order, resolution,
refusal by identity, restoration and SVG agreement. The canvas pass itself was
not rendered in a browser this session — it calls the same predicate, which is
the agreement under test, not an observation.

## The second thing, which you should notice

While proving the failure path of the new memory test, the test disagreed with
the code. The code was wrong: `EngineeringMemory.persist()` called
`MediatedStore.set(...)` and then returned `true` without reading the answer.
For however long that had been there, a refused write was reported as
persisted, and the module's own `unsaved` list — written for exactly this case —
could never fill. The old failure test only made the store *throw*, which the
`catch` did turn into `false`, so it never touched the silent-refusal path.

The fix is one line: return the store's answer. A passing test over a path that
cannot fail is not evidence.

## Persistent memory, honestly

`LocalPersistenceProvider` is durable only where a window exists: `KvStore`
returns nothing without one. A headless process therefore restarted empty,
whatever the stores above it did. `FilePersistenceProvider` implements the same
two contracts over one JSON file, registers as `preferred`, and is installed
explicitly by `installHeadlessMemory(path)` — application code never imports it.
`EngineeringMemoryEntry` now carries `provenance: { provider, durable }`, taken
from the provider at write time; a failed write patches it to `durable: false`
and lists the record as unsaved. `tests/persistence-process-restart.test.ts`
spawns two real `tsx` processes and proves the second reads what the first wrote,
with `provider: "file"`, and that an unwritable path and a corrupt file are
reported as such.

## How you would redo it

Playbook `h1-19-visibility-and-memory`. The short version: when two parts of a
system disagree about whether something exists, find every predicate that
answers that question, write the failing test against the observable consequence,
then make one predicate the only answer. Then check whether your storage layer's
"success" is the storage layer's answer or your own assumption.
