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
import { readFileSync } from "node:fs";

import {
  applyStatedEdits,
  declarationRange,
  generationDeadlineMs,
  assertionDeclaration,
  assertionInputAndExpected,
  assertionLines,
  firstReturnForInput,
  inputFunctionName,
  plainNumberInput,
  assertionsInTestFile,
  failingAssertions,
  moduleLoadFailure,
  normalizeCodeText,
  offSurfaceFinding,
  pickAssertionTest,
  readAssertionScores,
  judgeStatedRange,
  workedLineExample,
  repositoryCasesInFile,
  REPOSITORY_VERIFIER_FILE,
  measureStatedRange,
  rangeOfStatedDeclaration,
  resolveQuotedLines,
  runInternalEngineering,
  symbolSites,
  type IsolatedCopy,
} from "../src/core/engineering/InternalEngineeringWorkflow";
import type { ReasonFn, ReasonRequest, ReasonResult } from "../src/core/engineering/InternalEngineeringReasoner";
import { createReasoningRouter } from "../src/core/engineering/ReasoningRouter";
import { resolveModel } from "../src/core/ProviderModels";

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
    if (request.prompt.includes('Reply as JSON: {"path": "tests/<name>.test.ts"')) {
      return ok(
        JSON.stringify({
          path: "tests/only.test.ts",
          create:
            'import { test } from "node:test";\nimport assert from "node:assert/strict";\n' +
            'import { formatDuration } from "../src/only";\n' +
            'test("formatDuration renders one hour or more", () => assert.equal(formatDuration(3_600_000), "1h 0m"));\n',
        }),
      );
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

/**
 * H1.33 — SHE PICKS THE RANGE, AND THE RUN CHECKS HER PICK.
 *
 * Her fix text was right and her range was wrong: 266-270 is the signature, the
 * body and the closing brace, and she sent a body-only string over it. The range
 * is now something she states and the file judges before anything is written.
 */
test("a stated range is judged against the real file before anything is written", () => {
  const whole = judgeStatedRange("src/only.ts", SOURCE, {
    lineFrom: 3,
    lineTo: 5,
    replaceLines: "export function formatDuration(ms: number): string {\n  return `${Math.floor(ms / 3600000)}h 0m`;\n}",
    holdsDeclaration: "whole",
  });
  assert.equal(whole.ok, true);
  assert.deepEqual(whole.declaration, { symbol: "formatDuration", lineFrom: 3, lineTo: 5 });
  assert.match(whole.printed, /3\| export function formatDuration/);

  // The measured failure: the range starts at the signature, the text is a body.
  const bodyOverSignature = judgeStatedRange("src/only.ts", SOURCE, {
    lineFrom: 3,
    lineTo: 5,
    replaceLines: "  return `${Math.floor(ms / 3600000)}h 0m`;",
    holdsDeclaration: "body",
  });
  assert.equal(bodyOverSignature.ok, false);
  assert.match(
    bodyOverSignature.ok === false ? bodyOverSignature.finding : "",
    /starts at the signature line of `formatDuration`/,
  );
  assert.match(bodyOverSignature.printed, /4\|   return/);

  // A range that says "whole" but carries only the body.
  const claimedWhole = judgeStatedRange("src/only.ts", SOURCE, {
    lineFrom: 3,
    lineTo: 5,
    replaceLines: "  return `${Math.floor(ms / 3600000)}h 0m`;\n}",
    holdsDeclaration: "whole",
  });
  assert.equal(claimedWhole.ok, false);
  assert.match(claimedWhole.ok === false ? claimedWhole.finding : "", /does not carry that line/);

  // A range that cuts a declaration in half.
  const cut = judgeStatedRange("src/only.ts", SOURCE, {
    lineFrom: 4,
    lineTo: 7,
    replaceLines: "  return \"x\";\n}",
    holdsDeclaration: "body",
  });
  assert.equal(cut.ok, false);
  assert.match(cut.ok === false ? cut.finding : "", /cuts through a declaration/);

  // A range outside the file, and a statement that is missing.
  assert.equal(judgeStatedRange("src/only.ts", SOURCE, { lineFrom: 20, lineTo: 24, holdsDeclaration: "whole" }).ok, false);
  assert.equal(judgeStatedRange("src/only.ts", SOURCE, { lineFrom: 3, lineTo: 5 }).ok, false);

  // The wrapper refuses the whole set rather than repairing her pick.
  const applied = applyStatedEdits({ "src/only.ts": SOURCE }, [
    {
      path: "src/only.ts",
      lineFrom: 3,
      lineTo: 5,
      replaceLines: "  return `${Math.floor(ms / 3600000)}h 0m`;",
      holdsDeclaration: "body",
      measuredOn: "src/only.ts",
      measuredLines: SOURCE.split("\n").length,
    },
  ]);
  assert.equal(applied.ok, false);
  assert.equal(applied.ok === false && applied.rangeNotResolved, true);
  assert.equal(applied.ok === false ? applied.declaration : "", "formatDuration is declared in src/only.ts");
});

test("a range that keeps failing stops the run as range-not-resolved, with both ranges printed", async () => {
  const prompts: string[] = [];
  const reason: ReasonFn = async (request: ReasonRequest) => {
    prompts.push(request.prompt);
    if (request.prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "hour case", plan: "fix it", tests: [] }));
    }
    // The measured pick: signature line to closing brace, and she says "body".
    if (request.prompt.includes("State ONLY the range you will replace")) {
      return ok(JSON.stringify({ lineFrom: 3, lineTo: 5, holdsDeclaration: "body" }));
    }
    return ok(JSON.stringify({ replaceLines: "  return `${Math.floor(ms / 3600000)}h 0m`;" }));
  };

  const run = await runInternalEngineering("Change `formatDuration` so an hour renders 1h 0m", {
    copyFactory: { create: async () => redTestCopy() },
    reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 4,
  });

  assert.equal(run.status, "failed");
  assert.equal(run.failure?.kind, "range-not-resolved");
  assert.match(run.failure?.detail ?? "", /she stated src\/only\.ts lines 3-5 \(body\)/);
  assert.match(run.failure?.detail ?? "", /the declaration is formatDuration in src\/only\.ts/);

  // The printed lines and the re-asks are in the record, not inferred.
  const printed = run.attribution.filter((entry) => entry.action === "range.printed");
  assert.ok(printed.length >= 3, `printed ${printed.length} ranges`);
  assert.match(printed[0].detail, /3\| export function formatDuration/);
  assert.ok(run.attribution.filter((entry) => entry.action === "range.refused").length >= 3);
  const reasks = prompts.filter((prompt) => prompt.includes("THE REAL LINES AT THE RANGE YOU STATED"));
  assert.ok(reasks.length >= 2, `she was re-asked ${reasks.length} times`);
  assert.match(reasks[0], /starts at the signature line of `formatDuration`/);
  /*
   * PART 21 — THE RE-ASK DOES NOT CARRY THE ANSWER.
   *
   * The declaration is lines 3-5. A re-ask that repeats that is the guard
   * handing her the range it refused, so it must not appear in any re-ask.
   */
  for (const prompt of reasks) {
    assert.equal(/lines 3-5/.test(prompt), false, "a re-ask named the declaration's true lines");
    assert.equal(/declared in src\/only\.ts at lines/.test(prompt), false, "a re-ask named the declaration's true lines");
  }
});

test("a whole-declaration range she states is printed and applied", async () => {
  const copy = redTestCopy();
  const reason: ReasonFn = async (request: ReasonRequest) => {
    if (request.prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "hour case", plan: "fix it", tests: [] }));
    }
    if (request.prompt.includes("State ONLY the range you will replace")) {
      return ok(JSON.stringify({ lineFrom: 3, lineTo: 5, holdsDeclaration: "whole" }));
    }
    if (request.prompt.includes('Reply as JSON: {"path": "tests/<name>.test.ts"')) {
      return ok(
        JSON.stringify({
          path: "tests/only.test.ts",
          create:
            'import { test } from "node:test";\nimport assert from "node:assert/strict";\n' +
            'import { formatDuration } from "../src/only";\n' +
            'test("formatDuration renders one hour or more", () => assert.equal(formatDuration(3_600_000), "1h 0m"));\n',
        }),
      );
    }

    return ok(
      JSON.stringify({
        replaceLines: "export function formatDuration(ms: number): string {\n  return `${Math.floor(ms / 3600000)}h 0m`;\n}",
      }),
    );
  };

  const run = await runInternalEngineering("Change `formatDuration` so an hour renders 1h 0m", {
    copyFactory: { create: async () => copy },
    reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 0,
  });

  const printed = run.attribution.find((entry) => entry.action === "range.printed");
  assert.match(printed?.detail ?? "", /3\| export function formatDuration/);
  assert.ok(run.attribution.some((entry) => entry.action === "change.staged"), "the edit she picked was applied");
  assert.equal(copy.written.get("src/only.ts")?.includes("3600000"), true);
});

/**
 * PART 17 — ONE STATEMENT PER CALL.
 *
 * The 7B fills any single budget it gets (1,601 of 1,600; 2,401 of 2,400). The
 * fix is asked in two small calls when the target is one known declaration: the
 * range, then the replacement for that range.
 */
test("the fix is asked in two small calls: the range, then its replacement", async () => {
  const prompts: Array<{ purpose?: string }> = [];
  const seen: string[] = [];
  const budgets: Array<{ purpose: string; maxTokens?: number }> = [];
  const reason: ReasonFn = async (request: ReasonRequest) => {
    const prompt = request.prompt;
    if (prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "hour case", plan: "fix it", tests: [] }));
    }
    if (prompt.includes('Reply as JSON: {"path": "tests/<name>.test.ts"')) {
      seen.push("test");
      budgets.push({ purpose: "test", maxTokens: request.maxTokens });
      return ok(
        JSON.stringify({
          path: "tests/only.test.ts",
          create: 'import { test } from "node:test";\nimport assert from "node:assert/strict";\n',
        }),
      );
    }
    if (prompt.includes("State ONLY the range you will replace")) {
      seen.push("range");
      budgets.push({ purpose: "range", maxTokens: request.maxTokens });
      prompts.push({ purpose: "range" });
      return ok(JSON.stringify({ lineFrom: 3, lineTo: 5, holdsDeclaration: "whole" }));
    }
    if (prompt.includes("Write ONLY the text those lines become")) {
      seen.push("replacement");
      budgets.push({ purpose: "replacement", maxTokens: request.maxTokens });
      assert.match(prompt, /export function formatDuration/, "the lines at her range are in the prompt");
      // PART 21: the replacement is copied into the file, so the ask carries no
      // `N| ` prefixes for her to copy.
      assert.equal(/\b3\| /.test(prompt), false, "the replacement ask carried line-number prefixes");
      return ok(
        JSON.stringify({
          replaceLines:
            "export function formatDuration(ms: number): string {\n  return `${Math.floor(ms / 3600000)}h 0m`;\n}",
        }),
      );
    }
    return ok(JSON.stringify({ edits: [], plan: "nothing", tests: [] }));
  };

  const copy = redTestCopy();
  const run = await runInternalEngineering("Change `formatDuration` so an hour renders 1h 0m", {
    copyFactory: { create: async () => copy },
    reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 0,
  });

  assert.deepEqual(seen, ["range", "replacement", "test"], `calls: ${seen.join(", ")}`);
  assert.equal(budgets[0].maxTokens, 200);
  assert.equal(budgets[1].maxTokens, 600);
  assert.ok(run.attribution.some((entry) => entry.action === "range.printed"), "her range and its real lines are in the record");
  assert.ok(run.attribution.some((entry) => entry.action === "change.staged"), "her replacement reached the copy");
  assert.equal(copy.written.get("src/only.ts")?.includes("3600000"), true);
});

/**
 * PART 18 — THE SPLIT DOES NOT DEPEND ON A NAMED SYMBOL.
 *
 * The objective below names nothing: no backticked identifier, no `function X`.
 * The run still asks in small calls — the file, the range, the replacement, the
 * test — and the record keeps each call's ask, budget and parsed answer.
 */
test("an objective that names no symbol is still asked in small calls", async () => {
  const seen: Array<{ purpose: string; maxTokens?: number }> = [];
  const reason: ReasonFn = async (request: ReasonRequest) => {
    const prompt = request.prompt;
    if (prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "durations read as minutes", plan: "fix it", tests: [] }));
    }
    if (prompt.includes("Pick the ONE file the change belongs in")) {
      seen.push({ purpose: "target", maxTokens: request.maxTokens });
      assert.match(prompt, /src\/only\.ts holds .*formatDuration/, "the candidates are printed with what each holds");
      return ok(JSON.stringify({ path: "src/only.ts" }));
    }
    if (prompt.includes("State ONLY the range you will replace")) {
      seen.push({ purpose: "range", maxTokens: request.maxTokens });
      return ok(JSON.stringify({ lineFrom: 3, lineTo: 5, holdsDeclaration: "whole" }));
    }
    if (prompt.includes("Write ONLY the text those lines become")) {
      seen.push({ purpose: "replacement", maxTokens: request.maxTokens });
      return ok(JSON.stringify({ replaceLines: "export function formatDuration(ms: number): string {\n  return `${Math.floor(ms / 3600000)}h 0m`;\n}" }));
    }
    if (prompt.includes('Reply as JSON: {"path": "tests/<name>.test.ts"')) {
      seen.push({ purpose: "test", maxTokens: request.maxTokens });
      return ok(JSON.stringify({ path: "tests/only.test.ts", create: 'import { test } from "node:test";\n' }));
    }
    return ok(JSON.stringify({ edits: [], plan: "nothing", tests: [] }));
  };

  const copy = redTestCopy();
  const run = await runInternalEngineering("Make the duration text show whole hours and minutes", {
    copyFactory: { create: async () => copy },
    reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 0,
  });

  assert.deepEqual(
    seen.map((entry) => entry.purpose),
    ["target", "range", "replacement", "test"],
    `calls: ${seen.map((entry) => entry.purpose).join(", ")}`,
  );
  assert.deepEqual(seen.map((entry) => entry.maxTokens), [64, 200, 600, 900]);
  assert.ok(run.attribution.some((entry) => entry.action === "target.chosen"), "her file choice is recorded");
  assert.ok(run.attribution.some((entry) => entry.action === "range.printed"), "her range and its lines are recorded");
  assert.ok(run.attribution.some((entry) => entry.action === "test.written"), "her test file is recorded");
  assert.ok(run.attribution.some((entry) => entry.action === "change.staged"), "both of her edits reached the copy");
  assert.match(copy.written.get("src/only.ts") ?? "", /3600000/);
  assert.equal(copy.written.has("tests/only.test.ts"), true);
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
  assert.match(implementationPrompt, /formatDuration is declared in src\/only\.ts at lines 3-5/);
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

