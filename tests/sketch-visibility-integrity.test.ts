/**
 * LÉLU — SKETCH VISIBILITY TRUTH
 *
 * CATEGORY: capability regression (H1.19).
 *
 * The two renderers already agreed about what is drawn: the canvas pass and
 * the SVG export both skip a layer that is hidden or at or below zero
 * opacity, and both multiply a stroke's own opacity in. Selection and
 * hit-testing asked a different question — "is the layer flagged visible and
 * unlocked?" — so a fully transparent layer, or a fully transparent stroke,
 * stayed selectable, movable, resizable, deletable and autosaved: work was
 * committed to pixels nothing draws.
 *
 * These tests pin one predicate (`layerIsDrawn` / `elementIsDrawn`) to the
 * renderer's rule and prove that picking, resolution, mutation and SVG
 * export all answer the same way. The canvas pass cannot be executed without
 * a DOM; it now calls the same predicate, which is the agreement under test.
 */

import assert from "node:assert/strict";
import test from "node:test";

import {
  applySelectionCommand,
  elementIsDrawn,
  exportDocument,
  findElementAt,
  layerIsDrawn,
  resolveSelection,
  type SketchDocument,
  type SketchElement,
  type SketchLayer,
  type SketchStroke,
  type SketchTextElement,
} from "../src/core/creative/SketchDocument";

function layer(id: string, elements: SketchElement[], overrides: Partial<SketchLayer> = {}): SketchLayer {
  return { id, name: id, visible: true, opacity: 1, locked: false, elements, ...overrides };
}

function document_(layers: SketchLayer[]): SketchDocument {
  return {
    id: "sketch-visibility",
    name: "Visibility",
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

function text(id: string, overrides: Partial<SketchTextElement> = {}): SketchTextElement {
  return { id, kind: "text", text: "HELLO", x: 100, y: 90, color: "#ffffff", fontSize: 20, ...overrides };
}

/* ------------------------------- predicate ------------------------------- */

test("a layer at or below zero opacity is not drawn, whatever its visible flag says", () => {
  assert.equal(layerIsDrawn(layer("one", [])), true);
  assert.equal(layerIsDrawn(layer("one", [], { opacity: 0.01 })), true, "any positive alpha is drawn");
  assert.equal(layerIsDrawn(layer("one", [], { opacity: 0 })), false);
  assert.equal(layerIsDrawn(layer("one", [], { opacity: -1 })), false, "negative alpha never draws");
  assert.equal(layerIsDrawn(layer("one", [], { visible: false })), false);
});

test("a stroke's own zero opacity makes it undrawn even on a drawn layer", () => {
  const visibleLayer = layer("one", []);
  assert.equal(elementIsDrawn(visibleLayer, stroke({ opacity: 0 })), false);
  assert.equal(elementIsDrawn(visibleLayer, stroke({ opacity: 0.4 })), true);
  assert.equal(elementIsDrawn(visibleLayer, text("t")), true, "text carries no opacity of its own");
  assert.equal(elementIsDrawn(layer("one", [], { opacity: 0 }), text("t")), false, "a transparent layer hides everything in it");
});

/* -------------------------------- picking -------------------------------- */

test("the pointer cannot pick an element on a zero-opacity layer", () => {
  const doc = document_([layer("invisible", [stroke({ id: "ghost" })], { opacity: 0 })]);
  assert.equal(findElementAt(doc, 150, 100), null);
});

test("a zero-opacity layer does not block picking what is drawn beneath it", () => {
  const doc = document_([
    layer("drawn", [stroke({ id: "under" })]),
    layer("invisible", [stroke({ id: "ghost" })], { opacity: 0 }),
  ]);
  const hit = findElementAt(doc, 150, 100);
  assert.equal(hit?.element.id, "under", "paint order decides; an undrawn layer is not in the paint order");
});

test("a zero-opacity stroke on a drawn layer is not picked over a drawn stroke beneath it", () => {
  const doc = document_([
    layer("one", [stroke({ id: "under" }), stroke({ id: "ghost", opacity: 0 })]),
  ]);
  assert.equal(findElementAt(doc, 150, 100)?.element.id, "under");
});

/* ------------------------------- resolution ------------------------------ */

test("a selection on a zero-opacity layer is known but neither visible nor editable", () => {
  const doc = document_([layer("invisible", [stroke({ id: "a" })], { opacity: 0 })]);
  const selection = resolveSelection(doc, "a");
  assert.equal(selection?.element.id, "a", "the panel can still say what the stale selection points at");
  assert.equal(selection?.visible, false);
  assert.equal(selection?.editable, false);
});

test("a zero-opacity stroke on a drawn layer is resolved but not editable", () => {
  const doc = document_([layer("one", [stroke({ id: "a", opacity: 0 })])]);
  const selection = resolveSelection(doc, "a");
  assert.equal(selection?.visible, false);
  assert.equal(selection?.editable, false);
});

/* -------------------------------- mutation ------------------------------- */

test("every selection mutation is refused by identity on a zero-opacity layer", () => {
  const doc = document_([layer("invisible", [stroke({ id: "a" })], { opacity: 0 })]);
  for (const command of [
    { type: "nudge", dx: 4, dy: 4 } as const,
    { type: "delete" } as const,
    { type: "duplicate" } as const,
  ]) {
    const result = applySelectionCommand(doc, "a", command);
    assert.equal(result.applied, false, `${command.type} was refused`);
    assert.equal(result.doc, doc, `${command.type} returned the input document by identity, so nothing can be autosaved`);
    assert.equal(result.selectedId, "a");
  }
  assert.equal(JSON.stringify(doc.layers[0].elements[0]), JSON.stringify(stroke({ id: "a" })), "the element is untouched");
});

test("a zero-opacity stroke refuses mutation even when its layer is drawn", () => {
  const doc = document_([layer("one", [stroke({ id: "a", opacity: 0 })])]);
  const result = applySelectionCommand(doc, "a", { type: "delete" });
  assert.equal(result.applied, false);
  assert.equal(result.doc, doc);
  assert.equal(result.doc.layers[0].elements.length, 1);
});

test("raising opacity restores picking, editing and mutation — the refusal is state, not a lost selection", () => {
  const invisible = document_([layer("one", [stroke({ id: "a" })], { opacity: 0 })]);
  assert.equal(result_of_nudge(invisible).applied, false);

  const shown: SketchDocument = {
    ...invisible,
    layers: invisible.layers.map((item) => ({ ...item, opacity: 1 })),
  };
  assert.equal(findElementAt(shown, 150, 100)?.element.id, "a");
  assert.equal(resolveSelection(shown, "a")?.editable, true);
  assert.equal(result_of_nudge(shown).applied, true);
});

function result_of_nudge(doc: SketchDocument) {
  return applySelectionCommand(doc, "a", { type: "nudge", dx: 1, dy: 1 });
}

/* --------------------------------- export -------------------------------- */

test("SVG export omits a zero-opacity layer and keeps a translucent one", () => {
  const doc = document_([
    layer("ghost", [text("t-hidden", { text: "hidden-text" })], { opacity: 0 }),
    layer("faint", [text("t-faint", { text: "faint-text" })], { opacity: 0.5 }),
  ]);
  const svg = exportDocument(doc, "svg");
  assert.equal(svg.includes("hidden-text"), false, "the renderer exports nothing for a layer it skips");
  assert.equal(svg.includes("faint-text"), true);
  assert.equal(svg.includes('<g opacity="0.5">'), true);
});
