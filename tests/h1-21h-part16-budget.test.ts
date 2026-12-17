/**
 * ==========================================================
 * H1.21H PART 16 — THE BUDGET AND THE WINDOW FIT THE LANE
 *
 * Part 15's implementation ask was a fixed 6,000 output tokens on every lane.
 * Groq's qwen spent all 6,000 on hidden reasoning and returned an empty choice
 * (finish_reason length); OpenRouter answered 402 "You requested up to 6000
 * tokens, but can only afford 848". The ledger already carries those numbers.
 *
 * And a generic goal named no line, so the window anchored on the median word
 * hit and gave lines 83-165 of a 288-line file when LÉLU had named
 * `normalizePath` at line 57.
 *
 * These tests pin both fixes: the ask is sized to what the chosen lane can
 * afford, and the window contains the declaration the objective is about.
 * ==========================================================
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyLaneUse,
  emptyLaneDay,
  laneBudget,
  parseLaneRefusal,
  type LaneDay,
  type LaneUse,
} from "../src/core/engineering/LaneLedger";
import {
  budgetedWindows,
  declarationSources,
  focusNamesDeclaration,
  numberedWindow,
} from "../src/core/engineering/InternalEngineeringWorkflow";

const AT = Date.parse("2026-12-17T10:00:00.000Z");
const DAY = "2026-12-17";

function use(overrides: Partial<LaneUse>): LaneUse {
  return {
    provider: "OpenRouter",
    model: "nvidia/nemotron-3-ultra-550b-a55b:free",
    day: DAY,
    at: new Date(AT - 60_000).toISOString(),
    ok: false,
    maxTokens: 6_000,
    tokens: null,
    detail: "",
    ...overrides,
  };
}

/* OpenRouter's real 402 words, copied from the part 15 run record. */
const AFFORD_848 =
  "OpenRouter replied 402 for model qwen/qwen3.8-27b: This request requires more credits, or fewer max_tokens. " +
  "You requested up to 6000 tokens, but can only afford 848. To increase, visit https://openrouter.ai/settings/credits and upgrade to a paid account";

/* Groq's real tokens-per-day refusal words. */
const TPD_REFUSAL =
  "Rate limit reached for model `openai/gpt-oss-120b` on tokens per day (TPD): Limit 200000, Used 199921, " +
  "Requested 6466. Please try again in 45m59.183999999s.";

describe("the refusal's own budget numbers", () => {
  it("reads what OpenRouter's 402 says the key can still afford", () => {
    const parsed = parseLaneRefusal(AFFORD_848, AT);
    assert.equal(parsed.affordable, 848);
    assert.equal(parsed.used, null);
    assert.equal(parsed.limit, null);
  });
});

describe("the output budget is lane-aware", () => {
  it("sizes the ask to the 848 tokens OpenRouter said it can afford", () => {
    const day = applyLaneUse(emptyLaneDay(DAY), use({ detail: AFFORD_848 }));
    const budget = laneBudget(day, "OpenRouter", "nvidia/nemotron-3-ultra-550b-a55b:free");
    assert.equal(budget.outputTokens, 848, budget.reason);
    assert.equal(budget.wholeFile, false, "a lane that can afford 848 tokens cannot afford a whole-file ask");
    assert.ok(budget.promptChars < 10_000, `prompt chars ${budget.promptChars} must shrink with the budget`);
    assert.match(budget.reason, /can only afford 848/);
  });

  it("sizes the ask to the tokens a Groq refusal says are left today", () => {
    const day = applyLaneUse(
      emptyLaneDay(DAY),
      use({ provider: "Groq", model: "openai/gpt-oss-120b", maxTokens: 6_000, detail: TPD_REFUSAL }),
    );
    const budget = laneBudget(day, "Groq", "openai/gpt-oss-120b");
    /* Limit 200000, Used 199921 → 79 tokens left. */
    assert.equal(budget.outputTokens, 79, budget.reason);
    assert.equal(budget.wholeFile, false);
    assert.match(budget.reason, /79 of 200000 tokens are left/);
  });

  it("keeps the default ask on a lane that stated no smaller affordance", () => {
    const day = applyLaneUse(
      emptyLaneDay(DAY),
      use({ provider: "Groq", model: "qwen/qwen3.8-27b", ok: true, tokens: 2_500, detail: "selection: answered" }),
    );
    const budget = laneBudget(day, "Groq", "qwen/qwen3.8-27b");
    assert.equal(budget.outputTokens, 6_000);
    assert.equal(budget.wholeFile, true);
    assert.match(budget.reason, /no refusal numbers measured today/);
  });
});

