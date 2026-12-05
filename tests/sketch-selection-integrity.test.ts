/**
 * LÉLU — SKETCH SELECTION INTEGRITY
 *
 * CATEGORY: capability regression. H1.17 could transform a selected element
 * but did not tie the selection to the thing that makes it valid: the layer
 * still being visible and unlocked, and the select tool still being the tool
 * in use. The panel asked "is something selected?", so a stroke on a locked
 * (or hidden) layer — or a selection nothing on screen showed — could still
 * be moved, nudged, duplicated or deleted, and autosaved.
 *
 * These tests drive the model functions the panel now delegates to. A refused
 * command must return the input document BY IDENTITY, so a caller that forgets
 * to read `applied` still cannot persist the change.
 */

import assert from "node:assert/strict";
import test from "node:test";

import {
  applySelectionCommand,
  findElementAt,
  resolveSelection,
  selectionCommandForKey,
  type SketchDocument,
  type SketchElement,
  type SketchLayer,
  type SketchStroke,
} from "../src/core/creative/SketchDocument";

function layer(id: string, elements: SketchElement[], overrides: Partial<SketchLayer> = {}): SketchLayer {
  return { id, name: id, visible: true, opacity: 1, locked: false, elements, ...overrides };
}

function document_(layers: SketchLayer[]): SketchDocument {
  return {
    id: "sketch-test",
    name: "Test",
    width: 800,
    height: 600,
    background: "#000000",
    layers,
    activeLayerId: layers[0]?.id ?? "",
    createdAt: 0,
    updatedAt: 0,
  };
}

function stroke(overrides: Partial<SketchStroke> = {}): SketchStroke {
  return {
    id: "stroke-1",
    kind: "stroke",
    tool: "pencil",
    color: "#ffffff",
    size: 4,
    opacity: 1,
    points: [
      { x: 100, y: 100 },
      { x: 200, y: 100 },
    ],
    erase: false,
    ...overrides,
  };
}

/* ------------------------------- resolution ------------------------------- */

test("resolving a selection needs an id that is actually in the document", () => {
  const doc = document_([layer("one", [stroke({ id: "a" })])]);
  assert.equal(resolveSelection(doc, null), null);
  assert.equal(resolveSelection(doc, "not-in-this-document"), null);
});

test("a selection resolves to its owning layer and is editable when that layer is visible and unlocked", () => {
  const doc = document_([layer("bottom", [stroke({ id: "under" })]), layer("middle", [stroke({ id: "over" })])]);
  const selection = resolveSelection(doc, "over");
  assert.ok(selection);
  assert.equal(selection?.layerId, "middle", "the layer that holds it, not the active layer");
  assert.equal(selection?.element.id, "over");
  assert.equal(selection?.visible, true);
  assert.equal(selection?.locked, false);
  assert.equal(selection?.editable, true);
});

test("a locked layer makes its selection resolvable but not editable", () => {
  const doc = document_([layer("one", [stroke({ id: "a" })], { locked: true })]);
  const selection = resolveSelection(doc, "a");
  assert.equal(selection?.locked, true);
  assert.equal(selection?.editable, false);
});

test("a hidden layer makes its selection resolvable but not editable", () => {
  const doc = document_([layer("one", [stroke({ id: "a" })], { visible: false })]);
  const selection = resolveSelection(doc, "a");
  assert.equal(selection?.visible, false);
  assert.equal(selection?.editable, false);
});

test("the pointer may not select what is locked, but a selection made before the lock is still known", () => {
  const doc = document_([layer("one", [stroke({ id: "a" })], { locked: true })]);
  assert.equal(findElementAt(doc, 150, 100), null, "locked layers are never picked by the pointer");
  const selection = resolveSelection(doc, "a");
  assert.equal(selection?.element.id, "a", "the panel can still say what the stale selection points at");
  assert.equal(selection?.editable, false, "and can refuse to change it");
});

/* ---------------------------- keyboard contract ---------------------------- */

test("the keyboard maps to commands, with Shift as the coarse nudge", () => {
  assert.deepEqual(selectionCommandForKey({ key: "ArrowLeft" }), { type: "nudge", dx: -1, dy: 0 });
  assert.deepEqual(selectionCommandForKey({ key: "ArrowRight" }), { type: "nudge", dx: 1, dy: 0 });
  assert.deepEqual(selectionCommandForKey({ key: "ArrowUp" }), { type: "nudge", dx: 0, dy: -1 });
  assert.deepEqual(selectionCommandForKey({ key: "ArrowDown" }), { type: "nudge", dx: 0, dy: 1 });
  assert.deepEqual(selectionCommandForKey({ key: "ArrowRight", shiftKey: true }), { type: "nudge", dx: 10, dy: 0 });
  assert.deepEqual(selectionCommandForKey({ key: "ArrowUp", shiftKey: true }), { type: "nudge", dx: 0, dy: -10 });
});

