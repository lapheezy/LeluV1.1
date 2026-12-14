/**
 * ==========================================================
 * H1.21H PART 14 — A QUOTE IS NOT A REFUSAL
 *
 * Measured in part 13: she chose a real defect in `OpenCodeBackend.run()`,
 * quoted lines 80-84 as they already read in her FIRST edit, and the whole set
 * was refused for it, so her real edit never ran. A range that reads exactly as
 * its replacement is a confirmation now, and the rest of the set applies.
 *
 * The guarantee that mattered stays: a set that writes nothing is refused.
 * ==========================================================
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { applyGeneratedEdits } from "../src/core/engineering/InternalEngineeringWorkflow";

const FILE_A = ["one", "two", "three", ""].join("\n");

function files(content = FILE_A): Record<string, string> {
  return { "src/a.ts": content };
}

describe("a no-op quote inside an edit set", () => {
  it("applies the real edit that follows it", () => {
    /* The first edit quotes line 2 back; the second changes line 2. */
    const applied = applyGeneratedEdits(files(), [
      { path: "src/a.ts", lineFrom: 2, lineTo: 2, replaceLines: "two" },
      { path: "src/a.ts", lineFrom: 2, lineTo: 2, replaceLines: "TWO" },
    ]);
    assert.equal(applied.ok, true, applied.ok ? "" : applied.error);
    if (!applied.ok) return;
    assert.deepEqual(applied.files.map((file) => file.path), ["src/a.ts"]);
    assert.equal(applied.files[0].content, "one\nTWO\nthree\n");
  });

  it("applies the real edit when the quote is followed by a new file", () => {
    const applied = applyGeneratedEdits(files(), [
      { path: "src/a.ts", lineFrom: 1, lineTo: 1, replaceLines: "one" },
      { path: "src/a.ts", lineFrom: 3, lineTo: 3, replaceLines: "THREE" },
      { path: "tests/a.test.ts", create: 'import test from "node:test";\n' },
    ]);
    assert.equal(applied.ok, true, applied.ok ? "" : applied.error);
    if (!applied.ok) return;
    assert.deepEqual(applied.files.map((file) => file.path).sort(), ["src/a.ts", "tests/a.test.ts"]);
    assert.equal(applied.files.find((file) => file.path === "src/a.ts")?.content, "one\ntwo\nTHREE\n");
  });

  it("still refuses a set that writes nothing, and names the ranges", () => {
    const applied = applyGeneratedEdits(files(), [
      { path: "src/a.ts", lineFrom: 1, lineTo: 1, replaceLines: "one" },
      { path: "src/a.ts", lineFrom: 3, lineTo: 3, replaceLines: "three" },
    ]);
    assert.equal(applied.ok, false);
    if (applied.ok) return;
    assert.match(applied.error, /changes nothing/);
    assert.match(applied.error, /lines 1-1 of src\/a\.ts/);
    assert.match(applied.error, /lines 3-3 of src\/a\.ts/);
    assert.match(applied.error, /Nothing was applied from this edit set/);
  });

  it("leaves the rest of every other refusal alone", () => {
    const stale = applyGeneratedEdits(files(), [
      { path: "src/a.ts", lineFrom: 2, lineTo: 2, replaceLines: "two" },
      {
        path: "src/a.ts",
        lineFrom: 2,
        lineTo: 2,
        replaceLines: "TWO",
        expectFirst: "two hundred",
      },
    ]);
    assert.equal(stale.ok, false);
    if (stale.ok) return;
    assert.match(stale.error, /source has changed since it was read/);
  });
});
