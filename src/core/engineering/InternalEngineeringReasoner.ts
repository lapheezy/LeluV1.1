/**
 * ==========================================================
 * LÉLU — INTERNAL ENGINEERING REASONER
 *
 * LÉLU's internal engineering workflow needs to reason about
 * her own source from INSIDE her runtime, with no browser and no signed-
 * in page. This is that seam and nothing else.
 *
 * WHICH PROVIDER, AND WHY IT IS THIS SHAPE
 *
 * H1.8 hardcoded ONE provider here (Groq) and that single rung became the
 * mission's single point of failure: when its daily token budget ran out,
 * her engineering stopped, and nothing else could answer. H1.9 turns this
 * seam into a factory over the providers her registry already authorises,
 * so a second rung exists and the choice is configuration, not source:
 *
 *   • the credential chain is hers (`resolveProviderCredentials(id)`, the
 *     same GROQ_API_KEY / OPENROUTER_API_KEY / _1.._n slots the browser
 *     provider uses);
 *   • the endpoint is hers (`endpointUrl(id, …)`, so an operator who
 *     redirects a provider through the registry moves this path too);
 *   • the model is hers (`resolveModel(id)`);
 *   • the failure CLASS is the registry's own (`classifyProviderFailure`),
 *     so "quota-exhausted" means the same thing here as in the chain.
 *
 * It does not import the browser provider CLASSES. Measured, not assumed:
 * `vite.config.ts` and `server.ts` are compiled by tsconfig.node.json and
 * the plugin code runs as plain Node, so a module imported from a plugin is
 * bundled statically — a runtime `import()` is not. The provider stack uses
 * extensionless relative imports and parameter properties, which Node's ESM
 * resolver and the Node project's `erasableSyntaxOnly` rule reject. Pulling
 * those classes in would either break the server build or force a rewrite of
 * a dozen unrelated provider files. What is shared here instead is every
 * piece of configuration, the registry's classification, and the
 * OpenAI-compatible request the providers themselves send; only the ~40
 * lines of HTTP plumbing are local.
 *
 * No Anthropic path exists here, no paid API is called, no LangChain or
 * LangGraph is involved, and no dependency was added. The provider that
 * answered and the model that answered are returned, so attribution names
 * them instead of assuming.
 * ==========================================================
 */

import {
  resolveProviderCredentials,
  type CredentialProviderId,
} from "../model/ProviderCredentials.ts";
import { resolveModel } from "../ProviderModels.ts";
import { endpointUrl, type EndpointId } from "../Endpoints.ts";
import {
  classifyProviderFailure,
  type ProviderFailureKind,
} from "../AIProviderRegistry.ts";

export interface ReasonRequest {
  system: string;
  prompt: string;
  maxTokens?: number;
  temperature?: number;
  /**
   * Measured need: this model reasons before it answers, and that hidden
   * reasoning is charged against `max_tokens`. A structured reply (a JSON
   * object with required fields) was being cut off mid-object with
   * `finish_reason: length` while only ~1.9k characters had been produced.
   * A caller that needs a compact structured answer can ask for less
   * reasoning; callers that reason about code leave it unset and get the
   * model's default.
   */
  reasoningEffort?: "low" | "medium" | "high";
  /**
   * Pin the model for this request. Used to measure two local models against
   * the same prompt without editing configuration between runs.
   */
  model?: string;
  /**
   * Ask for a reply that must be machine-readable. The router validates it and
   * records the verdict; a caller that needs JSON must never have to guess
   * whether it got any.
   */
  expect?: "json" | "text";
  /**
   * Ask for an incremental reply. Only backends that really stream honour it;
   * a backend that cannot stream answers whole and says so in its attempt.
   */
  stream?: boolean;
  /** Bound for this request. Clamped by the backend's own ceiling. */
  timeoutMs?: number;
  /**
   * Per-rung model and token cap (part 18). A router applies the allowance of
   * the rung it is about to ask, including fallback rungs, so one rung's model
   * or affordable tokens never leak into another rung.
   */
  rungs?: Partial<Record<"groq" | "openrouter", { model?: string | null; maxTokens?: number | null }>>;
}