test("delete, duplicate and clear are commands; other keys are not", () => {
  assert.deepEqual(selectionCommandForKey({ key: "Delete" }), { type: "delete" });
  assert.deepEqual(selectionCommandForKey({ key: "Backspace" }), { type: "delete" });
  assert.deepEqual(selectionCommandForKey({ key: "d", metaKey: true }), { type: "duplicate" });
  assert.deepEqual(selectionCommandForKey({ key: "D", ctrlKey: true }), { type: "duplicate" });
  assert.deepEqual(selectionCommandForKey({ key: "Escape" }), { type: "clear" });
  assert.equal(selectionCommandForKey({ key: "a" }), null);
  assert.equal(selectionCommandForKey({ key: "Tab" }), null);
  assert.equal(selectionCommandForKey({ key: "d" }), null, "D without a modifier is just a letter");
});

/* ------------------------------ application ------------------------------ */

test("a nudge applies to an editable selection and keeps it selected", () => {
  const doc = document_([layer("one", [stroke({ id: "a" })])]);
  const result = applySelectionCommand(doc, "a", { type: "nudge", dx: 5, dy: -5 });
  assert.equal(result.applied, true);
  assert.equal(result.selectedId, "a", "nudging does not change what is selected");
  const moved = result.doc.layers[0].elements[0];
  assert.deepEqual(moved.kind === "stroke" && moved.points, [
    { x: 105, y: 95 },
    { x: 205, y: 95 },
  ]);
});

test("delete removes the element and clears the selection", () => {
  const doc = document_([layer("one", [stroke({ id: "a" }), stroke({ id: "b" })])]);
  const result = applySelectionCommand(doc, "a", { type: "delete" });
  assert.equal(result.applied, true);
  assert.equal(result.selectedId, null);
  assert.deepEqual(result.doc.layers[0].elements.map((element) => element.id), ["b"]);
});

test("duplicate offsets the copy and selects it, leaving the original alone", () => {
  const doc = document_([layer("one", [stroke({ id: "a", points: [{ x: 0, y: 0 }, { x: 10, y: 10 }] })])]);
  const result = applySelectionCommand(doc, "a", { type: "duplicate" });
  assert.equal(result.applied, true);
  assert.ok(result.selectedId);
  assert.notEqual(result.selectedId, "a");
  assert.equal(result.doc.layers[0].elements.length, 2);
  const copy = result.doc.layers[0].elements.find((element) => element.id === result.selectedId);
  assert.deepEqual(copy?.kind === "stroke" && copy.points, [
    { x: 12, y: 12 },
    { x: 22, y: 22 },
  ]);
});

test("clearing needs no selection and never touches the document", () => {
  const doc = document_([layer("one", [stroke({ id: "a" })])]);
  const result = applySelectionCommand(doc, "already-gone", { type: "clear" });
  assert.equal(result.applied, true);
  assert.equal(result.selectedId, null);
  assert.equal(result.doc, doc);
});

/* --------------------------- refusal by identity --------------------------- */

test("a locked layer refuses every mutation and returns the same document object", () => {
  const doc = document_([layer("one", [stroke({ id: "a" })], { locked: true })]);
  for (const command of [
    { type: "nudge", dx: 1, dy: 1 } as const,
    { type: "delete" } as const,
    { type: "duplicate" } as const,
  ]) {
    const result = applySelectionCommand(doc, "a", command);
    assert.equal(result.applied, false, `${command.type} was refused`);
    assert.equal(result.doc, doc, `${command.type} returned the input document by identity`);
    assert.equal(result.selectedId, "a", `${command.type} left the selection alone`);
  }
});

test("a hidden layer refuses every mutation and returns the same document object", () => {
  const doc = document_([layer("one", [stroke({ id: "a" })], { visible: false })]);
  const result = applySelectionCommand(doc, "a", { type: "nudge", dx: 1, dy: 1 });
  assert.equal(result.applied, false);
  assert.equal(result.doc, doc);
});

test("a stale id is refused instead of being treated as an empty document", () => {
  const doc = document_([layer("one", [stroke({ id: "a" })])]);
  const result = applySelectionCommand(doc, "deleted-in-another-doc", { type: "delete" });
  assert.equal(result.applied, false);
  assert.equal(result.doc, doc);
  assert.equal(result.doc.layers[0].elements.length, 1);
});

test("regression: locking the layer after selecting turns Delete into a no-op, not data loss", () => {
  const doc = document_([layer("one", [stroke({ id: "a" })])]);
  assert.equal(resolveSelection(doc, "a")?.editable, true, "selectable while unlocked");

  const locked: SketchDocument = { ...doc, layers: doc.layers.map((item) => ({ ...item, locked: true })) };
  const result = applySelectionCommand(locked, "a", { type: "delete" });

  assert.equal(result.applied, false);
  assert.equal(result.doc, locked, "nothing to persist");
  assert.equal(JSON.stringify(result.doc), JSON.stringify(locked), "the document is unchanged, byte for byte");
  assert.equal(result.doc.layers[0].elements.length, 1, "the stroke is still there");
});
