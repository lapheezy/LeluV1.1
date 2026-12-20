# P156 — body from the photo contour: Douglas-Peucker 1.0 mm (guard PASS)

Pendant only. Vest files untouched. Head `0798f57e`. Clock started 18:23:30Z, stop 18:27:30Z, report 18:29:30Z (about 0.5 min late; 7 runs, the first 6 failed during code setup).

## Guard: PASS
- Total 40.0, body 34.0 (33.992): pass. Body width 19.38 (19.72 +-0.6): pass. Overall width 22.0 (22.0 +-0.6): pass.
- Frame min gap 1.200 (>= 1.2): pass. Emblem margin 0.605 (>= 0.6): pass. Depth 9.5 (<= 9.9): pass. All 55 bodies watertight: pass. Outline/glass JSON saved: pass.

## Method
- Clean copper contour from P152: strip (left, y 10.2..20.9) and module (right, y 9.8..14.3) repaired with straight lines between the clean rows above/below, left and right edges averaged (symmetric), smoothed. Above y 27.5 the shoulder line continues straight to the neck corner (2.2, 32.5); neck 4.4 wide from y 32.5 to 34.
- Douglas-Peucker at 1.0 mm tolerance (shapely simplify) gives 9 vertices.
- Vertices (x, y) in mm, clockwise from the tip: (0.00, 0.02), (-10.02, 9.72), (-6.96, 20.92), (-2.80, 27.42), (-2.20, 33.92), (2.20, 34.00), (2.80, 27.42), (6.96, 20.92), (10.02, 9.72). Count 9.
- Corners rounded: side corners (x 10.02, y 9.72) radius 2.5; tip radius 1.2 (circle centre (0, 1.2), bottom at y 0); shoulder bends radius 0.8; neck corners radius 0.35.
- Body: height 33.99, width 19.38 (rounded side corners pull in 0.33 from 19.71), widest at y 10.63 (31.3 %).

## Glass and frame gaps
- P149 traced teardrop, uniformly scaled to 0.767 (smallest gap 1.200 mm). It fits inside the body with no clip.
- Gap at the top (glass top 25.14 to body top 34.0): 8.856 mm.
- Gap at the sides: 1.484 mm at the glass widest row; the smallest gap 1.200 mm is near the bottom tip and lower sides.
- Largest gap at the corners: 3.596 mm at y 10.84 (the side corner band).
- Glass width 13.70, glass tip y 1.552, glass top y 25.144.

## Emblem and parts
- Emblem refit to the glass at 0.6 margin: scale 0.84, margin 0.605 mm, cyan to violet kept.
- Strip, module, bail, ring, chain, depth as P155: depth 9.5, overall width 22.0. 55 bodies watertight.
- JSON: P156-outline-trace.json (body outline, DP vertices, glass points) and job-p156-report.json.

## Pictures (all opened)
P156-front.png, P156-side.png, P156-three-quarter.png, P156-front-vs-reference.png, P156-overlay.png, P156-zoom-bail.png.

## Plain answer
- Does the red line sit on the photo copper edge along the whole outline: on the sides, side corners and the bottom tip, yes, it now sits on the copper edge (the side corners and lower sides match). Not at the top: the red neck (4.4 mm wide, y 32.5..34) stands above and outside the photo copper, because the photo copper closes to the ring there.
- The glass is a smaller teardrop (13.7 wide) with a 1.2 gap at the lower sides and bottom, and a thick band at the top (8.9) and corners (3.6), as asked for.

## What still does not match
- Top of body: neck column above y ~27.5 is wider than the photo copper shoulder, and the neck top (34) is above the photo copper edge.
- Frame band above the glass is very thick (8.9 mm at the top), because the glass had to shrink to 0.767 to keep 1.2 mm gap at the lower sides; glass is much smaller than the photo glass.
- Emblem (scale 0.84) is smaller than before, inside the smaller glass.
- Tabs sit lower than in the photo; chain V rise 44.64 mm < 60; strip lettering/picture edges rough as before.

## Slowest step
Seven 44 s runs (~5 min total). Code setup took 4 attempts: fillet of the sharp tip lowered the bottom (fixed with an explicit tip circle tangent to the DP edges), and the glass binary search anchored the glass too low in the narrow tip (fixed by lifting the anchor 0.42 x scale and shrinking the inset to 1.22).
