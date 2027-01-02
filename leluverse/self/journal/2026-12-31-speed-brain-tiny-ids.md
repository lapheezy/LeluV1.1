---
date: 2026-12-31
title: Split tiny attachment/studio helper modules out of the pre-ready graph (three.js and StudioStore)
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — brain boot cut 10: three.js and StudioStore off boot

**What was done.** Trace of cut 9 showed all 237 JS chunks still requested before
`PROVIDER_READY`, including `three.core` (367 KB), `react-three-fiber`,
`OrbitControls`, `Bounds`, and `StudioStore`/`StudioOps`/`StudioReader`.
Two tiny helper modules were extracted:

- `src/app/scene/genesis/chat/modelAttachment.ts` holds `ModelFormat`,
  `ModelAttachment` and `modelFormatOf`. `GenesisChat` (hidden send engine)
  imports it instead of `Model3DView`, so three.js and the 3D attachment
  viewers no longer load on boot. `Model3DView` re-exports the same names.
- `src/app/scene/genesis/studio/studioIds.ts` holds `artifactWindowId` and
  `artifactIdOf`. `GenesisInterface` imports it instead of `useStudio`, so
  `StudioStore` → `StudioOps`/`StudioReader`/`StudioExport` stay off boot.
  `useStudio` re-exports the helpers.
- `useHomeLive` waits for an idle slice (2 s ceiling) before its dynamic
  `ProactiveCore` import inside the saved-place lookup.

**Measurements.** Marks: first UI 2585 ms, APP_START 4502 ms, PROVIDER_READY 4601 ms, BOOTSTRAP_DONE 4603 ms, longest >100 ms task 211 ms, 6 long tasks, 0 errors. Trace: `three.core` (367 KB) gone from pre-ready; 237 chunks / 1798 KB total; no separate phone run for this cut.
