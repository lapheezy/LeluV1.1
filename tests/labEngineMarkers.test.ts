import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { markerTotals } from "../plugins/labEngine";

test("markerTotals aggregates markerHits correctly", () => {
  const root = mkdtempSync(path.join(tmpdir(), "lab-"));
  try {
    writeFileSync(path.join(root, "a.ts"), "// TODO first\n// TODO second\n");
    writeFileSync(path.join(root, "b.ts"), "const x = 1;\n");
    writeFileSync(path.join(root, "c.md"), "TODO in markdown\n");
    const result = markerTotals(["a.ts", "b.ts", "c.md"], root);
    assert.deepStrictEqual(result, { files: 1, markers: 2 });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});