/**
 * PART 36 — the lesson store and the trial scorer.
 *
 * These tests pin the parts that must not drift between arms: the lesson text
 * and its ceiling, the requirement sentences a brief is scored against, and
 * the five checks a written test file is scored on. They do not call a model
 * and they do not run a copy; the trial itself is measured by the script.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { LESSON_09, MAX_LESSON_CHARS, lessonText } from "../src/core/engineering/LessonStore";
import {
  briefOf,
  buildStatedProbe,
  buildTrialPrompt,
  contractBrief,
  expectedLines,
  exportsOf,
  extractTestFile,
  importLine,
  mineTask,
  parseStatedLine,
  parseStatedProbeImport,
  parseStatedProbeOutput,
  scoreExecutedLines,
  testFileComplete,
  quotedStrings,
  requirementSentences,
  scoreStatedLines,
  scoreTestFile,
  type MinedTask,
} from "../src/core/engineering/LessonTrial";

test("lesson-09 is short enough to inject, and prints the skeleton first", () => {
  const text = lessonText(LESSON_09);
  assert.ok(text.length <= MAX_LESSON_CHARS, `lesson is ${text.length} characters`);
  assert.ok(text.startsWith("LESSON lesson-09"));
  assert.ok(text.includes('import test from "node:test";'));
  assert.ok(text.includes('import assert from "node:assert/strict";'));
  assert.ok(text.includes("// import type {"));
  assert.equal(LESSON_09.steps.length, 5);
  for (const [index, step] of LESSON_09.steps.entries()) assert.ok(text.includes(`${index + 1}. ${step}`));
  assert.ok(text.includes("REJECTED") && text.includes("ACCEPTED"));
});

test("the brief drops the tooling footer, which is not a requirement", () => {
  const brief = briefOf("Subject line\n\nA sentence.\n\nGenerated with Codebuff 🤖\nCo-Authored-By: Codebuff <noreply@codebuff.com>");
  assert.equal(brief, "Subject line\n\nA sentence.");
});

test("exports are read as values and types, separately", () => {
  const { exports, types, defaultExport } = exportsOf(
    'export interface Request { id: string }\nexport type Kind = "a" | "b";\nexport function parse(text: string): string { return text; }\nexport const LIMIT = 3;\nexport default class Store {}\n',
  );
  assert.deepEqual(types, ["Request", "Kind"]);
  assert.deepEqual(exports, ["parse", "LIMIT"]);
  assert.equal(defaultExport, "Store");
});

test("a requirement sentence names the module's work; a bookkeeping sentence does not", () => {
  const moduleText = "export function parse(text: string): string { return text; }\n";
  const brief = [
    "Keep a quoted string whole",
    "",
    "parse() returned the raw text, so a quoted string kept its quotes. parse() must return the string without its quotes. Also adds the regression tests for this and the routing.",
  ].join("\n");
  const sentences = requirementSentences(brief, moduleText, "src/core/parse.ts");
  assert.equal(sentences.length, 3);
  assert.equal(sentences[0], "Keep a quoted string whole");
  assert.ok(sentences[1]!.startsWith("parse() returned"));
  assert.ok(sentences[2]!.startsWith("parse() must"));
});

test("a default export is named and imported as a default, not as a named export", () => {
  const { exports, types, defaultExport } = exportsOf('export default class Store {}\nexport interface Req { id: string }\n');
  assert.equal(defaultExport, "Store");
  assert.deepEqual(exports, []);
  assert.deepEqual(types, ["Req"]);
  const own: MinedTask = {
    ...task,
    path: "src/core/spatial/SpatialRevealIntent.ts",
    exports: [],
    defaultExport: "SpatialRevealIntent",
    types: ["SpatialRevealRequest"],
  };
  assert.equal(importLine(own), 'import SpatialRevealIntent from "../src/core/spatial/SpatialRevealIntent";');
});

test("quoted strings are taken whole and once", () => {
  assert.deepEqual(quotedStrings('It read "a b" and \'c d\' and "a b".'), ["a b", "c d"]);
});

const task: MinedTask = {
  id: "task-x",
  fix: "f".repeat(40),
  parent: "p".repeat(40),
  path: "src/core/parse.ts",
  testPath: "tests/parse.test.ts",
  brief: 'parse() must return "a b" without its quotes.',
  parentText: "export function parse(text: string): string { return text; }\n",
  fixText: "export function parse(text: string): string { return text.replace(/\"/g, \"\"); }\n",
  exports: ["parse"],
  types: [],
  requirements: ['parse() must return "a b" without its quotes.'],
};

test("a test file that follows all five steps scores 5/5", () => {
  const text = [
    'import test from "node:test";',
    'import assert from "node:assert/strict";',
    'import { parse } from "./parse";',
    "",
    "// 1. parse() must return \"a b\" without its quotes.",
    'test("1. a quoted string loses its quotes", () => {',
    '  assert.equal(parse(\'"a b"\'), "a b");',
    "});",
  ].join("\n");
  const score = scoreTestFile(task, text, true);
  assert.equal(score.score, 5);
  assert.equal(score.pass, true);
});

test("a missing number, a missing quoted string or a type on a value import each cost one point", () => {
  const noNumber = [
    'import test from "node:test";',
    'import assert from "node:assert/strict";',
    'import { parse } from "./parse";',
    'test("a quoted string loses its quotes", () => {',
    '  assert.equal(parse(\'"a b"\'), "a b");',
    "});",
  ].join("\n");
  assert.equal(scoreTestFile(task, noNumber, true).score, 3);

  const noString = [
    "// 1. the sentence",
    'import test from "node:test";',
    'test("1. it works", () => { assert.equal(parse("x"), "x"); });',
  ].join("\n");
  assert.equal(scoreTestFile(task, noString, true).checks.strings, false);

  const typed: MinedTask = { ...task, types: ["Request"] };
  const valueImport = [
    "// 1. the sentence",
    'import test from "node:test";',
    'import { parse, Request } from "./parse";',
    'test("1. it works", () => { assert.equal(parse(\'"a b"\'), "a b"); });',
  ].join("\n");
  assert.equal(scoreTestFile(typed, valueImport, true).checks.importType, false);
  const typeImport = valueImport.replace('import { parse, Request } from "./parse";', 'import { parse } from "./parse";\nimport type { Request } from "./parse";');
  assert.equal(scoreTestFile(typed, typeImport, true).checks.importType, true);
});

test("a file that is not red on the broken copy cannot pass", () => {
  const text = [
    "// 1. parse() must return \"a b\" without its quotes.",
    'import test from "node:test";',
    'import assert from "node:assert/strict";',
    'import { parse } from "./parse";',
    'test("1. a quoted string loses its quotes", () => { assert.equal(parse(\'"a b"\'), "a b"); });',
  ].join("\n");
  const score = scoreTestFile(task, text, false);
  assert.equal(score.pass, false);
  assert.equal(score.score, 4);
});

test("the reply's first fenced block is the test file", () => {
  assert.equal(extractTestFile("Here it is:\n```ts\nimport test from \"node:test\";\n```\nDone."), 'import test from "node:test";');
  assert.equal(extractTestFile("import test from \"node:test\";"), 'import test from "node:test";');
});

test("a real commit pair mines into a task with its brief and its own test", () => {
  const mined = mineTask(process.cwd(), "0b576c3a", "src/core/router/ToolMarkup.ts", "task-10");
  assert.equal(mined.path, "src/core/router/ToolMarkup.ts");
  assert.equal(mined.testPath, "tests/cognition-context-routing.test.ts");
  assert.notEqual(mined.parent, mined.fix);
  assert.ok(mined.parentText.includes("isRawToolMarkup"));
  assert.ok(!mined.parentText.includes("bareActionTool"));
  assert.ok(mined.fixText.includes("bareActionTool"));
  assert.equal(mined.requirements.length, 3);
  assert.equal(mined.requirements[0], "Never show a tool-call payload as her answer, whichever tool it names");
  assert.ok(mined.brief.includes("Never show a tool-call payload"));
});

test("a reply cut at the token ceiling is not accepted as a complete test file", () => {
  const complete = '```ts\nimport test from "node:test";\ntest("a", () => { assert.ok(1); });\n```';
  assert.equal(testFileComplete(complete), true);
  const cut = '```ts\nimport test from "node:test";\ntest("a", () => { assert.ok("x`.length);\n';
  assert.equal(testFileComplete(cut), false);
  const cutBrace = '```ts\nimport test from "node:test";\ntest("a", () => { assert.ok(1);';
  assert.equal(testFileComplete(cutBrace), false);
});

/* ------------------------- PART 38 — stated lines ------------------------- */

