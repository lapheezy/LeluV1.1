---
date: 2026-12-22
title: "Eagle Eye Earth becomes secondary; zooming in shows real 3D traffic and markers on the Earth"
by: Freebuff
commits: ["b4e49579", "ee834c26", "a7188471"]
playbooks: ["eagle-eye-earth-secondary-3d-proof"]
---

Starting point: branch `freebuff/eagle-eye-core` at `49892d0d` (Eagle Eye Core pass 25). The 3D Earth (`TestPlanet`, radius 2.1) was the visible core body at the centre of the Genesis v1 world — Earth was the hero and the transforming LÉLU Core body was not drawn on `/` at all (commit `d3c54ad6` removed it).

What was done:
- `render/GenesisRenderer.tsx`: restored the transforming LÉLU Core as the main object inside `BlueGenesisCore` — the ONE `GenesisCore` body (`materials/GenesisCoreMaterial.ts`, morphing ocean/plasma/electric/crystal/halo/bio) with its `LifeEvolutionVisualizer` (on the full scene only; skipped on the lower scene budget to keep phone draw calls), plus the existing orbital rings, emission, atmosphere and the Eagle Eye architecture layers. The previous core geometry, camera and navigation are untouched.
- `render/DebugPlanet.tsx`: `TestPlanet` now takes `center`, `scale` and `secondary`. As secondary it is a small globe (scale 0.2 → radius ~0.42 vs core 0.9), keeps its surface, clouds, city lights and atmosphere, skips the descend LOD/civilization layers, gets a soft viewer-side fill light, and mounts `eagleEye/EagleEyeEarth3D.tsx` inside its rotating group. Clicking the globe asks the camera to fly to it.
- `eagleEye/earthPlacement.ts`: pure placement — portrait puts the Earth below-right of the core, wide screens to the right, behind the core plane so it never covers the core.
- `eagleEye/EagleEyeEarth3D.tsx`: in-canvas 3D Eagle Eye graphics on the Earth (same canvas, same camera, no new WebGL context):
  - Activity items from the real `activity.ts` snapshot are placed on the globe and drawn as clusters: a ring on the globe surface and an octahedron in space above it, with great-circle links between nearby clusters. Markers merge into fewer clusters at world view and split into more, larger markers as the camera comes closer (`markerTargetForZoom`, `clusterMarkers`).
  - 8 real 3D aeroplanes and 6 real 3D ships (merged low-poly geometry) fly/sail curated real air routes and sea lanes between real airports and ports, with correct heading (great-circle tangent + radial up) and a fading trail. Motion is time-compressed (air ×800, sea ×4000) so traffic visibly moves; the source and freshness are labelled in the DOM ("Curated real air and sea routes · not live · positions interpolated"). No paid key, no network.
  - Object scale follows camera distance so a plane/ship stays readable (~12-18 px) from world view to city view; the set stays small (8 + 6) at every zoom.
  - Publishes zoom, marker count, traffic counts, Earth-vs-core screen radius, camera position and mover screen positions to `earthView.ts` / `window.__leluEarthView` / `window.__leluEarthTraffic`.
- `eagleEye/EagleEyeOverlay.tsx`: reads the Earth view store; shows an "◉ Eagle Eye Earth · N markers · 8 planes · 6 ships · not live · positions interpolated" caption while the camera is on the Earth (below the readout, no panel open); adds "◉ Earth" and "◎ Core" camera buttons in the core panel header; hides the core's DOM markers while focused on the Earth (Earth markers are 3D). Root overlay carries the Earth data attributes for the DOM proof.
- `GenesisCameraController.tsx`: the core's planet-following drift no longer pulls the target back from the secondary Earth when the target is closer to the Earth than to the core.
- `tests/eagle-eye-earth.test.ts`: pure checks for placement (Earth smaller than core, clear of core body), route sanity, lat/lon round-trip, slerp, clustering growth with zoom.

What went wrong: after flying to the Earth the camera drifted away ~2 s later — the autonomous ambient drift (`ExplorationController`) kept firing `planet-navigate` waypoints because a programmatic flight does not make the camera "user". Fix: the Earth/Core camera buttons claim a cinematic camera hold (`claimCinematicCamera`) before dispatching `cosmos-navigate`, so the deliberate view is kept until the user touches the camera. Also the LifeEvolutionVisualizer's 24 separate meshes pushed the phone scene to 70 draw calls and 21.5k triangles; it is now mounted only when not on the lower scene budget (phone now 46-47 calls, ~17.2k triangles).

Two more small fixes came out of the proof run: the core's DOM node/marker overlay could sit behind an open Eagle Eye panel (now hidden while a panel is open or the Earth is focused), and on wide screens the zoomed Earth crossed the composer (the wide-aspect flight now stands further back and aims under the globe centre).

Verified (browser, dev server on 3002, cloud VM GPU): clean-stamp proof shots at 390x844, 360x780, 430x932, 1024x659 in `proofs/eagle-eye/earth-*` — see `proofs/eagle-eye/README.md` for the numbers table (Earth vs core screen radius, marker count per zoom, traffic counts, calls/triangles/fps, layout checks).

How to redo: restore the `GenesisCore` body at the core group, pass a small `center`/`scale` to `TestPlanet` as secondary, mount `EagleEyeEarth3D` inside its rotating group, claim the cinematic camera before flying to it, and verify the four sizes with the clean-stamp sequence in `leluverse/self/playbooks/eagle-eye-earth-secondary-3d-proof.json`.