/** A 288-line file shaped like SandboxFS: the real function sits at line 57. */
function sandboxLike(): string {
  const lines: string[] = [];
  for (let index = 1; index <= 288; index += 1) {
    if (index === 57) lines.push("export function normalizePath(input: string): string {");
    else if (index === 58) lines.push('  const cleaned = input.replace(/\\\\/g, "/");');
    else if (index === 59) lines.push("  const parts = cleaned.split(\"/\");");
    else if (index >= 60 && index <= 63) lines.push(`  const step${index} = parts.filter((part) => part !== "");`);
    else if (index === 64) lines.push("  return parts.join(\"/\");");
    else if (index === 65) lines.push("}");
    else lines.push(`const filler${String(index).padStart(3, "0")} = ${index};`);
  }
  return lines.join("\n");
}

const GENERIC_GOAL =
  "Judge your own engineering code as it really is. Find ONE real defect where the code does the wrong thing and change what the code DOES.";

describe("the window contains the function the objective names", () => {
  it("anchors on the named declaration when no line is named", () => {
    const content = sandboxLike();
    const view = numberedWindow(content, `${GENERIC_GOAL} The defect is in normalizePath.`, 40);
    assert.ok(view.from <= 57 && view.to >= 57, `window ${view.from}-${view.to} must contain line 57`);
    assert.equal(focusNamesDeclaration("The defect is in normalizePath.", content), 56);
  });

  it("sends the named declaration instead of a blind slice (part 15: lines 83-165)", () => {
    const content = sandboxLike();
    const objective = `${GENERIC_GOAL} The path normalization logic fails to resolve .. segments in normalizePath.`;
    const windows = budgetedWindows(["src/core/engineering/SandboxFS.ts"], { "src/core/engineering/SandboxFS.ts": content }, objective, 10_000, true, false);
    const text = windows.join("\n");
    assert.match(text, /export function normalizePath/);
    assert.match(text, /\b57\| export function normalizePath/);
    /* The blind slice would have missed the function entirely. */
    assert.ok(text.includes("normalizePath"), "the code the objective names must never be left out");
  });

  it("finds the file that declares the function her own statement names", () => {
    const files = {
      "src/core/engineering/SandboxRuntime.ts": "export class SandboxRuntime {\n  run() {}\n}",
      "src/core/engineering/SandboxFS.ts": sandboxLike(),
      "src/core/unrelated.ts": "export function otherThing(): number {\n  return 1;\n}",
    };
    const hits = declarationSources(
      "The defect is in `normalizePath` in SandboxFS.ts, which is not included in the files shown to me.",
      files,
    );
    assert.ok(
      hits.some((hit) => hit.path === "src/core/engineering/SandboxFS.ts" && hit.name === "normalizePath"),
      JSON.stringify(hits),
    );
    assert.ok(!hits.some((hit) => hit.path === "src/core/unrelated.ts"));
  });

  it("keeps the old blind slice when the objective names nothing in the file", () => {
    const content = sandboxLike();
    const view = numberedWindow(content, GENERIC_GOAL, 40);
    /* No named declaration → the anchor is still a window, but it is NOT whole-file. */
    assert.ok(view.to - view.from + 1 <= 40);
  });
});

describe("the window fits the lane's budget", () => {
  it("does not send a whole 288-line file when the lane cannot afford a whole-file ask", () => {
    const content = sandboxLike();
    const windows = budgetedWindows(
      ["src/core/engineering/SandboxFS.ts"],
      { "src/core/engineering/SandboxFS.ts": content },
      `${GENERIC_GOAL} normalizePath`,
      2_500,
      true,
      false,
    );
    const text = windows.join("\n");
    assert.ok(!text.includes("all of them: the objective names no line"), "the whole file must not be sent");
    assert.ok(text.length < content.length, `window ${text.length} chars must be smaller than the file ${content.length}`);
    assert.match(text, /normalizePath/);
  });

  it("sends a whole small file only when the lane allows it and the file fits the share", () => {
    const small = Array.from({ length: 60 }, (_entry, index) =>
      index === 10 ? "export function tiny(): string {" : index < 12 && index > 10 ? "  return 'ok';" : index === 12 ? "}" : `const row${index} = ${index};`,
    ).join("\n");
    const allowed = budgetedWindows(["src/core/small.ts"], { "src/core/small.ts": small }, GENERIC_GOAL, 10_000, true, true).join("\n");
    assert.match(allowed, /all of them: the objective names no line/);
    const refused = budgetedWindows(["src/core/small.ts"], { "src/core/small.ts": small }, GENERIC_GOAL, 10_000, true, false).join("\n");
    assert.ok(!refused.includes("all of them"), "when the lane cannot afford a whole-file ask, it must not be sent whole");
  });
});