test("PART 38: stated lines are copied from the test's own assertions, with arguments and expected value", () => {
  const testText = [
    'test("duration", () => {',
    "  assert.equal(formatDuration(60000), '1m 0s');",
    '  assert.strictEqual(formatDuration(119500), "1m 59s");',
    "  assert.equal(other(1), 2);",
    "});",
  ].join("\n");
  assert.deepEqual(expectedLines(testText, ["formatDuration"]), [
    "formatDuration(60000) -> '1m 0s'",
    'formatDuration(119500) -> "1m 59s"',
  ]);
});

test("PART 38: a trial scores only the stated lines, and a line passes only when its exact call and value are asserted", () => {
  const stated = ["formatDuration(60000) -> '1m 0s'", "formatDuration(119500) -> '1m 59s'"];
  const testText = [
    'import assert from "node:assert/strict";',
    'import { formatDuration } from "../src/core/parse";',
    'test("stated", () => {',
    '  assert.equal(formatDuration(60000), "1m 0s");',
    "  assert.strictEqual(formatDuration(119500), '1m 59s');",
    "});",
  ].join("\n");
  const all = scoreStatedLines(stated, testText, true);
  assert.equal(all.total, 2);
  assert.equal(all.score, 2);
  assert.equal(all.pass, true);
  assert.deepEqual(all.lines.map((line) => line.passed), [true, true]);

  const one = scoreStatedLines(stated, 'assert.equal(formatDuration(60000), "1m 0s");', true);
  assert.equal(one.score, 1);
  assert.equal(one.pass, false);
  assert.deepEqual(one.lines.map((line) => line.passed), [true, false]);

  const wrongValue = scoreStatedLines(stated, 'assert.equal(formatDuration(60000), "1m 60s");', true);
  assert.equal(wrongValue.score, 0);
  assert.equal(wrongValue.pass, false);

  const notRedGreen = scoreStatedLines(stated, testText, false);
  assert.equal(notRedGreen.score, 2);
  assert.equal(notRedGreen.pass, false);
});

