import assert from "node:assert/strict";
import test from "node:test";
import { markerHits } from "../plugins/labEngine.js";

test("markerHits returns empty array for no files", () => {
  const result = markerHits([], ".");
  assert.deepStrictEqual(result, []);
});
