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

**Measurements.** Filled in after the build and phone run (cut 15).
