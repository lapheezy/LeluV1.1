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

**Measurements (cloud 390x844, SwiftShader, CPU 4x, 1.6 Mbps / 150 ms RTT,
not a real phone; clean build a361108).**

- Before (cut 3, clean 125f169): marks APP_START 9307 ms, PROVIDER_READY
9480 ms, BOOTSTRAP_DONE 9486 ms, longest task 541 ms.
- After this cut (`after-c4-marks-390x844.json`): marks APP_START 6735 ms,
PROVIDER_READY 8213 ms, BOOTSTRAP_DONE 8227 ms, longest task 511 ms; cold
first UI 2700 ms, 0 errors, 2 canvases. Trace: all JS ended by 4045 ms, 2437 KB
decoded (down from 3048 KB); Bootstrap closure 455 KB / 117 chunks
incremental; provider-ready gap 1478 ms because AIService construction
(knowledge registry + chat modules) ran inside Bootstrap.
- Still slow: Bootstrap graph is still large and chat-only modules
(ProactiveCore, TurnBridge, UsageSync, 44 knowledge providers) construct before
the ready mark. Next cut defers them.
- Pictures: `docs/missions/speed/shots-r5-c4/390x844-1-home.png` and
`390x844-2-tap-core.png` (still Earth/Core; tap opens Chat Universe; clean
stamp `LÉLU a361108`).
