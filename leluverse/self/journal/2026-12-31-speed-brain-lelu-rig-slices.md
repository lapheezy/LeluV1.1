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

**Measurements.** Pending cut 16 measurements.
