# D111 — D110 Voronoi net: opened outline and rounded junctions

Clock start 2026-12-20T13:51:37Z. Branch `mission/vest-pendant-looks` from `8a5b80aa`. Vest front only; Neko, pendant, Cosmos branch and old evidence untouched.

## 1. Silhouette
- Took the mirrored mask outer contour C0, filled it solid at 0.25 mm raster, ran a 9 mm disc opening on that solid shape only, then a 2 mm SDF blur + 0.5 mm level set to remove the raster steps.
- Area before 133,103.9 mm², after 130,070.3 mm². Bounds now -202.3 .. 202.2 mm wide, 0.5 .. 539.0 mm high.
- The outline still shows two thin shoulder spikes. The spikes are wider than 9 mm at their base and taper, so a 9 mm opening does not remove them. The centre neck notch is reduced but a small dip remains.

## 2. Junctions
- Same 32 centres, Voronoi cells clipped to the opened C, each shrunk 11 mm: 30 holes before closing.
- Closing on the finished gel with a 12 mm disc (dilate 6, erode 6) closed 4 holes; 26 stayed open. Minimum hole width 13.2 mm, so the 25 mm rule was not met.
- Reduced to a 9 mm disc as instructed. Result: 26 holes open, 4 closed, minimum width 13.0 mm. The 4 closed holes were small Voronoi cells at the sides.
- The 9 mm closing also shortened the drips: panel height 490.5 mm instead of 542.3 mm with the 12 mm disc.

## 3. Mesh
- 0.25 mm raster for the outline and closing, 3 mm SDF blur, 0.5 mm level set, 1.5 mm surface grid, 12 mm thick, 6 mm lips.
- One watertight body: 212,604 faces, 0 boundary / nonmanifold / zero-area, 1 STL component. Bbox 405.0 x 490.5 x 12.0 mm, width 405.0 mm, centred on x=0.
- Symmetry: max mirror deviation 0.0 mm (limit 0.2 mm), pass.

## Hole count
- 30 holes after the 11 mm inset, 26 kept after the 9 mm closing. 4 closed.

## What still does not match the photo
- Shoulder spikes remain: the 9 mm opening is too small for these tapered points.
- Neck has a small centre dip left.
- Junctions are only slightly rounded; the Y corners still read as straight Voronoi edges.
- 4 small holes closed and the smallest open hole is 13.0 mm across, under the 25 mm target.
- Drips are shorter than in D110 because of the 9 mm closing.
- No hardware; flat lime colour.

## Slowest step
The 0.25 mm raster closing plus the 1.5 mm mesh build, about 65 s per run; two runs (12 mm then 9 mm disc).
