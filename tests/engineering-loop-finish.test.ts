/**
 * ==========================================================
 * LÉLU — THE LOOP FINISHES HER OWN CHANGE
 *
 * Pins the two defects measured in H1.21D2:
 *
 *   • a revision that re-sends an edit already in the file must
 *     not apply it a second time (the measured run duplicated a
 *     RegExp at line 88 and a test three times);
 *   • a verified change stops only at ONE owner decision, and with
 *     that decision the same loop applies it and commits it.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  applyGeneratedEdits,
  runInternalEngineering,
  type CheckResult,
  type CopyFactory,
  type DiffEntry,
  type FinishRequest,
  type FinishResult,
  type IsolatedCopy,
} from "../src/core/engineering/InternalEngineeringWorkflow.ts";
import type { ReasonFn, ReasonRequest, ReasonResult } from "../src/core/engineering/InternalEngineeringReasoner.ts";
import { unifiedPatch } from "../plugins/lineDiff.ts";

const SOURCE = ["const A = 1;", "const B = 2;", "export { A, B };", ""].join("\n");
const TEST_FILE = ['import assert from "node:assert/strict";', 'import test from "node:test";', "test('x', () => assert.ok(true));", ""].join("\n");

const OBJECTIVE = "Give the demo module a single exported value that says which runtime it describes";

function copyFactory(overrides: Record<string, string> = {}): CopyFactory & { last(): IsolatedCopy } {
  const created: IsolatedCopy[] = [];
  return {
    last() {
      const copy = created.at(-1);
      if (!copy) throw new Error("no copy");
      return copy;
    },
    async create(id) {
      const files = new Map<string, string>([
        ["src/core/engineering/Demo.ts", SOURCE],
        ["tests/demo-engineering.test.ts", TEST_FILE],
        ...Object.entries(overrides),
      ]);
      const original = new Map(files);
      const copy: IsolatedCopy = {
        id,
        root: `/isolated/${id}`,
        async read(path) {
          return files.get(path) ?? null;
        },
        async write(path, content) {
          files.set(path, content);
        },
        async list(prefix) {
          return [...files.keys()].filter((path) => path.startsWith(`${prefix}/`));
        },
        async run(operation): Promise<CheckResult> {
          return { ok: true, command: `check ${operation}`, exitCode: 0, output: "", durationMs: 1 };
        },
        async diff(paths: string[]): Promise<DiffEntry[]> {
          return paths
            .filter((path) => files.has(path))
            .map((path) => ({
              path,
              status: "modified" as const,
              addedLines: 1,
              removedLines: 1,
              patch: unifiedPatch(path, original.get(path) ?? "", files.get(path) ?? ""),
            }));
        },
      };
      created.push(copy);
      return copy;
    },
  };
}

const json = (value: unknown) => JSON.stringify(value);

const SELECTION = json({
  files: ["src/core/engineering/Demo.ts"],
  issue: "The module has no single description of the runtime.",
  plan: "Add the description beside the constants and test it.",
  tests: ["tests/demo-engineering.test.ts"],
});

const IMPLEMENTATION = json({
  plan: "Add the description.",
  edits: [
    {
      path: "src/core/engineering/Demo.ts",
      lineFrom: 2,
      lineTo: 2,
      replaceLines: 'const B = 2;\nconst DESCRIBES = "node";',
    },
  ],
  tests: ["tests/demo-engineering.test.ts"],
});

function reasoner(answers: string[]): ReasonFn {
  let index = 0;
  return async (_request: ReasonRequest): Promise<ReasonResult> => {
    const text = answers[Math.min(index, answers.length - 1)] ?? "";
    index += 1;
    return { ok: true, text, provider: "Groq", model: "openai/gpt-oss-120b", durationMs: 1 };
  };
}

test("a repeated line edit is not applied twice", () => {
  const first = applyGeneratedEdits(
    { "src/core/engineering/Demo.ts": SOURCE },
    [
      {
        path: "src/core/engineering/Demo.ts",
        lineFrom: 2,
        lineTo: 2,
        replaceLines: 'const B = 2;\nconst DESCRIBES = "node";',
      },
    ],
  );
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.alreadyApplied.length, 0);
  const once = first.files[0]!.content;
  assert.equal(once.split('const DESCRIBES = "node";').length - 1, 1);

  const second = applyGeneratedEdits(
    { "src/core/engineering/Demo.ts": once },
    [
      {
        path: "src/core/engineering/Demo.ts",
        lineFrom: 2,
        lineTo: 2,
        replaceLines: 'const B = 2;\nconst DESCRIBES = "node";',
      },
    ],
  );
  assert.equal(second.ok, true);
  if (!second.ok) return;
  assert.equal(second.files.length, 0, "the same edit is not written again");
  assert.equal(second.alreadyApplied.length, 1);
});

test("a repeated search/replace is not applied twice", () => {
  const once = applyGeneratedEdits(
    { "src/core/engineering/Demo.ts": SOURCE },
    [{ path: "src/core/engineering/Demo.ts", search: "const A = 1;", replace: "const A = 3;" }],
  );
  assert.equal(once.ok, true);
  if (!once.ok) return;
  const again = applyGeneratedEdits(
    { "src/core/engineering/Demo.ts": once.files[0]!.content },
    [{ path: "src/core/engineering/Demo.ts", search: "const A = 1;", replace: "const A = 3;" }],
  );
  assert.equal(again.ok, true);
  if (!again.ok) return;
  assert.equal(again.files.length, 0);
  assert.equal(again.alreadyApplied.length, 1);
});

test("with one owner decision, the loop applies and commits the change", async () => {
  const factory = copyFactory();
  let seen: FinishRequest | null = null;
  const run = await runInternalEngineering(OBJECTIVE, {
    copyFactory: factory,
    reason: reasoner([SELECTION, IMPLEMENTATION]),
    hash: (text) => `hash:${text.length}`,
    decision: { decidedBy: "owner:test", decidedAt: 1, reason: "Approved the verified diff." },
    finish: async (request) => {
      seen = request;
      const result: FinishResult = {
        ok: true,
        applied: request.filesChanged,
        postApply: { ok: true, command: "test", exitCode: 0, output: "", durationMs: 1 },
        commit: { sha: "abc1234", author: "LÉLU Engineering <lelu-engineering@lelu.local>", message: "m", log: "l" },
        detail: "applied and committed",
      };
      return result;
    },
  });

  assert.equal(run.status, "committed");
  assert.equal(run.failure, null);
  assert.equal(run.finish?.ok, true);
  assert.equal(run.finish?.commit?.sha, "abc1234");
  assert.equal(run.approval?.required, false);
  assert.equal(run.approval?.decidedBy, "owner:test");
  assert.ok(seen);
  assert.deepEqual(seen!.filesChanged, ["src/core/engineering/Demo.ts"]);
  assert.equal(seen!.decision.decidedBy, "owner:test");
  assert.equal(seen!.baseHashes["src/core/engineering/Demo.ts"], `hash:${SOURCE.length}`);
});

test("a named existing test is read, and a create cannot replace it", async () => {
  const implementation = json({
    plan: "Replace the test file.",
    edits: [
      { path: "src/core/engineering/Demo.ts", lineFrom: 2, lineTo: 2, replaceLines: 'const B = 2;\nconst DESCRIBES = "node";' },
      { path: "tests/demo-engineering.test.ts", create: "import test from 'node:test';\ntest('x', () => {});\n" },
    ],
    tests: ["tests/demo-engineering.test.ts"],
  });
  const factory = copyFactory();

  const run = await runInternalEngineering(OBJECTIVE, {
    copyFactory: factory,
    reason: reasoner([SELECTION, implementation]),
    maxRevisionPasses: 0,
  });

  assert.equal(run.status, "failed");
  assert.ok(
    run.filesInspected.includes("tests/demo-engineering.test.ts"),
    "a test she named is in front of her, so it is edited and not guessed",
  );
  assert.ok(
    run.attribution.some((entry) => entry.action === "change.rejected" && /whole existing file/.test(entry.detail)),
    "a create for an existing file is refused before it overwrites anything",
  );
  assert.equal(run.filesChanged.length, 0);
  assert.equal(await factory.last().read("tests/demo-engineering.test.ts"), TEST_FILE);
});

test("the repository's existing test for the module is found, not guessed", async () => {
  // The selection names no test. The test file already imports the module, so
  // the loop must find it from the module's real name and put it in the window.
  const selection = json({
    files: ["src/core/engineering/Demo.ts"],
    issue: "The module has no single description of the runtime.",
    plan: "Add the description beside the constants.",
    tests: [],
  });
  const implementation = json({
    plan: "Add the description and extend the existing test.",
    edits: [
      { path: "src/core/engineering/Demo.ts", lineFrom: 2, lineTo: 2, replaceLines: 'const B = 2;\nconst DESCRIBES = "node";' },
      { path: "tests/demo-engineering.test.ts", lineFrom: 2, lineTo: 2, replaceLines: 'import test from "node:test";\nimport assert from "node:assert/strict";\nassert.equal(typeof Demo, "object");' },
    ],
  });
  const factory = copyFactory({
    "tests/demo-engineering.test.ts": [
      'import test from "node:test";',
      'import assert from "node:assert/strict";',
      'import { A } from "../src/core/engineering/Demo.ts";',
      "test('Demo exposes A', () => assert.equal(A, 1));",
      "",
    ].join("\n"),
  });

  const run = await runInternalEngineering(OBJECTIVE, {
    copyFactory: factory,
    reason: reasoner([selection, implementation]),
  });

  assert.ok(
    run.filesInspected.includes("tests/demo-engineering.test.ts"),
    "a test that references the changed module is in front of her",
  );
  assert.ok(run.attribution.some((entry) => entry.action === "test.found"));
});

test("without a decision the same change stops at the one stop", async () => {
  const run = await runInternalEngineering(OBJECTIVE, {
    copyFactory: copyFactory(),
    reason: reasoner([SELECTION, IMPLEMENTATION]),
  });
  assert.equal(run.status, "awaiting-approval");
  assert.equal(run.approval?.required, true);
  assert.equal(run.finish, undefined);
});

test("a failed finish reports the real reason and keeps the run failed", async () => {
  const run = await runInternalEngineering(OBJECTIVE, {
    copyFactory: copyFactory(),
    reason: reasoner([SELECTION, IMPLEMENTATION]),
    decision: { decidedBy: "owner:test", decidedAt: 1, reason: "approved" },
    finish: async () => ({
      ok: false,
      applied: [],
      postApply: null,
      commit: null,
      detail: "the applier refused: src/core/engineering/Demo.ts has changed",
    }),
  });
  assert.equal(run.status, "failed");
  assert.equal(run.failure?.kind, "finish");
  assert.match(run.failure?.detail ?? "", /applier refused/);
});