/**
 * PART 20 — A LANE ABORT IS NOT A REFUSAL BY HER.
 *
 * Measured on 2026-12-14: a 48-token range ask at 1.55 tokens/s was bounded at
 * the old 120 s floor and llama.cpp aborted inside it while still reading its
 * prompt. The call is now asked once more with twice the bound, and both bounds
 * and both replies stay in the record. Here the abort comes from the stub, so
 * what is measured is the pathway's retry, not the lane.
 */
test("a small call the lane aborts is asked once more with twice the bound", async () => {
  const written = new Map<string, string>();
  const greenCopy: IsolatedCopy = {
    id: "copy-green",
    root: "/tmp/copy-green",
    async read(path: string) {
      if (path === "src/only.ts") return SOURCE;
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
      return paths.map((path) => ({ path, status: "modified" as const, addedLines: 1, removedLines: 1, patch: "" }));
    },
  };

  let rangeCalls = 0;
  const reason: ReasonFn = async (request: ReasonRequest) => {
    const prompt = request.prompt;
    if (prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "minutes read as seconds", plan: "fix it", tests: [] }));
    }
    if (prompt.includes("Pick the ONE file the change belongs in")) return ok(JSON.stringify({ path: "src/only.ts" }));
    if (prompt.includes("State ONLY the range you will replace")) {
      rangeCalls += 1;
      if (rangeCalls === 1) {
        return {
          ok: false,
          text: "",
          provider: "local",
          model: "stub-7b",
          durationMs: 240_000,
          error: "the bundled local runtime failed while generating: This operation was aborted",
        };
      }
      return ok(JSON.stringify({ lineFrom: 3, lineTo: 5, holdsDeclaration: "whole" }));
    }
    if (prompt.includes("Write ONLY the text those lines become")) {
      return ok(JSON.stringify({ replaceLines: "export function formatDuration(ms: number): string {\n  return `${Math.floor(ms / 60_000)}m ${Math.floor((ms % 60_000) / 1000)}s`;\n}" }));
    }
    if (prompt.includes('Reply as JSON: {"path": "tests/<name>.test.ts"')) {
      return ok(JSON.stringify({ path: "tests/only.test.ts", create: 'import { test } from "node:test";\ntest("x", () => {});\n' }));
    }
    return ok(JSON.stringify({ edits: [], plan: "nothing", tests: [] }));
  };

  const run = await runInternalEngineering("A duration must never print sixty seconds", {
    copyFactory: { create: async () => greenCopy },
    reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 0,
  });

  assert.equal(rangeCalls, 2, "the aborted range call was asked again");
  const rangeBounds = run.attribution
    .filter((entry) => entry.action === "deadline.set" && entry.detail.startsWith("range:"))
    .map((entry) => Number(/(\d+) s bound/.exec(entry.detail)?.[1] ?? 0));
  const extended = run.attribution.find((entry) => entry.action === "deadline.extended");
  assert.ok(extended, "the retry and its new bound are in the record");
  const retryBound = Number(/one retry with a (\d+) s bound/.exec(extended?.detail ?? "")?.[1] ?? 0);
  assert.equal(rangeBounds.length, 1, "the first bound is recorded once");
  assert.equal(retryBound, rangeBounds[0] * 2, `retry ${retryBound} s was not twice ${rangeBounds[0]} s`);
  const rangeReplies = (run.replies ?? []).filter((reply) => reply.purpose === "range");
  assert.equal(rangeReplies.length, 2, "both the abort and the answer are kept");
  assert.equal(rangeReplies[0].ok, false);
  assert.equal(rangeReplies[1].ok, true);
  assert.equal(run.status, "awaiting-approval", run.summary);
});

/**
 * PART 20 — "WRITE A TEST" INSIDE A CODE OBJECTIVE IS NOT A TEST-ONLY RUN.
 *
 * Measured 2026-12-14: an objective that asked to fix two helpers and to write
 * a test was read as test-only, so the file, range and replacement calls were
 * skipped and the run stopped as `red-test` with no source edit. The phrase now
 * decides only when the objective asks for no code work.
 */
test("an objective that asks for a fix and a test still asks for the source edit", async () => {
  const seen: string[] = [];
  const reason: ReasonFn = async (request: ReasonRequest) => {
    const prompt = request.prompt;
    if (prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "two values are wrong", plan: "fix them", tests: [] }));
    }
    if (prompt.includes("Pick the ONE file the change belongs in")) {
      seen.push("target");
      return ok(JSON.stringify({ path: "src/only.ts" }));
    }
    if (prompt.includes("State ONLY the range you will replace")) {
      seen.push("range");
      return ok(JSON.stringify({ lineFrom: 3, lineTo: 5, holdsDeclaration: "whole" }));
    }
    if (prompt.includes("Write ONLY the text those lines become")) {
      seen.push("replacement");
      return ok(JSON.stringify({ replaceLines: "export function formatDuration(ms: number): string {\n  return `${Math.floor(ms / 60_000)}m 0s`;\n}" }));
    }
    if (prompt.includes('Reply as JSON: {"path": "tests/<name>.test.ts"')) {
      seen.push("test");
      return ok(JSON.stringify({ path: "tests/only.test.ts", create: 'import { test } from "node:test";\ntest("x", () => {});\n' }));
    }
    return ok(JSON.stringify({ edits: [], plan: "nothing", tests: [] }));
  };

  const copy = redTestCopy();
  await runInternalEngineering("Fix the duration text and write a test for it", {
    copyFactory: { create: async () => copy },
    reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 0,
  });

  assert.deepEqual(seen, ["target", "range", "replacement", "test"], `calls: ${seen.join(", ")}`);
});

/**
 * PART 20 — A REPLACEMENT IDENTICAL TO ITS RANGE IS NOT A CHANGE.
 *
 * Measured 2026-12-14: she stated range 123-133, sent the same lines back, and
 * created her test. The test failed on the untouched code and the run was
 * reported as `red-test`, which reads as success while no source line changed.
 */
test("a replacement that leaves the source as it was is refused, not reported as red-by-design", async () => {
  const seen: string[] = [];
  const reason: ReasonFn = async (request: ReasonRequest) => {
    const prompt = request.prompt;
    if (prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "a value is wrong", plan: "fix it", tests: [] }));
    }
    if (prompt.includes("Pick the ONE file the change belongs in")) return ok(JSON.stringify({ path: "src/only.ts" }));
    if (prompt.includes("State ONLY the range you will replace")) {
      seen.push("range");
      return ok(JSON.stringify({ lineFrom: 3, lineTo: 5, holdsDeclaration: "whole" }));
    }
    if (prompt.includes("Write ONLY the text those lines become")) {
      // Exactly the lines the range already holds.
      seen.push("replacement-unchanged");
      return ok(JSON.stringify({ replaceLines: "export function formatDuration(ms: number): string {\n  return `${Math.floor(ms / 60_000)}m 0s`;\n}" }));
    }
    if (prompt.includes('Reply as JSON: {"path": "tests/<name>.test.ts"')) {
      return ok(JSON.stringify({ path: "tests/only.test.ts", create: 'import { test } from "node:test";\ntest("x", () => {});\n' }));
    }
    return ok(JSON.stringify({ edits: [], plan: "nothing", tests: [] }));
  };

  const copy = redTestCopy();
  const run = await runInternalEngineering("Fix the duration value and check it", {
    copyFactory: { create: async () => copy },
    reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 0,
  });

  assert.ok(run.attribution.some((entry) => entry.action === "change.unchanged"), "the no-op edit is named in the record");
  assert.equal(run.attribution.some((entry) => entry.action === "test.red-by-design"), false, "a no-op source edit is not a red-by-design pass");
});

/**
 * PART 21 — A GUARD SAYS WHAT IS WRONG, NEVER WHERE TO END.
 *
 * Measured 2026-12-14: the refusal read "Start at 266 and end at 278", which is
 * the answer to the call it was refusing. The declaration below is lines 4-9;
 * no refusal about it may name 4 or 9 as its bounds.
 */
test("no refusal names the declaration's true first or last line", () => {
  const content = ["// one", "// two", "// three", "export function f(ms: number): string {", "  const a = 1;", "  const b = 2;", "  const c = 3;", "  return `${a}${b}${c}`;", "}", "", "export const after = 1;", ""].join("\n");

  const cuts = judgeStatedRange("src/x.ts", content, { lineFrom: 3, lineTo: 7, holdsDeclaration: "whole" });
  const part = judgeStatedRange("src/x.ts", content, { lineFrom: 4, lineTo: 7, holdsDeclaration: "whole" });
  const bodyClaim = judgeStatedRange("src/x.ts", content, { lineFrom: 4, lineTo: 9, holdsDeclaration: "body" });

  for (const verdict of [cuts, part, bodyClaim]) {
    assert.equal(verdict.ok, false);
    assert.equal(/start at \d+ and end at \d+/i.test(verdict.finding), false, verdict.finding);
    assert.equal(/lines 4-9/.test(verdict.finding), false, `the declaration's own bounds leaked: ${verdict.finding}`);
    assert.equal(/whole declaration is 4-9/i.test(verdict.finding), false, verdict.finding);
  }
});

/**
 * PART 21 — A REVISION ASKS THE RANGE ALONE, THEN THE REPLACEMENT ALONE.
 */
test("a revision asks the range alone and then the replacement, never a whole edit set", async () => {
  const revisionPrompts: string[] = [];
  let rangeCalls = 0;
  const reason: ReasonFn = async (request: ReasonRequest) => {
    const prompt = request.prompt;
    if (prompt.includes("THE CHANGE FAILED ITS CHECKS")) {
      revisionPrompts.push(prompt);
      if (prompt.includes("State ONLY the range you will replace")) {
        return ok(JSON.stringify({ lineFrom: 3, lineTo: 5, holdsDeclaration: "whole" }));
      }
      if (prompt.includes("Write ONLY the text those lines become")) {
        return ok(JSON.stringify({ replaceLines: "export function formatDuration(ms: number): string {\n  return `${Math.floor(ms / 3600)}m 0s`;\n}" }));
      }
      return ok(JSON.stringify({ edits: [], plan: "nothing", tests: [] }));
    }
    if (prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "a value is wrong", plan: "fix it", tests: [] }));
    }
    if (prompt.includes("Pick the ONE file the change belongs in")) return ok(JSON.stringify({ path: "src/only.ts" }));
    if (prompt.includes("State ONLY the range you will replace")) {
      rangeCalls += 1;
      return ok(JSON.stringify({ lineFrom: 3, lineTo: 5, holdsDeclaration: "whole" }));
    }
    if (prompt.includes("Write ONLY the text those lines become")) {
      return ok(JSON.stringify({ replaceLines: "export function formatDuration(ms: number): string {\n  return `${Math.floor(ms / 60_000)}m 0s`;\n}" }));
    }
    if (prompt.includes('Reply as JSON: {"path": "tests/<name>.test.ts"')) {
      return ok(JSON.stringify({ path: "tests/only.test.ts", create: 'import { test } from "node:test";\ntest("x", () => {});\n' }));
    }
    return ok(JSON.stringify({ edits: [], plan: "nothing", tests: [] }));
  };

  const copy = redTestCopy();
  const run = await runInternalEngineering("Fix the duration value and check it", {
    copyFactory: { create: async () => copy },
    reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 1,
  });

  /*
   * PART 23: the range she stated in the first pass is kept for the repair, so
   * the revision asks the replacement alone and never asks the range again.
   */
  assert.ok(rangeCalls >= 1, "the first pass asked a range");
  assert.equal(revisionPrompts.length, 1, `revision asks: ${revisionPrompts.length}`);
  assert.ok(revisionPrompts[0].includes("Write ONLY the text those lines become"), "the revision asked for the replacement alone");
  assert.match(revisionPrompts[0], /THE CHANGE FAILED ITS CHECKS/);
  assert.match(revisionPrompts[0], /YOUR RANGE 3-5 OF src\/only\.ts \(holdsDeclaration: whole\)/, "the range is the first statement");
  assert.equal(/Reply as JSON: \{"plan"/.test(revisionPrompts[0]), false, "a revision ask carried a whole edit set");
  assert.equal(revisionPrompts[0].includes("State ONLY the range you will replace"), false, "the revision did not ask the range again");
});

/**
 * PART 22 — SHE NAMES THE LINES BY THEIR TEXT, THE RUN COUNTS THEM.
 *
 * Measured 2026-12-14 (`h1-33-loop-k5/k6/k7`): she found the right file and the
 * right declaration every time and then got the arithmetic wrong. Counting is
 * not the engineering being tested, so the range call asks for two quoted lines.
 */
const QUOTED_FIXTURE = [
  "// one",
  "export function f(ms: number): string {",
  "  const a = 1;",
  "  const a = 1;",
  "  return `${a}`;",
  "}",
  "export const after = 1;",
  "",
].join("\n");

test("a range given as two quoted lines is measured to the right numbers", () => {
  const measured = resolveQuotedLines(
    "src/x.ts",
    QUOTED_FIXTURE,
    "export function f(ms: number): string {",
    "}",
  );
  assert.deepEqual(measured, { ok: true, lineFrom: 2, lineTo: 6 });

  // A quote that still carries the listing's `N| ` prefix is measured the same.
  const prefixed = resolveQuotedLines("src/x.ts", QUOTED_FIXTURE, "2| export function f(ms: number): string {", "6| }");
  assert.deepEqual(prefixed, { ok: true, lineFrom: 2, lineTo: 6 });

  // And the measured numbers go through the same guard as a stated range.
  const verdict = judgeStatedRange("src/x.ts", QUOTED_FIXTURE, { lineFrom: 2, lineTo: 6, holdsDeclaration: "whole" });
  assert.equal(verdict.ok, true, verdict.finding);
});

test("a quoted line that matches twice is refused as ambiguous, with the copies shown", () => {
  const measured = measureStatedRange("src/x.ts", QUOTED_FIXTURE, {
    firstLine: "  const a = 1;",
    lastLine: "}",
    holdsDeclaration: "whole",
  });
  assert.equal(measured.ok, false);
  if (measured.ok) return;
  assert.equal(measured.action, "range.ambiguous");
  assert.match(measured.finding, /appears 2 times/);
  assert.match(measured.finding, /3\| +const a = 1;/, "the first copy is shown");
  assert.match(measured.finding, /4\| +const a = 1;/, "the second copy is shown");
});

test("a repeated last line is measured to its first copy after the first line", () => {
  // `}` ends almost every declaration, so it is measured, not refused; the
  // record says which copy the run took.
  const twoFunctions = [
    "export function f(): void {",
    "  const a = 1;",
    "}",
    "",
    "export function g(): void {",
    "  const b = 2;",
    "}",
    "",
  ].join("\n");
  const measured = resolveQuotedLines("src/x.ts", twoFunctions, "export function f(): void {", "}");
  assert.equal(measured.ok, true);
  if (!measured.ok) return;
  assert.equal(measured.lineFrom, 1);
  assert.equal(measured.lineTo, 3, "the first `}` after her first line, not the last one in the file");
  assert.match(measured.note ?? "", /first copy at or after her first line, line 3/);
});

