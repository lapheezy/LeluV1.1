/**
 * ==========================================================
 * LÉLU — PROVIDER-INDEPENDENT REASONING ROUTER
 *
 * H1.8 ended when one provider's daily quota ended. The reasoning
 * seam could only reach Groq, so a single external budget decided
 * whether she could think at all. This module is the fixed version:
 * ONE reasoning contract (`ReasonFn`), several rungs, a deterministic
 * order, and a ledger that says exactly what was tried.
 *
 * WHY IT GOES THROUGH AIProviderRegistry
 *
 * Ordering, availability gating, failure cooldowns, declared reset
 * windows and half-open recovery already exist, are tested, and are what
 * the chat path uses. Writing a second private fallback loop here would
 * mean two systems disagreed about whether a provider is usable — the
 * exact class of bug the registry was built to end. So the rungs are
 * registered as AIProviders and the router asks THAT registry which of
 * them may be attempted now. What the router adds is the part the chat
 * path does not have: bounded per-attempt deadlines, structured-output
 * validation, streaming that keeps partial text, and a per-attempt record.
 *
 * THE RUNGS
 *
 *   local      Ollama / llama.cpp / LM Studio / vLLM on this machine,
 *              reachable with NO credential at all. Probed for real
 *              (GET /v1/models) before it is chosen, so "available"
 *              means "a model is installed and answering".
 *   groq       her free Groq account.
 *   openrouter her free OpenRouter account.
 *
 * ORDER: local first. A local model is slower per token and weaker per
 * parameter, but it cannot be rate-limited, cannot run out of daily
 * tokens and cannot be withdrawn — which is precisely what H1.9 has to
 * stop depending on. Cloud rungs are reached when the local one is
 * absent, unwell, or returns something unusable.
 *
 * HONESTY RULES (unchanged from H1.8, now enforced per rung)
 *
 *   • A failed attempt is recorded with its class, never smoothed over.
 *   • A refusal is never retried as if it were transient.
 *   • Nothing here writes text. If every rung fails, the caller gets
 *     ok:false and the ledger — not a fabricated answer.
 *   • Structured output is PARSED before it is called valid. "The model
 *     said something JSON-ish" is not acceptance.
 * ==========================================================
 */

import AIProviderRegistry, { classifyProviderFailure } from "../AIProviderRegistry.ts";
import type AIProvider from "../../providers/AIProvider.ts";
import type { AIRequest, AIResponse, AIProviderHealth } from "../../providers/AIProvider.ts";
import { endpoint, type EndpointId } from "../Endpoints.ts";
import { resolveModel } from "../ProviderModels.ts";
import { resolveProviderCredentials } from "../model/ProviderCredentials.ts";
import {
  createCloudReasoner,
  type ReasonFn,
  type ReasonRequest,
  type ReasonResult,
} from "./InternalEngineeringReasoner.ts";
import type { ProviderFailureKind } from "../AIProviderRegistry.ts";
import { bundledModelRuntime, type BundledRuntimeStatus } from "../runtime/local/BundledModelRuntime.ts";

export type ReasoningBackendId = "local" | "groq" | "openrouter";

/**
 * PART 35 — ONE LANE: A BACKEND AND THE MODEL IT IS ASKED FOR.
 *
 * A lane is named so a record can say which model answered, and a lane that
 * refuses for quota, credit or rate limit is skipped for THAT call while the
 * next lane in the fixed order is tried. No lane is turned off and no provider
 * is disabled: every call starts again at the first lane.
 */
export interface ReasoningLane {
  /** Stable name for records, e.g. "groq:gpt-oss-120b". */
  id: string;
  backend: ReasoningBackendId;
  /** Model id sent to the backend. Empty = the backend's configured model. */
  model?: string;
  /**
   * PART 35 — a reasoning model spends completion tokens on hidden reasoning
   * before its answer. A small structured ask (64 or 200 tokens) was cut to an
   * empty reply (`Groq returned no usable text`). This floor keeps the reply
   * budget large enough for the reasoning plus the answer; the workflow's own
   * bound still decides the deadline.
   */
  minOutputTokens?: number;
  /**
   * PART 35 — the lane's reasoning effort when the caller does not set one.
   * Only a backend that accepts `reasoning_effort` (Groq) sends it.
   */
  reasoningEffort?: "low" | "medium" | "high";
}