export interface ReasonResult {
  ok: boolean;
  text: string;
  provider: string;
  model: string;
  durationMs: number;
  error?: string;
  /**
   * The provider's own completion metadata. Kept so a failure can be
   * classified instead of guessed at: `length` means the reply was cut off by
   * the token budget, which is a different problem from prose that is not
   * JSON, and a different problem again from a provider error.
   */
  finishReason?: string;
  usage?: { promptTokens: number | null; completionTokens: number | null };
  /** Convenience: the provider said it stopped because of a length limit. */
  truncated?: boolean;
  /**
   * Why this attempt failed, in the registry's own vocabulary. Absent on
   * success, so nothing downstream has to infer it from the message.
   */
  failureKind?: ProviderFailureKind;
  /**
   * Streaming stopped before the provider finished. `text` holds whatever
   * really arrived — a partial answer is still usable evidence, and throwing
   * it away would turn an interruption into a total loss.
   */
  streamInterrupted?: boolean;
}

export type ReasonFn = (request: ReasonRequest) => Promise<ReasonResult>;

/** The provider H1.8 could reach. Kept as the default for existing callers. */
export const INTERNAL_REASONING_PROVIDER = "groq" as const;
export const INTERNAL_REASONING_PROVIDER_LABEL = "Groq";

const DEFAULT_REQUEST_TIMEOUT_MS = 60_000;

/** OpenRouter's default reasoning model needs room for hidden thinking AND text. */
const OPENROUTER_DEFAULT_OUTPUT_TOKENS = 6_000;
const MAX_RETRY_OUTPUT_TOKENS = 16_000;

interface CloudReply {
  model?: string;
  choices?: Array<{ message?: { content?: unknown }; finish_reason?: unknown }>;
  usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
  error?: { message?: unknown };
}

/** One authorised cloud rung of the reasoning chain. */
export interface CloudReasoningBackend {
  readonly id: CredentialProviderId;
  readonly label: string;
  readonly endpoint: EndpointId;
  /**
   * Whether this provider accepts an OpenAI-style `reasoning_effort`.
   * Measured: Groq does; sending an unknown field to a provider that does not
   * document it is a 400 waiting to happen, so it is omitted there rather
   * than risked.
   */
  readonly acceptsReasoningEffort: boolean;
}

/** The cloud rungs, in the order H1.9's policy prefers them. */
export const CLOUD_REASONING_BACKENDS: readonly CloudReasoningBackend[] =
  Object.freeze([
    {
      id: "groq",
      label: "Groq",
      endpoint: "groq",
      acceptsReasoningEffort: true,
    },
    {
      id: "openrouter",
      label: "OpenRouter",
      endpoint: "openrouter",
      /*
       * MEASURED in part 11, not assumed: OpenRouter's own catalogue lists
       * `reasoning_effort` in the supported parameters of every free model this
       * seam uses (nemotron-3-ultra, its lightning and nano siblings), and a
       * live call with `reasoning_effort: "low"` answered 200 with content
       * (`logs/part11-openrouter-effort.txt`). Without it, the same model spent
       * a whole 6,000-token budget on hidden reasoning and returned an empty
       * choice with `finish_reason: length`.
       */
      acceptsReasoningEffort: true,
    },
  ]);

