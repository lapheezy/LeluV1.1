---
date: 2026-12-22
title: "Phone crash: one WebGL probe, measured phone budget and scene disposal"
by: Freebuff
commits: []
playbooks: []
---

The phone tab was killed because the Genesis load was too heavy: 344 MiB heap, 205,798 triangles, 151 draw calls, 6 WebGL contexts and 1–2 fps at 390×844. A killed Safari tab explains the "importing a module script failed" error.

What was done:
- One shared capability probe (`src/core/runtime/webglCapability.ts`) reads the renderer from a live world or avatar canvas. All six throwaway probes were removed. A load creates exactly 2 WebGL contexts (world + 2D companion) and 0 context-lost events.
- A measured phone budget (`src/app/scene/genesis/phoneBudget.ts`) uses narrow viewport/CPU/memory, not only the user agent. On phones it drops the heavy deep-cosmos layer (1,345 meshes / 266k triangles), composed GLTF objects, the Forge avatar/room set in v2, and low-geometry work on the Core, rings, veins, cosmic field, planet and textures. It uses the 2D companion rig instead of the 3D GLB. Desktop stays unchanged.
- Scene resources are disposed on unmount in `SceneResourceDisposer.tsx`. R3F's planned-unmount `forceContextLoss` is suppressed so a scene switch is not recorded as context loss.
- Proof at 390×844 dpr 3: 117–124 MiB heap after GC, 19.5k–22k triangles, 51–58 draw calls, 2 contexts, 0 lost, fps 4. At 360×780 dpr 3: 110 MiB heap, 16.8k triangles, 38 calls, 2 contexts, 0 lost, fps 2. A 217 s run with two scene switches had 0 page errors and 0 context losses. Textures: load created 12 / deleted 2; after three switches created 39 / deleted 18, with each active scene holding 2–5 live textures.

What went wrong: the heavy 1,345-mesh group appeared after a delay and was not the avatar or CreativeObjects3D; it was the deep-cosmos layer with a composed object. Also R3F fires `forceContextLoss` on normal unmount, which looked like context loss until replaced.

How to redo: share the live-context capability module, gate heavy layers with `phoneBudgetActive()` before they load, use a scene resource disposer on every R3F canvas, and prove with measured viewport metrics plus a long run with scene switches.
