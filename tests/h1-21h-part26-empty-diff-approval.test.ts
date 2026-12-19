/**
 * ==========================================================
 * H1.21H PART 26 (THIRD WINDOW) — NO REAL DIFF IS NOT APPROVABLE
 *
 * Measured in internal-mxtotuwa-nmuaeg: the revision replaced lines with the
 * same bytes, so the isolated copy matched the project. The run still returned
 * `awaiting-approval` with `filesChanged: ["plugins/integration/opencode.ts"]`
 * and an empty `diff`, the page showed `(no diff)`, and the apply refused with
 * "has no changed files to apply".
 *
 * These tests pin the fix: a run whose real diff is empty ends `failed` with
 * `error: "no real diff"` and no approval request; a run with a real diff
 * still reaches `awaiting-approval`.
 * ==========================================================
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  runInternalEngineering,
  type CheckResult,
  type CopyFactory,
  type DiffEntry,
  type IsolatedCopy,
} from "../src/core/engineering/InternalEngineeringWorkflow.ts";
import type { ReasonFn, ReasonResult } from "../src/core/engineering/InternalEngineeringReasoner.ts";
import { unifiedPatch } from "../plugins/lineDiff.ts";

const SOURCE_PATH = "src/core/engineering/SandboxFS.ts";
const TEST_PATH = "tests/SandboxFS.normalizePath.test.ts";

const SOURCE = [
  "export function normalizePath(input: string): string {",
  '  return input.replace(/\\\\/g, "/");',
  "}",
  "",
].join("\n");

const TEST_FILE = [
  'import assert from "node:assert/strict";',
  'import test from "node:test";',
  'import { normalizePath } from "../src/core/engineering/SandboxFS";',
  "",
  'test("normalizePath normalizes valid paths", () => {',
  '  assert.equal(normalizePath("a/b/c"), "a/b/c");',
  "});",
  "",
].join("\n");

const OBJECTIVE = "Make normalizePath resolve .. segments by popping the previous segment";

function copyFactory(files: Record<string, string>, options: { failFirstTest?: boolean } = {}): CopyFactory {
  return {
    async create(id) {
      const contents = new Map(Object.entries(files));
      const original = new Map(Object.entries(files));
      let testRuns = 0;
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
          if (operation === "test-files" && options.failFirstTest && testRuns === 0) {
            testRuns += 1;
            return {
              ok: false,
              command: "npx tsx --test tests/SandboxFS.normalizePath.test.ts",
              exitCode: 1,
              output: '✖ normalizePath normalizes valid paths (1ms)\n  Expected values to be strictly equal: "a/b" !== "a/b/c"',
              durationMs: 5,
            };
          }
          if (operation === "test-files") testRuns += 1;
          return {
            ok: true,
            command: operation === "typecheck" ? "npx tsc -b --force" : `npx tsx --test ${operation}`,
            exitCode: 0,
            output: "",
            durationMs: 5,
          };
        },
        async diff(paths): Promise<DiffEntry[]> {
          const entries: DiffEntry[] = [];
          for (const path of paths) {
            const before = original.get(path) ?? "";
            const after = contents.get(path) ?? "";
            if (before === after) continue;
            entries.push({
              path,
              status: before ? "modified" : "added",
              addedLines: 1,
              removedLines: 1,
              patch: unifiedPatch(path, before, after),
            });
          }
          return entries;
        },
      };
      return copy;
    },
  };
}

function reasoner(answers: Array<Partial<ReasonResult>>): ReasonFn {
  let index = 0;
  return (async (): Promise<ReasonResult> => {
    const answer = answers[Math.min(index, answers.length - 1)] ?? {};
    index += 1;
    return {
      ok: answer.ok ?? true,
      text: answer.text ?? "",
      provider: answer.provider ?? "Groq",
      model: answer.model ?? "openai/gpt-120b",
      durationMs: answer.durationMs ?? 10,
      ...(answer.error ? { error: answer.error } : {}),
    };
  }) as ReasonFn;
}

const json = (value: unknown) => "```json\n" + JSON.stringify(value) + "\n```";

const selection = json({
  files: [SOURCE_PATH],
  issue: "normalizePath rejects any path with a .. segment.",
  plan: "Resolve .. by popping the previous segment.",
  tests: [TEST_PATH],
});

describe("a run with no real diff never enters awaiting approval", () => {
  it("fails with 'no real diff' and lists no changed files when the revision restores the original bytes", async () => {
    /*
     * Like internal-mxtotuwa-nmuaeg: the first edit changes the source and a
     * test fails; the revision restores the original bytes, so the copy matches
     * the project and the diff is empty while the staged file is still listed.
     */
    const sameLine = SOURCE.split("\n")[1];
    const firstEdit = json({
      plan: "Change normalizePath to split on backslashes.",
      edits: [
        { path: SOURCE_PATH, lineFrom: 2, lineTo: 2, replaceLines: '  return input.split("\\\\").join("/");' },
      ],
      tests: [TEST_PATH],
    });
    const revert = json({
      plan: "Revert the line to its original bytes because callers rely on it.",
      edits: [{ path: SOURCE_PATH, lineFrom: 2, lineTo: 2, replaceLines: sameLine }],
      tests: [TEST_PATH],
    });
    const run = await runInternalEngineering(OBJECTIVE, {
      copyFactory: copyFactory({ [SOURCE_PATH]: SOURCE, [TEST_PATH]: TEST_FILE }, { failFirstTest: true }),
      reason: reasoner([{ text: selection }, { text: firstEdit }, { text: revert }]),
    });
    assert.notEqual(run.status, "awaiting-approval", "a run with an empty diff must never ask for approval");
    assert.equal(run.status, "failed");
    assert.equal(run.error, "no real diff");
    assert.match(run.summary, /No real diff/);
    assert.equal(run.approval, null, "no approval request is created");
    assert.deepEqual(run.filesChanged, [], "the run lists no changed files");
    assert.deepEqual(run.diff, [], "the diff is empty, matching the applier's own check");
    assert.ok(
      run.attribution.some((entry) => entry.action === "diff.empty"),
      "the run records why it failed",
    );
    assert.equal(
      run.attribution.some((entry) => entry.action === "approval.requested"),
      false,
      "approval is never requested for an empty diff",
    );
  });

  it("still reaches awaiting approval when the edit changes the file for real", async () => {
    const changed = json({
      plan: "Resolve a parent segment by removing the previous segment.",
      edits: [
        {
          path: SOURCE_PATH,
          lineFrom: 2,
          lineTo: 2,
          replaceLines: '  return input.replace(/\\\\/g, "/").replace(/[^/]+\\/\\.\\.\\//g, "");',
        },
      ],
      tests: [TEST_PATH],
    });
    const run = await runInternalEngineering(OBJECTIVE, {
      copyFactory: copyFactory({ [SOURCE_PATH]: SOURCE, [TEST_PATH]: TEST_FILE }),
      reason: reasoner([{ text: selection }, { text: changed }]),
    });
    assert.equal(run.status, "awaiting-approval", run.summary);
    assert.ok(run.diff.length > 0, "the diff has the real change");
    assert.equal(run.diff[0].path, SOURCE_PATH);
    assert.ok(run.patch.length > 0, "the patch is present for the applier");
    assert.ok(run.approval, "an approval request is present");
  });
});
