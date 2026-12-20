# P179 — deep glass glow at the emblem, smooth glass rim (guard PASS, commit)

Pendant only. Vest files, Neko, Cosmos branch and old evidence untouched. Head before commit `e19c4701`. Clock started 21:59Z, build/report 22:09Z (about 5 min late: one run got killed at the 4 min tool limit, one full run took 220 s). Commit and push after pass.

## What changed
- Glow: the glass base is multiplied down toward the rim (0.22 at the rim to 1.0 at 2.8 mm inside, smooth), and the emblem light is added in four halo layers (0.30, 0.80, 2.10, 4.60 mm). The narrow layers stay strong around the emblem; the wide layers fade with the same rim falloff. So the black glass is darkest at the rim and the light sits deep near the emblem. Cyan top to violet bottom kept; emblem colours #2FC2F0 / #7B4BD8 kept.
- Glass rim: dome mesh refined from seg/grid 0.14 / dz 0.30 to seg/grid 0.09 / dz 0.15, so the side wall has no dark pixel steps. Glass outline is the same photo contour (15.953 wide, top 28.939).
- Copper outline, band, glass size, emblem size, bail, ring and chain unchanged.

## What I changed after comparing front to the photo glow
Photo glow: bright band right along the emblem lines, soft blue-cyan bloom around the top of the triangle, black glass going near pure black at the left/right rim. P178 had an even glow across the whole glass. P179: removed the even fill, put light only near the emblem, darkened the glass base to 22% at the rim, and widened the wide halo so the blue bloom fades before the edge. Front now shows dark edges and bright centre.

## Guard: PASS
- band at 8 usable rows within 0.25 of photo: max diff 0.149 mm (y 21), rest 0.006 to 0.064 mm; else band 1.119 to 1.707 mm (1.1 to 3.5).
- glass 15.953 mm wide (15.953 +- 0.15), top 28.939 mm (28.94 +- 0.2).
- emblem ratio 0.702 (0.702 +- 0.03), margin 1.584 mm.
- body-to-photo mean 0.079 mm (<= 0.15), largest 0.593 mm (<= 0.80).
- total 40.0 mm (40.0 +- 0.1), all watertight True, 0 non-manifold.
- old guard keys that stay False as before: chain_intersection_ok, band_even_ok, hole_centre_covered_by_ring, sides_overlap_ok, width_ok, neck_ok, body_width_19_72_pm_0_6_ok (not part of this guard).

## Pictures (all opened)
P179-front.png, P179-side.png, P179-three-quarter.png, P179-front-vs-reference.png, P179-overlay.png, P179-zoom-glass-top.png, P179-zoom-glass-rim.png, P179-zoom-band-worst1.png, P179-zoom-band-worst2.png, P179-zoom-frame-band.png, P179-zoom-copper-frame.png, P179-zoom-band-measure.png, P179-zoom-bail.png.

## What still does not match
- Photo glow is still a little softer and more cyan-white at the very top of the triangle; model glow is more even along the lines.
- Glass rim zoom shows the copper frame inner edge with small mesh notches; the glass wall itself is smooth.
- Render uses painted shading, not true glass refraction; photo glass has a faint inner oval groove highlight (model has the groove, less visible at this angle).

## Slowest step
Dome mesh + watertight check (finer dome grid): the full job took 220 s, of which 208.8 s was the picture set. First run hit the 4 min tool limit and was restarted in background.
