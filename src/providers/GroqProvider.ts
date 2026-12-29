/**
 * ==========================================================
 * LÉLU
 * GROQ PROVIDER
 * ==========================================================
 */

import type AIProvider from "./AIProvider";
import { DEFAULT_OUTPUT_TOKENS } from "./AIProvider";
import type { AIRequest, AIResponse, AIProviderHealth } from "./AIProvider";
import { contextMessages } from "./contextMessages";
import {
  extractOpenAIToolCalls,
  extractOpenAIText,
  describeEmptyChoice,
  isTruncating,
  openAIToolPayload,
  toOpenAIMessages,
  trailingUserTurn,
  readOpenAIStream,
  streamedCompletionAnswer,
  EmptyCompletionError,
} from "./openaiTools";
import { leluSystemPrompt } from "./LeluSystemPrompt";
import { endpointUrl } from "../core/Endpoints";
import ProviderKeyRing from "../core/model/ProviderKeyRing";
import { primaryCredential } from "../core/model/ProviderCredentials";
import { authHeaders, isBrokered, providerConfigured } from "../core/model/BrokerTransport";
import { resolveModel } from "../core/ProviderModels";

export default class GroqProvider implements AIProvider {
  readonly name = "Groq";
  // After OpenRouter (2), before Cerebras (3). Anthropic took 1 when it
  // became the default (d11dc20), which left Groq tied with OpenRouter at 2
  // and their order decided by registration order. The owner chose
  // OpenRouter first — the order that was already in effect — so the tie
  // is broken here explicitly instead of by accident.
  readonly priority = 2.5;
  readonly enabled = true;
  readonly timeout = 30000;
  readonly requiresApiKey = true;
  readonly capabilities = ["chat", "reasoning", "fast", "memory"] as const;
  readonly supportsTools = true;

  private apiKey = "";
  private initialized = false;
  // Default and any override live in core/ProviderModels.ts.
  private model = resolveModel("groq");

  async initialize(): Promise<void> {
    this.model =
      resolveModel("groq");
    this.apiKey =
      primaryCredential("groq");

    this.initialized = true;

    console.info("[GroqProvider] Initialized", {
      hasKey: this.apiKey.length > 0,
      model: this.model,
    });
  }

  private selectModel(request: AIRequest): string {
    const requested = request.model?.trim() || this.model;

    if (!request.media?.length) {
      return requested;
    }

    const lower = requested.toLowerCase();
    if (lower.includes("vision") || lower.includes("llava")) {
      return requested;
    }

    // No dedicated vision model is guaranteed on every Groq account;
    // send the requested model and let the API report honestly.
    return requested;
  }

  private buildUserContent(
    request: AIRequest,
  ): string | Array<Record<string, unknown>> {
    if (!request.media?.length) {
      return request.prompt;
    }

    const parts: Array<Record<string, unknown>> = [];
    for (const media of request.media) {
      if (media.kind === "image" && media.dataUrl.startsWith("data:")) {
        parts.push({
          type: "image_url",
          image_url: { url: media.dataUrl },
        });
      }
    }
    parts.push({ type: "text", text: request.prompt });
    return parts;
  }

  async isAvailable(): Promise<boolean> {
    return (
      this.initialized && this.enabled && providerConfigured("groq", this.apiKey)
    );
  }

  async health(): Promise<AIProviderHealth> {
    const available = await this.isAvailable();
    let lastError: string | undefined;

    if (!this.initialized) {
      lastError = "Groq provider not initialized.";
    } else if (!isBrokered("groq") && !this.apiKey) {
      lastError = "Groq API key missing.";
    }

    return {
      available,
      initialized: this.initialized,
      lastChecked: Date.now(),
      lastError,
    };
  }

  canHandle(_input: string): boolean {
    return true;
  }

  /**
   * Send one payload, rotating across the configured Groq credentials.
   *
   * Free-tier capacity is per key, and this deployment may hold up to four.
   * A refusal that another credential can fix (401/403/429) cools THIS slot in
   * the ring and the next slot receives the same request; anything else is
   * returned to the caller to report exactly as it is. A brokered send keeps
   * its original single attempt — the server owns those credentials and the
   * browser has none to rotate.
   */
  private async post(payload: unknown, request: AIRequest): Promise<Response> {
    const broker = isBrokered("groq");
    const ring = ProviderKeyRing.for("groq");
    const slots = broker ? 1 : Math.max(1, Math.min(ring.size(), 4));
    let last: Response | null = null;
    let lastError: unknown;

    for (let attempt = 0; attempt < slots; attempt += 1) {
      const credential = broker ? null : ring.next();
      const key = credential?.key ?? this.apiKey;
      if (!key && !broker) break;
      try {
        const response = await fetch(endpointUrl("groq", "chat/completions"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            // Brokered: no credential leaves the browser — the server attaches
            // its own. Direct (server/tests): the real header.
            ...authHeaders("groq", key, (value) => ({ Authorization: `Bearer ${value}` })),
          },
          body: JSON.stringify(payload),
          signal: request.signal
            ? AbortSignal.any([request.signal, AbortSignal.timeout(this.timeout)])
            : AbortSignal.timeout(this.timeout),
        });
        if (response.ok) {
          if (credential) ring.markSuccess(credential.label);
          return response;
        }
        const reason = await response.clone().text().catch(() => "");
        const retryable = response.status === 401 || response.status === 403 || response.status === 429;
        if (credential) {
          ring.markFailure(credential.label, reason || `HTTP ${response.status}`);
        }
        if (retryable && ring.readyCount() > 0) {
          last = response;
          continue;
        }
        return response;
      } catch (error) {
        lastError = error;
        if (credential) {
          ring.markFailure(credential.label, error instanceof Error ? error.message : String(error));
        }
      }
    }

