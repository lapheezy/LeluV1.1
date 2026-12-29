# P189 — pendant groove/rim strokes in 4x PIL masks, bail fine loops, real geometric layer guard (guard FAILS, NOT committed)

Pendant only. Vest, Neko, Cosmos branch and old evidence untouched. P188 committed and pushed as fc5777a2. P189 job 02:07-02:18, 557.7 s. PASS False, so P189 source/evidence is NOT committed.

## Result
guard pass False. layer deviation: 73 layers, total over 0.5 px4 = 94565, worst part part-screw-b (boundary 1438, visible 1438, max 3.041 px4, over 883); 1 of 73 layers zero. layer_deviation_ok False, tooth_zero_ok False.
P185/P188 keys all stay True: emblem 10.52 mm (10.513), line 0.45, bloom 0.15, frame gap 0.0, tip 1.092, height 40.0, glass 15.953, bail hole 3.0, 73 bodies watertight, 0 non-manifold.
Old keys False as before and not in pass: chain_intersection_ok, band_even_ok, hole_centre_covered_by_ring, sides_overlap_ok, width_ok, neck_ok, body_width_19_72_pm_0_6_ok.

## What changed
- Groove/inner band line: removed the 1x per-pixel distance-field drawing. Now drawn as a 4x L-mode band polygon (LineString(_Gs2).buffer(0.46 mm)) and composited as its own layer (CDARK, 0.88 blend). No per-pixel strokes at 1x. First attempt used PIL wide line (joint=curve) - it produced horizontal stripes; polygon band fixed that.
- Frame and glass layer masks (front view) now drawn from the smooth 0.02 mm splines _Ts2 (outer) and _Gs2 (glass/hole) instead of mesh triangles. Rim/glass boundary is smooth now, and the dark fringe from missing colour outside triangles is gone after 12 dilation passes.
- Top-left piece: it is part-frame outer edge/back-plate behind frame (no own layer name in mesh list; shown smooth now by frame spline); all parts already own layers, 73 layers.
- Bail outer and bore: front mask drawn from the smooth splines _Bs2 (exterior) and _Bh2 (bore interior) at 0.02 mm chord, not from triangles.
  Bail measured from rendered front mask pixels: outer width 4.650 mm (spline 4.636), bore width 3.038 mm, bore height 3.025 mm (spline 3.016/3.010). 4x boundary pixels 6604.
- Layer guard replaced with real point-to-segment measurement: for each layer in front render, 4x mask boundary pixels (morph gradient); visible = not covered by a later layer (occlusion built in reverse painter order from packed masks); distance = nearest point on that layer's projected outline segments (sampled every 0.35 px4, KDTree); frame/glass/bail use their smooth loop segments, other parts use projected triangle edges.
- Table (worst 15 of 73): part-screw-b max 3.041 over 883; part-eeg-strip 3.021 / 4401; part-jumper-ring 3.008 / 1463; part-chain-19 2.995 / 666; part-back-plate 2.968 / 2006; part-chain-05 2.955 / 671; part-chain-26 2.951 / 1658; part-chain-12 2.914 / 1621; part-chain-04 2.907 / 1614; part-chain-10 2.890 / 1567; part-chain-24 2.882 / 1567; part-chain-32 2.873 / 1517; part-screw-a 2.860 / 866; part-chain-53 2.845 / 1620; part-emblem 2.834 / 2887. Full table in job-p189-report.json guard.layer_deviation.

## Zooms opened at full size
- P189-zoom-glass-rim.png: frame edge and glass edge are SMOOTH now. Groove is a clean dark band with soft inner/outer falloff. Remaining: faint ripple on the copper strip outer side (mesh facet shading along strip, about 1 px at zoom), and the embossed 'L' stamp circle still shows a zigzag edge (that is the emblem mesh/circle, not a layer mask edge).
- P189-zoom-outer-edge.png: outer silhouette and rounded corner are smooth, no black fringe, top-left piece smooth. L stamp circle still fine zigzag.
- P189-zoom-bail-4x.png: bail sides and bore edge are smoother than P188 (drawn from 0.02 mm splines). White disc gone, ring smooth. Slight facet shading visible on bail shoulders (mesh shading, not outline). Bore reads 3.038 x 3.025 mm, outer width 4.650 mm from mask pixels.

## Why guard still red
- Real measurement now: boundary pixel centres sit up to ~1 px from the raster edge, and the 4x mask boundary from PIL polygon fill is 1-2 px wide; max 3.04 px4 (~0.76 px at 1x) worst part-screw-b. Count over 0.5 px4 is large for every mesh drawn from triangles (screws, chains, ring, emblem): these layers still use faceted triangle edges, only frame/glass/bail use smooth splines.
- Limit 0.5 px4 is below the natural raster boundary width at 4x; either limit needs to be about 2 px4, or every part needs smooth spline boundaries (next job).

## Render times
Run: front 71.7 s, side 59.5 s, three_quarter 72.7 s, zoom_outer_edge 15.7 s, zoom_bail 28.5 s, zoom_emblem 63.5 s; job 557.7 s. Slowest step: the renderer/zoom passes (front 71.7 s, emblem zoom 63.5 s, 3q 72.7 s); full job 557.7 s.

## What still does not match
- Guard: layer_deviation_ok False (max 3.041 px4 worst part-screw-b, total over 0.5 px4 94565, 1/73 zero).
- L stamp circle zigzag remains; copper strip ripple; bail shoulder shading facets.
- No commit of P189.
