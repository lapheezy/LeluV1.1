/**
 * The three defects the evaluation measured, as tests.
 *
 *   1. an objective whose deliverable does not exist yet must start
 *   2. an unparseable reply must be kept and recovered, not discarded
 *   3. a truncated reply must be named as truncation
 *
 * No model is contacted: the reasoner is a stub that returns exactly the
 * shapes that used to fail, so the pipeline's behaviour is what is measured.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  applyGeneratedEdits,
  duplicatesFollowingText,
  runInternalEngineering,
  takesWholeLines,
  type IsolatedCopy,
} from "../src/core/engineering/InternalEngineeringWorkflow";
import type { ReasonFn, ReasonRequest, ReasonResult } from "../src/core/engineering/InternalEngineeringReasoner";

function ok(text: string): ReasonResult {
  return { ok: true, text, provider: "stub", model: "stub-1", durationMs: 1, finishReason: "stop", usage: { promptTokens: 1, completionTokens: 1 }, truncated: false };
}

/** A copy that reports one existing file and passes every check. */
function fakeCopy(written: Map<string, string>): IsolatedCopy {
  return {
    id: "copy-1",
    root: "/tmp/copy-1",
    async read(path: string) {
      if (path === "src/only.ts") return "export const only = 1;\n";
      if (path.startsWith("tests/")) return 'import { test } from "node:test";\n';
      return written.get(path) ?? null;
    },
    async write(path: string, content: string) {
      written.set(path, content);
    },
    async list(prefix: string) {
      // A named test that does not exist in the copy is no longer handed to the
      // test command (it used to answer `Could not find ...`), so the fixture
      // lists the test it promises.
      return prefix === "src" ? ["src/only.ts"] : ["tests/only.test.ts"];
    },
    async run(operation) {
      return { ok: true, command: operation, exitCode: 0, output: "", durationMs: 1 };
    },
    async diff(paths) {
      return paths.map((path) => ({ path, status: "added" as const, addedLines: 1, removedLines: 0, patch: "" }));
    },
  };
}

const copyFactory = {
  async create() {
    return fakeCopy(new Map());
  },
};

test("an objective that creates a file that does not exist is no longer refused", async () => {
  const reason: ReasonFn = async (request: ReasonRequest) => {
    if (request.prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/core/engineering/Brand.ts"], issue: "it does not exist", plan: "create it", tests: [] }));
    }
    return ok(
      JSON.stringify({
        plan: "create the module and its test",
        edits: [
          { path: "src/core/engineering/Brand.ts", create: "export const brand = 'lelu';\n" },
          { path: "tests/brand.test.ts", create: 'import { test } from "node:test";\nimport assert from "node:assert/strict";\ntest("brand", () => assert.equal(1, 1));\n' },
        ],
        tests: ["tests/brand.test.ts"],
      }),
    );
  };

  const run = await runInternalEngineering("Create a new Brand module with a test", {
    copyFactory,
    reason,
    hash: (text) => `hash:${text.length}`,
  });

  assert.equal(run.status, "awaiting-approval", run.summary);
  assert.ok(run.filesChanged.includes("src/core/engineering/Brand.ts"));
  // A creation has no previous content, so its base hash is null and the
  // applier knows the file must still be absent.
  assert.equal(run.baseHashes?.["src/core/engineering/Brand.ts"], null);
});

test("an unparseable reply is kept and recovered by one bounded repair call", async () => {
  let implementationCalls = 0;
  const reason: ReasonFn = async (request: ReasonRequest) => {
    if (request.prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "a", plan: "b", tests: [] }));
    }
    if (request.prompt.includes("Your previous reply could not be parsed")) {
      return ok(
        JSON.stringify({
          plan: "recovered",
          edits: [{ path: "src/only.ts", search: "export const only = 1;\n", replace: "export const only = 2;\n" }],
          tests: ["tests/only.test.ts"],
        }),
      );
    }
    implementationCalls += 1;
    return ok("Sure! Here is the change I would make:\n\nI would set only to 2. (no JSON at all)");
  };

  const run = await runInternalEngineering("Change only to 2 in the only module", {
    copyFactory,
    reason,
    hash: (text) => `hash:${text.length}`,
  });

  assert.equal(implementationCalls, 1);
  assert.equal(run.status, "awaiting-approval", run.summary);
  const purposes = (run.replies ?? []).map((reply) => reply.purpose);
  assert.ok(purposes.includes("json-repair"));
  // The discarded reply is still in the record, verbatim. It came from the file
  // call (this objective names no symbol), so it is recorded under that purpose.
  const first = (run.replies ?? []).find((reply) => reply.purpose === "target")
    ?? (run.replies ?? []).find((reply) => reply.purpose === "implementation");
  assert.match(first?.text ?? "", /no JSON at all/);
});