    if (last) return last;
    throw lastError ?? new Error("Groq: no usable credential.");
  }

  async generate(request: AIRequest): Promise<AIResponse> {
    const started = Date.now();

    if (!this.initialized) {
      throw new Error("Groq provider is not initialized.");
    }

    if (!isBrokered("groq") && !this.apiKey) {
      // Only a DIRECT send needs a key here; brokered requests carry
      // none by design, and refusing them would disable the provider
      // the broker can actually serve.
      throw new Error("Groq API key is missing.");
    }

    const messages = [
      {
        role: "system" as const,
        content: leluSystemPrompt(request, "groq"),
      },
      ...contextMessages(request),
      ...toOpenAIMessages(request.messages),
      ...trailingUserTurn(request, this.buildUserContent(request)),
    ];

    const payload = {
      model: this.selectModel(request),
      messages,
      ...openAIToolPayload(request),
      temperature: request.temperature ?? 0.7,
      // The reply's own budget is metered against Groq's TPM minute, so it is
      // always named rather than left to the provider's default.
      max_tokens: request.maxTokens ?? DEFAULT_OUTPUT_TOKENS,
      ...(request.stop?.length ? { stop: request.stop } : {}),
      // True token streaming whenever the caller wants progressive
      // output — no artificial pacing, raw provider chunks.
      ...(request.onDelta ? { stream: true } : {}),
    };

    let response: Response;

    try {
      response = await this.post(payload, request);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Groq network error: ${message}`);
    }

    if (payload.stream) {
      return await this.generateStreamed(response, started, payload.model, request.onDelta!);
    }

    const raw = await response.text();
    let data: Record<string, unknown> | null = null;

    if (raw.trim()) {
      try {
        data = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        data = null;
      }
    }

    if (!response.ok) {
      const apiMessage =
        (data?.error as Record<string, unknown>)?.message ||
        data?.message ||
        raw ||
        `HTTP ${response.status}`;
      throw new Error(`Groq failed ${response.status}: ${String(apiMessage)}`);
    }

    const choices = data?.choices as
      | Array<{ message?: Record<string, unknown>; finish_reason?: string }>
      | undefined;
    const content = extractOpenAIText(choices?.[0]);
    const toolCalls = extractOpenAIToolCalls(choices?.[0]);

    // A tool-call turn legitimately carries no text. Rejecting it as
    // "no usable content" would turn a valid tool request into a
    // provider failure and drop to the next provider for no reason.
    if ((typeof content !== "string" || !content.trim()) && toolCalls.length === 0) {
      throw new EmptyCompletionError(
        describeEmptyChoice("Groq", choices?.[0]),
        isTruncating(choices?.[0]?.finish_reason),
        choices?.[0]?.finish_reason,
      );
    }

    const processingTime = Date.now() - started;

    return {
      text: content.trim(),
      provider: this.name,
      model: payload.model,
      processingTime,
      ...(toolCalls.length ? { toolCalls } : {}),
      stopReason: choices?.[0]?.finish_reason,
      metadata: {
        usage: data?.usage,
        finishReason: choices?.[0]?.finish_reason,
        // A 200 is not the same as a whole answer: `length` means the output
        // budget ran out mid-sentence. Named here so nothing downstream — a
        // claim check, a report, the UI — has to parse the reason itself.
        truncated: isTruncating(choices?.[0]?.finish_reason),
      },
    };
  }

  /**
   * Consume an OpenAI-compatible SSE stream, invoking onDelta with the
   * ACCUMULATED text after every chunk. Throws on transport/API errors so
   * the provider fallback chain still engages normally.
   */
  private async generateStreamed(
    response: Response,
    started: number,
    model: string,
    onDelta: (accumulated: string) => void,
  ): Promise<AIResponse> {
    if (!response.ok || !response.body) {
      // Surface the API error through the normal error path so the next
      // provider in the fallback chain takes over.
      const raw = response.body ? await response.text() : "";
      let apiMessage = `HTTP ${response.status}`;
      try {
        const data = JSON.parse(raw) as Record<string, unknown>;
        apiMessage =
          ((data?.error as Record<string, unknown>)?.message as string) ||
          (data?.message as string) || raw || apiMessage;
      } catch {
        /* keep default message */
      }
      throw new Error(`Groq failed ${response.status}: ${apiMessage}`);
    }

    // Shared reader: assembles tool calls too. Groq's own kept only the
    // text, so a reply that called a tool arrived "empty" and was dropped
    // as a provider failure whenever tools were offered.
    let streamed: Awaited<ReturnType<typeof readOpenAIStream>>;
    try {
      streamed = await readOpenAIStream(response, "Groq", onDelta);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(message.startsWith("Groq stream interrupted") ? message : `Groq stream interrupted: ${message}`);
    }

    // An empty stream is classified, not collapsed: reasoning-only content is
    // a real answer (the non-streamed reader has always used it), and a
    // truncated one names its finish reason.
    const answer = streamedCompletionAnswer(this.name, streamed);

    return {
      text: answer.text,
      provider: this.name,
      model,
      processingTime: Date.now() - started,
      ...(streamed.toolCalls.length ? { toolCalls: streamed.toolCalls } : {}),
      stopReason: streamed.finishReason,
      metadata: {
        usage: streamed.usage,
        finishReason: streamed.finishReason,
        truncated: isTruncating(streamed.finishReason),
        streamed: true,
        ...(answer.fromReasoning ? { answerFromReasoning: true } : {}),
      },
    };
  }

  async shutdown(): Promise<void> {
    this.initialized = false;
    this.apiKey = "";
    console.info("[GroqProvider] Shutdown");
  }
}
