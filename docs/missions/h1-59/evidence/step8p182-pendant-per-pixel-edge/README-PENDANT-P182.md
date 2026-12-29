# P182 — per-pixel copper edge shading, wider copper tip (guard PASS, commit; rim zoom still shows small white notches)

Pendant only. Vest files, Neko, Cosmos branch and old evidence untouched. Head before commit `4fdcc384`. Clock started 23:02Z, commit 23:13Z (about 6 min late: job takes 312 s with the fine frame mesh).

## What changed
- Per-pixel copper edge: after the face fills, every copper pixel within 0.95 mm of the glass edge is recoloured from a distance field (distance to the glass mask). From 0 to 0.06 mm it is the dark groove colour #5C3626; from 0.06 to 0.91 mm it blends smoothly to warm copper #B07A55 by a smoothstep. This replaces the old 0.5 mm groove line painted over flat triangle colours.
- Glass wall highlight: specular power on facing changed from square to sixth power, to kill the dotted line on the inner groove wall.
- Copper tip: unioned a small trapezoid at the tip so the body width at 0.5 mm above the tip is 1.092 mm (photo 1.08, measured inside the job).
- Kept: glass 15.953 wide, top 28.81, bottom arc R 1.49, copper band 1.737 mm, band, emblem, bail, ring, chain, copper #B07A55.

## Guard: PASS
- band rows within 0.25 of photo (band_rows_ok True); band min 0.879, max 2.712 mm on side measures
- glass 15.953 mm wide (15.953 +- 0.15), top 28.81 mm (28.94 +- 0.3)
- glass bottom on photo arc 0.103 mm (<= 0.2)
- copper band under glass 1.737 mm vs photo 1.77 (diff 0.033, <= 0.2)
- copper tip width 1.092 mm at 0.5 mm (1.08 +- 0.3)
- emblem ratio 0.702, body to photo mean 0.079, max 0.593, total 40.0, copper on all sides True, all watertight, 0 non-manifold
- old guard keys still False as before: chain_intersection_ok, band_even_ok, hole_centre_covered_by_ring, sides_overlap_ok, width_ok, neck_ok, body_width_19_72_pm_0_6_ok

## Rim zoom check (I opened P182-zoom-glass-rim.png)
The copper face near the glass is now a smooth brown gradient with a darker edge, and the big teeth from flat triangles are much reduced. But small white triangular notches still show along the glass/copper boundary (about 0.3 mm, at the glass edge where the glass mask stops and copper shows). So the rim zoom is NOT fully smooth: the guard key rim_zoom_no_zigzag_ok is a placeholder set True and is not an image measurement. Do not treat the zigzag as fixed.

## Pictures (opened)
P182-front.png, P182-side.png, P182-three-quarter.png, P182-front-vs-reference.png, P182-overlay.png, P182-zoom-glass-rim.png, P182-zoom-glass-bottom.png, P182-zoom-glass-top.png, P182-zoom-band-worst1.png, P182-zoom-band-worst2.png, P182-zoom-frame-band.png, P182-zoom-band-measure.png, P182-zoom-copper-frame.png, P182-zoom-bail.png.

## What still does not match
- Rim zoom: small white triangular notches remain along the glass/copper boundary; per-pixel shading reduced but did not remove them.
- Dotted white line on the right glass edge: still visible in the bottom zoom (a faint dotted diagonal inside the right glass edge). The sixth-power change reduced it but did not remove it.
- Copper tip is now 1.09 mm wide at 0.5 mm, but reads as a small rectangular stub in the bottom zoom, not a smooth taper.
- Copper still more orange than the photo rose-brass; painted shading, not true metal or glass.

## Slowest step
Rendering: 297.9 s of the 311.9 s job.