test("PART 40: a stated line parses into function, arguments and literal expected value", () => {
  const parsed = parseStatedLine("formatDuration(60000) -> '1m 0s'");
  assert.deepEqual(parsed, { call: "formatDuration(60000)", fn: "formatDuration", args: "60000", expected: "'1m 0s'" });
  const object = parseStatedLine('isExecutionEvent({ type: "tool_started", taskId: "t" } as never) -> true');
  assert.equal(object?.fn, "isExecutionEvent");
  assert.equal(object?.args, '{ type: "tool_started", taskId: "t" } as never');
  assert.equal(object?.expected, "true");
});

test("PART 40: the probe imports the module and calls the function, never reading a test file's text", () => {
  const probe = buildStatedProbe(task, ['parse("a b") -> \'a b\'']);
  assert.ok(probe.includes('import("../src/core/parse")'));
  assert.ok(probe.includes('mod["parse"]("a b")'));
  assert.ok(probe.includes("const expected = 'a b';"));
  assert.ok(probe.includes("STATED_PROBE="));
  assert.ok(!probe.includes("assert"));
});

test("PART 40: executed rows score each line by the returned value and the red/green check", () => {
  const stated = ["formatDuration(60000) -> '1m 0s'", "formatDuration(119500) -> '1m 59s'"];
  const output = [
    "noise",
    'STATED_PROBE=[{"index":1,"passed":true,"actual":"1m 0s","expected":"1m 0s"},{"index":2,"passed":false,"actual":"1m 60s","expected":"1m 59s"}]',
    "",
  ].join("\n");
  const rows = parseStatedProbeOutput(output);
  assert.ok(rows && rows.length === 2);
  const partial = scoreExecutedLines(stated, rows, true);
  assert.equal(partial.score, 1);
  assert.equal(partial.total, 2);
  assert.equal(partial.pass, true, "the trial passes from the red/green test exit, not from the line count");
  assert.equal(partial.lines[0]!.passed, true);
  assert.equal(partial.lines[1]!.passed, false);
  assert.match(partial.lines[0]!.detail, /returned .*1m 0s.*; expected .*1m 0s/);

  const allPass = scoreExecutedLines(stated, rows?.map((row) => ({ ...row, passed: true })) ?? null, true);
  assert.equal(allPass.score, 2);
  assert.equal(allPass.pass, true);
  const notRedGreen = scoreExecutedLines(stated, rows?.map((row) => ({ ...row, passed: true })) ?? null, false);
  assert.equal(notRedGreen.pass, false);
  const noProbe = scoreExecutedLines(stated, null, true, "probe did not print a result");
  assert.equal(noProbe.score, 0);
  assert.equal(noProbe.pass, false);
});

