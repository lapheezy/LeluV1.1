/**
 * ==========================================================
 * LÉLU — H1.4 WP04/WP05: THE INTERNAL ENGINEERING LOOP
 *
 * Drives the workflow with a real in-memory working copy and a
 * scripted reasoner, so the loop itself (ordering, validation,
 * revision, attribution, the stop at approval) is exercised without a
 * provider, a network or a browser.
 *
 * What it pins:
 *   • a verified change stops at owner approval and is never
 *     self-approved or applied;
 *   • a real check failure is READ and the revision that follows is
 *     driven by that failure, and only one revision runs;
 *   • no relevant test means the run FAILS rather than reporting
 *     green (unlike a no-op "looks fine");
 *   • a provider refusal is Blocked with its real reason;
 *   • every step names which component performed it.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  runInternalEngineering,
  type CheckResult,
  type CopyFactory,
  type DiffEntry,
  type IsolatedCopy,
} from "../src/core/engineering/InternalEngineeringWorkflow.ts";
import type { ReasonFn, ReasonRequest, ReasonResult } from "../src/core/engineering/InternalEngineeringReasoner.ts";
import { unifiedPatch } from "../plugins/lineDiff.ts";

const OBJECTIVE = "Give the engineering status one place that reports whether the local development identity is enabled";

const SOURCE = [
  "export function describeRuntime(): string {",
  '  return "node-server";',
  "}",
  "",
].join("\n");

const TEST_FILE = ["import assert from \"node:assert/strict\";", "import test from \"node:test\";", ""].join("\n");

interface ScriptedCopy extends IsolatedCopy {
  readonly files: Map<string, string>;
  readonly runs: Array<{ operation: string; files: string[] }>;
  readonly checkResults: Map<string, boolean[]>;
}

function copyFactory(script: {
  files: Record<string, string>;
  /** Per operation, one boolean per call: true = the check passed. */
  checks?: Partial<Record<"syntax-files" | "test-files" | "typecheck", boolean[]>>;
}): CopyFactory & { last(): ScriptedCopy } {
  const created: ScriptedCopy[] = [];
  return {
    last() {
      const last = created.at(-1);
      if (!last) throw new Error("no copy was created");
      return last;
    },
    async create(id) {
      const files = new Map(Object.entries(script.files));
      const original = new Map(files);
      const runs: ScriptedCopy["runs"] = [];
      const checkResults = new Map<string, boolean[]>(
        Object.entries(script.checks ?? {}).map(([operation, values]) => [operation, [...(values ?? [])]]),
      );
      const copy: ScriptedCopy = {
        id,
        root: `/isolated/${id}`,
        files,
        runs,
        checkResults,
        async read(path) {
          return files.get(path) ?? null;
        },
        async write(path, content) {
          files.set(path, content);
        },
        async list(prefix) {
          return [...files.keys()].filter((path) => path.startsWith(`${prefix}/`));
        },
        async run(operation, files) {
          runs.push({ operation, files });
          const queue = checkResults.get(operation) ?? [];
          const ok = queue.length > 0 ? queue.shift() === true : true;
          const result: CheckResult = {
            ok,
            command: operation === "typecheck" ? "npx tsc -p tsconfig.app.json --noEmit" : `npx tsx --test ${files.join(" ")}`,
            exitCode: ok ? 0 : 1,
            output: ok ? "" : `FAIL ${operation}: the real check failed in ${files.join(", ")}`,
            durationMs: 12,
          };
          return result;
        },
        async diff(paths) {
          return paths
            .filter((path) => files.has(path))
            .map<DiffEntry>((path) => ({
              path,
              status: "modified",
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

/** A scripted reasoner: one answer per call, and every prompt is kept. */
function reasoner(answers: Array<Partial<ReasonResult>>): ReasonFn & { prompts: string[] } {
  const prompts: string[] = [];
  let index = 0;
  const fn = (async (request: ReasonRequest): Promise<ReasonResult> => {
    prompts.push(request.prompt);
    const answer = answers[Math.min(index, answers.length - 1)] ?? {};
    index += 1;
    return {
      ok: answer.ok ?? true,
      text: answer.text ?? "",
      provider: answer.provider ?? "Groq",
      model: answer.model ?? "openai/gpt-oss-120b",
      durationMs: answer.durationMs ?? 20,
      ...(answer.error ? { error: answer.error } : {}),
    };
  }) as ReasonFn & { prompts: string[] };
  fn.prompts = prompts;
  return fn;
}

const json = (value: unknown) => "```json\n" + JSON.stringify(value) + "\n```";

const SELECTION = json({
  files: ["src/core/engineering/Demo.ts"],
  issue: "The status payload has no single place that describes the local development identity.",
  plan: "Add a pure description function next to the existing status helpers and test it.",
  tests: ["tests/demo-engineering.test.ts"],
});

const IMPLEMENTATION = json({
  plan: "Add describeDevelopmentIdentity() to the existing module.",
  edits: [
    {
      path: "src/core/engineering/Demo.ts",
      search: 'return "node-server";',
      replace: 'return "node-server (development identity reported)";',
    },
  ],
  tests: ["tests/demo-engineering.test.ts"],
});

const FILES = {
  "src/core/engineering/Demo.ts": SOURCE,
  "tests/demo-engineering.test.ts": TEST_FILE,
};

test("a verified change stops at the owner's approval and is never applied", async () => {
  const factory = copyFactory({ files: FILES });
  const reason = reasoner([{ text: SELECTION }, { text: IMPLEMENTATION }]);

  const run = await runInternalEngineering(OBJECTIVE, { copyFactory: factory, reason });

  assert.equal(run.status, "awaiting-approval");
  assert.equal(run.approval?.required, true);
  assert.equal(run.approval?.selfApproved, false, "LÉLU never approves her own change");
  // Structural, not a convention: the workflow result has no apply capability.
  assert.equal("appliedToRealProject" in run, false);
  assert.deepEqual(run.filesChanged, ["src/core/engineering/Demo.ts"]);
  assert.match(run.patch, /development identity reported/);
  assert.equal(run.filesInspected.length, 1);
  assert.equal(run.issue, "The status payload has no single place that describes the local development identity.");

  // It reasoned, then ran the real checks in the copy, and only then
  // stopped. The copy was written, never the real project.
  const copy = factory.last();
  assert.ok(copy.runs.some((entry) => entry.operation === "typecheck"));
  assert.ok(copy.runs.some((entry) => entry.operation === "test-files"));
  assert.match(copy.files.get("src/core/engineering/Demo.ts") ?? "", /development identity reported/);

  // Attribution names which component performed each step — and the
  // external harness never appears, because it did nothing here.
  const actors = new Set(run.attribution.map((entry) => entry.actor));
  assert.ok(actors.has("lelu-reasoning"), "the model's reasoning is attributed");
  assert.ok(actors.has("lelu-tool-execution"), "the runtime's own file work is attributed");
  assert.ok(actors.has("automated-validation"), "the real checks are attributed");
  assert.ok(actors.has("human-approval"), "the owner's pending decision is named");
  assert.equal(actors.has("external-harness"), false);
  assert.equal(run.provider, "Groq");
  assert.equal(run.model, "openai/gpt-oss-120b");
});

test("a real check failure is read, and one revision is driven by it", async () => {
  const factory = copyFactory({
    files: FILES,
    // The first typecheck fails for real; after the revision it passes.
    checks: { typecheck: [false, true] },
  });
  const reason = reasoner([
    { text: SELECTION },
    { text: IMPLEMENTATION },
    {
      text: json({
        plan: "The status helper must return the same string the type narrowed to.",
        edits: [
          {
            path: "src/core/engineering/Demo.ts",
            // The CURRENT content after the first pass, not the original.
            search: 'return "node-server (development identity reported)";',
            replace: 'return "node-server (development identity reported, revised)";',
          },
        ],
        tests: ["tests/demo-engineering.test.ts"],
      }),
    },
  ]);

  const run = await runInternalEngineering(OBJECTIVE, { copyFactory: factory, reason });

  assert.equal(run.revisions, 1);
  assert.equal(run.status, "awaiting-approval");
  // The revision was given the REAL failure output, not a description.
  const revisionPrompt = reason.prompts.at(-1) ?? "";
  assert.match(revisionPrompt, /THE CHANGE FAILED ITS CHECKS/);
  assert.match(revisionPrompt, /FAIL typecheck/);
  // And the failure itself is attributed to the command that produced it.
  assert.ok(run.checks.some((check) => check.name === "typecheck" && check.ok === false));
  assert.ok(run.attribution.some((entry) => entry.actor === "automated-validation" && entry.action === "check.typecheck"));
  assert.ok(run.attribution.some((entry) => entry.action === "change.revised"));
});

test("an edit to a file larger than the prompt window keeps the whole file", async () => {
  // The model only ever receives MAX_FILE_CHARS of a file. Applying its
  // search/replace edit to that window and writing the window back would
  // truncate the file and no check could pass — this pins the fix.
  const tail = "\nexport const TAIL_MARKER = 42;\n";
  const large = "// filler line\n".repeat(600) + SOURCE + tail;
  assert.ok(large.length > 4_600, "the fixture is larger than one prompt window");
  const factory = copyFactory({ files: { "src/core/engineering/Demo.ts": large, "tests/demo-engineering.test.ts": TEST_FILE } });
  const reason = reasoner([{ text: SELECTION }, { text: IMPLEMENTATION }]);

  const run = await runInternalEngineering(OBJECTIVE, { copyFactory: factory, reason });

  assert.equal(run.status, "awaiting-approval");
  const written = factory.last().files.get("src/core/engineering/Demo.ts") ?? "";
  assert.match(written, /development identity reported/);
  assert.match(written, /TAIL_MARKER/, "content past the prompt window survives the edit");
  assert.ok(written.length > large.length - 100, "the file was not truncated");
});

test("no relevant test file is a failure, not a green run", async () => {
  // No covering test exists in this copy, so no test can run and prove the change.
  const factory = copyFactory({ files: { "src/core/engineering/Demo.ts": SOURCE } });
  const reason = reasoner([
    {
      text: json({
        files: ["src/core/engineering/Demo.ts"],
        issue: "The status payload has no development-identity description.",
        plan: "Add one.",
        tests: [],
      }),
    },
    {
      text: json({
        plan: "Add it, with no test.",
        edits: [
          {
            path: "src/core/engineering/Demo.ts",
            search: 'return "node-server";',
            replace: 'return "node-server (development identity reported)";',
          },
        ],
      }),
    },
  ]);

  const run = await runInternalEngineering(OBJECTIVE, { copyFactory: factory, reason, maxRevisionPasses: 0 });

  assert.equal(run.status, "failed");
  assert.match(run.summary, /checks/);
  assert.ok(run.checks.some((check) => check.name === "test" && check.ok === false));
  assert.match(run.checks.find((check) => check.name === "test")?.detail ?? "", /zero tests ran/);
  assert.equal(run.approval, null, "nothing is offered for approval when a check failed");
});

test("a model that chooses a path outside src/ or tests/ fails without writing anything", async () => {
  // H1.5 changed one half of this rule deliberately: a path under `src/` or
  // `tests/` that does not exist yet is now a legal CREATION target, because
  // every "create this module" objective used to die here. The guard that
  // still matters is the boundary: a target outside those trees is refused,
  // and nothing is written. (Creation acceptance is covered in
  // tests/engineering-workflow-recovery.test.ts.)
  const factory = copyFactory({ files: FILES });
  const reason = reasoner([{ text: json({ files: ["config/production.ts"], issue: "", plan: "" }) }]);

  const run = await runInternalEngineering(OBJECTIVE, { copyFactory: factory, reason });

  assert.equal(run.status, "failed");
  // What this checks: a target outside src/ and tests/ is refused by NAME, and
  // nothing is written. The refusal text is the selection refusal the workflow
  // really produces, so a rename of that message fails here instead of a stale
  // phrase that no longer exists in the source.
  assert.match(run.summary, /The model chose no usable file/);
  assert.match(run.summary, /config\/production\.ts/);
  assert.match(run.summary, /not a listed file/);
  assert.equal(run.filesChanged.length, 0);
  assert.equal(factory.last().files.get("src/core/engineering/Demo.ts"), SOURCE);
});

test("a provider refusal is Blocked with its real reason, not a crash", async () => {
  const factory = copyFactory({ files: FILES });
  const reason = reasoner([
    { ok: false, text: "", error: "Groq failed 413: Request too large", model: "openai/gpt-oss-120b" },
  ]);

  const run = await runInternalEngineering(OBJECTIVE, { copyFactory: factory, reason });

  assert.equal(run.status, "blocked");
  assert.match(run.error ?? "", /Groq failed 413/);
  assert.equal(run.approval, null);
  assert.ok(run.attribution.some((entry) => entry.actor === "lelu-reasoning" && entry.action === "reasoning.failed"));
});

test("an edit whose search text does not match exactly once is rejected", async () => {
  const factory = copyFactory({ files: FILES });
  const reason = reasoner([
    { text: SELECTION },
    {
      text: json({
        plan: "Change nothing real.",
        edits: [{ path: "src/core/engineering/Demo.ts", search: "not in the file", replace: "x" }],
        tests: ["tests/demo-engineering.test.ts"],
      }),
    },
  ]);

  const run = await runInternalEngineering(OBJECTIVE, { copyFactory: factory, reason });

  // A refusal is now fed to the repair loop instead of ending the run on the
  // spot, so the run is still failed but the reason is in the record.
  assert.equal(run.status, "failed");
  assert.ok(
    run.attribution.some(
      (entry) =>
        entry.actor === "automated-validation" &&
        entry.action === "change.rejected" &&
        /matches 0 times/.test(entry.detail),
    ),
    "the refusal names why the edit was unusable",
  );
  assert.equal(run.filesChanged.length, 0);
  assert.equal(factory.last().files.get("src/core/engineering/Demo.ts"), SOURCE);
});