export interface ReasoningPolicy {
  /**
   * The rungs, in the order they may be tried. Deterministic on purpose: the
   * same conditions must always produce the same order, or two runs of the
   * same mission are not comparable evidence.
   */
  order?: ReasoningBackendId[];
  /**
   * PART 35 — the lanes, in fixed order: the free strong models first, the
   * local model last. When given, `reason` tries these lanes for EVERY call in
   * this order. A lane that refuses for quota, credit or rate limit is skipped
   * for that call and the next lane is tried; no lane is turned off.
   */
  lanes?: ReasoningLane[];
  /** Model to ask the local server for. Defaults to `resolveModel("local")`. */
  localModel?: string;
  /** Local server base (OpenAI-compatible). Defaults to `endpoint("localInference")`. */
  localBaseUrl?: string;
  localTimeoutMs?: number;
  cloudTimeoutMs?: number;
  /** False = the zero-credential path only. Used to prove local independence. */
  allowCloud?: boolean;
  /**
   * The in-process GGUF runtime (`BundledModelRuntime`). `off` disables it, so a
   * run can prove the SERVER path alone. Default `auto`: a local server wins
   * when one answers, and the bundled weights are used when one does not.
   */
  localRuntime?: "auto" | "off";
}

export interface ReasoningAttempt {
  at: string;
  backend: ReasoningBackendId;
  /** PART 35 — the lane id, when the router was given lanes. */
  lane?: string;
  /** PART 35 — what this call was for, as the caller named it. */
  purpose?: string;
  label: string;
  model: string;
  ok: boolean;
  durationMs: number;
  error?: string;
  failureKind?: ProviderFailureKind;
  finishReason?: string;
  truncated?: boolean;
  streamInterrupted?: boolean;
  structured?: { valid: boolean; error?: string };
  chars: number;
  /** Why this rung was not attempted at all, when it was skipped. */
  skipped?: string;
  /** Everything the local server had installed, when it was probed. */
  installedModels?: string[];
  /**
   * True when the reply came from weights loaded IN this process (the bundled
   * GGUF runtime), not from a local server. A `local` attempt with no server
   * and no bundle is a failure, never both.
   */
  bundled?: boolean;
  /** The reply was shaped by a JSON-schema grammar (the bundled CPU runtime). */
  constrained?: boolean;
}

export interface RoutedReasonResult extends ReasonResult {
  backend: ReasoningBackendId | null;
  attempts: ReasoningAttempt[];
}

export interface ReasoningRouter {
  reason: ReasonFn;
  /** Every attempt this router has made, oldest first. */
  ledger(): ReasoningAttempt[];
  /** What the policy and the registry say right now, for evidence. */
  describe(): Promise<{
    policy: Required<Omit<ReasoningPolicy, "localBaseUrl" | "localModel" | "lanes">> & {
      localBaseUrl: string;
      localModel: string;
      lanes: ReasoningLane[];
    };
    providers: Array<{
      backend: ReasoningBackendId;
      name: string;
      priority: number;
      requiresApiKey: boolean;
      credentials: number;
      inCooldown: boolean;
      lastFailure?: string;
    }>;
    localModels: string[];
    bundled: BundledRuntimeStatus | null;
  }>;
}

const BACKEND_META: Record<
  ReasoningBackendId,
  {
    label: string;
    priority: number;
    requiresApiKey: boolean;
    endpoint: EndpointId;
    capabilities: readonly string[];
  }
> = {
  local: {
    label: "Local (on-device)",
    priority: 0,
    requiresApiKey: false,
    endpoint: "localInference",
    capabilities: ["chat", "reasoning", "local", "offline"],
  },
  groq: {
    label: "Groq",
    priority: 2.5,
    requiresApiKey: true,
    endpoint: "groq",
    capabilities: ["chat", "reasoning", "fast"],
  },
  openrouter: {
    label: "OpenRouter",
    priority: 2,
    requiresApiKey: true,
    endpoint: "openrouter",
    capabilities: ["chat", "reasoning"],
  },
};

