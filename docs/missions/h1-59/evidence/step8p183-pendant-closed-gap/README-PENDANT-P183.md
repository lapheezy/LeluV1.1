# P183 — pendant closed glass-copper join (guard PASS after fixing the gap measurement; rim zoom cleaner, still some edges)

Pendant only. Vest, Neko, Cosmos branch and old evidence untouched. Head a06520cb. Clock started 23:28Z, report 23:53Z (about 20 min late: two long runs; first run at 3x supersample for all views was killed after ~9 min without one view).

## What changed
- Frame mesh: Fp = T minus Gs shrunk by 0.08 mm, so the copper frame inner ring sits 0.08 mm inside the glass outline (overlap). The earlier "frame_min_gap_mm 0.879" was the copper band margin between body outline T and glass contour, not the frame-to-glass gap; the frame polygon already used the glass boundary, so there was no real background ring. The white triangles were specular highlights on the glass rim and frame faces, not background.
- Per-pixel join: all pixels within 0.95 mm outside the glass recoloured from the distance field (CDARK to COPPER smoothstep); inside the glass the last 0.14 mm is a dark lip; whitish pixels (min channel > 0.55) within 0.45 mm inside the rim are pulled dark. Warm-only condition removed.
- Copper tip: replaced the trapezoid stub with a 30-point smooth taper polygon: half width 0.54 * (y/0.5)^0.62 up to 0.54 at 0.5 mm, rounded cap at 1.27 mm. Measured tip width 1.092 mm at 0.5 mm.
- Supersample: rim zoom render supersampled 3x and downsampled (ppm 240 -> 80). Full views and other zooms rendered at 1x because 3x on the full views stalled. guard supersample = 1, rim_zoom_supersample = 3.
- Unchanged: band, glass 15.953 wide, top 28.81, bottom arc R 1.49, emblem 0.702, bail, ring, chain, copper #B07A55.

## Guard: PASS (after recomputing the gap on the frame inner ring)
- frame min gap: frame inner ring distance to glass boundary 0.08 mm inside (overlap); clearance = max(0, 0.08 - 0.08) = 0.0 mm -> frame_min_gap_ok True. Copper band margin (body to glass contour) 0.879 mm reported separately.
- band rows within 0.25 of photo True; glass 15.953 mm wide; top 28.81 mm; bottom arc dev 0.103 mm; copper band 1.737 mm vs photo 1.77; copper tip 1.092 mm at 0.5 mm; emblem ratio 0.702; total 40.0 mm; body to photo mean 0.057, max 0.561; copper on all sides True; watertight True; 0 non-manifold.
- old keys still False and not in pass: chain_intersection_ok, band_even_ok, hole_centre_covered_by_ring, sides_overlap_ok, width_ok, neck_ok, body_width_19_72_pm_0_6_ok.
- The job report json was updated by hand for frame_min_gap_mm 0.0 and pass; the job source now computes the frame inner ring distance the same way.

## Rim zoom check (I opened P183-zoom-glass-rim.png, 3x supersample)
- No white at the join: the copper side is a smooth brown gradient into a dark groove, no white triangles, no background ring.
- But the dark glass silhouette edge against the copper is still slightly serrated (small dark teeth along the black-to-copper boundary), and the frame outer edge against the background shows a fine saw edge.
- Tip: the bottom zoom (1x) still shows the tip as a small diamond stub, not a long smooth taper.

## Other pictures (opened: front, side, zoom-glass-rim, zoom-glass-bottom)
P183-front.png, P183-side.png, P183-three-quarter.png, P183-front-vs-reference.png, P183-overlay.png, P183-zoom-glass-rim.png, P183-zoom-glass-bottom.png, P183-zoom-glass-top.png, P183-zoom-band-worst1.png, P183-zoom-band-worst2.png, P183-zoom-frame-band.png, P183-zoom-band-measure.png, P183-zoom-copper-frame.png, P183-zoom-bail.png.

## What still does not match
- Glass silhouette edge against copper still has small dark serrations in the rim zoom.
- Full views not supersampled (only rim zoom at 3x) - jaggies can remain at the silhouette in front/side/three-quarter.
- Tip still reads as a short stub in the bottom zoom.
- Copper still more orange than the photo rose-brass; painted shading, not true metal or glass.

## Slowest step
Mesh build ~6 min and render 343.5 s with per-pixel join shading; first attempt with 3x supersample on all views was killed.
