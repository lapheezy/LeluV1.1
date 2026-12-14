/**
 * ==========================================================
 * THREE.WS FORGE — image to GLB
 *
 * A small, exact client for https://three.ws/api/forge. It
 * takes up to six views of one object, asks for the standard
 * tier, polls the job, and hands back the GLB bytes plus the
 * record the service returns: path, tier, backend, wall time.
 *
 * The key comes from THREE_API_KEY and from nowhere else. It
 * is never written to a file, never logged, and never put in a
 * URL. Missing key means a named error and a stop — there is no
 * local fallback here, because a CPU model is not this service.
 * ==========================================================
 */

export const THREE_WS_BASE = "https://three.ws";

/** The only tier the mission allows: the free standard lane. */
export type ThreeWsTier = "standard";

export interface ThreeWsInput {
  /** 1 to 6 views of one object, in the order the service expects. */
  imageUrls: string[];
  tier?: ThreeWsTier;
  /** Poll spacing, ms. */
  intervalMs?: number;
  /** Total budget for submit + poll + download, ms. */
  timeoutMs?: number;
}

export type ThreeWsErrorCode =
  | "missing_key"
  | "bad_request"
  | "sign_in_required"
  | "invalid_key"
  | "rate_limited"
  | "provider_unavailable"
  | "backend_unconfigured"
  | "content_refused"
  | "timeout"
  | "failed"
  | "unknown";

export class ThreeWsForgeError extends Error {
  readonly code: ThreeWsErrorCode;
  readonly status: number | null;
  readonly retryAfterSeconds: number | null;
  readonly body: unknown;

  constructor(code: ThreeWsErrorCode, message: string, options: { status?: number | null; retryAfterSeconds?: number | null; body?: unknown } = {}) {
    super(message);
    this.name = "ThreeWsForgeError";
    this.code = code;
    this.status = options.status ?? null;
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
    this.body = options.body ?? null;
  }
}

/** What every completed job records, whether it came inline or from a poll. */
export interface ThreeWsResult {
  jobId: string | null;
  /** Path the service says produced the model (inline `done` or the poll body). */
  path: string;
  tier: string;
  backend: string;
  glbUrl: string;
  /** Submit -> GLB bytes in hand. */
  wallMs: number;
  inline: boolean;
  bytes: Uint8Array;
}

/** Read the key. Never accept it from anywhere else. */
export function readKey(env: Record<string, string | undefined> = process.env): string {
  const key = (env.THREE_API_KEY ?? "").trim();
  if (!key) {
    throw new ThreeWsForgeError(
      "missing_key",
      "THREE_API_KEY is not set. Set it in the environment (Settings -> Project settings -> Secrets); this client has no local fallback and will not call a CPU model in its place.",
    );
  }
  return key;
}

/** Strip the key from anything that could be printed. */
export function redact<T>(value: T, key: string): T {
  if (!key) return value;
  const text = JSON.stringify(value);
  return JSON.parse(text.split(key).join("[redacted]")) as T;
}

