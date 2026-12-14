/**
 * ==========================================================
 * H1.21H PART 13 — THE RECORD
 *
 * Three things are pinned here, because each of them went wrong once:
 *
 *   · a changed line the objective does not name is REPORTED, by name and
 *     number, instead of being accepted in silence (`unrequestedChanges`);
 *   · a test typed from `any` to `RequestInit` still passes the acceptance gate
 *     as `suppression-removed` when the comment above it is left alone;
 *   · a lane that says when it opens again is read from its own words, and the
 *     day's use is a number the next run can start from.
 * ==========================================================
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { unrequestedChanges } from "../src/core/engineering/InternalEngineeringWorkflow";
import { verifyChangedTestAssertions } from "../src/core/engineering/TestAcceptance";
import {
  applyLaneUse,
  emptyLaneDay,
  lanesWithRoom,
  parseLaneRefusal,
  renderLaneNote,
} from "../src/core/engineering/LaneLedger";

const PATH = "tests/OpenCodeBackend.test.ts";
const OBJECTIVE =
  "In tests/OpenCodeBackend.test.ts line 8, `init?: any` should be typed with the platform's `RequestInit`. " +
  "Change only that declaration. Remove no test, add no suppression.";

const BEFORE = [
  'import assert from "node:assert/strict";',
  'import test from "node:test";',
  "",
  'test("run includes task code in request body", async () => {',
  "  let capturedBody: string | undefined;",
  "  // Mock global fetch",
  "  global.fetch = async (_url: string, init?: any) => {",
  "    capturedBody = init?.body;",
  "    return {",
  "      ok: true,",
  "    };",
  "  };",
  "  assert.ok(capturedBody);",
  "});",
  "",
].join("\n");

const TYPED_KEEPING_COMMENT = BEFORE.replace("init?: any", "init?: RequestInit");
const TYPED_DROPPING_COMMENT = TYPED_KEEPING_COMMENT.replace("  // Mock global fetch\n", "");

describe("lines the objective did not name", () => {
  it("reports the comment she removed although the objective asked for one declaration", () => {
    const found = unrequestedChanges(OBJECTIVE, PATH, BEFORE, TYPED_DROPPING_COMMENT);
    assert.equal(found.length, 1, JSON.stringify(found));
    assert.equal(found[0].kind, "removed");
    assert.match(found[0].text, /Mock global fetch/);
  });

  it("reports nothing when every changed line is one the objective names", () => {
    assert.deepEqual(unrequestedChanges(OBJECTIVE, PATH, BEFORE, TYPED_KEEPING_COMMENT), []);
  });
});

describe("the acceptance gate with the comment kept", () => {
  it("still accepts the change as suppression-removed, with the typecheck as its proof", () => {
    const outcome = verifyChangedTestAssertions({
      files: [{ path: PATH, text: TYPED_KEEPING_COMMENT }],
      originals: { [PATH]: BEFORE },
      testFiles: [PATH],
    });
    assert.equal(outcome.ok, true, outcome.ok ? "" : JSON.stringify(outcome.refusal));
    if (!outcome.ok) return;
    assert.equal(outcome.kind, "suppression-removed");
    assert.match(outcome.detail, /removes 1 type suppression\(s\) \(1 before, 0 after\)/);
  });
});

describe("the lane ledger", () => {
  /* Groq's own words, copied from the run that spent the day in 38 minutes. */
  const REFUSAL =
    "Groq replied 429 for model openai/gpt-oss-120b: Rate limit reached for model `openai/gpt-oss-120b` in " +
    "organization `org_01m7jpm328egrv98s376dpvaj9` service tier `on_demand` on tokens per day (TPD): " +
    "Limit 200000, Used 199921, Requested 6466. Please try again in 45m59.183999999s.";
  const START = Date.parse("2026-12-14T09:29:00.000Z");

  it("reads the used, the limit and the wait from the refusal itself", () => {
    const parsed = parseLaneRefusal(REFUSAL, START);
    assert.equal(parsed.used, 199921);
    assert.equal(parsed.limit, 200000);
    assert.ok(parsed.waitSeconds !== null && Math.round(parsed.waitSeconds) === 2759);
    /* The wait is rounded UP to the next whole second, never down. */
    assert.equal(parsed.limitedUntil, new Date(START + 2_760_000).toISOString());
  });

  it("counts the day's use and says which lane has room", () => {
    const day = applyLaneUse(emptyLaneDay("2026-12-14"), {
      provider: "Groq",
      /* PART 15: the ledger is keyed by model, because one provider's budget is not one budget. */
      model: "openai/gpt-oss-120b",
      day: "2026-12-14",
      at: new Date(START).toISOString(),
      ok: false,
      maxTokens: 8_500,
      tokens: null,
      detail: REFUSAL,
    });
    assert.equal(day.lanes["Groq:openai/gpt-oss-120b"].requests, 1);
    assert.equal(day.lanes["Groq:openai/gpt-oss-120b"].failed, 1);
    assert.deepEqual(lanesWithRoom(day, START + 600_000), []);
    assert.deepEqual(lanesWithRoom(day, START + 3_000_000), ["Groq:openai/gpt-oss-120b"]);
    const note = renderLaneNote(day, START);
    assert.match(note, /\| Groq:openai\/gpt-oss-120b \| 1 \| 0 \| 1 \| 0 \| refused \|/);
    assert.match(note, /Lanes with room at the time of writing: none\./);
  });
});
