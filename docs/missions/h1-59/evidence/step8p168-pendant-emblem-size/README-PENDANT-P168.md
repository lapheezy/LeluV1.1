# P168 — emblem at the photo size and height (guard PASS)

Pendant only. Emblem only changed; body outline, glass, copper, bail, ring, chain, strip, module, depth and frame are the same as P167. Head `3cb70c45`. Clock started 19:47:39Z, stop 19:51:39Z, report 19:55Z (about 3 to 4 min late; one run plus one rerun to fix two report keys, 144 s and 146 s).

## Guard: PASS
- Total 40.0 (40.0 +-0.1): pass. Body-to-photo mean 0.097 (limit 0.10), largest 0.593 (limit 0.65): pass.
- Emblem ratio 0.702 (limit 0.67 to 0.73): pass. Emblem width 11.20 mm corner to corner (0.702 of glass width 15.953); outer edge to outer edge including the 0.75 line 11.95 mm (0.749).
- Emblem margin 1.584 mm (needs 0.6 or more): pass.
- Line width 0.75 mm (0.75 +-0.1): pass.
- Apex y 22.80 mm (22.8 +-0.5): pass.
- 73 bodies watertight: pass.

## Emblem geometry (photo numbers)
- Circle: centre (0.0, 15.10), radius 5.60 mm.
- Triangle: base corners (+-5.60, 15.10), apex (0.0, 22.80).
- Horizontal line through the circle at the base height (y 15.10, same as the triangle base), vertical line from apex to circle bottom (y 9.50), inner arc under the base: ellipse rx 4.80, ry 2.41 centred y 12.58 (same shape as before, at this size).
- Line width 0.75 mm, no fit scaling needed (k 1.0). Emblem spans y 9.13 to 23.17 outer edge, x +-5.97 outer edge.
- Glow: cyan #2FC2F0 at apex to violet #7B4BD8 at base, stronger at top only (weight 0.72 bottom to 1.32 top), no white core.

## Ratio and margin
- Emblem width (triangle corner span 2 x 5.60 = 11.20 mm) / glass width 15.953 mm = 0.702.
- Photo (measured before): 0.70 (emblem mask 568 px / glass contour 812 px).
- Outer edge width 11.95 mm / 15.953 = 0.749, because the 0.75 line adds 0.375 each side; photo mask already includes line and glow.
- Smallest margin to the glass boundary 1.584 mm (at the outer circle sides).

## Pictures (opened)
P168-front.png, P168-side.png, P168-three-quarter.png, P168-front-vs-reference.png, P168-zoom-emblem.png, P168-zoom-copper-frame.png, P168-overlay.png, P168-zoom-bail.png.

## Plain answer
- Same size and height as the photo: yes. In front beside the photo the emblem now sits at the same height and same width fraction as the photo: circle centre 15.10, apex 22.80, bottom 9.50 (photo spans y 9.47 to 22.77). The glow is a little stronger and lines a bit brighter than the photo.

## What still does not match
- Our glow is a little stronger and smoother than the photo; photo emblem lines are slightly thinner-looking because of the softer glow bleed.
- Tabs sit lower than photo; strip lettering rough; fine frame wall bands in side view (unchanged).

## Slowest step
Two 145 s job runs (first run needed a fix to two report keys for circle radius and base half), about 4 min late report.
