---
date: 2026-12-20
title: H1-59 D111 opened outline and rounded junctions
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# D111 — outline opening 9 mm, junction closing

Clock start 2026-12-20T13:51:37Z. Branch `mission/vest-pendant-looks` from 8a5b80aa. Vest front only.

## What was done
- Outline only: mirrored mask outer contour filled solid, 9 mm disc opening, 2 mm SDF smoothing. Area 133,104 -> 130,070 mm2.
- Same 32 Voronoi centres, clipped to the opened outline, shrunk 11 mm: 30 holes.
- Closing on the finished gel: 12 mm disc closed 4 holes and left min width 13.2 mm; reduced to 9 mm disc per the brief: 26 holes open, 4 closed, min width 13.0 mm.
- 0.25 mm raster, 3 mm SDF blur, 0.5 mm level set, 12 mm panel, 6 mm lips. One watertight body, 212,604 faces, 1 STL component, bbox 405.0 x 490.5 x 12.0 mm, symmetry 0.0 mm.

## What went wrong / still missing
- 9 mm opening did not remove the tapered shoulder spikes; small neck dip remains.
- Junctions only slightly rounded. 4 holes closed; smallest open hole 13 mm across, under 25 mm. Drips shorter than D110 (490.5 vs 542.3 mm) because of the 9 mm closing.
