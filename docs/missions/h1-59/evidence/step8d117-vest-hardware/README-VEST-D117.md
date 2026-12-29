# D117 — D116 gel net plus hardware parts

Clock start 2026-12-20T14:17:57Z. Branch `mission/vest-pendant-looks` from `b02b7ab3`. Vest front only; Neko, pendant, Cosmos branch, D110 and D116 evidence untouched.

## Guard result: PASS
- Gel holes 30 (required 30). Height 519.5 mm (required 519.5 +- 1 mm). 5 main hardware bodies, all watertight, plus 6 small detail bodies (2 lime rings, 3 studs, 1 leaf mark). All 11 part STLs watertight.
- Clock: 132.7 s run; two failed starts (a name replace and a print key) pushed the report past 5 minutes.

## Placement: rule 4 NOT met
The D116 net has a 22 mm band all over, so the large parts cannot sit fully on gel. Each part was searched up to 25 mm along x/y for a spot on gel; none was found. Each was placed at the lowest-overlap spot within 25 mm:
- sternum module: asked (0, 310.0), at (0, 335.0), moved 25.0 mm, overhang 1321 mm2. Still covers two holes.
- disc R / L: asked (+-120, 413.9), at (+-111.4, 390.4), moved 25.0 mm, overhang 509 mm2 each.
- buckle R / L: asked (+-168, 185.4), at (+-144.5, 193.9), moved 25.0 mm, overhang 1521 mm2 each.
- studs: asked at 0.56H, 0.52H, 0.48H; 0.48H sits 8 mm below the module edge, so stud 2 and stud 3 clamped onto the module face at y=288.0. Leaf mark at 0.63H, on the module face.

## Parts (in the D116 frame, H = 519.5 mm, gel top z = +6.0 mm)
- part-sternum-module.stl: rounded block 44 x 112 mm, r 12 mm, depth 10 mm, at (0, 335.0).
- part-stud-1..3.stl: r 4 mm, depth 4 mm, on the module front.
- part-leaf-mark.stl: ellipse 18 x 8 mm, depth 1.5 mm, at 0.63H.
- part-disc-R/L.stl: diameter 52 mm, depth 9 mm, at (+-111.4, 390.4); part-ring-R/L.stl: lime ring r 22..30 mm, depth 6 mm around each disc.
- part-buckle-R/L.stl: rounded block 34 x 66 mm, r 8 mm, with a 14 x 20 mm tongue down, depth 12 mm, at (+-144.5, 193.9).
- Gel unchanged: vest-front-d117.stl, same 30 holes, outline, 519.5 mm height, 405.0 mm width, symmetry 0.0 mm, one watertight body (175,556 faces). I opened both pictures.

## What still does not match
- Parts sit over holes, not on gel (see above). The module should sit on a wider centre band like the photo.
- Hardware is simple extruded shapes with one dark colour; no leaf detail on the disc, no straps or belt.
- No gloss shading, shadows or hardware detail like the photo.

## Slowest step
The part placement search (25 mm x 36 directions x shapely overlap) plus gel build and render, about 133 s per run.
