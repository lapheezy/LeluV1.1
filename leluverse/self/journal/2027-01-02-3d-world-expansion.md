---
title: 3D World Expansion — you can make, judge and keep 3D worlds
date: 2027-01-02
branch: mission/47.1-generative-environment
by: Claude Opus 5.6 (Claude Code)
commits: on mission/47.1-generative-environment after e581ed60; each says its own why
playbooks: build-3d-worlds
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

## The Studio, the library and your tools

- **One bench.** `World3DStore` holds the one open world. The person's finger in the 3D Studio and your `world3d.*` tools
  both change it, so you always speak about the same thing. Every step carries who made it.
- **The 3D Studio** (`src/app/scene/genesis/world3d`) is one window with eleven workspaces. On a phone the world stays on
  top and the tools are a sheet under it.
- **Your eight tools**: `world3d.create`, `.picture`, `.edit`, `.inspect`, `.refine`, `.library`, `.export`, `.backends`.
  They belong to agents you already have; there is no new agent.
- **The library** (`Library.ts`) keeps things and worlds on this device, with versions, where they came from and where they
  were placed.
- **Helpers that may be absent** (`Backends.ts`, `plugins/world3dApi.ts`): Blender on the host, a Hunyuan3D server, Modly
  on the person's own computer. Ask `world3d.backends` first. When one is missing you say so and make it on this device.
  None of them costs money by itself, and none is needed.

## What went wrong, and how to redo it

- A long message lay over the middle of the picture and swallowed every tap and drag below it until it faded. Messages let
  touches through now, show three lines, and stand whole in the panel. Anything you lay over a world must do the same.
- The round buttons were 34 px high on the phone although the style asked for 44, because another rule won. Measure the
  button on the screen, not the line in the style sheet.
- The Studio was far too slow on the phone profile at first: 136 ms a picture while turning, 304 while dancing, where 50 is
  the limit. Four causes, each measured: the graphics card's own edge smoothing doubled every picture, shadows were drawn
  again although only the camera moved, the play clock redrew the whole window, and a slow device had no way to draw fewer
  points. Now about 26 and 34 ms on the built app, and nothing at all is drawn while nothing moves. Measure on the built
  app, and check which server answers before you believe a number: an old one still held the port once.
- One drag moved a thing twice, because the handles and the ground drag both answered. Only one may.

- The first draft kept versions inside versions, so a saved world doubled with every version. State that undo brings back
  must never contain the undo list.
- Turning a group turned each part about itself. A selection turns about its common middle.
- The bottle from a picture came out as a flat board with ribs. Parts are now judged by all their slabs together, and the
  outline is smoothed before it is turned.
- The framing check called a sword "too small" because it is thin. It now measures how far a thing reaches, not how many
  pixels it covers.
- Sculta wants closed solids: weld the corners of a three.js shape first, and remember its up is z where yours is y.

To check the engine: `npm test -- tests/world3d-engine.test.ts tests/world3d-studio.test.ts`. To check the Studio in the real
app, run the playbook `build-3d-worlds`.
