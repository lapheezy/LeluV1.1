/**
 * ==========================================================
 * H1.21G — TASK C'S TWO FAILURES BECOME THE REGRESSION CASE
 *
 * Task C was failed twice the same way: the source edit was right, the
 * regression test was inserted one level too deep (inside an existing test),
 * the test command exited 0, and the run was accepted. Her edit tool replaced a
 * numbered line range and could not express "after", so the only place the new
 * top-level test could go was inside a range that already existed.
 *
 * These tests use her real line — `assert.equal(second.alreadyPresent, false);`
 * — inside that nested position and prove the pipeline now refuses it:
 *
 *   • the pure gate names the nesting and the line;
 *   • the REAL workflow, with a green test command, does not accept the run;
 *   • a no-op / reversed range is refused by name, so an edit set is never
 *     silently discarded or partially applied;
 *   • the applier never drops a requested path it did not write.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";

import {
  addedLines,
  testBlocks,
  verifyChangedTestAssertions,
  stripForScan,
} from "../src/core/engineering/TestAcceptance.ts";
import {
  applyGeneratedEdits,
  runInternalEngineering,
  type CheckResult,
  type CopyFactory,
  type DiffEntry,
  type IsolatedCopy,
} from "../src/core/engineering/InternalEngineeringWorkflow.ts";
import { applyReplacement, type VerifiedAnchor } from "../src/core/selfdev/EvidenceAnchor.ts";
import type { CandidateFile } from "../src/core/selfdev/VerifiedState.ts";
import type { ReasonFn, ReasonRequest, ReasonResult } from "../src/core/engineering/InternalEngineeringReasoner.ts";
import { unifiedPatch } from "../plugins/lineDiff.ts";
import { selectApplyTargets } from "../plugins/nodeAdapters.ts";

/* ------------------------------------------------------------------ */
/* The fixture: an existing test, and H1.21G's assertion inside it.    */
/* ------------------------------------------------------------------ */

const BEFORE_TEST_FILE = [
  'import assert from "node:assert/strict";',
  'import test from "node:test";',
  "",
  'test("the existing continuation restore", () => {',
  "  assert.equal(first.alreadyPresent, false);",
  "});",
  "",
].join("\n");

/* Her real second failure: the new assertion sits inside the EXISTING test. */
const NESTED_TEST_FILE = [
  'import assert from "node:assert/strict";',
  'import test from "node:test";',
  "",
  'test("the existing continuation restore", () => {',
  "  assert.equal(first.alreadyPresent, false);",
  "  assert.equal(second.alreadyPresent, false);",
  "});",
  "",
].join("\n");

const TOP_LEVEL_TEST_FILE = [
  'import assert from "node:assert/strict";',
  'import test from "node:test";',
  "",
  'test("the existing continuation restore", () => {',
  "  assert.equal(first.alreadyPresent, false);",
  "});",
  "",
  'test("a waiter on a failed shared restore is not told it was already present", () => {',
  "  assert.equal(second.alreadyPresent, false);",
  "});",
  "",
].join("\n");

