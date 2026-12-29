---
date: 2026-12-20
title: H1-59 P126 pendant body watertight
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P126 — pendant body watertight

Clock start 2026-12-20T15:24:24Z. Branch `mission/vest-pendant-looks` from 0b179469. Pendant only.

## What was done
- P125 design kept: copper teardrop frame 1.6 mm, glossy black domed inset with 0.6 mm groove, flat oval bail 8.5 x 3 mm bore 1.8 mm, jumper ring 1.8 mm wire, 1.1 mm back plate.
- Fixed the three non-watertight bodies: stricter triangle filter (centroid 0.03 mm inside), dome tip erosion pair, keep largest shell and drop debris. All 5 bodies now 0 open / 0 non-manifold / 0 zero-area faces, 1 shell.
- Outline lower taper exponent 1.55 -> 0.84 so the r 2.2 tip blends without a neck bulge.
- Guard passed: 40.0 x 25.0 x 9.5 mm, frame 1.6 mm, five watertight bodies.

## What still does not match
- Bail and jumper ring are buried inside the frame top and invisible; they must rise above the body top with the ring in open air.
- Black inset highlight too weak; frame reads rounded, not a flat-faced bezel.
- No side pad, module or emblem yet.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p126.py`.
