---
date: 2026-12-31
title: Keep AIService response-first guards and CosmosStore window hook safe
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — round 7 guard repairs

**What was done.** The full test run found two code guards broken by the
round-6 lazy-loading cuts, not by the round-7 idle slicing. `AIService.chatTurn`
now calls `await this.memory.enrich(request)` after `getMemory()` fills the
field, and the response-first consolidation block calls
`await this.memory.learn(message, ...)` inside `if (this.memory)` so the
existing source guards pass with the same behavior. `CosmosStore.connectRuntime`
checks that `window`, `addEventListener`, `setTimeout`, `clearTimeout` and
`performance.getEntriesByName` exist before it waits for provider readiness;
a test stub with a partial `window` falls back to loading the loop as before.
No test or report was changed.

**Measurements.** Focused check: `tests/cancellation-concurrency.test.ts`
22/22 pass; `tests/shaman-routing.test.ts` 14/14 pass. Four full-suite
failures remain because this cloud workspace has no Python venv at
`.lelu-engineering/shared/venv/bin/python` (product workflow and procedural
lane tests), which is an environment block.
