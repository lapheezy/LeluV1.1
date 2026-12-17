/**
 * ==========================================================
 * H1.21H PART 17 — THE GATE REFUSES DROPPED ASSERTIONS
 *
 * Measured in cbf1d0aa: LÉLU replaced tests/SandboxFS.normalizePath.test.ts
 * (old: 3 tests, 12 assertions, "any .. returns empty"; new: 4 tests, 4
 * assertions) and the gate accepted it as "4 added assertions". The old test
 * file was not in `originals`, so the gate had no before bytes to compare.
 *
 * These tests pin the fixed gate: an existing test file that loses or changes
 * any test case or assertion is refused by name, and the run stops for a human
 * decision; adding new test cases or assertions is still accepted.
 * ==========================================================
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { verifyChangedTestAssertions } from "../src/core/engineering/TestAcceptance.ts";
import {
  runInternalEngineering,
  type CheckResult,
  type CopyFactory,
  type DiffEntry,
  type IsolatedCopy,
} from "../src/core/engineering/InternalEngineeringWorkflow.ts";
import type { ReasonFn, ReasonRequest, ReasonResult } from "../src/core/engineering/InternalEngineeringReasoner.ts";
import { unifiedPatch } from "../plugins/lineDiff.ts";

const PATH = "tests/SandboxFS.normalizePath.test.ts";

const OLD_TEST = [
  'import assert from "node:assert/strict";',
  'import test from "node:test";',
  'import { normalizePath } from "../src/core/engineering/SandboxFS";',
  "",
  'test("normalizePath rejects path traversal with .. segments", () => {',
  '  assert.equal(normalizePath("../../etc/passwd"), "");',
  '  assert.equal(normalizePath("a/../../b"), "");',
  '  assert.equal(normalizePath(".."), "");',
  '  assert.equal(normalizePath("a/b/../../../c"), "");',
  "});",
  "",
  'test("normalizePath normalizes valid paths", () => {',
  '  assert.equal(normalizePath("a/b/c"), "a/b/c");',
  '  assert.equal(normalizePath("./a/b"), "a/b");',
  '  assert.equal(normalizePath("/a/b"), "a/b");',
  '  assert.equal(normalizePath("a/./b"), "a/b");',
  '  assert.equal(normalizePath("a//b"), "a/b");',
  '  assert.equal(normalizePath("a/b/"), "a/b");',
  "});",
  "",
  'test("normalizePath handles backslashes", () => {',
  '  assert.equal(normalizePath("a\\\\b\\\\c"), "a/b/c");',
  '  assert.equal(normalizePath("a\\\\..\\\\b"), "");',
  "});",
  "",
].join("\n");

/* Her cbf1d0aa rewrite: 4 tests, 4 assertions, the old cases gone. */
const REWRITTEN_TEST = [
  'import { describe, it } from "node:test";',
  'import assert from "node:assert/strict";',
  'import { normalizePath } from "../src/core/engineering/SandboxFS";',
  "",
  'describe("normalizePath resolves .. segments correctly", () => {',
  '  it("resolves a/b/../c to a/c", () => {',
  '    assert.equal(normalizePath("a/b/../c"), "a/c");',
  "  });",
  '  it("clamps ../etc to empty (root)", () => {',
  '    assert.equal(normalizePath("../etc"), "");',
  "  });",
  '  it("resolves a/.. to empty (root)", () => {',
  '    assert.equal(normalizePath("a/.."), "");',
  "  });",
  '  it("resolves a/b/c/../.. to a", () => {',
  '    assert.equal(normalizePath("a/b/c/../.."), "a");',
  "  });",
  "});",
  "",
].join("\n");

/* The old file with one new test case appended: every old case is kept. */
const EXTENDED_TEST = [
  OLD_TEST.trimEnd(),
  "",
  'test("normalizePath resolves a/b/../c to a/c", () => {',
  '  assert.equal(normalizePath("a/b/../c"), "a/c");',
  "});",
  "",
].join("\n");

/* The old file with one existing assertion changed in place. */
const CHANGED_ASSERTION_TEST = OLD_TEST.replace(
  '  assert.equal(normalizePath("a\\\\..\\\\b"), "");',
  '  assert.equal(normalizePath("a\\\\..\\\\b"), "b");',
);

