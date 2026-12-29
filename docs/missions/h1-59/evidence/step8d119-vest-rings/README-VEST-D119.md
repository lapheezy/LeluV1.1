# D119 — D118 pad net with rings r 26..32 on the disc face (guard PASS)

Clock start 2026-12-20T14:34:38Z. Branch `mission/vest-pendant-looks` from `89284431`. Vest front only; Neko, pendant, Cosmos branch and old evidence untouched.

## Guard result: PASS
- Zero overhang for every part: max 0.0 mm2. 16 open holes at least 25 mm across. One watertight gel body (199,116 faces, 1 STL component).
- Width 405.0 mm, height 519.5 mm, symmetry 0.0 mm. 5 main bodies + 6 detail bodies = 11, all watertight.

## Pads and frame fix
- Same D118 net, same 5 pads and 6 mm growth, same hole filling, same hardware centres.
- Fix found in D119: D118 placed the pads in the pre-rescale frame, so after rescale to 405 mm the pads sat about 6 mm inward of the parts. This was the real cause of the 9.2 mm2 ring overhang and of the buckle overhang before that. Pads are now converted to the pre-rescale frame (x * 426.2 / 405.0) so they land under the parts at their exact centres.
- Pads: centre 70 x 146 at (0, 311.7); disc pads diameter 80 at (+-120, 415.6); buckle pads 58 x 90 plus tongue pad at (+-168, 187.0).
- Holes after pads: 28 raw openings, 16 open and at least 25 mm across. Widths (mm, sorted): 6.9, 6.9, 10.4, 10.4, 20.1, 20.5, 22.0, 22.0, 23.5, 23.5, 23.6, 23.7, 30.8, 30.8, 30.8, 31.1, 31.5, 31.5, 33.5, 33.5, 33.5, 33.6, 42.5, 42.6, 55.0, 55.1, 61.2, 61.2.

## Hardware (exact centres, no move, 0.0 mm2 overhang each)
- Sternum module (0, 311.7) 44 x 112 x 10 mm, r 12; studs r 4 at 0.56H and 0.52H on the face, stud at 0.48H on the gel pad 6 mm below the module edge; leaf mark 18 mm wide at 0.63H on the face.
- Discs diameter 52 mm, depth 9 mm at (+-120, 413.9); lime rings inner r 26, outer r 32, depth 3 mm, on the disc face (z from gel top + 9 to + 12).
- Buckles 34 x 66 x 12 mm at (+-168, 185.4) with 20 mm tongue down.
- Straps from the buckle pads: skipped because the clock did not allow a safe strap build and check.

## Pictures
- D119-vest-front.png, D119-vest-front-vs-reference.png, D119-zoom-module-disc.png; job-d119-report.json; vest-front-d119.stl; part-*.stl. I opened both requested pictures.

## What still does not match
- No straps from the buckles yet.
- Pads read as flat 12 mm plates fused into the 22 mm band; the photo has thicker rounded gel.
- Hardware is simple extruded shapes; no gloss, shadows, belt or strap texture.

## Slowest step
Gel build (0.5 mm raster, blur, watertight loop) plus pad unions and rendering, about 41 s per run; four runs were needed to find the pad frame error.
