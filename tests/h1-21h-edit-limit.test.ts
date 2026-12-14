/**
 * ==========================================================
 * H1.21H part 8 — THE UNIT OF REVIEW IS THE DECLARATION
 *
 * She was refused with "the range covers 245 lines, more than one reviewable
 * edit (60)" for a ten-line reorder inside a 257-line function. Replacing one
 * whole top-level declaration is one reviewable edit, whatever its length. A
 * multi-declaration rewrite is still refused.
 * ==========================================================
 */

import test from "node:test";
import assert from "node:assert/strict";

import { applyGeneratedEdits, declaredBlocks } from "../src/core/engineering/InternalEngineeringWorkflow";

const bigFunction = [
  "export function wide(): string {", // 1
  ...Array.from({ length: 120 }, (_entry, index) => `  const step${index + 1} = '${index + 1}';`), // 2-121
  "  return step1;", // 122
  "}", // 123
  "", // 124
  "export function small(): string {", // 125
  "  return 'small';", // 126
  "}", // 127
].join("\n");

test("one whole declaration may be replaced however long it is", () => {
  const block = declaredBlocks(bigFunction).find((entry) => entry.name === "wide");
  assert.ok(block, "the declaration is found");
  assert.ok(block.to - block.from + 1 > 60, "the declaration is longer than the old limit");

  const replacement = bigFunction
    .split("\n")
    .slice(block.from - 1, block.to)
    .map((line) => line.replace("const step1 = '1';", "const step1 = 'one';"))
    .join("\n");
  const outcome = applyGeneratedEdits({ "src/wide.ts": bigFunction }, [
    { path: "src/wide.ts", lineFrom: block.from, lineTo: block.to, replaceLines: replacement },
  ]);
  assert.equal(outcome.ok, true, outcome.ok ? "" : outcome.error);
});

test("a range across two declarations is still refused", () => {
  const outcome = applyGeneratedEdits({ "src/wide.ts": bigFunction }, [
    { path: "src/wide.ts", lineFrom: 1, lineTo: 127, replaceLines: "x" },
  ]);
  assert.equal(outcome.ok, false, "a file-wide rewrite must be refused");
  assert.match(outcome.ok ? "" : outcome.error, /more than one reviewable edit/);
});
