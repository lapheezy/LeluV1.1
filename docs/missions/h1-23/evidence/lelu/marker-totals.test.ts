import assert from "node:assert/strict";
import test from "node:test";
import { markerHits, markerTotals } from "../plugins/labEngine";

test("markerTotals matches aggregation of markerHits on empty input", () => {
  const files: string[] = [];
  const root = process.cwd();
  const hits = markerHits(files, root);
  const totals = markerTotals(files, root);
  assert.deepEqual(hits, []);
  assert.deepEqual(totals, { totalFiles: 0, totalMarkers: 0 });
});