test("PART 38: the contract brief states the lines and the writer's prompt contains them exactly", () => {
  const testText = [
    'import { parse } from "../src/core/parse";',
    "  assert.equal(parse('\"a b\"'), 'a b');",
  ].join("\n");
  const contract = contractBrief(task, testText);
  assert.deepEqual(contract.expectedLines, ["parse('\"a b\"') -> 'a b'"]);
  assert.ok(contract.brief.includes("parse('\"a b\"') -> 'a b'"));
  const briefed: MinedTask = { ...task, brief: contract.brief, expectedLines: contract.expectedLines };
  const prompt = buildTrialPrompt(briefed);
  for (const line of contract.expectedLines) assert.ok(prompt.includes(line), `prompt is missing ${line}`);
});

test("PART 41: the contract brief names the module path and called exports at the top and takes self-contained override lines", () => {
  const lines = [
    'parse({ text: "a b", kind: "plain" }) -> "a b"',
    'parse({ text: "c d", kind: "plain" }) -> "c d"',
  ];
  const testText = [
    'import { parse } from "../src/core/parse";',
    "  assert.equal(parse('\"stale\"'), 'stale');",
  ].join("\n");
  const contract = contractBrief(task, testText, lines);
  assert.deepEqual(contract.expectedLines, lines);
  assert.ok(
    contract.brief.startsWith(
      "The module path is src/core/parse.ts. The stated lines call these exported names from the good copy: parse (lines 1, 2).",
    ),
  );
  assert.ok(contract.brief.includes(lines[0]!));
  assert.ok(!contract.brief.includes("stale"));
  const briefed: MinedTask = { ...task, brief: contract.brief, expectedLines: contract.expectedLines };
  const prompt = buildTrialPrompt(briefed);
  for (const line of lines) assert.ok(prompt.includes(line), `prompt is missing ${line}`);
  assert.throws(() => contractBrief(task, testText, ["missing(1) -> true"]), /not exported/);
});

test("PART 41: the probe reports whether the module imported, and the marker parses", () => {
  const probe = buildStatedProbe(task, ['parse("a b") -> \'a b\'']);
  assert.ok(probe.includes('STATED_PROBE_IMPORT=ok'));
  assert.ok(probe.includes('STATED_PROBE_IMPORT=failed: '));
  assert.deepEqual(parseStatedProbeImport("STATED_PROBE_IMPORT=ok\nSTATED_PROBE=[]"), { ok: true });
  const failed = parseStatedProbeImport("noise\nSTATED_PROBE_IMPORT=failed: boom");
  assert.equal(failed?.ok, false);
  assert.equal(failed?.error, "boom");
  assert.equal(parseStatedProbeImport("no marker"), null);
});
