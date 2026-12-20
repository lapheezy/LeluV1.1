# P161 — raw contour, flat top 4.6 mm at y 30.75 (guard PASS)

Pendant only. Vest files untouched. Head `b488e586` (P160 evidence commit). Clock started 18:51:50Z, stop 18:55:50Z, report 18:56Z (about 0.5 min late; two 50 s runs).

## Guard: PASS
- Total 40.0 (39.99): pass. Depth 9.5: pass. Emblem margin 0.650: pass. 55 bodies watertight: pass.
- Bail seated gap 0.000 (0): pass.
- Frame smallest gap 0.857 (0.4..1.2): pass. Frame largest gap 2.613 (<= 3.0): pass.
- Body-to-photo mean 0.097 (<= 0.10): pass. Largest 0.593 (<= 0.65): pass.

## What was built
- Body: P158 raw clean photo copper contour, no simplification, 0.5 px smoothing, 2000 points, same scale 0.019646 mm/px; sides and bottom unchanged. Raw rows now run to y 29.9 (photo shoulder into the ring), then straight flare to a flat top 4.6 mm wide (x -2.3..+2.3) at y 30.75 (the photo copper top at the centre). No horns, no dip. Width 20.353 mm.
- Bail: P148 capsule 5.0 wide, seated 0.20 mm into the flat (gap 0.000), top y 40.0; bore, ring, chain unchanged (ring z gap 0.6).
- Tabs: strip y 9.9..20.7 centre 15.30 outer x -11.0; module y 9.9..14.4 centre 12.15 outer x +11.0; sizes unchanged; overall width 22.0.
- Glass unchanged: width 15.953, y 1.866..28.939, inside body. Emblem scale 1.04, margin 0.650, cyan to violet.
- Frame gaps: min 0.857, max 2.613; top 1.811, tip 1.866, side 1.187 at y 12.77, corner band max 1.687 at y 10.63.
- Body-to-photo: mean 0.097, max 0.593 at (1.21, 30.75) on the flat top right; second worst (-9.54, 10.83) 0.581 on the strip repair line.
- JSON: P161-outline-trace.json, job-p161-report.json.

## Pictures (opened)
P161-front.png, P161-side.png, P161-three-quarter.png, P161-front-vs-reference.png, P161-overlay.png, P161-overlay-top-third.png, P161-overlay-bottom-third.png, P161-zoom-bail.png.

## What still does not match
- Tabs sit lower than in the photo; chain V rise 44.64 < 60; strip lettering rough.
- Largest photo miss 0.593 mm on the flat top right corner (photo copper left/right of the ring gap are not symmetric).

## Slowest step
Two 50 s runs: first run put the flat top flare too low (max 0.754, mean 0.103); extended the raw rows to y 29.9 so the flare starts at the photo shoulder. Report about 0.5 min late.
