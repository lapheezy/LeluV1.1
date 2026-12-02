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

import { runInternalEngineering, type IsolatedCopy } from "../src/core/engineering/InternalEngineeringWorkflow";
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
      return prefix === "src" ? ["src/only.ts"] : [];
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
          edits: [{ path: "src/only.ts", search: "only = 1", replace: "only = 2" }],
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
  // The discarded reply is still in the record, verbatim.
  const first = (run.replies ?? []).find((reply) => reply.purpose === "implementation");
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
