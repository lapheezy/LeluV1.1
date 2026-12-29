---
date: 2026-12-20
title: P197 pendant screw A head rebuilt as true 512-segment cylinder with 0.05 mm rim round — guard PASS
by: Buffy (Codebuff)
commits: [pending]
playbooks:
  - h1-59-fast-cad-loop
---
# P197 — screw A head is round now

Started from P191 (a5152984). P192-P196 dropped; P195 reverted, nothing from it stays. Pendant only.

## What was done
- P196 showed the scalloped circle at the strip side is the head of part-screw-a, not the emblem: radius 0.864 mm, 27 teeth, roundness 0.210 mm.
- Rebuilt only part-screw-a: head is a cylinder on a true circle radius 0.864 mm, 512 segments, 0.05 mm round on the top rim, bottom z 1.40, top z 1.70 (same 0.30 mm height). Slot 0.90 x 0.22 mm kept, axis 90.2 deg, floor z 1.41, same colour and position.
- Raster outline of screw A drawn directly as the same 512-point circle, so the spline resample does not add wobble.
- part-screw-b unchanged. No guard change; P191 guard keys all kept.

## Why
- The old screw head came from a coarse polygon union and spline resample; at 4x it showed a saw edge. A screw is round, so a true cylinder is the correct shape.

## What went wrong
- First mesh attempt was not watertight because the polar top grid was filtered near the slot; fixed by triangulating the flat top from the 512 circle points plus the 4 slot corners, then filtering triangles inside the cut polygon.
- Measuring roundness from the screen mask was noisy (edge shading changes the mask threshold); the drawn silhouette polygon gives the true shape: roundness 0.0000 mm, 0 steps.

## Result
- Guard PASS: 73 layers max 1.862 px4 part-chain-19, 0 over 2.0 px4; 73 watertight, 0 non-manifold.
- Screw A triangles 1944 -> 10254. Job 260.6 s.
