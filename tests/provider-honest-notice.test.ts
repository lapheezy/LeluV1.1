/**
 * ==========================================================
 * LÉLU — AN HONEST NOTICE WHEN MODEL PROVIDERS FAIL
 *
 * CATEGORY: unit. The real AIProviderRegistry and ProviderResolver,
 * with stand-in providers.
 *
 * Why this exists: measured live, each provider in cooldown or out of
 * free quota made LÉLU answer "I'm in offline mode right now — all AI
 * providers are unreachable or unconfigured" while the app and her
 * memory, tools and history were online. These tests pin the rule:
 * only the explicit offline toggle may say "offline mode"; a rate
 * limit or cooldown is retried twice inside the turn budget before
 * giving up; and the notice plus logs carry provider names and error
 * codes, never a key.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";

import AIProviderRegistry from "../src/core/AIProviderRegistry";
import ExecutionLogger from "../src/core/ExecutionLogger";
import ProviderResolver from "../src/core/router/ProviderResolver";
import type AIProvider from "../src/providers/AIProvider";
import type { AIRequest, AIResponse, AIProviderHealth } from "../src/providers/AIProvider";

const request: AIRequest = {
  messages: [{ role: "user", content: "hello" }],
  prompt: "hello",
};

function fakeProvider(name: string, priority: number, generate: AIProvider["generate"]): AIProvider {
  const health: AIProviderHealth = { available: true, initialized: true, lastChecked: Date.now() };
  return {
    name,
    priority,
    enabled: true,
    timeout: 1000,
    requiresApiKey: false,
    capabilities: ["chat"],
    async initialize() {},
    async isAvailable() {
      return true;
    },
    async health() {
      return health;
    },
    canHandle() {
      return true;
    },
    generate,
  } as unknown as AIProvider;
}

function contextFor(registry: AIProviderRegistry, logger: ExecutionLogger) {
  return {
    request,
    started: Date.now(),
    brain: {} as never,
    knowledgeProviders: {} as never,
    aiProviders: registry,
    logger,
  };
}

test("a rate-limited provider is retried and its recovery answer is used, not a notice", async () => {
  const registry = new AIProviderRegistry();
  let calls = 0;
  const primary = fakeProvider("Primary", 1, async () => {
    calls += 1;
    if (calls < 3) throw new Error("429 rate limit exceeded");
    return { text: "recovered answer", provider: "Primary", model: "m", processingTime: 5 } as AIResponse;
  });
  registry.registerMany([primary]);
  const logger = new ExecutionLogger();

  const result = await new ProviderResolver({ retryDelaysMs: [10, 10] }).execute(contextFor(registry, logger));

  assert.equal(calls, 3, "the same chain is retried twice after a rate limit");
  assert.equal(result.response?.text, "recovered answer");
  assert.equal(result.response?.provider, "Primary");
  assert.ok(!String(result.response?.text).includes("offline"));
});

test("a provider that is only cooling down is retried, not answered with a notice", async () => {
  const registry = new AIProviderRegistry();
  let calls = 0;
  const primary = fakeProvider("Primary", 1, async () => {
    calls += 1;
    return { text: "answer after cooldown", provider: "Primary", model: "m", processingTime: 5 } as AIResponse;
  });
  registry.registerMany([primary]);
  registry.markFailure("Primary", "429 rate limit exceeded");
  // Consume the one half-open probe so the next available() call sees an
  // empty chain only because of cooldown — the reported live case.
  assert.equal((await registry.available()).length, 1);
  const logger = new ExecutionLogger();

  const result = await new ProviderResolver({ retryDelaysMs: [10, 10] }).execute(contextFor(registry, logger));

  assert.equal(calls, 1);
  assert.equal(result.response?.text, "answer after cooldown");
  assert.equal(registry.isInCooldown("Primary"), false, "a real answer clears the cooldown");
});

test("when every provider stays rate limited, the notice is honest and names the code, never a secret", async () => {
  const registry = new AIProviderRegistry();
  let calls = 0;
  const SECRET = "sk-test-secret-key-12345";
  const primary = fakeProvider("Primary", 1, async () => {
    calls += 1;
    throw new Error(`429 rate limit exceeded for key ${SECRET}`);
  });
  registry.registerMany([primary]);
  const logger = new ExecutionLogger();

  const result = await new ProviderResolver({ retryDelaysMs: [10, 10] }).execute(contextFor(registry, logger));
  const text = result.response?.text ?? "";
  const meta = result.response?.metadata ?? {};

  assert.equal(calls, 3, "one attempt plus two retries");
  assert.equal(result.response?.provider, "offline");
  assert.ok(!text.includes("offline mode"), "only the offline toggle may say offline mode");
  assert.ok(!text.includes("unreachable or unconfigured"), "the old blanket claim is gone");
  assert.match(text, /429/, "the real reason code is named");
  assert.match(text, /memory, tools and history still work/i);
  assert.ok(!text.includes(SECRET), "no key in the notice");
  assert.ok(!JSON.stringify(meta).includes(SECRET), "no key in metadata");
  assert.ok(!JSON.stringify(logger.all()).includes(SECRET), "no key in logs");

  const diagnostics = meta.providerDiagnostics as Array<{ provider: string; code: string; kind: string }>;
  assert.deepEqual(diagnostics.map((item) => [item.provider, item.code]), [["Primary", "429"]]);
  assert.ok(
    logger.all().some((entry) => entry.message.includes("Provider diagnostics: Primary=429")),
    "the logs carry the same diagnostic line the panel shows",
  );
});