test("a truncated reply is classified as truncation, not as a permission failure", async () => {
  const reason: ReasonFn = async (request: ReasonRequest) => {
    if (request.prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "a", plan: "b", tests: [] }));
    }
    if (request.prompt.includes("Your previous reply could not be parsed")) {
      return {
        ok: true,
        text: "",
        provider: "stub",
        model: "stub-1",
        durationMs: 1,
        finishReason: "length",
        usage: { promptTokens: 10, completionTokens: 4096 },
        truncated: true,
      };
    }
    return {
      ok: true,
      text: '{"plan": "half a change", "edits": [{"path": "src/only.ts", "search": "onl',
      provider: "stub",
      model: "stub-1",
      durationMs: 1,
      finishReason: "length",
      usage: { promptTokens: 10, completionTokens: 4096 },
      truncated: true,
    };
  };

  const run = await runInternalEngineering("Change only to 2 in the only module", {
    copyFactory,
    reason,
    hash: (text) => `hash:${text.length}`,
  });

  assert.equal(run.status, "failed");
  assert.equal(run.failure?.kind, "truncated");
  assert.match(run.summary, /cut off at the token limit/);
  assert.equal((run.replies ?? []).some((reply) => reply.finishReason === "length"), true);
});

/**
 * THE FOURTH DEFECT — a half-line anchor.
 *
 * A real run searched for `import SupabasePersistence, {`, replaced it with a
 * whole import block plus a copy of the lines that followed, and left the file
 * unparseable. Replacing part of a line means the rest of it is guessed, so
 * such an edit is refused before anything is staged.
 */
test("an edit that starts or ends mid-line is refused, not staged", () => {
  const original = 'import A, {\n  type Status,\n} from "./A";\nexport const x = 1;\n';

  assert.equal(takesWholeLines(original, "import A, {"), true);
  assert.equal(takesWholeLines(original, "ype Status,"), false);
  assert.equal(takesWholeLines(original, "export const x = 1;"), true);
  assert.equal(takesWholeLines(original, "  type Status,\n"), true);

  // The second guard: a replacement that re-types the lines after the match.
  assert.equal(
    duplicatesFollowingText(
      original,
      "import A, {",
      'import A, {\n  type Status,\n} from "./A";\nimport B from "./B";\n',
    ),
    true,
  );

  // The real run's edit, verbatim: an anchor that stopped mid-line and a
  // replacement that re-typed the three lines already after it.
  const realRun = applyGeneratedEdits(
    { "src/persistence.ts": original },
    [
      {
        path: "src/persistence.ts",
        search: "import A, {",
        replace: 'import A, {\n  type Status,\n} from "./A";\nimport B from "./B";\n',
      },
    ],
  );
  assert.equal(realRun.ok, false);
  assert.match(realRun.ok === false ? realRun.error : "", /follows the match/);

  const refused = applyGeneratedEdits({ "src/a.ts": original }, [
    { path: "src/a.ts", search: "ype Status,", replace: "ype Status," },
  ]);
  assert.equal(refused.ok, false);
  assert.match(refused.ok === false ? refused.error : "", /whole lines/);

  const accepted = applyGeneratedEdits({ "src/a.ts": original }, [
    { path: "src/a.ts", search: 'import A, {\n  type Status,\n} from "./A";\n', replace: 'import A, {\n  type Status,\n} from "./A";\nimport B from "./B";\n' },
  ]);
  assert.equal(accepted.ok, true);
  assert.match(accepted.ok ? accepted.files[0].content : "", /import B from/);
});

/**
 * THE FIFTH DEFECT — a refused first edit set ended the run.
 *
 * The safety refusal above is only useful if it starts a repair. A run that
 * answered "the generated edits are unusable" with zero revisions left the
 * model's own correction unasked for.
 */
