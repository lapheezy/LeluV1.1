# P143 — flat neck and rounded bail, no ears (guard PASS)

Clock start 2026-12-20T16:52:29Z. Stop 16:56:29Z (edits inside 4:00). Report 16:54Z. Branch `mission/vest-pendant-looks` from `61e2b3c8`. Pendant only. Glass, emblem, side parts, depth and frame kept from P142.

## Guard: PASS
- Total 40.0 mm, body 34.0 mm, neck 5.600 mm at y 33.5 (5.6 +-0.2): pass.
- Depth 9.5 mm (9.9 or less), frame 1.6 mm: pass.
- 10 bodies, all watertight, 0 open / 0 non-manifold / 0 zero-area faces, 1 shell each: pass.
- Ring/bail intersection volume 0.0 mm3; z gap 0.4 mm (ring z 1.9..3.1, bail z -1.5..1.5): pass.

## Top changes (steps 1-4)
- Body outline: flat neck 5.6 mm wide (x +-2.8) from y 33.0 to y 34.0, flat top at y 34.0. Smoothstep blend from the P141 outline at y 30.2 to the neck at y 33.0. Below y 30.2 the outline is exactly P141. Note: the brief said below y 33 stays P141, but the P141 outline is only 1.4 mm wide at y 33, so a blend below 33 is needed to reach 5.6 mm with no step; the blend is limited to y 30.2..33.
- Bail: 5.6 mm wide, y 33.0..40.0 (7.0 tall), 3.0 mm thick (z +-1.5), top rounded r 2.8 (full semicircle, top at y 40.0), base fillet r 1.2 into the neck, bore 2.4 x 3.0 rounded at y 36.6, wall 1.4 each side. One bail body, same width as the neck, so the sides run straight into the neck with no ears.
- Ring: unchanged from P142: wire 1.2, OD 4.6, centre (0, 34.6, 2.5), z 1.9..3.1, 0.4 mm in front of the bail face z 1.5. No intersection.
- Emblem refit on the new glass: scale 0.94, pivot 17.0, margin 0.612 mm (same as P142). Side parts unchanged: strip angle 31.72 deg, x -8.81..-1.27; module angle -13.94 deg, x 5.63..12.16; largest side-part distance outside outline 2.437 mm.
- All six pictures opened: front, side, three-quarter, vs photo, overlay, zoom bail.

## Checks (from the opened pictures)
- Ears or pinch left? No ears at the top. The bail is one rounded loop with a clean semicircle top, straight sides and the ring in front. The old "ears" and pinched collar are gone. A small shoulder remains where the neck blend meets the frame at y ~30.5 (two soft bumps and a small V notch under the ring in the zoom).
- Is the bail like the photo? Partly. It is a small rounded loop now, but it is taller than the photo bail (7.0 mm against about 4 mm in the photo) and the ring sits on the bail face instead of hanging below it. The photo bail is a short rounded tab with the ring loop hanging under it.

## What still does not match
- Bail is taller than the photo (7.0 mm vs about 4 mm) and the ring overlaps the bail face instead of hanging below the bail.
- Small shoulder bumps and a V notch at the neck blend (y ~30.5) and at the frame/glass top step.
- Overlay: the red outline now leaves the photo at the top (neck is wider than the photo apex, max 1.62 mm, mean 0.084 mm).
- Frame kinks and small spikes at the widest point (y ~11) remain; module sits higher than the photo; no chain; side view emblem edge shows as a bright bar.

## Slowest step
One run, 33 s (build plus six renders). No failed runs this turn.