describe("the gate compares an existing test file before and after", () => {
  it("refuses the cbf1d0aa rewrite and names each removed assertion and test case", () => {
    const outcome = verifyChangedTestAssertions({
      originals: { [PATH]: OLD_TEST },
      files: [{ path: PATH, text: REWRITTEN_TEST }],
      testFiles: [PATH],
    });
    assert.equal(outcome.ok, false, "a rewritten test file must be refused");
    if (outcome.ok) return;
    assert.equal(outcome.refusal.code, "removed-assertion");
    assert.equal(outcome.refusal.path, PATH);
    const detail = outcome.refusal.detail;
    assert.match(detail, /removes or changes existing test coverage/);
    assert.match(detail, /removed or renamed test case "normalizePath rejects path traversal with \.\. segments"/);
    assert.match(detail, /removed or renamed test case "normalizePath normalizes valid paths"/);
    assert.match(detail, /removed or renamed test case "normalizePath handles backslashes"/);
    assert.match(detail, /assert\.equal\(normalizePath\("\.\.\/\.\.\/etc\/passwd"\), ""\)/);
    assert.match(detail, /assert\.equal\(normalizePath\("a\/\.\.\/\.\.\/b"\), ""\)/);
    assert.match(detail, /assert\.equal\(normalizePath\("a\\\\b\\\\c"\), "a\/b\/c"\)/);
    assert.match(detail, /human decision/);
  });

  it("refuses an existing assertion changed in place, naming the old assertion", () => {
    const outcome = verifyChangedTestAssertions({
      originals: { [PATH]: OLD_TEST },
      files: [{ path: PATH, text: CHANGED_ASSERTION_TEST }],
      testFiles: [PATH],
    });
    assert.equal(outcome.ok, false);
    if (outcome.ok) return;
    assert.equal(outcome.refusal.code, "removed-assertion");
    assert.match(outcome.refusal.detail, /assert\.equal\(normalizePath\("a\\\\\.\.\\\\b"\), ""\)/);
    assert.match(outcome.refusal.detail, /line 23/);
  });

  it("accepts an extended test file that keeps every old case and adds a new one", () => {
    const outcome = verifyChangedTestAssertions({
      originals: { [PATH]: OLD_TEST },
      files: [{ path: PATH, text: EXTENDED_TEST }],
      testFiles: [PATH],
    });
    assert.equal(outcome.ok, true, outcome.ok ? "" : outcome.refusal.detail);
    if (!outcome.ok) return;
    assert.equal(outcome.kind, "added-assertion");
    assert.equal(outcome.assertions, 1);
    assert.match(outcome.detail, /1 added assertion\(s\) at the top level of a test/);
  });

  it("accepts a new test file with no before bytes", () => {
    const outcome = verifyChangedTestAssertions({
      originals: {},
      files: [{ path: "tests/new-part17.test.ts", text: REWRITTEN_TEST }],
      testFiles: ["tests/new-part17.test.ts"],
    });
    assert.equal(outcome.ok, true, outcome.ok ? "" : outcome.refusal.detail);
  });
});

/* ------------------------------------------------------------------ */
/* The REAL workflow: a rewrite of an existing test file stops the run */
/* ------------------------------------------------------------------ */

const SOURCE = [
  "export function normalizePath(input: string): string {",
  '  return input.replace(/\\\\/g, "/");',
  "}",
  "",
].join("\n");

const OBJECTIVE = "Make normalizePath resolve .. segments by popping the previous segment";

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
      model: answer.model ?? "qwen/qwen3.8-27b",
      durationMs: answer.durationMs ?? 10,
      ...(answer.error ? { error: answer.error } : {}),
    };
  }) as ReasonFn;
}

const json = (value: unknown) => "```json\n" + JSON.stringify(value) + "\n```";

const selection = json({
  files: ["src/core/engineering/SandboxFS.ts"],
  issue: "normalizePath rejects any path with a .. segment.",
  plan: "Resolve .. by popping the previous segment and rewrite the test file.",
  tests: [PATH],
});

const rewriteImplementation = json({
  plan: "Resolve .. by popping the previous segment.",
  edits: [
    {
      path: "src/core/engineering/SandboxFS.ts",
      lineFrom: 2,
      lineTo: 2,
      replaceLines: '  return input.replace(/\\\\/g, "/").replace(/\\/\\.\\.\\//g, "/");',
    },
    { path: PATH, create: REWRITTEN_TEST },
  ],
  tests: [PATH],
});

const FILES = {
  "src/core/engineering/SandboxFS.ts": SOURCE,
  [PATH]: OLD_TEST,
};

describe("the cycle trigger is recorded", () => {
  it("records an automatic start after a commit with its time", async () => {
    const run = await runInternalEngineering(OBJECTIVE, {
      copyFactory: copyFactory(FILES),
      reason: reasoner([{ text: selection }, { text: rewriteImplementation }]),
      trigger: {
        kind: "auto-after-commit",
        at: Date.parse("2026-12-17T15:00:00.000Z"),
        previousCommit: "abc123",
        previousRunId: "internal-prev",
        taskFieldEmpty: true,
        pressed: false,
      },
    });
    assert.equal(run.trigger?.kind, "auto-after-commit");
    const started = run.attribution.find((entry) => entry.action === "cycle.started");
    assert.match(started?.detail ?? "", /started this cycle by itself after commit abc123/);
    assert.match(started?.detail ?? "", /2026-12-17T15:00:00.000Z/);
    assert.match(started?.detail ?? "", /task field was empty and no button was pressed/);
  });
});

describe("the workflow stops for a human decision on a rewritten test file", () => {
  it("refuses the run, names the removed assertions, and uses no revision", async () => {
    const run = await runInternalEngineering(OBJECTIVE, {
      copyFactory: copyFactory(FILES),
      reason: reasoner([{ text: selection }, { text: rewriteImplementation }]),
    });
    assert.equal(run.status, "failed", run.summary);
    assert.equal(run.error, "removed-assertion");
    assert.equal(run.failure?.kind, "removed-assertion");
    assert.equal(run.revisions, 0, "a contradiction with an old assertion is not repaired automatically");
    assert.match(run.summary, /removed or renamed test case "normalizePath rejects path traversal/);
    assert.match(run.summary, /assert\.equal\(normalizePath\("\.\.\/\.\.\/etc\/passwd"\), ""\)/);
    const testStep = [...run.checks].reverse().find((check) => String(check.name) === "test");
    assert.equal(testStep?.ok, false);
    assert.equal(testStep?.exitCode, 1, "the refused check exits not 0");
    const acceptance = run.attribution.filter((entry) => entry.action === "check.test-acceptance");
    assert.ok(acceptance.length >= 1);
    assert.match(acceptance[acceptance.length - 1].detail, /removed-assertion/);
    assert.match(acceptance[acceptance.length - 1].detail, /human decision/);
  });
});
