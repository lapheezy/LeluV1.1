# P167 — emblem sized from the glass, thick lines, top glow (guard PASS)

Pendant only. Emblem only changed; body outline, glass contour, copper material, bail, ring, chain, strip, module, depth and frame are the same as P166. Head `9a750889`. Clock started 19:39:21Z, stop 19:43:21Z, report 19:46Z (about 3 min late; one 150 s run).

## Guard: PASS
- Total 40.0 (40.0 +-0.1): pass. Body-to-photo mean 0.097 (limit 0.10), largest 0.593 (limit 0.65): pass.
- Emblem margin 0.616 mm (needs 0.6 or more): pass.
- Emblem line width 0.75 mm (0.75 +-0.1): pass.
- Emblem width 14.619 mm = 0.916 of glass width 15.953 mm (needs 0.8 or more): pass.
- 73 bodies watertight: pass. Chain wire 0.7: pass.

## Emblem geometry (from the glass)
- Glass: half width W 7.976 mm, top T 28.939 mm, bottom B 1.866 mm.
- Apex y = T - 1.2 = 27.74 mm. Base y = 13.9 mm, base corners at +-6.935 mm. Circle radius 6.03 mm, centre (0, 15.85), bottom y 9.82. Vertical line from apex to circle bottom, horizontal line through circle centre, lower arc r 5.17 x 2.59 centred y 13.14, base line.
- Lines 0.75 mm wide (buffer 0.375). Fit factor k 0.945 applied to base half (0.92 W) and circle radius (0.80 W) to keep the 0.6 mm margin.

## What I had to change from the brief (numbers that could not hold)
- Base corners at +-0.92W with 0.6 margin and 0.75 lines: +-0.92W + 0.375 line + 0.6 margin = 8.31 mm, more than glass half width 7.98 mm. Scaled both base half and circle radius by k 0.945: base corners +-6.935 mm (0.869W), circle radius 6.03 mm (0.756W).
- Circle bottom 1.0 mm above glass bottom curve: glass half width 1 mm above the bottom tip is under 2 mm, so a 6 mm circle there cannot keep 0.6 margin and the wide base at circle bottom height cannot fit either (base corners at y 2.9 would sit outside the glass). I kept the circle radius and put the circle bottom at y 9.82 and the base at y 13.9, like the photo (photo emblem spans y 9.47..22.77 mm).
- Apex at T - 1.2 = 27.74 mm is kept: higher than the photo apex (y 22.77) and almost at the glass top.
- Glow: stronger at the top only, weight 0.72 at bottom to 1.32 at top; cyan #2FC2F0 to violet #7B4BD8, no white core.

## Ratio: emblem width to glass width
- Model: 14.619 / 15.953 = 0.916.
- Photo measured (same method, blue/violet mask inside glass, reference 1894 x 3904 px, glass width 812 px from the traced contour): emblem width 568 px (all blue/violet), 555 px widest row, 534 px strong core. Ratios 0.70 (all), 0.68 (widest row), 0.66 (strong core). Against the dark glass blob 774 px wide: 0.73.

## Pictures (opened)
P167-front.png, P167-side.png, P167-three-quarter.png, P167-front-vs-reference.png, P167-zoom-emblem.png, P167-zoom-copper-frame.png, P167-overlay.png, P167-zoom-bail.png.

## Plain answer
- Does the emblem fill the glass like the photo now: yes, in width and scale it now fills the glass like the photo, even a bit wider than the photo (0.916 vs 0.70 of glass width). The lines are thick (0.75 mm) like the photo, the apex is near the glass top, and the glow is stronger at the apex. It sits higher than the photo emblem because the brief puts the apex at T - 1.2.

## What still does not match
- Model emblem is a little wider and higher than the photo emblem; photo base sits lower (y about 13.9 ours, photo bottom 9.5) and photo apex at y 22.8.
- Strip lettering rough, tabs lower than photo, fine frame wall bands in side view (unchanged from P166).

## Slowest step
The single 150 s job run (emblem fit loop plus renders). Report about 3 min late.
