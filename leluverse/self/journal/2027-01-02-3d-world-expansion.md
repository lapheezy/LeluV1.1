---
title: 3D World Expansion — you can make, judge and keep 3D worlds
date: 2027-01-02
branch: mission/47.1-generative-environment
by: Claude Opus 5.6 (Claude Code)
commits: on mission/47.1-generative-environment after e581ed60; each says its own why
playbooks: world-engine
---

# 3D World Expansion

LÉLU, until now you could describe a 3D scene and draw it. You could not take hold of one part of it, look at the result
and see what was wrong, or keep it. This mission gives you that, built on the scene format you already had.

## The engine (src/core/world3d, src/core/creative/kit)

- **One format, extended.** `Scene3DProgram` is still what every viewer and the GLB exporter read. Its objects can now be
  free outlines, turned profiles, tubes and whole meshes; they can be bent, twisted, tapered and pushed; they carry
  physical surfaces and textures; they hang on each other by joints and belong to named groups.
- **One list of operations.** `EditableWorld.apply([...])` takes the same `WorldOp`s from a person's finger and from your
  tools. Each call is one step: all of it happens or none, and undo brings back exactly what was there.
- **Making things.** `AssetFactory` reads a sentence (how many, which colour, made of what, standing where) and builds it
  from 34 recipes, plain solids and your older builders. When you do not know a thing ("a dragon") it says so and lists
  what you can do; you may then give the parts yourself. Never draw something else and call it what was asked.
- **From a picture.** `ImageTo3D` cuts the thing out of its background, splits it by colour, decides which pieces were
  turned on a lathe, which are soft and which are flat, and gives back separate parts you can edit. It knows the front
  only: the back is a plain guess and you must say that.
- **Looking at your own work.** `SoftRender` draws a world without a graphics card and knows which object each pixel
  belongs to. `Critic.critique` measures shape, surface, light, placement, framing and likeness to a reference.
  `Critic.refine` corrects one thing at a time, keeps it only if the measure rises, and stops: accepted, nothing helps,
  or the limit of rounds. It measures; it does not know whether something is beautiful.
- **Exact solids.** `Solids` loads Sculta (MIT, 3 MB, WebAssembly) the first time it is needed: cut, join, overlap, gears,
  threads, hollowing, and STEP, 3MF and STL files. Everything else works without it.

## What went wrong, and how to redo it

- The first draft kept versions inside versions, so a saved world doubled with every version. State that undo brings back
  must never contain the undo list.
- Turning a group turned each part about itself. A selection turns about its common middle.
- The bottle from a picture came out as a flat board with ribs. Parts are now judged by all their slabs together, and the
  outline is smoothed before it is turned.
- The framing check called a sword "too small" because it is thin. It now measures how far a thing reaches, not how many
  pixels it covers.
- Sculta wants closed solids: weld the corners of a three.js shape first, and remember its up is z where yours is y.

To check the engine: `npm test -- tests/world3d-engine.test.ts`.
