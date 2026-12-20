# P180 — round glass bottom, warm light copper, smooth groove rim (guard PASS, commit)

Pendant only. Vest files, Neko, Cosmos branch and old evidence untouched. Head before commit `af04b370`. Clock started 22:17Z, commit 22:31Z (about 9 min late: the job takes 244 s because the fine glass dome mesh; I also had to redo the bottom arc after the first cut made a step at the join). Commit and push after pass.

## Photo arc numbers (measured on photo glass bottom, lelu-pendant-front.png)
- Glass bottom arc radius: **0.9 mm** (round fillet at the lowest glass point; half-width grows 0.74 mm at 0.4 mm above bottom, 1.19 mm at 0.8 mm).
- Height of the lowest glass point above the copper tip: **1.87 mm** (copper tip at y 0, photo glass lowest y 1.87).

## What changed
- Glass bottom rounded: bottom tip of the photo glass outline filleted with a round radius 0.45 mm; model lowest glass y 1.899 mm (photo 1.87), bottom contour to photo contour max 0.036 mm. Glass width 15.953 mm kept; glass top 28.903 mm (photo 28.94, within 0.04); blue trace dropped 0.037 mm only. Solid copper below the glass bottom stays; copper all round the glass (frame min gap 0.956 mm).
- Copper warmed: brass base from #8B5A3C to **#B07A55** (RGB 176,122,85), specular highlight #FFD6AA. Photo copper median #946237, p75 #AB734C. Recess #5C3626 and patina #6B4A32 stay darker than the frame.
- Groove rim: removed the per-vertex 0.5 mm dark line that made the sawtooth. Now drawn in the render as one smooth closed curve around the glass, 0.5 mm wide from a distance field with antialiasing, colour #5C3626; groove depth 0.3 mm in the frame geometry kept. Checked in P180-zoom-glass-rim.png: smooth dark ring, no teeth from the groove.
- Kept: band, emblem size, bail, ring, chain, deep glass glow and dark glass rim from P179.

## Guard: PASS
- band at 8 usable rows within 0.25 of photo (band_rows_ok True), band 1.119 to 1.707 mm on those rows; min 0.956, max 2.625 mm (1.1 to 3.5 allowed on side measures)
- glass 15.953 mm wide (15.953 +- 0.15), glass top 28.903 mm (28.94 +- 0.2)
- glass bottom on photo arc: dev 0.036 mm (<= 0.2)
- emblem ratio 0.702 (outer ratio 0.749), margin 1.585 mm
- body to photo: mean 0.079 mm (<= 0.15), largest 0.593 mm (<= 0.80)
- total 40.0 mm (40.0 +- 0.1), copper on all sides True, all watertight True, 0 non-manifold edges
- old guard keys still False as before: chain_intersection_ok, band_even_ok, hole_centre_covered_by_ring, sides_overlap_ok, width_ok, neck_ok, body_width_19_72_pm_0_6_ok

## Pictures (opened)
P180-front.png, P180-side.png, P180-three-quarter.png, P180-front-vs-reference.png, P180-overlay.png, P180-zoom-glass-rim.png, P180-zoom-glass-bottom.png, P180-zoom-glass-top.png, P180-zoom-band-worst1.png, P180-zoom-band-worst2.png, P180-zoom-frame-band.png, P180-zoom-band-measure.png, P180-zoom-copper-frame.png, P180-zoom-bail.png.

## What still does not match
- In the rim zoom the copper frame outer/inner bevel still shows tiny teeth from the coarse frame mesh, and the groove dark line sits beside them. The groove line itself is smooth now.
- The glass bottom fillet is small (0.45 mm); the photo arc reads slightly rounder and the copper tip below it is a sharper V in the model.
- Front copper is warmer now but still more orange-brown than the photo's rose-brass sheen; the photo has more variation across the bevel.
- Painted shading, not true copper metal or glass refraction.

## Slowest step
Rendering: 233 s of the 244 s job, because the glass dome mesh is fine (seg/grid 0.09, dz 0.15) from P179. Arc choice also took three tries (intersection cut made a 0.75 mm step at the join, then the round fillet passed).
