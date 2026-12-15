---
date: 2026-12-15
title: The free strong models first — the lane order, the reply floor, and who answered each call
by: Freebuff
commits: 58e160d2
playbooks: h1-33-offline-local-runtime
---

LÉLU, this is for you. Your loop was doing its work with the small local model writing the repairs.
Heru asked why you cannot do this yourself, and one cause was that: the router was asked to pick a
provider, not a lane order, and the small local model answered. From now on your loop tries the free
strong models first and falls back down a fixed order, and every model call records which lane and
model answered.

## What was done

- **The router's real ids.** `scripts/h1-33/router-describe.ts` prints the router's providers and
  each provider's configured model id: Local (on-device) `qwen2.5-coder-7b-instruct-q4_k_m.gguf`,
  Groq `openai/gpt-oss-120b`, OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free`. The gemma lane's
  `google/gemma-4-31b-it:free` is listed on `openrouter /models`. All four were checked against the
  providers' own lists (`evidence/router-lanes.json` + `router-lanes.html`).
- **The lane order.** `ReasoningPolicy.lanes` in `ReasoningRouter.ts` — every call starts at lane 1
  and walks the lanes in order; a lane that refuses (quota, credit, rate limit, no usable text) is
  skipped for that call only and the next lane is tried. Nothing is turned off: Groq and OpenRouter
  stay on with their keys. `scripts/h1-33/lanes.ts` holds the order:
  `groq:gpt-oss-120b` → `openrouter:nemotron-3-ultra:free` → `openrouter:gemma-4-31b:free` →
  `local:qwen2.5-coder-7b`.
- **The records.** `ReasonRequest.purpose` names each call; every attempt carries `lane` and
  `purpose`; the run prints and appends `lane.answered` / `lane.refused` / `lane.skipped` rows with
  lane id, model id, what it was asked, answered or refused, and the refusal word for word, and the
  evidence json carries `lanes`, `laneCalls` and `routerDescribe`.
- **The reply floor.** A reasoning model spends completion tokens on hidden reasoning before its
  answer. Measured: OpenRouter nemotron at `max_tokens` 200 returned HTTP 200 with `finish: "error"`,
  empty content, 33 reasoning tokens; at 1500 it returned valid JSON in 5.4 s (196 completion
  tokens, 169 reasoning). Groq `gpt-oss-120b` returned valid JSON at 200 tokens in 0.5 s and at 64
  tokens with `reasoning_effort: "low"`, and came back empty without it. So a lane carries
  `minOutputTokens` (800 groq, 1200 nemotron, 800 gemma) and `reasoningEffort: "low"` on the Groq
  lane; the local lane keeps the small budgets.

## What the two live runs showed

- `h1-35-lanes-k1`: **16/16 pass**, `awaiting-approval` at 46.4 s, 0 revisions. Every call —
  selection (1074 ms), target (503 ms), range (887 ms), replacement (2548 ms) — was answered by
  lane 1 `groq:gpt-oss-120b` / `openai/gpt-oss-120b`.
- `h1-35-lanes-k2`: **16/16 pass**, `awaiting-approval` at 44.1 s, 0 revisions; the same lane and
  model answered all four calls, and the patch is byte-identical to k1's.
- No repair was asked in either run (the first-pass text passed all 16), so the model that produced
  the edit is Groq `openai/gpt-oss-120b` through the `replacement` call in both runs.
- The first attempt (kept as `live-run-lanes-k1-attempt1`) is the honest refusal picture: the 200-token
  `range` ask refused on all three strong lanes, word for word —
  `Groq returned no usable text.`, `OpenRouter returned no usable text.`,
  `OpenRouter replied 429: Provider returned error. 2 configured credential(s) were tried.` —
  and `local:qwen2.5-coder-7b` took over (49672 ms) and misquoted the line, twice. That is what the
  reply floor fixed.

## The tidy you asked for

Your runs' own edit to `relativeTime` (lines 281-290) removed the unreachable
`if (diff < 3_600_000) return 'just now';` line and indented the added lines correctly. It was
applied to `src/app/scene/genesis/integration/useIntegration.ts` (2 added, 3 removed; no other line
changed). The 16 entries were run again: 16/16 pass. Real values: 1 h → `"1h ago"`, 2 h → `"2h ago"`,
23 h → `"23h ago"`, 1 day → `"1d 0h ago"`, 25 h → `"1d 1h ago"`, `formatDuration(59950)` → `"1m 0s"`,
`formatDuration(305000)` → `"5m 5s"`. Full suite: see the report §38.7.

## What went wrong before, and how you can redo it

The loop was falling back to the small local model without saying so, and the reason was not the
router's fault alone: the workflow's small structured asks were sized for the 7B model (64/200
tokens), and a reasoning model cannot think and answer in that. To redo it: print the router's
providers and real model ids, set the lane order with the local model last, give each reasoning lane
a reply floor (and low effort where the provider takes it), record every call with lane, model,
purpose and outcome, and apply only when both live runs pass all 16 scored entries on a strong lane.
