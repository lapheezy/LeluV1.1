# P141 — pendant body outline traced from the photo pixels (guard PASS)

Clock start 2026-12-20T16:36:29Z. Stop 16:41:29Z; last edit 16:42:40Z (about 1 min 10 s late). Report 16:43Z. Branch `mission/vest-pendant-looks` from `8de2d04e`. Pendant only.

## Guard: PASS
- Total 40.0 mm, body 34.0 mm, depth 9.5 mm (9.9 or less), frame 1.6 mm, 10 bodies all watertight (0 open / 0 non-manifold / 0 zero-area, 1 shell each), outline JSON saved: pass.
- Old P139 width field is False now: body widest is 22.14 mm, outside the old 20.0 +-0.2 limit. P141 guard has no width limit; the width now follows the photo ratio 0.6513. Old neck field reads 0.497 mm at y 33.5 because the traced body is a pointed apex there; not a P141 requirement.

## Trace (step 1-3, 5)
- Photo: docs/missions/h1-58/reference/lelu-pendant-front.png (1894 x 3904). Copper mask (R>75, R-B>30, R>=G-8), close 15 px, largest blob, holes filled. Row edges of the blob.
- Centre line x_c = 935.0 px from rows y 1500..1980. Right half edge from clean rows only (y 1450..2380 and y 2710..tip; the right module band y 2380..2710 is interpolated linearly; the ring rows above y 1440 are replaced by the fitted upper side line, because the ring hides the apex).
- Tip y 3067 px, apex (upper side line to centre line) y 1336.4 px. Body height 1730.6 px -> 34.0 mm, scale 0.019647 mm/px. Widest half width 563.5 px = 11.07 mm at y 11.0 mm.
- Photo ratio width/height = 0.6513. Body width = 22.144 mm.
- Rotation 0.0 deg (axis made vertical by mirroring about the vertical centre line). 200 points, light gaussian smooth sigma 8 px.
- Saved: P141-outline-trace.json (200 points in mm, scale, rotation, ratio, pixel anchors).

## Build (step 4)
- Frame 1.6, glass, back plate, emblem, side parts, bail and ring on the traced outline. Emblem auto-fit: scale 0.94, pivot 17.0, margin 0.612 mm, x +-6.44, y 9.15..22.97, cyan to violet kept. Side parts: strip 3.0 x 13.0, inner overlap 1.15 mm; module 5.5 x 9.0, outer edge x 13.45 (overlap 1.507). Bail 5.0 x 8.0 rounded, ring wire 1.2 OD 4.6 in front with 0.4 mm gap. Overall 24.52 wide, 40.0 tall, 9.5 deep.
- All five pictures opened: front, side, three-quarter, vs reference, overlay.

## Overlay match
- Red model outline on the photo: mean 0.022 mm, max 0.334 mm on the right side (raw rows against model boundary). At the widest point 0.00 mm (traced).
- Picture check: the model silhouette now has the photo's diamond/leaf form: pointed top, widest about two thirds down, pointed bottom.

## What still does not match
- Side parts do not suit the diamond: the 13 mm straight strip and the 9 mm module stick out of the sloping sides like wings (strip x -10.0..-1.9, module to x 13.45); the photo strip and module sit flush in the frame corners.
- Frame kinks at the widest point (interpolated module band meets raw rows) and near the strip; small spikes on the silhouette at y ~11.
- The pointed apex pushes through the bail base: the 5.0 mm bail base shows two "ears" beside the narrow top, and there is a pinched collar at y 35..36.
- Emblem apex reaches y 22.97 close to the glass top (margin 0.61); reflection band crosses behind the apex.
- No chain; side view emblem edge shows as a bright bar; text pocket stair-stepped.

## Slowest step
Six 30-55 s runs: the job failed four times on script wiring (bail patch removed the emblem block, empty overlay crop because hh was reused, missing neck_mm, leftover xmax0), and the trace needed three attempts to find the apex hidden by the ring. Final run 32 s.
