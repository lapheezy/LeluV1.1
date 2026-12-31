---
date: 2026-12-31
title: Wait for provider readiness before CosmosStore loads the cognitive-loop chunk
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — brain boot cut 15: cognitive-loop import after readiness

**What was done.** Cut 14 trace showed the 114 KB shared
`SelfDevelopmentLoop`/`CognitiveLoop`/`TaskEngine` chunk loading before
`PROVIDER_READY`. The trigger was `CosmosStore.connectRuntime()` calling
`import("../../../../core/cognition/CognitiveLoop")` as soon as `CosmosStore`
was constructed on the first screen. `CosmosStore` now waits for the
`lelu:provider-ready` event (or a 9 s fallback timer if readiness never
fires) before that dynamic import; if the store is created after readiness it
loads immediately. The cognitive-loop subscription only feeds the cosmos
activity indicators, so nothing on the first screen or first reply waits for
it.

**Measurements.** Marks: first UI 2529 ms, boot overlay 2525 ms, APP_START 3710 ms, PROVIDER_READY 3852 ms (< 4 s), BOOTSTRAP_DONE 3856 ms, longest >100 ms task 292 ms at 4888 ms, 6 long tasks >100 ms, 0 errors. Phone profile: cold first UI 2625 ms, TBT 850 ms, last long task end 7725 ms, 11 long tasks, 240 JS / 1806 KB decoded, transfer 376 KB, 0 errors; warm TBT 574 ms, last long task end 6684 ms, fps 55.4, worst frame 67 ms, 2 canvases. Lag is much lower than cut 5 (TBT 2633 / last 19.2 s) but one 292 ms task and long-task tails remain.
