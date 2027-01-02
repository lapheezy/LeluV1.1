/**
 * App routes to the VoxCPM2 worker (plugins/voxApi.ts), against a fake worker.
 *
 *   · no worker configured → 503 not-configured
 *   · a worker that is not READY → 503 no-ready-worker, with its state
 *   · WAV is relayed with the worker's X-Lelu-* headers
 *   · a PCM stream is relayed chunk by chunk with its L16 content type
 *   · closing the client request aborts the worker request (STOP reaches the worker)
 *   · timeouts grow with the text
 */
import assert from "node:assert/strict";
import test from "node:test";
import http from "node:http";
import type { AddressInfo } from "node:net";

import { createVoxApi, speechTimeoutMs } from "../plugins/voxApi";

type Fake = { url: string; aborted: () => boolean; close: () => Promise<void> };

async function fakeWorker(state: string, healthDelayMs: number[] = []): Promise<Fake> {
  let aborted = false;
  let healthCalls = 0;
  const server = http.createServer((req, res) => {
    if (req.url === "/health") {
      const delay = healthDelayMs[healthCalls] ?? 0;
      healthCalls += 1;
      setTimeout(() => {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ ok: true, state, ready: state === "READY", loaded: state === "READY", sampleRate: 48000, device: "cpu" }));
      }, delay);
      return;
    }
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw);
      if (body.stream) {
        res.writeHead(200, { "Content-Type": "audio/L16;rate=48000;channels=1" });
        let sent = 0;
        const timer = setInterval(() => {
          sent += 1;
          res.write(Buffer.alloc(960));
          if (sent === 50) {
            clearInterval(timer);
            res.end();
          }
        }, 20);
        res.on("close", () => {
          if (!res.writableFinished) aborted = true;
          clearInterval(timer);
        });
        return;
      }
      res.writeHead(200, { "Content-Type": "audio/wav", "X-Lelu-Rtf": "4.2", "X-Lelu-Engine": "voxcpm2" });
      res.end(Buffer.from("RIFF....WAVEfake"));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, aborted: () => aborted, close: () => new Promise((r) => server.close(() => r())) };
}

async function app(env: Record<string, string>): Promise<{ base: string; close: () => Promise<void> }> {
  const api = createVoxApi({ readEnv: (k) => env[k] });
  const routes: Array<[string, (req: http.IncomingMessage, res: http.ServerResponse, next: () => void) => void]> = [];
  api.attach({ use: (path, handler) => routes.push([path, handler]) });
  const server = http.createServer((req, res) => {
    const match = routes.find(([path]) => req.url?.startsWith(path));
    if (!match) {
      res.statusCode = 404;
      res.end();
      return;
    }
    match[1](req, res, () => {
      res.statusCode = 404;
      res.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { base: `http://127.0.0.1:${port}`, close: () => new Promise((r) => server.close(() => r())) };
}

const post = (base: string, body: unknown, signal?: AbortSignal) =>
  fetch(`${base}/api/voice/vox/speech`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });

test("no worker configured is 503 not-configured", async () => {
  const server = await app({ VOXCPM_LOCAL_FALLBACK: "0" });
  try {
    const response = await post(server.base, { input: "hi" });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).reason, "not-configured");
  } finally {
    await server.close();
  }
});

test("a LOADING worker is not used, and the reason says so", async () => {
  const worker = await fakeWorker("LOADING");
  const server = await app({ VOXCPM_BASE_URL: worker.url, VOXCPM_LOCAL_FALLBACK: "0" });
  try {
    const response = await post(server.base, { input: "hi" });
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.equal(body.reason, "no-ready-worker");
    assert.match(JSON.stringify(body.snapshot), /LOADING/);
  } finally {
    await server.close();
    await worker.close();
  }
});

test("a worker that is busy generating is waited for, not answered with a 503", async () => {
  // Its first health probe is too slow (it is generating); the sentence must
  // still be spoken by it in its own voice, not dropped.
  const worker = await fakeWorker("READY", [4000]);
  const server = await app({ VOXCPM_BASE_URL: worker.url, VOXCPM_LOCAL_FALLBACK: "0" });
  try {
    const response = await post(server.base, { input: "On it." });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-lelu-engine"), "voxcpm2");
    assert.match(Buffer.from(await response.arrayBuffer()).toString(), /^RIFF/);
  } finally {
    await server.close();
    await worker.close();
  }
});

test("a full worker queue is waited for, not lost as a 503", async () => {
  let speechCalls = 0;
  const server = http.createServer((req, res) => {
    if (req.url === "/health") {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ ok: true, state: "READY", ready: true, loaded: true, sampleRate: 48000, device: "cpu" }));
      return;
    }
    req.resume();
    req.on("end", () => {
      speechCalls += 1;
      if (speechCalls === 1) {
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "busy: the generation queue is full", retryAfterSeconds: 5 }));
        return;
      }
      res.writeHead(200, { "Content-Type": "audio/wav", "X-Lelu-Engine": "voxcpm2" });
      res.end(Buffer.from("RIFF....WAVEfake"));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const api = await app({ VOXCPM_BASE_URL: `http://127.0.0.1:${port}`, VOXCPM_LOCAL_FALLBACK: "0" });
  try {
    const response = await post(api.base, { input: "On it." });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-lelu-engine"), "voxcpm2");
    assert.equal(speechCalls, 2, "the busy answer was retried, not returned");
  } finally {
    await api.close();
    await new Promise((r) => server.close(() => r()));
  }
});

