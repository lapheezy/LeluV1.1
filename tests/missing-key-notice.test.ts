/**
 * LÉLU — "no key" is not "an outage".
 *
 * Seen in the real browser preview on a server with no provider key: she
 * answered that "every configured provider is retrying after failures … that's
 * an API outage". The status here comes from the real broker route over HTTP;
 * only the environment it reads is given.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";

import { createModelApi } from "../plugins/modelApi";
import { createVoiceApi } from "../plugins/voiceApi";

type Handler = (req: unknown, res: unknown, next: () => void) => void;

async function serve(attach: (middlewares: { use: (path: string, handler: Handler) => void }) => void) {
  const routes: Array<[string, Handler]> = [];
  attach({ use: (path, handler) => routes.push([path, handler]) });
  const server = createServer((req, res) => {
    const match = routes.find(([path]) => (req.url ?? "").startsWith(path));
    const none = () => {
      res.statusCode = 404;
      res.end();
    };
    if (match) match[1](req, res, none);
    else none();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

/** The page's own module, fresh, with its relative fetch pointed at the test server. */
async function noticeFrom(base: string, tag: string): Promise<string | null> {
  const real = globalThis.fetch;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => real(new URL(String(input), base), init)) as typeof fetch;
  try {
    const transport = (await import(`../src/core/model/BrokerTransport.ts?${tag}`)) as typeof import("../src/core/model/BrokerTransport");
    assert.equal(transport.missingKeyNotice(), null, "nothing is claimed before the server has answered");
    await transport.primeBrokerStatus();
    return transport.missingKeyNotice();
  } finally {
    globalThis.fetch = real;
  }
}

test("a server without any key is reported as exactly that, with the names to set", async () => {
  const s = await serve((m) => createModelApi(() => undefined).attach(m as never));
  try {
    const notice = await noticeFrom(s.base, "keyless");
    assert.match(notice ?? "", /No AI model key is set on this server/);
    assert.match(notice ?? "", /GROQ_API_KEY/);
    assert.doesNotMatch(notice ?? "", /outage|in a moment/);
  } finally {
    s.close();
  }
});

test("a server with a key, or one that does not answer, is never called keyless", async () => {
  const s = await serve((m) => createModelApi((name) => (name === "GROQ_API_KEY" ? "gsk_test0123456789012345678901234567890123456789" : undefined)).attach(m as never));
  try {
    assert.equal(await noticeFrom(s.base, "keyed"), null);
  } finally {
    s.close();
  }
  assert.equal(await noticeFrom("http://127.0.0.1:9", "down"), null);
});

test("the voice diagnostic does not claim she can hear when nothing can transcribe", async () => {
  const s = await serve((m) => createVoiceApi(() => undefined).attach(m as never));
  try {
    const body = (await (await fetch(`${s.base}/api/voice/diagnostic`)).json()) as { asr: { provider: string; configured: boolean } };
    assert.deepEqual([body.asr.provider, body.asr.configured], ["none", false]);
  } finally {
    s.close();
  }
});