/** The exact request this client sends, key excluded. */
export function describeRequest(input: { imageUrls: string[]; tier?: ThreeWsTier }) {
  const tier = input.tier ?? "standard";
  return {
    method: "POST",
    url: `${THREE_WS_BASE}/api/forge`,
    headers: {
      Authorization: "Bearer $THREE_API_KEY",
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: { image_urls: input.imageUrls, tier },
  };
}

function classify(status: number, body: unknown): ThreeWsForgeError {
  const text = JSON.stringify(body ?? {}).toLowerCase();
  const message =
    (body && typeof body === "object" && ((body as Record<string, unknown>).error ?? (body as Record<string, unknown>).message ?? (body as Record<string, unknown>).detail)) ||
    `HTTP ${status}`;
  const pick = (code: ThreeWsErrorCode) => new ThreeWsForgeError(code, String(message), { status, body });

  if (status === 401 && text.includes("sign_in_required")) return pick("sign_in_required");
  if (status === 401 && text.includes("invalid_key")) return pick("invalid_key");
  if (status === 401) return pick("sign_in_required");
  if (status === 429) return pick("rate_limited");
  if (status === 422 && text.includes("content_refused")) return pick("content_refused");
  if (status === 503 && text.includes("backend_unconfigured")) return pick("backend_unconfigured");
  if (status === 503) return pick("provider_unavailable");
  if (status >= 400 && status < 500) return pick("bad_request");
  return pick("unknown");
}

function retryAfter(res: Response): number | null {
  const raw = res.headers.get("retry-after");
  if (!raw) return null;
  const n = Number(raw);
  if (Number.isFinite(n)) return n;
  const at = Date.parse(raw);
  return Number.isFinite(at) ? Math.max(0, Math.round((at - Date.now()) / 1000)) : null;
}

interface ForgePayload {
  job_id?: string | null;
  status?: string;
  path?: string;
  tier?: string;
  backend?: string;
  glb_url?: string;
  error?: string;
  message?: string;
  detail?: string;
}

async function readJson(res: Response): Promise<ForgePayload> {
  return (await res.json().catch(() => ({}))) as ForgePayload;
}

export const ThreeWsForge = {
  /** POST /api/forge. Returns the raw payload; `run` turns it into a result. */
  async submit(input: { imageUrls: string[]; tier?: ThreeWsTier }, key = readKey()): Promise<ForgePayload & { httpStatus: number }> {
    if (!input.imageUrls.length || input.imageUrls.length > 6) {
      throw new ThreeWsForgeError("bad_request", "image_urls takes 1 to 6 views of one object.");
    }
    const tier = input.tier ?? "standard";
    const res = await fetch(`${THREE_WS_BASE}/api/forge`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ image_urls: input.imageUrls, tier }),
    });
    const payload = await readJson(res);
    if (!res.ok) throw classify(res.status, payload);
    return { ...payload, httpStatus: res.status };
  },

  /** GET /api/forge?job=<id> until done or failed. */
  async poll(jobId: string, options: { key?: string; intervalMs?: number; timeoutMs?: number } = {}): Promise<ForgePayload> {
    const key = options.key ?? readKey();
    const deadline = Date.now() + (options.timeoutMs ?? 10 * 60_000);
    const interval = options.intervalMs ?? 3_000;
    for (;;) {
      const res = await fetch(`${THREE_WS_BASE}/api/forge?job=${encodeURIComponent(jobId)}`, {
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      });
      const payload = await readJson(res);
      if (res.status === 429) {
        const wait = retryAfter(res);
        throw new ThreeWsForgeError("rate_limited", "Rate limited while polling.", {
          status: 429,
          retryAfterSeconds: wait,
          body: payload,
        });
      }
      if (!res.ok) throw classify(res.status, payload);
      const status = String(payload.status ?? "").toLowerCase();
      if (status === "done" || status === "succeeded") return payload;
      if (status === "failed" || status === "error") {
        throw new ThreeWsForgeError("failed", payload.error ?? payload.message ?? "The job failed.", { status: res.status, body: payload });
      }
      if (Date.now() > deadline) {
        throw new ThreeWsForgeError("timeout", `Job ${jobId} is still ${status || "pending"} after the wait budget.`, { status: res.status, body: payload });
      }
      await new Promise((resolve) => setTimeout(resolve, interval));
    }
  },

  /** Download the GLB. The URL is used as returned; the key is not appended. */
  async download(url: string): Promise<Uint8Array> {
    const res = await fetch(url);
    if (!res.ok) {
      throw new ThreeWsForgeError("failed", `GLB download failed (HTTP ${res.status}).`, { status: res.status });
    }
    return new Uint8Array(await res.arrayBuffer());
  },

  /**
   * Submit, follow, download. One shape for both answer styles: an inline
   * `done` with a `glb_url` and a null `job_id` takes the same record as a
   * polled job, only `inline` is true.
   */
  async run(input: ThreeWsInput, key = readKey()): Promise<ThreeWsResult> {
    const t0 = Date.now();
    const payload = await ThreeWsForge.submit({ imageUrls: input.imageUrls, tier: input.tier }, key);
    const inline = String(payload.status ?? "").toLowerCase() === "done" && Boolean(payload.glb_url);
    let done: ForgePayload = payload;
    if (!inline) {
      if (String(payload.status ?? "").toLowerCase() === "failed") {
        throw new ThreeWsForgeError("failed", payload.error ?? payload.message ?? "The job failed at submit.", { status: payload.httpStatus, body: payload });
      }
      if (!payload.job_id) {
        throw new ThreeWsForgeError("unknown", "The submit answer named neither a finished model nor a job id.", { body: payload });
      }
      done = await ThreeWsForge.poll(payload.job_id, { key, intervalMs: input.intervalMs, timeoutMs: input.timeoutMs });
    }
    if (!done.glb_url) {
      throw new ThreeWsForgeError("failed", "The job says done but carries no glb_url.", { body: done });
    }
    const bytes = await ThreeWsForge.download(done.glb_url);
    return {
      jobId: done.job_id ?? payload.job_id ?? null,
      path: String(done.path ?? payload.path ?? "unspecified"),
      tier: String(done.tier ?? payload.tier ?? input.tier ?? "standard"),
      backend: String(done.backend ?? payload.backend ?? "unspecified"),
      glbUrl: done.glb_url,
      wallMs: Date.now() - t0,
      inline,
      bytes,
    };
  },
};

export default ThreeWsForge;
