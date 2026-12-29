---
date: 2026-12-20
title: V125 vest rebuilt from the photo mask outline and real holes
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# V125 — vest from the photo mask

Vest only; pendant files untouched.

## What was done
- Took the white silhouette of lelu-vest-mask-clean.png (right panel), outer contour to 300 points, holes to 60 points each.
- Scale 0.6532 mm/px, vest width 405.0 mm, height about 538 mm.
- 20 real holes (>=50 px2, >=2 mm from edge; one 43 mm2 edge sliver dropped). Largest 10656.5 mm2, smallest 22.2 mm2.
- Gel slab 12 mm thick, top lip r 6 mm, holes open through, single watertight shell, 0 non-manifold edges. Saved outline JSON in the evidence folder.
- Guard pass. Overlay match: mean 0.69 mm, max 4.60 mm. Six pictures opened: front looks like the photo gel with big organic holes and drips.

## What went wrong
- Three failed runs on script wiring (Point on array, junk edge line, ref height, filter order). Each run 7.5 s; report about 1.5 min late.

## What still does not match
- Solid band clipped at 6.5 mm, not 22 mm (22 mm closes two photo holes).
- Bottom lip square; no gel bulge/gloss; side blocks not placed.

## How she can redo it
Run `docs/missions/h1-58/engine/job_v125.py`.
