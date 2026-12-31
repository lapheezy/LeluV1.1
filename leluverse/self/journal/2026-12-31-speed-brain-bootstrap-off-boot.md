---
date: 2026-12-31
title: Move Bootstrap's deferred pipeline and provider/memory warm-up off brain boot
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — brain boot cut 2: split Bootstrap and stop awaiting warm-up work

**What was done.** `BOOTSTRAP_DONE` no longer waits for tool registrars,
background engines, LÉLU runtime, memory healing, cognition, world lifecycle or
startup diagnostics. It waits only for environment + AI provider runtime.

- `Bootstrap.ts` now runs the boot-critical pipeline (environment, providers,
  `PROVIDER_READY`, `BOOTSTRAP_DONE`) and records the six remaining steps as
  `PENDING` with honest deferred descriptions. After the report is emitted it
  schedules `runDeferredStartup()` in `requestIdleCallback` (1.2 s timeout
  fallback) and appends `RUNNING`/`DONE`/`FAILED` entries for the same steps,
  then emits the updated report to readiness.
- New `src/core/StartupDeferred.ts` holds dynamic imports only:
  `loadRegistrars()` loads all 29 tool registrars + `connectNeuralMap()`;
  `startDeferredServiceCore()` starts background/proactive/persistent/UI/task
  engines, continuity sync, cognitive pulse, event wiring, provider-health
  probe, interrupted-task recovery, daily reflection, tool-registry refresh and
  remote-engineering availability. `Bootstrap.ts` still contains all 29 literal
  `register…Tools()` calls, so the workforce integrity guard sees the same set.
- `AIProviderRegistry.initialize()` initializes providers in parallel instead
  of sequentially.
- `LocalInferenceProvider.initialize()` no longer awaits `probeWebRuntimes()`;
  the probe runs in the background, and `isAvailable()` joins the shared probe
  if it is still running.
- `AIRuntime` no longer awaits `Brain.initialize()` during boot. `Brain.initialize()`
  starts memory hydration + identity seeding once via a shared `warmMemory()`
  promise; every memory read/write (`learn`, `recall`, `recallAll`, `best`,
  `knows`, `rememberSystem`, `rememberKnowledge`, `forgetMemory`,
  `forgetConversation`, `mergeMemories`, `reset`) awaits that same promise.
  `PatternMemory.initialize()` now shares one in-flight load instead of reading
  IndexedDB twice when warm-up and first recall overlap.

**Why.** After cut 1, `PROVIDER_READY` was 10.4 s and `BOOTSTRAP_DONE` 11.1 s.
Bootstrap's own static graph was 4.5 MB and the provider/memory warm-up ran
before readiness. This cut removes that work from the path the first reply needs.

**Guard checks.** `tsc -b --force` passes. `workforce-registration-integrity` +
`development-loop` pass (48/48, registrar set still exactly 29).
`memory-model`, `h1-19-persistent-memory` and `memory-failure-recovery` pass
(23/23).

**Measurements.** Filled in the evidence commit for this clean build.
