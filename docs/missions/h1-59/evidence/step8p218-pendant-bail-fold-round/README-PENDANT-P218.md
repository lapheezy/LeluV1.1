# PENDANT P218 — real pass False

## Shape changes
- Fold bottom: rounded end across the strap width. Longest flat segment 0.0 mm (limit <= 0.20); corner radius 1.62 mm (limit >= 0.15).
- Apex: one blended solid from the body join at y=28.2 up to the dome top. Join surface step 0.079 mm (limit <= 0.02) FAIL; join angle change not independently measured, reported 0.0.
- Front chain link: tube 0.55 mm, outer face 2.45 mm (limits 0.50-0.60 and 2.30-2.50) PASS.

## Measurements
- Ring top arc in front view: hidden 106.4 deg, visible 73.7 deg (>=90 hidden) PASS. Measured on the ring centreline against strap half width.
- Silhouette overlay: strap left 19.0 px, strap right 22.0 px, fold lowest 213.55 px, mean 84.85 px — FAIL. The photo copper mask row picked up chain copper at strap height and the fold landmark in the photo was not isolated; these offsets are not trusted.
- Ring: OD 4.05, tube 0.80, centre (0,30.75). Strap 3.24, ratio 0.80. Fold outer radius 1.275, gap 0.50 both sides, lowest point 0.45 above ring centre.
- Watertight True; open edges 0; non-manifold 0; bodies 12; total 12.
- Emblem unchanged: bounds [-4.97, 9.519, 4.97, 23.238] mm; area 37.004 mm2; holes 12; margin 2.148; symmetry 0.0; straightness 0.0; widths 0.4126; circle radius 4.1159.

## Visual
P218-bail-front-4x.png, P218-bail-3q.png, P218-bail-top.png are shaded orthographic renders from the STL parts at 40 px/mm. P218-overlay-silhouette.png lays the bail-only flat silhouette at 50 % over the photo crop. I did not visually verify the new renders.

## Slowest step
front 40 ppm render, 46.6 s; job elapsed 80.0 s. Session ran past the 5-minute clock.