test("a quoted line that matches nowhere is refused", () => {
  const measured = measureStatedRange("src/x.ts", QUOTED_FIXTURE, {
    firstLine: "  const z = 9;",
    lastLine: "}",
    holdsDeclaration: "whole",
  });
  assert.equal(measured.ok, false);
  if (measured.ok) return;
  assert.equal(measured.action, "range.unmatched");
  assert.match(measured.finding, /does not appear in src\/x\.ts/);
});

test("her replacement carries no line numbers, and a numbered one is refused", async () => {
  let replacements = 0;
  const reason: ReasonFn = async (request: ReasonRequest) => {
    const prompt = request.prompt;
    if (prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "hour case", plan: "fix it", tests: [] }));
    }
    if (prompt.includes('Reply as JSON: {"path": "tests/<name>.test.ts"')) {
      return ok(JSON.stringify({ path: "tests/only.test.ts", create: 'import { test } from "node:test";\n' }));
    }
    if (prompt.includes("State ONLY the range you will replace")) {
      // She names the lines by their text; the run measures them.
      return ok(
        JSON.stringify({
          firstLine: "export function formatDuration(ms: number): string {",
          lastLine: "}",
          holdsDeclaration: "whole",
        }),
      );
    }
    if (prompt.includes("Write ONLY the text those lines become")) {
      replacements += 1;
      if (replacements === 1) {
        // The listing's numbers copied into the replacement: refused, asked again.
        return ok(
          JSON.stringify({
            replaceLines: "3| export function formatDuration(ms: number): string {\n4|   return `${Math.floor(ms / 3600000)}h 0m`;\n5| }",
          }),
        );
      }
      return ok(
        JSON.stringify({
          replaceLines: "export function formatDuration(ms: number): string {\n  return `${Math.floor(ms / 3600000)}h 0m`;\n}",
        }),
      );
    }
    return ok(JSON.stringify({ edits: [], plan: "nothing", tests: [] }));
  };

  const copy = redTestCopy();
  const run = await runInternalEngineering("Change `formatDuration` so an hour renders 1h 0m", {
    copyFactory: { create: async () => copy },
    reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 0,
  });

  assert.equal(replacements, 2, "the numbered replacement was refused and asked again");
  assert.ok(run.attribution.some((entry) => entry.action === "replacement.numbered"), "the refusal is in the record");
  const measured = run.attribution.find((entry) => entry.action === "range.printed");
  assert.match(measured?.detail ?? "", /src\/only\.ts 3-5 \(she quoted/, "her two lines measured to 3-5");
  assert.match(measured?.detail ?? "", /export function formatDuration\(ms: number\): string \{/, "her first quoted line is in the record");
  assert.match(measured?.detail ?? "", /… "\}"/, "her last quoted line is in the record");
  const written = copy.written.get("src/only.ts") ?? "";
  assert.equal(/^\s*\d+\|\s/m.test(written), false, "no line-number prefix reached the file");
  assert.equal(written.includes("3600000"), true, "her replacement is what was written");
});

/**
 * PART 23 — A REPAIR KEEPS THE RANGE SHE ALREADY STATED.
 *
 * Measured 2026-12-14 (`h1-33-text-k10`): she picked 266-278, the whole
 * declaration, with no re-ask, and the repair asked her for the range again.
 * The repair now asks only for the replacement, for the declaration she stated,
 * printed again from the edited file, with the failing assertion in front of her.
 */
function assertionFailureCopy(output: string): IsolatedCopy & { written: Map<string, string> } {
  const written = new Map<string, string>();
  return {
    id: "copy-assert",
    root: "/tmp/copy-assert",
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
        return { ok: false, command: "tsx --test tests/only.test.ts", exitCode: 1, output, durationMs: 2 };
      }
      return { ok: true, command: operation, exitCode: 0, output: "", durationMs: 1 };
    },
    async diff(paths) {
      return paths.map((path) => ({ path, status: "added" as const, addedLines: 1, removedLines: 0, patch: "" }));
    },
  } as unknown as IsolatedCopy & { written: Map<string, string> };
}

const FAILING_ASSERTION = [
  "✖ formatDuration renders one hour or more (1.2ms)",
  "node:internal/modules/run_main:107",
  "triggerUncaughtException(",
  "^",
  "AssertionError [ERR_ASSERTION]: formatDuration should return '1m 0s' for 59950 ms",
  "    at Object.<anonymous> (/tmp/copy-assert/tests/only.test.ts:7:8)",
  "    at Module._compile (node:internal/modules/cjs/loader:1234:14)",
  "  {",
  "    generatedMessage: false,",
  "    code: 'ERR_ASSERTION',",
  "    actual: '60.0 s',",
  "    expected: '1m 0s',",
  "    operator: 'strictEqual',",
  "  }",
].join("\n");

test("assertionLines prints what it called, what it got and what it wanted, line by line", () => {
  const lines = assertionLines(FAILING_ASSERTION).split("\n");
  assert.equal(lines[0], "AssertionError [ERR_ASSERTION]: formatDuration should return '1m 0s' for 59950 ms");
  assert.ok(lines.some((line) => /^at Object\.<anonymous> \(.*tests\/only\.test\.ts:7:8\)/.test(line)), "the call line is kept");
  assert.ok(lines.includes("actual: '60.0 s',"), "what it got");
  assert.ok(lines.includes("expected: '1m 0s',"), "what it wanted");
  assert.equal(lines.some((line) => line.startsWith("at Module._compile")), false, "the node internals are not shown");
});

test("a revision asks only for the replacement, and the range comes from the first statement", async () => {
  const revisionPrompts: string[] = [];
  let rangeCalls = 0;
  let replacements = 0;
  const reason: ReasonFn = async (request: ReasonRequest) => {
    const prompt = request.prompt;
    if (prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "hour case", plan: "fix it", tests: [] }));
    }
    if (prompt.includes("Pick the ONE file the change belongs in")) return ok(JSON.stringify({ path: "src/only.ts" }));
    if (prompt.includes("Pick the ONE file the change belongs in")) return ok(JSON.stringify({ path: "src/only.ts" }));
    if (prompt.includes('Reply as JSON: {"path": "tests/<name>.test.ts"')) {
      return ok(JSON.stringify({ path: "tests/only.test.ts", create: 'import { test } from "node:test";\n' }));
    }
    if (prompt.includes("State ONLY the range you will replace")) {
      rangeCalls += 1;
      return ok(
        JSON.stringify({
          firstLine: "export function formatDuration(ms: number): string {",
          lastLine: "}",
          holdsDeclaration: "whole",
        }),
      );
    }
    if (prompt.includes("Write ONLY the text those lines become")) {
      replacements += 1;
      if (prompt.includes("THE CHANGE FAILED ITS CHECKS")) revisionPrompts.push(prompt);
      // The first replacement keeps the signature and changes the value; the
      // repair follows the assertion and is a different text again.
      return ok(
        JSON.stringify({
          replaceLines:
            replacements === 1
              ? "export function formatDuration(ms: number): string {\n  return \"first\";\n}"
              : "export function formatDuration(ms: number): string {\n  return \"repaired\";\n}",
        }),
      );
    }
    return ok(JSON.stringify({ edits: [], plan: "nothing", tests: [] }));
  };

  const copy = assertionFailureCopy(FAILING_ASSERTION);
  const run = await runInternalEngineering("Change `formatDuration` so 59950 renders 1m 0s", {
    copyFactory: { create: async () => copy },
    reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 1,
  });

  assert.equal(rangeCalls, 1, "the range was asked once, in the first pass, and never again");
  // PART 24: the repair follows the failing assertion, so this copy (which never
  // goes green) gets two repairs on the same assertion and then the cap.
  // PART 26: the model repeats its own last text ("repaired") on the second
  // ask, so it is recorded as `repair.repeated`, not applied, and asked once
  // more; the second repeat stops that assertion.
  assert.equal(replacements, 4, "one replacement in the first pass, one repair, and two asks in the final round");
  assert.equal(revisionPrompts.length, 3, "each repair asked for the replacement only");
  assert.equal(run.attribution.filter((entry) => entry.action === "repair.applied").length, 1, "a repeated text is never applied");
  assert.equal(run.attribution.filter((entry) => entry.action === "repair.repeated").length, 2, "two repeats are recorded");
  const ask = revisionPrompts[0];
  assert.match(ask, /THE FAILING ASSERTION, VERBATIM:\nAssertionError \[ERR_ASSERTION\]: formatDuration should return '1m 0s' for 59950 ms/, "the failing assertion is printed plainly");
  assert.match(ask, /actual: '60\.0 s'/, "what it got");
  assert.match(ask, /expected: '1m 0s'/, "what it wanted");
  assert.match(ask, /YOUR RANGE 3-5 OF src\/only\.ts \(holdsDeclaration: whole\)/, "the range is the declaration she stated");
  assert.match(ask, /THE REAL LINES AT THAT RANGE AFTER YOUR EDIT\. Copy only the text, never a line number:\nexport function formatDuration\(ms: number\): string \{\n  return "first";\n\}/, "the real lines at her range after her edit are in the ask");
  // PART 29: the whole function is printed with line numbers for reading, after the plain range.
  const rewrite = (ask.split("THE REAL LINES AT THAT RANGE AFTER YOUR EDIT. Copy only the text, never a line number:\n")[1] ?? "").split("\n\n")[0];
  assert.equal(/^\s*\d+\|\s/m.test(rewrite), false, "no line numbers in the lines she is asked to rewrite");
  assert.ok(run.attribution.some((entry) => entry.action === "repair.planned"), "the repair's own range is in the record");
  assert.ok(run.attribution.some((entry) => entry.action === "repair.applied"), "her repair was applied");
  assert.equal(copy.written.get("src/only.ts")?.includes('return "repaired";'), true, "her repair is what was written");
});

test("rangeOfStatedDeclaration finds the declaration she stated again after her edit", () => {
  const edited = SOURCE.replace(
    "  return `${Math.floor(ms / 60_000)}m 0s`;",
    "  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;\n  return `${Math.floor(ms / 60_000)}m 0s`;",
  );
  const kept = rangeOfStatedDeclaration("src/only.ts", edited, {
    firstLineText: "export function formatDuration(ms: number): string {",
    holdsDeclaration: "whole",
  });
  assert.deepEqual(kept, { lineFrom: 3, lineTo: 6, holdsDeclaration: "whole" }, "the declaration grew by one line and the range grew with it");
  const body = rangeOfStatedDeclaration("src/only.ts", edited, {
    firstLineText: "export function formatDuration(ms: number): string {",
    holdsDeclaration: "body",
  });
  assert.deepEqual(body, { lineFrom: 4, lineTo: 6, holdsDeclaration: "body" });
  assert.equal(
    rangeOfStatedDeclaration("src/only.ts", edited, { firstLineText: "export function gone(): void {", holdsDeclaration: "whole" }),
    null,
    "a signature that is gone leaves no kept range",
  );
});

test("a repair that quotes two lines may still change the range", async () => {
  let changed = 0;
  let replacements = 0;
  const reason: ReasonFn = async (request: ReasonRequest) => {
    const prompt = request.prompt;
    if (prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "hour case", plan: "fix it", tests: [] }));
    }
    if (prompt.includes('Reply as JSON: {"path": "tests/<name>.test.ts"')) {
      return ok(JSON.stringify({ path: "tests/only.test.ts", create: 'import { test } from "node:test";\n' }));
    }
    if (prompt.includes("State ONLY the range you will replace")) {
      return ok(
        JSON.stringify({
          firstLine: "export function formatDuration(ms: number): string {",
          lastLine: "}",
          holdsDeclaration: "whole",
        }),
      );
    }
    if (prompt.includes("Write ONLY the text those lines become")) {
      replacements += 1;
      if (!prompt.includes("THE CHANGE FAILED ITS CHECKS")) {
        return ok(
          JSON.stringify({
            replaceLines: "export function formatDuration(ms: number): string {\n  return \"first\";\n}",
          }),
        );
      }
      // In the repair she quotes two lines: the other declaration.
      return ok(
        JSON.stringify({
          firstLine: "export function after(): void {}",
          lastLine: "export function after(): void {}",
          holdsDeclaration: "whole",
          // A range that starts at a signature must put that line back.
          replaceLines: "export function after(): void {}\nexport const repaired = 1;",
        }),
      );
    }
    return ok(JSON.stringify({ edits: [], plan: "nothing", tests: [] }));
  };

  // No `AssertionError` in the output: no assertion names a declaration, so the
  // kept-range path runs and her quoted change of range is the thing measured.
  const copy = assertionFailureCopy("✖ the value is wrong (1.2ms)\nℹ fail 1");
  const run = await runInternalEngineering("Change `formatDuration` so 59950 renders 1m 0s", {
    copyFactory: { create: async () => copy },
    reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 1,
  });

  assert.equal(replacements, 2);
  const change = run.attribution.find((entry) => entry.action === "range.changed");
  assert.ok(change, "the quoted change of range is in the record");
  assert.match(change?.detail ?? "", /src\/only\.ts 7-7 \(whole\)/);
  changed += 1;
  assert.equal(changed, 1);
  assert.equal(copy.written.get("src/only.ts")?.includes("export const repaired = 1;"), true, "her repair went to the range she quoted");
});

/**
 * PART 24 — ONE REPAIR PER FAILING ASSERTION, EACH WITH ITS OWN DECLARATION.
 *
 * Measured 2026-12-14 (`h1-33-keep-k11/k12/k13`): every repair was asked for the
 * declaration she picked in the first pass, so `relativeTime` was never in front
 * of her. The repair now follows the assertion.
 */
const TWO_HELPERS = [
  "export const other = 1;",
  "",
  "export function formatDuration(ms: number): string {",
  "  return `${Math.floor(ms / 60_000)}m 0s`;",
  "}",
  "",
  "export function relativeTime(ms: number): string {",
  "  return `${Math.floor(ms / 3_600_000)}h ago`;",
  "}",
  "",
].join("\n");

function assertionOutput(message: string, actual: string, expected: string, line: number): string {
  return [
    "✖ the helper prints the wrong value (1.2ms)",
    "node:internal/modules/run_main:107",
    "triggerUncaughtException(",
    "^",
    `AssertionError [ERR_ASSERTION]: ${message}`,
    `    at Object.<anonymous> (/tmp/copy-per-assert/tests/only.test.ts:${line}:8)`,
    "  {",
    "    generatedMessage: false,",
    "    code: 'ERR_ASSERTION',",
    `    actual: '${actual}',`,
    `    expected: '${expected}',`,
    "    operator: 'strictEqual',",
    "  }",
  ].join("\n");
}

