# D112 — 20 mm outline opening and Chaikin-rounded Voronoi cells

Clock start 2026-12-20T13:58:54Z. Branch `mission/vest-pendant-looks` from `51ba2f91`. Vest front only; Neko, pendant, Cosmos branch and old evidence untouched.

## 1. Outline only
- Mirrored mask outer contour filled solid at 0.25 mm raster, 20 mm disc opening, 3 mm SDF blur + 0.5 mm level set.
- Strap check passed (both straps present at x=+-130 near the top, neck scoop open). No fallback to 16 mm needed.
- The 20 mm opening also cut the drips, so the original solid below the hem line (y < 78 mm) was restored to keep the drips at full length.
- Area before 133,103.9 mm², after 129,472.7 mm². Bounds -204.5 .. 204.5 mm wide, -1.0 .. 527.2 mm high.

## 2. Holes
- Same 32 centres, Voronoi cells clipped to C, 4 Chaikin passes, inset 11 mm with round joins (quad_segs 10).
- Every hole checked for at least 25 mm across (largest inscribed circle diameter).
- 10 holes kept, 22 dropped (all because the hole came out under 25 mm across after the 11 mm inset). The dropped list is in the json.
- No closing and no opening on the finished gel. Only a 3 mm SDF blur + 0.5 mm level set.

## 3. Mesh
- 12 mm thick, 6 mm lips, 1.5 mm surface grid. One watertight body: 235,204 faces, 0 boundary / nonmanifold / zero-area, 1 STL component.
- Width 405.0 mm, centred on x=0. Height 528.0 mm. Bbox 405.0 x 528.0 x 12.0 mm.
- Symmetry: max mirror deviation 0.0 mm (limit 0.2 mm), pass.

## Hole count and height
- 10 holes kept, 22 dropped. Height 528.0 mm.

## What still does not match the photo
- Only 10 holes remain, so the panel is mostly a solid slab with a few openings; the photo has about 30 openings. The 25 mm rule plus the 11 mm inset removes most Voronoi cells.
- Two shoulder spikes still show as rounded bumps; the 20 mm opening did not remove them.
- Bands are very wide (40 to 80 mm) because the dropped cells merged into solid gel.
- No hardware; flat lime colour.

## Slowest step
The 0.25 mm raster outline opening and the 1.5 mm mesh build, about 78 s per run; two runs (the first cut the drips, so the hem restore was added).
