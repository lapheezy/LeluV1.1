# P134 — shield outline, widest at shoulder, straight sides (guard PASS)

Clock start 2026-12-20T16:01:14Z. Branch `mission/vest-pendant-looks` from `687e889a`. Pendant only. No vest files, Neko, Cosmos branch or old evidence touched.

## Guard: PASS
- Total height 40.0 mm (body y 0.0..34.0, bail y 32.5..40.0), body 34.0 mm, widest 20.0 mm (limit 20.0 +-0.2), depth 9.5 mm (limit 9.9), frame 1.6 mm.
- Six bodies, each 0 open / 0 non-manifold / 0 zero-area faces and 1 shell:
  - part-frame y 0.0..34.0 x +-10.0; part-black-inset y 3.66..31.80; part-back-plate y 0.0..34.0; part-bail y 32.5..40.0 x +-3.5; part-jumper-ring y 32.2..37.6 z 1.9..3.3; part-emblem y 12.59..18.92 x +-2.67.
- Four pictures rendered and opened.

## What was built
- Outline: right half from the two given cubic Beziers (0,0)-(9.6,27.0)-(3.0,34.0), mirrored, tip rounded r 1.0 for 45 degree sides (tangent points +-0.707, 0.707). Raw widest half-width 9.673 mm, so x scaled by 1.0338 to widest 20.0 mm. y normalized to body 0.0..34.0. Neck at y 34 is 6.29 mm.
- No shoulder smoothing this time; the Bezier pair is already smooth at (9.6, 27.0). Widest point is at the top shoulder near y 27, sides run almost straight to the tip.
- Frame, glass, back plate, bail and ring follow the outline; bail stays 7.0 wide; ring keeps centre (0, 34.9, 2.6).
- Emblem redesign: apex y 22, base corners +-5.5 at y 13.5, circle r 5.0 centred y 15, lines 0.6 mm. Auto-fit to 1.5 mm margin gives scale 0.46 (margin 1.55 mm). Line width becomes 0.6 x 0.46 = 0.28 mm. Base corners land at +-2.53 mm, apex at y about 18.9.
- Fix during the turn: emblem mesh had 3 non-manifold edges; a 0.02 mm buffer cleanup of the emblem polygon made it watertight.

## Shield and emblem checks (from the opened pictures)
- Shield: YES. The body is widest right at the top shoulder and the sides run almost straight down to the point; the mid-height belly is gone. Compared with the photo the top edge is still a broad rounded shoulder bar under the bail rather than the photo's peaked leaf top, but the side profile now reads as a shield.
- Emblem bigger: NO. It stayed at scale 0.46 and is in fact a little smaller on screen than P133 (x +-2.67 mm against +-3.61 mm) because the shield glass is narrower at y 13 to 15 where the triangle base and circle sit. Lines are 0.28 mm, not 0.6 mm.

## What still does not match
- Emblem small (scale 0.46, lines 0.28 mm), sits low (y 12.6..18.9), gradient weak with white cores.
- Top edge is a broad rounded shoulder bar; photo top is a peaked leaf.
- Neck 6.29 mm; bail 7.0 mm slightly wider than the neck.
- Ring overlaps the lower bail face in front view and hangs 0.3 mm below the bail.
- Side view: raised emblem edge glows as a bright white block.
- Body-only pendant: no side pad, right module or chain.

## Slowest step
Six-body mesh build plus four renders, 24 s per run; I ran it four times (two patch-index errors, emblem non-manifold fix, then the clean pass). Report about 2 minutes after the clock start.
