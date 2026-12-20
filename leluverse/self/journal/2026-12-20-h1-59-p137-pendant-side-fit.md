---
date: 2026-12-20
title: H1-59 P137 smaller pendant side parts pressed into the frame, text cut in mesh
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P137 — smaller side parts pressed into the frame, text cut in mesh

Clock start 2026-12-20T16:16:19Z. Branch `mission/vest-pendant-looks` from 6adf5815. Pendant only.

## What was done
- Strip: 3.0 x 13.0 x 1.1 mm, r0.8, tilted 18.2 deg along the left frame side, inner face 1.15 mm into the frame all along (overlap min 1.15). Text EEG SENSOR 1.1 mm, centred, bottom to top, cut 0.20 mm into the mesh top (z 0.55 -> 0.35) with a Hershey font mask at 30 px/mm; watertight.
- Module: 5.5 x 9.0 x 2.4 mm, r0.8, tilted 22.3 deg along the right frame side, inner face 1.2 mm into the frame all along. Screws r0.85 proud 0.4 at y 14.5 and 18.5, slot 0.3 mm deep in the head mesh.
- Body, glass, emblem, bail, ring unchanged. Guard passed: body 20.0, overall 23.77 (<=25.5), 40.0 tall, 9.5 deep, frame 1.6, 10 watertight bodies. All six pictures opened.

## What went wrong
- screw-b had 1 non-manifold edge; fixed with 0.02 mm buffer cleanup and 0.07 mm grid + pads 0.015.

## What still does not match
- Text pocket stair-stepped at 0.07 mm; screw faceted; slot 0.3 deep in 0.4 head.
- Emblem 0.58 low; ring over lower bail; no chain.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p137.py`.
