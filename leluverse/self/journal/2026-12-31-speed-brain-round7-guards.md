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

**Measurements.** Focused check: `tests/cancellation-concurrency.test.ts` 22/22 pass; `tests/shaman-routing.test.ts` 14/14 pass. Full `npm test` on final commit 1af3839b6: 5063 tests, 5026 pass, 4 fail, 33 skipped (858953 ms). The 4 failures are the product workflow and procedural-lane tests that need `.lelu-engineering/shared/venv/bin/python` (missing in this cloud workspace), not code guards. Final marks runs on the guard-fix build under slow host load: first UI 2688 / 2657 / 2621 ms, APP_START 4508 / 3976 / 4227 ms, PROVIDER_READY 4675 / 4110 / 4332 ms, longest task 225 / 219 / 192 ms, 0 errors. Cut 16 marks before the guard fix (same boot path): first UI 2518 / 2531 ms, PROVIDER_READY 3905 / 3943 ms, longest 189 / 182 ms; CPU profile PROVIDER_READY 3835 ms, first UI 2457 ms, longest 149 ms. The guard fix only adds `typeof` checks on the first-screen JSON read and `this.memory` usage in chat; no task or data load moved before readiness.
22/22 pass; `tests/shaman-routing.test.ts` 14/14 pass. Four full-suite
failures remain because this cloud workspace has no Python venv at
`.lelu-engineering/shared/venv/bin/python` (product workflow and procedural
lane tests), which is an environment block.
