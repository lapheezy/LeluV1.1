---
date: 2026-12-18
title: Part 26 added a playful no-advice guard and health-checked the provider chain; the two proof rounds did not produce a clean round
by: Buffy (Codebuff), with LÉLU
commits:
  - 2c698f0f
  - 9dccb733
  - f327d114
playbooks: h1-21d5-part26-playful-guard
---

# Part 26 — playful guard and one clean rerun attempt

Heru asked for a playful no-advice guard, a provider health check before and
during the run, and one clean real-app rerun on the fixed head. He allowed at
most two proof rounds and said an OpenRouter outage must not count against
them.

## What changed

- `ReplyChecks.ts` gained `playfulAdviceProblem`: on playful turns it rejects
  advice, telling the user what to do, draft/script offers and closing menu
  questions. `AIService` passes the playful flag into `voiceHeld` on both the
  primary and fallback paths; `ConversationStance.ts` and `LeluSystemPrompt.ts`
  state the same rule.
- `learnedStorySourceProblem` now recognizes “In Plato's Republic, Book II”
  and classical authors/works; `storyCloserProblem` now also bans “the detail
  that stays”.
- `scripts/h1-21d5/live-proof.mjs` preflights OpenRouter with a real inference
  probe, records health checks, and retries a topic after an offline notice
  with a 12 s wait and a fresh context. Part 26 also runs the deterministic
  checks (markdown, slang, story source/closer, playful guard).
- `tests/part26-playful-guard.test.ts` fails the Groq e line and “Need a
  draft…?” and passes the round-1 e line. Focused tests: 116 pass / 0 fail at
  `2c698f0f`; 12 pass / 0 fail after the source/closer fix.

## Provider and proof rounds

- Primary OpenRouter keys were already at the free daily limit (429
  `free-models-per-day`). The proof used the existing spare key slot
  `OPENROUTER_API_KEY_7`, same default chain, no budget overrides, no sign-in.
- Round 1 (`round1/`, `9dccb73`, all seven OpenRouter): d fixed — it opens with
  the Spanish line, no English opener or slang, then the English reflection.
  Strict judge: voice 6/7 (f failed the old source pattern and used “The detail
  that stays”); screen 7/7. Opener check PASS; deterministic checks PASS.
- Fix round (`round2/`, `f327d114`): f now names “Plato's Republic, Book II”
  and avoids the stock closer, but the strict judge failed f again (5
  sentences and an interpretive last sentence). d regressed to a phonetic
  respelling instead of an English reflection. g hit the 429 daily limit on
  all OpenRouter keys and returned the offline notice; it is recorded as
  `provider-offline`, not a voice result. Strict judge: voice 4 PASS (a, b, c,
  e) / 2 FAIL (d, f) / 1 outage (g); screen 6/7.
- No third proof round was run. The two-round cap was respected, but no clean
  round was achieved.

## Checks

- Focused tests: 116 pass / 0 fail at `2c698f0f`; 12 pass / 0 fail at
  `f327d114` (Part 26, Part 25, Part 24, outfit-switching).
- Typechecks passed on `2c698f0f`; rechecked on the final head.
- Full suite on the final app/test head `f327d114` (isolated worktree):
  4124 tests, 4086 pass, 5 fail, 33 skipped, 0 cancelled (857 s). The 3 known
  Foundry/Genesis failures plus 2 `resource-sandbox.test.ts` failures caused by
  the worktree's symlinked `node_modules` being outside the sandbox read
  allowlist; that file passes 7/7 in the main workspace
  (`resource-sandbox-main.log`). The earlier suite on `9dccb73` had a 4th
  failure (`outfit-switching.test.ts`) because the proof changed
  `character.json` concurrently; it passed in the worktree suite.

## What still needs work

- Rerun the seven moments when OpenRouter free quota resets or a key with
  credits is available. d must give an English translation/reflection, not a
  phonetic respelling; f must stay to 3–4 sentences with no interpretive
  closer; g must be a real self-initiated line.
- Add a real retry for a self-initiated offline notice; the harness currently
  records the health check and `provider-offline` but does not retry the
  self-initiated trigger.
- Known 3 Foundry/Genesis full-suite failures remain.