/** A copy whose test command answers with a scripted list of outputs. */
function scriptedCopy(
  outputs: string[],
  scoreReplies: string[] = [],
  source: string = TWO_HELPERS,
  options: { repoVerifier?: string; repoScoreReplies?: string[]; existingTest?: string } = {},
): IsolatedCopy & { written: Map<string, string>; history: Array<{ path: string; content: string }> } {
  const written = new Map<string, string>();
  const history: Array<{ path: string; content: string }> = [];
  let call = 0;
  let scoreCall = 0;
  let repoScoreCall = 0;
  return {
    id: "copy-per-assert",
    root: "/tmp/copy-per-assert",
    written,
    history,
    async read(path: string) {
      if (path === "src/only.ts") return written.get(path) ?? source;
      if (path === REPOSITORY_VERIFIER_FILE && options.repoVerifier !== undefined) return written.get(path) ?? options.repoVerifier;
      if (path === "tests/only.test.ts" && options.existingTest !== undefined) return written.get(path) ?? options.existingTest;
      return written.get(path) ?? null;
    },
    async write(path: string, content: string) {
      written.set(path, content);
      history.push({ path, content });
    },
    async list(prefix: string) {
      return prefix === "src" ? ["src/only.ts"] : ["tests/only.test.ts"];
    },
    async run(operation, files: string[] = []) {
      if (operation === "test-files") {
        const output = outputs[Math.min(call, outputs.length - 1)];
        call += 1;
        const ok = /^✔/m.test(output) && !/AssertionError/.test(output);
        return { ok, command: "tsx --test tests/only.test.ts", exitCode: ok ? 0 : 1, output, durationMs: 2 };
      }
      if (operation === "score-assertions") {
        if (files[1] === REPOSITORY_VERIFIER_FILE) {
          const replies = options.repoScoreReplies ?? [];
          const output = replies[Math.min(repoScoreCall, Math.max(0, replies.length - 1))] ?? "";
          repoScoreCall += 1;
          return { ok: true, command: "tsx scripts/h1-33-score-repository-cases.mjs tests/001-useIntegration.test.ts src/only.ts", exitCode: 0, output, durationMs: 3 };
        }
        const output = scoreReplies[Math.min(scoreCall, Math.max(0, scoreReplies.length - 1))] ?? "";
        scoreCall += 1;
        return { ok: true, command: "tsx scripts/h1-33-score-assertions.mjs tests/only.test.ts", exitCode: 0, output, durationMs: 3 };
      }
      return { ok: true, command: operation, exitCode: 0, output: "", durationMs: 1 };
    },
    async diff(paths) {
      return paths.map((path) => ({ path, status: "added" as const, addedLines: 1, removedLines: 0, patch: "" }));
    },
  } as unknown as IsolatedCopy & { written: Map<string, string>; history: Array<{ path: string; content: string }> };
}

test("each failing assertion is read with its own name, actual and expected", () => {
  const output = assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "0m 59s", "1m 0s", 3);
  const [assertion] = failingAssertions(output);
  assert.equal(assertion.message, "formatDuration should return '1m 0s' for 59950 ms");
  assert.equal(assertion.actual, "actual: '0m 59s',");
  assert.equal(assertion.expected, "expected: '1m 0s',");
  assert.equal(assertion.atPath, "/tmp/copy-per-assert/tests/only.test.ts");
  assert.equal(assertion.atLine, 3);
});

test("the range for a repair is the declaration the assertion calls", () => {
  const output = assertionOutput("relativeTime should return '1d 1h ago' for a time 90,000,000 ms in the past", "25h ago", "1d 1h ago", 9);
  const [assertion] = failingAssertions(output);
  const target = assertionDeclaration(assertion, [{ path: "src/only.ts", content: TWO_HELPERS }], []);
  assert.deepEqual(target, { path: "src/only.ts", symbol: "relativeTime", lineFrom: 7, lineTo: 9 }, "not the first declaration of the file");
});

test("a second failing assertion produces a second repair with a different kept range, and no range is asked again", async () => {
  const outputs = [
    assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "0m 59s", "1m 0s", 3),
    assertionOutput("relativeTime should return '1d 1h ago' for a time 90,000,000 ms in the past", "25h ago", "1d 1h ago", 9),
    "✔ formatDuration prints 1m 0s (0.4ms)\n✔ relativeTime prints 1d 1h ago (0.3ms)",
  ];
  let rangeCalls = 0;
  const repairs: string[] = [];
  const reason: ReasonFn = async (request: ReasonRequest) => {
    const prompt = request.prompt;
    if (prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "two helpers", plan: "fix both", tests: [] }));
    }
    if (prompt.includes("Pick the ONE file the change belongs in")) return ok(JSON.stringify({ path: "src/only.ts" }));
    if (prompt.includes('Reply as JSON: {"path": "tests/<name>.test.ts"')) {
      return ok(JSON.stringify({ path: "tests/only.test.ts", create: 'import { test } from "node:test";\n' }));
    }
    if (prompt.includes("State ONLY the range you will replace")) {
      rangeCalls += 1;
      return ok(
        JSON.stringify({
          firstLine: "export function formatDuration(ms: number): string {",
          lastLine: "}",
          holdsDeclaration: "whole",
        }),
      );
    }
    if (prompt.includes("Write ONLY the text those lines become")) {
      if (prompt.includes("THE FAILING ASSERTION, VERBATIM")) {
        repairs.push(prompt);
        if (prompt.includes("relativeTime should return")) {
          return ok(
            JSON.stringify({
              replaceLines: "export function relativeTime(ms: number): string {\n  return `${Math.floor(ms / 3_600_000)}h ago`;\n}",
            }),
          );
        }
        return ok(
          JSON.stringify({
            replaceLines: "export function formatDuration(ms: number): string {\n  return \"fixed\";\n}",
          }),
        );
      }
      return ok(
        JSON.stringify({
          replaceLines: "export function formatDuration(ms: number): string {\n  return \"first\";\n}",
        }),
      );
    }
    return ok(JSON.stringify({ edits: [], plan: "nothing", tests: [] }));
  };

  const copy = scriptedCopy(outputs);
  const run = await runInternalEngineering("Fix both helpers in `src/only.ts`", {
    copyFactory: { create: async () => copy },
    reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 2,
  });

  assert.equal(rangeCalls, 1, "the range was asked once, in the first pass, and never again");
  assert.equal(repairs.length, 2, "one repair per failing assertion");
  assert.match(repairs[0], /YOUR RANGE 3-5 OF src\/only\.ts \(holdsDeclaration: whole\)/, "the first repair is formatDuration's own declaration");
  assert.match(repairs[1], /YOUR RANGE 7-9 OF src\/only\.ts \(holdsDeclaration: whole\)/, "the second repair is relativeTime's own declaration");
  assert.equal(repairs[1].includes("State ONLY the range"), false, "the second repair did not ask for a range");
  const planned = run.attribution.filter((entry) => entry.action === "repair.planned").map((entry) => entry.detail);
  assert.equal(planned.length, 2);
  assert.match(planned[0], /"formatDuration should return '1m 0s' for 59950 ms": src\/only\.ts 3-5 \(formatDuration\)/);
  assert.match(planned[1], /"relativeTime should return '1d 1h ago'[^"]*": src\/only\.ts 7-9 \(relativeTime\)/);
  const applied = run.attribution.filter((entry) => entry.action === "repair.applied").map((entry) => entry.detail);
  assert.equal(applied.length, 2, "both repairs were applied");
  assert.equal(run.status, "awaiting-approval", run.summary);
  assert.equal(copy.written.get("src/only.ts")?.includes("relativeTime"), true);
});

/**
 * PART 25 — THE ASSERTION LIST COMES FROM HER TEST FILE, AND EACH ASSERTION IS
 * SCORED ON ITS OWN.
 */
const THREE_ASSERTS = [
  'import assert from "node:assert/strict";',
  'import { formatDuration, relativeTime } from "../src/only";',
  "",
  "const now = Date.now();",
  "",
  `assert.strictEqual(formatDuration(59950), "1m 0s", "formatDuration should return '1m 0s' for 59950 ms");`,
  `assert.strictEqual(formatDuration(1500), "1.5 s", "formatDuration should return '1.5 s' for 1500 ms");`,
  `assert.strictEqual(relativeTime(now - 90000000, now), "1d 1h ago", "relativeTime should return '1d 1h ago'");`,
  "",
  `test('inside a test() block', () => {`,
  '  assert.strictEqual(1, 1, "this one is not top level");',
  "});",
  "",
].join("\n");

const scoreLine = (entries: Array<{ line: number; pass: boolean; actual?: string; expected?: string; message?: string }>): string =>
  JSON.stringify({
    assertions: entries.map((entry) => ({
      line: entry.line,
      call: `assert.strictEqual(...) /* line ${String(entry.line)} */`,
      pass: entry.pass,
      actual: entry.actual ?? "",
      expected: entry.expected ?? "",
      message: entry.message ?? "",
    })),
  });

test("the assertion list is read from her test file, in file order, and only top-level asserts count", () => {
  const listed = assertionsInTestFile(THREE_ASSERTS);
  assert.deepEqual(listed.map((entry) => entry.line), [6, 7, 8], "file order, and not the assert inside test()");
  assert.equal(listed[0].message, "formatDuration should return '1m 0s' for 59950 ms");
  assert.equal(listed[2].message, "relativeTime should return '1d 1h ago'");
  assert.match(listed[0].text, /^assert\.strictEqual\(formatDuration\(59950\)/);
});

test("the scorer's reply is read as one result per assertion", () => {
  const scores = readAssertionScores(scoreLine([
    { line: 6, pass: false, actual: "60.0 s", expected: "1m 0s", message: "formatDuration should return '1m 0s' for 59950 ms" },
    { line: 8, pass: true },
  ]));
  assert.equal(scores?.length, 2);
  assert.equal(scores?.[0].pass, false);
  assert.equal(scores?.[0].actual, "60.0 s");
  assert.equal(scores?.[1].pass, true);
  assert.equal(readAssertionScores("no json here"), null);
});

test("a script of three asserts gives three scores, and each failing assertion gets its own repair from its own declaration", async () => {
  const outputOneAssertion = assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "60.0 s", "1m 0s", 6);
  const scoreOne = scoreLine([
    { line: 6, pass: false, actual: "60.0 s", expected: "1m 0s", message: "formatDuration should return '1m 0s' for 59950 ms" },
    { line: 7, pass: true },
    { line: 8, pass: false, actual: "25h ago", expected: "1d 1h ago", message: "relativeTime should return '1d 1h ago'" },
  ]);
  const scoreTwo = scoreLine([
    { line: 6, pass: true },
    { line: 7, pass: true },
    { line: 8, pass: false, actual: "25h ago", expected: "1d 1h ago", message: "relativeTime should return '1d 1h ago'" },
  ]);
  const scoreThree = scoreLine([
    { line: 6, pass: true },
    { line: 7, pass: true },
    { line: 8, pass: true },
  ]);

  let rangeCalls = 0;
  const repairs: string[] = [];
  const reason: ReasonFn = async (request: ReasonRequest) => {
    const prompt = request.prompt;
    if (prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "two helpers", plan: "fix both", tests: [] }));
    }
    if (prompt.includes("Pick the ONE file the change belongs in")) return ok(JSON.stringify({ path: "src/only.ts" }));
    if (prompt.includes('Reply as JSON: {"path": "tests/<name>.test.ts"')) {
      return ok(JSON.stringify({ path: "tests/only.test.ts", create: THREE_ASSERTS }));
    }
    if (prompt.includes("State ONLY the range you will replace")) {
      rangeCalls += 1;
      return ok(JSON.stringify({ firstLine: "export function formatDuration(ms: number): string {", lastLine: "}", holdsDeclaration: "whole" }));
    }
    if (prompt.includes("Write ONLY the text those lines become")) {
      if (prompt.includes("THE FAILING ASSERTION, VERBATIM")) {
        repairs.push(prompt);
        if (prompt.includes("relativeTime should return")) {
          return ok(JSON.stringify({ replaceLines: "export function relativeTime(ms: number): string {\n  return `${Math.floor(ms / 3_600_000)}h ago`;\n}" }));
        }
        return ok(JSON.stringify({ replaceLines: "export function formatDuration(ms: number): string {\n  return \"fixed\";\n}" }));
      }
      return ok(JSON.stringify({ replaceLines: "export function formatDuration(ms: number): string {\n  return \"first\";\n}" }));
    }
    return ok(JSON.stringify({ edits: [], plan: "nothing", tests: [] }));
  };

  const copy = scriptedCopy([outputOneAssertion, outputOneAssertion, "✔ a (0.4ms)\n✔ b (0.3ms)"], [scoreOne, scoreTwo, scoreThree]);
  const run = await runInternalEngineering("Fix both helpers in `src/only.ts`", {
    copyFactory: { create: async () => copy },
    reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 2,
  });

  const listed = run.attribution.find((entry) => entry.action === "assertions.listed");
  assert.equal(listed !== undefined, true);
  assert.match(listed!.detail, /3 assertion\(s\) read from tests\/only\.test\.ts in file order: line 6, line 7, line 8/);
  const scored = run.attribution.filter((entry) => entry.action === "assertions.scored").map((entry) => entry.detail);
  assert.equal(scored.length, 3, "scored before the first repair and after each applied repair");
  assert.match(scored[0], /1\/3 pass/, "all three are scored, and the failing two are named even though the first failed");
  assert.match(scored[0], /line 8 relativeTime should return '1d 1h ago': FAIL, gives "25h ago", expects "1d 1h ago"/);
  assert.equal(rangeCalls, 1, "the range is never asked for these repairs");
  assert.equal(repairs.length, 2, "one repair per failing assertion");
  assert.match(repairs[0], /YOUR RANGE 3-5 OF src\/only\.ts/);
  assert.match(repairs[1], /YOUR RANGE 7-9 OF src\/only\.ts/, "relativeTime's own declaration, not formatDuration's");
  assert.match(repairs[1], /actual: "25h ago"/, "the assertion carries its own actual");
  assert.match(repairs[1], /expected: "1d 1h ago"/, "and its own expected");
  assert.equal(run.status, "awaiting-approval", run.summary);
});

test("the assertion list comes from the relevant test file that carries top-level asserts", () => {
  const picked = pickAssertionTest(
    {
      "tests/001-useIntegration.test.ts": 'import { test } from "node:test";\ntest("x", () => {});\n',
      "tests/useIntegration.test.ts": THREE_ASSERTS,
    },
    ["tests/001-useIntegration.test.ts", "tests/useIntegration.test.ts"],
  );
  assert.equal(picked.path, "tests/useIntegration.test.ts", "skips the file with no top-level assert");
  assert.deepEqual(picked.listed.map((entry) => entry.line), [6, 7, 8]);
  assert.deepEqual(pickAssertionTest({}, ["tests/none.test.ts"]), { path: "", listed: [] });
});

/**
 * PART 26 — HER OWN LAST TEXT, REPEATS THAT DO NOT COUNT, A FINAL ROUND.
 */
