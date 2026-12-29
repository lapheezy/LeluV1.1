# P130 — exact Bezier body outline and ring in front of the bail (guard PASS)

Clock start 2026-12-20T15:44:03Z. Branch `mission/vest-pendant-looks` from `8f85e021`. Pendant only. No vest files, Neko, Cosmos branch or old evidence touched.

## Guard: PASS
- Total height 40.0 mm (body y 0.0..34.0, bail y 32.5..40.0), body 34.0 mm, width 25.08 mm at the widest (limit 25.0 +-0.2), depth 9.5 mm (limit 9.9 or less), frame 1.6 mm.
- Six bodies, each 0 open / 0 non-manifold / 0 zero-area faces and 1 shell:
  - part-frame y 0.0..34.0 z -3.65..3.95; part-black-inset y 2.46..31.80 z max 4.50; part-back-plate y 0.0..34.0 z -4.75..-3.65; part-bail y 32.5..40.0 z +-1.2; part-jumper-ring y 32.2..37.6 z 1.9..3.3; part-emblem y 11.72..21.56 z 3.2..4.75.
- Emblem kept at scale 0.62; inside glass with 2.41 mm clear black margin (needs 1.5 mm).
- Four pictures rendered and opened: front, side, three-quarter, front beside photo.

## What was built
- Outline: right half from the three given cubic Bezier segments, sampled 260 points each; bottom trimmed at arc length 0.520 and closed with a 1.0 mm radius arc centred (0, 1.126) between the two tangent points (+-0.461, 0.240). Then the whole loop y was shifted and stretched by 34.0/33.873 = 1.00375 so the tip sits at y 0.0 and the top at y 34.0. Widest x 12.54 at y about 24.
- Frame, glass, back plate all made from the new outline; glass crown kept at +0.95 mm; flat bezel face, inner step and 0.6 groove unchanged.
- Emblem unchanged (same geometry and colour code as P129; recomputed inside the new glass with 2.41 mm margin).
- Ring: 1.4 mm wire, 5.4 mm OD, centre (0, 34.9, 2.6), z range 1.9..3.3 (in front of the bail face at z +1.2 by 0.7 mm). Top y 37.6 enters the bore (bore centre y 36.9, y range 36.35..37.45); bottom y 32.2, which is 0.3 mm below the bail bottom (32.5), not 0.4.
- Render: ring drawn last with a soft drop shadow (offset 0.55 mm right, 0.75 mm down, blurred) on the bail and frame behind it.

## Four checks (from the opened pictures)
1. Bulged sides: YES. The body now bulges out to the widest point near y 24 and tapers smoothly to a rounded tip with no straight side and no shoulder step; compared with the photo the bulge is rounder/fuller near the bottom half, and the widest point sits a little high.
2. Domed top: YES. The top is a smooth dome curve, not a flat plate; does not fully match because the dome is broad and the shoulders near the bail are still a little square compared with the photo's pointed top.
3. Ring in front and below the bail: YES. In the side view the ring stands clear of the bail face (z 1.9..3.3 against bail front 1.2) with a visible gap; in front and 3D views it reads as a separate ring with a soft shadow on the bail; does NOT fully match because its bottom hangs only 0.3 mm below the bail bottom instead of 0.4 mm, and in the photo the ring hangs lower and clear of the bail.
4. No ring over the bail face: partly. The ring is 0.7 mm in front of the bail face and casts a shadow, so it does not lie on the face; in a straight front view its silhouette still overlaps the lower bail face and the bore area because the bore is at y 36.9, close to the bail bottom at 32.5.

## What still does not match
- Ring bottom hangs 0.3 mm below the bail (brief 0.4 mm), and the ring still overlaps the lower bail face in front view.
- Top shoulders near the bail still slightly square; photo top is more pointed and the sides straighter near mid-height.
- Emblem: still scale 0.62 with weak cyan-to-violet gradient and white cores (unchanged this turn by request).
- Side view: the raised emblem edge glows as a bright white block on the glass face.
- Body-only pendant: no side pad, right module or chain.

## Slowest step
Six-body mesh build plus four renders with the ring shadow and emblem glow, 33 s per run; I ran it three times (two patch-index errors, then the tip y 0.127 stretch). Report about 3 minutes after the clock start.
