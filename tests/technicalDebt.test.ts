import assert from "node:assert/strict";
import test from "node:test";
import { countTechnicalDebtMarkers } from "../src/core/utils/technicalDebt";

test("countTechnicalDebtMarkers counts TODO and FIXME", () => {
  const lines = [
    "// TODO: fix this",
    "// FIXME: broken",
    "// XXX: hack",
    "// not implemented",
    "// placeholder",
    "// clean line",
  ];
  const count = countTechnicalDebtMarkers(lines);
  assert.equal(count, 6);
});

test("countTechnicalDebtMarkers is case-insensitive", () => {
  const lines = ["// todo: lowercase", "// FIXME: uppercase"];
  const count = countTechnicalDebtMarkers(lines);
  assert.equal(count, 2);
});

test("countTechnicalDebtMarkers returns 0 for clean code", () => {
  const lines = ["const x = 1;", "function foo() {}"];
  const count = countTechnicalDebtMarkers(lines);
  assert.equal(count, 0);
});