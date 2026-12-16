import test from "node:test";
import assert from "node:assert/strict";
import {
  explainChart,
  codeBlocksOf,
  markdownBlocks,
  prototypeDoc,
  runnable,
  tableToChart,
  tableToWorkbook,
  tablesOf,
  toDeck,
  toDocument,
  toFilmScenes,
  toMermaid,
} from "../src/app/scene/genesis/chat/stage/transforms";
import type { MdTable, CodeBlock } from "../src/app/scene/genesis/chat/stage/transforms";

// 1. explainChart column with three values and dates
test("1. explainChart column with three values and dates", () => {
  const result = explainChart({
    kind: "column",
    labels: ["2026-01-01", "2026-01-02", "2026-01-03"],
    series: [{ name: "count", values: [10, 30, 2] }],
  });
  assert.deepStrictEqual(result, [
    "count: 42 in total across 3 values (mean 14).",
    "Highest: 30 (2026-01-02); lowest: 2 (2026-01-03).",
    "From 2026-01-01 to 2026-01-03 it fell 80%."
  ]);
});

// 2. explainChart column with three month labels
test("2. explainChart column with three month labels", () => {
  const result = explainChart({
    kind: "column",
    labels: ["Jan", "Feb", "Mar"],
    series: [{ name: "count", values: [10, 12, 11] }],
  });
  assert.deepStrictEqual(result, [
    "count: 33 in total across 3 values (mean 11).",
    "Highest: 12 (Feb); lowest: 10 (Jan).",
    "From Jan to Mar it rose 10%."
  ]);
});

// 3. explainChart column with decimal values
test("3. explainChart column with decimal values", () => {
  const result = explainChart({
    kind: "column",
    labels: ["Jan", "Feb", "Mar"],
    series: [{ name: "count", values: [10, 10.5, 10.2] }],
  });
  assert.deepStrictEqual(result, [
    "count: 30.7 in total across 3 values (mean 10.23).",
    "Highest: 10.5 (Feb); lowest: 10 (Jan).",
    "From Jan to Mar it stayed roughly level."
  ]);
});

// 4. explainChart column with a single value
test("4. explainChart column with a single value", () => {
  const result = explainChart({
    kind: "column",
    labels: ["Jan"],
    series: [{ name: "count", values: [5] }],
  });
  assert.deepStrictEqual(result, [
    "count: 5 in total across 1 value (mean 5).",
    "Highest: 5 (Jan); lowest: 5 (Jan)."
  ]);
});

// 5. explainChart column with two values
test("5. explainChart column with two values", () => {
  const result = explainChart({
    kind: "column",
    labels: ["Jan", "Feb"],
    series: [{ name: "count", values: [10, 20] }],
  });
  assert.deepStrictEqual(result, [
    "count: 30 in total across 2 values (mean 15).",
    "Highest: 20 (Feb); lowest: 10 (Jan)."
  ]);
});

// 6. explainChart column rising large numbers
test("6. explainChart column rising large numbers", () => {
  const result = explainChart({
    kind: "column",
    labels: ["a", "b", "c"],
    series: [{ name: "count", values: [100, 200, 300] }],
  });
  assert.deepStrictEqual(result, [
    "count: 600 in total across 3 values (mean 200).",
    "Highest: 300 (c); lowest: 100 (a).",
    "From a to c it rose 200%."
  ]);
});

// 7. explainChart column falling large numbers
test("7. explainChart column falling large numbers", () => {
  const result = explainChart({
    kind: "column",
    labels: ["a", "b", "c"],
    series: [{ name: "count", values: [1000, 500, 250] }],
  });
  assert.deepStrictEqual(result, [
    "count: 1,750 in total across 3 values (mean 583).",
    "Highest: 1,000 (a); lowest: 250 (c).",
    "From a to c it fell 75%."
  ]);
});

// 8. explainChart column with small decimal values
test("8. explainChart column with small decimal values", () => {
  const result = explainChart({
    kind: "column",
    labels: ["a", "b", "c"],
    series: [{ name: "count", values: [0.1, 0.2, 0.3] }],
  });
  assert.deepStrictEqual(result, [
    "count: 0.6 in total across 3 values (mean 0.2).",
    "Highest: 0.3 (c); lowest: 0.1 (a).",
    "From a to c it rose 200%."
  ]);
});

// 9. explainChart column simple integer series
test("9. explainChart column simple integer series", () => {
  const result = explainChart({
    kind: "column",
    labels: ["a", "b", "c"],
    series: [{ name: "count", values: [10, 20, 30] }],
  });
  assert.deepStrictEqual(result, [
    "count: 60 in total across 3 values (mean 20).",
    "Highest: 30 (c); lowest: 10 (a).",
    "From a to c it rose 200%."
  ]);
});

// 10. explainChart column without explicit labels
test("10. explainChart column without explicit labels", () => {
  const result = explainChart({
    kind: "column",
    series: [{ name: "count", values: [10, 20, 30] }],
  });
  assert.deepStrictEqual(result, [
    "count: 60 in total across 3 values (mean 20).",
    "Highest: 30; lowest: 10.",
    "From the first to the last it rose 200%."
  ]);
});

// 11. explainChart scatter positive linear relationship
test("11. explainChart scatter positive linear relationship", () => {
  const result = explainChart({
    kind: "scatter",
    x: [1, 2, 3, 4],
    series: [{ name: "y", values: [2, 4, 6, 8] }],
    xLabel: "depth"
  });
  assert.deepStrictEqual(result, [
    "4 points. A strong positive relationship between depth and y (r = 1.00)."
  ]);
});

// 12. explainChart scatter negative linear relationship with yLabel
test("12. explainChart scatter negative linear relationship with yLabel", () => {
  const result = explainChart({
    kind: "scatter",
    x: [1, 2, 3, 4],
    series: [{ name: "y", values: [8, 6, 4, 2] }],
    xLabel: "depth",
    yLabel: "height"
  });
  assert.deepStrictEqual(result, [
    "4 points. A strong negative relationship between depth and height (r = -1.00)."
  ]);
});

// 13. explainChart scatter moderate positive relationship
test("13. explainChart scatter moderate positive relationship", () => {
  const result = explainChart({
    kind: "scatter",
    x: [1, 2, 3, 4],
    series: [{ name: "y", values: [1, 3, 2, 4] }]
  });
  assert.deepStrictEqual(result, [
    "4 points. A strong positive relationship between x and y (r = 0.80)."
  ]);
});

// 14. explainChart scatter no clear relationship
test("14. explainChart scatter no clear relationship", () => {
  const result = explainChart({
    kind: "scatter",
    x: [1, 2, 3, 4],
    series: [{ name: "y", values: [1, 1, 1, 1] }]
  });
  assert.deepStrictEqual(result, [
    "4 points. No clear relationship between x and y (r = 0.00)."
  ]);
});