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

// 1. hitTestElement returns true for a point on a straight stroke
test("1. hitTestElement returns true for a point on a straight stroke", () => {
  const result = hitTestElement(
    {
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
    },
    150,
    100,
  );
  assert.strictEqual(result, true);
});

// 2. hitTestElement returns false for a point off the stroke
test("2. hitTestElement returns false for a point off the stroke", () => {
  const result = hitTestElement(
    {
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
    },
    150,
    160,
  );
  assert.strictEqual(result, false);
});

// 3. hitTestElement respects custom tolerance
test("3. hitTestElement respects custom tolerance", () => {
  const result = hitTestElement(
    {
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
    },
    202,
    101,
    4,
  );
  assert.strictEqual(result, true);
});

// 4. hitTestElement returns true for a point inside a rectangular shape stroke
test("4. hitTestElement returns true for a point inside a rectangular shape stroke", () => {
  const result = hitTestElement(
    {
      id: "stroke-1",
      kind: "stroke",
      tool: "pencil",
      color: "#ffffff",
      size: 4,
      opacity: 1,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 100 },
      ],
      shape: "rect",
      erase: false,
    },
    2,
    50,
  );
  assert.strictEqual(result, true);
});

// 5. hitTestElement returns false for a point outside a rectangular shape stroke
test("5. hitTestElement returns false for a point outside a rectangular shape stroke", () => {
  const result = hitTestElement(
    {
      id: "stroke-1",
      kind: "stroke",
      tool: "pencil",
      color: "#ffffff",
      size: 4,
      opacity: 1,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 100 },
      ],
      shape: "rect",
      erase: false,
    },
    50,
    50,
  );
  assert.strictEqual(result, false);
});

// 6. hitTestElement returns true for a filled rectangular shape stroke
test("6. hitTestElement returns true for a filled rectangular shape stroke", () => {
  const result = hitTestElement(
    {
      id: "stroke-1",
      kind: "stroke",
      tool: "pencil",
      color: "#ffffff",
      size: 4,
      opacity: 1,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 100 },
      ],
      shape: "rect",
      fill: true,
      erase: false,
    },
    50,
    50,
  );
  assert.strictEqual(result, true);
});

// 7. hitTestElement returns true for a point inside a text element
test("7. hitTestElement returns true for a point inside a text element", () => {
  const result = hitTestElement(
    {
      id: "t",
      kind: "text",
      text: "LÉLU",
      x: 10,
      y: 20,
      color: "#fff",
      fontSize: 20,
    },
    12,
    25,
  );
  assert.strictEqual(result, true);
});

// 8. hitTestElement returns false for a point outside a text element
test("8. hitTestElement returns false for a point outside a text element", () => {
  const result = hitTestElement(
    {
      id: "t",
      kind: "text",
      text: "LÉLU",
      x: 10,
      y: 20,
      color: "#fff",
      fontSize: 20,
    },
    500,
    500,
  );
  assert.strictEqual(result, false);
});

// 9. hitTestElement returns true for a point inside an image element
test("9. hitTestElement returns true for a point inside an image element", () => {
  const result = hitTestElement(
    {
      id: "i",
      kind: "image",
      x: 0,
      y: 0,
      width: 40,
      height: 20,
      dataUrl: "data:,",
    },
    39,
    19,
  );
  assert.strictEqual(result, true);
});

// 10. hitTestElement respects tolerance for image element near edge
test("10. hitTestElement respects tolerance for image element near edge", () => {
  const result = hitTestElement(
    {
      id: "i",
      kind: "image",
      x: 0,
      y: 0,
      width: 40,
      height: 20,
      dataUrl: "data:,",
    },
    44,
    19,
    6,
  );
  assert.strictEqual(result, true);
});

// 11. hitTestElement returns false when point is outside tolerance for image element
test("11. hitTestElement returns false when point is outside tolerance for image element", () => {
  const result = hitTestElement(
    {
      id: "i",
      kind: "image",
      x: 0,
      y: 0,
      width: 40,
      height: 20,
      dataUrl: "data:,",
    },
    60,
    19,
    6,
  );
  assert.strictEqual(result, false);
});

// 12. findElementAt returns null when no element is hit
test("12. findElementAt returns null when no element is hit", () => {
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
            tool: "pencil",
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
  const result = findElementAt(doc, 900, 900);
  assert.strictEqual(result, null);
});

// 13. selectionBounds returns null for empty array
test("13. selectionBounds returns null for empty array", () => {
  const result = selectionBounds([]);
  assert.strictEqual(result, null);
});

// 14. findElementAt returns null when point is not over any element (different coordinates)
test("14. findElementAt returns null when point is not over any element (different coordinates)", () => {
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
            tool: "pencil",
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
    activeLayerId: "one",
    createdAt: 0,
    updatedAt: 0,
  };
  const result = findElementAt(doc, 100, 100);
  assert.strictEqual(result, null);
});