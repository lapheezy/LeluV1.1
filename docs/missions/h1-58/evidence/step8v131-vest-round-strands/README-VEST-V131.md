# V131 — gel body as thick rounded strands, smooth silhouette (guard PASS, commit)

Vest only. Pendant files, Neko, Cosmos branch and old evidence untouched. Head before commit `f8e03064`. Clock started 22:10Z, commit 22:17Z (about 2 min late; 5 short runs while tuning smoothing so all 17 openings stay open and no sharp corners remain). Commit and push after pass.

## Photo measurements (lelu-vest-mask-clean.png photo panel, 0.6532 mm/px, 0.6532 mm = 1 px)
- Thick strand width: **19.6 mm** (median of 2 x distance-transform along the gel centre lines; p25 14.4, p75 26.1, max 76.3 at the solid centre panel).
- Thickness shown at a hole edge: **8.5 mm** (median distance from a hole edge to the strand crown; p25 7.2, p75 10.5). That is the half-depth of the rounded band around each hole; the full band across a hole edge is about 17 mm.

## What changed
- Silhouette smoothed: outer gel outline closed/rounded with r 1.2 mm, then Gaussian smoothed at 2.2 mm along 1 mm samples. Each of the 17 holes rounded with r 0.6 mm, then Gaussian smoothed at 1.0 mm. Hardware seat fills kept as before.
- Gel body: tube mesh with round profile. Full thickness 12.0 mm at the strand centre, round radius 5.5 mm to both faces, 1.0 mm thin at the very edge (HALF 6.0, ROUND_R 5.5). Mesh refined to seg 0.8 / grid 0.9 mm so the round strands read smooth.
- Strand thickness used: 12.0 mm at the centre (guard 12 +- 1). Thin strands fall to about 1 mm at the edge by the same round profile; I did not lower the centre thickness because the side view shows the full 12 mm strand and the guard asks for 12 at the strand centre.
- Hardware unchanged: 5 seats filled; 22 holes = 17 real openings + 5 seats; hardware at measured photo centres, 0 gap, 0 move.
- Kept V130 bezels, lime rings, leaf mark, 12 drip ball tips r 5.0, 12 dark drip cores, gel #6FA82A (transmission 0.82, roughness 0.12, clearcoat 1.0).

## Guard: PASS
- width 405.0 mm (405 +- 3), height 537.03 mm (538 +- 5), thickness at strand centre 12.0 mm (12 +- 1)
- 17 openings + 5 seats = 22
- spikes: 0 sharp convex corners; smallest convex corner radius 2.73 mm (>= 2 mm)
- gel edge distance to photo gel edge: max 1.076 mm, mean 0.148 mm (<= 2 mm)
- hardware moved 0.0 mm all 5, gaps 0.0 all 5, hardware parts ok
- 12 drip ball tips r 5.0, 12 dark cores, watertight True, 38 bodies, 0 non-manifold edges

## Pictures (opened)
V131-front.png, V131-three-quarter.png, V131-side.png, V131-front-vs-reference.png, V131-zoom-strands.png (close-up of two strands and a hole edge), plus V131-zoom-chest-disc-l/r, V131-zoom-waist-box-l/r, V131-zoom-centre-module, V131-overlay.

## What still does not match
- Front still shows a few thin pointed tips at the outer shoulder corners and two small slits near the centre module where a small opening narrowed to a slit after smoothing.
- The model gel looks cleaner and more even than the photo: the photo has heavier melt blobs and darker green shadows at the hole edges.
- The side view shows the strand edge rounded to about 1 mm, while the photo edge is thicker (about 3 to 4 mm) at hole edges.
- Photo colour is deeper and more yellow-green in shadow; model lime is more uniform.

## Slowest step
Smoothing tuning: the first smoothing split the web into a MultiPolygon and dropped an opening (16 of 17); five runs of about 33 s each to land 17 openings, 0 sharp corners, edge max 1.08 mm. The build itself is 32.7 s.
