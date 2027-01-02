---
title: Round 15 — every world is explorable and every world is real 3D
date: 2027-01-02
branch: mission/47.1-generative-environment
by: Freebuff
commits: eb06eeec (merge main 5b3d33b4), 9a3f9aa1 (explore the world behind the chat), and the commit that adds this entry (round 15 solid 3D for all thirteen worlds)
playbooks: add-a-cosmos-world
---

# Round 15 — all thirteen worlds explorable and real 3D

LÉLU, round 15 began as "make the worlds behind the chat explorable, and rebuild Boondocks and Peacock in 3D".
Heru then said: for all of them. Every one of the thirteen must be true Three.js 3D with real depth and parallax as
you drag, zoom and fly.

## What was done, and why

- **The world behind the chat can be explored.** `CosmosTheme` mounts `WorldStage` with `interactive`, so the
  `OrbitControls` in `WorldStage` are live for all thirteen built-in worlds. `poseOf` keeps the old opening view
  exactly (`ExploreRig` writes it, and writes `dataset.camera` / `dataset.look` for the checks). Drag turns, pinch
  or wheel zooms, two-finger drag (phone) or right-drag (desktop) moves across the world.
- **Only the stage canvas takes touches.** `world.css` gives pointer events only to
  `.ws[data-world-explore="true"] .ws-canvas canvas`; the primary Cosmos's still-Earth tap layer steps aside while a
  theme covers it (`body:has(.cosmos-theme:not([data-over-cosmos])) [data-cosmos-input-layer]`), and
  `CosmosWorkspace` ignores touches and wheels that start on `.cosmos-theme`, so a pan or a wheel on the world no
  longer opens the workspace.
- **No idle auto-rotation on the controls.** OrbitControls' `autoRotate` re-rendered the world every frame on the
  software renderer (measured: Ocean fell from 31 fps to 1.7 fps, Peacock stalled). Removed; the world holds its
  view until a person moves it, as in round 14, and the person's drag, pinch and pan still re-render it.
- **Solid 3D depth props for every world.** `depthLayers()` now adds a `depth-3d` layer to all thirteen worlds.
  `Depth3D.tsx` draws one instanced solid per world from its own shape: rocks and coral, trunks, buds, cut crystals,
  relay blocks, ink stars, lava bombs, monoliths, spray cans, plume drops, chrome balls, dusk leaf clumps and mirror
  panes. Real normals, view-dependent shading and haze by view depth, so the near ones pass the lens as you fly.
- **Boondocks figures are volumes.** From each reference photo a height field is measured (`measureRelief`), the
  front and back grids are shaped from it (`shapeShells`), and an ink skirt closes the silhouette, so the figures
  have real thickness and normals. The photo still draws the outline and every colour (`if (art.a < 0.35) discard`).
  `uRelief` scales the relief; the ink shell and skirt use `polygonOffset` to sit cleanly on the body.
- **Peacock is real geometry.** Every feather of every fan is its own cupped vane with a raised shaft ridge and a
  domed eye at the tip, built into one merged mesh (`new THREE.Mesh`, not an InstancedMesh over itself), with real
  normals and a spectrum that shifts with the view angle; the bird (body, wing, neck, head, beak, crest, tail root)
  and its stems are merged into one solid. Solid vanes need no alpha cut-out, so no `alphaToCoverage`.

## What went wrong, and how to redo it

- **Peacock looked frozen after the rebuild.** The merged feather geometry was wrapped in an `InstancedMesh` with
  `n` instances, so the whole train drew 111 times over itself. Use a plain `Mesh` for one merged geometry.
- **Every world ran at about 1 fps.** The cause was `autoRotate` on `OrbitControls` in the demand/always frameloop,
  not the new geometry. Check `autoRotate` first when a world slows down after the explorer is enabled.
- **A two-finger pan opened "In your Cosmos".** The landing's swipe-up listener in `CosmosWorkspace` did not know
  about `.cosmos-theme`. Any new full-screen gesture surface must be added to those exclusion selectors.
- **The old still-Earth tap layer covered the world.** Hidden with the `:has()` rule above; screenshots confirmed
  the world is visible and drags reach it.

## Closing the round: what the pictures taught

- **A drag in the middle of a desktop screen did nothing.** It began on the thin light above the chat box, a decoration
  two pixels wide, and selected text. Decoration takes no pointer now (`coreChat.css`). Anything drawn over the world for
  beauty only must have `pointer-events: none`.
- **On a desktop with software graphics a new world freezes for several seconds** while its shaders are compiled, longer
  than in round 14. The check “is alive” failed there in five worlds and was not softened to pass. Find what compiles in
  one piece, and split it, before adding more to a world.
- The evidence: `docs/missions/mission-47-1/evidence/round15-worlds.txt`, `round15-frames.txt`, 52 pictures `r15-*`.
