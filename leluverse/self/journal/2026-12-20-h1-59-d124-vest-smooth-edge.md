---
date: 2026-12-20
title: H1-59 D124 smooth silhouette from a 0.15 mm distance field
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# D124 — smooth gel silhouette

Clock start 2026-12-20T15:07:28Z. Branch `mission/vest-pendant-looks` from 004986b7. Vest front only.

## What was done
- Rebuilt only the gel mesh: D121 silhouette on a 0.15 mm grid, signed distance field, Gaussian sigma 0.15 mm, own marching squares, stitched loops, 3 Chaikin passes → 1 outer + 32 holes; rescaled to 405.0 mm; 16 open holes at 25 mm or more.
- Mesh: 0.6 mm boundary, 1.0 mm grid, Delaunay, 6 mm lip radius, same relief at half amplitude (thickness change <= 2 mm). 782,328 faces, watertight, 1 component.
- Copied D123 material, shading, light, parts and render (24 px/mm raster downsampled 3x to 8 px/mm). Front 3368 x 4285, drip 768 x 1056, junction 900 x 900.
- Guard passed. Run 278.8 s.

## What went wrong / still missing
- Geometry silhouette is smooth (wall vertex sequence checked), but the render still shows a fine scalloped shading along lips: thin sliver triangles between the 0.6 mm boundary and the 1.0 mm grid alternate normals. Fix next with a regular rim ring or better normals.
- No refraction; no belt or straps; clock overrun about 2.5 minutes.

## How she can redo it
Run `docs/missions/h1-59/engine/job_d124.py`.
