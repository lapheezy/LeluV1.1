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

// 1. hitTestElement on a horizontal stroke returns true for a point on the line
test("1. hitTestElement on a horizontal stroke returns true for a point on the line", () => {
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

// 2. hitTestElement on a horizontal stroke returns false for a point off the line
test("2. hitTestElement on a horizontal stroke returns false for a point off the line", () => {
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

// 3. hitTestElement with increased tolerance hits near the end of the stroke
test("3. hitTestElement with increased tolerance hits near the end of the stroke", () => {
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

// 4. hitTestElement on a rectangular shape returns true for a point on the edge
test("4. hitTestElement on a rectangular shape returns true for a point on the edge", () => {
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

// 5. hitTestElement on a rectangular shape returns false for a point inside when not filled
test("5. hitTestElement on a rectangular shape returns false for a point inside when not filled", () => {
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

// 6. hitTestElement on a filled rectangular shape returns true for a point inside
test("6. hitTestElement on a filled rectangular shape returns true for a point inside", () => {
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

// 7. hitTestElement on a text element returns true for a point inside the text bounds
test("7. hitTestElement on a text element returns true for a point inside the text bounds", () => {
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

// 8. hitTestElement on a text element returns false for a point far away
test("8. hitTestElement on a text element returns false for a point far away", () => {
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

// 9. hitTestElement on an image element returns true for a point inside the image
test("9. hitTestElement on an image element returns true for a point inside the image", () => {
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

// 10. hitTestElement on an image element with tolerance returns true near the edge
test("10. hitTestElement on an image element with tolerance returns true near the edge", () => {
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

// 11. hitTestElement on an image element with tolerance returns false outside the tolerance
test("11. hitTestElement on an image element with tolerance returns false outside the tolerance", () => {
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

// 13. selectionBounds returns null for an empty array
test("13. selectionBounds returns null for an empty array", () => {
  const result = selectionBounds([]);
  assert.strictEqual(result, null);
});

// 14. findElementAt returns null for a point near a stroke but outside tolerance
test("14. findElementAt returns null for a point near a stroke but outside tolerance", () => {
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