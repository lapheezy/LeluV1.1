# P127 — pendant body silhouette, flat bezel, bail above the top (guard PASS)

Clock start 2026-12-20T15:30:10Z. Branch `mission/vest-pendant-looks` from `1426ad11`. Pendant only. No vest files, Neko, Cosmos branch or old evidence touched.

## Guard: PASS
- Total height 40.0 mm (bail top y 40.0, body top y 34.0, body bottom y 0.0), body height 34.0 mm.
- Width 25.07 mm (outline 25.0 mm plus mesh tolerance), depth 9.5 mm, frame 1.6 mm.
- Five bodies, each 0 open / 0 non-manifold / 0 zero-area faces and 1 shell:
  - part-frame 0.0..34.0, part-black-inset 3.47..31.80, part-back-plate 0.0..34.0, part-bail 34.0..40.0, part-jumper-ring 31.6..37.6.
- Pictures rendered and opened: front, side, three-quarter, front beside photo.

## Design built
- Outline: tip circle radius 1.2 centred (0, 1.2); straight sides (tangent lines) up to widest point (+-12.5, 24.0); rounded shoulder into shallow top arc radius 9.0 centred (0, 25.0); top at y 34.0.
- Bezel: outer 0.5 mm chamfer (z 3.45 at edge up to 3.95), flat top face 0.9 mm wide at z 3.95, crisp inner step 0.5 mm down to groove floor z 3.45, groove 0.6 mm wide (radius 1.6..2.2).
- Black inset: dome from rim z 3.55 to crown z 4.75 (+1.2 mm), tight specular plus a bright reflection band at y 21.1 (upper third).
- Bail: flat strap loop y 34.0..40.0, 8.5 mm wide, 3.0 mm thick (z +-1.5), wall around the 6.0 x 1.8 mm oval bore, rounded outer edge 0.45 mm.
- Jumper ring: 1.8 mm wire, 6.0 mm outside diameter, centre (0, 34.6, 3.8); its top passes through the bail bore, bottom hangs in front of the frame face.

## Five checks (from the opened pictures against docs/missions/h1-58/reference/lelu-pendant-front.png)
1. Outline: matches the brief numbers (widest 25 at y 24, shallow top arc, straight sides to a round tip) and has no egg belly and no ball at the tip; does NOT match the photo shape because the shoulder makes a visible step/lobe at y 24 that reads like an arrowhead, while the photo sides run smooth from top point to bottom point.
2. Bezel profile: flat top face, outer chamfer and inner step into the groove are visible in the front and 3D views, and the side view shows a flat front face; does NOT match because the groove step shows a dotted/stepped edge in the render (grid aliasing) and the bright polished edge is weak.
3. Inset crown: glossy black dome is visible with a bright reflection band in the upper third and a highlight near the top left; does NOT match because the band is a straight horizontal bar about 2 mm wide, not a thin curved streak, and the dome darkens to a near-black wedge at the bottom.
4. Bail above the top: YES. The bail loop stands y 34..40 above the body and is fully visible; does NOT match because it reads as a flat rounded rectangle (corners r 2.4) rather than the photo's curved strap, and the small fillet into the frame top is not visible.
5. Ring in open air: YES. The 6.0 mm OD ring hangs in front of the body, with its top through the bail bore; does NOT match because the ring is centred on the bail bore and covers the middle of the bail, and in the photo the ring hangs below the bail strap, not in front of it.

## What still does not match
- Shoulder step at y 24; the photo outline is a smooth teardrop with no lobe.
- Groove edge aliasing and weak polished rim highlight.
- Reflection band too wide and straight.
- Bail shape too rectangular; fillet not visible; ring covers the bail centre.
- Side pad, right module and emblem are not built (body only).

## Slowest step
Five-body mesh build plus four renders, 20 s per run; three runs (first outline loop order gave 39.19 mm height, fixed wave order; outline reorder put bottom to y 0). Report finished about 3 minutes after the clock start.
