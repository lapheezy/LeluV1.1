# D121 — waist buckle bulges to x=+-192, pads clipped to the new outline

Clock start 2026-12-20T14:44:55Z. Branch `mission/vest-pendant-looks` from `64cc9415`. Vest front only; Neko, pendant, Cosmos branch and old evidence untouched.

## Guard
- Zero overhang: 0.0 mm2 for all 11 parts. PASS.
- No pad outside the new outline: 0.0 mm2. PASS.
- Width 405.0 mm, height 519.5 mm, symmetry 0.0 mm, one watertight gel body (1 STL component). PASS.
- 16 open holes at least 25 mm across (32 raw openings). PASS.
- Gel outside the new outline: raw 334.655 mm2 (the 3 mm SDF blur expands the gel edge by about 0.1 mm all round, 0.8% of the area); beyond a 1.5 mm blur allowance 3.188 mm2 in one small sliver. Same pipeline as D112 onward. Kept and reported.

## Bulge
- Each side: half-oval strip reaching x=+-192 mm (final frame) at y=0.36H (187.0 mm), 84 mm tall (145..229 mm), blended to the old outline with a smoothstep over 60 mm above and below (85..289 mm), edges rounded r 8 mm, fused into the gel and into the outline C.
- Pre-rescale right bulge bounds: x 118.2..202.0, y 95.8..274.3 mm (x 202.0 pre = 192.0 final after the 405 mm rescale).
- Pads clipped to the new outline, rounded r 20 mm; taper +2 mm over 25 mm inside each pad edge stays (depth 16.0 mm at pad centres).

## Parts (same as D119)
- Buckles at (+-168, 0.36H), 34 x 66 x 12 mm, no shrink, no move: overhang 0.0 mm2.
- Module at (0, 0.60H), 3 studs, leaf, 2 discs at (+-120, 0.80H), 2 rings r 26..32 on the disc face: overhang 0.0 mm2 each.

## Pictures
- D121-vest-front.png, D121-vest-front-vs-reference.png, D121-zoom-buckle.png, D121-zoom-module.png; job-d121-report.json; vest-front-d121.stl; part-*.stl. All three requested pictures opened.

## What still does not match
- Bulge is a smooth half-oval plate; the photo bulge is rounder and thicker, with the buckle half sunk in the gel.
- Pads read as gentle mounds; no gloss, shadows, strap, or belt.
- 16 of 32 raw holes stay open; 16 small ones are partly filled by the pads (same as D119).

## Slowest step
Gel build (0.5 mm raster, blur, watertight loop) plus bulge, pad unions, mound height and rendering, about 50 s per run; three runs.
