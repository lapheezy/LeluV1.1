---
date: 2026-12-31
title: Split LÉLU rig WebGL setup into idle slices
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — round 7 cut 16: LeluRigRenderer setup slices

**What was done.** The cold CPU profile showed the biggest post-ready task was
`LeluRigRenderer` first setup: WebGL context and shader compile, texture
upload with mipmaps, and first draw ran as one 482 ms task (292 ms on the
marks run at 4888 ms). In `LeluCharacter2D` the setup effect now waits on the
shared idle queue (`whenIdle(150)`) between renderer construction, `setLook`
and starting the animation loop. Cleanup cancels the staged work if the
component unmounts. No timer was added before the first screen.

**Measurements.** Baseline before the change (cut 15 cold profile): LeluRigRenderer first setup was one 482 ms task at 4507 ms (292 ms on marks); the 11 cold phone long tasks included this task and deferred chain tasks of 53-177 ms. After the change, two phone runs (390x844, CPU 4x, 1.6 Mbps/150 ms RTT): run 1 cold first UI 2543 ms, TBT 521 ms, 8 long tasks, last long task end 6488 ms, 240 JS / 1797 KB decoded, 0 errors; warm TBT 344 ms, last 5945 ms, fps 58.4. Run 2 cold first UI 2562 ms, TBT 424 ms, 10 long tasks, last long task end 6316 ms, 240 JS / 1825 KB decoded, 0 errors; warm TBT 389 ms, last 8512 ms, fps 59.4. Marks runs: first UI 2518 ms / 2531 ms, APP_START 3783 / 3790 ms, PROVIDER_READY 3905 / 3943 ms, longest task 189 / 182 ms (both under 200 ms), 0 errors. CPU profile run: first UI 2457 ms, APP_START 3697 ms, PROVIDER_READY 3835 ms, longest task 149 ms, 0 errors. Cold fixed 11 s list on cut 16: max task 166 ms, TBT 443 ms. Brain ready and first screen code paths were not changed; the small marks differences are host drift (profile run ready 3835 ms). No task over 200 ms remained in these runs.
