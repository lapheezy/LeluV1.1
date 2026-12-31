---
date: 2026-12-31
title: Load the engine tree after BOOTSTRAP_DONE and hydrate user profile in background
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — brain boot cut 3: tiny runtime kernel, profile off the provider path

**What was done.** `runtimeKernel.ts` no longer statically imports the engine
tree. It used to pull LeluRuntime, Orchestrator, TaskEngine, BackgroundEngine,
ProactiveEngine, PersistentRuntime, CognitiveLoop, SelfHealing, ToolRegistry,
UIOrchestrator and WorldLifecycle into the dynamic kernel chunk: 4.2 MB / 375
chunks, fetched and evaluated before Bootstrap could run.

- `runtimeKernel.ts` now statically imports only readiness and DOM probes. It
  dynamically imports `Bootstrap`, installs readiness, and runs
  `Bootstrap.start()` first. Only after the boot-critical report (and the
  deferred pipeline's report) is settled does it dynamically import the engine
  modules (cached from Bootstrap's deferred work) and construct the kernel
  singletons. `installBootstrapReadiness` receives the loaded Bootstrap class;
  `retainRuntimeKernel` release uses the stored stop closure.
- `UserManager.initialize()` now shares one in-flight profile load and exposes
  `ready()`; `AIService.doInitialize` no longer awaits profile hydration on the
  provider path. The first chat turn and agent delegation await `user.ready()`
  before memory enrichment reads the profile. `user.learn()`/`update()` still
  initialize on demand.

**Why.** After cut 2, `PROVIDER_READY` was still 11.3 s even though provider
initialization itself logged in ~30 ms. A trace showed the engine tree graph
(4.2 MB / 375 JS chunks) finished downloading around 4.7 s, then 4x-CPU
evaluation and synchronous singleton construction took the rest until
`PROVIDER_READY`. Provider init is not the cost; fetching and constructing the
engine tree before Bootstrap is.

**Guard checks.** `tsc -b --force` passes. `workforce-registration-integrity`,
`development-loop`, `local-only-operation`, `memory-model`,
`h1-19-persistent-memory` and `memory-failure-recovery` pass (78/78).

**Measurements (cloud 390x844, SwiftShader, CPU 4x, 1.6 Mbps / 150 ms RTT,
not a real phone; clean build 125f169).**

- Before (cut 2, clean a4fd119): marks APP_START 8669 ms, PROVIDER_READY
11279 ms, BOOTSTRAP_DONE 11285 ms, longest task 432 ms; cold first UI 2686 ms.
- After this cut (`after-c3-marks-390x844.json`): marks APP_START 9307 ms,
PROVIDER_READY 9480 ms, BOOTSTRAP_DONE 9486 ms, longest task 541 ms. The
provider-init gap fell from 2607 ms to 173 ms because the kernel no longer
constructs the engine tree and profile hydration is off the ready path.
- Still slow: StartupTelemetry still marks late; the trace showed the first
idle slice was still flooded by Orchestrator/ProactiveCore warm-up, app
bridges, readiness probes and MemoryBridge (AIService closure 543 KB / 139
chunks). Next cut addresses those.
- Pictures: `docs/missions/speed/shots-r5-c3/390x844-1-home.png` and
`390x844-2-tap-core.png` (still Earth/Core; tap opens Chat Universe; clean
stamp `LÉLU 125f169`).
