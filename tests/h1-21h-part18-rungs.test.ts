/**
 * ==========================================================
 * H1.21H PART 18 — THE FALLBACK RUNG GETS ITS OWN MODEL AND BUDGET
 *
 * Both auto-started runs died the same way: Groq qwen spent all 6,000 output
 * tokens on hidden reasoning and returned HTTP 200 with an empty choice,
 * finish_reason "length". The fallback to OpenRouter then asked for the SAME
 * model pin (qwen/qwen3.8-27b) with the SAME 6,000-token cap and got 402 "can
 * only afford 397".
 *
 * These tests pin the fixes: an empty choice with finish_reason length is a
 * lane refusal that shrinks the next ask and is not chosen the same way again;
 * a fallback rung gets its own model and its own affordable cap; an empty
 * choice does not end the run when another rung can answer.
 * ==========================================================
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyLaneUse,
  chooseLane,
  emptyLaneDay,
  laneBudget,
  laneKey,
  type LaneDay,
  type LaneUse,
} from "../src/core/engineering/LaneLedger";
import { createReasoningRouter } from "../src/core/engineering/ReasoningRouter";
import { runInternalEngineering } from "../src/core/engineering/InternalEngineeringWorkflow";
import type { ReasonFn, ReasonRequest, ReasonResult } from "../src/core/engineering/InternalEngineeringReasoner";

const AT = Date.parse("2026-12-17T15:00:00.000Z");
const DAY = "2026-12-17";

const EMPTY_CHOICE =
  "selection: Groq replied HTTP 200 with an empty choice (model qwen/qwen3.8-27b, " +
  "model answered qwen/qwen3.8-27b, choices 1, finish_reason length, message present, " +
  "spent 6000 completion token(s) of 6000 requested): {\"choices\":[{\"finish_reason\":\"length\"}]}";

const AFFORD_397 =
  "OpenRouter replied 402 for model nvidia/nemotron-3-ultra-550b-a55b:free: This request requires more credits, " +
  "or fewer max_tokens. You requested up to 6000 tokens, but can only afford 397.";

function use(overrides: Partial<LaneUse>): LaneUse {
  return {
    provider: "Groq",
    model: "qwen/qwen3.8-27b",
    day: DAY,
    at: new Date(AT - 60_000).toISOString(),
    ok: false,
    maxTokens: 6_000,
    tokens: null,
    detail: "",
    ...overrides,
  };
}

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

describe("an empty choice with finish_reason length is a lane refusal", () => {
  it("records what it spent, halves the next ask and does not choose that lane the same way again", () => {
    const day = applyLaneUse(
      emptyLaneDay(DAY),
      use({ ok: false, maxTokens: 6_000, tokens: 6_000, detail: EMPTY_CHOICE }),
    );
    const qwen = day.lanes[laneKey("Groq", "qwen/qwen3.8-27b")];
    assert.equal(qwen?.emptyChoices, 1);
    assert.equal(qwen?.emptyChoiceTokens, 6_000);
    assert.equal(qwen?.lastStatus, "refused");

    const budget = laneBudget(day, "Groq", "qwen/qwen3.8-27b");
    assert.equal(budget.outputTokens, 3_000, budget.reason);
    assert.equal(budget.wholeFile, false);
    assert.match(budget.reason, /empty choice/);
    assert.match(budget.reason, /halved to 3000/);

    const choice = chooseLane(day, undefined, AT);
    assert.equal(choice.ok, true);
    if (!choice.ok) return;
    assert.notEqual(choice.model, "qwen/qwen3.8-27b", "the lane that returned an empty choice is not chosen the same way again");
    assert.equal(choice.model, "nvidia/nemotron-3-ultra-550b-a55b:free", "the fresh OpenRouter lane is chosen ahead of a lane with an empty choice (Part 20 order)");
  });
});

describe("the fallback rung gets its own model and its own affordable tokens", () => {
  it("does not end the run on a Groq empty choice when OpenRouter can answer, and never asks it for 6000 when it can afford 397", async () => {
    const savedGroq = process.env.GROQ_API_KEY;
    const savedOpenRouter = process.env.OPENROUTER_API_KEY;
    const savedFetch = globalThis.fetch;
    process.env.GROQ_API_KEY = "test-groq-key";
    process.env.OPENROUTER_API_KEY = "test-openrouter-key";
    const asked: Array<{ url: string; body: Record<string, unknown> }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      asked.push({ url, body });
      if (url.includes("groq")) {
        return new Response(
          JSON.stringify({
            id: "chatcmpl-empty",
            model: "qwen/qwen3.8-27b",
            choices: [
              {
                index: 0,
                message: { role: "assistant", content: "", reasoning: "spent the whole budget thinking" },
                finish_reason: "length",
              },
            ],
            usage: { prompt_tokens: 120, completion_tokens: 3000 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      /* OpenRouter answers with real content. */
      return new Response(
        JSON.stringify({
          id: "chatcmpl-answer",
          model: "nvidia/nemotron-3-ultra-550b-a55b:free",
          choices: [
            {
              index: 0,
              message: { role: "assistant", content: '{"files":["src/core/example.ts"],"issue":"real","plan":"fix","tests":[]}' },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 80, completion_tokens: 20 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    try {
      const router = createReasoningRouter({ order: ["groq", "openrouter"], allowCloud: true });
      const reply = await router.reason({
        system: "You are LÉLU.",
        prompt: "Pick a file.",
        maxTokens: 6_000,
        rungs: {
          groq: { model: "qwen/qwen3.8-27b", maxTokens: 3_000 },
          openrouter: { model: "nvidia/nemotron-3-ultra-550b-a55b:free", maxTokens: 397 },
        },
      });
      assert.equal(reply.ok, true, reply.error);
      assert.equal(reply.provider, "OpenRouter");
      assert.equal(reply.model, "nvidia/nemotron-3-ultra-550b-a55b:free");
      const routed = reply as ReasonResult & { attempts?: Array<Record<string, unknown>> };
      const groqAttempt = routed.attempts?.find((attempt) => attempt.backend === "groq");
      assert.ok(groqAttempt, "the Groq attempt is in the routed ledger");
      assert.equal(groqAttempt?.ok, false);
      assert.equal(groqAttempt?.finishReason, "length");
      assert.match(String(groqAttempt?.error ?? ""), /empty choice/);
      assert.match(String(groqAttempt?.error ?? ""), /spent 3000 completion token\(s\)/);

      const openRouterCall = asked.find((call) => call.url.includes("openrouter"));
      assert.ok(openRouterCall, "OpenRouter was asked");
      assert.equal(openRouterCall?.body.model, "nvidia/nemotron-3-ultra-550b-a55b:free", "OpenRouter gets its own model, not the Groq pin");
      assert.equal(openRouterCall?.body.max_tokens, 397, "OpenRouter is asked for its own affordable 397 tokens, never 6000");

      const groqCall = asked.find((call) => call.url.includes("groq"));
      assert.equal(groqCall?.body.max_tokens, 3_000, "the chosen Groq rung gets its own halved ask");
    } finally {
      globalThis.fetch = savedFetch;
      if (savedGroq === undefined) delete process.env.GROQ_API_KEY;
      else process.env.GROQ_API_KEY = savedGroq;
      if (savedOpenRouter === undefined) delete process.env.OPENROUTER_API_KEY;
      else process.env.OPENROUTER_API_KEY = savedOpenRouter;
    }
  });
});

describe("the workflow sizes every rung from the ledger, not only the chosen lane", () => {
  it("sends a 397-token OpenRouter fallback next to the chosen Groq ask", async () => {
    let day = emptyLaneDay(DAY);
    day = applyLaneUse(day, use({ provider: "Groq", model: "qwen/qwen3.8-27b", ok: true, tokens: 1_200, detail: "answered in 500ms" }));
    day = applyLaneUse(
      day,
      use({
        provider: "OpenRouter",
        model: "nvidia/nemotron-3-ultra-550b-a55b:free",
        ok: false,
        maxTokens: 6_000,
        detail: AFFORD_397,
      }),
    );
    const captured: ReasonRequest[] = [];
    const reason: ReasonFn = async (request) => {
      captured.push(request);
      return { ok: false, text: "", provider: "Groq", model: "qwen/qwen3.8-27b", durationMs: 1, error: "stub stop" };
    };
    const copyFactory = {
      async create() {
        return {
          id: "copy-1",
          root: "/tmp/copy-1",
          async read(path: string) {
            return path === "src/only.ts" ? "export const only = 1;\n" : null;
          },
          async write() {
            return undefined;
          },
          async list(prefix: string) {
            return prefix === "src" ? ["src/only.ts"] : ["tests/only.test.ts"];
          },
          async run(operation: string) {
            return { ok: true, command: operation, exitCode: 0, output: "", durationMs: 1 };
          },
          async diff(paths: string[]) {
            return paths.map((path) => ({ path, status: "added" as const, addedLines: 1, removedLines: 0, patch: "" }));
          },
        };
      },
    };
    const run = await runInternalEngineering("Find one real defect in the engineering code.", {
      copyFactory: copyFactory as never,
      reason,
      laneDay: () => day,
      hash: (text) => `hash:${text.length}`,
    });
    assert.equal(run.status, "failed");
    assert.ok(captured.length > 0, "the workflow made an ask");
    const rungs = captured[0].rungs;
    assert.ok(rungs, "the ask carries per-rung allowances");
    assert.equal(rungs.groq?.model, "qwen/qwen3.8-27b");
    assert.equal(rungs.groq?.maxTokens, 6_000, "the chosen lane keeps its own ask");
    assert.equal(rungs.openrouter?.model, "nvidia/nemotron-3-ultra-550b-a55b:free");
    assert.equal(rungs.openrouter?.maxTokens, 397, "the fallback rung is clamped to its own 397 affordable tokens");
    assert.ok(
      run.attribution.some((entry) => entry.action === "lane.rungs" && /OpenRouter .* at most 397 token\(s\)/.test(entry.detail)),
      "the run records each rung's allowance",
    );
  });

  it("does not treat an unlisted test file as existing when it is created", async () => {
    const copies: Array<Map<string, string>> = [];
    const copyFactory = {
      async create() {
        const written = new Map<string, string>();
        copies.push(written);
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
            return prefix === "src" ? ["src/only.ts"] : ["tests/only.test.ts"];
          },
          async run(operation: string) {
            return { ok: true, command: operation, exitCode: 0, output: "", durationMs: 1 };
          },
          async diff(paths: string[]) {
            return paths.map((path) => ({ path, status: "added" as const, addedLines: 1, removedLines: 0, patch: "" }));
          },
        };
      },
    };
    const reason: ReasonFn = async (request) => {
      if (request.prompt.includes("CANDIDATE SOURCE FILES")) {
        return ok(JSON.stringify({ files: ["src/core/engineering/Brand.ts"], issue: "it does not exist", plan: "create it", tests: [] }));
      }
      return ok(
        JSON.stringify({
          plan: "create the module and its test",
          edits: [
            { path: "src/core/engineering/Brand.ts", create: "export const brand = 'lelu';\n" },
            {
              path: "tests/brand.test.ts",
              create: 'import { test } from "node:test";\nimport assert from "node:assert/strict";\ntest("brand", () => assert.equal(1, 1));\n',
            },
          ],
          tests: ["tests/brand.test.ts"],
        }),
      );
    };
    const run = await runInternalEngineering("Create a new Brand module with a test", {
      copyFactory: copyFactory as never,
      reason,
      hash: (text) => `hash:${text.length}`,
    });
    assert.equal(run.status, "awaiting-approval", run.summary);
    assert.ok(run.filesChanged.includes("tests/brand.test.ts"));
    assert.equal(
      run.attribution.some((entry) => entry.action === "test.before-read" && /tests\/brand\.test\.ts/.test(entry.detail)),
      false,
      "a test file the copy never listed is not pre-read as existing",
    );
  });
});
