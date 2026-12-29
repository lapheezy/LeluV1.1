# P160 — raw contour, flat top 4.6 mm at y 31.30 (guard FAIL: no commit)

Pendant only. Vest files untouched. Head `9e0048e5`. Clock started 18:49:15Z, stop 18:53:15Z, report 18:51Z (on time; one 50 s run).

## Guard: FAIL (no model commit)
- Total 40.0 (39.99): pass. Depth 9.5: pass. Emblem margin 0.650: pass. 55 bodies watertight: pass. Bail seated gap 0.000: pass.
- Frame smallest gap 0.856 (0.4..1.2): pass. Frame largest gap 3.056 (limit 3.0): FAIL.
- Body-to-photo mean 0.116 (limit 0.10): FAIL. Largest 0.919 (limit 0.65): FAIL.
- Cause: the flat top at y 31.30 (x -2.3..+2.3) lies where the photo copper is not solid: the photo copper at the centre ends at y 30.75 and the ring gap is above it. Worst points are on the flat top: (1.13, 31.3) 0.919, (1.17, 31.3) 0.899, (1.08, 31.3) 0.895. Sides and bottom unchanged from P158.

## What was built
- Body: P158 raw clean photo copper contour, no simplification, 0.5 px smoothing, 2000 points, same scale 0.019646 mm/px, sides and bottom unchanged; top closed with a flat 4.6 mm wide (x -2.3..+2.3) at y 31.30, straight flare from the shoulders, no horns, no dip.
- Bail: P148 capsule 5.0 wide, seated 0.20 mm into the flat (gap 0.000), top y 40.0; bore, ring, chain unchanged.
- Tabs: strip y 9.9..20.7 centre 15.30 outer x -11.0; module y 9.9..14.4 centre 12.15 outer x +11.0; sizes unchanged; overall width 22.0.
- Glass unchanged: width 15.953, y 1.866..28.939. Emblem scale 1.04, margin 0.650, cyan to violet.
- Frame gaps: min 0.856, max 3.056; top 2.361, tip 1.866, side 1.187 at y 12.77, corner band max 1.684 at y 10.63.
- Body width 20.366. JSON: P160-outline-trace.json, job-p160-report.json.

## Pictures
P160-front.png, P160-side.png, P160-three-quarter.png, P160-front-vs-reference.png, P160-overlay.png, P160-overlay-top-third.png, P160-overlay-bottom-third.png, P160-zoom-bail.png.

## What still does not match
- Flat top at y 31.30 sits above the photo copper centre (which ends at 30.75); top points off copper up to 0.919 mm; frame max gap 3.056 mm at the flat-top corners.
- Tabs lower than photo; chain V rise 44.64 < 60; strip lettering rough.

## Slowest step
Single 50 s run; report on time.
