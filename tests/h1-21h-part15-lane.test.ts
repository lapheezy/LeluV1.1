/**
 * ==========================================================
 * H1.21H PART 15 — THE LEDGER PICKS THE MODEL
 *
 * Part 14 ran her task on `qwen/qwen3.8-27b` because the owner set `GROQ_MODEL`
 * by hand. The ledger had known for hours that Groq's `openai/gpt-oss-120b` was
 * at 196,537 of 200,000, and nothing read it. One provider is not one budget:
 * each model has its own day, so the ledger is keyed by model.
 * ==========================================================
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyLaneUse,
  chooseLane,
  emptyLaneDay,
  laneKey,
  lanesWithRoom,
  type LaneDay,
  type LaneUse,
} from "../src/core/engineering/LaneLedger";

const AT = Date.parse("2026-12-14T10:00:00.000Z");
const DAY = "2026-12-14";

function laneUse(overrides: Partial<LaneUse>): LaneUse {
  return {
    provider: "Groq",
    model: "openai/gpt-oss-120b",
    day: DAY,
    at: new Date(AT - 3_600_000).toISOString(),
    ok: true,
    maxTokens: 8_500,
    tokens: 2_000,
    detail: "answered in 900ms",
    ...overrides,
  };
}

function spentGptOssAndOpenQwen(): LaneDay {
  let day = emptyLaneDay(DAY);
  day = applyLaneUse(
    day,
    laneUse({
      ok: false,
      tokens: null,
      detail:
        "Rate limit reached for model `openai/gpt-oss-120b` on tokens per day (TPD): Limit 200000, Used 196537. Please try again in 2h45m0s.",
    }),
  );
  day = applyLaneUse(day, laneUse({ model: "qwen/qwen3.8-27b", tokens: 3_119 }));
  return day;
}

describe("the ledger keeps one budget per model", () => {
  it("does not let one model's refusal close another model on the same provider", () => {
    const day = spentGptOssAndOpenQwen();
    assert.deepEqual(Object.keys(day.lanes).sort(), [
      laneKey("Groq", "openai/gpt-oss-120b"),
      laneKey("Groq", "qwen/qwen3.8-27b"),
    ]);
    assert.notEqual(day.lanes[laneKey("Groq", "openai/gpt-oss-120b")]?.limitedUntil, null);
    assert.equal(day.lanes[laneKey("Groq", "qwen/qwen3.8-27b")]?.limitedUntil, null);
    assert.deepEqual(lanesWithRoom(day, AT), [laneKey("Groq", "qwen/qwen3.8-27b")]);
  });
});

describe("chooseLane", () => {
  it("picks qwen when gpt-oss-120b is spent and qwen has room", () => {
    const choice = chooseLane(spentGptOssAndOpenQwen(), undefined, AT);
    assert.equal(choice.ok, true);
    if (!choice.ok) return;
    assert.equal(choice.provider, "Groq");
    assert.equal(choice.model, "qwen/qwen3.8-27b");
    assert.match(choice.reason, /has room/);
    assert.match(choice.room, /3,119 token\(s\) used today|3119 token\(s\) used today/);
  });

  it("prefers the default model when it is the one with room", () => {
    const choice = chooseLane(emptyLaneDay(DAY), undefined, AT);
    assert.equal(choice.ok, true);
    if (!choice.ok) return;
    /* No request measured today: the reset OpenRouter free lane comes first in the candidate list (PART 20). */
    assert.equal(choice.model, "nvidia/nemotron-3-ultra-550b-a55b:free");
    assert.match(choice.room, /unknown/);
  });

  it("refuses to start and states the seconds when nothing has room", () => {
    const day = applyLaneUse(
      emptyLaneDay(DAY),
      laneUse({
        at: new Date(AT - 60_000).toISOString(),
        ok: false,
        detail: "Rate limit reached on tokens per day (TPD): Limit 200000, Used 199999. Please try again in 20m0s.",
      }),
    );
    const choice = chooseLane(day, [{ provider: "Groq", model: "openai/gpt-oss-120b" }], AT);
    assert.equal(choice.ok, false);
    if (choice.ok) return;
    /* Refused a minute ago, opens in 19 minutes: the run does not start. */
    assert.ok(choice.waitSeconds > 1_100 && choice.waitSeconds <= 1_200, `wait was ${choice.waitSeconds}s`);
    assert.match(choice.reason, /No reasoning lane has room/);
    assert.match(choice.reason, /frees in 1[01]\d\ds/);
  });

  it("counts the wait from a limit that is still in the future", () => {
    let day = emptyLaneDay(DAY);
    day = applyLaneUse(
      day,
      laneUse({
        at: new Date(AT - 60_000).toISOString(),
        ok: false,
        detail: "Rate limit reached: Limit 200000, Used 200000. Please try again in 30m0s.",
      }),
    );
    const choice = chooseLane(day, [{ provider: "Groq", model: "openai/gpt-oss-120b" }], AT);
    assert.equal(choice.ok, false);
    if (choice.ok) return;
    assert.ok(choice.waitSeconds > 1_700 && choice.waitSeconds <= 1_800, `wait was ${choice.waitSeconds}s`);
    assert.match(choice.reason, /frees in 1[78]\d\ds/);
  });
});
