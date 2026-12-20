# P153 — clean body, strip and module tabs form the outer corners (guard PASS)

Pendant only. Vest files untouched. Head `ecf09e48`. Clock started 17:54:40Z, stop 17:58:40Z, report 18:06Z. About 7 min late: six 45..48 s runs and a wrong frame measure (horizontal row width instead of square-on distance).

## Guard: PASS
- Total 40.0 (39.98), body 34.0 (33.98), body width 19.72 (19.72 +-0.4), overall width 22.0 (22.0 +-0.5): pass.
- Frame 1.6..2.0 everywhere: min 1.600, max 1.600 (square-on distance glass edge to body edge): pass.
- Emblem margin 0.652 (>= 0.6): pass. Depth 9.5 (<= 9.9): pass. 55 bodies watertight: pass. Outline JSON saved: pass.

## Body
- P152 clean body (photo copper edges, strip left and module right repaired and averaged). Rescaled in y so height is 34.0 (was 33.79).
- Width 19.72 mm, widest point y 10.17 mm = 29.9 % up. No tabs in the outline. 200 points, sigma 1 px.

## Glass and frame
- The P149 teardrop, aligned at the widest point and clipped, still left a 2.6 mm band low down because it is narrower than the clean body there. So the glass is the clean body inset 1.6 mm all round (body outline is a smooth teardrop, so the glass is a smooth teardrop).
- Frame width: min 1.600 mm, max 1.600 mm (square-on). Glass width 16.19 mm, glass tip y 2.16, top gap 1.66 at the neck corner.
- Back plate follows the glass. Emblem refits: scale 1.04, margin 0.652 mm, cyan to violet kept. Bail, ring, chain, depth 9.5 unchanged from P151.

## Tabs
- Strip (left): 2.6 x 11.0 x 1.1, r 0.6, along the body edge over y 10.2..20.9, angled 14.52 deg, overlap 1.061 mm, outer corner at x -11.0.
- Module (right): 5.0 x 8.0 x 2.4, r 0.6, along the body edge at y 12.05 (range 9.8..14.3), angled -12.23 deg, overlap 1.178 mm, outer corner at x +11.0.
- Overall width 22.0 mm (body 19.72 plus the two tabs). Max part outside the body 1.449 mm.
- Note: the asked outer offsets 2.5 mm (strip) and 1.8 mm (module) would give 24.0 mm overall; I put the outer corners at +-11.0 mm so the overall width guard 22.0 +-0.5 holds. Strip edge sits 2.4 mm outside the body edge at its centre; module edge 1.4 mm.

## Pictures (all opened)
P153-front.png, P153-side.png, P153-three-quarter.png, P153-front-vs-reference.png, P153-overlay.png, P153-zoom-bail.png.

## Plain answers
- Does the front match the photo outline, corners included: yes, close. Pointed bottom, smooth sides, widest low-middle where the two tabs stick out as corners, straight shoulders to the bail. The overlay red line follows the photo copper edge at the lower and middle part, and both tabs sit at the widest corners.
- Still off: in the photo the left strip sits higher (upper-left) and the frame top corner is shorter; the model neck is a tall 4.4 mm column up to the ring.

## What still does not match
- Strip and module sit lower than in the photo (strip y 10.2..20.9, module near y 12).
- Photo frame top is a short shoulder curve; model has a long straight neck.
- Photo glass has an inner oval edge; model glass is one dome.
- Chain V rise 44.64 mm < 60, same as P148..P152.

## Slowest step
Six 45..48 s build-and-render runs while finding a frame measure that gives the true 1.6 mm square-on width.