const DEFAULT_POLICY = {
  order: ["local", "groq", "openrouter"] as ReasoningBackendId[],
  localTimeoutMs: 180_000,
  cloudTimeoutMs: 90_000,
  allowCloud: true,
};

const MODEL_PROBE_TTL_MS = 15_000;

/* ------------------------------ helpers ------------------------------- */

/**
 * Choose which installed local model to use.
 *
 * Deterministic by construction: an explicitly requested model wins if it is
 * installed; otherwise the family preference list decides; within a family the
 * alphabetically first tag wins. "First model the server happened to list" is
 * not a decision — it made H1.8's local runs unrepeatable.
 */
export function chooseLocalModel(installed: readonly string[], requested?: string): string | null {
  const names = [...installed].filter((name) => typeof name === "string" && name.length > 0);
  if (names.length === 0) return null;
  const wanted = requested?.trim();
  if (wanted && names.includes(wanted)) return wanted;
  const families = [
    "qwen2.5-coder",
    "qwen2.5",
    "qwen3",
    "deepseek-coder",
    "codestral",
    "codellama",
    "llama3.1",
    "llama3",
    "mistral",
    "gemma",
  ];
  for (const family of families) {
    const matches = names
      .filter((name) => name.toLowerCase().includes(family))
      .sort((a, b) => a.localeCompare(b));
    if (matches[0]) return matches[0];
  }
  return names.sort((a, b) => a.localeCompare(b))[0] ?? null;
}

/** Parse a candidate structured reply. Prose around one JSON object is allowed. */
export function validateStructured(text: string): { valid: boolean; error?: string } {
  const body = text.replace(/```(?:json)?/gi, "").trim();
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) return { valid: false, error: "no JSON object found" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(body.slice(start, end + 1));
  } catch (error) {
    return { valid: false, error: `JSON did not parse: ${error instanceof Error ? error.message : String(error)}` };
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { valid: false, error: "top-level JSON is not an object" };
  }
  return { valid: true };
}

function responseTime(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/* --------------------------- local backend ---------------------------- */

interface LocalProbe {
  at: number;
  ok: boolean;
  models: string[];
  modelIds: string[];
  error?: string;
  ms: number;
}

async function probeLocal(
  baseUrl: string,
  timeoutMs: number,
): Promise<LocalProbe> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(timeoutMs, 4_000));
  try {
    const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/models`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) {
      return { at: Date.now(), ok: false, models: [], modelIds: [], error: `HTTP ${response.status}`, ms: Date.now() - started };
    }
    const payload = (await response.json()) as { data?: Array<{ id?: unknown }> };
    const modelIds = (payload.data ?? [])
      .map((entry) => entry.id)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    return { at: Date.now(), ok: modelIds.length > 0, models: modelIds, modelIds, ms: Date.now() - started };
  } catch (error) {
    return {
      at: Date.now(),
      ok: false,
      models: [],
      modelIds: [],
      error: error instanceof Error ? error.message : String(error),
      ms: Date.now() - started,
    };
  } finally {
    clearTimeout(timer);
  }
}

interface LocalCompletion {
  text: string;
  model: string;
  finishReason?: string;
  usage?: { promptTokens: number | null; completionTokens: number | null };
  streamInterrupted?: boolean;
}

/**
 * One real local completion.
 *
 * `stream` requests SSE and accumulates deltas. If the connection dies
 * mid-stream the partial text is RETURNED and flagged, because half an answer
 * that really arrived is evidence and discarding it would turn an interrupted
 * provider into a total loss.
 */
