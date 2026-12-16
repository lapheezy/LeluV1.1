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

test("hitTestElement works for various element types", async (t) => {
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
    assert.equal(hitTestElement(element, 150, 100), true);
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
    assert.equal(hitTestElement(element, 150, 160), false);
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
    assert.equal(hitTestElement(element, 202, 101, 4), true);
  });

  await t.test("rect stroke hit on edge", () => {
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
    assert.equal(hitTestElement(element, 2, 50), true);
  });

  await t.test("rect stroke miss inside area when not filled", () => {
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
    assert.equal(hitTestElement(element, 50, 50), false);
  });

  await t.test("filled rect stroke hit inside area", () => {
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
    assert.equal(hitTestElement(element, 50, 50), true);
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
    assert.equal(hitTestElement(element, 12, 25), true);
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
    assert.equal(hitTestElement(element, 500, 500), false);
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
    assert.equal(hitTestElement(element, 39, 19), true);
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
    assert.equal(hitTestElement(element, 44, 19, 6), true);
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
    assert.equal(hitTestElement(element, 60, 19, 6), false);
  });
});

test("findElementAt returns correct element or null", async (t) => {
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

  await t.test("returns null when point is outside any element", () => {
    assert.equal(findElementAt(doc, 900, 900), null);
  });

  await t.test("returns null when point is near but not hitting element", () => {
    assert.equal(findElementAt(doc, 100, 100), null);
  });
});

test("selectionBounds returns null for empty array", () => {
  assert.equal(selectionBounds([]), null);
});