/**
 * ==========================================================
 * LÉLU — VOXCPM2 WORKER ROUTES (app side of the speech worker)
 *
 * The heavy model runs in its own process (services/voxcpm, managed by
 * workerctl.py). This server only CHOOSES a READY worker through the
 * existing VoxcpmPool and relays bytes, so the worker can be restarted,
 * killed or moved to a GPU host without touching LÉLU CORE.
 *
 *   GET  /api/voice/vox/health  → { configured, available, chosen, snapshot }
 *   POST /api/voice/vox/speech  → audio/wav, or chunked PCM16 (`stream: true`,
 *                                 `response_format: "pcm"`), Content-Type
 *                                 `audio/L16;rate=<hz>;channels=1`
 *
 * Failure mapping: no worker configured → 503 `not-configured`; no READY
 * worker → 503 with the pool's reasons (LOADING / INITIALIZING / FAILED /
 * unreachable); worker 4xx/5xx → relayed status with its JSON; timeout →
 * 504. A worker that fails is put on the pool's cooldown.
 *
 * Cancellation: if the client disconnects (STOP), the upstream request is
 * aborted. For a streaming request the worker's next write fails and its
 * generator stops — generation really ends, not just playback.
 *
 * Timeouts scale with the text: CPU synthesis is ~4–5× slower than real
 * time (measured), so a fixed short timeout would kill every long reply.
 * ==========================================================
 */
import type { IncomingMessage, ServerResponse } from "node:http";

import { VoxcpmPool, parseVoxcpmWorkers, workerHeaders } from "../src/core/voice/gpuWorkers.ts";

type ReadEnv = (name: string) => string | undefined;
type Handler = (req: IncomingMessage, res: ServerResponse, next: () => void) => void;

const MAX_BODY = 65_536;
const MAX_CHARS = 900;

/**
 * ≈ 0.07 s of speech per character × RTF 5 is ~0.35 s/char on an idle CPU.
 * A shared CPU (the app, a browser, the agent) measured 4× slower, and a
 * timeout that fires mid-sentence is worse than a late one: allow 1 s/char
 * plus 90 s of slack, capped at 10 minutes.
 */
export function speechTimeoutMs(chars: number, rtf: number | null = null): number {
  // A quality voice on a CPU (VoxCPM2, RTF 20-26 measured) needs about
  // 0.08 s * rtf per character. The default (RTF 5) keeps the old 1 s/char;
  // a slower worker is allowed proportionally more, still capped at 10 minutes.
  const perCharMs = 1000 * (rtf !== null && Number.isFinite(rtf) && rtf > 5 ? rtf / 5 : 1);
  return Math.min(600_000, 90_000 + chars * perCharMs);
}

