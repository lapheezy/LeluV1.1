# P190 — pendant smooth 0.02 mm mask splines for every part, emblem stamp from 4x polylines, guard limit 2 px4 (guard FAILS, NOT committed)

Pendant only. Vest, Neko, Cosmos branch and old evidence untouched. P189 committed and pushed as bbfb7489. P190 job 02:48-03:03, 906.0 s. PASS False, so P190 source/evidence is NOT committed.

## Result
guard pass False. layer deviation: 73 layers, max 2.809 px4 worst part-chain-40 (boundary 1462, visible 1404, over 0.5 px4 917, over 2.0 px4 58); total over 2.0 px4 = 5375; total over 0.5 px4 = 111983; 1 of 73 layers zero over 2.0. layer_deviation_ok False, tooth_zero_ok False.
P185/P188 keys stay True: emblem 10.52 mm (10.513), line 0.45, bloom 0.15, frame gap 0.0, tip 1.092, height 40.0, glass 15.953, bail hole 3.0, 73 bodies watertight, 0 non-manifold.
Old keys False as before and not in pass: chain_intersection_ok, band_even_ok, hole_centre_covered_by_ring, sides_overlap_ok, width_ok, neck_ok, body_width_19_72_pm_0_6_ok.

## What changed
- Every part layer mask now uses a smooth 0.02 mm boundary spline, no raw triangle edges in any mask: for each part and view, project its triangles, shapely unary_union the projection, take exterior and interior rings, smooth each closed ring (spline, 0.02 mm chord) and draw those polygons into the 4x mask. Frame, glass and bail front keep the existing smooth _Ts2/_Gs2/_Bs2/_Bh2 splines.
- Emblem round L stamp: front mask drawn from the smooth 0.02 mm emboss geometry loops (circle, glyph strokes and holes, 11 loops, 7101 points) as 4x polygons, BOX downsample; no per-pixel 1x stamp drawing.
- Guard limit set in 1x pixels: pass max <= 2.0 px4 (0.5 px at 1x) and count over 2.0 px4 == 0. Table prints boundary, visible, max, over 0.5 px4 and over 2.0 px4 for every part (full table in guard.layer_deviation).
- New 4x emblem zoom added: P190-zoom-emblem-4x.png.

## Table (worst 10 of 73)
part-chain-40: boundary 1462, visible 1404, max 2.809, over0.5 917, over2.0 58
part-chain-49: 3024, 3024, 2.800, 1969, 118
part-chain-29: 1467, 1409, 2.785, 891, 22
part-eeg-strip: 6114, 6114, 2.783, 4002, 273
part-chain-14: 3036, 3036, 2.773, 1971, 97
part-module: 4188, 4188, 2.757, 2614, 22
part-chain-33: 3020, 3020, 2.756, 1971, 100
part-chain-18: 3024, 3024, 2.754, 1938, 80
part-chain-47: 3020, 3020, 2.753, 1977, 106
part-chain-55: 3024, 3024, 2.752, 2000, 113
Also over 2.0 px4: jumper-ring 107 (2.687), emblem 142 (2.686), screw-a 42 (2.637), screw-b 48 (2.528), and most of the 63 chain links (60-120 points each).

## Zooms opened at full size
- P190-zoom-glass-rim.png: frame edge, glass edge and groove band smooth, same as P189. Faint ripple stays on the copper strip side (mesh shading). Round stamp rim at bottom right shows soft scallops from the emblem mesh shading, not the mask.
- P190-zoom-outer-edge.png: outer silhouette, corner and top-left piece smooth. The circular stamp channel edge still shows small scallops (mesh side-wall shading).
- P190-zoom-bail-4x.png: bail sides, bore and jumper ring smooth; white disc gone. Mask measure outer 4.650 mm, bore 3.038 x 3.025 mm.
- P190-zoom-emblem-4x.png: the cyan-to-violet circle-and-letter glyph is clean and smooth; curves and glyph strokes are smooth polylines (7101 points, 11 loops). No zigzag in the glyph itself. Corner of the circular stamp channel shows slight scallop shading.

## Why guard still red
- Smooth boundary splines are now used for all parts, but boundary pixel centres still reach 2.5-2.8 px4 (0.63-0.70 px at 1x) from the nearest outline segment on chain links, ring, emblem and screws. The 4x fillPoly boundary plus BOX downsample has a natural radius near 1 px4; pixel centres near convex corners and thin chain link edges sit farther. Limit 2.0 px4 is close: max exceeds it by 0.81 px4, 5375 points of 111983 over 0.5 are over 2.0.
- Likely causes: spline smoothing pulls the boundary slightly inside the rasterised polygon (sig 0.008 mm), and corner pixels at chain-link bends are up to sqrt(2)+1 px4 from the curve. Next fix: measure distance from boundary pixel to polygon area (inside test) or smooth with smaller sig and check corner rounding.

## Render times
Run: front 59.7 s, side 91.5 s, three_quarter 109.7 s, zoom_outer_edge 15.0 s, zoom_bail 29.6 s, zoom_emblem 63.0 s, zoom_emblem_4x 274.3 s; job 906.0 s. Slowest step: zoom_emblem_4x at 274.3 s (and it ran twice: first at ppm 80 was killed after 15 min without output; ppm 40 gave 274 s).

## What still does not match
- Guard: layer_deviation_ok False; max 2.809 px4 part-chain-40, 5375 points over 2.0 px4, 1/73 zero.
- Faint copper strip ripple; stamp channel scallops from mesh shading.
- No commit of P190.
