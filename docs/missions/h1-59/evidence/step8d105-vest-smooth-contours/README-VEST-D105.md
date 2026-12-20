# D105 — D104 front panel with smooth contours

Clock start 2026-12-20T12:38:30Z. Branch `mission/vest-pendant-looks` from `c37df6df`. Vest only; D96, D103, D104 files untouched.

## Smoothing used
- Loaded `lelu-vest-mask-clean.png` right half at 4x (nearest) and extracted outer contour 16 plus the same 13 void contours as D104.
- Fitted each closed outline to a periodic cubic B-spline (`splprep(per=1, k=3)`, smoothing `s` raised until control points <= 44): outer = 40 control points, holes = 30 to 44. Each curve sampled at 600 points; no pixel corners kept.
- Added the central rounded sternum pad (70 x 110 mm) at x=0, y=242 mm and cut two vertical voids (48 x 132 mm) beside it, leaving side strands. Same 13 hole positions as D104.
- Heightfield panel: 12 mm thick, 6 mm lip radius, boundary resampled every 2.5 mm, bent with the D96 front curve, scaled to 405.0 mm gel width.
- Pinch points where two smoothed boundaries touched were cut with a 1.6 mm disc; 120 faces of detached debris dropped.

## Result
- One body: 81,300 faces, watertight, volume 1,034,071 mm³, bbox 405.0 x 509.8 x 103.27 mm.
- 1 STL component, watertight.
- Pictures: front vs reference at same height on mid-grey, wet green; plus a zoom of the neck and one hole lip.

## What still does not match the photo
- Centre: the pad region still reads as a large solid slab with square notches at its left corners; the two side voids read wide, not as narrow slits beside a slim sternum strip.
- Narrow strands (left side, shoulder) still show ripple/rough edges from the 2.5 mm heightfield grid, and the hole lip highlight has small waves at 7 px/mm zoom.
- A small tear remains on the left neck scoop.
- No hardware pads or buckles (one gel body only, as asked).
- Drips are short and jagged; colour is brighter green than the yellow-lime photo.

## Slowest step
Making the mesh watertight: three mesh methods were tried; the heightfield approach left 3 nonmanifold edges at boundary pinch points, fixed by cutting the pinch discs and keeping the main component. Total clock ran over.