function json(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("body must be a JSON object");
        resolve(parsed as Record<string, unknown>);
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

/** `audio/L16;rate=48000;channels=1` → 48000; null when the type names no rate. */
export function l16SampleRate(contentType: string | null): number | null {
  const match = /^audio\/l16\b.*?\brate=(\d+)/i.exec(contentType ?? "");
  const rate = match ? Number(match[1]) : NaN;
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

/** A worker that answers a health probe slowly is busy generating, not gone. */
const BUSY_WORKER_WAIT_MS = 20_000;

/**
 * Pick a READY worker. A probe that times out on a loaded CPU used to put the
 * worker in cooldown for 15 s and hand the sentence a 503 (lost speech). A
 * worker whose last probe timed out or said busy is waited for instead: its
 * cooldown is cleared and the probe is repeated until it answers, for at most
 * BUSY_WORKER_WAIT_MS. A worker that is down or not loaded is still refused at
 * once.
 */
async function pickReadyWorker(pool: VoxcpmPool): Promise<Awaited<ReturnType<VoxcpmPool["select"]>>> {
  const first = await pool.select({ timeoutMs: 3000 });
  if (first) return first;
  const until = Date.now() + BUSY_WORKER_WAIT_MS;
  while (Date.now() < until) {
    const now = Date.now();
    const busy = pool
      .snapshot()
      .workers.filter(
        (worker) =>
          worker.last &&
          (worker.last.reason === "timeout" ||
            worker.last.reason === "busy" ||
            (worker.cooldownUntil !== null && worker.cooldownUntil > now && worker.last.available)),
      );
    if (busy.length === 0) return null;
    for (const worker of busy) pool.markSuccess(worker.id);
    await new Promise((resolve) => setTimeout(resolve, 700));
    const chosen = await pool.select({ timeoutMs: 3000 });
    if (chosen) return chosen;
  }
  return null;
}

/**
 * Relay one utterance to a READY worker of `pool` and stream its answer to
 * `res`. Shared by /api/voice/vox/speech and /api/voice/tts so both speak
 * through the same worker with the same timeout, STOP and failure rules.
 *
 * Returns "no-ready-worker" WITHOUT writing anything when no worker is READY,
 * so the caller decides what that means (a 503 here, the next engine there).
 * Every other outcome is written to `res` and returns "handled".
 *
 * The page's PCM player reads the rate from `X-Lelu-Sample-Rate` (16 kHz when
 * absent); the worker states it only inside its L16 content type, so it is
 * copied out here — otherwise 48 kHz speech would play at a third of its speed.
 */
export async function relayWorkerSpeech(options: {
  pool: VoxcpmPool;
  text: string;
  format: "wav" | "pcm";
  stream: boolean;
  res: ServerResponse;
  fetchImpl?: typeof fetch;
  extraHeaders?: Record<string, string>;
  /**
   * Stream only from a worker whose measured RTF is at most this. Above it the
   * worker produces audio slower than it plays, and a PCM stream of it plays
   * as fragments separated by silence; one whole WAV per sentence plays
   * cleanly instead. Omit to always honour `stream` (the /vox/speech route).
   */
  maxStreamRtf?: number;
  /**
   * The page buffers a stream itself and starts playing only once the rest of
   * the sentence cannot overtake it (live conversation). Then a worker slower
   * than real time still streams: she starts about one sentence-length sooner
   * than with a whole WAV, and never plays in fragments.
   */
  clientBuffers?: boolean;
  /** The page said stop. Bun's node:http does not report a page that hung up while nothing is being written. */
  stop?: AbortSignal;
}): Promise<"handled" | "no-ready-worker"> {
  const { pool, text, res } = options;
  let { format, stream } = options;
  const doFetch = options.fetchImpl ?? fetch;
  const chosen = await pickReadyWorker(pool);
  if (!chosen) return "no-ready-worker";
  const worker = pool.worker(chosen.worker);
  if (!worker) return "no-ready-worker";
  let streamingNote: string | null = null;
  if (stream && options.clientBuffers && chosen.rtf !== null && options.maxStreamRtf !== undefined && chosen.rtf > options.maxStreamRtf) {
    streamingNote = "buffered";
  } else if (stream && options.maxStreamRtf !== undefined && chosen.rtf !== null && chosen.rtf > options.maxStreamRtf) {
    // Not faked either way: the worker is asked for the whole sentence and
    // the page is told why it is not streamed.
    stream = false;
    format = "wav";
    streamingNote = "off:slower-than-realtime";
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("timeout")), speechTimeoutMs(text.length, chosen.rtf));
  // STOP: the page closes the request; the worker stops with it.
  res.on("close", () => {
    if (!res.writableFinished) controller.abort(new Error("client closed"));
  });
  const stopped = () => controller.abort(new Error("client closed"));
  if (options.stop?.aborted) stopped();
  else options.stop?.addEventListener("abort", stopped, { once: true });

  /* The worker keeps a small bounded queue and answers 503 "queue is full"
   * when it is full (VOXCPM_MAX_QUEUE). A live conversation asks for several
   * sentences at once; that busy answer is not a failure, so wait a little
   * and ask again instead of handing the sentence a 503 and losing it. */
  let upstream: Response;
  let busy = false;
  let busyUntil = 0;
  for (;;) {
    busy = false;
    try {
      upstream = await doFetch(`${worker.url}/v1/audio/speech`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...workerHeaders(worker) },
        body: JSON.stringify({ input: text, response_format: format, stream }),
        signal: controller.signal,
      });
    } catch (error) {
      clearTimeout(timer);
      if (controller.signal.aborted && String(controller.signal.reason).includes("client closed")) {
        if (!res.headersSent) json(res, 499, { ok: false, reason: "stopped" });
        return "handled";
      }
      pool.markFailure(worker.id);
      const timedOut = String(controller.signal.reason ?? "").includes("timeout");
      if (!res.headersSent) json(res, timedOut ? 504 : 502, { ok: false, reason: timedOut ? "timeout" : "unreachable", error: (error as Error).message });
      return "handled";
    }
    if (upstream.status === 503 && upstream.body) {
      const detail = await upstream.clone().text().catch(() => "");
      // The worker's queue is full, or its llama.cpp child was still letting go
      // of a cancelled generation and answered 503 for a moment.
      if (/queue is full|busy:|llama\.cpp answered 50\d/i.test(detail)) {
        busy = true;
        busyUntil ||= Date.now() + BUSY_WORKER_WAIT_MS;
        if (Date.now() < busyUntil && !controller.signal.aborted) {
          await new Promise((resolve) => setTimeout(resolve, 500));
          continue;
        }
      }
    }
    break;
  }

  if (!upstream.ok || !upstream.body) {
    clearTimeout(timer);
    if (upstream.status >= 500 && !busy) pool.markFailure(worker.id);
    const detail = await upstream.text().catch(() => "");
    res.statusCode = upstream.status;
    res.setHeader("Content-Type", upstream.headers.get("content-type") ?? "application/json");
    res.end(detail);
    return "handled";
  }

  pool.markSuccess(worker.id);
  res.statusCode = 200;
  for (const [name, value] of upstream.headers) {
    if (name === "content-type" || name.startsWith("x-lelu-")) res.setHeader(name, value);
  }
  const rate = l16SampleRate(upstream.headers.get("content-type"));
  if (rate && !upstream.headers.has("x-lelu-sample-rate")) res.setHeader("X-Lelu-Sample-Rate", String(rate));
  for (const [name, value] of Object.entries(options.extraHeaders ?? {})) res.setHeader(name, value);
  if (streamingNote) res.setHeader("X-Lelu-Streaming", streamingNote);
  // The worker's measured pace, for a page that decides when to start playing.
  if (chosen.rtf !== null) res.setHeader("X-Lelu-Worker-Rtf", String(chosen.rtf));
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Lelu-Worker", worker.id);
  try {
    const reader = upstream.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!res.write(value)) await new Promise((resolve) => res.once("drain", resolve));
    }
    res.end();
  } catch (error) {
    // Client closed (STOP): nothing more to send. Worker died or timed out
    // mid-stream: DESTROY the response, so the caller sees a failed
    // transfer instead of a short "successful" one (an empty 200 looked
    // like speech that said nothing).
    if (!res.writableEnded) res.destroy(error as Error);
    if (!String(controller.signal.reason ?? "").includes("client closed")) pool.markFailure(worker.id);
  } finally {
    clearTimeout(timer);
  }
  return "handled";
}

