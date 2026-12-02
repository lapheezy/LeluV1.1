/**
 * ==========================================================
 * LÉLU — DEFAULT CHAT MODEL REGISTRY
 *
 * Single source of truth for the DEFAULT CHAT MODEL ID of every
 * remote provider.
 *
 * WHY THIS EXISTS
 * ---------------
 * Each default used to be written three times: once as the
 * provider's field initializer, once again inside the same
 * provider's initialize(), and a third time in the health probe
 * in plugins/envApi.ts. Nothing kept the copies in agreement, and
 * they drifted exactly as you would expect:
 *
 *   - The health endpoint probed Groq with `llama-3.3-70b-versatile`
 *     long after that model was retired, so /api/provider-health
 *     reported Groq DOWN (404 model_not_found) while the provider
 *     itself — on `openai/gpt-oss-120b` — was answering normally.
 *     A green provider was being reported red.
 *   - Cerebras still defaulted to `llama-3.3-70b` and Fireworks to
 *     `llama-v3p1-70b-instruct`, neither of which those platforms
 *     serve any more. Both 404'd, so two of the four fallback rungs
 *     were dead and nothing noticed, because no probe covered them.
 *
 * A default model ID is not a secret and it is not a base URL — it
 * belongs with neither the credentials in Environment.ts nor the
 * hosts in Endpoints.ts, so it lives here, resolved the same way
 * both of those are.
 *
 * RESOLUTION
 * ----------
 * `resolveModel(id)` walks the standard four-rung chain via
 * resolveFirst() (VITE_-prefixed first at every rung), so an
 * operator can pin any provider to a different model without
 * touching source:
 *
 *   VITE_GROQ_MODEL / GROQ_MODEL, VITE_CEREBRAS_MODEL / …
 *
 * Runtimes that read configuration through their own env reader
 * rather than resolveFirst() — the health probe in envApi.ts — use
 * `defaultModel(id)` for the fallback and apply their own override
 * lookup in front of it.
 * ==========================================================
 */

import { resolveFirst } from "./resolveEnv.ts";

export interface ModelDefault {
  /** Environment names accepted as an override, in precedence order. */
  readonly names: readonly string[];
  /** The model used when nothing is configured. */
  readonly fallback: string;
  /** Why this ID and not another — read this before changing one. */
  readonly note: string;
}

/**
 * Verified live against each platform's own /models catalog and a
 * real completion. When a platform retires a model, change it HERE
 * and every caller follows.
 */
export const MODEL_DEFAULTS = {
  groq: {
    names: ["GROQ_MODEL"],
    fallback: "openai/gpt-oss-120b",
    note: "Groq's current production chat model; llama-3.3-70b-versatile was retired.",
  },
  /**
   * The local model LÉLU reasons with when no cloud provider is usable.
   *
   * H1.8 proved `qwen2.5-coder:1.5b` answers through Ollama; H1.9 installs it
   * plus `qwen2.5-coder:3b` and measures what each can actually do. The default
   * is the small one because it is the only model that fits this workspace's
   * RAM comfortably; an operator with more memory sets LOCAL_MODEL once and the
   * whole engineering path follows.
   */
  local: {
    names: ["LOCAL_MODEL", "OLLAMA_MODEL"],
    fallback: "qwen2.5-coder:1.5b",
    note:
      "Installed and measured in H1.9 through Ollama on CPU. 3b is stronger at structured plans " +
      "but ~2x slower; pin LOCAL_MODEL to switch.",
  },
  openrouter: {
    names: ["OPENROUTER_MODEL"],
    // Zero-spend policy (plugins/spendPolicy.ts): a concrete $0 ":free" model.
    // Verified 2026-11-14: correct tool_calls, usage.cost 0. Free models share
    // OpenRouter's daily free-request allowance; a paid model needs the user's
    // explicit authorization and is refused by the broker without it.
    fallback: "nvidia/nemotron-3-ultra-550b-a55b:free",
    note:
      "Was openai/gpt-4o-mini (paid). Earlier: a concrete, tool-capable model, verified live through the broker (200 with real " +
      "tool_calls). Was `openrouter/free`: an alias that routes to the free tier, which " +
      "answered every turn with 429 'free-models-per-day … credits to unlock 1000 free " +
      "model requests per day' while this same credential served openai/gpt-4o-mini " +
      "normally. An alias describes a price, not a capability, so it cannot be a default.",
  },
  cerebras: {
    names: ["CEREBRAS_MODEL"],
    fallback: "gpt-oss-120b",
    note: "Cerebras serves gpt-oss-120b / gemma-4-31b / qwen-3.8-27b; it no longer serves any llama.",
  },
  mistral: {
    names: ["MISTRAL_MODEL"],
    fallback: "mistral-large-latest",
    note: "Mistral's rolling alias — tracks their current large model.",
  },
  fireworks: {
    names: ["FIREWORKS_MODEL"],
    fallback: "accounts/fireworks/models/gpt-oss-120b",
    note: "Serverless, tool-capable, 131k context; llama-v3p1-70b-instruct is no longer deployed.",
  },
  fireworksCoding: {
    // The model Fireworks uses for CODING turns (engineering intent).
    // Ordinary chat keeps `fireworks` above.
    names: ["FIREWORKS_CODING_MODEL"],
    fallback: "accounts/fireworks/models/kimi-k3p1-pro",
    note:
      "Kimi K3.1 Pro: serverless, tool-capable, 1M context; verified live for streaming, tools, " +
      "multi-turn and a real repo edit (2026-11-05/06). Kimi K2.7 Code " +
      "(accounts/fireworks/models/kimi-k2p7-code) is Fireworks dedicated-deployment only " +
      "(supportsServerless=false) and 404s 'not deployed' without one; once deployed, set " +
      "FIREWORKS_CODING_MODEL to it.",
  },
  anthropic: {
    names: ["ANTHROPIC_MODEL"],
    fallback: "claude-opus-5-5",
    note: "Anthropic Messages API model id.",
  },
  gemini: {
    names: ["GEMINI_MODEL"],
    fallback: "gemini-2.0-flash",
    note: "Google's fast generateContent model.",
  },
  githubModels: {
    names: ["GITHUB_MODEL"],
    fallback: "openai/gpt-4o",
    note: "GitHub Models inference catalog id.",
  },
} as const satisfies Record<string, ModelDefault>;

export type ProviderModelId = keyof typeof MODEL_DEFAULTS;

/** The built-in default for a provider, ignoring any override. */
export function defaultModel(id: ProviderModelId): string {
  return MODEL_DEFAULTS[id].fallback;
}

/** The configured model for a provider, falling back to the default. */
export function resolveModel(id: ProviderModelId): string {
  const definition = MODEL_DEFAULTS[id];
  return resolveFirst(...definition.names) ?? definition.fallback;
}

/** Every default, for diagnostics that want to show what is in use. */
export function modelDiagnostics(): Array<{
  id: ProviderModelId;
  model: string;
  overridden: boolean;
}> {
  return (Object.keys(MODEL_DEFAULTS) as ProviderModelId[]).map((id) => {
    const model = resolveModel(id);
    return { id, model, overridden: model !== MODEL_DEFAULTS[id].fallback };
  });
}
