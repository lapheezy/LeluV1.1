# P181 — wider round glass bottom, copper band 1.77 mm, finer frame mesh (guard PASS, commit)

Pendant only. Vest files, Neko, Cosmos branch and old evidence untouched. Head before commit `2ea66757`. Clock started 22:43Z, commit 22:56Z (about 8 min late: job takes 307 s with finer frame mesh; 3 runs to set the arc check range).

## Two photo numbers (measured on lelu-pendant-front.png, 0.019646 mm/px)
- Black glass width at 1 mm above its lowest point: **2.83 mm** (half width 1.41 mm).
- Copper band height under the glass at the centre: **1.77 mm** (photo glass lowest 1.866 mm above copper tip row 3067, photo copper tip row 3062).

## What changed
- Glass bottom: made a round arc radius **1.49 mm** (circle through lowest point with half width 1.41 at 1 mm up). Model glass outline = photo glass contour shifted down 0.129 mm, joined to that circle. Model lowest glass y 1.737 mm; arc deviation on the bottom region (y < 2.75) max **0.103 mm**. Glass top now 28.81 mm (was 28.903, down 0.129 with the shift). Glass width 15.953 mm kept. Glass bottom now reads wider and round in the bottom zoom, not a thin wedge.
- Copper band: model copper band under glass = 1.737 mm vs photo 1.77 mm, diff 0.033 mm. Body outline not moved (photo body contour kept); body-to-photo mean 0.079, max 0.593. Copper tip stays on photo line.
- Frame mesh refined: seg 0.055 / grid 0.065 / dz 0.20 (was 0.09 / 0.10 / 0.30).
- White line on the glass side wall: the glass specular now fades to zero on vertical wall faces (multiplied by facing^2). The main white streak is much reduced in the bottom zoom, but a thin dotted white line still shows along the right glass edge.
- Kept: band, emblem size, bail, ring, chain, copper #B07A55, groove rim smooth curve 0.5 x 0.3 mm, deep glow, dark glass rim.

## Guard: PASS
- band: rows within 0.25 of photo (band_rows_ok True); band min 0.879, max 2.712 mm on side measures
- glass 15.953 mm wide (15.953 +- 0.15), glass top 28.81 mm (28.94 +- 0.2, diff 0.13)
- glass bottom on photo arc: 0.103 mm (<= 0.2)
- copper band under glass: 1.737 mm vs photo 1.77, diff 0.033 (<= 0.2)
- emblem ratio 0.702, margin 1.543 mm
- body to photo: mean 0.079 mm (<= 0.15), largest 0.593 mm (<= 0.80)
- total 40.0 mm (40.0 +- 0.1), copper on all sides True, frame min gap 0.879 mm
- all watertight True, 0 non-manifold edges
- old guard keys still False as before: chain_intersection_ok, band_even_ok, hole_centre_covered_by_ring, sides_overlap_ok, width_ok, neck_ok, body_width_19_72_pm_0_6_ok

## Pictures (opened)
P181-front.png, P181-side.png, P181-three-quarter.png, P181-front-vs-reference.png, P181-overlay.png, P181-zoom-glass-bottom.png, P181-zoom-glass-rim.png, P181-zoom-glass-top.png, P181-zoom-band-worst1.png, P181-zoom-band-worst2.png, P181-zoom-frame-band.png, P181-zoom-band-measure.png, P181-zoom-copper-frame.png, P181-zoom-bail.png.

## What still does not match
- Inner copper edge teeth: the rim zoom still shows white/zigzag notches along the copper edge next to the glass, even with the finer frame mesh. The smooth dark groove line is there, but the teeth remain because each mesh triangle gets one flat colour in the render.
- Thin dotted white line still shows along the right glass edge in the bottom zoom; only the bright streak was suppressed, not the dotted line.
- Bottom zoom: glass bottom is wider and round now, but the copper tip is still a narrow V (photo copper tip width 1.08 mm at 0.5 mm above tip).
- Copper still more orange-brown than photo rose-brass; painted shading, not true metal or glass.

## Slowest step
Rendering with the finer frame mesh: 293.7 s of the 306.9 s job. Arc check range also took three runs (dev 1.61 then 0.347 then 0.103 mm).
