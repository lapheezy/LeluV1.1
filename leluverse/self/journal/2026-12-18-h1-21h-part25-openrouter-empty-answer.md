---
date: 2026-12-18
title: "H1.21H Part 25 — OpenRouter gives real text after one larger-budget retry"
by: Freebuff
commits: ["aee9597f"]
playbooks: []
---

# 2026-12-18 — H1.21H Part 25: OpenRouter empty-answer path

Part 25 fixed the default OpenRouter provider path when a reasoning model spends its whole output budget on hidden reasoning and returns empty content with `finish_reason: "length"`. Live probes at the start of the window: OpenRouter returned HTTP 429 `free-models-per-day` (`X-RateLimit-Reset` 1797638400000); Groq returned HTTP 200 with `"Hello!"` from `qwen/qwen3.8-27b`.

Commit `aee9597f` raises OpenRouter's default output budget from 2,048 to 6,000 tokens, sends `reasoning_effort: "low"` on both OpenRouter paths, and adds one same-provider retry with a doubled output budget (capped at 16,000) when the first reply has empty content. If the retry is also empty, the provider fails so the existing router falls through to the next configured provider. The engineering cloud reasoner now defaults OpenRouter to low reasoning effort and 6,000 tokens when no budget is named. Focused tests use a local stub HTTP server that returns empty content with `finish_reason: "length"` once and text the next time; no external API is called. Focused 24/24 pass and typecheck exit 0. Full suite on `89cbcce4`: 4269 tests, 4222 pass, 14 inherited failures, 33 skipped, exit 1. No engineering cycle or approval was run in this window.
