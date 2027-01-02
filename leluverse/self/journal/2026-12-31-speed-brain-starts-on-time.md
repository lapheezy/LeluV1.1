---
date: 2026-12-31
title: The idle timeout must be a real ceiling
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — brain and bridges start within 800 ms of first paint

**What was done.** `warmBrainWhenIdle` in `chat/brainLoader.ts` and
`useIdleReady` in `GenesisScene.tsx` now run a plain `setTimeout(..., 800)`
alongside `requestIdleCallback({ timeout: 800 })`, whichever fires first, and
cancel the other. Comments now state the measured truth instead of trusting
the idle timeout.

**Why.** A trace of the 1db7763 build at 390x844 (cloud Chromium, SwiftShader
software GL, CPU 4x, 1.6 Mbps / 150 ms RTT) showed
`[perf] APP_START @ 13366ms` and `PROVIDER_READY @ 16958ms` after first paint
at 2637 ms. The brain effect had called `requestIdleCallback(start, {
timeout: 800 })` right after first paint, but the callback did not fire until
about 10 s later: the main thread was nearly 100% busy (software raster plus
post-boot mount work), and Chromium's idle timeout did not force a slice.
So the brain's 448 KB module and bootstrap waited, although its requests were
already fetched within ~2 s. `requestIdleCallback` is fine for "when there is
a gap" but not for "must start by this time".

**How to redo it.** Keep both schedulers and one `started`/`cancelled` guard.
Use the timer as the guaranteed ceiling and the idle callback as the fast path
on a quiet page. Clean up both on unmount. Check the perf marks and
`first5s.mjs` on the same 390x844 profile: `APP_START` and `PROVIDER_READY`
must move much earlier while the first screen time does not grow, and the
home screen stays the same.
