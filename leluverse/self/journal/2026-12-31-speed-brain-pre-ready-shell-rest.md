---
date: 2026-12-31
title: Remove the rest of the pre-ready shell graph and speed up idle slices
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — brain boot cut 8: remaining shell graph off boot

**What was done.** Cut 7 moved brain ready from 7.95 s to 5.09 s and first UI to
2.54 s. Trace showed the remaining pre-ready graph:

- framer-motion (`proxy` 118 KB) still came from `PresenceVoice` (used by
  `CoreChat`/`CosmosHome`) and `GenesisNotificationCenter`/`GenesisWindowFrame`.
  `PresenceVoice.tsx` now uses plain sections with the same classes/styles;
  `GenesisNotificationCenter` mounts after provider-ready (bridge stage 2).
- `GenesisCommandPalette` imported `openStudioMode` from `GenesisVisualStudio`,
  which pulled the studio panels (`GenesisSketchPanel`, `GenesisRenderPanel`,
  `GenesisAvatarPanel`, `GenesisWindowFrame`, `CircularControl`). The mode
  request now lives in tiny `visualStudioMode.ts`; the palette and studio share
  it, and the studio panels load only when the studio opens.
- `SpatialExperience` (spatial runtime, `tweenDriver` 70 KB, navigator,
  spatial intent bus) now mounts after provider-ready (bridge stage 1).
- `GenesisChat` stays mounted as the send engine, but `ChatTranscript` and
  `GenesisExecutionTimeline` are lazy and load only when chat is shown, not on
  the hidden home mount. That keeps `ChatMarkdown` (42 KB) and timeline code
  off boot.
- `AIService` loads chat-only modules on the chat path: `LinguisticProfile`,
  `FamiliarityModel`, `ConversationStance`, `MemorySovereignty` and
  `ResidueMigration` are dynamic imports inside the methods that use them.
- Idle slice ceiling lowered from 1.5 s to 150 ms (250 ms in bridges/brain) so
  deferred steps keep moving without waiting for a long idle window. Each task
  is still one import or one call per idle callback.

**Why.** These modules are not used to draw the first screen or answer the
first message. Moving them behind readiness or behind the user action that
needs them lets Bootstrap evaluate earlier and cuts the 233 pre-ready requests.

**Guard checks.** `tsc -b --force` passes.

**Measurements.** Marks: first UI 2628 ms, APP_START 4861 ms, PROVIDER_READY 5098 ms, BOOTSTRAP_DONE 5100 ms, longest >100 ms task 244 ms at 5577 ms, 0 errors. Phone profile: cold first UI 2596 ms, TBT 1831 ms, last long task end 30754 ms, 33 long tasks, 237 JS / 2387 KB decoded, transfer 387 KB, 0 errors; warm TBT 505 ms, last long task end 2390 ms, fps 55.8. Lag regressed (TBT 1831 ms, last long task 30.8 s).
