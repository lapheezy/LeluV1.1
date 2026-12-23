# D113 — all cells kept where possible, hand-set shoulders

Clock start 2026-12-20T14:06:13Z. Branch `mission/vest-pendant-looks` from `90c4cac0`. Vest front only; Neko, pendant, Cosmos branch and old evidence untouched.

## Outline
- Mask mirrored contour below y=340; above y=340 the hand-set right-half curve (0,318) (34,326) (66,340) (92,356) (112,368) (132,374) (152,372) (166,362) mirrored; armhole edge is a quadratic curve from (166,362) to the mask contour at (201.1, 340). 3 mm SDF blur blends the join.
- Result: smooth shoulder straps with no spike and no centre neck dip. Bounds -201.8 .. 201.4 mm wide, -1.8 .. 374.2 mm high.

## Holes
- Same 32 Voronoi cells, Chaikin 4 passes, inset per cell as far as possible up to 11 mm while keeping the hole at least 25 mm across.
- 8 cells were too small for 25 mm at 0 inset and were merged into their nearest neighbour cell (listed in the json). No cell was dropped for being small.
- 14 cells were inset and built. After the 3 mm blur + 0.5 mm level set only 10 holes remain in the final mask; 4 small holes closed in smoothing.
- Insets used: 2.49 to 11.0 mm.
- Minimum band width (quietest band): 5.7 mm.

## Mesh
- 12 mm thick, 6 mm lips, 1.5 mm grid. One watertight body: 127,720 faces, 0 boundary / nonmanifold / zero-area, 1 STL component. Width 405.0 mm, centred on x=0. Height 308.25 mm. Symmetry 0.0 mm.

## What still does not match the photo
- The panel is too short: 308.25 mm instead of about 530 mm. Voronoi holes near the hem ate into the hem band and the drips were cut off, so only short stubs remain.
- Only 10 holes in the final panel, not 32: 8 cells merged, 4 small holes closed in smoothing, and the remaining 10 are very large with 6 to 30 mm bands.
- Minimum band 5.7 mm is much thinner than the 22 mm of D110.
- No hardware; flat lime colour.

## Slowest step
Per-cell binary search on the inset and the 0.25 mm raster, about 33 s per run (two runs: one fix for a MultiPolygon width call).