const ONE_ASSERT_SCRIPT = [
  'import assert from "node:assert/strict";',
  'import { formatDuration } from "../src/only";',
  "",
  `assert.strictEqual(formatDuration(59950), "1m 0s", "formatDuration should return '1m 0s' for 59950 ms");`,
  "",
].join("\n");

const ONE_ASSERT_SCORE = scoreLine([
  { line: 4, pass: false, actual: "0m 59s", expected: "1m 0s", message: "formatDuration should return '1m 0s' for 59950 ms" },
]);

function oneAssertStub(
  replies: string[],
  testScript: string = ONE_ASSERT_SCRIPT,
  firstText: string = "export function formatDuration(ms: number): string {\n  return \"first\";\n}",
): { reason: ReasonFn; seen: string[]; replacements: () => number } {
  const seen: string[] = [];
  let replacements = 0;
  let repairIndex = 0;
  const firstLines = firstText.split("\n");
  const reason: ReasonFn = async (request: ReasonRequest) => {
    const prompt = request.prompt;
    if (prompt.includes("CANDIDATE SOURCE FILES")) {
      return ok(JSON.stringify({ files: ["src/only.ts"], issue: "one helper", plan: "fix it", tests: [] }));
    }
    if (prompt.includes("Pick the ONE file the change belongs in")) return ok(JSON.stringify({ path: "src/only.ts" }));
    if (prompt.includes('Reply as JSON: {"path": "tests/<name>.test.ts"')) {
      return ok(JSON.stringify({ path: "tests/only.test.ts", create: testScript }));
    }
    if (prompt.includes("State ONLY the range you will replace")) {
      return ok(JSON.stringify({ firstLine: firstLines[0], lastLine: firstLines[firstLines.length - 1], holdsDeclaration: "whole" }));
    }
    if (prompt.includes("Write ONLY the text those lines become")) {
      replacements += 1;
      if (!prompt.includes("THE CHANGE FAILED ITS CHECKS")) {
        return ok(JSON.stringify({ replaceLines: firstText }));
      }
      seen.push(prompt);
      const reply = replies[Math.min(repairIndex, replies.length - 1)];
      repairIndex += 1;
      return ok(JSON.stringify({ replaceLines: reply }));
    }
    return ok(JSON.stringify({ edits: [], plan: "nothing", tests: [] }));
  };
  return { reason, seen, replacements: () => replacements };
}

test("normalizeCodeText ignores whitespace and comments, and nothing else", () => {
  assert.equal(
    normalizeCodeText("function a() {\n  // note\n  return 1;\n}"),
    normalizeCodeText("function a() { return 1; }"),
    "whitespace and a line comment make no difference",
  );
  assert.equal(normalizeCodeText("/* block */ function a() { return 1; }"), normalizeCodeText("function a() { return 1; }"));
  assert.notEqual(normalizeCodeText("function a() { return 1; }"), normalizeCodeText("function a() { return 2; }"));
});

test("the second ask carries her own last text and what it gave; a repeat is not applied and does not count; the final round gets the history", async () => {
  const T1 = "export function formatDuration(ms: number): string {\n  return \"one\";\n}";
  const T1_AGAIN = "export function formatDuration(ms: number): string {\n  // same as before\n  return \"one\";\n}";
  const T2 = "export function formatDuration(ms: number): string {\n  return \"two\";\n}";
  const stub = oneAssertStub([T1, T1_AGAIN, T2]);
  const copy = scriptedCopy([assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "0m 59s", "1m 0s", 4)], [ONE_ASSERT_SCORE, ONE_ASSERT_SCORE, ONE_ASSERT_SCORE]);
  const run = await runInternalEngineering("Change `formatDuration` so 59950 renders 1m 0s", {
    copyFactory: { create: async () => copy },
    reason: stub.reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 1,
  });

  assert.equal(stub.seen.length, 3, "repair 1, then the final-round ask and one more after the repeat");
  const first = stub.seen[0];
  const second = stub.seen[1];
  const afterRepeat = stub.seen[2];
  assert.equal(first.includes("YOUR LAST TEXT FOR THESE LINES"), false, "no history in the first ask");
  assert.equal(first.includes("WHAT THAT TEXT GAVE FOR THIS ASSERTION"), false, "no history in the first ask");
  assert.match(
    second,
    /YOUR LAST TEXT FOR THESE LINES\nexport function formatDuration\(ms: number\): string \{\n  return "one";\n\}\n\nWHAT THAT TEXT GAVE FOR THIS ASSERTION:\nactual: "0m 59s"\nexpected: "1m 0s"\n/,
    "her last text, verbatim under the exact line, with what it gave",
  );
  assert.match(afterRepeat, /YOUR LAST TEXT FOR THESE LINES\nexport function formatDuration\(ms: number\): string \{\n  return "one";\n\}/, "the repeat is asked once more with the same history");

  const repeated = run.attribution.filter((entry) => entry.action === "repair.repeated").map((entry) => entry.detail);
  assert.equal(repeated.length, 1);
  assert.match(repeated[0], /was the same as your own last text for those lines, apart from whitespace and comments; it was not applied and does not count/);
  const applied = run.attribution.filter((entry) => entry.action === "repair.applied").map((entry) => entry.detail);
  assert.equal(applied.length, 2, "her first text and then the new one; the repeat was never applied");
  assert.match(applied[1], /Repair 2 \(final round\) for "formatDuration should return '1m 0s' for 59950 ms"/);
  const finalRound = run.attribution.find((entry) => entry.action === "repair.final-round");
  assert.match(finalRound?.detail ?? "", /Every failing assertion has had its turn\. Final round, one at a time, for "formatDuration should return '1m 0s' for 59950 ms"; each carries your last text and what it gave\./);
  assert.equal(copy.written.get("src/only.ts")?.includes('return "two";'), true);
  assert.equal(copy.written.get("src/only.ts")?.includes("same as before"), false, "the repeated text was not written");

  for (const prompt of stub.seen) {
    const history = prompt.split("YOUR LAST TEXT FOR THESE LINES")[1]?.split("WHAT THAT TEXT GAVE FOR THIS ASSERTION")[0] ?? "";
    assert.equal(/\b(hint|wrong|bug|instead|because|should be|you must change|replaces? the)\b/i.test(history), false, "the history block is her own text, nothing else");
    assert.equal(/a function, an operator|you should use|try using/i.test(prompt), false, "no hint anywhere in the ask");
  }
});

test("the same text twice stops asking that assertion and moves on", async () => {
  const T1 = "export function formatDuration(ms: number): string {\n  return \"one\";\n}";
  const stub = oneAssertStub([T1, T1, T1]);
  const copy = scriptedCopy([assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "0m 59s", "1m 0s", 4)], [ONE_ASSERT_SCORE, ONE_ASSERT_SCORE]);
  const run = await runInternalEngineering("Change `formatDuration` so 59950 renders 1m 0s", {
    copyFactory: { create: async () => copy },
    reason: stub.reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 1,
  });
  assert.equal(stub.seen.length, 3, "repair 1, the repeat, and the second repeat that stops it");
  assert.equal(stub.replacements(), 4, "first pass plus those three");
  assert.equal(run.attribution.filter((entry) => entry.action === "repair.applied").length, 1, "only the first text was applied");
  const repeated = run.attribution.filter((entry) => entry.action === "repair.repeated").map((entry) => entry.detail);
  assert.equal(repeated.length, 2);
  assert.match(repeated[1], /repeated your own last text for those lines a second time; it was not applied, it does not count, and that assertion is not asked again/);
  assert.equal(run.status, "failed");
  assert.equal(run.failure?.kind, "revisions-exhausted");
});

/**
 * PART 27 — REFUSE TEXT THAT LEAVES THE RANGE, AND NEVER SCORE A FILE THAT
 * STOPPED LOADING.
 */
const RANGE_TEXT = 'export function formatDuration(ms: number): string {\n  return "one";\n}';
const PASS_SCORE = scoreLine([{ line: 4, pass: true }]);
const EMPTY_SCORE = scoreLine([
  { line: 4, pass: false, actual: "", expected: "", message: "The symbol \"relativeTime\" has already been declared" },
]);
const BROKEN_OUTPUT = [
  "node:internal/modules/run_main:107",
  "    triggerUncaughtException(",
  "Error: Transform failed with 2 errors:",
  '/tmp/copy-per-assert/src/only.ts:8:16: ERROR: Multiple exports with the same name "relativeTime"',
  '/tmp/copy-per-assert/src/only.ts:8:16: ERROR: The symbol "relativeTime" has already been declared',
].join("\n");

test("a replacement that leaves the surface of the offered declaration is refused", () => {
  assert.equal(
    offSurfaceFinding("formatDuration", RANGE_TEXT, 'export function formatDuration(ms: number): string {\n  const hours = 1;\n  return `${hours}`;\n}'),
    null,
    "a local const inside the body is not a second declaration",
  );
  assert.match(
    offSurfaceFinding("formatDuration", RANGE_TEXT, 'export function formatDuration(ms: number): string {\n  return "two";\n}\n\nexport function relativeTime(ms: number): string {\n  return "x";\n}') ?? "",
    /keep the export of the offered range and add no other/,
    "a second exported declaration is off the surface",
  );
  assert.match(
    offSurfaceFinding("formatDuration", RANGE_TEXT, 'function formatDuration(ms: number): string {\n  return "two";\n}') ?? "",
    /keep the export of the offered range/,
    "dropping the export is off the surface",
  );
  assert.match(
    offSurfaceFinding("formatDuration", RANGE_TEXT, 'export function formatDuration(ms: number): string {\n  return "two";\n}\n\nconst other = 1;') ?? "",
    /declare only the one symbol/,
    "a second declaration at module scope is off the surface",
  );
  assert.match(
    offSurfaceFinding("formatDuration", RANGE_TEXT, 'export function formatDuration(ms: number): string {\n  return "two";\n}\n\nexport function formatDuration(ms: number): string {\n  return "three";\n}') ?? "",
    /declares the same name twice/,
  );
  assert.equal(moduleLoadFailure(BROKEN_OUTPUT), true);
  assert.equal(moduleLoadFailure("AssertionError [ERR_ASSERTION]: 60.0 s !== 1m 0s"), false);
});

test("an off-surface text is refused, not applied, keeps the turn, and the next ask carries the rule sentence", async () => {
  const T_OFF = 'export function formatDuration(ms: number): string {\n  return "off-surface-marker";\n}\n\nexport function relativeTime(ms: number): string {\n  return "off-surface-marker";\n}';
  const T_GOOD = 'export function formatDuration(ms: number): string {\n  return "1m 0s";\n}';
  const stub = oneAssertStub([T_OFF, T_GOOD]);
  const copy = scriptedCopy(
    [assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "0m 59s", "1m 0s", 4), "✔ formatDuration prints 1m 0s (0.4ms)"],
    [ONE_ASSERT_SCORE, PASS_SCORE],
  );
  const run = await runInternalEngineering("Change `formatDuration` so 59950 renders 1m 0s", {
    copyFactory: { create: async () => copy },
    reason: stub.reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 1,
  });

  const refused = run.attribution.filter((entry) => entry.action === "repair.off-surface").map((entry) => entry.detail);
  assert.equal(refused.length, 1);
  assert.match(refused[0], /was refused: the replacement must keep the export of the offered range and add no other\. It was not applied and does not count; the assertion keeps its turn and is asked again in the same round\./);
  assert.equal(refused[0].includes("relativeTime"), false, "the record does not name the function she should not add");
  assert.equal(copy.history.some((entry) => entry.content.includes("off-surface-marker")), false, "the refused text was never written");
  assert.equal(run.attribution.filter((entry) => entry.action === "repair.applied").length, 1, "only the text that stayed on the surface was applied");
  assert.match(run.attribution.filter((entry) => entry.action === "repair.applied")[0].detail, /^Repair 1 for/, "the refusal was not a turn: the next apply is still repair 1 in round 0");
  assert.equal(stub.seen.length, 2, "the refused text, then one more ask in the same round");
  const rule = "A RULE FOR YOUR ANSWER: a replacement for a declaration must declare exactly that one symbol, with the same export the range had, and no other declaration.";
  assert.equal(stub.seen[0].includes(rule), false, "no rule sentence before any refusal");
  assert.equal(stub.seen[1].includes(rule), true, "the ask after a refusal states the rule plainly");
  assert.equal(stub.seen[1].includes("off-surface-marker"), false, "the rule says nothing about her text");
  assert.equal(run.attribution.some((entry) => entry.action === "repair.final-round"), false, "no final round was needed");
  assert.equal(run.status, "awaiting-approval", run.summary);
});

test("two refusals in a row end that assertion, and the cap reports the true counts", async () => {
  const T_OFF1 = 'export function formatDuration(ms: number): string {\n  return "first-marker";\n}\n\nexport function relativeTime(ms: number): string {\n  return "first-marker";\n}';
  const T_OFF2 = 'export function formatDuration(ms: number): string {\n  return "second-marker";\n}\n\nexport function relativeTime(ms: number): string {\n  return "second-marker";\n}';
  const stub = oneAssertStub([T_OFF1, T_OFF2]);
  const copy = scriptedCopy([assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "0m 59s", "1m 0s", 4)], [ONE_ASSERT_SCORE]);
  const run = await runInternalEngineering("Change `formatDuration` so 59950 renders 1m 0s", {
    copyFactory: { create: async () => copy },
    reason: stub.reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 1,
  });
  assert.equal(stub.seen.length, 2, "one refusal, then one more ask in the same round");
  const refused = run.attribution.filter((entry) => entry.action === "repair.off-surface").map((entry) => entry.detail);
  assert.equal(refused.length, 2);
  assert.match(refused[0], /keeps its turn and is asked again in the same round/);
  assert.match(refused[1], /twice a text that left the range, so it is not asked again/);
  assert.equal(run.attribution.filter((entry) => entry.action === "repair.applied").length, 0);
  assert.equal(copy.history.some((entry) => entry.content.includes("marker")), false, "nothing was written");
  const cap = run.attribution.filter((entry) => entry.action === "repair.capped").map((entry) => entry.detail);
  assert.equal(cap.length, 1);
  assert.match(cap[0], /"formatDuration should return '1m 0s' for 59950 ms": 0 applied, 0 refused, 2 left the range, 0 repeats/);
  assert.equal(cap[0].includes("repaired twice"), false, "no sentence claims a repair when nothing was written");
  assert.equal(run.status, "failed");
});

