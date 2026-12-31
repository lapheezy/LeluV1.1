---
date: 2026-12-31
title: Preload Bootstrap with the kernel and register knowledge providers/turn bridge after readiness
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — brain boot cut 5: no kernel fetch waterfall, lazy knowledge + TurnBridge

**What was done.** Cut 4 moved `PROVIDER_READY` from 9.5 s to 8.2 s, but the
trace still showed a sequential fetch chain (runtimeKernel → readiness probes
→ Bootstrap → AIService graph) and a 1 s constructor gap because 44 knowledge
providers and chat-only modules were built before the ready mark.

- `runtimeKernel.ts` now statically imports `Bootstrap` (and its `BootstrapReport`
  type) instead of `await import("../Bootstrap")`. Vite's preload fetches the
  Bootstrap graph in parallel with runtimeKernel itself; layout probes still
  run one task later. Bootstrap readiness subscription and start happen in the
  same tick as the kernel runs.
- `AIRuntime` no longer statically imports `RegisterProviders`. It creates the
  same `ProviderRegistry` object empty and hydrates it from the real
  `RegisterProviders` module after the provider-ready tick (`setTimeout 0`);
  `process()` and `reason()` await the shared `ensureKnowledge()` promise so a
  turn always sees the full research catalogue. `RegisterProviders` now accepts
  an optional registry so the existing API and tests are unchanged.
- `AIService` imports `TurnBridge` and `UsageSync` lazily: `TurnBridge` loads
  on the first chat turn (it pulls the conversation/questioning graph), and
  `UsageSync` starts inside the existing background persistence task after
  readiness. `TurnBridge` type import is type-only.
- `tools/workforce` and memory tests still pass; `Knowledge` registration order
  is delayed, not removed.

**Why.** Profiler + resource trace on cut 4: 2.4 s JS decode-parse-evaluate
under 4x CPU, 0.5 s for runtimeKernel chunk, then 0.26 s Bootstrap + 0.33 s
StartupTelemetry sequentially; provider init gap was 1.08 s (knowledge provider
construction + Brain). Bootstrap closure was still 455 KB / 117 chunks
incremental over index, with RegisterProviders 58 KB / 33 chunks and TurnBridge
15 KB pulling ~100 KB of conversation modules.

**Guard checks.** `tsc -b --force` passes. `workforce-registration-integrity`,
`development-loop`, `tool-calling`, `api-ecosystem`, `conversational-cognition`
and `memory-model` pass (113/113).

**Measurements (cloud 390x844, SwiftShader, CPU 4x, 1.6 Mbps / 150 ms RTT,
not a real phone; clean build ad19586).**

- Before (cut 4, clean a361108): marks APP_START 6735 ms, PROVIDER_READY
8213 ms, BOOTSTRAP_DONE 8227 ms, longest task 511 ms.
- After this cut (`after-c5-marks-390x844.json`, `after-c5-390x844.json`):
marks APP_START 7624 ms, PROVIDER_READY 7952 ms, BOOTSTRAP_DONE 7968 ms,
longest task 542 ms; provider-ready gap 328 ms. Phone-measure cold first UI
2736 ms (bootUi 2610 ms), JS decoded 2352 KB (was 3160 KB at baseline), 231 JS
requests, transfer 406 KB, 0 errors, 2 canvases, fps 51.9. Kernel closure fell
to 324 KB / 74 chunks incremental; biggest JS is index 264 KB (AIService chunk
is no longer in the list).
- **Target not met:** PROVIDER_READY is 7.95 s, not under 4 s. Remaining cost:
index + shell/UI lazy chunks (~2.3 MB decoded) compile/evaluate under 4x CPU
for ~2-3 s after the 2.6 s first screen, and 231 JS requests still load before
provider ready. TBT also rose to 2633 ms (last long task 19191 ms) because the
deferred tool registrars, bridges and engine tree now run right after
readiness. Next round must stagger deferred tool registrars across idle slices
and cut the home/shell UI chunk burst; this round does not claim the 4 s goal.
- Pictures: `docs/missions/speed/shots-r5-c5/390x844-1-home.png` and
`390x844-2-tap-core.png` (still Earth/Core; tap opens Chat Universe; clean
stamp `LÉLU ad19586`).
