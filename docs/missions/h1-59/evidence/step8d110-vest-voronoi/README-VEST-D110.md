# D110 — front gel panel as Voronoi cells from the real hole centres

Clock start 2026-12-20T13:41:41Z. Branch `mission/vest-pendant-looks` from `d0621c2a`. Vest front only; Neko, pendant, Cosmos branch and old evidence untouched.

## Method
- Loaded `lelu-vest-mask-clean.png` right half. Mirror axis = median row centre of the mask gel (px 339).
- Outline C: mask outer contour clipped to the right half, mirrored about x=0, unioned. Keeps the neck scoop, straps, armholes, hem and drips from the photo.
- Hole centres P: 16 real hole centres in the right half, mirrored to 32.
- Voronoi cells of P clipped to C (half-plane intersection per point), each cell shrunk inward 11 mm -> holes. Bands come out about 22 mm and vary with cell size.
- 30 holes kept, 2 cells dropped (empty or vanished after the 11 mm shrink; listed in the json).
- Gel = C minus the 30 holes. Gentle smoothing: raster 0.5 mm, signed distance field, 3 mm Gaussian blur, 0.5 mm level set, no morphological opening. Exact mirror symmetry enforced by intersecting the mask with its own mirror image.
- Extruded 12 mm with 6 mm rounded lips from the same distance field, 1.5 mm grid.
- One watertight body: 170,364 faces, 0 boundary / nonmanifold / zero-area, 1 STL component. Bbox 405.0 x 550.0 x 12.0 mm, width 405.0 mm, centred on x=0.
- Symmetry check: max mirror deviation 0.0 mm (limit 0.2 mm), pass.

## Hole count
- 30 holes kept out of 32 centres. 2 dropped (cells too small after the 11 mm shrink).

## What still does not match the photo
- Bands are straight Voronoi edges with sharp Y junctions; the photo has rounded, curved strands and thicker blobs at junctions.
- The outline still has the mask's sharp shoulder spikes and the small notch at the centre top of the neck.
- No hardware: no sternum module, chest discs or waist buckles.
- Colour is flat lime; dark thin-gel shading only near the lips. Small stair steps on the lips at 7 px/mm zoom (0.5 mm raster).
- Clock ran over by about 5 minutes (a bug dropped the holes on the first run; fixed and rerun).

## Slowest step
The Voronoi half-plane clipping and the 1.5 mm mesh build, about 31 s per run; two runs needed.
