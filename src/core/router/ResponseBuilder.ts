/**
 * ==========================================================
 * LÉLU
 * RESPONSE BUILDER
 * ==========================================================
 */

import type {
  AIResponse,
} from "../../providers/AIProvider";

import type {
  KnowledgeResult,
} from "../../providers/Provider";

export default class ResponseBuilder {

  /**
   * Build a response from research results — a compact,
   * source-attributed digest (used when no AI provider is
   * reachable to synthesize the retrieved data).
   */
  public fromResearch(
    results: KnowledgeResult[],
    started: number,
    attempted?: Array<{ provider: string; error?: string }>,
  ): AIResponse {

    if (results.length === 0) {

      // Explicit live-retrieval failure — reached only after every
      // applicable provider was genuinely attempted and produced
      // nothing usable. Never fabricate; never a generic chat answer.
      // The message names the actual providers + outcomes so the
      // failure is auditable, not a blanket "no results" claim.
      const attempts = attempted?.filter((item) => item && item.provider) ?? [];
      const detail =
        attempts.length > 0
          ? attempts
              .map((item) => `${item.provider}${item.error ? ` — ${item.error}` : " — 0 results"}`)
              .join("; ")
          : "no knowledge provider matched this request";
      return {
        text: `I tried every applicable knowledge source for that and none returned usable results. Here's what was actually attempted: ${detail}. I won't guess at current information — give me a moment and ask again, or try a more specific topic.`,
        provider: "research",
        model: "knowledge",
        processingTime: Date.now() - started,
        metadata: { count: 0, offline: true, retrievalFailed: true, attempted: attempts },
      };

    }

    const text =
      results
        .slice(0, 6)
        .map((result, index) => {
          const content = (result.content ?? "").replace(/\s+/g, " ").trim();
          const excerpt = content.length > 180 ? `${content.slice(0, 179)}…` : content;
          return `${index + 1}. ${result.title}${excerpt ? ` — ${excerpt}` : ""}${result.source ? ` (source: ${result.source})` : ""}${result.url ? `\n   ${result.url}` : ""}`;
        })
        .join("\n\n");

    return {
      text: `Here's what I found:\n\n${text}`,
      provider: "research",
      model: "knowledge",
      processingTime: Date.now() - started,
      metadata: { count: results.length, offline: true, research: true },
    };

  }

  /**
   * Build an offline response.
   */
  public offline(
    started: number,
  ): AIResponse {

    return {
      text: "No model provider answered just now — they are out of quota, rate limited, or unreachable. The app is still online, and my memory, tools and history still work. Try asking \"who are you\", \"who am I\", or about something we've discussed, and ask me again in a moment.",
      provider: "offline",
      model: "offline",
      processingTime: Date.now() - started,
      metadata: {
        success: false,
        reason: "all-ai-providers-failed",
        offline: true,
        identity: true,
        memory: true,
      },
    };

  }

}
