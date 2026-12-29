/**
 * ==========================================================
 * LÉLU — MODEL BROKER (server-side middleware)
 *
 * The browser cannot call a chat provider directly. Two
 * reasons, and only one of them is this container's:
 *
 *   1. providers do not serve CORS to arbitrary origins, and
 *      a sandboxed runtime may not have outbound egress at
 *      all — which is exactly why real-model cognition was
 *      NOT VERIFIED in the browser;
 *   2. calling one directly means shipping the API key into
 *      the page, where anyone with devtools can read it.
 *
 * This repository already answered both, for one provider:
 * /api/ai proxies GitHub Models with the token held
 * server-side "so the GITHUB_TOKEN never reaches the browser
 * bundle". Anthropic and the rest were the exception, not the
 * rule. This generalises the rule.
 *
 * It is NOT a second AI client. It has no idea what a
 * conversation, a tool call or a fallback is: it forwards one
 * HTTP request to one upstream and returns the answer
 * verbatim. Every decision about which provider to use, in
 * what order, with what payload, still belongs to the
 * existing AIRouter / AIProviderRegistry / ProviderResolver
 * chain, which is unchanged.
 *
 * Endpoints:
 *   POST /api/model/<provider>/<upstream path>
 *   GET  /api/model/status  → { <provider>: boolean }
 *
 * Safety model:
 *   - credentials are read from server env and NEVER returned
 *   - the client's own auth headers are dropped, not trusted
 *   - only the providers listed here can be reached
 *   - status reports whether a key exists, never what it is
 * ==========================================================
 */

import { spendPolicy, spendRefusal } from "./spendPolicy.ts";
import { endpoint, type EndpointId } from "../src/core/Endpoints.ts";
import {
  credentialNames,
  resolveProviderCredentials,
  type CredentialProviderId,
} from "../src/core/model/ProviderCredentials.ts";

export type EnvReader = (name: string) => string | undefined;

/** How one provider is authenticated upstream. */
interface BrokeredProvider {
  /** The endpoint id whose base URL requests are forwarded to. */
  endpointId: EndpointId;
  /**
   * Environment names carrying the credential, in order of preference.
   * Always credentialNames(id) from src/core/model/ProviderCredentials.ts —
   * the one contract every resolver in LÉLU shares.
   */
  keyNames: string[];
  /** Build the auth headers from the resolved credential. */
  authHeaders: (key: string) => Record<string, string>;
  /**
   * Request headers the browser MAY set, each with the pattern its value
   * must match. Everything else the page sends is dropped.
   */
  passHeaders?: Record<string, RegExp>;
}

/**
 * The providers a browser may reach through the broker.
 *
 * An allowlist rather than a pass-through: a broker that forwards to
 * any URL a page names is an open proxy, and this one runs with
 * credentials attached.
 */
export const BROKERED: Record<string, BrokeredProvider> = {
  anthropic: {
    endpointId: "anthropic",
    keyNames: credentialNames("anthropic"),
    authHeaders: (key) => ({ "x-api-key": key, "anthropic-version": "2023-06-01" }),
    // Beta opt-ins (e.g. the server-side refusal fallback) are a property of
    // the request, not of the credential, so the page chooses them — but
    // only as comma-separated beta names, never as arbitrary header text.
    passHeaders: { "anthropic-beta": /^[a-z0-9-]+(?:\s*,\s*[a-z0-9-]+)*$/ },
  },
  groq: {
    endpointId: "groq",
    keyNames: credentialNames("groq"),
    authHeaders: (key) => ({ Authorization: `Bearer ${key}` }),
  },
  openrouter: {
    endpointId: "openrouter",
    keyNames: credentialNames("openrouter"),
    authHeaders: (key) => ({ Authorization: `Bearer ${key}` }),
  },
  cerebras: {
    endpointId: "cerebras",
    keyNames: credentialNames("cerebras"),
    authHeaders: (key) => ({ Authorization: `Bearer ${key}` }),
  },
  mistral: {
    endpointId: "mistral",
    keyNames: credentialNames("mistral"),
    authHeaders: (key) => ({ Authorization: `Bearer ${key}` }),
  },
  fireworks: {
    endpointId: "fireworks",
    keyNames: credentialNames("fireworks"),
    authHeaders: (key) => ({ Authorization: `Bearer ${key}` }),
  },
  // Gemini and GitHub Models are remote providers in the same registry and
  // fallback chain as the six above. Leaving them out meant two providers
  // still needed a real key in the browser, which is the whole exposure this
  // broker exists to remove — so they are brokered here rather than through
  // anything new.
  gemini: {
    endpointId: "gemini",
    keyNames: credentialNames("gemini"),
    authHeaders: (key) => ({ "x-goog-api-key": key }),
  },
  githubModels: {
    endpointId: "githubModels",
    keyNames: credentialNames("githubModels"),
    authHeaders: (key) => ({ Authorization: `Bearer ${key}` }),
  },
};

export type BrokeredProviderId = keyof typeof BROKERED;

/** The path a browser posts to for a given provider and upstream path. */
export function brokerPath(provider: string, path = ""): string {
  const tail = path.replace(/^\/+/, "");
  return tail ? `/api/model/${provider}/${tail}` : `/api/model/${provider}`;
}

export interface ConnectLikeRes {
  statusCode?: number;
  /** Present on a real Node response; "close" fires when the client goes away. */
  on?: (event: "close", fn: () => void) => void;
  writableFinished?: boolean;
  setHeader: (name: string, value: string) => void;
  end: (body?: string) => void;
  /** Present on a real Node response; used to forward a stream chunk by chunk. */
  write?: (chunk: string | Uint8Array) => boolean;
  flushHeaders?: () => void;
  /** Set once the status line and headers have gone out. */
  headersSent?: boolean;
}

export interface ConnectLikeReq {
  method?: string;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
  on?: (event: "data" | "end" | "error", fn: (chunk?: unknown) => void) => void;
  socket?: { remoteAddress?: string };
}

type Handler = (req: ConnectLikeReq, res: ConnectLikeRes, next: () => void) => void;

interface MiddlewareHost {
  use: (path: string, handler: Handler) => void;
}

function sendJson(res: ConnectLikeRes, payload: unknown, status = 200): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

/**
 * The request body, as bytes.
 *
 * Deliberately NOT decoded to a string: voice posts multipart audio through
 * this same broker, and a utf8 round trip corrupts the audio part while
 * leaving the envelope readable — which fails upstream with a parse error that
 * looks like anything but an encoding bug.
 */