test("a test added one level inside an existing test is refused by name, with its line", () => {
  const outcome = verifyChangedTestAssertions({
    originals: { "tests/continuation-idempotence-h1-21g.test.ts": BEFORE_TEST_FILE },
    files: [{ path: "tests/continuation-idempotence-h1-21g.test.ts", text: NESTED_TEST_FILE }],
    testFiles: ["tests/continuation-idempotence-h1-21g.test.ts"],
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.ok === false ? outcome.refusal.code : "", "inside-existing-test");
  const refusal = outcome.ok === false ? outcome.refusal : null;
  assert.equal(refusal?.path, "tests/continuation-idempotence-h1-21g.test.ts");
  assert.match(refusal?.detail ?? "", /one level too deep/);
  assert.match(refusal?.detail ?? "", /assert\.equal\(second\.alreadyPresent, false\)/);
});

test("control: the same assertion as a top-level test is accepted, so the gate is not a blanket refusal", () => {
  const outcome = verifyChangedTestAssertions({
    originals: { "tests/continuation-idempotence-h1-21g.test.ts": BEFORE_TEST_FILE },
    files: [{ path: "tests/continuation-idempotence-h1-21g.test.ts", text: TOP_LEVEL_TEST_FILE }],
    testFiles: ["tests/continuation-idempotence-h1-21g.test.ts"],
  });
  assert.equal(outcome.ok, true, outcome.ok ? "" : outcome.refusal.detail);
  assert.equal(outcome.ok === true ? outcome.assertions : 0, 1);
});

test("the structure scan sees the real blocks, and a changed test with no new assertion proves nothing", () => {
  assert.deepEqual(
    testBlocks(NESTED_TEST_FILE).map((block) => ({ line: block.line, endLine: block.endLine, nested: block.nested })),
    [{ line: 4, endLine: 7, nested: false }],
  );
  const nested = testBlocks(
    [
      'test("outer", () => {',
      '  test("inner", () => {',
      "    assert.equal(second.alreadyPresent, false);",
      "  });",
      "});",
      "",
    ].join("\n"),
  );
  assert.deepEqual(nested.map((block) => block.nested), [false, true]);

  const noAssertion = verifyChangedTestAssertions({
    originals: { "tests/x.test.ts": 'import test from "node:test";\n' },
    files: [{ path: "tests/x.test.ts", text: `${TOP_LEVEL_TEST_FILE}` }],
    testFiles: ["tests/x.test.ts"],
  });
  assert.equal(noAssertion.ok, true, "an added test with an assertion is accepted");

  const commentOnly = verifyChangedTestAssertions({
    originals: { "tests/y.test.ts": 'test("a", () => {\n});\n' },
    files: [{ path: "tests/y.test.ts", text: 'test("a", () => {\n  // assert.equal(1, 2);\n});\n' }],
    testFiles: ["tests/y.test.ts"],
  });
  assert.equal(commentOnly.ok, false);
  assert.equal(commentOnly.ok === false ? commentOnly.refusal.code : "", "no-added-assertion");
  assert.match(stripForScan('const s = "{ not a brace"; // } too\n'), /const s = /);
  assert.deepEqual(addedLines("a\nb\n", "a\nb\nc\n"), [{ line: 3, text: "c" }]);
});

/* ------------------------------------------------------------------ */
/* The REAL workflow: a green test command must not carry the run.     */
/* ------------------------------------------------------------------ */

const OBJECTIVE = "Give the continuation restore one place that tells a waiter the restore failed";

const SOURCE = ['export function describeRuntime(): string {', '  return "node-server";', "}", ""].join("\n");

function copyFactory(files: Record<string, string>): CopyFactory {
  return {
    async create(id) {
      const contents = new Map(Object.entries(files));
      const original = new Map(contents);
      const copy: IsolatedCopy = {
        id,
        root: `/isolated/${id}`,
        async read(path) {
          return contents.get(path) ?? null;
        },
        async write(path, content) {
          contents.set(path, content);
        },
        async list(prefix) {
          return [...contents.keys()].filter((path) => path.startsWith(`${prefix}/`));
        },
        async run(operation): Promise<CheckResult> {
          /* Every check passes: the acceptance may not rest on this. */
          return {
            ok: true,
            command: operation === "typecheck" ? "npx tsc -b --force" : `npx tsx --test ${operation}`,
            exitCode: 0,
            output: "",
            durationMs: 5,
          };
        },
        async diff(paths): Promise<DiffEntry[]> {
          return paths
            .filter((path) => contents.has(path))
            .map((path) => ({
              path,
              status: "modified" as const,
              addedLines: 1,
              removedLines: 1,
              patch: unifiedPatch(path, original.get(path) ?? "", contents.get(path) ?? ""),
            }));
        },
      };
      return copy;
    },
  };
}

function reasoner(answers: Array<Partial<ReasonResult>>): ReasonFn {
  let index = 0;
  return (async (_request: ReasonRequest): Promise<ReasonResult> => {
    const answer = answers[Math.min(index, answers.length - 1)] ?? {};
    index += 1;
    return {
      ok: answer.ok ?? true,
      text: answer.text ?? "",
      provider: answer.provider ?? "Groq",
      model: answer.model ?? "openai/gpt-oss-120b",
      durationMs: answer.durationMs ?? 10,
      ...(answer.error ? { error: answer.error } : {}),
    };
  }) as ReasonFn;
}

const json = (value: unknown) => "```json\n" + JSON.stringify(value) + "\n```";

const selection = json({
  files: ["src/core/engineering/Demo.ts", "tests/demo-engineering.test.ts"],
  issue: "A waiter on a failed shared restore is told it was already present.",
  plan: "Change the return to carry the restore's own outcome, and add the regression assertion.",
  tests: ["tests/demo-engineering.test.ts"],
});

const nestedImplementation = json({
  plan: "Fix the line and add the assertion inside the existing test.",
  edits: [
    {
      path: "src/core/engineering/Demo.ts",
      search: 'return "node-server";',
      replace: 'return "node-server (restore outcome reported)";',
    },
    {
      path: "tests/demo-engineering.test.ts",
      lineFrom: 5,
      lineTo: 5,
      replaceLines: "  assert.equal(first.alreadyPresent, false);\n  assert.equal(second.alreadyPresent, false);",
    },
  ],
  tests: ["tests/demo-engineering.test.ts"],
});

const FILES = {
  "src/core/engineering/Demo.ts": SOURCE,
  "tests/demo-engineering.test.ts": BEFORE_TEST_FILE,
};

test("the real workflow does not accept a green test command when the assertion is nested", async () => {
  const run = await runInternalEngineering(OBJECTIVE, {
    copyFactory: copyFactory(FILES),
    reason: reasoner([{ text: selection }, { text: nestedImplementation }]),
  });

  assert.equal(run.status, "failed", run.error ?? run.summary);
  /* The command itself passed — that is the trap this gate exists for. */
  const commandRecord = run.attribution.find((entry) => entry.action === "check.test");
  assert.match(commandRecord?.detail ?? "", /^passed:/);
  /* The old rule was `currentFiles > 0 && syntax.ok && testRun.ok && typecheck.ok`.
     Every one of those inputs was green, so the old rule would have accepted. */
  assert.equal(run.attribution.some((entry) => entry.action === "check.syntax" && /passed/.test(entry.detail)), true);
  assert.equal(run.attribution.some((entry) => entry.action === "check.typecheck" && /passed/.test(entry.detail)), true);
  const testStep = run.checks.find((check) => String(check.name) === "test");
  assert.equal(testStep?.ok, false, "the acceptance, not the exit code, decides the test step");
  const acceptance = run.attribution.filter((entry) => entry.action === "check.test-acceptance");
  assert.ok(acceptance.length >= 1, "the acceptance step ran and was recorded");
  assert.match(acceptance[0].detail, /one level too deep/);
  assert.match(acceptance[0].detail, /tests\/demo-engineering\.test\.ts:6/);
  assert.match(acceptance[0].detail, /existing test declared at line 4/);
  assert.equal(
    run.filesChanged.includes("tests/demo-engineering.test.ts"),
    true,
    "the nested test file was produced by the run — and still not accepted",
  );
});

/* ------------------------------------------------------------------ */
/* The edit set: never silently discarded, never partially applied.    */
/* ------------------------------------------------------------------ */

test("a range that quotes the file back is a confirmation, and a set of only confirmations is still refused", () => {
  const originals = {
    "src/a.ts": "one\ntwo\nthree\n",
    "tests/a.test.ts": 'import test from "node:test";\ntest("a", () => {\n  assert.ok(true);\n});\n',
  };

  /*
   * PART 14 CHANGED THIS RULE, DELIBERATELY. It used to be "one edit that
   * changes nothing refuses the whole set", and it cost her a real change: her
   * first edit quoted lines 80-84 as they already read, so her real edit to
   * `OpenCodeBackend.run()` never ran. A quote of the current lines is a
   * confirmation and the rest of the set applies. The guarantee that mattered —
   * a set that writes nothing never reports success — is asserted below.
   */
  const realPlusNoop = applyGeneratedEdits(originals, [
    { path: "src/a.ts", search: "two", replace: "TWO" },
    { path: "src/a.ts", lineFrom: 3, lineTo: 3, replaceLines: "three" },
  ]);
  assert.equal(realPlusNoop.ok, true, realPlusNoop.ok ? "" : realPlusNoop.error);
  if (realPlusNoop.ok) {
    assert.deepEqual(realPlusNoop.files.map((file) => file.path), ["src/a.ts"]);
    assert.equal(realPlusNoop.files[0].content, "one\nTWO\nthree\n");
  }

  const onlyConfirmations = applyGeneratedEdits(originals, [
    { path: "src/a.ts", lineFrom: 3, lineTo: 3, replaceLines: "three" },
  ]);
  assert.equal(onlyConfirmations.ok, false, "a set that writes nothing is still refused");
  assert.match(onlyConfirmations.ok ? "" : onlyConfirmations.error, /changes nothing/);
  assert.match(onlyConfirmations.ok ? "" : onlyConfirmations.error, /Nothing was applied from this edit set/);

  const searchNoop = applyGeneratedEdits(originals, [{ path: "src/a.ts", search: "two", replace: "two" }]);
  assert.equal(searchNoop.ok, false);
  assert.match(searchNoop.ok ? "" : searchNoop.error, /identical to the search text/);

  const reversed = applyGeneratedEdits(originals, [
    { path: "src/a.ts", lineFrom: 3, lineTo: 1, replaceLines: "replaced" },
  ]);
  assert.equal(reversed.ok, false);
  assert.match(reversed.ok ? "" : reversed.error, /is reversed \(it starts after it ends\)/);

  /* The inputs are pure: a refusal never mutates the bytes it was given. */
  assert.equal(originals["src/a.ts"], "one\ntwo\nthree\n");

  const good = applyGeneratedEdits(originals, [
    { path: "src/a.ts", lineFrom: 2, lineTo: 2, replaceLines: "TWO" },
    { path: "tests/a.test.ts", insertAfterLine: 4, text: 'test("b", () => {\n  assert.ok(true);\n});' },
  ]);
  assert.equal(good.ok, true, good.ok ? "" : good.error);
  assert.deepEqual(
    good.ok ? good.files.map((file) => file.path) : [],
    ["src/a.ts", "tests/a.test.ts"],
    "every edit that changes bytes is kept",
  );
});

test("a reversed anchor span is refused and the file set is returned untouched", () => {
  const text = BEFORE_TEST_FILE;
  const files: CandidateFile[] = [{ path: "tests/x.test.ts", text }];
  const anchor = {
    id: "A1",
    evidenceId: "E1",
    path: "tests/x.test.ts",
    line: 5,
    endLine: 2,
    text: "  assert.equal(first.alreadyPresent, false);",
    fileDigest: String(text.length),
    quoted: "assert.equal",
  } as unknown as VerifiedAnchor;

  const outcome = applyReplacement(files, anchor, { text: "  assert.equal(second.alreadyPresent, false);\n" }, (value) => String(value.length));
  assert.equal(outcome.ok, false);
  assert.equal(outcome.ok === false ? outcome.refusal.code : "", "out-of-range");
  assert.match(outcome.ok ? "" : outcome.refusal.detail, /reversed/);
  assert.equal(files[0].text, text, "a refused replacement writes nothing");
});

test("an apply never drops a requested path it did not write", () => {
  const changes = [{ path: "src/a.ts" }, { path: "src/b.ts" }];
  assert.deepEqual(
    selectApplyTargets(changes, ["src/a.ts"]).map((change) => change.path),
    ["src/a.ts"],
  );
  assert.throws(
    () => selectApplyTargets(changes, ["src/a.ts", "tests/missing.test.ts"]),
    /tests\/missing\.test\.ts is not a change in this workspace/,
  );
  assert.throws(() => selectApplyTargets([], []), /this workspace holds no change/);
});
