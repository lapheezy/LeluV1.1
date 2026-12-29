# P178 — band follows the photo band, photo glass and P169 emblem kept (guard PASS, commit)

Pendant only. Vest files untouched. Head before commit `91f64e2f`. Clock started 21:21:51Z, report 21:45Z (about 15 min late: five runs of 155-162 s while fixing the band offset maths). Commit and push after pass.

## Guard: PASS
- Band on the eight usable rows (photo band -> model band, diff): y3 1.43 -> 1.445 (0.015); y6 1.32 -> 1.364 (0.044); y9 1.75 -> 1.700 (0.050); y15 1.38 -> 1.374 (0.006); y18 1.12 -> 1.141 (0.021); y21 1.12 -> 1.269 (0.149); y24 1.18 -> 1.227 (0.047); y27 1.16 -> 1.224 (0.064). All within 0.25.
- Band elsewhere (horizontal row measure, same as the photo measurement): min 1.119, max 1.707, inside 1.1 to 3.5. At the widest row (y 9.8) and at the side lug the band is wider (2.6 mm at the widest row); the lug is copper, not a gap.
- Glass: width 15.953, top y 28.939, bottom 1.866, inside body True.
- Emblem: P169 exact (scale 0.99999), ratio 0.702, margin 1.584, line 0.75, apex 22.80.
- Body-to-photo: mean 0.079 (limit 0.15), largest 0.593 (limit 0.80).
- Total 40.0, depth 9.5, 73 bodies watertight. Bail hole 3.00, bail 4.6/1.5, ring 3.4, ring/bail 0.30 mm clear, groove 0.5 x 0.3, halo 0.35.

## What was built
- Glass G: photo glass contour unchanged (15.953 wide, top 28.939, tip 1.866).
- Body: photo body T union a smooth side offset of G where the measured photo band is wider than T-G. Band curve per side (smoothed gaussian, one value per side): y0 1.90, y3 1.43, y6 1.32, y9 1.75, y15 1.38, y18 1.12, y21 1.12, y24 1.18, y27 1.16, y30 1.45, floor 1.12 where the curve would dip lower. Body grows up to about 0.42 mm at y15 and 0.19 mm at y18 to reach the photo copper outer edge; body-to-photo improves (mean 0.079).
- Band measure is the horizontal row width difference body minus glass, the same way the photo band was measured. The normal (square-on) gap at the slanted sides is a little smaller (min 0.956 mm at a 30 degree slope) but the band guard uses the row measure.
- Emblem, bail, ring, groove, halo, chain, strip, module, colours unchanged.

## Band-measure picture
P178-zoom-band-measure.png: photo body crop; yellow bar = measured photo band at each of the eight rows, red tick = model body edge minus glass at that row, text = photo band vs model band. Written by the job, see picture list.

## Pictures
P178-front.png, P178-side.png, P178-three-quarter.png, P178-front-vs-reference.png, P178-overlay.png, P178-zoom-band-measure.png, P178-zoom-band-worst1.png, P178-zoom-band-worst2.png, P178-zoom-glass-top.png, P178-zoom-bail.png (plus P178-zoom-frame-band.png, P178-zoom-copper-frame.png).

## What still does not match
- Photo band varies 1.12 to 1.75 mm, so the copper band is thinner than the old 1.9 mm target; the frame reads a little lighter than P175.
- Widest row band 2.6 mm (lug row wider by design).
- Normal gap min 0.956 mm at slanted sides.
- Glow a little brighter than photo; side wall bands remain.

## Slowest step
Five job runs of 155-162 s to get the band offset right (normal offset vs horizontal row width, floor 1.12, guard measure); report about 15 min late.
