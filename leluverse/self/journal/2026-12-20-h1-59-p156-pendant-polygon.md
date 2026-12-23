---
date: 2026-12-20
title: P156 pendant body from the photo contour with Douglas-Peucker 1.0 mm
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P156 — photo contour polygon body

Pendant only; vest files untouched.

## What was done
- Took the P152 clean copper contour (strip and module repaired, left and right averaged, symmetric), simplified with Douglas-Peucker at 1.0 mm: 9 vertices.
- Vertices: (0,0.02), (-10.02,9.72), (-6.96,20.92), (-2.8,27.42), (-2.2,33.92), (2.2,34), (2.8,27.42), (6.96,20.92), (10.02,9.72).
- Rounded: side corners r2.5, tip circle r1.2 at (0,1.2) bottom y0, shoulder bends r0.8, neck corners r0.35; neck 4.4 wide y32.5..34. Width 19.38, widest y 10.63.
- Glass: P149 teardrop uniform scale 0.767, min gap 1.200; top gap 8.856, side gap 1.484, largest corner gap 3.596 at y 10.84. Glass 13.70 wide, y 1.55..25.14.
- Emblem scale 0.84, margin 0.605. Tabs/bail/ring/chain/depth as P155; overall 22.0; 55 watertight. Guard pass. Commit and push.

## What went wrong
- Ran out of the 4 min edit window during code setup: tip fillet lowered the bottom, and the glass fit put the tiny glass tip outside the inset V. Fixed in the job: explicit tangent tip circle and glass anchor lifted 0.42 x scale. Report about 0.5 min late.

## What still does not match
- Red outline sits on the photo copper on the sides, corners and bottom tip, but the red neck stands outside the photo copper at the top.
- Glass is small (13.7 wide); top frame band 8.9 mm; emblem smaller. Tabs lower than photo; chain V rise 44.64 < 60.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p156.py`.