test("repair.capped reports the true counts per assertion: applied, refused, left the range, repeats", async () => {
  const T_GOOD_FAIL = 'export function formatDuration(ms: number): string {\n  return "still-wrong";\n}';
  const T_OFF1 = 'export function formatDuration(ms: number): string {\n  return "third-marker";\n}\n\nexport function relativeTime(ms: number): string {\n  return "third-marker";\n}';
  const T_OFF2 = 'export function formatDuration(ms: number): string {\n  return "fourth-marker";\n}\n\nexport function relativeTime(ms: number): string {\n  return "fourth-marker";\n}';
  const stub = oneAssertStub([T_GOOD_FAIL, T_OFF1, T_OFF2]);
  const copy = scriptedCopy(
    [
      assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "0m 59s", "1m 0s", 4),
      assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "0m 59s", "1m 0s", 4),
    ],
    [ONE_ASSERT_SCORE, ONE_ASSERT_SCORE],
  );
  const run = await runInternalEngineering("Change `formatDuration` so 59950 renders 1m 0s", {
    copyFactory: { create: async () => copy },
    reason: stub.reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 1,
  });
  assert.equal(run.attribution.filter((entry) => entry.action === "repair.applied").length, 1, "only the on-surface text was applied");
  assert.equal(run.attribution.filter((entry) => entry.action === "repair.off-surface").length, 2);
  const cap = run.attribution.filter((entry) => entry.action === "repair.capped").map((entry) => entry.detail);
  assert.equal(cap.length, 1);
  assert.match(cap[0], /"formatDuration should return '1m 0s' for 59950 ms": 1 applied, 0 refused, 2 left the range, 0 repeats/);
  assert.equal(cap[0].includes("repaired twice"), false);
  assert.equal(run.status, "failed");
});

test("a replacement that breaks the file is reverted to the exact saved bytes, does not count, and is asked again with the did-not-load line", async () => {
  /* On the surface, but the module cannot load: the name it calls does not exist. */
  const T_BAD = 'export function formatDuration(ms: number): string {\n  return missingName(ms);\n}';
  const T_GOOD = 'export function formatDuration(ms: number): string {\n  return "1m 0s";\n}';
  const stub = oneAssertStub([T_BAD, T_GOOD]);
  const copy = scriptedCopy(
    [
      assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "0m 59s", "1m 0s", 4),
      "ReferenceError: missingName is not defined",
      assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "0m 59s", "1m 0s", 4),
      "✔ formatDuration prints 1m 0s (0.4ms)",
    ],
    [ONE_ASSERT_SCORE, EMPTY_SCORE, ONE_ASSERT_SCORE, PASS_SCORE],
  );
  const run = await runInternalEngineering("Change `formatDuration` so 59950 renders 1m 0s", {
    copyFactory: { create: async () => copy },
    reason: stub.reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 1,
  });

  const unloadable = run.attribution.filter((entry) => entry.action === "module.unloadable").map((entry) => entry.detail);
  assert.equal(unloadable.length, 1);
  assert.match(unloadable[0], /left src\/only\.ts unable to load, so no score is taken from it/);
  const reverted = run.attribution.filter((entry) => entry.action === "repair.reverted").map((entry) => entry.detail);
  assert.equal(reverted.length, 1);
  assert.match(reverted[0], /was reverted: src\/only\.ts was put back to the bytes saved before it was applied\. It does not count against this assertion/);
  const onlyWrites = copy.history.filter((entry) => entry.path === "src/only.ts").map((entry) => entry.content);
  const badAt = onlyWrites.findIndex((content) => content.includes("missingName"));
  assert.ok(badAt > 0, "the text that did not load was written");
  assert.equal(onlyWrites[badAt + 1], onlyWrites[badAt - 1], "the revert wrote the exact bytes saved before the repair");
  assert.equal(stub.seen.length, 2, "the text that did not load, then one more ask");
  assert.match(stub.seen[1], /YOUR LAST TEXT FOR THESE LINES\nexport function formatDuration[\s\S]*missingName[\s\S]*YOUR LAST TEXT FOR THESE LINES DID NOT LOAD\./, "her text, and the fact that it did not load");
  const applied = run.attribution.filter((entry) => entry.action === "repair.applied").map((entry) => entry.detail);
  assert.equal(applied.length, 2);
  assert.match(applied[1], /Repair 1( \(final round\))? for/, "the reverted repair was not counted, so the next one is still repair 1");
  const scored = run.attribution.filter((entry) => entry.action === "assertions.scored").map((entry) => entry.detail);
  assert.equal(scored.some((detail) => detail.includes('gives ""')), false, "no score was recorded from the file that did not load");
  assert.equal(run.status, "awaiting-approval", run.summary);
});


/**
 * PART 29 — THE NO-CHANGE SIGNAL, THE INPUT AND THE EXPECTED VALUE, AND THE
 * WHOLE FUNCTION IN THE ASK.
 */
test("assertionInputAndExpected reads the exact input and the expected value from the assertion line", () => {
  const duration = assertionInputAndExpected(
    "assert.strictEqual(formatDuration(59950), \"1m 0s\", \"formatDuration should return '1m 0s' for 59950 ms\");",
  );
  assert.deepEqual(duration, { input: "formatDuration(59950)", expected: '"1m 0s"' });
  const relative = assertionInputAndExpected(
    "assert.strictEqual(relativeTime(now - 90000000, now), \"1d 1h ago\", \"relativeTime should return '1d 1h ago' for 90000000 ms ago\");",
  );
  assert.deepEqual(relative, { input: "relativeTime(now - 90000000, now)", expected: '"1d 1h ago"' }, "a comma inside the call does not split the arguments");
  assert.equal(assertionInputAndExpected("console.log(1)"), null);
  assert.deepEqual(assertionsInTestFile(THREE_ASSERTS).map((entry) => entry.message), [
    "formatDuration should return '1m 0s' for 59950 ms",
    "formatDuration should return '1.5 s' for 1500 ms",
    "relativeTime should return '1d 1h ago'",
  ], "relativeTime(now - 90000000) is its own assertion, next to formatDuration");
});

test("the ask carries the input, the expected value and the whole function; a repair that leaves the value unchanged is repair.no-change and the re-ask says so in different words", async () => {
  const T1 = 'export function formatDuration(ms: number): string {\n  return "one";\n}';
  const T2 = 'export function formatDuration(ms: number): string {\n  return "two";\n}';
  const stub = oneAssertStub([T1, T2]);
  const copy = scriptedCopy(
    [
      assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "0m 59s", "1m 0s", 4),
      assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "0m 59s", "1m 0s", 4),
      "✔ formatDuration prints 1m 0s (0.4ms)",
    ],
    [ONE_ASSERT_SCORE, ONE_ASSERT_SCORE, PASS_SCORE],
  );
  const run = await runInternalEngineering("Change `formatDuration` so 59950 renders 1m 0s", {
    copyFactory: { create: async () => copy },
    reason: stub.reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 1,
  });

  const first = stub.seen[0];
  assert.match(first, /THE INPUT AND THE EXPECTED VALUE FOR THIS ASSERTION:\ninput: formatDuration\(59950\)\nexpected: "1m 0s"/);
  assert.match(first, /THE WHOLE FUNCTION THIS RANGE BELONGS TO, EVERY LINE IN ORDER, WITH LINE NUMBERS/);
  assert.match(first, /3\| export function formatDuration\(ms: number\): string \{\n4\| {3}return/);
  assert.match(first, /The replacement must make this input return the expected value\. If a branch earlier in the function already returns for this input, change that branch or its condition\./);

  const changed = run.attribution.filter((entry) => entry.action === "repair.no-change").map((entry) => entry.detail);
  assert.equal(changed.length, 1);
  assert.match(changed[0], /was applied and the assertion still gives "0m 59s" — the same value as before this repair\. The next ask carries that fact beside your text\./);
  assert.equal(stub.seen.length, 2, "the ask that applied and then the re-ask in the final round");
  const second = stub.seen[1];
  assert.match(second, /expected: "1m 0s"\n\nTHE VALUE DID NOT CHANGE\./);
  assert.match(second, /RULE FOR YOUR ANSWER: Your last text gave "0m 59s" for this input, the same value it gave before that text\. The new text must make this input return the expected value\./);
  assert.equal(second.includes("If a branch earlier in the function already returns"), false, "the same rule sentence is not repeated as if nothing happened");
  assert.equal(run.status, "awaiting-approval", run.summary);
});

/**
 * PART 30 — THE LINE THAT ACTUALLY RETURNS FOR THIS INPUT.
 */
const DURATION_DECL = [
  "export function formatDuration(ms: number | null | undefined): string {",
  '  if (ms == null || Number.isNaN(ms)) return "—";',
  "  if (ms < 1000) return `${Math.round(ms)} ms`;",
  "  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;",
  "  if (ms >= 3_600_000) {",
  "    const hours = Math.floor(ms / 3_600_000);",
  "    return `${hours}h 0m`;",
  "  }",
  '  return "x";',
  "}",
].join("\n");
const FUNCTION_WITH_RETURNS = `export const other = 1;\n\n${DURATION_DECL}\n`;
const SIMPLE_SOURCE = 'export const other = 1;\n\nexport function formatDuration(ms: number | null | undefined): string {\n  return "0 s";\n}\n';

const TWO_ASSERT_SCRIPT = [
  'import assert from "node:assert/strict";',
  'import { formatDuration } from "../src/only";',
  "",
  `assert.strictEqual(formatDuration(59950), "1m 0s", "formatDuration should return '1m 0s' for 59950 ms");`,
  `assert.strictEqual(formatDuration(1500), "1.5 s", "formatDuration should return '1.5 s' for 1500 ms");`,
  "",
].join("\n");

test("firstReturnForInput finds the line that returns first for a plain-number input, and nothing otherwise", () => {
  const found = firstReturnForInput(FUNCTION_WITH_RETURNS, 3, 12, "formatDuration(59950)");
  assert.equal(found?.line, 6);
  assert.match(found?.text ?? "", /^if \(ms < 60_000\) return/);
  assert.equal(firstReturnForInput(FUNCTION_WITH_RETURNS, 3, 12, "formatDuration(500)")?.line, 5);
  assert.equal(firstReturnForInput(FUNCTION_WITH_RETURNS, 3, 12, "formatDuration(3600000)"), null, "a block if is not a one-line return; never a guess");
  assert.equal(firstReturnForInput(FUNCTION_WITH_RETURNS, 3, 12, "relativeTime(now - 90000000, now)"), null, "not a plain number");
  assert.equal(plainNumberInput("formatDuration(59950)"), 59950);
  assert.equal(plainNumberInput("relativeTime(now - 90000000, now)"), null);
  assert.equal(inputFunctionName("formatDuration(59950)"), "formatDuration");
});

test("the tiny evaluator reads <, <=, >, >=, ===, !==, &&, || and plain integers only", () => {
  const COND = [
    "export function pick(n: number): string {",
    '  if (n <= 10 && n > 5) return "small";',
    '  if (n === 99 || n !== n) return "odd";',
    '  if (n == 10) return "loose";',
    '  return "big";',
    "}",
  ].join("\n");
  assert.equal(firstReturnForInput(COND, 1, 6, "pick(7)")?.line, 2);
  assert.equal(firstReturnForInput(COND, 1, 6, "pick(99)")?.line, 3);
  assert.equal(firstReturnForInput(COND, 1, 6, "pick(11)"), null, "`n == 10` is not in the evaluator, so nothing is reported");
});

test("the first ask offers the returning line alone, with the neighbour that must keep passing", async () => {
  const T_LINE = "if (ms < 59_500) return `${(ms / 1000).toFixed(1)} s`;";
  const stub = oneAssertStub([T_LINE], TWO_ASSERT_SCRIPT, DURATION_DECL);
  const initial = scoreLine([
    { line: 4, pass: false, actual: "60.0 s", expected: "1m 0s", message: "formatDuration should return '1m 0s' for 59950 ms" },
    { line: 5, pass: true },
  ]);
  const copy = scriptedCopy(
    [assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "60.0 s", "1m 0s", 4), "✔ formatDuration prints 1m 0s (0.4ms)"],
    [initial, scoreLine([{ line: 4, pass: true }, { line: 5, pass: true }])],
    SIMPLE_SOURCE,
  );
  const run = await runInternalEngineering("Change `formatDuration` so 59950 renders 1m 0s", {
    copyFactory: { create: async () => copy },
    reason: stub.reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 1,
  });
  const ask = stub.seen[0];
  assert.match(
    ask,
    /NEIGHBOURING ASSERTION, ALREADY PASSING:\nassert\.strictEqual\(formatDuration\(1500\), "1\.5 s", "formatDuration should return '1\.5 s' for 1500 ms"\);\ninput: formatDuration\(1500\)\nexpected: "1\.5 s"\nYOUR NEW LINE MUST ALSO KEEP `formatDuration\(1500\)` RETURNING "1\.5 s"\./,
    "the nearest passing assertion and the sentence that says it must keep passing",
  );
  assert.match(ask, /THE VALUE FOR THIS INPUT IS PRODUCED BY LINE 6: if \(ms < 60_000\) return `\$\{\(ms \/ 1000\)\.toFixed\(1\)\} s`;/);
  assert.match(ask, /THE EXPECTED VALUE IS DIFFERENT, SO THAT LINE OR ITS CONDITION MUST CHANGE\. ADDING A BRANCH BELOW IT CANNOT WORK, BECAUSE THAT LINE RETURNS FIRST\./);
  assert.match(ask, /TODAY LINE 6 RETURNS "60\.0 s" FOR formatDuration\(59950\): THAT IS WRONG\. IT RETURNS "1\.5 s" FOR formatDuration\(1500\), WHICH IS RIGHT AND MUST STAY\./);
  assert.match(ask, /YOUR NEW LINE MUST RETURN "1m 0s" FOR formatDuration\(59950\) AND "1\.5 s" FOR formatDuration\(1500\)\./);
  assert.match(ask, /YOUR RANGE 6-6 OF src\/only\.ts \(holdsDeclaration: body\): the line that returns first for this input/, "the first ask offers that one line, not the whole function");
  assert.equal(ask.includes("Your range starts at the signature line"), false);
  assert.match(
    ask,
    /EXAMPLE OF THE SHAPE, NOT A STRING TO COPY — ONE LINE FOR THIS RANGE:\nif \(ms < 60_000\) return Math\.round\(ms \/ 1000\) \* 1000 >= 60_000 \? "1m 0s" : `\$\{\(ms \/ 1000\)\.toFixed\(1\)\} s`;\nTHE RULE IN WORDS: round the milliseconds to the nearest 1000 first, and only then compare with 60_000\.\nFor formatDuration\(59950\) it returns "1m 0s"\. For formatDuration\(1500\) it returns "1\.5 s"\./,
    "one worked line for this line, from the two inputs and the two expected values",
  );
  const exampleLine = /NOT A STRING TO COPY — ONE LINE FOR THIS RANGE:\n([^\n]+)/.exec(ask)?.[1] ?? "";
  assert.equal(exampleLine.includes("59950"), false, "the example is general logic, not the literal input");
  const assertionAt = ask.indexOf("THE FAILING ASSERTION, VERBATIM:");
  const inputAt = ask.indexOf("THE INPUT AND THE EXPECTED VALUE FOR THIS ASSERTION:");
  const lineAt = ask.indexOf("THE VALUE FOR THIS INPUT IS PRODUCED BY LINE 6");
  const wholeAt = ask.indexOf("THE WHOLE FUNCTION THIS RANGE BELONGS TO");
  const ruleAt = ask.indexOf("RULE FOR YOUR ANSWER:");
  assert.ok(assertionAt < inputAt && inputAt < lineAt && lineAt < wholeAt && wholeAt < ruleAt, "the order: assertion, input and expected, the line, the whole function, the rule");
  const applied = run.attribution.filter((entry) => entry.action === "repair.applied").map((entry) => entry.detail);
  assert.equal(applied.length, 1);
  assert.match(applied[0], /applied to src\/only\.ts 6-6 \(formatDuration\)/);
  assert.equal(run.status, "awaiting-approval", run.summary);
});

