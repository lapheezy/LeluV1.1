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
  // simple line stroke hit
  assert.equal(
    hitTestElement(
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
    ),
    true,
    "point on line should hit",
  );

  // miss line stroke
  assert.equal(
    hitTestElement(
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
    ),
    false,
    "point off line should miss",
  );

  // line with increased tolerance
  assert.equal(
    hitTestElement(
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
    ),
    true,
    "point near line with tolerance should hit",
  );

  // rect shape edge hit
  assert.equal(
    hitTestElement(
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
    ),
    true,
    "point on rect edge should hit",
  );

  // rect shape interior miss when not filled
  assert.equal(
    hitTestElement(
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
    ),
    false,
    "point inside rect without fill should miss",
  );

  // rect shape interior hit when filled
  assert.equal(
    hitTestElement(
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
    ),
    true,
    "point inside filled rect should hit",
  );

  // text element hit
  assert.equal(
    hitTestElement(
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
    ),
    true,
    "point inside text bounds should hit",
  );

  // text element miss
  assert.equal(
    hitTestElement(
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
    ),
    false,
    "point far from text should miss",
  );

  // image element hit
  assert.equal(
    hitTestElement(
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
    ),
    true,
    "point inside image bounds should hit",
  );

  // image element hit with tolerance outside bounds
  assert.equal(
    hitTestElement(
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
    ),
    true,
    "point near image with tolerance should hit",
  );

  // image element miss even with tolerance
  assert.equal(
    hitTestElement(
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
    ),
    false,
    "point far from image should miss",
  );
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

  // out‑of‑bounds lookup
  assert.equal(
    findElementAt(doc, 900, 900),
    null,
    "point outside any element should return null",
  );

  // point that does not hit the existing stroke
  assert.equal(
    findElementAt(doc, 100, 100),
    null,
    "point on stroke start without tolerance should return null",
  );

  // point near another stroke (different coordinates) should also be null
  const doc2: SketchDocument = {
    ...doc,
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
  };

  assert.equal(
    findElementAt(doc2, 100, 100),
    null,
    "point far from stroke should return null",
  );
});

test("selectionBounds returns null for empty array", async (t) => {
  assert.equal(selectionBounds([]), null, "empty selection should yield null");
});