function count(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** A status worth trying another credential for: quota, auth, payload size. */
function isKeySpecificRefusal(status: number): boolean {
  return status === 401 || status === 403 || status === 413 || status === 429;
}

function backendFor(id: CredentialProviderId): CloudReasoningBackend {
  const found = CLOUD_REASONING_BACKENDS.find((backend) => backend.id === id);
  if (!found)
    throw new Error(`Provider "${id}" is not an authorised reasoning rung.`);
  return found;
}

/**
 * The production cloud reasoning function for one provider.
 *
 * Keys are tried in the order her credential chain returns them, and only a
 * refusal that is specific to ONE key moves to the next one — a 5xx or a
 * malformed request is reported, not retried into a longer outage.
 */
export function createCloudReasoner(id: CredentialProviderId): ReasonFn {
  const backend = backendFor(id);
  return async (request) => {
    const started = Date.now();
    const model =
      request.model?.trim() ||
      resolveModel(backend.id as "groq" | "openrouter");
    const credentials = resolveProviderCredentials(backend.id).credentials;
    const fail = (error: string, extra: Partial<ReasonResult> = {}): ReasonResult => ({
      ok: false,
      text: "",
      provider: backend.label,
      model,
      durationMs: Date.now() - started,
      error,
      failureKind: classifyProviderFailure(error),
      ...extra,
    });

    if (credentials.length === 0) {
      return fail(
        `${
          backend.label
        } is not configured in this runtime: no ${backend.id.toUpperCase()}_API_KEY is set.`
      );
    }

    /*
     * H1.21H part 9: a reasoning model is charged for its hidden thinking out
     * of `max_tokens`. Measured live on OpenRouter: HTTP 200, one choice, a
     * present message, and `finish_reason: length` with no content at all —
     * the whole budget went to reasoning. The reply is not "unusable"; it was
     * starved. So the budget is a parameter, and one retry doubles it.
     */
    const defaultTokens = backend.id === "openrouter" ? OPENROUTER_DEFAULT_OUTPUT_TOKENS : 1_200;
    const reasoningEffort = request.reasoningEffort ?? (backend.id === "openrouter" ? "low" : undefined);
    const bodyFor = (tokens: number) =>
      JSON.stringify({
        model,
        messages: [
          { role: "system", content: request.system },
          { role: "user", content: request.prompt },
        ],
        temperature: request.temperature ?? 0,
        max_tokens: tokens,
        stream: false,
        ...(reasoningEffort && backend.acceptsReasoningEffort
          ? { reasoning_effort: reasoningEffort }
          : {}),
      });
    const timeoutMs = Math.max(
      1_000,
      Math.min(request.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS, 300_000)
    );

    let lastRefusal = "";
    for (const credential of credentials) {
      let maxTokens = request.maxTokens ?? defaultTokens;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        let response: Response;
        try {
          response = await fetch(
            endpointUrl(backend.endpoint, "chat/completions"),
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
                /*
                 * H1.21H: Groq sits behind Cloudflare, and a request with no
                 * User-Agent is answered `403 error code: 1010` — every run died
                 * at the reasoning step while the key was fine. The browser's
                 * stack sends one on its own; Node does not, so this path says
                 * who it is.
                 */
                "User-Agent":
                  "LELU-Engineering/1.0 (+https://github.com/lapheezy/LeluV1.1)",
                // Direct server-side call: the real header. The value is never
                // returned, logged or attached to an error.
                Authorization: `Bearer ${credential.key}`,
              },
              body: bodyFor(maxTokens),
              signal: AbortSignal.timeout(timeoutMs),
            }
          );
        } catch (error) {
          return fail(
            `${backend.label} could not be reached: ${
              error instanceof Error ? error.message : String(error)
            }`
          );
        }

        /*
         * H1.21H part 9: "returned no usable text" was a dead end — nobody could
         * say what the provider really sent. Every refusal below now names the
         * HTTP status, the model asked for, and the first 500 characters of the
         * body. A 429 free-tier limit is named as a limit, with its reset time,
         * not as an unknown failure.
         */
        const rawBody = await response.text().catch(() => "");
        if (response.ok) {
          let reply: CloudReply;
          try {
            reply = JSON.parse(rawBody) as CloudReply;
          } catch {
            return fail(
              `${
                backend.label
              } replied HTTP 200 with a body that is not JSON (model ${model}): ${rawBody.slice(
                0,
                500
              )}`
            );
          }
          const text = reply.choices?.[0]?.message?.content;
          if (typeof text !== "string" || text.trim().length === 0) {
            const finishReason =
              typeof reply.choices?.[0]?.finish_reason === "string"
                ? (reply.choices[0].finish_reason as string)
                : "none";
            const choice = reply.choices?.[0];
            const hasChoice = choice !== undefined;
                      /*
           * Starved by its own reasoning. A bigger budget does not help — a
           * 12k reply starves too — so this is named, and the caller is told
           * to ask again with ONE edit and a smaller budget instead.
           */

            const spent = count(reply.usage?.completion_tokens);
            const promptTokens = count(reply.usage?.prompt_tokens);
            /*
             * PART 25: an empty answer is retried ONCE inside the same provider
             * with a larger output budget. Only after that does the failure
             * surface, so the existing router falls through to the next
             * configured rung.
             */
            if (attempt === 0) {
              maxTokens = Math.min(MAX_RETRY_OUTPUT_TOKENS, Math.max(maxTokens * 2, maxTokens + 1_000));
              continue;
            }
            return fail(
              `${backend.label} replied HTTP 200 with an empty choice after one retry (model ${model}, ` +
                `model answered ${reply.model ?? "unnamed"}, choices ${
                  reply.choices?.length ?? 0
                }, ` +
                `finish_reason ${finishReason}, message ${
                  hasChoice ? "present" : "missing"
                }, spent ${spent ?? "unknown"} completion token(s) of ${
                  maxTokens
                } requested): ` +
                rawBody.slice(0, 500),
              {
                model: typeof reply.model === "string" && reply.model ? reply.model : model,
                finishReason,
                truncated: finishReason === "length",
                usage: { promptTokens, completionTokens: spent },
              },
            );
          }
          const finishReason =
            typeof reply.choices?.[0]?.finish_reason === "string"
              ? (reply.choices[0].finish_reason as string)
              : undefined;
          return {
            ok: true,
            text,
            provider: backend.label,
            model:
              typeof reply.model === "string" && reply.model
                ? reply.model
                : model,
            durationMs: Date.now() - started,
            ...(finishReason ? { finishReason } : {}),
            usage: {
              promptTokens: count(reply.usage?.prompt_tokens),
              completionTokens: count(reply.usage?.completion_tokens),
            },
            truncated: finishReason === "length",
          };
        }

        let upstream: string | undefined;
        try {
          upstream = (JSON.parse(rawBody) as CloudReply)?.error?.message as
            | string
            | undefined;
        } catch {
          upstream = undefined;
        }
        const resetHeader = response.headers.get("x-ratelimit-reset");
        const resetAt = Number(resetHeader);
        const resetNote =
          Number.isFinite(resetAt) && resetAt > 0
            ? ` (limit resets ${new Date(
                resetAt < 1e12 ? resetAt * 1000 : resetAt
              ).toISOString()})`
            : "";
        lastRefusal =
          `${backend.label} replied ${response.status} for model ${model}` +
          (typeof upstream === "string" && upstream
            ? `: ${upstream}`
            : `: ${rawBody.slice(0, 500)}`) +
          resetNote;
        if (!isKeySpecificRefusal(response.status)) return fail(lastRefusal);
        break;
      }
    }

    return fail(
      `${
        lastRefusal || `${backend.label} refused every configured credential`
      }. ` + `${credentials.length} configured credential(s) were tried.`
    );
  };
}

/** The provider H1.8 used: LÉLU's free Groq account. */
export const groqReasoner: ReasonFn = createCloudReasoner("groq");

/**
 * The second cloud rung. An account-wide daily quota is a per-PROVIDER fact,
 * so a different provider is a different budget — the same reason
 * `AIProviderRegistry` keeps one cooldown per provider.
 */
export const openRouterReasoner: ReasonFn = createCloudReasoner("openrouter");
