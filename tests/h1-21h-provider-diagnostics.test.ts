/**
 * ==========================================================
 * H1.21H part 9 — A PROVIDER REFUSAL NAMES ITSELF
 *
 * "OpenRouter returned no usable text" told nobody anything. These tests pin
 * the words the reasoner must use: the HTTP status, the model asked for, the
 * provider's own message, the reset time of a free-tier limit, and — for a
 * 200 with an empty choice — the body that came back.
 * ==========================================================
 */

import test from "node:test";
import assert from "node:assert/strict";

import { createCloudReasoner } from "../src/core/engineering/InternalEngineeringReasoner";

const originalFetch = globalThis.fetch;

/* A fresh Response per call: a body can be read once, and the reasoner tries
 * one credential after another. */
function stubFetch(make: () => Response): void {
  globalThis.fetch = (async () => make()) as typeof globalThis.fetch;
}

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("a 429 free-tier limit names its status, model, reason and reset time", async () => {
  process.env.OPENROUTER_API_KEY = "test-key-not-real";
  stubFetch(
    () =>
      new Response(
        JSON.stringify({
          error: { message: "Rate limit exceeded: free-models-per-day.", code: 429 },
        }),
        {
          status: 429,
          headers: { "x-ratelimit-reset": "1797292800000", "content-type": "application/json" },
        },
      ),
  );
  const result = await createCloudReasoner("openrouter")({ system: "s", prompt: "p" });
  assert.equal(result.ok, false);
  assert.match(result.error ?? "", /OpenRouter replied 429/);
  assert.match(result.error ?? "", /for model \S/);
  assert.match(result.error ?? "", /free-models-per-day/);
  assert.match(result.error ?? "", /limit resets 2026-12-15T00:00:00\.000Z/);
  assert.notEqual(result.failureKind, "unknown");
});

test("a choice starved by reasoning is retried once with a bigger budget", async () => {
  process.env.OPENROUTER_API_KEY = "test-key-not-real";
  const tokens: number[] = [];
  globalThis.fetch = (async (_url: string, init: { body?: string }) => {
    const sent = JSON.parse(String(init.body)) as { max_tokens: number };
    tokens.push(sent.max_tokens);
    const body =
      tokens.length === 1
        ? { model: "m", choices: [{ message: { content: null }, finish_reason: "length" }] }
        : { model: "m", choices: [{ message: { content: "ok" }, finish_reason: "stop" }] };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof globalThis.fetch;
  const result = await createCloudReasoner("openrouter")({ system: "s", prompt: "p", maxTokens: 1_000 });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.text, "ok");
  assert.deepEqual(tokens, [1_000, 2_000], "one retry with double the budget");
});

test("a 200 with an empty choice shows the body it really sent", async () => {
  process.env.OPENROUTER_API_KEY = "test-key-not-real";
  stubFetch(
    () =>
      new Response(JSON.stringify({ model: "nvidia/nemotron-3-ultra-550b-a55b:free", choices: [], usage: {} }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  );
  const result = await createCloudReasoner("openrouter")({ system: "s", prompt: "p" });
  assert.equal(result.ok, false);
  assert.match(result.error ?? "", /empty choice/);
  assert.match(result.error ?? "", /choices 0/);
  assert.match(result.error ?? "", /nvidia\/nemotron-3-ultra-550b-a55b:free/);
});
