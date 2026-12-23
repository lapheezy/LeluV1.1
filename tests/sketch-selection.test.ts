/**
 * LÉLU — SKETCH SELECTION AND TRANSFORM
 *
 * CATEGORY: capability. The sketch document could draw and export, but it
 * could not answer "what is under this point", "move this", "resize this".
 * These tests drive the model functions the canvas surface calls, so the
 * behaviour is proven without a DOM: hit-testing precedence, translation,
 * scaling about a corner, deletion and duplication.
 */

import assert from "node:assert/strict";
import test from "node:test";

import {
  duplicateElement,
  elementBounds,
  findElementAt,
  hitTestElement,
  removeElement,
  replaceElement,
  scaleElementAbout,
  selectionBounds,
  translateElement,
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

test("a stroke's bounds include its width, so a thin line is still hittable", () => {
  const box = elementBounds(stroke({ size: 10 }));
  assert.equal(box.x, 95);
  assert.equal(box.y, 95);
  assert.equal(box.width, 110);
  assert.equal(box.height, 10);
});

test("hit-testing follows the drawn path, not the bounding box", () => {
  const line = stroke();
  assert.equal(hitTestElement(line, 150, 100), true, "a point on the line hits");
  assert.equal(hitTestElement(line, 150, 160), false, "a point inside the box but off the line does not");
  assert.equal(hitTestElement(line, 202, 101, 4), true, "the tolerance is honoured at the stroke end");
});

test("an unfilled rectangle hits on its outline; a filled one hits inside", () => {
  const outline = stroke({ shape: "rect", points: [{ x: 0, y: 0 }, { x: 100, y: 100 }] });
  assert.equal(hitTestElement(outline, 2, 50), true, "the left edge hits");
  assert.equal(hitTestElement(outline, 50, 50), false, "the empty middle is not the shape");
  const filled = stroke({ shape: "rect", fill: true, points: [{ x: 0, y: 0 }, { x: 100, y: 100 }] });
  assert.equal(hitTestElement(filled, 50, 50), true, "a filled rectangle covers its middle");
});

test("text and image elements hit anywhere in their box", () => {
  const text: SketchElement = { id: "t", kind: "text", text: "LÉLU", x: 10, y: 20, color: "#fff", fontSize: 20 };
  assert.equal(hitTestElement(text, 12, 25), true);
  assert.equal(hitTestElement(text, 500, 500), false);
  const image: SketchElement = { id: "i", kind: "image", x: 0, y: 0, width: 40, height: 20, dataUrl: "data:," };
  assert.equal(hitTestElement(image, 39, 19), true);
  assert.equal(hitTestElement(image, 44, 19, 6), true, "the pointer tolerance is applied around the frame");
  assert.equal(hitTestElement(image, 60, 19, 6), false, "beyond the tolerance there is no hit");
});

test("selection picks the TOPMOST element and skips hidden or locked layers", () => {
  const doc = document_([
    layer("bottom", [stroke({ id: "under" })]),
    layer("middle", [stroke({ id: "over", points: [{ x: 100, y: 100 }, { x: 100, y: 200 }] })]),
    layer("hidden", [stroke({ id: "hidden-stroke" })], { visible: false }),
    layer("locked", [stroke({ id: "locked-stroke" })], { locked: true }),
  ]);
  const hit = findElementAt(doc, 100, 150);
  assert.equal(hit?.element.id, "over", "the later layer wins");
  assert.equal(hit?.layerId, "middle");
  assert.equal(findElementAt(doc, 900, 900), null);
});

test("translate moves a stroke's points and a text/image frame", () => {
  const movedStroke = translateElement(stroke(), 25, -10);
  assert.deepEqual(movedStroke.kind === "stroke" && movedStroke.points, [
    { x: 125, y: 90 },
    { x: 225, y: 90 },
  ]);
  const movedText = translateElement({ id: "t", kind: "text", text: "a", x: 5, y: 6, color: "#fff", fontSize: 12 }, 1, 2);
  assert.equal(movedText.kind === "text" && movedText.x, 6);
  assert.equal(movedText.kind === "text" && movedText.y, 8);
  const movedImage = translateElement({ id: "i", kind: "image", x: 0, y: 0, width: 10, height: 10, dataUrl: "data:," }, 3, 4);
  assert.equal(movedImage.kind === "image" && movedImage.x, 3);
  assert.equal(movedImage.kind === "image" && movedImage.width, 10, "moving does not resize");
});

test("scaling about a corner keeps that corner fixed and grows the rest", () => {
  const source = stroke({ size: 4, points: [{ x: 0, y: 0 }, { x: 100, y: 0 }] });
  const scaled = scaleElementAbout(source, 2, { x: 0, y: 0 });
  assert.deepEqual(scaled.kind === "stroke" && scaled.points, [
    { x: 0, y: 0 },
    { x: 200, y: 0 },
  ]);
  assert.equal(scaled.kind === "stroke" && scaled.size, 8);

  const fromFarCorner = scaleElementAbout(source, 2, { x: 100, y: 0 });
  assert.deepEqual(fromFarCorner.kind === "stroke" && fromFarCorner.points, [
    { x: -100, y: 0 },
    { x: 100, y: 0 },
  ], "the origin is the fixed point");

  const text = scaleElementAbout({ id: "t", kind: "text", text: "x", x: 10, y: 10, color: "#fff", fontSize: 10 }, 2, { x: 0, y: 0 });
  assert.equal(text.kind === "text" && text.fontSize, 20);
  const image = scaleElementAbout({ id: "i", kind: "image", x: 0, y: 0, width: 100, height: 50, dataUrl: "data:," }, 0.5, { x: 0, y: 0 });
  assert.equal(image.kind === "image" && image.width, 50);
  assert.equal(image.kind === "image" && image.height, 25);
});

test("scaling is bounded, so a collapsed drag cannot produce a zero-size element", () => {
  const scaled = scaleElementAbout(stroke(), 0, { x: 0, y: 0 });
  assert.ok((scaled.kind === "stroke" && scaled.size) > 0);
  assert.ok((scaled.kind === "stroke" && scaled.points[1].x) > 0);
});

test("removing an element leaves every other element alone", () => {
  const doc = document_([layer("one", [stroke({ id: "a" }), stroke({ id: "b" })])]);
  const next = removeElement(doc, "a");
  assert.deepEqual(next.layers[0].elements.map((e) => e.id), ["b"]);
  assert.equal(doc.layers[0].elements.length, 2, "the input document is not mutated");
});

test("duplicating offsets the copy, gives it a new id, and keeps the original", () => {
  const doc = document_([layer("one", [stroke({ id: "a", points: [{ x: 0, y: 0 }, { x: 10, y: 10 }] })])]);
  const result = duplicateElement(doc, "a");
  assert.ok(result.elementId);
  assert.notEqual(result.elementId, "a");
  const elements = result.doc.layers[0].elements;
  assert.equal(elements.length, 2);
  const copy = elements.find((e) => e.id === result.elementId);
  assert.deepEqual(copy?.kind === "stroke" && copy.points, [
    { x: 12, y: 12 },
    { x: 22, y: 22 },
  ]);
});

test("replacing an element updates it in place, in whichever layer holds it", () => {
  const doc = document_([layer("one", [stroke({ id: "a" })]), layer("two", [stroke({ id: "b" })])]);
  const moved = translateElement(doc.layers[1].elements[0], 10, 10);
  const next = replaceElement(doc, moved);
  assert.deepEqual(next.layers[1].elements[0].kind === "stroke" && next.layers[1].elements[0].points[0], { x: 110, y: 110 });
  assert.deepEqual(next.layers[0].elements[0], doc.layers[0].elements[0], "other layers are untouched");
});

test("the selection box spans every selected element", () => {
  const box = selectionBounds([
    stroke({ points: [{ x: 10, y: 10 }, { x: 20, y: 20 }], size: 0 }),
    { id: "i", kind: "image", x: 100, y: 100, width: 50, height: 50, dataUrl: "data:," },
  ]);
  assert.ok(box);
  assert.equal(box?.x, 10);
  assert.equal(box?.y, 10);
  assert.equal(box?.width, 140);
  assert.equal(box?.height, 140);
  assert.equal(selectionBounds([]), null);
});

test("an edited document round-trips through JSON with its transform intact", () => {
  const doc = document_([layer("one", [stroke({ id: "a" })])]);
  const moved = replaceElement(doc, translateElement(doc.layers[0].elements[0], 40, 40));
  const reloaded = JSON.parse(JSON.stringify(moved)) as SketchDocument;
  const found = findElementAt(reloaded, 140, 140);
  assert.equal(found?.element.id, "a", "the moved stroke is where it was moved to after a reload");
  assert.equal(findElementAt(reloaded, 100, 100), null, "and no longer where it was");
});
