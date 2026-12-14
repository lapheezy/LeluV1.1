/**
 * H1.33 — two things the applier must not blame on the model.
 *
 * 1. A line range belongs to the file it was measured on. A range copied from a
 *    300-line file and sent with a 28-line file's path is refused with that
 *    reason, naming both files — not a line-count error on the wrong file.
 * 2. A replacement that opens a block keeps it closed. A one-statement body
 *    replacement still applies, and the file still parses.
 */

import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

import { applyGeneratedEdits, unbalancedEditRefusal } from "../src/core/engineering/InternalEngineeringWorkflow";

const SOURCE = "src/app/example.ts";
const TEST_FILE = "tests/example.test.ts";

/** A file with `lines` real lines, so a range can be measured on it. */
function filler(lines: number): string {
  return ["export const values = ["]
    .concat(Array.from({ length: lines - 3 }, (_, index) => `  ${index},`))
    .concat(["];", ""])
    .join("\n");
}

function parses(text: string): boolean {
  const file = ts.createSourceFile("check.ts", text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
  return (file.parseDiagnostics ?? []).length === 0;
}

test("a range measured on another file is refused by name, not by line count", () => {
  const longFile = filler(300);
  const shortFile = "// a 28-line test file\n".padEnd(28 * 12, "x\n");

  const verdict = applyGeneratedEdits(
    { [SOURCE]: longFile, [TEST_FILE]: shortFile },
    [
      {
        path: TEST_FILE,
        lineFrom: 148,
        lineTo: 150,
        replaceLines: "it('works', () => {});",
        measuredOn: SOURCE,
        measuredLines: 300,
      },
    ],
  );

  assert.equal(verdict.ok, false);
  if (verdict.ok) return;
  assert.match(verdict.error, /measured on src\/app\/example\.ts/);
  assert.match(verdict.error, /names tests\/example\.test\.ts/);
  assert.doesNotMatch(verdict.error, /outside this file/);
});

test("a file that changed under the edit is refused for that reason", () => {
  const edited = filler(40);

  const verdict = applyGeneratedEdits(
    { [SOURCE]: edited },
    [
      {
        path: SOURCE,
        lineFrom: 2,
        lineTo: 3,
        replaceLines: "  1,",
        measuredOn: SOURCE,
        measuredLines: 39,
      },
    ],
  );

  assert.equal(verdict.ok, false);
  if (verdict.ok) return;
  assert.match(verdict.error, /the file changed under the edit/);
  assert.match(verdict.error, /src\/app\/example\.ts/);
  assert.match(verdict.error, /39 lines/);
  assert.match(verdict.error, /40/);
});

test("a one-statement body replacement applies and keeps the closing brace", () => {
  const source = [
    "export function formatDuration(ms: number): string {",
    "  if (ms < 1000) return `${ms} ms`;",
    "  return `${Math.floor(ms / 60_000)}m`;",
    "}",
    "",
    "export function untouched(): number {",
    "  return 1;",
    "}",
    "",
  ].join("\n");

  const verdict = applyGeneratedEdits(
    { [SOURCE]: source },
    [
      {
        path: SOURCE,
        lineFrom: 2,
        lineTo: 3,
        replaceLines: "  if (ms >= 3_600_000) return `${Math.floor(ms / 3_600_000)}h 0m`;",
        measuredOn: SOURCE,
        measuredLines: source.split("\n").length,
      },
    ],
  );

  assert.equal(verdict.ok, true);
  if (!verdict.ok) return;
  const changed = verdict.files.find((file) => file.path === SOURCE);
  assert.ok(changed);
  assert.match(changed.content, /export function formatDuration/);
  assert.match(changed.content, /3_600_000/);
  assert.match(changed.content, /h 0m/);
  assert.match(changed.content, /export function untouched/);
  // The function still closes, and the file still parses.
  assert.equal(changed.content.split("{").length, changed.content.split("}").length);
  assert.equal(parses(changed.content), true);
  // The old balance guard no longer throws this fix away.
  assert.equal(unbalancedEditRefusal(verdict.files, { [SOURCE]: source }), "");
});

/**
 * H1.33 — the flat schema fills every field, and a filled field chooses nothing.
 *
 * Measured on the 7B lane: the grammar completed `create`, `insertAfterLine`,
 * `text`, `search` and `replace` on a plain line-range edit, with values
 * `"false"` and `-1`. The applier read `create` as a whole-file create and
 * refused it over the existing file, dropping a range she had picked correctly
 * (266-276, the real declaration of `formatDuration`).
 */
test("empty and placeholder fields do not change which form an edit uses", () => {
  const source = filler(400);
  const verdict = applyGeneratedEdits(
    { [SOURCE]: source },
    [
      {
        path: SOURCE,
        lineFrom: 397,
        lineTo: 399,
        replaceLines: "  changed,",
        measuredOn: SOURCE,
        measuredLines: 400,
        create: "false",
        insertAfterLine: -1,
        text: "",
        search: "",
        replace: "",
        holdsDeclaration: "body",
      },
    ],
  );

  assert.equal(verdict.ok, true, verdict.ok ? "" : verdict.error);
  if (!verdict.ok) return;
  const lines = verdict.files[0].content.split("\n");
  assert.equal(lines[396], "  changed,");
  assert.equal(lines.length, 398);
});
