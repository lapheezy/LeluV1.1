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

import { applyGeneratedEdits, declaredBlocks, scanCode } from "../src/core/engineering/InternalEngineeringWorkflow";

test("a brace inside a template literal, a string or a comment opens no block", () => {
  const source = [
    "export function braces(): string {", // 1
    "  const t = `{ ${'x'.length} }`;", // 2
    "  // a comment with { and } and a // inside", // 3
    "  const u = 'a } in a string';", // 4
    "  return t + u;", // 5
    "}", // 6
    "", // 7
    "export function after(): number {", // 8
    "  return 1;", // 9
    "}", // 10
  ].join("\n");
  assert.deepEqual(
    declaredBlocks(source).map((block) => [block.name, block.from, block.to]),
    [
      ["braces", 1, 6],
      ["after", 8, 10],
    ],
  );
  const code = scanCode(source);
  assert.equal(code.split("\n").length, source.split("\n").length, "line breaks are preserved");
  assert.ok(!/in a string/.test(code), "string contents are blanked");
  assert.ok(!/a comment with/.test(code), "comment text is blanked");
  /* The expression inside ${} is real code and stays. */
  assert.ok(code.includes("length"), "the template expression stays");
});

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
