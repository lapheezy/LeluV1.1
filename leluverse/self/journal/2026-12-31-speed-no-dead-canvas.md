---
date: 2026-12-31
title: No dead canvas on a software renderer
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — do not build the world canvas where it cannot paint

**What was done.** The WebGL capability is now asked once at boot with a 1x1
context that is lost immediately (`probeWebglCapability` in
`src/core/runtime/webglCapability.ts`). In `GenesisScene`, when that answer is
a software renderer (SwiftShader, llvmpipe, no WebGL, Save-Data) the R3F world
canvas is not mounted at all. The DOM sky and the whole interface stay exactly
as they were. A canvas still mounts for `?perf-world`, for a measured-slow
device, and on demand when real H1-59 objects are placed in the Cosmos.

**Why.** Profiling the clean production build at 390x844 (cloud Chromium,
SwiftShader software GL, CPU 4x slower, 1.6 Mbps / 150 ms RTT) showed one
5-6 s main-thread task: three's `WebGLRenderer.setSize` resized the canvas to
390x844 and then 487x1055 even though the render profile had already decided
not to paint it. The runtime's own mark `[perf] PROVIDER_READY` was pushed to
about 20 s by that task. The canvas cannot tell us it is dead before it is
built, so a tiny probe before it is the cheap way to know.

**What went wrong before.** The capability was read only from the live world
canvas. That avoided a throwaway context, but it also meant the expensive
full-size canvas had to exist first. On a real GPU that cost is small; on a
software rasteriser it is the largest long task of startup.

**How to redo it.** Read `getWebglCapability() ?? probeWebglCapability()` in
the scene's initial state, keep the probe 1x1 with antialias off and call
`WEBGL_lose_context().loseContext()` on it. Never register the probe as a live
canvas. Gate mounting on `canPaintAtAll || showAssets`, and keep the frameloop
expression identical so the budget still owns every painted frame. Keep
`CoreHoldGesture` mounted either way, and when the canvas is skipped render the
transparent DOM `CoreTapTarget` button at the centre: the tap-the-core-to-chat
gesture lived on the R3F core mesh, so the 390x844 phone shot caught that it
went missing before the change was pushed. Check it on SwiftShader (canvas
count drops from 3 to 2, no setSize task, tap at 390x844 opens Chat Universe)
and on a GPU device (canvas still mounts).
