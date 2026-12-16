import test from "node:test";
import assert from "node:assert/strict";
import {
  markdownBlocks,
  sourcesOf,
  toDocument,
  tablesOf,
  tableToChart,
  tableToWorkbook,
  toDeck,
  toMermaid,
  toGraph,
  codeBlocksOf,
  runnable,
  prototypeDoc,
  toFilmScenes,
  // The function under test
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  // (explainChart is exported in the good version)
  // @ts-ignore
  explainChart,
} from "../src/app/scene/genesis/chat/stage/transforms";
import type { MdTable, CodeBlock } from "../src/app/scene/genesis/chat/stage/transforms";

test("explainChart – column chart basic totals and change", () => {
  const result = explainChart({
    kind: "column",
    labels: ["2026-01-01", "2026-01-02", "2026-01-03"],
    series: [{ name: "count", values: [10, 30, 2] }],
  });
  assert.deepEqual(result, [
    "count: 42 in total across 3 values (mean 14).",
    "Highest: 30 (2026-01-02); lowest: 2 (2026-01-03).",
    "From 2026-01-01 to 2026-01-03 it fell 80%.",
  ]);
});

test("explainChart – column chart with modest rise", () => {
  const result = explainChart({
    kind: "column",
    labels: ["Jan", "Feb", "Mar"],
    series: [{ name: "count", values: [10, 12, 11] }],
  });
  assert.deepEqual(result, [
    "count: 33 in total across 3 values (mean 11).",
    "Highest: 12 (Feb); lowest: 10 (Jan).",
    "From Jan to Mar it rose 10%.",
  ]);
});

test("explainChart – column chart staying roughly level", () => {
  const result = explainChart({
    kind: "column",
    labels: ["Jan", "Feb", "Mar"],
    series: [{ name: "count", values: [10, 10.5, 10.2] }],
  });
  assert.deepEqual(result, [
    "count: 30.7 in total across 3 values (mean 10.23).",
    "Highest: 10.5 (Feb); lowest: 10 (Jan).",
    "From Jan to Mar it stayed roughly level.",
  ]);
});

test("explainChart – single value column", () => {
  const result = explainChart({
    kind: "column",
    labels: ["Jan"],
    series: [{ name: "count", values: [5] }],
  });
  assert.deepEqual(result, [
    "count: 5 in total across 1 value (mean 5).",
    "Highest: 5 (Jan); lowest: 5 (Jan).",
  ]);
});

test("explainChart – two‑value column", () => {
  const result = explainChart({
    kind: "column",
    labels: ["Jan", "Feb"],
    series: [{ name: "count", values: [10, 20] }],
  });
  assert.deepEqual(result, [
    "count: 30 in total across 2 values (mean 15).",
    "Highest: 20 (Feb); lowest: 10 (Jan).",
  ]);
});

test("explainChart – rising column with three labels", () => {
  const result = explainChart({
    kind: "column",
    labels: ["a", "b", "c"],
    series: [{ name: "count", values: [100, 200, 300] }],
  });
  assert.deepEqual(result, [
    "count: 600 in total across 3 values (mean 200).",
    "Highest: 300 (c); lowest: 100 (a).",
    "From a to c it rose 200%.",
  ]);
});

test("explainChart – falling column with three labels", () => {
  const result = explainChart({
    kind: "column",
    labels: ["a", "b", "c"],
    series: [{ name: "count", values: [1000, 500, 250] }],
  });
  assert.deepEqual(result, [
    "count: 1,750 in total across 3 values (mean 583).",
    "Highest: 1,000 (a); lowest: 250 (c).",
    "From a to c it fell 75%.",
  ]);
});

test("explainChart – small decimal column", () => {
  const result = explainChart({
    kind: "column",
    labels: ["a", "b", "c"],
    series: [{ name: "count", values: [0.1, 0.2, 0.3] }],
  });
  assert.deepEqual(result, [
    "count: 0.6 in total across 3 values (mean 0.2).",
    "Highest: 0.3 (c); lowest: 0.1 (a).",
    "From a to c it rose 200%.",
  ]);
});

test("explainChart – integer column with three labels", () => {
  const result = explainChart({
    kind: "column",
    labels: ["a", "b", "c"],
    series: [{ name: "count", values: [10, 20, 30] }],
  });
  assert.deepEqual(result, [
    "count: 60 in total across 3 values (mean 20).",
    "Highest: 30 (c); lowest: 10 (a).",
    "From a to c it rose 200%.",
  ]);
});

test("explainChart – column without explicit labels", () => {
  const result = explainChart({
    kind: "column",
    series: [{ name: "count", values: [10, 20, 30] }],
  });
  assert.deepEqual(result, [
    "count: 60 in total across 3 values (mean 20).",
    "Highest: 30; lowest: 10.",
    "From the first to the last it rose 200%.",
  ]);
});

test("explainChart – scatter positive strong", () => {
  const result = explainChart({
    kind: "scatter",
    x: [1, 2, 3, 4],
    series: [{ name: "y", values: [2, 4, 6, 8] }],
    xLabel: "depth",
  });
  assert.deepEqual(result, [
    "4 points. A strong positive relationship between depth and y (r = 1.00).",
  ]);
});

test("explainChart – scatter negative strong with yLabel", () => {
  const result = explainChart({
    kind: "scatter",
    x: [1, 2, 3, 4],
    series: [{ name: "y", values: [8, 6, 4, 2] }],
    xLabel: "depth",
    yLabel: "height",
  });
  assert.deepEqual(result, [
    "4 points. A strong negative relationship between depth and height (r = -1.00).",
  ]);
});

test("explainChart – scatter moderate positive", () => {
  const result = explainChart({
    kind: "scatter",
    x: [1, 2, 3, 4],
    series: [{ name: "y", values: [1, 3, 2, 4] }],
  });
  assert.deepEqual(result, [
    "4 points. A strong positive relationship between x and y (r = 0.80).",
  ]);
});

test("explainChart – scatter no relationship", () => {
  const result = explainChart({
    kind: "scatter",
    x: [1, 2, 3, 4],
    series: [{ name: "y", values: [1, 1, 1, 1] }],
  });
  assert.deepEqual(result, [
    "4 points. No clear relationship between x and y (r = 0.00).",
  ]);
});