# P185 — pendant smooth outline + coverage AA attempt (job guard PASS; teeth STILL VISIBLE in 4x zooms)

Pendant only. Vest, Neko, Cosmos branch and old evidence untouched. Head 2efb4722. Job run 00:12Z to 00:20Z, 491.8 s.

## What was done in the job source
- Display outlines rebuilt as closed cubic splines through the photo points: glass edge, copper outer edge (T), bail exterior; sampled every 0.02 mm (points: glass 3268, copper outer 4002, bail 1321; spline smoothing sigma 0.008 mm). Mesh outlines unchanged.
- Coverage AA: for each boundary pixel of those three outlines, 8x8 = 64 sub-points tested against the smooth polygon; pixel colour mixed with background (white for copper/bail, dark groove CDARK for glass) by the inside fraction.
- emblem_width_ok fixed to the photo value: abs(2*emb_s*EMB_K*EMB_R - 10.51) <= 0.3. No other guard changed.
- Copper shadow #6B472F (CPAT, shadow base 0.55), light face #B08060, groove dark kept.
- Rim zoom and outer-edge zoom at 4x supersample; emblem close-up at 2x.
- Unchanged: emblem (10.51 mm, 0.45 mm line), glass, band, tip, frame overlap 0.08 mm, bail, ring, chain.

## Tooth check (I opened the three PNGs at full size)
- P185-zoom-glass-rim.png: single-pixel teeth STILL PRESENT. Dark notches along the glass edge where black glass meets copper, and saw teeth along the copper outer edge against the white background. No white triangles at the join.
- P185-zoom-outer-edge.png: saw teeth STILL PRESENT along the copper outer silhouette edge against the white background (the vertical diagonal edge left of centre).
- P185-zoom-emblem.png: emblem is crisp and clean, thin lines, faint halo, good margin. Outer copper edge in that crop still shows small teeth against white.
- Why the AA did not remove them: the teeth come from the mesh fill polygons that spill outside the smooth coverage curve; my mix keeps the inside colour at cov=1, so where the jagged fill sticks out it stays. And the outer edge seen in the outer-edge zoom is the side strip/back plate outline, not T, so it was not covered by the three rings.

## Guard: PASS by the job's own numbers (no hand edits)
- emblem_width_ok True: emblem diam 10.513 mm vs photo 10.51 +- 0.3
- frame_min_gap_mm 0.0 (<= 0.05); copper tip 1.092 mm; total height 40.0 mm; glass 15.953 wide, top 28.81, bottom arc dev 0.103; copper band 1.737 mm; band rows ok; body to photo ok; copper on all sides; 73 bodies watertight; 0 non-manifold edges
- new P184 keys still True: emblem_diam_ok, emblem_line_ok (0.45), bloom_ok (0.15), copper_light_hex #B08060, copper_shadow_hex #6B472F, outline_point_spacing_mm 0.02, coverage_aa_subsamples 8
- old keys still False and not in pass: chain_intersection_ok, band_even_ok, hole_centre_covered_by_ring, sides_overlap_ok, width_ok, neck_ok, body_width_19_72_pm_0_6_ok
- The guard has no key that measures teeth; groove_rim_smooth_ok is not an image measurement. The pass does not mean the teeth are gone.

## Render times
front 45.9 s, side 56.1 s, three-quarter 69.4 s, emblem zoom 61.1 s, outer-edge zoom 13.4 s; job 491.8 s total.

## Pictures
P185-front.png, P185-three-quarter.png, P185-front-vs-reference.png, P185-zoom-glass-rim.png, P185-zoom-outer-edge.png, P185-zoom-emblem.png, P185-side.png, P185-overlay.png, P185-zoom-glass-bottom.png, P185-zoom-glass-top.png, P185-zoom-band-worst1.png, P185-zoom-band-worst2.png, P185-zoom-frame-band.png, P185-zoom-band-measure.png, P185-zoom-copper-frame.png, P185-zoom-bail.png.

## What still does not match
- Teeth remain on glass edge, copper outer edge and band in the 4x zooms. The AA must replace pixels where jagged mesh fill spills outside the smooth outline (use the smooth coverage to select colour for all pixels within 1 px of the outline, not only cov=1 interior), and the side strip/back plate/chain outlines must be included.

## Slowest step
Gel pendant mesh build and zooms at 4x: 491.8 s total job; zoom_emblem 61.1 s.
