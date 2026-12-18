# Part 25 — OpenRouter empty answer fix

Clock: started 2026-12-18T21:43:00Z, hard stop 2026-12-18T22:08:00Z.
Branch `h1-21g-lelu-c2`, starting head `2cd3f569`, code head `aee9597f`.

## Live probes (one call each, start of window)

- OpenRouter `https://openrouter.ai/api/v1/chat/completions`, model `nvidia/nemotron-3-ultra-550b-a55b:free`, `max_tokens: 3000`: **HTTP 429**, `Rate limit exceeded: free-models-per-day. Add 10 credits to unlock 1000 free model requests per day`, `X-RateLimit-Limit: 50`, `X-RateLimit-Remaining: 0`, `X-RateLimit-Reset: 1797638400000`. No answer text was returned.
- Groq `https://api.groq.com/openai/v1/chat/completions`, model `qwen/qwen3.8-27b`, `max_tokens: 3000`: **HTTP 200**, `finish_reason: "stop"`, content `"Hello!"`, usage prompt 31 / completion 3 tokens. Raw bodies are in `part25-logs/part25-probe-*.txt`.

## Fix in `aee9597f`

- `src/core/engineering/InternalEngineeringReasoner.ts`: OpenRouter default output budget raised from 1,200 to 6,000 tokens; OpenRouter defaults to `reasoning_effort: "low"` when no effort is supplied; an empty completion is retried once within the same credential/provider with a larger budget (`min(16000, max(tokens*2, tokens+1000))`); if still empty, it returns failure so the existing router falls through to the next configured provider.
- `src/providers/OpenRouterProvider.ts`: added `OPENROUTER_OUTPUT_TOKENS = 6_000` as the default ask, sends `reasoning_effort: "low"`, and retries once with a larger budget on empty content in both streaming and non-streaming paths; after the retry it throws so the existing provider chain takes over.
- No provider was disabled, added, or re-configured in saved settings.
- Updated two existing expectations (`tests/h1-21h-provider-diagnostics.test.ts` expects the once-only larger retry; `tests/output-budget-acceptance.test.ts` expects the raised OpenRouter default and low effort).
- Added `tests/h1-21h-part25-openrouter-empty-retry.test.ts` with a local `127.0.0.1` stub server: first response is empty content with `finish_reason: "length"`, second response is text; it covers both `createCloudReasoner("openrouter")` and `OpenRouterProvider`, and calls no external API.

## Focused checks

- Focused tests (new stub test + provider diagnostics + output budget + Part 18 rungs + Part 16 budget): 24 tests, 24 pass, 0 fail, exit 0 (`part25-logs/part25-focused-tests.txt`).
- `npx tsc -b --force`: exit 0 (`part25-logs/part25-tsc.txt`).

## Full suite on `89cbcce4`

- `npm test`: **4269 tests, 4222 pass, 14 fail, 33 skipped, exit 1** (`part25-logs/part25-full.txt`).
- All 14 failures are the inherited set, with no new failure:
  1. no workflow hands a provider credential to a build
  2. the coat and catsuit handbags are their own nodes
  3. the three sources are ordered per component, not per source
  4. GenesisInterface does not render the placeholder overlay UI
  5. GenesisInterface renders interactive controls for the living scene
  6. the Universe composer passes documents to GenesisChat's real send path
  7. each chat window owns one expandable control tab
  8. V2's committed evidence matches the source as it is now
  9. journal entries are well-formed and name playbooks that exist
  10. every playbook step is runnable or an explicit instruction, and its script exists
  11. the deltas do land, on their own, without anyone flushing
  12. a finished turn is durable immediately, not in 250ms
  13. streaming writes are coalesced, and a finished turn is durable
  14. skipping is a remembered, first-class answer

No engineering cycle, button press, or approval was run in this window. Slowest step: full suite, about 12m48s (21:51:46Z to 22:04:34Z).
