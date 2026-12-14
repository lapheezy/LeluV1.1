/**
 * ==========================================================
 * H1.21H part 7 — THE EDIT VALIDATOR BINDS NAMES TO THEIR SCOPE
 *
 * The validator refused a correct edit with "the replacement uses `whole`
 * before its declaration at line 1246". `whole` is a local inside
 * `budgetedWindows`; the edit was inside `applyGeneratedEdits`, which cannot
 * see it. The check collected every `const` in the file and ignored scope.
 *
 * These two tests pin both sides: a local of another function is none of this
 * check's business, and a real use-before-declaration in the same function is
 * still refused.
 * ==========================================================
 */

import test from "node:test";
import assert from "node:assert/strict";

import { applyGeneratedEdits, usesLaterDeclaration } from "../src/core/engineering/InternalEngineeringWorkflow";

const TWO_FUNCTIONS = [
  "export function first(flag: boolean): string {", // 1
  "  const label = flag ? 'yes' : 'no';", // 2
  "  return label;", // 3
  "}", // 4
  "", // 5
  "export function second(): string {", // 6
  "  const whole = 'x';", // 7
  "  return whole;", // 8
  "}", // 9
].join("\n");

const ONE_FUNCTION = [
  "export function third(): string {", // 1
  "  const early = 'a';", // 2
  "  return later;", // 3
  "  const later = 'x';", // 4
  "}", // 5
].join("\n");

test("a local of another function is not a use-before-declaration", () => {
  /* The edit sits inside `first`; `whole` is declared later, in `second`. */
  const later = usesLaterDeclaration(TWO_FUNCTIONS, 2, 2, "  const text = whole;");
  assert.equal(later, null, "a local of another function must not be reported");

  const outcome = applyGeneratedEdits(
    { "src/scope.ts": TWO_FUNCTIONS },
    [
      {
        path: "src/scope.ts",
        lineFrom: 2,
        lineTo: 2,
        replaceLines: "  const label = flag ? 'yes' : 'no';\n  const text = whole;",
      },
    ],
  );
  assert.equal(outcome.ok, true, outcome.ok ? "" : outcome.error);
});

test("a word in a comment or a string is not a use", () => {
  const prose = usesLaterDeclaration(TWO_FUNCTIONS, 3, 3, "  // creates are used first\n  return label + ' used';");
  assert.equal(prose, null, "prose must not look like a reference to a declaration");
});

test("a real use-before-declaration in the same function is still refused", () => {
  const later = usesLaterDeclaration(ONE_FUNCTION, 3, 3, "  return later.trim();");
  assert.deepEqual(later, { name: "later", line: 4 }, "the same function's later declaration is reported");

  const outcome = applyGeneratedEdits(
    { "src/scope.ts": ONE_FUNCTION },
    [{ path: "src/scope.ts", lineFrom: 3, lineTo: 3, replaceLines: "  return later.trim();" }],
  );
  assert.equal(outcome.ok, false, "a name used above its own declaration must be refused");
  assert.match(outcome.ok ? "" : outcome.error, /before its declaration at line 4/);
});