export function createVoxApi(options: { readEnv?: ReadEnv; fetchImpl?: typeof fetch } = {}) {
  const read: ReadEnv = options.readEnv ?? ((name) => process.env[name]);
  const doFetch = options.fetchImpl ?? fetch;
  const pool = new VoxcpmPool(parseVoxcpmWorkers(read), { cooldownMs: 15_000 });

  async function health(): Promise<{ status: number; body: unknown }> {
    if (pool.list().length === 0) return { status: 200, body: { configured: false, available: false } };
    const chosen = await pool.select({ timeoutMs: 3000 });
    return { status: 200, body: { configured: true, available: Boolean(chosen), chosen, snapshot: pool.snapshot() } };
  }

  async function speech(req: IncomingMessage, res: ServerResponse): Promise<void> {
    let body: Record<string, unknown>;
    try {
      body = await readJson(req);
    } catch (error) {
      json(res, 400, { ok: false, error: (error as Error).message });
      return;
    }
    const text = String(body.input ?? body.text ?? "").replace(/\s+/g, " ").trim();
    if (!text) return json(res, 400, { ok: false, error: "`input` is empty" });
    if (text.length > MAX_CHARS) return json(res, 413, { ok: false, error: `input exceeds ${MAX_CHARS} characters` });
    const stream = body.stream === true;
    const format = stream ? "pcm" : String(body.response_format ?? "wav").toLowerCase();
    if (format !== "wav" && format !== "pcm") return json(res, 400, { ok: false, error: "response_format must be wav or pcm" });

    if (pool.list().length === 0) return json(res, 503, { ok: false, reason: "not-configured", error: "no VoxCPM2 worker is configured (VOXCPM_BASE_URL or VOXCPM_WORKERS)" });
    const outcome = await relayWorkerSpeech({ pool, text, format, stream, res, fetchImpl: doFetch });
    if (outcome === "no-ready-worker") json(res, 503, { ok: false, reason: "no-ready-worker", error: "no VoxCPM2 worker is READY", snapshot: pool.snapshot() });
  }

  return {
    pool,
    attach(middlewares: { use: (path: string, handler: Handler) => void }) {
      middlewares.use("/api/voice/vox/health", (req, res, next) => {
        if (req.method !== "GET") return next();
        health()
          .then(({ status, body }) => json(res, status, body))
          .catch((error: Error) => json(res, 500, { ok: false, error: error.message }));
      });
      middlewares.use("/api/voice/vox/speech", (req, res, next) => {
        if (req.method !== "POST") return next();
        speech(req, res).catch((error: Error) => {
          if (!res.headersSent) json(res, 500, { ok: false, error: error.message });
          else res.end();
        });
      });
    },
  };
}

export function voxApiPlugin(readEnv?: ReadEnv) {
  const api = createVoxApi({ readEnv });
  return {
    name: "vox-api",
    configureServer(server: { middlewares: { use: (path: string, handler: Handler) => void } }) {
      api.attach(server.middlewares);
    },
    configurePreviewServer(server: { middlewares: { use: (path: string, handler: Handler) => void } }) {
      api.attach(server.middlewares);
    },
  };
}
