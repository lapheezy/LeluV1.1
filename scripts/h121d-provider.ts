/**
 * ==========================================================
 * LÉLU — H1.21D PROVIDER (shared by the proposal and the run)
 *
 * One real inference path for the cultural-fluency mission. No
 * mock, no offline composer: if no credential is present the
 * caller must fail rather than produce a "conversation".
 *
 * The pacer is part of the measurement. Groq enforces tokens per
 * minute, and a run that ignores it dies half way through with a
 * 429, leaving a comparison that looks like behaviour but is a
 * quota artifact.
 * ==========================================================
 */

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ProviderReply {
  text: string;
  provider: string;
  model: string;
  finishReason: string | null;
  usage: { promptTokens: number; completionTokens: number; totalTokens: number } | null;
  latencyMs: number;
}

export function groqKeys(): string[] {
  const single = [process.env.GROQ_API_KEY_1, process.env.GROQ_API_KEY_2, process.env.GROQ_API_KEY_3];
  const listed = (process.env.GROQ_API_KEYS ?? "").split(",").map((value) => value.trim());
  return [...single, ...listed].filter((value): value is string => Boolean(value && value.length > 10));
}

const TOKEN_CEILING = 6600;
const window: { at: number; tokens: number }[] = [];

function estimateTokens(messages: readonly ChatMessage[], maxTokens: number): number {
  const characters = messages.reduce((sum, message) => sum + message.content.length, 0);
  return Math.ceil(characters / 4) + maxTokens;
}

async function pace(tokens: number): Promise<void> {
  for (;;) {
    const now = Date.now();
    while (window.length > 0 && now - window[0]!.at > 60_000) window.shift();
    const used = window.reduce((sum, entry) => sum + entry.tokens, 0);
    if (used + tokens <= TOKEN_CEILING || window.length === 0) {
      window.push({ at: now, tokens });
      return;
    }
    const oldest = window[0]!.at;
    const waitMs = Math.max(1000, 60_500 - (now - oldest));
    await new Promise((resume) => setTimeout(resume, waitMs));
  }
}

export interface GroqChatOptions {
  model: string;
  budget: number;
  temperature?: number;
  reasoningEffort?: "low" | "medium" | "high";
}

/**
 * A chat function with a hard call budget. The budget is counted
 * before the request, so an exhausted run stops instead of
 * silently changing the sample size.
 */
export function makeGroqChat(options: GroqChatOptions): {
  chat: (messages: readonly ChatMessage[], maxTokens: number) => Promise<ProviderReply>;
  calls: () => number;
} {
  const keys = groqKeys();
  if (keys.length === 0) {
    throw new Error("No Groq credential in this environment. Nothing was run.");
  }
  let keyIndex = 0;
  let calls = 0;

  const chat = async (messages: readonly ChatMessage[], maxTokens: number): Promise<ProviderReply> => {
    if (calls >= options.budget) throw new Error(`Call budget of ${options.budget} exhausted.`);
    calls += 1;
    await pace(estimateTokens(messages, maxTokens));

    let lastError = "unknown error";
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const key = keys[keyIndex % keys.length]!;
      const startedAt = Date.now();
      try {
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
          body: JSON.stringify({
            model: options.model,
            messages,
            max_tokens: maxTokens,
            temperature: options.temperature ?? 0.6,
            reasoning_effort: options.reasoningEffort ?? "low",
          }),
        });
        const latencyMs = Date.now() - startedAt;
        if (response.status === 429 || response.status >= 500) {
          lastError = `HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`;
          keyIndex += 1;
          await new Promise((resume) => setTimeout(resume, 20_000 + 5_000 * attempt));
          continue;
        }
        if (!response.ok) {
          const body = await response.text();
          lastError = `HTTP ${response.status}: ${body.slice(0, 300)}`;
          // gpt-oss sometimes emits a tool call even when no tool is offered.
          // That is a generation artifact, not an answer, so it is retried
          // rather than scored as behaviour.
          if (body.includes("tool_use_failed")) {
            keyIndex += 1;
            await new Promise((resume) => setTimeout(resume, 1_000));
            continue;
          }
          break;
        }
        const payload = (await response.json()) as {
          choices?: { message?: { content?: string }; finish_reason?: string }[];
          model?: string;
          usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
        };
        const text = payload.choices?.[0]?.message?.content?.trim() ?? "";
        const finishReason = payload.choices?.[0]?.finish_reason ?? null;
        if (text.length === 0) {
          lastError = "Provider returned no text.";
          keyIndex += 1;
          continue;
        }
        const actualTokens = payload.usage?.total_tokens ?? 0;
        if (actualTokens > 0 && window.length > 0) {
          window[window.length - 1] = { at: Date.now(), tokens: actualTokens };
        }
        return {
          text,
          provider: "groq",
          model: payload.model ?? options.model,
          finishReason,
          usage: payload.usage
            ? {
                promptTokens: payload.usage.prompt_tokens ?? 0,
                completionTokens: payload.usage.completion_tokens ?? 0,
                totalTokens: payload.usage.total_tokens ?? 0,
              }
            : null,
          latencyMs,
        };
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        await new Promise((resume) => setTimeout(resume, 700 * (attempt + 1)));
      }
    }
    throw new Error(`Provider failed after retries: ${lastError}`);
  };

  return { chat, calls: () => calls };
}
