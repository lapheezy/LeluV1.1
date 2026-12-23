# D116 — D110 method, raised shoulder curve in the H frame (guard PASS)

Clock start 2026-12-20T14:14:41Z. Branch `mission/vest-pendant-looks` from `47e0f017`. Vest front only; Neko, pendant, Cosmos branch and old evidence untouched.

## Guard result: PASS
- Height 519.5 mm against the limit 0.92 H = 508.5 mm (0.940 H). PASS.
- Holes 30 against the limit 26. PASS.

## Outline
- D110 method from 8a5b80aa: 32 centres, 11 mm inset, 3 mm blur, 0.5 mm raster, no merging, no closing.
- H = 552.7 mm, base y = 0. Split at 0.62 H = 342.7 mm. Only change: outline above 0.62 H.
- Right-half curve in mm: (0,473.1) (44,482.0) (85,490.8) (118,503.0) (144,512.9) (170,517.3) (195,512.9) (213,497.4), mirrored; last point blended to the mask armhole edge at (202.5, 342.7).
- Outline bounds before: -202.5 .. 202.5 x 0.0 .. 552.7 mm. After: -213.1 .. 213.1 x 0.0 .. 517.3 mm.
- Drips keep the full mask length.

## Holes
- 30 holes kept. 2 cells vanished after the 11 mm shrink (mirror pair at centre (+-146.8, 479.0), cell area 625.6 mm2); listed in the json. No merging, no dropping for size.

## Mesh
- 12 mm thick, 6 mm lips, 405.0 mm wide, centred on x=0. Height 519.5 mm. Symmetry 0.0 mm. One watertight body, 175,556 faces, 0 boundary / nonmanifold / zero-area, 1 STL component. I opened both pictures.
- Strap top: flat and smooth, about 50 mm wide, no point, no dip. Neck: smooth scoop.

## What still does not match
- The panel still reads as a flat Voronoi net with an even 22 mm band. The photo has varied band widths, thicker gel at junctions and around hardware.
- Two small cells near the top strap are missing (vanished at 11 mm inset).
- The neck scoop is shallower than the photo and the armhole edge is not visible from the front, as in D110.
- No hardware (pendant, clasps), no gloss shading or shadows; flat lime colour.

## Slowest step
Voronoi clip, inset and 0.5 mm Raster/smooth, about 32 s.
