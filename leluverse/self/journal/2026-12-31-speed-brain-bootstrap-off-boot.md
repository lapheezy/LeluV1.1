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

**Measurements (cloud 390x844, SwiftShader, CPU 4x, 1.6 Mbps / 150 ms RTT,
not a real phone; clean build a4fd119).**

- Before (cut 1, clean c1b49d9): phone-measure cold first UI 2689 ms, TBT
2097 ms, last long task end 22613 ms, 3162 KB JS decoded. Marks: APP_START
8755 ms, PROVIDER_READY 10449 ms, BOOTSTRAP_DONE 11051 ms, longest task 354 ms.
- After this cut (`after-c2-390x844.json`, `after-c2-marks-390x844.json`):
phone-measure cold first UI 2686 ms, TBT 1798 ms, last long task end 18877 ms,
3028 KB JS decoded, 406 KB transfer, 0 errors, 2 canvases. Marks: APP_START
8669 ms, PROVIDER_READY 11279 ms, BOOTSTRAP_DONE 11285 ms, longest task
432 ms. The 448 KB AIService chunk is gone from the biggest list.
- What this proves: splitting Bootstrap alone did not move the marks. The
remaining delay is not Bootstrap init — `runtimeKernel.ts` still statically
imports the whole engine tree (4.2 MB / 375 chunks) before Bootstrap can run,
and constructing those singletons took ~2.5 s under 4x CPU. Next cut: make
runtimeKernel load the engine tree after BOOTSTRAP_DONE.
- Pictures: `docs/missions/speed/shots-r5-c2/390x844-1-home.png` and
`390x844-2-tap-core.png` (still Earth/Core present; tap opens Chat Universe;
clean stamp `LÉLU a4fd119`).