test("a refused first edit set is fed back and repaired, not fatal", async () => {
  const written = new Map<string, string>();
  let revisions = 0;
  const reason: ReasonFn = async (request: ReasonRequest) => {
    if (request.prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "a", plan: "b", tests: [] }));
    }
    if (request.prompt.includes("THE CHANGE FAILED ITS CHECKS")) {
      revisions += 1;
      // The refusal was in front of her, and so was the file she was reading.
      assert.match(request.prompt, /whole lines/);
      assert.match(request.prompt, /export const only = 1;/);
      return ok(
        JSON.stringify({
          plan: "replace the whole line",
          edits: [{ path: "src/only.ts", search: "export const only = 1;\n", replace: "export const only = 2;\n" }],
          tests: ["tests/only.test.ts"],
        }),
      );
    }
    return ok(
      JSON.stringify({
        plan: "the half-line anchor",
        edits: [{ path: "src/only.ts", search: "only = 1", replace: "only = 2" }],
        tests: ["tests/only.test.ts"],
      }),
    );
  };

  const run = await runInternalEngineering("Change only to 2 in the only module", {
    copyFactory: { create: async () => fakeCopy(written) },
    reason,
    hash: (text) => `hash:${text.length}`,
  });

  /*
   * PART 21 — THE REFUSAL IS FED BACK, AND THE SMALL CALLS CAN NOW REPAIR IT.
   *
   * The range call had no repair of its own before: a refused edit set waited
   * for a revision. The range and the replacement are asked again now, so the
   * run may end green with zero revisions. Both outcomes are a repair; what
   * must hold is that the refusal reached her and the run did not end on it.
   */
  assert.equal(run.status, "awaiting-approval", run.summary);
  assert.ok((run.revisions ?? 0) <= 1, `revisions ${run.revisions}`);
  assert.equal(written.get("src/only.ts"), "export const only = 2;\n");
  assert.ok(
    run.attribution.some((entry) => ["change.rejected", "range.refused", "change.unchanged"].includes(entry.action)),
    "the refusal is in the record",
  );
  // A repair is asked as a range now, so the reply is recorded under "range".
  assert.ok(revisions === 0 || (run.replies ?? []).some((reply) => ["revision", "range"].includes(reply.purpose)));
});

/**
 * H1.27 — the two edits H1.26 actually produced, refused before the checks.
 *
 * Her diff put `if (!investigationTargets.length) return …` above the line that
 * declares `investigationTargets`, and again after the function's closing brace
 * at module scope. Both were well-formed edits that only failed once a whole
 * syntax check had run. The applier knows the file and the position, so it
 * refuses them with the reason and the declaration line.
 */
const guardSource = [
  "export function parseDiscovery() {",
  "  const ranked = candidates.sort();",
  "  if (!selected) {",
  "    return null;",
  "  }",
  "  const investigationTargets = [];",
  "  return investigationTargets;",
  "}",
].join("\n");

test("an edit that returns from module scope is refused before it is applied", () => {
  const outcome = applyGeneratedEdits(
    { "src/cycle.ts": guardSource },
    [{ path: "src/cycle.ts", insertAfterLine: 8, text: "if (!investigationTargets.length) return null;" }],
  );
  assert.equal(outcome.ok, false);
  assert.match(outcome.ok ? "" : outcome.error, /returns from module scope/);
});

test("an edit that uses a name above its declaration is refused with the declaration line", () => {
  const outcome = applyGeneratedEdits(
    { "src/cycle.ts": guardSource },
    [
      {
        path: "src/cycle.ts",
        lineFrom: 3,
        lineTo: 4,
        replaceLines: "  if (!investigationTargets.length) return null;\n  if (!selected) {",
      },
    ],
  );
  assert.equal(outcome.ok, false);
  assert.match(outcome.ok ? "" : outcome.error, /before its declaration at line 6/);
});

test("an anchored edit inside the function still applies", () => {
  const outcome = applyGeneratedEdits(
    { "src/cycle.ts": guardSource },
    [{ path: "src/cycle.ts", lineFrom: 7, lineTo: 7, replaceLines: "  return investigationTargets.slice(0, 3);" }],
  );
  assert.equal(outcome.ok, true);
});
