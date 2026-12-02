/**
 * ==========================================================
 * LÉLU — INTERNAL ENGINEERING REASONER
 *
 * LÉLU's internal engineering workflow needs to reason about her
 * own source from INSIDE her runtime, with no browser and no signed-
 * in page. This is that seam and nothing else.
 *
 * WHICH PROVIDER, AND WHY IT IS THIS SHAPE
 *
 * It uses LÉLU's existing free Groq configuration and nothing else:
 *
 *   • the credential chain is hers (`resolveProviderCredentials("groq")`,
 *     the same GROQ_API_KEY / _1.._n slots the browser provider uses);
 *   • the endpoint is hers (`endpointUrl("groq", …)`, so an operator who
 *     redirects Groq through the registry moves this path too);
 *   • the model is hers (`resolveModel("groq")`).
 *
 * It does not import the browser provider CLASS. Measured, not assumed:
 * `vite.config.ts` and `server.ts` are compiled by tsconfig.node.json and
 * the plugin code runs as plain Node, so a module imported from a plugin is
 * bundled statically — a runtime `import()` is not. The provider stack uses
 * extensionless relative imports and parameter properties, which Node's ESM
 * resolver and the Node project's `erasableSyntaxOnly` rule reject. Pulling
 * the class in would either break the server build or force a rewrite of a
 * dozen unrelated provider files. What is shared here instead is every piece
 * of configuration and the OpenAI-compatible request the provider itself
 * sends; only the ~40 lines of HTTP plumbing are local.
 *
 * No Anthropic path exists here, no paid API is called, no LangChain or
 * LangGraph is involved, and no dependency was added. The provider that
 * answered and the model that answered are returned, so attribution names
 * them instead of assuming.
 * ==========================================================
 */

import { resolveProviderCredentials } from "../model/ProviderCredentials.ts";
import { resolveModel } from "../ProviderModels.ts";
import { endpointUrl } from "../Endpoints.ts";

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
}

export type ReasonFn = (request: ReasonRequest) => Promise<ReasonResult>;

/** The provider this module is allowed to talk to. Nothing else is reachable. */
export const INTERNAL_REASONING_PROVIDER = "groq" as const;
export const INTERNAL_REASONING_PROVIDER_LABEL = "Groq";

const REQUEST_TIMEOUT_MS = 60_000;

interface GroqReply {
  model?: string;
  choices?: Array<{ message?: { content?: unknown }; finish_reason?: unknown }>;
  usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
  error?: { message?: unknown };
}

function count(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** A status worth trying another credential for: quota, auth, payload size. */
function isKeySpecificRefusal(status: number): boolean {
  return status === 401 || status === 403 || status === 413 || status === 429;
}

/**
 * The production reasoning function: LÉLU's free Groq provider.
 *
 * Keys are tried in the order her credential chain returns them, and only a
 * refusal that is specific to ONE key moves to the next one — a 5xx or a
 * malformed request is reported, not retried into a longer outage.
 */
export const groqReasoner: ReasonFn = async (request) => {
  const started = Date.now();
  const model = resolveModel(INTERNAL_REASONING_PROVIDER);
  const credentials = resolveProviderCredentials(INTERNAL_REASONING_PROVIDER).credentials;
  const fail = (error: string): ReasonResult => ({
    ok: false,
    text: "",
    provider: INTERNAL_REASONING_PROVIDER_LABEL,
    model,
    durationMs: Date.now() - started,
    error,
  });

  if (credentials.length === 0) {
    return fail(
      `Groq is not configured in this runtime: no ${INTERNAL_REASONING_PROVIDER.toUpperCase()}_API_KEY is set.`,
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
    ...(request.reasoningEffort ? { reasoning_effort: request.reasoningEffort } : {}),
  });

  let lastRefusal = "";
  for (const credential of credentials) {
    let response: Response;
    try {
      response = await fetch(endpointUrl(INTERNAL_REASONING_PROVIDER, "chat/completions"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          // Direct server-side call: the real header. The value is never
          // returned, logged or attached to an error.
          Authorization: `Bearer ${credential.key}`,
        },
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      return fail(
        `Groq could not be reached: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    if (response.ok) {
      let reply: GroqReply;
      try {
        reply = (await response.json()) as GroqReply;
      } catch {
        return fail("Groq replied with a body that is not JSON.");
      }
      const text = reply.choices?.[0]?.message?.content;
      if (typeof text !== "string" || text.trim().length === 0) {
        return fail("Groq returned no usable text.");
      }
      const finishReason =
        typeof reply.choices?.[0]?.finish_reason === "string"
          ? (reply.choices[0].finish_reason as string)
          : undefined;
      return {
        ok: true,
        text,
        provider: INTERNAL_REASONING_PROVIDER_LABEL,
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
      .then((value) => (value as GroqReply)?.error?.message)
      .catch(() => undefined);
    lastRefusal =
      `Groq replied ${response.status}` +
      (typeof upstream === "string" && upstream ? `: ${upstream}` : "");
    if (!isKeySpecificRefusal(response.status)) return fail(lastRefusal);
  }

  return fail(
    `${lastRefusal || "Groq refused every configured credential"}. ` +
      `${credentials.length} configured credential(s) were tried.`,
  );
};