test("a worker whose llama.cpp is still letting go of a cancelled sentence is retried", async () => {
  let speechCalls = 0;
  const server = http.createServer((req, res) => {
    if (req.url === "/health") {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ ok: true, state: "READY", ready: true, loaded: true, sampleRate: 48000, device: "cpu" }));
      return;
    }
    req.resume();
    req.on("end", () => {
      speechCalls += 1;
      if (speechCalls === 1) {
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "model unavailable: llama.cpp answered 503: busy" }));
        return;
      }
      res.writeHead(200, { "Content-Type": "audio/wav", "X-Lelu-Engine": "voxcpm2" });
      res.end(Buffer.from("RIFF....WAVEfake"));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const api = await app({ VOXCPM_BASE_URL: `http://127.0.0.1:${port}`, VOXCPM_LOCAL_FALLBACK: "0" });
  try {
    const response = await post(api.base, { input: "Folded away.", stream: true, response_format: "pcm" });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-lelu-engine"), "voxcpm2");
    assert.equal(speechCalls, 2, "the momentary 503 was retried, not returned");
  } finally {
    await api.close();
    await new Promise((r) => server.close(() => r()));
  }
});

test("WAV is relayed with the worker's measurements", async () => {
  const worker = await fakeWorker("READY");
  const server = await app({ VOXCPM_BASE_URL: worker.url, VOXCPM_LOCAL_FALLBACK: "0" });
  try {
    const response = await post(server.base, { input: "hello" });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "audio/wav");
    assert.equal(response.headers.get("x-lelu-rtf"), "4.2");
    assert.equal(response.headers.get("x-lelu-worker"), "local");
    assert.match(Buffer.from(await response.arrayBuffer()).toString(), /^RIFF/);
  } finally {
    await server.close();
    await worker.close();
  }
});

test("a PCM stream is relayed in chunks", async () => {
  const worker = await fakeWorker("READY");
  const server = await app({ VOXCPM_BASE_URL: worker.url, VOXCPM_LOCAL_FALLBACK: "0" });
  try {
    const response = await post(server.base, { input: "hello", stream: true, response_format: "pcm" });
    assert.equal(response.headers.get("content-type"), "audio/L16;rate=48000;channels=1");
    let bytes = 0;
    let chunks = 0;
    for await (const chunk of response.body as AsyncIterable<Uint8Array>) {
      bytes += chunk.length;
      chunks += 1;
    }
    assert.equal(bytes, 50 * 960);
    assert.ok(chunks > 1, "arrives incrementally");
  } finally {
    await server.close();
    await worker.close();
  }
});

test("closing the client request aborts the worker request (STOP)", async () => {
  const worker = await fakeWorker("READY");
  const server = await app({ VOXCPM_BASE_URL: worker.url, VOXCPM_LOCAL_FALLBACK: "0" });
  try {
    const controller = new AbortController();
    const response = await post(server.base, { input: "hello", stream: true, response_format: "pcm" }, controller.signal);
    const reader = (response.body as ReadableStream<Uint8Array>).getReader();
    await reader.read();
    controller.abort();
    for (let i = 0; i < 50 && !worker.aborted(); i += 1) await new Promise((r) => setTimeout(r, 20));
    assert.equal(worker.aborted(), true);
  } finally {
    await server.close();
    await worker.close();
  }
});

test("a page's stop ends the sentence although its request still looks open", async () => {
  const worker = await fakeWorker("READY");
  const env: Record<string, string> = { VOXCPM_BASE_URL: worker.url, VOXCPM_LOCAL_FALLBACK: "0", VOICE_PROVIDER: "voxcpm" };
  const { voiceApiPlugin } = await import("../plugins/voiceApi");
  const routes: Array<[string, (req: unknown, res: unknown, next: () => void) => void]> = [];
  (voiceApiPlugin((name: string) => env[name]) as unknown as { configureServer(s: unknown): void }).configureServer({ middlewares: { use: (path: string, run: never) => routes.push([path, run]) } });
  const server = http.createServer((req, res) => routes.find(([path]) => req.url === path)?.[1](req, res, () => res.end()));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const send = (path: string, body: unknown, headers = {}) => fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  try {
    const response = await send("/api/voice/tts", { text: "hello", stream: true, buffered: true }, { "X-Lelu-Request": "sentence-0001" });
    assert.equal(response.status, 200);
    assert.equal(worker.aborted(), false);
    assert.equal((await send("/api/voice/hush", { request: "sentence-0001" })).status, 200);
    for (let i = 0; i < 50 && !worker.aborted(); i += 1) await new Promise((r) => setTimeout(r, 20));
    assert.equal(worker.aborted(), true);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await worker.close();
  }
});

test("timeouts grow with text length and are capped", () => {
  assert.ok(speechTimeoutMs(500) > speechTimeoutMs(20));
  assert.equal(speechTimeoutMs(100_000), 600_000);
});
