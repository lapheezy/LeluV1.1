---
date: 2026-12-31
title: Gate the hidden chat send engine, theme vars and proactive notification subscription after readiness
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — brain boot cut 13: hidden chat engine, theme vars, proactive routes off boot

**What was done.** Cut 12 reached APP_START 3999 ms, PROVIDER_READY 4174 ms,
first UI 2618 ms. The remaining pre-ready graph still included the hidden
`GenesisChat` send engine (39 KB chunk + its static chat/artifact imports),
`ThemeVars` (pulls `ThreadWorld`, `ThemeFamilies` 15 KB, `Places`,
`WorldSchema`) and `ProactiveCore` (16 KB, requested by the notification
routing idle callback right after first paint).

- `GenesisInterface`: `GenesisChat` is now lazy and mounts at dock stage 1
  (after provider-ready and one idle slice). It still stays mounted hidden as
  the one send engine; the first screen and Chat Universe tap do not wait for
  it. `ThemeVars` is lazy and renders at dock stage 2.
- `NotificationRouting.startNotificationRouting()` waits 3 s before scheduling
  its idle wire of `ProactiveCore`, so the proactive question subscription no
  longer loads the brain chunk during boot. Cleanup cancels both the timer and
  the idle callback.

**Measurements.** Marks: first UI 2601 ms, APP_START 4604 ms, PROVIDER_READY 4826 ms, BOOTSTRAP_DONE 4830 ms, longest >100 ms task 260 ms, 7 long tasks, 0 errors. No separate phone run. Trace: `GenesisChat`, `ThemeVars` and `ProactiveCore` no longer load before readiness; `ArchitectureMap` (181 KB) still loaded through `ExecutiveBoard`.
