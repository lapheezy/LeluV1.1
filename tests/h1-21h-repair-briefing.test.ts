/**
 * ==========================================================
 * H1.21H part 10 — SHE MUST SEE THE ERROR SHE CAUSED
 *
 * Her revision added one `}` too many and the run only said "syntax, test,
 * typecheck". These tests pin the briefing: the compiler's message, the file,
 * the line, the column, ten lines around it as the file now stands, her own
 * diff with the failing line marked, and the smallest thing to do.
 * ==========================================================
 */

import test from "node:test";
import assert from "node:assert/strict";

import { errorBriefing, markDiffAtLines, parseCheckErrors } from "../src/core/engineering/InternalEngineeringWorkflow";

const TSC_OUTPUT =
  "\u001b[96msrc/core/engineering/InternalEngineeringWorkflow.ts\u001b[0m:\u001b[93m1077\u001b[0m:\u001b[93m1\u001b[0m - \u001b[91merror\u001b[0m\u001b[90m TS1128: \u001b[0mDeclaration or statement expected.";

const NODE_OUTPUT = "src/core/engineering/ProjectEdit.ts:70:1: Declaration or statement expected.";

const BAD_FILE = [
  "export function one(): number {", // 1
  "  return 1;", // 2
  "}", // 3
  "}", // 4 <- the extra brace
  "export function two(): number {", // 5
  "  return 2;", // 6
  "}", // 7
].join("\n");

const DIFF = [
  "diff --git a/src/x.ts b/src/x.ts",
  "--- a/src/x.ts",
  "+++ b/src/x.ts",
  "@@ -10,6 +10,7 @@",
  "   const first = 1;",
  "+  }",
  "   const second = 2;",
].join("\n");

test("the compiler's message, file, line and column are read from both shapes", () => {
  const [tscError] = parseCheckErrors(TSC_OUTPUT);
  assert.equal(tscError.path, "src/core/engineering/InternalEngineeringWorkflow.ts");
  assert.equal(tscError.line, 1077);
  assert.equal(tscError.column, 1);
  assert.match(tscError.message, /TS1128/);
  assert.match(tscError.message, /Declaration or statement expected/);

  const [nodeError] = parseCheckErrors(NODE_OUTPUT);
  assert.equal(nodeError.path, "src/core/engineering/ProjectEdit.ts");
  assert.equal(nodeError.line, 70);
  assert.equal(nodeError.column, 1);
});

test("the briefing shows ten lines around the error, her diff and the smallest fix", () => {
  const briefing = errorBriefing(
    { "src/core/engineering/ProjectEdit.ts": BAD_FILE, "src/x.ts": BAD_FILE },
    { syntax: NODE_OUTPUT, typecheck: TSC_OUTPUT, test: "" },
    DIFF,
  );
  assert.match(briefing, /THE ERROR YOU CAUSED/);
  assert.match(briefing, /FILE src\/core\/engineering\/ProjectEdit\.ts, LINE 70, COLUMN 1/);
  assert.match(briefing, /THE COMPILER SAYS: Declaration or statement expected\./);
  assert.match(briefing, /10 LINES AROUND LINE 70/);
  assert.match(briefing, /YOUR OWN LAST DIFF/);
  assert.match(briefing, /SMALLEST edit/);
  assert.match(briefing, /Return ONE edit only/);
});

test("the failing line of her own diff is marked", () => {
  const marked = markDiffAtLines(DIFF, "src/x.ts", [11]);
  assert.match(marked, /\n>>> \+.*\}/, "the added brace is marked");
  assert.match(marked, /\n\s+const first = 1;/);
});
