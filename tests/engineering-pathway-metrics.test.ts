/**
 * H1.33 — three pathway rules that were the pathway's fault, not the model's.
 *
 *   1. a generation bound comes from the measured rate and the size of the ask
 *   2. a red test written on purpose is a named state, not `checks-failed`
 *   3. an objective that names a symbol sends that symbol's real line range
 *
 * No model is contacted: the reasoner is a stub, so what is measured is the
 * pathway's own behaviour.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  declarationRange,
  generationDeadlineMs,
  runInternalEngineering,
  symbolSites,
  type IsolatedCopy,
} from "../src/core/engineering/InternalEngineeringWorkflow";
import type { ReasonFn, ReasonRequest, ReasonResult } from "../src/core/engineering/InternalEngineeringReasoner";

function ok(text: string): ReasonResult {
  return {
    ok: true,
    text,
    provider: "stub",
    model: "stub-1",
    durationMs: 1,
    finishReason: "stop",
    usage: { promptTokens: 1, completionTokens: 1 },
    truncated: false,
  };
}

const SOURCE = [
  "export const other = 1;",
  "",
  "export function formatDuration(ms: number): string {",
  "  return `${Math.floor(ms / 60_000)}m 0s`;",
  "}",
  "",
  "export function after(): void {}",
  "",
].join("\n");

/** A copy with one source file; the test command fails with real assertion output. */
function redTestCopy(): IsolatedCopy & { written: Map<string, string> } {
  const written = new Map<string, string>();
  return {
    id: "copy-red",
    root: "/tmp/copy-red",
    written,
    async read(path: string) {
      if (path === "src/only.ts") return SOURCE;
      return written.get(path) ?? null;
    },
    async write(path: string, content: string) {
      written.set(path, content);
    },
    async list(prefix: string) {
      return prefix === "src" ? ["src/only.ts"] : ["tests/only.test.ts"];
    },
    async run(operation) {
      if (operation === "test-files") {
        return {
          ok: false,
          command: "tsx --test tests/only.test.ts",
          exitCode: 1,
          output: "✖ formatDuration renders one hour or more (1.2ms)\nℹ tests 1\nℹ pass 0\nℹ fail 1",
          durationMs: 2,
        };
      }
      return { ok: true, command: operation, exitCode: 0, output: "", durationMs: 1 };
    },
    async diff(paths) {
      return paths.map((path) => ({ path, status: "added" as const, addedLines: 1, removedLines: 0, patch: "" }));
    },
  };
}

test("a generation bound comes from the measured rate and the size of the ask", () => {
  // The measured 7B rate: 1.01 tokens/s. A 200-token edit set needs ~198 s of
  // output; the bound adds half again for the prefill and a minute of slack.
  const bound = generationDeadlineMs(200, 1.01);
  assert.ok(bound > 380_000 && bound < 470_000, `bound was ${bound} ms`);

  // No measurement: the honest default, not a number invented from nothing.
  assert.equal(generationDeadlineMs(200, undefined), 600_000);
  // A rate so slow that the bound would run away is clamped, and a rate that is
  // not a positive number is treated as unmeasured.
  assert.equal(generationDeadlineMs(2_400, 1.01), 1_800_000);
  assert.equal(generationDeadlineMs(400, 0), 600_000);
});

test("a red test written on purpose is named, not reported as checks-failed", async () => {
  const copy = redTestCopy();
  const reason: ReasonFn = async (request: ReasonRequest) => {
    if (request.prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "hour case missing", plan: "write the test", tests: [] }));
    }
    return ok(
      JSON.stringify({
        plan: "write the failing test only",
        edits: [
          {
            path: "tests/only.test.ts",
            create:
              'import { test } from "node:test";\nimport assert from "node:assert/strict";\n' +
              'import { formatDuration } from "../src/only";\n' +
              'test("formatDuration renders one hour or more", () => assert.equal(formatDuration(3_600_000), "1h 0m"));\n',
          },
        ],
        tests: ["tests/only.test.ts"],
      }),
    );
  };

  const run = await runInternalEngineering("Write the failing test for formatDuration", {
    copyFactory: { create: async () => copy },
    reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 0,
  });

  assert.equal(run.status, "red-test", run.summary);
  assert.deepEqual(run.filesChanged, ["tests/only.test.ts"]);
  assert.match(run.summary, /fails on the current code/);
  assert.equal(run.approval, null, "a red test is not offered for application");
  assert.ok(
    run.attribution.some((entry) => entry.action === "test.red-by-design"),
    "the state is recorded, not inferred",
  );
});

test("an objective naming a function sends that function's real line range", () => {
  const sites = symbolSites("Change `formatDuration` so an hour renders 1h 0m", { "src/only.ts": SOURCE });
  assert.deepEqual(sites.missing, []);
  assert.deepEqual(sites.sites, [{ symbol: "formatDuration", path: "src/only.ts", lineFrom: 3, lineTo: 5 }]);
  assert.deepEqual(declarationRange(SOURCE, "formatDuration"), { lineFrom: 3, lineTo: 5 });
  assert.equal(declarationRange(SOURCE, "notHere"), null);
});

test("the prompt carries the symbol site, and a symbol nobody declares stops the run", async () => {
  const prompts: string[] = [];
  const reason: ReasonFn = async (request: ReasonRequest) => {
    prompts.push(request.prompt);
    if (request.prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "hour case", plan: "fix it", tests: [] }));
    }
    return ok(
      JSON.stringify({
        plan: "fix the hour case",
        edits: [
          {
            path: "src/only.ts",
            lineFrom: 3,
            lineTo: 5,
            replaceLines: "export function formatDuration(ms: number): string {\n  return `${Math.floor(ms / 3600000)}h 0m`;\n}",
            measuredOn: "src/only.ts",
            measuredLines: SOURCE.split("\n").length,
          },
        ],
        tests: ["tests/only.test.ts"],
      }),
    );
  };

  const copy = redTestCopy();
  const run = await runInternalEngineering("Change `formatDuration` so an hour renders 1h 0m", {
    copyFactory: { create: async () => copy },
    reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 0,
  });

  const implementationPrompt = prompts.find((prompt) => prompt.includes("SYMBOL SITES")) ?? "";
  assert.match(implementationPrompt, /`formatDuration` is declared in src\/only\.ts at lines 3-5/);
  assert.ok(run.attribution.some((entry) => entry.action === "symbol.located"));

  // A symbol no inspected file declares stops the run BEFORE the edit is asked for.
  const missingPrompts: string[] = [];
  const missingReason: ReasonFn = async (request: ReasonRequest) => {
    missingPrompts.push(request.prompt);
    return ok(JSON.stringify({ files: ["src/only.ts"], issue: "x", plan: "y", tests: [] }));
  };
  const missing = await runInternalEngineering("Change `nothingDeclaresThis` so it works", {
    copyFactory: { create: async () => redTestCopy() },
    reason: missingReason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 0,
  });

  assert.equal(missing.status, "failed");
  assert.equal(missing.failure?.kind, "symbol-not-found");
  assert.match(missing.summary, /nothingDeclaresThis/);
  assert.equal(
    missingPrompts.some((prompt) => prompt.includes("FILES. Each one is a numbered window")),
    false,
    "no edit was asked for after the symbol could not be found",
  );
});
