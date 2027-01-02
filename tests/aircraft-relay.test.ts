/**
 * LÉLU — LIVE AIRCRAFT REACH A BROWSER THROUGH HER OWN SERVER
 *
 * CATEGORY: unit, offline. adsb.lol sends no Access-Control-Allow-Origin, so a
 * page could never read it, and WebKit reported each attempt as a page error
 * (full-proof run 53254456519). The browser must ask the knowledge relay.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createAiProxyApi } from "../plugins/aiProxyApi";
import { knowledgeFetch } from "../src/providers/aiRelay";

const URL_ = "https://api.adsb.lol/v2/point/51.470/-0.454/50";

async function relay(path: string): Promise<{ status: number; upstream: string | null }> {
  let upstream: string | null = null;
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    upstream = String(input);
    return new Response('{"ac":[]}', { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try {
    const handlers: Record<string, (req: unknown, res: unknown, next: () => void) => void> = {};
    const guard = { check: async () => ({ ok: true as const, userId: "test-user", email: null, role: "user" }) };
    createAiProxyApi(() => undefined, { guard }).attach({ use: (route, handler) => { handlers[route] = handler as never; } });
    const status = await new Promise<number>((resolve) => {
      const res = { statusCode: 200, setHeader: () => undefined, write: () => undefined, end: () => resolve(res.statusCode) };
      handlers["/api/knowledge/relay"]({ method: "GET", url: `/?provider=adsb&path=${encodeURIComponent(path)}`, headers: {}, on: () => undefined }, res, () => resolve(-1));
    });
    return { status, upstream };
  } finally {
    globalThis.fetch = realFetch;
  }
}

test("the browser's request goes to her own server, never to adsb.lol", async () => {
  const realFetch = globalThis.fetch;
  let asked = "";
  globalThis.fetch = (async (input: RequestInfo | URL) => { asked = String(input); return new Response("{}"); }) as typeof fetch;
  try {
    await knowledgeFetch("adsb", URL_);
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(asked, "/api/knowledge/relay?provider=adsb&path=%2Fv2%2Fpoint%2F51.470%2F-0.454%2F50");
});

test("the relay forwards a position query without a key, and nothing outside it", async () => {
  assert.deepEqual(await relay("/v2/point/51.470/-0.454/50"), { status: 200, upstream: URL_ });
  assert.deepEqual(await relay("/v2/mil"), { status: 400, upstream: null });
  assert.deepEqual(await relay("/v2/point/../mil"), { status: 400, upstream: null });
});