test("a text that breaks a passing assertion is not applied, is recorded as repair.broke-neighbour, and is asked again once in the same round", async () => {
  const T_BAD = "if (ms < 60_000) return `${Math.floor(ms / 1000)}s`;";
  const T_GOOD = "if (ms < 59_500) return `${(ms / 1000).toFixed(1)} s`;";
  const stub = oneAssertStub([T_BAD, T_GOOD], TWO_ASSERT_SCRIPT, DURATION_DECL);
  const initial = scoreLine([
    { line: 4, pass: false, actual: "60.0 s", expected: "1m 0s", message: "formatDuration should return '1m 0s' for 59950 ms" },
    { line: 5, pass: true },
  ]);
  const broke = scoreLine([
    { line: 4, pass: false, actual: "59s", expected: "1m 0s", message: "formatDuration should return '1m 0s' for 59950 ms" },
    { line: 5, pass: false, actual: "1s", expected: "1.5 s", message: "formatDuration should return '1.5 s' for 1500 ms" },
  ]);
  const copy = scriptedCopy(
    [
      assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "60.0 s", "1m 0s", 4),
      assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "59s", "1m 0s", 4),
      assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "60.0 s", "1m 0s", 4),
      "✔ formatDuration prints 1m 0s (0.4ms)",
    ],
    [initial, broke, initial, scoreLine([{ line: 4, pass: true }, { line: 5, pass: true }])],
    SIMPLE_SOURCE,
  );
  const run = await runInternalEngineering("Change `formatDuration` so 59950 renders 1m 0s", {
    copyFactory: { create: async () => copy },
    reason: stub.reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 1,
  });
  const brokeRows = run.attribution.filter((entry) => entry.action === "repair.broke-neighbour").map((entry) => entry.detail);
  assert.equal(brokeRows.length, 1);
  assert.match(
    brokeRows[0],
    /line 5 \(formatDuration\(1500\)\) now gives "1s" instead of "1\.5 s"\. THE NEW TEXT MADE `formatDuration\(1500\)` RETURN "1s" INSTEAD OF "1\.5 s"\. THAT IS NOT A REPAIR FOR THIS ASSERTION\./,
  );
  assert.equal(stub.seen.length, 2, "the text that broke the neighbour, then one more ask in the same round");
  assert.match(stub.seen[1], /THE NEW TEXT MADE `formatDuration\(1500\)` RETURN "1s" INSTEAD OF "1\.5 s"\. THAT IS NOT A REPAIR FOR THIS ASSERTION\./, "the re-ask says what the text broke");
  assert.match(stub.seen[1], /YOUR RANGE 6-6 OF src\/only\.ts \(holdsDeclaration: body\)/, "the same single line is offered again");
  assert.match(stub.seen[1], /input: formatDuration\(59950\)/);
  assert.match(stub.seen[1], /input: formatDuration\(1500\)/, "both inputs are in the ask");
  const applied = run.attribution.filter((entry) => entry.action === "repair.applied").map((entry) => entry.detail);
  assert.equal(applied.length, 1, "only the text that kept the neighbour was applied and counted");
  assert.match(applied[0], /Repair 1 for/);
  const onlyWrites = copy.history.filter((entry) => entry.path === "src/only.ts").map((entry) => entry.content);
  const badAt = onlyWrites.findIndex((content) => content.includes("Math.floor(ms / 1000)}s"));
  assert.ok(badAt > 0, "the text that broke the neighbour was written");
  assert.equal(onlyWrites[badAt + 1], onlyWrites[badAt - 1], "it was reverted to the bytes saved before it");
  assert.equal(run.status, "awaiting-approval", run.summary);
});

test("the second no-change escalates to the line that returns first, and the range stays that one line", async () => {
  const T1 = "if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;";
  const T2 = "if (ms < 60_000) return `${Math.floor(ms / 1000)}.${Math.floor((ms % 1000) / 100)} s`;";
  const T3 = "if (ms < 60_000) return ms >= 59_000 ? \"1m 0s\" : `${(ms / 1000).toFixed(1)} s`;";
  const stub = oneAssertStub([T1, T2, T3], ONE_ASSERT_SCRIPT, DURATION_DECL);
  const copy = scriptedCopy(
    [
      assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "60.0 s", "1m 0s", 4),
      assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "60.0 s", "1m 0s", 4),
      assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "60.0 s", "1m 0s", 4),
      "✔ formatDuration prints 1m 0s (0.4ms)",
    ],
    [ONE_ASSERT_SCORE, ONE_ASSERT_SCORE, ONE_ASSERT_SCORE, PASS_SCORE],
    SIMPLE_SOURCE,
  );
  const run = await runInternalEngineering("Change `formatDuration` so 59950 renders 1m 0s", {
    copyFactory: { create: async () => copy },
    reason: stub.reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 1,
  });
  assert.equal(stub.seen.length, 3, "repair 1, the final-round repair, then the escalated ask");
  assert.equal(run.attribution.filter((entry) => entry.action === "repair.no-change").length, 2);
  const escalated = run.attribution.filter((entry) => entry.action === "repair.escalated-to-line").map((entry) => entry.detail);
  assert.equal(escalated.length, 1);
  assert.match(escalated[0], /The value did not change twice for "formatDuration should return '1m 0s' for 59950 ms"\. Escalated to line 6 of src\/only\.ts: if \(ms < 60_000\) return/);
  for (const ask of stub.seen) {
    assert.match(ask, /YOUR RANGE 6-6 OF src\/only\.ts \(holdsDeclaration: body\)/, "every ask offers that one line");
  }
  const third = stub.seen[2];
  assert.match(third, /THE VALUE FOR THIS INPUT IS PRODUCED BY LINE 6: if \(ms < 60_000\) return/);
  assert.equal(third.includes("If a branch earlier in the function already returns"), false, "nothing else about branch order in the escalated ask");
  assert.equal(third.includes("Your range starts at the signature line"), false, "the range is one statement inside the body");
  const applied = run.attribution.filter((entry) => entry.action === "repair.applied").map((entry) => entry.detail);
  assert.equal(applied.length, 3);
  assert.match(applied[2], /applied to src\/only\.ts 6-6 \(formatDuration\)/);
  assert.equal(run.status, "awaiting-approval", run.summary);
});

test("a single-line body range refuses a replacement with more than one line", () => {
  const bad = judgeStatedRange("src/only.ts", FUNCTION_WITH_RETURNS, {
    lineFrom: 6,
    lineTo: 6,
    holdsDeclaration: "body",
    replaceLines: "if (ms < 60_000) return \"a\";\nif (ms < 100) return \"b\";",
  });
  assert.equal(bad.ok, false);
  assert.match(bad.finding ?? "", /The range 6-6 is one line, but your replacement has 2 lines\. A replacement for that range must be that one line: no line above it and no line below it\./);
  const good = judgeStatedRange("src/only.ts", FUNCTION_WITH_RETURNS, {
    lineFrom: 6,
    lineTo: 6,
    holdsDeclaration: "body",
    replaceLines: "if (ms < 59_500) return `1m 0s`;",
  });
  assert.equal(good.ok, true, good.finding);
});

test("workedLineExample builds one honest line for the named line, and nothing for a line it cannot read", () => {
  const example = workedLineExample(
    "if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;",
    { input: "formatDuration(59950)", expected: '"1m 0s"' },
    { input: "formatDuration(1500)", expected: '"1.5 s"' },
  );
  assert.equal(
    example?.line,
    "if (ms < 60_000) return Math.round(ms / 1000) * 1000 >= 60_000 ? \"1m 0s\" : `${(ms / 1000).toFixed(1)} s`;",
  );
  assert.equal(example?.line.includes("59950"), false, "no special case for the failing input");
  assert.match(example?.rule ?? "", /round the milliseconds to the nearest 1000 first, and only then compare with 60_000/);
  assert.equal(example?.values, 'For formatDuration(59950) it returns "1m 0s". For formatDuration(1500) it returns "1.5 s".');
  assert.equal(workedLineExample("if (ms == null) return \"—\";", { input: "f(1)", expected: '"x"' }, { input: "f(2)", expected: '"y"' }), null);
  assert.equal(workedLineExample("if (ms < 60_000) return `${ms}s`;", { input: "f(1)", expected: '"x"' }, null), null, "no neighbour, no example");
});

/**
 * PART 33 — THE REPOSITORY'S OWN VERIFIER CASES JOIN THE SCORED LIST.
 *
 * Measured 2026-12-15 (`h1-33-workedline-k1`, `-k2`): her six assertions
 * passed 6/6, then the outer revision pass rewrote the declaration because
 * `tests/001-useIntegration.test.ts` (305_000 → "5m 5s") failed while the
 * repair loop scored only her six. The user's decision: score the
 * repository's own test too; do not stop at 6/6 on her six.
 */
test("repositoryCasesInFile reads the repository's own verifier cases verbatim, underscores included", () => {
  const content = readFileSync(new URL("./001-useIntegration.test.ts", import.meta.url), "utf8");
  const cases = repositoryCasesInFile(content);
  assert.deepEqual(
    cases.map((entry) => [entry.line, entry.input, entry.expected]),
    [
      [15, "formatDuration(3_600_000)", '"1h 0m"'],
      [17, "formatDuration(5_400_000)", '"1h 30m"'],
      [19, "formatDuration(7_260_000)", '"2h 1m"'],
      [23, "formatDuration(null)", '"—"'],
      [24, "formatDuration(240)", '"240 ms"'],
      [25, "formatDuration(1_500)", '"1.5 s"'],
      [26, "formatDuration(305_000)", '"5m 5s"'],
    ],
    "every case is the file's own line, in file order, with its exact input and expected value",
  );
  const lines = content.split("\n");
  assert.equal(cases.every((entry) => lines[entry.line - 1].trim() === entry.text), true, "no paraphrase, no invented case");
  assert.equal(plainNumberInput("formatDuration(305_000)"), 305000, "an underscored number is a plain number");
  assert.equal(plainNumberInput("formatDuration(1_500)"), 1500);
  assert.equal(repositoryCasesInFile('assert.equal(formatDuration(1_500), "1.5 s");').length, 1, "an indented assert.equal line is read too");
});

const FIRST_LATE = [
  "export function formatDuration(ms: number | null | undefined): string {",
  '  if (ms == null || Number.isNaN(ms)) return "—";',
  "  if (ms < 1000) return `${Math.round(ms)} ms`;",
  "  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;",
  '  if (ms < 60_000 * 60) return "1m 0s";',
  "  if (ms >= 3_600_000) {",
  "    return `${Math.floor(ms / 3_600_000)}h 0m`;",
  "  }",
  '  return "x";',
  "}",
].join("\n");

const WORKED_LINE = 'if (ms < 60_000) return Math.round(ms / 1000) * 1000 >= 60_000 ? "1m 0s" : `${(ms / 1000).toFixed(1)} s`;';

const T_FULL = [
  "export function formatDuration(ms: number | null | undefined): string {",
  '  if (ms == null || Number.isNaN(ms)) return "—";',
  "  if (ms < 1000) return `${Math.round(ms)} ms`;",
  '  if (ms < 60_000) return Math.round(ms / 1000) * 1000 >= 60_000 ? "1m 0s" : `${(ms / 1000).toFixed(1)} s`;',
  "  if (ms < 60_000 * 60) return `${Math.floor(ms / 60_000)}m ${Math.floor((ms % 60_000) / 1000)}s`;",
  "  if (ms >= 3_600_000) {",
  "    return `${Math.floor(ms / 3_600_000)}h ${Math.floor((ms % 3_600_000) / 60_000)}m`;",
  "  }",
  '  return "x";',
  "}",
].join("\n");

const REPO_CASES_SAMPLE = [
  'import test from "node:test";',
  'import assert from "node:assert/strict";',
  "",
  'test("formatDuration keeps every output below one hour exactly as it is today", () => {',
  '  assert.equal(formatDuration(1_500), "1.5 s");',
  '  assert.equal(formatDuration(305_000), "5m 5s");',
  "});",
].join("\n");

