---
date: 2026-12-31
title: Give Bootstrap the first CPU slice and load MemoryBridge on first use
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — brain boot cut 4: clear the boot window, lazy MemoryBridge

**What was done.** Cut 3 made runtimeKernel tiny, but `APP_START` still landed
around 9 s because the first idle slice loaded the Orchestrator/ProactiveCore
brain warm-up, the app bridges and readiness layout probes at the same time as
Bootstrap, and `AIService` still statically imported `MemoryBridge` (the whole
memory/voice graph, ~200 KB across ~35 chunks).

- `StartupTelemetry.markPerf` now dispatches `lelu:<milestone>` browser events
  (for example `lelu:provider-ready`). Marks and values are unchanged.
- `brainLoader.warmBrainWhenIdle` waits for `lelu:provider-ready` before warming
  Orchestrator + ProactiveCore (which pull TaskExecutor, DirectCompiler,
  StudioTools, SelfDevelopmentLoop). `loadBrain()` still loads directly on an
  early send, so a tap is never blocked. Fallback ceiling = timeout + 6 s.
- `GenesisScene.useIdleReady` mounts GenesisBridge/ProactiveBridge/VoiceBridge/
  LivekitVoiceDock after `lelu:provider-ready` (fallback ceiling), so their
  static AIService import no longer races Bootstrap for CPU.
- `runtimeKernel` starts the dynamic `Bootstrap` import before layout probes;
  `startReadinessProbes()` runs one task later, and `domProbes` schedules its
  first check with the trailing 200 ms slice instead of measuring layout
  synchronously during boot.
- `AIService` imports `MemoryBridge` as a type only and creates it on first
  memory use through `getMemory()` (shared in-flight promise). Provider
  readiness no longer waits for MemoryBridge construction or its archive
  prefetch; the first chat turn builds it before enrichment, and every memory
  call site awaits it. `AIProviderRegistry` parallel init, background memory
  warm-up and background user profile hydration from cuts 2–3 remain.

**Why.** Profiler on cut 3: ~3.5 s of the 8 s to `PROVIDER_READY` was script
compile/evaluate under 4x CPU, with the remaining time in waits. `Bootstrap`'s
own closure was 1.77 MB / 142 chunks (543 KB / 139 chunks over AIRuntime);
MemoryBridge and the Orchestrator/ProactiveCore warm-up were the largest pieces
that did not need to run before the first provider-ready mark.

**Guard checks.** `tsc -b --force` passes. `workforce-registration-integrity`,
`development-loop`, `memory-model`, `h1-19-persistent-memory`,
`conversational-cognition` and `local-only-operation` tests pass (87/87).

**Measurements.** Filled in the evidence commit for this clean build.
