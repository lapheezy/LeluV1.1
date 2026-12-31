---
date: 2026-12-31
title: Stagger deferred startup into idle slices so taps stay free
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — brain boot cut 6: one idle slice per deferred task

**What was done.** Cut 5 fixed readiness but piled all non-critical work into
tasks right after `PROVIDER_READY`: the 29 tool registrars, 15 service
modules, bridges, brain warm-up, knowledge providers, native capabilities,
EngineeringWorkspace, ProjectScheduler and ExecutiveRuntime. Blocking time
rose from 258 ms to 2633 ms and the last long task reached 19.2 s.

- New `src/core/runtime/idleWork.ts` (`whenIdle`, `inIdle`) runs ONE small
  task per `requestIdleCallback` (fallback timer in non-browser).
- `StartupDeferred.ts`: registrar modules and service modules now load one
  at a time. `startDeferredServiceCore()` imports one module, then starts it,
  each in its own idle slice. `loadRegistrar(key)` exposes the same registrar
  functions Bootstrap already called.
- `Bootstrap.ts`: every deferred step import, every registrar import and every
  literal `register…Tools()` call is separated by an idle slice. The 29
  registrar calls and their order are unchanged.
- `AIRuntime.ts`: knowledge providers (`RegisterProviders`), ProjectScheduler
  and ExecutiveRuntime start in later idle slices, not `setTimeout 0`.
- `AIService.ts`: persistence/UsageSync IIFE awaits an idle slice; native
  capabilities and EngineeringWorkspace imports each wait for an idle slice.
- `brainLoader.ts`: warm-up waits for `PROVIDER_READY`, then imports one module
  per idle slice (AIService, ProactiveCore, Orchestrator). `loadBrain()` still
  returns the same shared promise for sends.
- `GenesisScene.tsx`: `useBridgeStage` mounts the 8 bridges/EngineTick one per
  idle callback instead of all at once.

**Why.** The deferred work is real, but none of it is urgent. Separate idle
callbacks give the browser frames and input time between pieces. Brain
readiness marks are unchanged; the work moved behind readiness stays behind it.

**Guard checks.** `tsc -b --force` passes.

**Measurements.** Filled in the evidence commit for this clean build.
