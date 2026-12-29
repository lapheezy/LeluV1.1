---
date: 2026-12-20
title: P191 pendant guard measurement fix (marching-squares boundary, exact point-to-segment, sigma 0.02/0.01 mm) — guard PASS
by: Buffy (Codebuff)
commits: [c51c248f]
playbooks:
  - h1-59-fast-cad-loop
---
# P191 — guard measurement fix, no geometry change

P190 source and evidence committed and pushed: c51c248f. Pendant only. Vest, Neko, Cosmos branch and old evidence untouched.

## What was done
- Guard boundary points now come from marching squares on the 4x coverage mask (0.5-contour crossing points on grid edges, sub-pixel), not pixel centres.
- Deviation is exact point-to-segment distance to the nearest segment of the projected outline polygon. A boundary point is hidden if both adjacent pixels are covered by a later painter-order layer.
- Spline sigma: 0.02 mm for parts larger than 3 mm, 0.01 mm for the 63 chain links and the two screws.
- No mesh, geometry, colour or layer change. Guard limit stays 2.0 px4 (0.5 px at 1x) with zero over; both counts printed.
- Added 4x chain-link bend zoom of the worst part.

## Result
guard PASS True. 73 layers, max 1.862 px4 (0.466 px at 1x) worst part part-chain-19, total over 2.0 px4 = 0, total over 0.5 px4 = 48519, 73 of 73 layers zero over 2.0 px4. All earlier keys keep their values (emblem 10.52, line 0.45, bloom 0.15, frame gap 0.0, tip 1.092, height 40.0, glass 15.953, bail hole 3.0, 73 watertight, 0 non-manifold).

## Zooms
Rim, outer edge, bail, emblem and chain bend all clean: smooth outlines, no teeth, no white ring, no dark ring. Remaining cosmetic: faint copper strip ripple and stamp channel mesh-shading scallops.

## Times
front 87.5 s, side 93.8 s, three_quarter 112.5 s, outer-edge 15.3 s, bail 30.4 s, emblem 63.1 s, emblem 4x 281.6 s, chain bend 9.5 s; job 940.6 s. Slowest: zoom_emblem_4x.

## How to redo
Run docs/missions/h1-59/engine/job_p191.py with the shared venv; report is job-p191-report.json; README is generated from that report, never edited by hand.