export function readBody(req: ConnectLikeReq): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    if (!req.on) return resolve(Buffer.alloc(0));
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk) => {
      const buffer = Buffer.from(chunk as Buffer);
      total += buffer.length;
      if (total > MAX_BODY_BYTES) {
        // A broker that will forward a body of any size, with a credential
        // attached, is a way to spend someone else's quota from a page.
        reject(new Error("Request body too large."));
        return;
      }
      chunks.push(buffer);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", (error) => reject(error));
  });
}

/**
 * Upper bound on a forwarded body. Chat payloads are kilobytes; the ceiling
 * is set by audio — Whisper accepts uploads up to 25 MB, and transcription
 * shares this broker.
 */
const MAX_BODY_BYTES = 26_214_400;

/** How long to wait on an upstream before giving up. */
const UPSTREAM_TIMEOUT_MS = 120_000;

function headerValue(req: ConnectLikeReq, name: string): string {
  const raw = req.headers?.[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" ? value : "";
}

/**
 * Is this request driven by a page from somewhere else?
 *
 * The broker attaches the server's credential to whatever it forwards, so a
 * third-party page must not be able to drive it. Browsers always send Origin
 * on a cross-origin POST; a request with no Origin and no Referer is a
 * same-process or CLI caller and is allowed through, matching the behaviour
 * the dedicated relay had before this became the single mechanism.
 *
 * Three facts are accepted as "this is the app's own page", in this order:
 *
 *   1. `Sec-Fetch-Site: same-origin`. A browser sets this header itself and
 *      page script cannot forge it (it is a forbidden header name), so it is
 *      the browser's own statement that the request came from the page's
 *      origin. MEASURED (Mission 44.2): behind the hosted preview proxy the
 *      server receives `Host: 127.0.0.1:3001` while the page's origin is the
 *      public preview host, so the host comparison below refused EVERY chat
 *      turn with 403 — each provider rung failed and LÉLU answered "all AI
 *      providers are unreachable or unconfigured" while the same credentials
 *      completed real requests from curl. That is the exact shape this header
 *      exists to disambiguate. `plugins/browseApi.ts` (fromOwnPage) already
 *      reads it for the same reason.
 *   2. The explicit allowlist (`LELU_BROKER_ALLOWED_ORIGINS`), for a deployment
 *      where the browser cannot report Sec-Fetch-Site — a tunnel, an embedded
 *      webview, an older client.
 *   3. Host equality, including X-Forwarded-Host: a reverse proxy terminates
 *      TLS and forwards with its own Host, so the host the browser actually
 *      addressed is the forwarded one.
 *
 * A genuinely cross-site page still fails all three and is refused.
 */
export function crossOrigin(req: ConnectLikeReq, allowedOrigins: readonly string[] = []): boolean {
  const origin = headerValue(req, "origin");
  const referer = headerValue(req, "referer");
  const host = headerValue(req, "host");
  if (!origin && !referer) return false;

  // 1. The browser's own account of the request (cannot be forged by a page).
  if (headerValue(req, "sec-fetch-site").trim().toLowerCase() === "same-origin") return false;

  // 2. An operator-declared origin for this deployment.
  const normalize = (value: string): string => value.trim().replace(/\/$/, "");
  if (origin && allowedOrigins.some((allowed) => normalize(allowed) === normalize(origin))) {
    return false;
  }

  // 3. Host equality, with the proxy's forwarded host included.
  const forwarded = headerValue(req, "x-forwarded-host").split(",")[0]?.trim() ?? "";
  const hosts = new Set([host, forwarded].filter(Boolean));
  if (hosts.size === 0) return false;
  for (const candidate of [origin, referer]) {
    if (!candidate) continue;
    try {
      if (!hosts.has(new URL(candidate).host)) return true;
    } catch {
      return true;
    }
  }
  return false;
}

/**
 * Reject a path that tries to leave the provider's own API surface.
 *
 * The upstream target is built by concatenation, so `..` segments or an
 * absolute/scheme-relative path would aim the credential at a host the
 * allowlist never approved — which is the open-proxy failure the allowlist
 * exists to prevent.
 */
function safeUpstreamPath(path: string): boolean {
  if (!path) return true;
  if (!path.startsWith("/")) return false;
  if (path.startsWith("//")) return false;
  if (path.includes("..")) return false;
  if (/[\r\n]/.test(path)) return false;
  try {
    if (/^[a-z][a-z0-9+.-]*:/i.test(decodeURIComponent(path))) return false;
    if (decodeURIComponent(path).includes("..")) return false;
  } catch {
    return false;
  }
  return true;
}

/**
 * The caller's own Content-Type, when it has one.
 *
 * JSON is the default because that is what every chat request sends. But a
 * multipart body carries its boundary in this header, so replacing it with
 * application/json makes the parts unreadable upstream — that single
 * substitution was why audio needed a second relay of its own.
 */
function forwardedContentType(req: ConnectLikeReq): string {
  const raw = req.headers?.["content-type"];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" && value.length > 0 ? value : "application/json";
}

/**
 * Warn when a model credential is stored under a `VITE_` name.
 *
 * Vite inlines every `VITE_` variable for the DEV server, so such a key is
 * readable by anyone who can reach it even though the broker reads it
 * server-side and the production bundle stays clean. The only complete fix is
 * the rename, so this makes it impossible to miss. Names only — never a
 * value, never a length.
 */
function warnAboutPrefixedCredentials(readEnv: EnvReader): void {
  const exposed = new Set<string>();
  for (const provider of Object.values(BROKERED)) {
    for (const name of provider.keyNames) {
      if (!name.startsWith("VITE_")) continue;
      const value = readEnv(name);
      if (typeof value === "string" && value.trim().length > 0) exposed.add(name);
    }
  }
  if (exposed.size === 0) return;
  console.warn(
    `[LÉLU] ${exposed.size} model credential(s) are stored under a VITE_ prefix: ` +
      `${[...exposed].sort().join(", ")}.\n` +
      "        These still work — the broker reads them server-side — but Vite's DEV\n" +
      "        server exposes every VITE_ variable to the browser, so they are\n" +
      "        readable by anyone who can reach it. Rename them to their unprefixed\n" +
      "        server-side names (see ENV_VARS.md) and rotate the old values.",
  );
}

/** The headers from `provider.passHeaders` the request carries with a valid value. */
function passedHeaders(req: ConnectLikeReq, provider: BrokeredProvider): Record<string, string> {
  const passed: Record<string, string> = {};
  for (const [name, pattern] of Object.entries(provider.passHeaders ?? {})) {
    const value = headerValue(req, name).trim();
    if (value && value.length <= 256 && pattern.test(value)) passed[name] = value;
  }
  return passed;
}

/**
 * Per-client request budget for the credentialed routes.
 *
 * The broker spends the operator's quota on behalf of whoever reaches it.
 * The origin check stops other WEBSITES driving it from a visitor's
 * browser, but any non-browser client on the network can send a matching
 * Origin header, so this bounds what one address can spend: a fixed
 * window of LELU_BROKER_RATE_PER_MIN requests per minute (default 120;
 * 0 disables). It is a ceiling on abuse, not an authentication scheme.
 */
export function createRateLimiter(perMinute: number, now: () => number = Date.now) {
  const windows = new Map<string, { start: number; count: number }>();
  return {
    /** Seconds to wait, or 0 when the request may proceed. */
    take(client: string): number {
      if (perMinute <= 0) return 0;
      const time = now();
      let window = windows.get(client);
      if (!window || time - window.start >= 60_000) {
        // Bound memory: forget windows that have expired.
        if (windows.size > 10_000) {
          for (const [key, entry] of windows) {
            if (time - entry.start >= 60_000) windows.delete(key);
          }
        }
        window = { start: time, count: 0 };
        windows.set(client, window);
      }
      if (window.count >= perMinute) {
        return Math.max(1, Math.ceil((window.start + 60_000 - time) / 1000));
      }
      window.count += 1;
      return 0;
    },
  };
}

function rateLimitFromEnv(readEnv: EnvReader): number {
  const raw = readEnv("LELU_BROKER_RATE_PER_MIN");
  if (raw === undefined || raw.trim() === "") return 120;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 120;
}

/**
 * Providers whose credential the upstream has actually REJECTED.
 *
 * `/api/model/status` used to answer "is a key string present", which is a
 * different question from "can this provider be reached". Three of the four
 * configured keys in a real deployment were revoked, so status reported them
 * usable, the fallback chain tried all three on every single turn, collected
 * three 401s, and only then reached the one provider that worked. From the
 * outside that reads as LÉLU not responding.
 *
 * So a 401/403 seen through the broker is remembered, and status reports that
 * provider unusable until a later request succeeds. No extra upstream calls:
 * this learns from the traffic already flowing. It self-heals the moment a
 * rotated key authenticates, and it holds no key material — only an id and a
 * boolean.
 */
const unauthorized = new Set<string>();

/** HTTP statuses that mean "this credential is not accepted", not "try again". */
function isAuthFailure(status: number): boolean {
  return status === 401 || status === 403;
}

/**
 * The Anthropic opt-in, enforced HERE as well as in the page.
 *
 * ProviderPolicy (src/core/model) turns Anthropic off by default, but only
 * the page's AnthropicProvider consulted it: the broker still attached the
 * server's Anthropic key to any same-origin request. A script, an old
 * client or a future caller could therefore spend Anthropic credit with the
 * policy "off". Premium escalation is manual: without
 * LELU_ENABLE_ANTHROPIC=true on the SERVER, the broker refuses.
 */
const POLICY_TRUE = new Set(["1", "true", "yes", "on"]);
function brokerAllows(providerId: string, readEnv: EnvReader): boolean {
  if (providerId !== "anthropic") return true;
  const raw = readEnv("LELU_ENABLE_ANTHROPIC");
  return raw !== undefined && POLICY_TRUE.has(raw.trim().toLowerCase());
}

/**
 * WHAT WAS SENT, AS SIZES.
 *
 * The refusal that matters is about volume: a provider meters prompt and
 * reserved output together, and LÉLU's full turn carries a system prompt, a
 * tool schema set and history. Those three numbers are what make a refusal
 * diagnosable, and none of them requires storing the text.
 */
interface SentShape {
  model?: string;
  promptChars: number;
  toolChars: number;
  systemChars: number;
  messages: number;
  /** How many `role: "tool"` results this request carried back to the model.
   *  That number is the server's own evidence a tool really ran, without
   *  reading any prompt text. */
  toolResults: number;
  maxTokens?: number;
  stream?: boolean;
}

function shapeOf(body?: Buffer): SentShape {
  const shape: SentShape = { promptChars: 0, toolChars: 0, systemChars: 0, messages: 0, toolResults: 0 };
  if (!body || body.length === 0) return shape;
  try {
    const parsed = JSON.parse(body.toString("utf8")) as Record<string, unknown>;
    if (typeof parsed.model === "string") shape.model = parsed.model;
    const messages = Array.isArray(parsed.messages)
      ? parsed.messages
      : Array.isArray(parsed.contents)
        ? parsed.contents
        : [];
    shape.messages = messages.length;
    shape.toolResults = (messages as Array<{ role?: string }>).filter((message) => message.role === "tool").length;
    shape.promptChars = JSON.stringify(messages).length;
    shape.toolChars = parsed.tools ? JSON.stringify(parsed.tools).length : 0;
    const first = messages[0] as { role?: string } | undefined;
    if (first && (first.role === "system" || first.role === "user") && messages.length > 1) {
      shape.systemChars = JSON.stringify(first).length;
    }
    const max = parsed.max_tokens ?? parsed.max_completion_tokens ?? parsed.maxOutputTokens;
    if (typeof max === "number") shape.maxTokens = max;
    shape.stream = parsed.stream === true;
  } catch {
    // Not JSON (multipart audio shares this broker): the byte count is still
    // the honest answer, and it is reported from requestBytes.
  }
  return shape;
}

/** Rough token count for sizing decisions. Four characters per token, which
 *  is close enough for an English prompt and errs high on a tool schema. */
const charsToTokens = (chars: number): number => Math.ceil(chars / 4);

function sizingOf(body?: Buffer) {
  const shape = shapeOf(body);
  return {
    ...shape,
    promptTokens: charsToTokens(shape.promptChars),
    toolTokens: charsToTokens(shape.toolChars),
  };
}

/** Is per-turn tracing on? Failures are recorded either way. */
function traceTurns(readEnv: EnvReader): boolean {
  const raw = readEnv("LELU_BROKER_TRACE");
  return raw !== undefined && POLICY_TRUE.has(raw.trim().toLowerCase());
}

/**
 * Remove anything that could carry a credential out of a provider message.
 *
 * Provider errors quote the request; a quoted request can quote a header. The
 * log is for diagnosis, so it keeps the shape of the message and drops the
 * parts that look like secrets.
 */
function redact(text: string): string {
  return text
    .replace(/\b(sk|gsk|hf|pk|rk)[-_][A-Za-z0-9_-]{8,}/gi, "[redacted]")
    .replace(/Bearer\s+[^\s"']+/gi, "Bearer [redacted]")
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, "[redacted]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

/**
 * The provider's own refusal, in the provider's own words.
 *
 * Groq says `error.code`; OpenRouter nests `error.metadata`; Anthropic uses
 * `error.type`. The differences are exactly what a sizing fix has to respond
 * to, so the code is kept verbatim and the message is shortened, not rewritten.
 */
function describeUpstreamError(body: string, status: number): string {
  if (!body) return `HTTP ${status} with an empty body`;
  try {
    const parsed = JSON.parse(body) as {
      error?: { message?: unknown; code?: unknown; type?: unknown; metadata?: unknown } | string;
      message?: unknown;
    };
    const error = typeof parsed.error === "object" && parsed.error ? parsed.error : undefined;
    if (!error) {
      const direct = typeof parsed.message === "string" ? parsed.message : body;
      return redact(direct);
    }
    const parts: string[] = [];
    if (typeof error.type === "string") parts.push(`type=${error.type}`);
    if (typeof error.code === "string" || typeof error.code === "number") parts.push(`code=${String(error.code)}`);
    const message = typeof error.message === "string" ? error.message : typeof parsed.message === "string" ? parsed.message : "";
    if (message) parts.push(message);
    if (error.metadata !== undefined) {
      // OpenRouter puts the binding limit here (e.g. per-day free-model usage).
      parts.push(`metadata=${redact(JSON.stringify(error.metadata)).slice(0, 120)}`);
    }
    return redact(parts.join(" | ")) || `HTTP ${status}`;
  } catch {
    return redact(body) || `HTTP ${status}`;
  }
}

interface TurnTrace {
  provider: string;
  model?: string;
  status: number;
  requestBytes: number;
  promptChars: number;
  toolChars: number;
  systemChars: number;
  messages: number;
  toolResults: number;
  maxTokens?: number;
  stream?: boolean;
  promptTokens: number;
  toolTokens: number;
  error: string;
}

/** One line, greppable, with no prompt text and no credential. */
function logTurn(trace: TurnTrace): void {
  const head =
    `provider=${trace.provider} model=${trace.model ?? "?"} status=${trace.status} ` +
    `bytes=${trace.requestBytes} messages=${trace.messages} toolResults=${trace.toolResults ?? 0} ` +
    `prompt≈${trace.promptTokens}tok tools≈${trace.toolTokens}tok system=${charsToTokens(trace.systemChars)}tok ` +
    `max_tokens=${trace.maxTokens ?? "-"} stream=${trace.stream ? 1 : 0}`;
  if (trace.status >= 200 && trace.status < 300) {
    console.log(`[model broker] ${head}`);
    return;
  }
  console.warn(`[model broker] REFUSED ${head} error="${trace.error}"`);
}

/**
 * OpenRouter's default when no model is configured: a $0 ":free" model that
 * makes tool calls (verified 2026-11-14: correct world_object call, cost 0).
 * Must match src/core/Environment.ts.
 */
export const DEFAULT_FREE_OPENROUTER_MODEL = "nvidia/nemotron-3-ultra-550b-a55b:free";

export function createModelApi(readEnv: EnvReader) {
  warnAboutPrefixedCredentials(readEnv);
  const limiter = createRateLimiter(rateLimitFromEnv(readEnv));
  /** Origins this deployment's page is allowed to be served from, beyond the ones the browser reports itself. */
  const allowedOrigins = (readEnv("LELU_BROKER_ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  /**
   * WHAT THE SERVER HAS ACTUALLY SEEN, per provider.
   *
   * Configuration is not capability. A key string can exist while every
   * request is refused, and reporting that as available sends each turn
   * through a provider that cannot answer. This records the last real
   * upstream outcome so /status can say what is KNOWN rather than what is
   * merely configured. It costs no provider quota: it is filled by requests
   * that were going to be made anyway.
   */
  const evidence = new Map<
    string,
    {
      state: string;
      httpStatus?: number;
      contentType?: string;
      at: number;
      note?: string;
      /**
       * Did the provider ANSWER? Not the same question as "do we hold a key",
       * and not the same as "did a model complete". A 404 for a model means
       * reachable; a refused socket means not. Absent when never contacted.
       */
      reachable?: boolean;
    }
  >();
  // A refusal is an observation with a shelf life, not a property of the
  // provider. MEASURED (2026-11-11): one probe's 429 left groq labelled
  // CAPACITY_LIMITED for the rest of the session while later turns completed
  // through it, so the status page showed a limit that had long expired.
  // Transient evidence expires; verified evidence (a real 2xx) does not.
  // MODEL_UNAVAILABLE is transient too: a provider that refuses one model can
  // serve another, and a free tier's catalogue changes. It expires back to
  // CONFIGURED so a stale refusal cannot label a working provider for a day.
  const TRANSIENT_STATES = new Set(["CAPACITY_LIMITED", "UNREACHABLE", "MODEL_UNAVAILABLE"]);
  const TRANSIENT_STATE_TTL_MS = 120_000;

  /**
   * What actually happened, kept apart from the current state.
   *
   * `evidence` is overwritten by each request, so a 429 after a successful
   * turn erased the only proof that the provider had ever worked. These two
   * maps keep both timestamps; status reports them together so a caller can
   * say "last worked at T, last failed at U" instead of inferring one from
   * the other. No key, prompt or body is stored.
   */
  const lastSuccess = new Map<string, number>();
  const lastFailure = new Map<string, { at: number; httpStatus?: number; note?: string }>();

  /**
   * Credentials come from the canonical contract (ProviderCredentials.ts):
   * the same names, list forms, validation and refusals the key ring, the
   * providers and every diagnostic use. Placeholders and keys carrying
   * another provider's prefix are never sent.
   */
  const resolutionFor = (provider: BrokeredProvider) =>
    resolveProviderCredentials(provider.endpointId as CredentialProviderId, readEnv);

  const credentialFor = (provider: BrokeredProvider): string =>
    resolutionFor(provider).credentials[0]?.key ?? "";

  /**
   * Every credential this provider can be tried with, in configured order.
   *
   * One key per provider made a free tier's daily ceiling the app's ceiling:
   * `.env.local` here carries Groq1/Groq2 and Openrouter1..3, but only the
   * first of each was ever read, so a 429 on one account took the provider out
   * of the chain while a fresh account sat unused. Duplicates collapse, because
   * the same key stored under two names is one key.
   */
  /** The model the page asks this provider for by default (status decides availability on it). */
  const defaultModelFor = (id: string): string | undefined => {
    if (id !== "openrouter") return undefined;
    return (readEnv("VITE_OPENROUTER_MODEL") || readEnv("OPENROUTER_MODEL") || DEFAULT_FREE_OPENROUTER_MODEL).trim();
  };

  const credentialsFor = (provider: BrokeredProvider): string[] =>
    resolutionFor(provider).credentials.map((credential) => credential.key);

  /**
   * When each key may be used again, learned from the provider's own
   * "try again in 35m36.2s" on a 429. In memory only; never logged.
   *
   * Measured on a world-building turn: Groq key 1 had spent its daily
   * tokens ("try again in 35m36s") yet was tried FIRST on every round, a
   * wasted round trip each time, while keys 2-4 had room. A request now
   * starts with the keys that are ready; cooling keys are a last resort.
   */
  const keyReadyAt = new Map<string, number>();
  const byReadiness = (keys: string[]): string[] => {
    const now = Date.now();
    const ready = keys.filter((k) => (keyReadyAt.get(k) ?? 0) <= now);
    return [...ready, ...keys.filter((k) => !ready.includes(k))];
  };
  /**
   * Learn a key's next usable time from every hint the provider gives:
   * the `try again in 35m36.2s` body text Groq uses, an HTTP `Retry-After`
   * header, or an `X-RateLimit-Reset` epoch. Without the header/epoch path a
   * daily free-tier 429 ("free-models-per-day … credits to unlock") carried
   * no duration and the same spent key was retried on every round.
   */
  const noteRetryAfter = (key: string, body: string, headers?: Headers): void => {
    let ms = 0;
    const m = /try again in\s*(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:([\d.]+)s)?/i.exec(body);
    if (m && (m[1] || m[2] || m[3])) {
      ms = (Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)) * 1000;
    }
    if (ms <= 0 && headers) {
      const retry = headers.get("retry-after")?.trim() ?? "";
      if (/^\d+(?:\.\d+)?$/.test(retry)) {
        ms = Number(retry) * 1000;
      } else if (retry) {
        const at = Date.parse(retry);
        if (Number.isFinite(at)) ms = at - Date.now();
      }
      if (ms <= 0) {
        const reset = headers.get("x-ratelimit-reset")?.trim() ?? "";
        if (/^\d+(?:\.\d+)?$/.test(reset)) {
          const value = Number(reset);
          // Providers send either a Unix second or a Unix millisecond stamp.
          ms = (value > 1e12 ? value : value * 1000) - Date.now();
        }
      }
    }
    if (ms <= 0) {
      // OpenRouter reports the reset inside the JSON error metadata, not as a
      // header on every route.
      const reset = /"X-RateLimit-Reset"\s*:\s*"?(\d+)(?:\.\d+)?"?/i.exec(body)?.[1];
      if (reset) {
        const value = Number(reset);
        ms = (value > 1e12 ? value : value * 1000) - Date.now();
      }
    }
    if (ms <= 0) return;
    const until = Date.now() + Math.min(ms, 24 * 3600_000);
    keyReadyAt.set(key, Math.max(keyReadyAt.get(key) ?? 0, until));
  };

  /** Longest same-key wait the broker will make (below the page's 12 s rung watchdog). */
  const MAX_BROKER_WAIT_MS = 8_000;

  /** Statuses another credential can fix: refused, forbidden, or out of quota. */
  const CREDENTIAL_RETRY_STATUS = new Set([401, 403, 429]);

  async function handle(req: ConnectLikeReq, res: ConnectLikeRes, next: () => void): Promise<void> {
    // Connect (Vite) strips the mount path before calling a handler; the
    // standalone server's router (server.ts) does not. Without this, every
    // production request arrived as "/api/model/…" and was read as a call
    // to a provider named "api".
    const raw = req.url ?? "";
    const url = raw.startsWith("/api/model/") || raw === "/api/model" ? raw.slice("/api/model".length) : raw;

    // WHICH PROVIDERS THE SERVER CAN REACH. Booleans only — a status
    // route that leaked the key would defeat the point of the broker.
    if (url === "/status" || url.startsWith("/status?")) {
      const status: Record<string, boolean> = {};
      const states: Record<string, { state: string; at?: number; httpStatus?: number; note?: string; reachable?: boolean }> = {};
      for (const [id, provider] of Object.entries(BROKERED)) {
        // Configured AND not known-rejected. A provider holding a revoked key
        // is not available, and saying otherwise sends every turn through it.
        const configured = credentialFor(provider).length > 0;
        // Paid capacity without authorization is not available: the page
        // must not even try it (and so never loops on a refusal).
        const spendOk = spendPolicy().check(id, { model: defaultModelFor(id), operation: "chat" }, { peek: true }).allowed;
        const providerCredentials = credentialsFor(provider);
        const allCooling =
          providerCredentials.length > 0 &&
          providerCredentials.every((credential) => (keyReadyAt.get(credential) ?? 0) > Date.now());
        status[id] = configured && !unauthorized.has(id) && brokerAllows(id, readEnv) && spendOk && !allCooling;

        // CONFIGURED is the honest answer when nothing has been observed yet;
        // it is NOT a capability claim. Every stronger state needs evidence.
        const recorded = evidence.get(id);
        if (recorded && TRANSIENT_STATES.has(recorded.state) && Date.now() - recorded.at > TRANSIENT_STATE_TTL_MS) {
          // Expired: the provider is configured and nothing recent says otherwise.
          evidence.delete(id);
        }
        const seen = evidence.get(id);
        let state: string;
        if (!configured) state = resolutionFor(provider).state === "invalid" ? "INVALID_CREDENTIAL" : "UNCONFIGURED";
        else if (!brokerAllows(id, readEnv)) state = "POLICY_DISABLED";
        else if (!spendOk) state = "SPEND_NOT_AUTHORIZED";
        else if (unauthorized.has(id)) state = "COOLDOWN";
        else state = seen?.state ?? (allCooling ? "CAPACITY_LIMITED" : "CONFIGURED");
        const cooldownUntil = providerCredentials
          .map((credential) => keyReadyAt.get(credential) ?? 0)
          .filter((until) => until > Date.now());
        states[id] = {
          state,
          ...(seen ? { at: seen.at, httpStatus: seen.httpStatus, ...(seen.note ? { note: seen.note } : {}) } : {}),
          ...(lastSuccess.has(id) ? { lastSuccessAt: lastSuccess.get(id) } : {}),
          ...(lastFailure.has(id)
            ? {
                lastFailureAt: lastFailure.get(id)?.at,
                lastFailureStatus: lastFailure.get(id)?.httpStatus,
                lastFailureNote: lastFailure.get(id)?.note,
              }
            : {}),
          ...(cooldownUntil.length > 0
            ? {
                retryAfterAt: Math.min(...cooldownUntil),
                retryAfterSeconds: Math.max(1, Math.ceil((Math.min(...cooldownUntil) - Date.now()) / 1000)),
              }
            : {}),
          // `reachable` is only present once the provider has been CONTACTED.
          // Omitted means "never tried", which is the truth before a first
          // request and the reason CONFIGURED alone never claims a capability.
          ...(seen && typeof seen.reachable === "boolean" ? { reachable: seen.reachable } : {}),
        };
      }
      sendJson(res, {
        ok: true,
        // Back-compatible booleans: "should the chain try it".
        providers: status,
        // The distinction Mission 5.7 asked for. `CONFIGURED` means only that;
        // `COMPLETION_VERIFIED` / `TOOL_CALLING_VERIFIED` mean a real 2xx came
        // back, and tool-calling is only ever claimed from an actual tool call.
        states,
      });
      return;
    }

    const match = /^\/([A-Za-z0-9_-]+)(\/.*)?$/.exec(url.split("?")[0] ?? "");
    if (!match) return next();

    const [, providerId, rest] = match;
    const provider = BROKERED[providerId];
    if (!provider) {
      sendJson(
        res,
        {
          ok: false,
          error: `No brokered provider "${providerId}".`,
          providers: Object.keys(BROKERED),
        },
        404,
      );
      return;
    }

    // A page from another origin must not be able to drive a broker that
    // attaches the server's credential to what it forwards.
    if (crossOrigin(req, allowedOrigins)) {
      sendJson(res, { ok: false, error: "Cross-origin broker requests are refused." }, 403);
      return;
    }

    if (!brokerAllows(providerId, readEnv)) {
      sendJson(
        res,
        { ok: false, error: "Anthropic is disabled by policy on this server (set LELU_ENABLE_ANTHROPIC=true to opt in)." },
        403,
      );
      return;
    }

    if (!safeUpstreamPath(rest ?? "")) {
      sendJson(res, { ok: false, error: "Invalid upstream path." }, 400);
      return;
    }

    const providerKeys = credentialsFor(provider);
    const keys = byReadiness(providerKeys);
    const key = keys[0] ?? "";
    if (!key) {
      // A missing credential is reported as a missing credential, not as
      // a network error — the difference is what an operator has to fix.
      sendJson(
        res,
        {
          ok: false,
          error: `No credential configured for "${providerId}" on the server.`,
          expected: provider.keyNames,
          // Names and reasons only: a value present but unusable (a
          // placeholder, or another provider's key) is a different fix
          // from a value that is absent.
          state: resolutionFor(provider).state,
          unusable: resolutionFor(provider).invalid,
        },
        503,
      );
      return;
    }

    // Every credential is inside a provider-declared cooldown. Asking upstream
    // again cannot succeed and is exactly the retry loop Mission 14.2 removes:
    // answer at once with the provider's own reset window instead.
    const nowMs = Date.now();
    const cooling = providerKeys
      .map((credential) => keyReadyAt.get(credential) ?? 0)
      .filter((until) => until > nowMs);
    if (providerKeys.length > 0 && cooling.length === providerKeys.length) {
      const retryAfterAt = Math.min(...cooling);
      const retryAfterSeconds = Math.max(1, Math.ceil((retryAfterAt - nowMs) / 1000));
      lastFailure.set(providerId, {
        at: nowMs,
        httpStatus: 429,
        note: "provider cooldown; request not sent",
      });
      evidence.set(providerId, {
        state: "CAPACITY_LIMITED",
        httpStatus: 429,
        at: nowMs,
        note: "provider cooldown; request not sent",
      });
      res.setHeader("Retry-After", String(retryAfterSeconds));
      sendJson(
        res,
        {
          ok: false,
          code: "PROVIDER_COOLDOWN",
          error: `${providerId} is cooling down after a rate limit; retry in ${retryAfterSeconds}s.`,
          provider: providerId,
          retryAfterAt,
          retryAfterSeconds,
        },
        429,
      );
      return;
    }

    const wait = limiter.take(req.socket?.remoteAddress ?? "local");
    if (wait > 0) {
      res.setHeader("Retry-After", String(wait));
      sendJson(res, { ok: false, error: "Broker rate limit reached; retry shortly." }, 429);
      return;
    }

    // A client that goes away (closed tab, aborted fetch, its own timeout)
    // must stop the upstream too. Otherwise a long streamed generation kept
    // running — and billing — for nobody, for up to two minutes.
    const clientGone = new AbortController();
    res.on?.("close", () => {
      if (!res.writableFinished) clientGone.abort();
    });      const target = `${endpoint(provider.endpointId)}${rest ?? ""}`;
    try {
      // Held so the trace below can measure what was actually sent. Read once:
      // the body stream cannot be consumed twice.
      const sentBody = req.method === "GET" || req.method === "HEAD" ? undefined : await readBody(req);

      /*
       * GLOBAL SPENDING POLICY (plugins/spendPolicy.ts). Every billable
       * model call passes here, from any page code, agent, background job
       * or delegated tool. A paid provider/model without the user's explicit,
       * scoped authorization is refused BEFORE anything leaves the server.
       */
      let spendModel: string | undefined;
      try {
        const parsed = sentBody && sentBody.length ? (JSON.parse(sentBody.toString("utf8")) as { model?: unknown }) : null;
        spendModel = typeof parsed?.model === "string" ? parsed.model : undefined;
      } catch {
        spendModel = undefined;
      }
      const spendOperation = /audio\/transcriptions/.test(rest ?? "") ? "transcription" : "chat";
      const spend = req.method === "GET" || req.method === "HEAD"
        ? { allowed: true, cost: "free" as const, why: "listing", code: "free" }
        : spendPolicy().check(providerId, { model: spendModel, operation: spendOperation });
      if (!spend.allowed) {
        sendJson(res, spendRefusal(providerId, spend, { model: spendModel, operation: spendOperation }), 402);
        return;
      }
      const sendUpstream = (credential: string, body: Buffer | undefined = sentBody) =>
        fetch(target, {
          method: req.method ?? "POST",
          headers: {
            "Content-Type": forwardedContentType(req),
            ...passedHeaders(req, provider),
            // The server's credential, always. Anything else the page sent
            // is dropped: the browser is not a source of authority here.
            ...provider.authHeaders(credential),
          },
          body,
          signal: AbortSignal.any([AbortSignal.timeout(UPSTREAM_TIMEOUT_MS), clientGone.signal]),
        });

      let upstream = await sendUpstream(key);
      let slot = 0;
      /**
       * A refusal another credential or a short pause can fix is retried before
       * the provider is reported as failed.
       *
       * MEASURED: a Groq tool turn spent 4,332 tokens and then asked for 3,971
       * more against an 8,000 TPM free tier; the second call answered 429 "try
       * again in 2.2725s" — a per-minute window, not a spent account. Treating
       * that as provider-wide exhaustion threw away a finished tool run and
       * told the user the model was unreachable. A short retry-after is waited
       * out on the SAME key; only a refusal without one rotates credentials.
       */
      // Every key once, plus one wait on the last: bounded by the key count.
      for (let guard = 0; guard < keys.length + 1 && CREDENTIAL_RETRY_STATUS.has(upstream.status); guard += 1) {
        let waitMs = 0;
        let reason = "";
        if (upstream.status === 429) {
          const body = await upstream
            .clone()
            .text()
            .catch(() => "");
          reason = (/"message"\s*:\s*"([^"]{0,220})/.exec(body)?.[1] ?? "").replace(/organization `[^`]*`/g, "organization `…`");
          noteRetryAfter(keys[slot] ?? key, body, upstream.headers);
          const retry = /try again in\s*([\d.]+)\s*s/i.exec(body);
          // Wait only when the wait fits inside the page's 12 s stall
          // watchdog (ProviderResolver). A longer wait was always killed by it
          // — measured: "waiting 15s" ended as "timed out after its 12.0s
          // budget" — so the next provider never got its turn. Past this, the
          // real 429 goes back at once and the chain moves on.
          if (retry) {
            const asked = Math.ceil(Number(retry[1]) * 1000) + 300;
            waitMs = asked <= MAX_BROKER_WAIT_MS ? asked : 0;
          }
        }
        // Nothing left to try: keep THIS refusal intact for the caller. The
        // body used to be cancelled before this decision, so the final 429
        // (no retry hint, no other key) reached the code below already
        // consumed and went out as a 502 "Body is unusable: Body has already
        // been read" — measured on Groq tool turns. A quota refusal then read
        // as a server fault and its real reason never reached the page.
        if (waitMs <= 0 && slot + 1 >= keys.length) break;
        await upstream.body?.cancel().catch(() => undefined);
        // Another key first; wait only when there is none. Each Groq key
        // has its own per-minute allowance, so with four keys a "try again
        // in 8s" on one is served at once by the next. Waiting on the same
        // key was silent and, measured on a 3-round world-building turn,
        // left the final round past the 12 s stall watchdog — the objects
        // were built but her reply never came.
        if (waitMs > 0 && slot + 1 >= keys.length) {
          console.info(`[model broker] ${providerId}: ${upstream.status} on the last key; waiting ${Math.round(waitMs / 1000)}s as the provider asked — ${reason}`);
          await new Promise((resolve) => setTimeout(resolve, waitMs));
          upstream = await sendUpstream(keys[slot] ?? key);
          continue;
        }
        if (slot + 1 < keys.length) {
          if (reason) console.info(`[model broker] ${providerId}: slot ${slot + 1} ${upstream.status}; trying slot ${slot + 2} — ${reason}`);
          slot += 1;
          evidence.set(providerId, {
            state: "CREDENTIAL_ROTATED",
            httpStatus: upstream.status,
            at: Date.now(),
            reachable: true,
            note: `slot ${slot} refused; tried the next configured credential`,
          });
          upstream = await sendUpstream(keys[slot] as string);
          continue;
        }
        break;
      }

      /*
       * A 402 that names what the account CAN still afford is retried once,
       * smaller, instead of being a hard failure.
       *
       * LÉLU asks for DEFAULT_OUTPUT_TOKENS (2,048). Measured: OpenRouter
       * answered `402 … You requested up to 2048 tokens, but can only afford
       * 1709` to every turn, so a key with credit left served nothing and the
       * chain ended offline. One retry with max_tokens reduced to fit (never
       * raised, never below a useful 256) serves the turn; anything else is
       * passed through unchanged.
       */
      if (upstream.status === 402 && sentBody) {
        const refusal = await upstream.clone().text().catch(() => "");
        const affordable = Number(/can only afford\s+(\d+)/i.exec(refusal)?.[1] ?? NaN);
        let resized: Buffer | null = null;
        try {
          const parsed = JSON.parse(sentBody.toString("utf8")) as Record<string, unknown>;
          const field = "max_completion_tokens" in parsed ? "max_completion_tokens" : "max_tokens";
          const asked = Number(parsed[field]);
          const fit = Math.floor(affordable * 0.95);
          if (Number.isFinite(affordable) && fit >= 256 && Number.isFinite(asked) && fit < asked) {
            parsed[field] = fit;
            resized = Buffer.from(JSON.stringify(parsed));
            console.info(`[model broker] ${providerId}: 402 at max_tokens=${asked}; retrying once at ${fit} (account can afford ${affordable})`);
          }
        } catch {
          resized = null; // not JSON: nothing to resize
        }
        if (resized) {
          await upstream.body?.cancel().catch(() => undefined);
          upstream = await sendUpstream(keys[slot] ?? key, resized);
        }
      }

      // Learn from the real answer: a rejected credential takes the provider
      // out of the chain, a successful one puts it back.
      if (isAuthFailure(upstream.status)) {
        unauthorized.add(providerId);
        lastFailure.set(providerId, {
          at: Date.now(),
          httpStatus: upstream.status,
          note: "provider rejected the credential",
        });
        evidence.set(providerId, {
          state: "AUTHENTICATION_FAILED",
          httpStatus: upstream.status,
          at: Date.now(),
          reachable: true,
          note: "provider rejected the credential",
        });
      } else if (upstream.status === 429) {
        lastFailure.set(providerId, {
          at: Date.now(),
          httpStatus: 429,
          note: "rate limit / quota refusal",
        });
        evidence.set(providerId, {
          state: "CAPACITY_LIMITED",
          httpStatus: 429,
          at: Date.now(),
          reachable: true,
          note: "rate limit / quota refusal",
        });
      } else if (upstream.status === 404) {
        /*
         * MEASURED (Mission 44.3, OpenRouter free tier): the key was fine, the
         * provider answered in milliseconds, and it refused the MODEL with
         * `404 — this model is unavailable for free`. The status page still
         * said CONFIGURED, which conflates three different facts: we hold a
         * credential, the provider is reachable, and a model completed.
         *
         * A 404 here is a real answer, so the provider is reachable; the model
         * is what is unavailable. Recording it separately is what tells an
         * operator whether to replace a key or a model.
         */
        const refusal = await upstream.clone().text().catch(() => "");
        evidence.set(providerId, {
          state: "MODEL_UNAVAILABLE",
          httpStatus: 404,
          at: Date.now(),
          reachable: true,
          note: describeUpstreamError(refusal, upstream.status) || "provider refused this model (404)",
        });
      } else if (upstream.status >= 500) {
        lastFailure.set(providerId, {
          at: Date.now(),
          httpStatus: upstream.status,
          note: "provider server error",
        });
        evidence.set(providerId, {
          state: "UNREACHABLE",
          httpStatus: upstream.status,
          at: Date.now(),
          reachable: true,
          note: "provider answered with a server error",
        });
      } else if (upstream.ok) {
        unauthorized.delete(providerId);
        // A real completion clears this key's cooldown: recovery is observed,
        // not assumed, and a provider must not stay marked unhealthy forever.
        keyReadyAt.delete(keys[slot] ?? key);
        // Record success HERE, not after body inspection: streaming responses
        // return before the later point, and a real 200 stream is still a
        // success. A 2xx body that turns out not to be a completion deletes
        // this below, so the contract violation cannot keep a false success.
        lastSuccess.set(providerId, Date.now());
        evidence.set(providerId, {
          state: "COMPLETION_VERIFIED",
          httpStatus: upstream.status,
          at: Date.now(),
          reachable: true,
        });
      }

      const contentType = upstream.headers.get("content-type") ?? "application/json";
      const isEventStream = contentType.includes("text/event-stream");
      // Read a non-streamed body once, so the contract can be judged from what
      // actually came back rather than from the status code alone.
      const bodyText = isEventStream ? "" : await upstream.text();
      if (spend.code === "authorized" && upstream.ok) {
        // What the authorized call actually cost, where the provider says
        // (OpenRouter reports usage.cost); otherwise the request is counted.
        let usd: number | undefined;
        try {
          const cost = (JSON.parse(bodyText || "{}") as { usage?: { cost?: unknown } }).usage?.cost;
          usd = typeof cost === "number" ? cost : undefined;
        } catch {
          usd = undefined;
        }
        spendPolicy().consume((spend as { grantId?: string }).grantId, { usd });
      }
      const wantsCompletion = /chat\/completions|\/messages|:generateContent/i.test(rest ?? "");

      // One line per turn, from the only vantage point that sees both what
      // LÉLU sent and what upstream said back. Failures always; successes when
      // tracing is on. No credential, no message text: sizes, model, status
      // and the provider's own error code are the facts needed to size a
      // request correctly, and the prompt itself is nobody else's business.
      if (!upstream.ok || traceTurns(readEnv)) {
        logTurn({
          provider: providerId,
          status: upstream.status,
          requestBytes: sentBody?.length ?? 0,
          ...sizingOf(sentBody),
          error: describeUpstreamError(bodyText, upstream.status),
        });
      }

      // MEASURED (2026-11-08): models.github.ai answered 200 text/plain "OK"
      // for EVERY path from this host — including with no credential at all —
      // while the same egress refused arXiv outright. A 2xx that is not a
      // completion is an intercepted or broken route, and passing it through
      // as success makes the app parse "OK" as a model reply. Refuse it,
      // truthfully, and record why.
      // The truth test is the BODY, not the declared type: a provider may omit
      // or mislabel content-type while still returning real JSON. "OK", a
      // login page or an egress interceptor's greeting does not parse.
      const isJsonBody = (() => {
        const trimmed = bodyText.trim();
        if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return false;
        try {
          JSON.parse(trimmed);
          return true;
        } catch {
          return false;
        }
      })();

      if (upstream.ok && wantsCompletion && !isEventStream && !isJsonBody) {
        lastSuccess.delete(providerId);
        lastFailure.set(providerId, {
          at: Date.now(),
          httpStatus: upstream.status,
          note: "2xx body was not JSON, so not a completion",
        });
        evidence.set(providerId, {
          state: "CONTRACT_VIOLATION",
          httpStatus: upstream.status,
          contentType,
          at: Date.now(),
          reachable: true,
          note: "2xx body was not JSON, so not a completion",
        });
        sendJson(
          res,
          {
            ok: false,
            code: "BROKER_CONTRACT_VIOLATION",
            provider: providerId,
            error:
              "Upstream answered 2xx without a JSON completion; refusing to report it as one.",
            upstreamStatus: upstream.status,
            upstreamContentType: contentType,
            upstreamPreview: bodyText.replace(/\s+/g, " ").slice(0, 80),
          },
          502,
        );
        return;
      }

      // Tool-calling is claimed only from an actual tool call in a real body.
      if (upstream.ok && bodyText.includes('"tool_calls"')) {
        evidence.set(providerId, {
          state: "TOOL_CALLING_VERIFIED",
          httpStatus: upstream.status,
          contentType,
          at: Date.now(),
          reachable: true,
        });
      }

      res.statusCode = upstream.status;
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "no-store");

      // STREAMING. Groq and Anthropic ask for `stream: true` whenever a turn
      // carries an onDelta handler, and read the reply with getReader(). If
      // the broker buffered that with upstream.text() the whole answer would
      // land in one piece at the end: the text would be correct and the
      // progressive reveal — the thing streaming is for — would be gone.
      //
      // So an event-stream is forwarded chunk by chunk, unaltered. Anything
      // else is still returned whole, including the upstream's own errors: a
      // broker that rewrote a 401 into something friendlier would hide the
      // one fact the caller needs.
      if (isEventStream && upstream.body && typeof res.write === "function") {
        res.flushHeaders?.();
        const reader = upstream.body.getReader();
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done || clientGone.signal.aborted) break;
            if (value) res.write(value);
          }
        } catch {
          // The client left mid-stream (or the upstream dropped); there is
          // no one to send an error to — end what was started.
        } finally {
          reader.releaseLock();
          res.end();
        }
        return;
      }

      res.end(bodyText);
    } catch (error) {
      if (clientGone.signal.aborted) return;
      // Measured: an upstream stream that failed AFTER its headers were
      // forwarded (cut off mid-reply, timed out, the page gone) landed
      // here, sendJson's setHeader threw ERR_HTTP_HEADERS_SENT inside this
      // catch, and the rejection — unhandled — stopped the whole dev
      // server mid-session. Once headers are out, all that is left to do
      // is end the response.
      if (res.headersSent) {
        try {
          res.end();
        } catch {
          // already ended
        }
        return;
      }
      // No HTTP response arrived at all: the transport failed (DNS, refused
      // socket, timeout). This IS the provider being unreachable, and it used
      // to leave the recorded state at CONFIGURED — the same label a provider
      // that has never been tried carries. `reachable: false` is the honest
      // distinction, and it expires like every other observation.
      evidence.set(providerId, {
        state: "UNREACHABLE",
        at: Date.now(),
        reachable: false,
        note: `no HTTP response: ${error instanceof Error ? error.message : String(error)}`.slice(0, 300),
      });
      sendJson(
        res,
        {
          ok: false,
          error: error instanceof Error ? error.message : String(error),
          target: endpoint(provider.endpointId),
        },
        502,
      );
    }
  }

  return {
    attach(host: MiddlewareHost): void {
      host.use("/api/model", (req, res, next) => {
        // A failed request must never take the server down with it.
        handle(req, res, next).catch((error: unknown) => {
          console.error("[model broker] request failed after responding:", error instanceof Error ? error.message : String(error));
        });
      });
    },
  };
}
