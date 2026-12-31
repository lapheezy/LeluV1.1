---
date: 2026-12-31
title: Start the runtime kernel during the first React render and delay the weather location
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — brain boot cut 11: use the idle network window during first render

**What was done.** Cut 10 trace showed all 237 boot chunks finished downloading
by 3.8 s, but `StartupTelemetry` (APP_START) did not evaluate until 4.4 s:
`useLeluRuntime` only starts `import("./runtimeKernel")` in an idle callback
after the first paint, so the kernel graph downloads alongside the UI lazy
chunks and its module job waits behind them.

- `src/main.tsx` now starts `void import("./core/runtime/runtimeKernel")`
  right before `root.render`. That uses the network-idle window while React
  renders the first screen (index + boot-vendor are already downloaded) and
  caches the kernel graph before the UI chunks are requested. Bootstrap still
  starts only after the first paint (the hook calls `retainRuntimeKernel` in
  its `afterFirstPaint` callback).
- `useHomeLive` now waits 4 s before its dynamic `ProactiveCore` import for the
  saved-place lookup (the previous `whenIdle(2000)` ceiling fired at the first
  idle slice right after paint, so ProactiveCore still loaded pre-ready).

**Measurements.** Marks: first UI 2749 ms (over the 2736 ms limit), APP_START 5199 ms, PROVIDER_READY 5424 ms, BOOTSTRAP_DONE 5425 ms, longest >100 ms task 341 ms, 0 errors. The early import competed with the first screen and the kernel module job still ran after the UI chunks. Reverted in cut 12; the weather delay stayed.
