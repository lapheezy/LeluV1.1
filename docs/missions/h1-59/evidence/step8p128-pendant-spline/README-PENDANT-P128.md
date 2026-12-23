# P128 — one smooth spline outline, narrow bail, ring below the bail (guard PASS)

Clock start 2026-12-20T15:35:31Z. Branch `mission/vest-pendant-looks` from `8bd76261`. Pendant only. No vest files, Neko, Cosmos branch or old evidence touched.

## Guard: PASS
- Total height 40.0 mm, body height 34.0 mm (y 0.0..34.0), width 25.01 mm, depth 9.5 mm, frame 1.6 mm.
- Five bodies, each 0 open / 0 non-manifold / 0 zero-area faces and 1 shell:
  - part-frame y 0.0..34.0, part-black-inset y 2.40..31.83, part-back-plate y 0.0..34.0, part-bail y 32.5..40.0, part-jumper-ring y 31.1..36.5.
- Four pictures rendered and opened.

## Design built
- Outline: one closed cubic spline (`scipy.interpolate.splprep`, periodic, s=0) through the 14 right-half points, mirrored, 720 samples. The given points span y 1.2..34.0 (32.8 mm), so y was stretched by 34.0/32.8 = 1.037 to make the body 34.0 mm tall; widest 25.0 mm at y about 28.2.
- Bezel: same flat face (0.9 mm at z 3.95), outer 0.5 chamfer, inner step 0.5 into the 0.6 groove at z 3.45; polished rim highlight raised from 0.38 to 0.85 weight.
- Black inset: same glossy dome rim 3.55 to crown 4.75 (+1.2), reflection band at y 21.1.
- Bail: narrow flat strap, 7.0 wide, 2.4 thick (z +-1.2), corners r 1.2, bore 4.6 x 1.1 at y 36.9, 1.5 mm fillet skirt blended into the body top, outer y 32.5..40.0.
- Ring: 1.4 mm wire, 5.4 mm outside diameter, centre (0, 33.8, 3.8); top y 36.5 enters the bore, bottom y 31.1 hangs below the bail bottom (32.5), in front of the frame.

## Spec conflicts found and choices made
- Bail: brief says "9.0 mm tall (y 32.5 to 40.0)"; that span is 7.5 mm. Used y 32.5..40.0.
- Outline: brief points start at (0, 1.2) and end at (0, 34.0), 32.8 mm tall, but the guard asks body 34.0 mm. Stretched y to 0..34.0.
- Ring: with the bore at y 36.9 and ring OD 5.4, the ring top reaches 36.5 and the ring bottom 31.1. The ring therefore overlaps the lower bail face (32.5..36.5) and the frame top; it cannot sit fully below the bail and also reach the bore.

## Four checks (from the opened pictures against docs/missions/h1-58/reference/lelu-pendant-front.png)
1. Outline smooth from tip to top: YES. The body is one smooth rounded shield-teardrop with no step and no lobe at the shoulder; the top is a little flat/wide compared with the photo's more pointed top, and the widest point sits slightly lower than the photo.
2. Bail narrow with rounded corners: YES. The bail is 7.0 mm wide with rounded corners and a 1.5 mm skirt at the body top in the 3D view, not a fat box; does NOT fully match because seen head-on it reads as a flat rounded plate, the bore is not visible (hidden behind the ring), and in the photo the bail is a curved strap around the chain.
3. Ring hanging below the bail: partly. The 5.4 mm ring passes through the bore and its bottom is 1.4 mm below the bail bottom; does NOT match because the ring centre sits at y 33.8 and the ring face covers the lower bail and the frame top rather than hanging free below the bail as in the photo.
4. Bezel rim bright: YES. The outer chamfer now carries a strong polished highlight along the bottom tip and both sides, and the flat face, inner step and 0.6 groove are visible; does NOT match because the groove edge still shows dotted steps (render grid aliasing) and the rim shine is uneven (strong at tip/right, weak at top).

## What still does not match
- Ring overlaps the lower bail face and frame top; it does not hang free below the bail.
- Bore hidden behind the ring; bail still rectangular in front view.
- Groove edge aliasing; rim highlight uneven.
- Reflection band still a straight bar, not a thin curved streak.
- Side pad, right module and emblem not built (body only).

## Slowest step
Five-body mesh build plus four renders, 26 s per run; I ran it three times (workspace reset before the patch, then outline y stretch). Report about 3 minutes after the clock start.
