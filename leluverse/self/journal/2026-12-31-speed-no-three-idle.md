---
date: 2026-12-31
title: Three stays off the idle phone graph
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — no three.core after first paint when no canvas paints

**What was done.** `eagleEye/earthView.ts` now stores the secondary Earth
centre as a plain `{ x, y, z }` (`EarthCenter`) instead of importing `Vector3`
from three; `GenesisCameraController` does the same distance check with
`Math.hypot`. `FULL_BODY_COMMANDS` moved to the tiny
`avatar/bodyCommands.ts`, and `LeluCompanion` imports it from there instead of
from `LeluBody` (which imports `@react-three/fiber`, three, and GLTFLoader).
`LeluBody` still re-exports the constant for existing callers.

**Why.** After the software-GL canvas fix, the remaining post-boot JS included
`three.core` (366.6 KB) even though no world canvas was mounted. The request
graph showed it came through `EagleEyeOverlay -> earthView` (just `Vector3`)
and `LeluCompanion -> LeluBody` (just the command set). Both are pure values
that do not need three at all. The phone's 2D companion (`LeluRigRenderer`)
never needs LeluBody; keeping the constant separate stops the 3D body from
loading until a 3D canvas actually mounts.

**How to redo it.** Keep shared 3D command sets and store shapes in modules
that import no three types, and keep three behind lazy 3D chunks. Check
`first5s.mjs` on the 390x844 profile: `three.core` and `LeluBody` must leave
the post-boot list on SwiftShader while the home screen and the 2D companion
look and move the same. On a GPU device the world canvas still loads three via
its own lazy chunk.
