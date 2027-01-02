/**
 * ==========================================================
 * LÉLU — LOCAL LLM DISCOVERY WITHOUT A BROWSER
 *
 * CATEGORY: regression. No network: `fetch` is stubbed.
 *
 * Pins the defect H1.8 measured: discovery used `window.setTimeout`,
 * which throws `window is not defined` in Node — the runtime her
 * engineering and sandbox work actually runs in. A local server that
 * answered `GET /v1/models` with 200 was therefore reported unreachable,
 * `LocalInferenceProvider.isAvailable()` stayed false, and local-first
 * cognition could not start without an external credential.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";

import LocalLLMAdapter from "../src/core/runtime/local/LocalLLMAdapter";

type FetchArgs = { url: string };

function stubFetch(answered: Record<string, string[]>): { calls: FetchArgs[]; restore: () => void } {
  const original = globalThis.fetch;
  const calls: FetchArgs[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push({ url });
    const models = Object.entries(answered).find(([base]) => url.startsWith(base))?.[1];
    if (!models) {
      throw new TypeError("fetch failed");
    }
    return new Response(JSON.stringify({ data: models.map((id) => ({ id })) }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return { calls, restore: () => { globalThis.fetch = original; } };
}

test("a local server that answers /v1/models is reachable even with no `window`", async () => {
  assert.equal(typeof (globalThis as { window?: unknown }).window, "undefined", "this test must run outside a browser");
  const stub = stubFetch({ "http://localhost:11434": ["qwen2.5-coder:1.5b"] });
  try {
    const adapter = LocalLLMAdapter.getInstance();
    const backends = await adapter.discover(true);
    const ollama = backends.find((backend) => backend.kind === "ollama");
    assert.ok(ollama, "Ollama is one of the built-in local candidates");
    assert.equal(ollama.reachable, true, `Ollama answered but was reported unreachable: ${ollama.error ?? "no reason"}`);
    assert.deepEqual(ollama.models, ["qwen2.5-coder:1.5b"]);
    assert.equal(adapter.isReachable(), true);
    assert.deepEqual(adapter.installedModels(), ["qwen2.5-coder:1.5b"]);
    assert.ok(stub.calls.some((call) => call.url === "http://localhost:11434/v1/models"), "discovery probes the real endpoint");
  } finally {
    stub.restore();
  }
});

test("a reachable backend is still the only thing that counts as available", async () => {
  const stub = stubFetch({});
  try {
    const adapter = LocalLLMAdapter.getInstance();
    const backends = await adapter.discover(true);
    assert.equal(backends.every((backend) => backend.reachable === false), true);
    assert.equal(adapter.isReachable(), false, "no local server means no local generation");
  } finally {
    stub.restore();
  }
});

test("the person's question is the last turn sent to the local server, also when the chat has history", async () => {
  // Measured 2027-01-02 in the phone run: the history ended with two desk
  // turns, the question was not appended, llama.cpp refused the list and
  // "Why is the sky blue?" ended as provider-unavailable.
  const original = globalThis.fetch;
  let sent: { messages?: { role: string; content: unknown }[] } | null = null;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/v1/models")) {
      return new Response(JSON.stringify({ data: [{ id: "qwen2.5:1.5b" }] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url.endsWith("/v1/chat/completions")) {
      sent = JSON.parse(String(init?.body ?? "{}"));
      return new Response(JSON.stringify({ choices: [{ message: { content: "Sunlight scatters blue." } }], model: "qwen2.5:1.5b" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    throw new TypeError("fetch failed");
  }) as typeof fetch;
  try {
    const adapter = LocalLLMAdapter.getInstance();
    await adapter.discover(true);
    const answer = await adapter.generate({
      prompt: "Why is the sky blue?",
      messages: [
        { role: "assistant", content: "Folded away." },
        { role: "assistant", content: "Here it is." },
      ],
    });
    assert.equal(answer.text, "Sunlight scatters blue.");
    assert.ok(sent, "the local server was asked");
    const messages = sent!.messages ?? [];
    assert.deepEqual(messages.at(-1), { role: "user", content: "Why is the sky blue?" });
    assert.equal(messages.filter((item) => item.role === "assistant").length, 2, "the chat history is kept");
  } finally {
    globalThis.fetch = original;
  }
});
