---
date: 2026-12-31
title: One serialized idle queue, staged docks, and the last pre-ready stores/voice/proactive graph
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — brain boot cut 9: serialized idle slices and the last pre-ready graph

**What was done.** Cut 8 lowered idle ceilings to 150 ms and mounted the docks
together when the provider was ready. That regressed the lag (TBT 1831 ms, last
long task 30.8 s in the phone profile). Three fixes:

- `src/core/runtime/idleWork.ts` now has one app-wide idle queue. `whenIdle()`
  resolves ONE waiter per idle callback, then schedules the next callback.
  `scheduleIdle()` queues one task, `inIdle()` runs one task and returns its
  result. Bootstrap, StartupDeferred, AIRuntime, AIService, brainLoader,
  GenesisScene and GenesisInterface all share it, so two deferred steps never
  run in one idle slice.
- `GenesisScene` bridge stages and `GenesisInterface` dock stages advance one
  step per idle callback through `scheduleIdle`. `useDocksReady` became
  `useDockStage` (9 stages): module host, presence voice, interface runtime,
  layout preview, consent bar, creative dock, zodiac dock, StudioStore,
  AtelierStore. No more burst of five lazy docks plus two stores on one frame.
- More pre-ready graph moved off boot:
  - `AIService`: `VoiceComposer` and `ProactiveCore` are dynamic imports on the
    chat path and the turn path.
  - `useHomeLive`: `ProactiveCore` loads inside the async location lookup.
  - `GenesisInterface`: `StudioStore` and `AtelierStore` are cached lazy loads
    after dock stage 8/9; open handlers import the store on demand;
    `InterfaceRuntime`, `InterfaceConsentBar`, `InterfaceLayoutPreview` are
    lazy and gated by dock stages 3–5.
  - New tiny `src/app/scene/worlds/useActiveWorld.ts` holds the active-world
    hook; `CosmosTheme` and `ThreadWorld` import it instead of `WorldEditor`,
    so the whole world editor stays off boot.

**Measurements.** Marks: first UI 2615 ms, APP_START 4788 ms, PROVIDER_READY 4933 ms, BOOTSTRAP_DONE 4936 ms, longest >100 ms task 457 ms at 6215 ms, 0 errors. Phone profile: cold first UI 2570 ms, TBT 1009 ms, last long task end 6620 ms, 9 long tasks, 237 JS / 2208 KB decoded, transfer 386 KB, 0 errors; warm TBT 487 ms, last long task end 10168 ms, fps 56. One serialized idle queue cut the cold lag sharply.