async function localComplete(
  baseUrl: string,
  model: string,
  request: ReasonRequest,
  timeoutMs: number,
  stream: boolean,
): Promise<LocalCompletion> {
  const base = baseUrl.replace(/\/+$/, "");
  const body = JSON.stringify({
    model,
    messages: [
      { role: "system", content: request.system },
      { role: "user", content: request.prompt },
    ],
    temperature: request.temperature ?? 0,
    max_tokens: request.maxTokens ?? 1_200,
    stream,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(1_000, timeoutMs));
  try {
    const response = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: stream ? "text/event-stream" : "application/json" },
      body,
      signal: controller.signal,
    });

    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 300);
      throw new Error(`local server replied HTTP ${response.status}${detail ? `: ${detail}` : ""}`);
    }

    if (!stream || !response.body) {
      const payload = (await response.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: unknown }; finish_reason?: unknown }>;
        usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
      };
      const text = payload.choices?.[0]?.message?.content;
      if (typeof text !== "string" || text.trim().length === 0) {
        throw new Error("local server returned an empty completion");
      }
      return {
        text,
        model: typeof payload.model === "string" && payload.model ? payload.model : model,
        finishReason:
          typeof payload.choices?.[0]?.finish_reason === "string"
            ? (payload.choices[0].finish_reason as string)
            : undefined,
        usage: {
          promptTokens: responseTime(payload.usage?.prompt_tokens),
          completionTokens: responseTime(payload.usage?.completion_tokens),
        },
      };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let text = "";
    let finishReason: string | undefined;
    let interrupted = false;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";
        for (const frame of frames) {
          for (const line of frame.split("\n")) {
            if (!line.startsWith("data:")) continue;
            const chunk = line.slice(5).trim();
            if (!chunk || chunk === "[DONE]") continue;
            try {
              const parsed = JSON.parse(chunk) as {
                choices?: Array<{ delta?: { content?: unknown }; finish_reason?: unknown }>;
              };
              const delta = parsed.choices?.[0]?.delta?.content;
              if (typeof delta === "string") text += delta;
              const reason = parsed.choices?.[0]?.finish_reason;
              if (typeof reason === "string") finishReason = reason;
            } catch {
              // A partial frame is not a reason to discard what already arrived.
            }
          }
        }
      }
    } catch (error) {
      interrupted = true;
      if (text.length === 0) throw error;
    }
    return { text, model, ...(finishReason ? { finishReason } : {}), ...(interrupted ? { streamInterrupted: true } : {}) };
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------- router ------------------------------- */