test("her six passing is not green while the repository's own case fails; the later branch is repaired with the whole declaration", async () => {
  const stub = oneAssertStub([WORKED_LINE, T_FULL], TWO_ASSERT_SCRIPT, FIRST_LATE);
  const s1 = scoreLine([
    { line: 4, pass: false, actual: "60.0 s", expected: "1m 0s", message: "formatDuration should return '1m 0s' for 59950 ms" },
    { line: 5, pass: true, actual: "1.5 s", expected: "1.5 s" },
  ]);
  const s2 = scoreLine([
    { line: 4, pass: true, actual: "1m 0s", expected: "1m 0s" },
    { line: 5, pass: true, actual: "1.5 s", expected: "1.5 s" },
  ]);
  const r1 = scoreLine([
    { line: 5, pass: true, actual: "1.5 s", expected: "1.5 s" },
    { line: 6, pass: false, actual: "1m 0s", expected: "5m 5s", message: 'formatDuration(305_000) should return "5m 5s"' },
  ]);
  const r3 = scoreLine([
    { line: 5, pass: true, actual: "1.5 s", expected: "1.5 s" },
    { line: 6, pass: true, actual: "5m 5s", expected: "5m 5s" },
  ]);
  const fail305 = assertionOutput('formatDuration(305_000) should return "5m 5s"', "1m 0s", "5m 5s", 6);
  const copy = scriptedCopy(
    [
      assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "60.0 s", "1m 0s", 4),
      fail305,
      "✔ formatDuration prints 1m 0s (0.4ms)\n✔ formatDuration keeps every output below one hour exactly as it is today (0.6ms)",
    ],
    [s1, s2, s2],
    SIMPLE_SOURCE,
    { repoVerifier: REPO_CASES_SAMPLE, repoScoreReplies: [r1, r1, r3] },
  );
  const run = await runInternalEngineering("Change `formatDuration` so 59950 renders 1m 0s", {
    copyFactory: { create: async () => copy },
    reason: stub.reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 1,
  });

  assert.equal(run.status, "awaiting-approval", run.summary);
  assert.equal(stub.seen.length, 2, "one repair for her assertion, then one for the repository's own case");
  const [firstAsk, repoAsk] = stub.seen;
  assert.match(firstAsk, /YOUR RANGE 6-6 OF src\/only\.ts \(holdsDeclaration: body\)/, "her assertion keeps the one-line range and the worked example");
  assert.match(firstAsk, /EXAMPLE OF THE SHAPE, NOT A STRING TO COPY — ONE LINE FOR THIS RANGE:/);
  assert.match(
    repoAsk,
    /THE FAILING ASSERTION, VERBATIM:\nassert\.equal\(formatDuration\(305_000\), "5m 5s"\);\nactual: "1m 0s"\nexpected: "5m 5s"/,
    "the repository's own case verbatim, with what it gives and what it expects",
  );
  assert.match(repoAsk, /YOUR RANGE 3-12 OF src\/only\.ts \(holdsDeclaration: whole\): the declaration this assertion calls/, "a failing later branch gets the whole declaration");
  assert.match(repoAsk, /THE VALUE FOR THIS INPUT IS PRODUCED BY LINE 7: if \(ms < 60_000 \* 60\) return "1m 0s";/);
  assert.match(repoAsk, /TODAY LINE 7 RETURNS "1m 0s" FOR formatDuration\(305_000\): THAT IS WRONG\./);
  assert.match(repoAsk, /YOUR NEW LINE MUST RETURN "5m 5s" FOR formatDuration\(305_000\) AND "1m 0s" FOR formatDuration\(59950\)\./);
  assert.equal(repoAsk.includes("EXAMPLE OF THE SHAPE"), false, "no one-line worked example when the range is the whole declaration");

  const listed = run.attribution.find((entry) => entry.action === "assertions.listed")?.detail ?? "";
  assert.match(
    listed,
    /The repository's own tests\/001-useIntegration\.test\.ts adds 2 case\(s\) to the same scored list: line 5 formatDuration\(1_500\) should return "1\.5 s"; line 6 formatDuration\(305_000\) should return "5m 5s"\. The run must pass every entry\./,
  );
  const scored = run.attribution.filter((entry) => entry.action === "assertions.scored").map((entry) => entry.detail);
  assert.match(scored[0], /^2\/4 pass\./, "initial: her failing assertion and the repository case, 2 of 4");
  assert.match(scored[0], /line 6 formatDuration\(305_000\) should return "5m 5s": FAIL, gives "1m 0s", expects "5m 5s"/);
  assert.match(scored[scored.length - 2], /^3\/4 pass\./, "after her repair: her assertions pass, the repository case still fails");
  assert.match(scored[scored.length - 1], /^4\/4 pass\./, "green only when every entry passes");
  const applied = run.attribution.filter((entry) => entry.action === "repair.applied").map((entry) => entry.detail);
  assert.equal(applied.length, 2);
  assert.match(applied[1], /applied to src\/only\.ts 3-12 \(formatDuration\)/);
  const planned = run.attribution.filter((entry) => entry.action === "repair.planned").map((entry) => entry.detail);
  assert.match(planned[1], /This entry is the repository's own case at tests\/001-useIntegration\.test\.ts:6\./);
  assert.equal(copy.written.get("src/only.ts")?.includes("Math.floor(ms / 60_000)}m"), true, "the later branch now computes minutes and seconds");
});

const REPO_TWO_SAMPLE = [
  'import test from "node:test";',
  'import assert from "node:assert/strict";',
  "",
  'test("formatDuration keeps every output below one hour exactly as it is today", () => {',
  '  assert.equal(formatDuration(1_500), "1.5 s");',
  '  assert.equal(formatDuration(30_000), "30.0 s");',
  "});",
].join("\n");

test("a text that breaks a repository case that passed before is reverted and recorded as repair.broke-neighbour with that entry named", async () => {
  const T_BAD = 'if (ms < 60_000) return ms === 30000 ? "30 s" : ms >= 59_500 ? "1m 0s" : `${(ms / 1000).toFixed(1)} s`;';
  const stub = oneAssertStub([T_BAD, WORKED_LINE], TWO_ASSERT_SCRIPT, DURATION_DECL);
  const s1 = scoreLine([
    { line: 4, pass: false, actual: "60.0 s", expected: "1m 0s", message: "formatDuration should return '1m 0s' for 59950 ms" },
    { line: 5, pass: true, actual: "1.5 s", expected: "1.5 s" },
  ]);
  const sPass = scoreLine([
    { line: 4, pass: true, actual: "1m 0s", expected: "1m 0s" },
    { line: 5, pass: true, actual: "1.5 s", expected: "1.5 s" },
  ]);
  const rPass = scoreLine([
    { line: 5, pass: true, actual: "1.5 s", expected: "1.5 s" },
    { line: 6, pass: true, actual: "30.0 s", expected: "30.0 s" },
  ]);
  const rBroke = scoreLine([
    { line: 5, pass: true, actual: "1.5 s", expected: "1.5 s" },
    { line: 6, pass: false, actual: "30 s", expected: "30.0 s", message: 'formatDuration(30_000) should return "30.0 s"' },
  ]);
  const fail = assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "60.0 s", "1m 0s", 4);
  const copy = scriptedCopy(
    [fail, fail, fail, "✔ formatDuration prints 1m 0s (0.4ms)"],
    [s1, sPass, s1, sPass],
    SIMPLE_SOURCE,
    { repoVerifier: REPO_TWO_SAMPLE, repoScoreReplies: [rPass, rBroke, rPass, rPass] },
  );
  const run = await runInternalEngineering("Change `formatDuration` so 59950 renders 1m 0s", {
    copyFactory: { create: async () => copy },
    reason: stub.reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 1,
  });

  assert.equal(run.status, "awaiting-approval", run.summary);
  const broke = run.attribution.filter((entry) => entry.action === "repair.broke-neighbour").map((entry) => entry.detail);
  assert.equal(broke.length, 1);
  assert.match(
    broke[0],
    /was not kept: line 6 of tests\/001-useIntegration\.test\.ts \(formatDuration\(30_000\)\) now gives "30 s" instead of "30\.0 s"\./,
    "the repository case is named as the broken neighbour",
  );
  assert.match(broke[0], /THE NEW TEXT MADE `formatDuration\(30_000\)` RETURN "30 s" INSTEAD OF "30\.0 s"\. THAT IS NOT A REPAIR FOR THIS ASSERTION\./);
  const applied = run.attribution.filter((entry) => entry.action === "repair.applied").map((entry) => entry.detail);
  assert.equal(applied.length, 1, "only the text that kept every passing entry was applied");
  assert.equal(copy.written.get("src/only.ts")?.includes("ms === 30000"), false, "the text that broke the repository case is not in the file");
  assert.match(stub.seen[1], /THE NEW TEXT MADE `formatDuration\(30_000\)` RETURN "30 s" INSTEAD OF "30\.0 s"\./);
});

const FIRST_PASS_LATE = [
  "export function formatDuration(ms: number | null | undefined): string {",
  '  if (ms == null || Number.isNaN(ms)) return "—";',
  "  if (ms < 1000) return `${Math.round(ms)} ms`;",
  "  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;",
  "  if (ms >= 3_600_000) {",
  "    return `${Math.floor(ms / 3_600_000)}h 0m`;",
  "  }",
  '  return "1m 0s";',
  "}",
].join("\n");

test("an existing test file in the copy with top-level assertions is kept, not re-created, and its assertions join the scored list", async () => {
  const stub = oneAssertStub([WORKED_LINE, T_FULL], TWO_ASSERT_SCRIPT, FIRST_PASS_LATE);
  const s1 = scoreLine([
    { line: 4, pass: false, actual: "60.0 s", expected: "1m 0s", message: "formatDuration should return '1m 0s' for 59950 ms" },
    { line: 5, pass: true, actual: "1.5 s", expected: "1.5 s" },
  ]);
  const s2 = scoreLine([
    { line: 4, pass: true, actual: "1m 0s", expected: "1m 0s" },
    { line: 5, pass: true, actual: "1.5 s", expected: "1.5 s" },
  ]);
  const r1 = scoreLine([
    { line: 5, pass: true, actual: "1.5 s", expected: "1.5 s" },
    { line: 6, pass: false, actual: "1m 0s", expected: "5m 5s", message: 'formatDuration(305_000) should return "5m 5s"' },
  ]);
  const r3 = scoreLine([
    { line: 5, pass: true, actual: "1.5 s", expected: "1.5 s" },
    { line: 6, pass: true, actual: "5m 5s", expected: "5m 5s" },
  ]);
  const fail305 = assertionOutput('formatDuration(305_000) should return "5m 5s"', "1m 0s", "5m 5s", 6);
  const copy = scriptedCopy(
    [
      assertionOutput("formatDuration should return '1m 0s' for 59950 ms", "60.0 s", "1m 0s", 4),
      fail305,
      "✔ formatDuration prints 1m 0s (0.4ms)\n✔ formatDuration keeps every output below one hour exactly as it is today (0.6ms)",
    ],
    [s1, s2, s2],
    DURATION_DECL,
    { existingTest: TWO_ASSERT_SCRIPT, repoVerifier: REPO_CASES_SAMPLE, repoScoreReplies: [r1, r1, r3] },
  );
  const run = await runInternalEngineering("Change `formatDuration` so 59950 renders 1m 0s", {
    copyFactory: { create: async () => copy },
    reason: stub.reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 1,
  });

  assert.equal(run.status, "awaiting-approval", run.summary);
  assert.equal(copy.written.has("tests/only.test.ts"), false, "the existing her-test file is never re-created over itself");
  const kept = run.attribution.filter((entry) => entry.action === "test.kept").map((entry) => entry.detail);
  assert.deepEqual(kept, ["tests/only.test.ts already has top-level assertions on the changed module: it is kept as it is and scored, not re-created."]);
  assert.equal(run.attribution.some((entry) => entry.action === "test.written"), false, "no test call was made: her test file already exists");
  const listed = run.attribution.find((entry) => entry.action === "assertions.listed")?.detail ?? "";
  assert.match(listed, /2 assertion\(s\) read from tests\/only\.test\.ts/);
  assert.match(listed, /The repository's own tests\/001-useIntegration\.test\.ts adds 2 case\(s\) to the same scored list/);
  const scored = run.attribution.filter((entry) => entry.action === "assertions.scored").map((entry) => entry.detail);
  assert.match(scored[0], /^2\/4 pass\./, "2 of 4: her two assertions and the repository's two cases are scored together");
  assert.match(scored[scored.length - 1], /^4\/4 pass\./);
  assert.equal(stub.seen.length, 2, "one repair for her failing assertion, then one for the repository's own case");
});

test("a green first pass is still scored: the list and the final score are recorded, and no repair is asked", async () => {
  const FIRST_PASS = [
    "export function formatDuration(ms: number | null | undefined): string {",
    '  return "1m 0s";',
    "}",
  ].join("\n");
  const stub = oneAssertStub([], TWO_ASSERT_SCRIPT, FIRST_PASS);
  const sPass = scoreLine([
    { line: 4, pass: true, actual: "1m 0s", expected: "1m 0s" },
    { line: 5, pass: true, actual: "1.5 s", expected: "1.5 s" },
  ]);
  const rPass = scoreLine([
    { line: 5, pass: true, actual: "1.5 s", expected: "1.5 s" },
    { line: 6, pass: true, actual: "5m 5s", expected: "5m 5s" },
  ]);
  const copy = scriptedCopy(
    ["✔ formatDuration prints 1m 0s (0.4ms)\n✔ formatDuration keeps every output below one hour exactly as it is today (0.6ms)"],
    [sPass],
    SIMPLE_SOURCE,
    { existingTest: TWO_ASSERT_SCRIPT, repoVerifier: REPO_CASES_SAMPLE, repoScoreReplies: [rPass] },
  );
  const run = await runInternalEngineering("Change `formatDuration` so 59950 renders 1m 0s", {
    copyFactory: { create: async () => copy },
    reason: stub.reason,
    hash: (text) => `hash:${text.length}`,
    maxRevisionPasses: 1,
  });

  assert.equal(run.status, "awaiting-approval", run.summary);
  const listed = run.attribution.find((entry) => entry.action === "assertions.listed")?.detail ?? "";
  assert.match(listed, /2 assertion\(s\) read from tests\/only\.test\.ts/);
  assert.match(listed, /adds 2 case\(s\) to the same scored list/);
  const scored = run.attribution.filter((entry) => entry.action === "assertions.scored").map((entry) => entry.detail);
  assert.equal(scored.length, 1);
  assert.match(scored[0], /^4\/4 pass\./);
  const final = run.attribution.find((entry) => entry.action === "assertions.final")?.detail ?? "";
  assert.equal(final, "Final score: 4/4 pass. Every scored entry passes: syntax, test and typecheck are green.");
  assert.equal(stub.seen.length, 0, "no repair ask: every scored entry passed on the first state");
  assert.equal(run.attribution.some((entry) => entry.action === "repair.planned"), false);
});

test("PART 35: the lane order is the free strong models first and the local model last, and every call records its lane, model and purpose", async () => {
  const lanes = [
    { id: "groq:gpt-oss-120b", backend: "groq" as const, model: resolveModel("groq") },
    { id: "openrouter:nemotron-3-ultra:free", backend: "openrouter" as const, model: resolveModel("openrouter") },
    { id: "openrouter:gemma-4-31b:free", backend: "openrouter" as const, model: "google/gemma-4-31b-it:free" },
    { id: "local:qwen2.5-coder-7b", backend: "local" as const, model: "qwen2.5-coder:3b" },
  ];
  assert.equal(resolveModel("groq"), "openai/gpt-oss-120b");
  assert.equal(resolveModel("openrouter"), "nvidia/nemotron-3-ultra-550b-a55b:free");
  const router = createReasoningRouter({
    lanes,
    allowCloud: false,
    localBaseUrl: "http://127.0.0.1:9",
    localRuntime: "off",
    localModel: "qwen2.5-coder:3b",
  });
  const described = await router.describe();
  assert.deepEqual(described.policy.lanes.map((lane) => `${lane.id} ${lane.model}`), [
    "groq:gpt-oss-120b openai/gpt-oss-120b",
    "openrouter:nemotron-3-ultra:free nvidia/nemotron-3-ultra-550b-a55b:free",
    "openrouter:gemma-4-31b:free google/gemma-4-31b-it:free",
    "local:qwen2.5-coder-7b qwen2.5-coder:3b",
  ]);
  const reply = await router.reason({ system: "s", prompt: "p", purpose: "range" });
  assert.equal(reply.ok, false);
  const attempts = router.ledger();
  assert.deepEqual(attempts.map((attempt) => attempt.lane), lanes.map((lane) => lane.id), "every lane is tried, in order; none is turned off");
  assert.equal(attempts.every((attempt) => attempt.purpose === "range"), true, "each attempt records what it was asked");
  assert.match(attempts[0].skipped ?? "", /allowCloud=false/);
  assert.match(attempts[3].skipped ?? "", /no local model is installed/);
});
