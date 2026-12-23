# P144 — small open-hole bail and ring in front (guard PASS)

Clock start 2026-12-20T16:55:49Z. Stop 16:59:49Z. Last edit 16:58:40Z (inside 4:00), report 17:00Z. Branch `mission/vest-pendant-looks` from `8cb52b9d`. Pendant only. Glass, emblem, side parts, depth and frame kept from P143. Body outline below y 33 exactly P143.

## Guard: PASS
- Total 40.0 mm, body 34.0 mm (frame y 0..34): pass.
- Bail width 4.4 mm (4.4 +-0.2), bail height 5.0 mm (y 35..40), bail thickness 2.4 mm: pass.
- Bore open through the bail mesh: True (point (0, 37.4, 0) is not inside the mesh): pass.
- Ring/bail intersection 0.0 mm3, z gap 0.4 mm (ring z 1.6..2.8, bail z -1.2..1.2): pass.
- Depth 9.5 mm (9.9 or less), frame 1.6 mm: pass.
- 10 bodies, all watertight, 0 open / 0 non-manifold / 0 zero-area faces, 1 shell each: pass.

## Top changes (steps 1-3)
- Body top: y 33..34 tapers smoothly from 5.6 mm (P143 neck) to 4.4 mm; flat top 4.4 mm wide at y 34.0. Outline below y 33 = P143 (and below y 30.2 = P141).
- Neck + bail, one body: neck 4.4 mm wide from y 33.0 to 35.0, base fillet r 1.0 into the body top; bail 4.4 mm wide, y 35.0..40.0, 2.4 mm thick (z +-1.2), outer corners rounded r 2.0 (top semicircle ends r 2.0), bore 2.0 wide x 2.4 tall, r 0.9, centred y 37.4 (y 36.2..38.6). Wall: 1.2 mm each side, 1.4 mm top.
- Ring: wire 1.2, OD 4.6, centre (0, 36.2, 2.2), z 1.6..2.8, 0.4 mm in front of the bail face z 1.2. Intersection 0.
- Emblem 0.94, margin 0.612 (same as P143). Side parts unchanged; largest side-part distance outside outline 2.437 mm.
- All six pictures opened: front, side, three-quarter, vs photo, overlay, zoom bail (70 px/mm, x +-3.3, y 32.3..40.8).

## Checks (from the opened pictures and numbers)
- Is the bail small now? Yes. It is 4.4 mm wide and 5.0 mm tall (was 5.6 x 7.0), one rounded loop with an open oval hole; the ears and the paddle are gone. The front view shows the neck and the bail as one narrow stem.
- Is the bail hole open and visible like the photo? The hole is open through the bail, but the ring in front covers its centre. The ring top arc crosses y 37.3..38.5 at x 0, and the hole centre is at y 37.4. Measured: hole centre covered = True; 43.1 % of the hole window is free of the ring, 56.9 % is behind the ring. In the photo the ring hangs below the bail and the hole is fully clear. The brief's ring centre (0, 36.2) with OD 4.6 cannot avoid the hole centre (0, 37.4): these two numbers conflict. I kept the ring centre as given.
- Neck: small crease / V notch still shows at the frame top centre just under the neck (the frame/glass top steps) in the front view; the neck itself has no step at the bail.

## What still does not match
- Ring covers the bail hole centre (57 % of the hole window hidden); to clear the hole the ring must sit lower (centre about y 34.5) or the hole higher.
- Small V crease at the frame top under the neck; frame kinks and spikes at the widest point (y ~11) remain.
- Module sits higher than the photo; no chain; side view emblem edge shows as a bright bar; text pocket stair-stepped.

## Slowest step
Four runs (30-33 s each). Script wiring faults only: the old ring block overwrote the new ring, the bail top capsule collapsed (r 2.0 on a 4.0-tall rounded rectangle), and buf holds arrays not meshes for the bore check. Final run 33 s.
