/**
 * PART 35 — THE LANE ORDER, IN ONE PLACE.
 *
 * The free strong models first, the local model last as fallback. The model
 * ids are the router's own spelling: `resolveModel("groq")` and
 * `resolveModel("openrouter")` for the two configured defaults, and the exact
 * OpenRouter catalog id `google/gemma-4-31b-it:free` for the gemma lane.
 * Nothing is turned off: every call starts at the first lane, and a lane that
 * refuses for quota, credit or rate limit is skipped for that call only.
 *
 * `minOutputTokens` is the reply budget floor for a reasoning model: measured
 * 2026-12-15, `gpt-oss-120b` and `nemotron-3-ultra` spend completion tokens on
 * hidden reasoning, so the workflow's 64/200-token small asks came back with
 * empty text until the floor let the reasoning and the answer both fit. The
 * local 7B does not reason, so its budgets stay small and fast.
 */
import type { ReasoningLane } from "../../src/core/engineering/ReasoningRouter.ts";
import { resolveModel } from "../../src/core/ProviderModels.ts";

export const LOCAL_LANE_MODEL = process.env.LELU_LOCAL_MODEL ?? "qwen2.5-coder:3b";

export const PART35_LANES: ReasoningLane[] = [
  { id: "groq:gpt-oss-120b", backend: "groq", model: resolveModel("groq"), minOutputTokens: 800, reasoningEffort: "low" },
  { id: "openrouter:nemotron-3-ultra:free", backend: "openrouter", model: resolveModel("openrouter"), minOutputTokens: 1200 },
  { id: "openrouter:gemma-4-31b:free", backend: "openrouter", model: "google/gemma-4-31b-it:free", minOutputTokens: 800 },
  { id: "local:qwen2.5-coder-7b", backend: "local", model: LOCAL_LANE_MODEL },
];
