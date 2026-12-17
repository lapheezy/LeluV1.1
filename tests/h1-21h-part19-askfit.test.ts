import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyLaneUse,
  emptyLaneDay,
  laneBudget,
  laneKey,
  parseLaneRefusal,
  refreshExpiredLimits,
  type LaneUse,
} from "../src/core/engineering/LaneLedger.ts";

const DAY = "2026-12-17";
const AT = Date.parse("2026-12-17T16:33:00.000Z");

function use(overrides: Partial<LaneUse>): LaneUse {
  return {
    provider: "Groq",
    model: "openai/gpt-oss-120b",
    day: DAY,
    at: new Date(AT - 60_000).toISOString(),
    ok: false,
    maxTokens: 3_000,
    tokens: 3_000,
    detail: "Rate limit reached on tokens per day (TPD): Limit 200000, Used 199205. Please try again in 10m0s.",
    ...overrides,
  };
}

describe("the lane ledger drops a daily limit after its reset (Part 19)", () => {
  it("clears used and limit numbers once limitedUntil has passed", () => {
    const day = applyLaneUse(emptyLaneDay(DAY), use({}));
    const key = laneKey("Groq", "openai/gpt-oss-120b");
    const before = day.lanes[key];
    assert.equal(before.usedTokens, 199205);
    assert.equal(before.limitTokens, 200000);
    assert.ok(Date.parse(before.limitedUntil ?? "") > AT, "the limit is still in the future at AT");

    const stillLimited = refreshExpiredLimits(day, AT);
    assert.equal(stillLimited.lanes[key].usedTokens, 199205);
    assert.equal(stillLimited.lanes[key].limitTokens, 200000);

    const afterReset = Date.parse(before.limitedUntil ?? "") + 1_000;
    const fresh = refreshExpiredLimits(day, afterReset);
    assert.equal(fresh.lanes[key].limitedUntil, null);
    assert.equal(fresh.lanes[key].usedTokens, null);
    assert.equal(fresh.lanes[key].limitTokens, null);
    assert.equal(laneBudget(fresh, "Groq", "openai/gpt-oss-120b").outputTokens, 6_000);
  });

  it("sizes a fresh lane from the default ask after the reset", () => {
    const parsed = parseLaneRefusal(use({}).detail, AT);
    assert.equal(parsed.used, 199205);
    assert.equal(parsed.limit, 200000);
    const refreshed = refreshExpiredLimits(
      applyLaneUse(emptyLaneDay(DAY), use({})),
      Date.parse(parsed.limitedUntil ?? "") + 1_000,
    );
    const budget = laneBudget(refreshed, "Groq", "openai/gpt-oss-120b");
    assert.equal(budget.outputTokens, 6_000, budget.reason);
    assert.match(budget.reason, /no request measured|no refusal numbers|reset/i);
  });
});
