/**
 * PART 25: OpenRouter empty-answer path. A local stub server returns an empty
 * choice with finish_reason "length" once, then real text on the larger-budget
 * retry. No external API is called.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createCloudReasoner } from "../src/core/engineering/InternalEngineeringReasoner";
import OpenRouterProvider, { DEFAULT_COMPAT_MODEL, OPENROUTER_OUTPUT_TOKENS } from "../src/providers/OpenRouterProvider";

interface Stub {
  url: string;
  close: () => Promise<void>;
  bodies: Array<Record<string, unknown>>;
}

async function startStub(): Promise<Stub> {
  const bodies: Array<Record<string, unknown>> = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => { raw += String(chunk); });
    req.on("end", () => {
      const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      bodies.push(body);
      const maxTokens = typeof body.max_tokens === "number" ? body.max_tokens : 0;
      const first = bodies.length === 1;
      const payload = first
        ? {
            id: "stub-empty",
            model: "stub-model",
            choices: [{ index: 0, message: { role: "assistant", content: "", reasoning: "   " }, finish_reason: "length" }],
            usage: { prompt_tokens: 10, completion_tokens: maxTokens, total_tokens: 10 + maxTokens },
          }
        : {
            id: "stub-answer",
            model: "stub-model",
            choices: [{ index: 0, message: { role: "assistant", content: "Here is the real answer." }, finish_reason: "stop" }],
            usage: { prompt_tokens: 10, completion_tokens: 8, total_tokens: 18 },
          };
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(payload));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}/v1`,
    bodies,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

async function withStub(run: (stub: Stub) => Promise<void>): Promise<void> {
  const stub = await startStub();
  const savedBase = process.env.OPENROUTER_BASE_URL;
  const savedKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_BASE_URL = stub.url;
  process.env.OPENROUTER_API_KEY = "sk-or-test-only";
  try {
    await run(stub);
  } finally {
    if (savedBase === undefined) delete process.env.OPENROUTER_BASE_URL;
    else process.env.OPENROUTER_BASE_URL = savedBase;
    if (savedKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = savedKey;
    await stub.close();
  }
}

test("OpenRouter cloud reasoner retries an empty length reply once with a larger budget and returns text", async () => {
  await withStub(async (stub) => {
    const result = await createCloudReasoner("openrouter")({ system: "s", prompt: "p", maxTokens: 1_000 });
    assert.equal(result.ok, true, result.error);
    assert.equal(result.text, "Here is the real answer.");
    assert.equal(result.provider, "OpenRouter");
    assert.equal(stub.bodies.length, 2);
    assert.equal(stub.bodies[0].max_tokens, 1_000);
    assert.equal(stub.bodies[1].max_tokens, 2_000);
    assert.equal(stub.bodies[0].reasoning_effort, "low");
    assert.equal(stub.bodies[1].reasoning_effort, "low");
  });
});

test("OpenRouterProvider default gives real text after one larger-budget retry, with raised budget and low reasoning", async () => {
  await withStub(async (stub) => {
    const provider = new OpenRouterProvider();
    await provider.initialize();
    const reply = await provider.generate({ prompt: "hello", messages: [], model: DEFAULT_COMPAT_MODEL } as never);
    assert.equal(reply.text, "Here is the real answer.");
    assert.equal(reply.provider, "OpenRouter");
    assert.equal(stub.bodies.length, 2);
    assert.equal(stub.bodies[0].max_tokens, OPENROUTER_OUTPUT_TOKENS);
    assert.equal(stub.bodies[1].max_tokens, OPENROUTER_OUTPUT_TOKENS * 2);
    assert.equal(stub.bodies[0].reasoning_effort, "low");
    assert.equal(stub.bodies[1].reasoning_effort, "low");
  });
});