export function createReasoningRouter(policy: ReasoningPolicy = {}): ReasoningRouter {
  const order = (policy.order ?? DEFAULT_POLICY.order).filter(
    (id): id is ReasoningBackendId => id in BACKEND_META,
  );
  const localBaseUrl = policy.localBaseUrl ?? endpoint("localInference");
  const localModel = policy.localModel ?? resolveModel("local");
  const localTimeoutMs = policy.localTimeoutMs ?? DEFAULT_POLICY.localTimeoutMs;
  const cloudTimeoutMs = policy.cloudTimeoutMs ?? DEFAULT_POLICY.cloudTimeoutMs;
  const allowCloud = policy.allowCloud ?? DEFAULT_POLICY.allowCloud;
  /** PART 35 — the lanes, kept in the order the policy gave them. */
  const lanes: ReasoningLane[] = (policy.lanes ?? []).filter(
    (lane) =>
      lane !== null &&
      typeof lane === "object" &&
      typeof lane.id === "string" &&
      lane.id.length > 0 &&
      lane.backend in BACKEND_META,
  );

  const registry = new AIProviderRegistry();
  const attempts: ReasoningAttempt[] = [];
  let lastProbe: LocalProbe | null = null;

  const cloudReasoners: Partial<Record<"groq" | "openrouter", ReasonFn>> = {};

  const probe = async (force = false): Promise<LocalProbe> => {
    if (!force && lastProbe && Date.now() - lastProbe.at < MODEL_PROBE_TTL_MS) return lastProbe;
    lastProbe = await probeLocal(localBaseUrl, localTimeoutMs);
    return lastProbe;
  };

  /** The in-process runtime, or null when it is switched off. */
  const bundled = (): ReturnType<typeof bundledModelRuntime> =>
    policy.localRuntime === "off" ? null : bundledModelRuntime();

  /** Does the bundled model file exist? Cached per router instance. */
  let bundledProbe: { at: number; ok: boolean } | null = null;
  const bundledReady = async (): Promise<boolean> => {
    const runtime = bundled();
    if (!runtime) return false;
    if (bundledProbe && Date.now() - bundledProbe.at < MODEL_PROBE_TTL_MS) return bundledProbe.ok;

    const status = await runtime.status();
    bundledProbe = { at: Date.now(), ok: status.available };
    return status.available;
  };

  const providerFor = (id: ReasoningBackendId): AIProvider => {
    const meta = BACKEND_META[id];
    const credentials = meta.requiresApiKey
      ? resolveProviderCredentials(id as "groq" | "openrouter").credentials.length
      : 1;
    const timeout = id === "local" ? localTimeoutMs : cloudTimeoutMs;

    const provider: AIProvider = {
      name: meta.label,
      priority: meta.priority,
      enabled: true,
      timeout,
      requiresApiKey: meta.requiresApiKey,
      capabilities: meta.capabilities,
      initialize: async () => undefined,
      shutdown: async () => undefined,
      canHandle: () => true,
      isAvailable: async () => {
        /*
         * A local rung is available when EITHER a server answers on this
         * machine OR the bundled GGUF runtime can load weights itself. H1.33
         * item 1 measured the old behaviour: with no server the rung was
         * skipped as "not available", so the zero-credential path could never
         * be attempted at all.
         */
        if (id === "local") return (await probe()).ok || (await bundledReady());
        return credentials > 0;
      },
      health: async (): Promise<AIProviderHealth> => {
        if (id === "local") {
          const probed = await probe();
          return {
            available: probed.ok,
            initialized: true,
            lastChecked: Date.now(),
            responseTime: probed.ms,
            ...(probed.error ? { lastError: probed.error } : {}),
          };
        }
        return {
          available: credentials > 0,
          initialized: true,
          lastChecked: Date.now(),
          ...(credentials > 0 ? {} : { lastError: `no ${id} credential configured` }),
        };
      },
      // The registry's own generate() path. The router does not use it for
      // reasoning (it needs the ledger, deadlines and structured verdict), but
      // a provider that only answered through a side door would be a lie.
      generate: async (request: AIRequest): Promise<AIResponse> => {
        const reasonRequest = fromAIRequest(request);
        const result = await (id === "local"
          ? reasonLocal(reasonRequest)
          : (cloudReasoners[id as "groq" | "openrouter"] ??= createCloudReasoner(id as "groq" | "openrouter"))(reasonRequest));
        if (!result.ok) throw new Error(result.error ?? "reasoning failed");
        return {
          text: result.text,
          provider: result.provider,
          model: result.model,
          processingTime: result.durationMs,
          ...(result.usage
            ? { metadata: { usage: result.usage, backend: id } }
            : { metadata: { backend: id } }),
        } as AIResponse;
      },
    };
    return provider;
  };

  registry.registerMany(order.map(providerFor));

  const fromAIRequest = (request: AIRequest): ReasonRequest => {
    const messages = request.messages ?? [];
    const system = messages.filter((entry) => entry.role === "system").map((entry) => entry.content).join("\n");
    const conversation = messages.filter((entry) => entry.role !== "system");
    const prompt =
      conversation.length > 0
        ? conversation.map((entry) => entry.content).join("\n\n")
        : request.prompt;
    return {
      system: system || "You are LÉLU, an engineering agent.",
      prompt,
      ...(request.maxTokens !== undefined ? { maxTokens: request.maxTokens } : {}),
      ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
    };
  };

  const reasonLocal = async (
    request: ReasonRequest,
  ): Promise<ReasonResult & { installedModels: string[]; model: string; bundled?: boolean }> => {
    const started = Date.now();
    const probed = await probe();
    const installed = probed.modelIds;
    if (!probed.ok) {
      /*
       * No server on this machine. Before H1.33 that was the end of the local
       * rung, even when weights were sitting on disk: "local" meant "a server
       * somebody else started". The bundled runtime is the same rung, loading
       * the GGUF itself, so it is tried HERE rather than as a fourth backend.
       */
      const runtime = bundled();
      if (runtime) {
        const status = await runtime.status();
        if (status.available) {
          const reply = await runtime.reason(request);
          return {
            ...reply,
            installedModels: [status.modelName],
            bundled: true,
          };
        }
        return {
          ok: false,
          text: "",
          provider: BACKEND_META.local.label,
          model: localModel,
          durationMs: Date.now() - started,
          error:
            `no local server answered at ${localBaseUrl}${probed.error ? ` (${probed.error})` : ""} ` +
            `and no bundled model file exists at ${status.modelPath}` +
            (status.error ? ` (${status.error})` : ""),
          failureKind: "network",
          installedModels: installed,
        };
      }
      return {
        ok: false,
        text: "",
        provider: BACKEND_META.local.label,
        model: localModel,
        durationMs: Date.now() - started,
        error: `no local model is installed or the local server is not reachable at ${localBaseUrl}${probed.error ? ` (${probed.error})` : ""}`,
        failureKind: "network",
        installedModels: installed,
      };
    }
    const chosen = chooseLocalModel(installed, request.model ?? localModel);
    if (!chosen) {
      return {
        ok: false,
        text: "",
        provider: BACKEND_META.local.label,
        model: localModel,
        durationMs: Date.now() - started,
        error: `the local server lists no models; pull one first`,
        failureKind: "model-not-found",
        installedModels: installed,
      };
    }
    const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
    /*
     * A local runner that crashes mid-generation (measured: HTTP 500
     * `unexpected EOF` from llama-server) is a transient PROCESS failure, not a
     * refusal of the request: the model was answering, and the server died.
     * One bounded retry after the runner reloads is worth its time; two is a
     * loop. Every other failure — a 404 model, a malformed body, a real
     * timeout — is reported on the first attempt.
     */
    let completion: LocalCompletion | null = null;
    let lastError = "";
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        completion = await localComplete(
          localBaseUrl,
          chosen,
          request,
          request.timeoutMs ?? localTimeoutMs,
          request.stream === true,
        );
        break;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        lastError = message;
        const kind = classifyProviderFailure(message);
        if (attempt === 1 && (kind === "server" || kind === "network")) {
          await sleep(1_500);
          continue;
        }
        return {
          ok: false,
          text: "",
          provider: BACKEND_META.local.label,
          model: chosen,
          durationMs: Date.now() - started,
          error: attempt > 1 ? `${message} (the local runner failed twice)` : message,
          failureKind: kind,
          installedModels: installed,
        };
      }
    }
    if (!completion) {
      return {
        ok: false,
        text: "",
        provider: BACKEND_META.local.label,
        model: chosen,
        durationMs: Date.now() - started,
        error: lastError || "the local runner produced nothing",
        failureKind: classifyProviderFailure(lastError),
        installedModels: installed,
      };
    }
    {
      const finishReason = completion.finishReason;
      return {
        ok: true,
        text: completion.text,
        provider: BACKEND_META.local.label,
        model: completion.model,
        durationMs: Date.now() - started,
        ...(finishReason ? { finishReason } : {}),
        ...(completion.usage ? { usage: completion.usage } : {}),
        ...(completion.streamInterrupted ? { streamInterrupted: true } : {}),
        /*
         * The local deadline aborts the stream part-way through an answer, so the
         * reply arrives with text but no `finish_reason`. Measured in H1.11: a
         * 308-token continuation that the 10-minute deadline cut short was
         * reported as a complete answer, and the workflow read the half-written
         * JSON as "proposed no edits" rather than as truncation.
         */
        truncated: finishReason === "length" || completion.streamInterrupted === true,
        installedModels: installed,
      };
    }
  };

  const reason: ReasonFn = async (request) => {
    /*
     * PART 35 — THE FIXED LANE ORDER.
     *
     * Every call starts at the first lane. A lane that refuses for quota,
     * credit or rate limit (or fails for any other reason) is skipped for THIS
     * call and the next lane is tried; nothing is disabled and no provider
     * cooldown is applied across calls, so two lanes of the same provider
     * (OpenRouter nemotron, then OpenRouter gemma) stay independent and a
     * lane that refused once is tried again on the next call.
     */
    if (lanes.length > 0) {
      const tried: RoutedReasonResult = { ...emptyResult(), backend: null, attempts: [] };
      const asked = request.purpose ? { purpose: request.purpose } : {};
      for (const lane of lanes) {
        const meta = BACKEND_META[lane.backend];
        if (!allowCloud && lane.backend !== "local") {
          const skipped: ReasoningAttempt = {
            at: new Date().toISOString(),
            backend: lane.backend,
            lane: lane.id,
            ...asked,
            label: meta.label,
            model: lane.model ?? "",
            ok: false,
            durationMs: 0,
            chars: 0,
            skipped: "policy allowCloud=false (zero-credential path only)",
          };
          attempts.push(skipped);
          tried.attempts.push(skipped);
          continue;
        }
        if (lane.backend === "local") {
          const probed = await probe();
          if (!probed.ok && !(await bundledReady())) {
            const skipped: ReasoningAttempt = {
              at: new Date().toISOString(),
              backend: lane.backend,
              lane: lane.id,
              ...asked,
              label: meta.label,
              model: lane.model ?? localModel,
              ok: false,
              durationMs: 0,
              chars: 0,
              skipped: "no local model is installed or the local server is not reachable",
            };
            attempts.push(skipped);
            tried.attempts.push(skipped);
            continue;
          }
        }
        const laneRequest: ReasonRequest = {
          ...request,
          ...(lane.model ? { model: lane.model } : {}),
          ...(lane.minOutputTokens !== undefined && (request.maxTokens ?? 0) < lane.minOutputTokens
            ? { maxTokens: lane.minOutputTokens }
            : {}),
          ...(lane.reasoningEffort && !request.reasoningEffort ? { reasoningEffort: lane.reasoningEffort } : {}),
        };
        let attempt: ReasonResult & { installedModels?: string[]; bundled?: boolean };
        if (lane.backend === "local") {
          attempt = await reasonLocal(laneRequest);
        } else {
          const reasoner = (cloudReasoners[lane.backend] ??= createCloudReasoner(lane.backend));
          attempt = await reasoner(laneRequest);
        }
        const structured = request.expect === "json" && attempt.ok ? validateStructured(attempt.text) : undefined;
        const record: ReasoningAttempt = {
          at: new Date().toISOString(),
          backend: lane.backend,
          lane: lane.id,
          ...asked,
          label: meta.label,
          model: attempt.model || lane.model || "",
          ok: attempt.ok && (structured ? structured.valid : true),
          durationMs: attempt.durationMs,
          chars: attempt.text.length,
          ...(attempt.error ? { error: attempt.error } : {}),
          ...(attempt.failureKind ? { failureKind: attempt.failureKind } : {}),
          ...(attempt.finishReason ? { finishReason: attempt.finishReason } : {}),
          ...(attempt.truncated ? { truncated: true } : {}),
          ...(attempt.streamInterrupted ? { streamInterrupted: true } : {}),
          ...(structured ? { structured } : {}),
          ...(attempt.installedModels ? { installedModels: attempt.installedModels } : {}),
          ...(attempt.bundled ? { bundled: true } : {}),
          ...(attempt.constrained ? { constrained: true } : {}),
        };
        if (structured && !structured.valid) record.error = `structured output invalid (${structured.error})`;
        attempts.push(record);
        tried.attempts.push(record);
        if (record.ok) {
          return {
            ...attempt,
            ...(structured ? { structured } : {}),
            backend: lane.backend,
            lane: lane.id,
            attempts: [...attempts],
          } as RoutedReasonResult;
        }
      }
      const summary = tried.attempts
        .map((entry) => `${entry.lane ?? entry.label}${entry.skipped ? ` skipped=${entry.skipped}` : ` ${entry.failureKind ?? "failed"}${entry.error ? `: ${entry.error}` : ""}`}`)
        .join(" | ");
      return {
        ...emptyResult(),
        ok: false,
        error: `every reasoning lane failed — ${summary}`,
        durationMs: 0,
        backend: null,
        attempts: [...attempts],
      } as RoutedReasonResult;
    }
    const available = await registry.available();
    const availableNames = new Set(available.map((provider) => provider.name));
    const result: RoutedReasonResult = { ...emptyResult(), backend: null, attempts: [] };

    for (const id of order) {
      const meta = BACKEND_META[id];
      if (!allowCloud && id !== "local") {
        // A rung that was never tried is still part of the record. Leaving it out
        // made the ledger claim fewer rungs existed than the policy has.
        const skipped: ReasoningAttempt = {
          at: new Date().toISOString(),
          backend: id,
          label: meta.label,
          model: "",
          ok: false,
          durationMs: 0,
          chars: 0,
          skipped: "policy allowCloud=false (zero-credential path only)",
        };
        attempts.push(skipped);
        result.attempts.push(skipped);
        continue;
      }
      if (!availableNames.has(meta.label)) {
        const skipped: ReasoningAttempt = {
          at: new Date().toISOString(),
          backend: id,
          label: meta.label,
          model: "",
          ok: false,
          durationMs: 0,
          chars: 0,
          skipped: registry.isInCooldown(meta.label)
            ? `in failure cooldown: ${registry.failure(meta.label)?.reason ?? "unknown"}`
            : "not available",
        };
        attempts.push(skipped);
        result.attempts.push(skipped);
        continue;
      }

      let attempt: ReasonResult & { installedModels?: string[]; bundled?: boolean };
      if (id === "local") {
        attempt = await reasonLocal(request);
      } else {
        const reasoner = (cloudReasoners[id as "groq" | "openrouter"] ??= createCloudReasoner(
          id as "groq" | "openrouter",
        ));
        attempt = await reasoner({ ...request, timeoutMs: request.timeoutMs ?? cloudTimeoutMs });
      }

      const structured =
        request.expect === "json" && attempt.ok
          ? validateStructured(attempt.text)
          : undefined;

      const record: ReasoningAttempt = {
        at: new Date().toISOString(),
        backend: id,
        label: meta.label,
        model: attempt.model,
        ok: attempt.ok && (structured ? structured.valid : true),
        durationMs: attempt.durationMs,
        chars: attempt.text.length,
        ...(attempt.error ? { error: attempt.error } : {}),
        ...(attempt.failureKind ? { failureKind: attempt.failureKind } : {}),
        ...(attempt.finishReason ? { finishReason: attempt.finishReason } : {}),
        ...(attempt.truncated ? { truncated: true } : {}),
        ...(attempt.streamInterrupted ? { streamInterrupted: true } : {}),
        ...(structured ? { structured } : {}),
        ...(attempt.installedModels ? { installedModels: attempt.installedModels } : {}),
        ...(attempt.bundled ? { bundled: true } : {}),
        ...(attempt.constrained ? { constrained: true } : {}),
      };

      if (record.ok) {
        registry.markSuccess(meta.label, attempt.usage);
        attempts.push(record);
        return {
          ...attempt,
          ...(structured ? { structured } : {}),
          backend: id,
          attempts: [...attempts],
        } as RoutedReasonResult;
      }

      if (structured && !structured.valid) {
        record.error = `structured output invalid (${structured.error})`;
      }
      registry.markFailure(meta.label, record.error ?? "unknown failure");
      attempts.push(record);
      result.attempts.push(record);
    }

    const summary = result.attempts
      .map((entry) => `${entry.label}${entry.skipped ? ` skipped=${entry.skipped}` : ` ${entry.failureKind ?? "failed"}${entry.error ? `: ${entry.error}` : ""}`}`)
      .join(" | ");
    return {
      ...emptyResult(),
      ok: false,
      error: `every reasoning rung failed — ${summary}`,
      durationMs: 0,
      backend: null,
      attempts: [...attempts],
    } as RoutedReasonResult;
  };

  return {
    reason,
    ledger: () => [...attempts],
    describe: async () => {
      const probed = await probe();
      const runtime = bundled();
      return {
        policy: {
          order,
          lanes,
          localBaseUrl,
          localModel,
          localTimeoutMs,
          cloudTimeoutMs,
          allowCloud,
          localRuntime: policy.localRuntime ?? "auto",
        },
        providers: order.map((id) => {
          const meta = BACKEND_META[id];
          return {
            backend: id,
            name: meta.label,
            priority: meta.priority,
            requiresApiKey: meta.requiresApiKey,
            credentials: meta.requiresApiKey
              ? resolveProviderCredentials(id as "groq" | "openrouter").credentials.length
              : 1,
            inCooldown: registry.isInCooldown(meta.label),
            ...(registry.failure(meta.label)?.reason
              ? { lastFailure: registry.failure(meta.label)?.reason as string }
              : {}),
          };
        }),
        localModels: probed.modelIds,
        bundled: runtime ? await runtime.status() : null,
      };
    },
  };
}

function emptyResult(): ReasonResult {
  return { ok: false, text: "", provider: "", model: "", durationMs: 0 };
}
