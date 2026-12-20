# P155 — body is a rhombus with rounded corners (guard PASS)

Pendant only. Vest files untouched. Head `95fb7241`. Clock started 18:15:30Z, stop 18:19:30Z, report 18:22Z (about 2.5 min late; two 44 s runs).

## Guard: PASS
- Total 40.0, body 34.0 (33.971), body width 19.71 (19.72 +-0.4), widest y 20.14 mm (20.0 +-1.0): pass.
- Frame >= 1.6 everywhere: min 1.600, max 1.600: pass. Emblem margin 0.614 (>= 0.6): pass. Depth 9.5 (<= 9.9): pass. 55 bodies watertight: pass. Outline JSON saved: pass.

## Body
- Left and right corners at (+-9.86, 20.0) with fillet radius 3.0 (arc centre (6.86, 20.0), max x 9.86 at y 20.0, widest row y 20.14 after 200-point resample), bottom tip circle r 1.2 centred (0, 1.2) touching y 0, straight edges between corners, upper edges end at the neck (2.2, 32.5), neck 4.4 mm wide y 32.5..34.0, flat top at 34.0. Mirrored, 200 points.
- Height 34.0 (33.971 after resample), width 19.71 mm, widest at y 20.14 = 59.2 % up.

## Glass and frame
- P149 teardrop scaled x 0.924 to the rhombus inset at y 20, bottom at the inset tip (2.21), top at 32.0, then clipped to the 1.6 mm inset. 20.5 % of the teardrop area is cut off: the P149 glass is fatter than the rhombus inset below y 20 and near the top.
- Result: frame 1.600 mm at the top, 1.600 mm at the sides, largest at the corners 1.600 mm. No thick corner band: the glass is the rounded-rhombus inset (a rounded diamond), not the rounded teardrop.
- Glass width 16.51, glass tip 2.209, glass top 32.013.
- Emblem refits: scale 0.70, margin 0.614 mm, cyan to violet kept. Back plate follows the glass. Bail, ring, chain, depth 9.5 unchanged from P154.

## Tabs
- Strip left along the body edge over y 10.2..20.9, outer corner x -11.0. Module right at y 12.05, outer corner x +11.0. Overall width 22.0 mm.

## Pictures (all opened)
P155-front.png, P155-side.png, P155-three-quarter.png, P155-front-vs-reference.png, P155-overlay.png, P155-zoom-bail.png.

## Plain answer
- Does the red line sit on the photo copper edge now, at the corners and along the straight edges: at the side corners yes, close. Along the edges not fully: the red upper edges run outside the photo copper (the photo shoulder is narrower near the bail), and the red lower edges run inside the photo copper (the photo frame is fatter on the lower sides). The red bottom still matches the photo point area.
- Glass: not the photo teardrop; see above.

## What still does not match
- Glass is a rounded diamond (inset of the body) with a 1.6 mm frame all round; the photo glass is a rounded teardrop with a frame thick at the corners. A teardrop glass cannot fit this rhombus with >= 1.6 gap unless it is very small (about 11 mm wide, with a 12 mm solid band at the bottom).
- Upper edges outside the photo copper, lower edges inside it.
- Tabs sit lower than in the photo. Chain V rise 44.64 mm < 60.

## Slowest step
Two 44 s runs; the first wrote the report JSON with a function value (name clash on frame_top) and was fixed by renaming the frame-top width value.
