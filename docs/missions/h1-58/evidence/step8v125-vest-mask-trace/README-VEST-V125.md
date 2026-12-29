# V125 — vest rebuilt from the photo mask: outer outline + real holes (guard PASS)

Vest only. Pendant files not touched. Head `2d8c3acd`. Clock: report 17:26Z, about 1.5 min late (three failed runs on script wiring; run time only 7.5 s).

## Guard: PASS
- Width 405.0 mm (405 +-2), thickness 12.0 mm, lip radius 6.0 mm: pass.
- Watertight body: True, 0 open edges, 0 non-manifold edges, 0 zero-area faces, 1 shell: pass.
- Hole count equals the photo count: 20 = 20: pass. (Raw mask holes >= 50 px2 = 21; one is a 43 mm2 edge sliver 0.9 mm from the outer edge at the neck, a mask artefact, dropped by a 2 mm edge-distance filter.)
- Outline JSON saved: step8v125-vest-outline.json: pass.

## What was built
- Mask: right panel of docs/missions/h1-58/reference/lelu-vest-mask-clean.png (x >= 640, 624 x 825). White = gel, black = background/holes. Close + open 3x3 px to remove 1 px speckle.
- Outer contour: largest white contour, resampled to 300 points. Mask width 620 px -> scale 0.6532 mm/px, vest width 405.0 mm, height about 538 mm. Outline JSON stores points in mm, scale, anchors.
- Holes: all black regions inside the silhouette with area >= 50 px2 and at least 2 mm from the outer edge: 20 holes, each resampled to 60 points, same scale. Largest hole 10656.5 mm2, smallest 22.2 mm2. Hole areas (mm2): 10656.5, 4971.2, 4570.6, 3345.2, 2847.6, 2379.4, 2343.3, 1408.2, 1159.0, 1111.4, 838.3, 817.4, 682.0, 590.1, 303.6, 118.8, 104.4, 28.7, 27.3, 22.2.
- Body: gel slab 12 mm thick on the traced polygon with the 20 holes open through. Top lip rounded r 6 mm (top surface z = sqrt(36 - (6-d)^2)), bottom face flat at z -6. Mesh grid 1.4 mm, boundary segment 1.3 mm, single watertight shell.
- No Voronoi cells, no invented centres: the old hole layout is gone.
- All six pictures opened: front, three-quarter, side, top, front vs photo, overlay.

## Outline match (model outline vs raw mask contour, mm)
- Mean 0.69 mm, largest 4.60 mm (at the jagged drip tips and small mask notches). Overlay picture: red model outline sits on the white silhouette, orange hole outlines sit on the black holes.

## What still does not match
- Solid band: clipped holes at 6.5 mm from the outer edge, not the 22 mm asked; at 22 mm two photo holes closed (19 of 21 kept), so I kept all 20 real holes and report the smaller band. Min band is 6.5 mm.
- Bottom lip is square (flat bottom face); only the top lip has r 6. A symmetric double lip needs a mirrored build or a boolean half.
- Mask noise: thin spikes / 1-2 px notches carry into the outline (max 4.6 mm deviation at drips); some white specks inside big holes were not modelled.
- Profile is a flat slab with rounded top edge: no gel bulge, gloss or transparency; render is flat green shading, no material look.
- Side part blocks (module / strip / sensors) are not placed; photo has sensor buttons and the centre unit.

## Slowest step
Script wiring, not geometry: three failed runs (Point() on an array, junk edge-count line, ref height mismatch; then hole filter placed before outer polygon). Each run is 7.5 s (trace, 1-shell mesh, six renders).
