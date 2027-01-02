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

import LocalLLMAdapter, { isNekoAddress } from "../src/core/runtime/local/LocalLLMAdapter";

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

test("with Neko published at runtime on 8080, discovery leaves it alone and still asks the others", async () => {
  const had = process.env.VITE_NEKO_URL;
  process.env.VITE_NEKO_URL = "http://127.0.0.1:8080";
  const stub = stubFetch({});
  try {
    const adapter = LocalLLMAdapter.getInstance();
    const backends = await adapter.discover(true);
    assert.equal(stub.calls.some((call) => call.url.startsWith("http://localhost:8080")), false, "Neko is never asked for models");
    assert.equal(stub.calls.some((call) => call.url.startsWith("http://localhost:11434")), true, "other local servers are still probed");
    assert.match(backends.find((backend) => backend.kind === "llamacpp")?.error ?? "", /Neko/);
  } finally {
    stub.restore();
    if (had === undefined) delete process.env.VITE_NEKO_URL;
    else process.env.VITE_NEKO_URL = had;
  }
});

test("her Neko browser is never asked for models, and a real llama.cpp on that port still is", () => {
  assert.equal(isNekoAddress("http://localhost:8080", "http://127.0.0.1:8080"), true, "the same port on this machine is Neko");
  assert.equal(isNekoAddress("http://localhost:8080", "http://127.0.0.1:8080/"), true);
  assert.equal(isNekoAddress("http://localhost:8080", undefined), false, "no Neko configured: port 8080 is llama.cpp's");
  assert.equal(isNekoAddress("http://localhost:8080", "http://127.0.0.1:8090"), false, "Neko on another port leaves 8080 alone");
  assert.equal(isNekoAddress("http://localhost:11434", "http://127.0.0.1:8080"), false);
  assert.equal(isNekoAddress("http://localhost:8080", "https://neko.example.com"), false);
});
