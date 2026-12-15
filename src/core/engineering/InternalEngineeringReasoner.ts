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

import { resolveProviderCredentials, type CredentialProviderId } from "../model/ProviderCredentials.ts";
import { resolveModel } from "../ProviderModels.ts";
import { endpointUrl, type EndpointId } from "../Endpoints.ts";
import { classifyProviderFailure, type ProviderFailureKind } from "../AIProviderRegistry.ts";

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
   * PART 35 — what this call is for, as the caller names it ("selection",
   * "range", "replacement", "repair", …). The router copies it into every
   * attempt record, so a ledger says which model answered WHICH question.
   */
  purpose?: string;
  /**
   * The JSON Schema the reply must satisfy, when the caller knows it.
   *
   * H1.33 measured why this exists: a 1.5B model wrote the right change and the
   * right test, then put the test file inside a backtick literal with REAL line
   * breaks, so the reply was not JSON at all (char 474) and nothing applied.
   * A backend that can constrain decoding (the bundled llama.cpp runtime via a
   * JSON-schema grammar) now shapes the reply while it is written; backends
   * that cannot simply answer without the constraint, and the caller's own
   * tolerant read still applies.
   */
  jsonSchema?: Record<string, unknown>;
}

export interface ReasonResult {
  ok: boolean;
  text: string;
  provider: string;
  model: string;
  durationMs: number;
  error?: string;
  /** PART 35 — the lane that answered, when the router was given lanes. */
  lane?: string;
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
   * The prompt did not fit the backend's context window and its middle was cut
   * before the call. Only a runtime that loads weights itself can hit this
   * (the bundled CPU runtime), and a run that was cut must say so.
   */
  promptTruncated?: boolean;
  /**
   * Decoding was constrained by a JSON-schema grammar. Absent on backends that
   * cannot constrain, so a caller never has to infer whether the shape was
   * enforced or merely hoped for.
   */
  constrained?: boolean;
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
export const CLOUD_REASONING_BACKENDS: readonly CloudReasoningBackend[] = Object.freeze([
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
    acceptsReasoningEffort: false,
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
  if (!found) throw new Error(`Provider "${id}" is not an authorised reasoning rung.`);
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
    const model = request.model?.trim() || resolveModel(backend.id as "groq" | "openrouter");
    const credentials = resolveProviderCredentials(backend.id).credentials;
    const fail = (error: string): ReasonResult => ({
      ok: false,
      text: "",
      provider: backend.label,
      model,
      durationMs: Date.now() - started,
      error,
      failureKind: classifyProviderFailure(error),
    });

    if (credentials.length === 0) {
      return fail(
        `${backend.label} is not configured in this runtime: no ${backend.id.toUpperCase()}_API_KEY is set.`,
      );
    }

    const body = JSON.stringify({
      model,
      messages: [
        { role: "system", content: request.system },
        { role: "user", content: request.prompt },
      ],
      temperature: request.temperature ?? 0,
      max_tokens: request.maxTokens ?? 1_200,
      stream: false,
      ...(request.reasoningEffort && backend.acceptsReasoningEffort
        ? { reasoning_effort: request.reasoningEffort }
        : {}),
    });
    const timeoutMs = Math.max(1_000, Math.min(request.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS, 300_000));

    let lastRefusal = "";
    for (const credential of credentials) {
      let response: Response;
      try {
        response = await fetch(endpointUrl(backend.endpoint, "chat/completions"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            // Direct server-side call: the real header. The value is never
            // returned, logged or attached to an error.
            Authorization: `Bearer ${credential.key}`,
          },
          body,
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        return fail(
          `${backend.label} could not be reached: ${error instanceof Error ? error.message : String(error)}`,
        );
      }

      if (response.ok) {
        let reply: CloudReply;
        try {
          reply = (await response.json()) as CloudReply;
        } catch {
          return fail(`${backend.label} replied with a body that is not JSON.`);
        }
        const text = reply.choices?.[0]?.message?.content;
        if (typeof text !== "string" || text.trim().length === 0) {
          return fail(`${backend.label} returned no usable text.`);
        }
        const finishReason =
          typeof reply.choices?.[0]?.finish_reason === "string"
            ? (reply.choices[0].finish_reason as string)
            : undefined;
        return {
          ok: true,
          text,
          provider: backend.label,
          model: typeof reply.model === "string" && reply.model ? reply.model : model,
          durationMs: Date.now() - started,
          ...(finishReason ? { finishReason } : {}),
          usage: {
            promptTokens: count(reply.usage?.prompt_tokens),
            completionTokens: count(reply.usage?.completion_tokens),
          },
          truncated: finishReason === "length",
        };
      }

      const upstream = await response
        .json()
        .then((value) => (value as CloudReply)?.error?.message)
        .catch(() => undefined);
      lastRefusal =
        `${backend.label} replied ${response.status}` +
        (typeof upstream === "string" && upstream ? `: ${upstream}` : "");
      if (!isKeySpecificRefusal(response.status)) return fail(lastRefusal);
    }

    return fail(
      `${lastRefusal || `${backend.label} refused every configured credential`}. ` +
        `${credentials.length} configured credential(s) were tried.`,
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
