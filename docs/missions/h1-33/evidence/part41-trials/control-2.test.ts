import test from "node:test";
import assert from "node:assert/strict";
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
} from "../src/core/creative/SketchDocument";
import type {
  SketchStrokeTool,
  SketchShapeKind,
  SketchPoint,
  SketchStroke,
  SketchTextElement,
  SketchImageElement,
  SketchElement,
  SketchLayer,
  SketchDocument,
  SketchExportFormat,
  SketchBounds,
} from "../src/core/creative/SketchDocument";

test("hitTestElement works for strokes, shapes, text and images", async (t) => {
  await t.test("stroke line hit inside tolerance", () => {
    const element = {
      id: "stroke-1",
      kind: "stroke",
      tool: "pencil" as SketchStrokeTool,
      color: "#ffffff",
      size: 4,
      opacity: 1,
      points: [
        { x: 100, y: 100 },
        { x: 200, y: 100 },
      ],
      erase: false,
    };
    assert.strictEqual(hitTestElement(element, 150, 100), true);
  });

  await t.test("stroke line miss outside tolerance", () => {
    const element = {
      id: "stroke-1",
      kind: "stroke",
      tool: "pencil" as SketchStrokeTool,
      color: "#ffffff",
      size: 4,
      opacity: 1,
      points: [
        { x: 100, y: 100 },
        { x: 200, y: 100 },
      ],
      erase: false,
    };
    assert.strictEqual(hitTestElement(element, 150, 160), false);
  });

  await t.test("stroke line hit with custom tolerance", () => {
    const element = {
      id: "stroke-1",
      kind: "stroke",
      tool: "pencil" as SketchStrokeTool,
      color: "#ffffff",
      size: 4,
      opacity: 1,
      points: [
        { x: 100, y: 100 },
        { x: 200, y: 100 },
      ],
      erase: false,
    };
    assert.strictEqual(hitTestElement(element, 202, 101, 4), true);
  });

  await t.test("rect shape hit on edge", () => {
    const element = {
      id: "stroke-1",
      kind: "stroke",
      tool: "pencil" as SketchStrokeTool,
      color: "#ffffff",
      size: 4,
      opacity: 1,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 100 },
      ],
      shape: "rect" as SketchShapeKind,
      erase: false,
    };
    assert.strictEqual(hitTestElement(element, 2, 50), true);
  });

  await t.test("rect shape miss inside area when not filled", () => {
    const element = {
      id: "stroke-1",
      kind: "stroke",
      tool: "pencil" as SketchStrokeTool,
      color: "#ffffff",
      size: 4,
      opacity: 1,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 100 },
      ],
      shape: "rect" as SketchShapeKind,
      erase: false,
    };
    assert.strictEqual(hitTestElement(element, 50, 50), false);
  });

  await t.test("filled rect shape hit inside area", () => {
    const element = {
      id: "stroke-1",
      kind: "stroke",
      tool: "pencil" as SketchStrokeTool,
      color: "#ffffff",
      size: 4,
      opacity: 1,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 100 },
      ],
      shape: "rect" as SketchShapeKind,
      fill: true,
      erase: false,
    };
    assert.strictEqual(hitTestElement(element, 50, 50), true);
  });

  await t.test("text element hit", () => {
    const element = {
      id: "t",
      kind: "text",
      text: "LÉLU",
      x: 10,
      y: 20,
      color: "#fff",
      fontSize: 20,
    };
    assert.strictEqual(hitTestElement(element, 12, 25), true);
  });

  await t.test("text element miss", () => {
    const element = {
      id: "t",
      kind: "text",
      text: "LÉLU",
      x: 10,
      y: 20,
      color: "#fff",
      fontSize: 20,
    };
    assert.strictEqual(hitTestElement(element, 500, 500), false);
  });

  await t.test("image element hit inside bounds", () => {
    const element = {
      id: "i",
      kind: "image",
      x: 0,
      y: 0,
      width: 40,
      height: 20,
      dataUrl: "data:,",
    };
    assert.strictEqual(hitTestElement(element, 39, 19), true);
  });

  await t.test("image element hit with tolerance outside bounds", () => {
    const element = {
      id: "i",
      kind: "image",
      x: 0,
      y: 0,
      width: 40,
      height: 20,
      dataUrl: "data:,",
    };
    assert.strictEqual(hitTestElement(element, 44, 19, 6), true);
  });

  await t.test("image element miss even with tolerance", () => {
    const element = {
      id: "i",
      kind: "image",
      x: 0,
      y: 0,
      width: 40,
      height: 20,
      dataUrl: "data:,",
    };
    assert.strictEqual(hitTestElement(element, 60, 19, 6), false);
  });
});

test("findElementAt and selectionBounds behavior", async (t) => {
  const doc: SketchDocument = {
    id: "sketch-test",
    name: "Test",
    width: 800,
    height: 600,
    background: "#000000",
    layers: [
      {
        id: "one",
        name: "one",
        visible: true,
        opacity: 1,
        locked: false,
        elements: [
          {
            id: "a",
            kind: "stroke",
            tool: "pencil" as SketchStrokeTool,
            color: "#ffffff",
            size: 4,
            opacity: 1,
            points: [
              { x: 100, y: 100 },
              { x: 200, y: 100 },
            ],
            erase: false,
          },
        ],
      },
    ],
    activeLayerId: "one",
    createdAt: 0,
    updatedAt: 0,
  };

  await t.test("findElementAt returns null when outside any element", () => {
    const result = findElementAt(doc, 900, 900);
    assert.strictEqual(result, null);
  });

  await t.test("selectionBounds returns null for empty array", () => {
    const bounds = selectionBounds([]);
    assert.strictEqual(bounds, null);
  });

  await t.test("findElementAt returns null when point not on element", () => {
    const shiftedDoc: SketchDocument = {
      ...doc,
      layers: [
        {
          ...doc.layers[0],
          elements: [
            {
              id: "a",
              kind: "stroke",
              tool: "pencil" as SketchStrokeTool,
              color: "#ffffff",
              size: 4,
              opacity: 1,
              points: [
                { x: 140, y: 140 },
                { x: 240, y: 140 },
              ],
              erase: false,
            },
          ],
        },
      ],
    };
    const result = findElementAt(shiftedDoc, 100, 100);
    assert.strictEqual(result, null);
  });
});