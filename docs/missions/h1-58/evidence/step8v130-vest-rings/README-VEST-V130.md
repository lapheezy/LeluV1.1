# V130 — 22 holes (17 openings + 5 seats), dark bezel so lime rings read, 12 drip ball tips, dark drip cores, wet lime gel (guard PASS, commit)

Vest only. Pendant files, Neko, Cosmos branch and old evidence untouched. Head before commit `a87f0270`. Clock started 21:54Z, report 21:59Z (about 0 min late; build 12 s, 6 quick retries tuning drip tip detection). Commit and push after pass.

## Vest hole count (accepted)
17 real openings + 5 hardware seats = 22 holes in total. No openings closed. Mask has 21 raw holes; 20 kept; 3 of the 20 were hardware cut-out holes (chest-disc-l 1404.6 mm2, chest-disc-r 833.6 mm2, centre-module 3351.1 mm2) filled with gel; 2 added gel seat pads at the waist boxes (2222.3 mm2 each); 17 real openings stay open.

## What was added in V130
- Dark charcoal bezel ring around each chest disc: r 32.0 to 33.2 (1.2 mm wide, just outside the lime ring), colour #2E2E31, top z 10.0 so the lime ring r 26..32 (top 9.5, 1.5 proud) reads against the dark bezel. Lime ring stays 1.5 mm proud.
- 12 drip ball tips r 5.0 (>= 0.6 x tube radius 6.0 = 3.6), placed from the 12 drip x centres in lelu-vest-drips.json at the lowest gel point near each x.
- Thin darker core inside each drip tube: cylinder r 2.2, height 7, z -3.5..3.5, colour #346218, 14 mm above each drip tip, painted before the gel so it reads deep through the lime.
- Gel material: #6FA82A, transmission 0.82, roughness 0.12, clearcoat 1.0, IOR 1.45, SSS 0.40 #96C85A. Outline unchanged.

## Guard: PASS
- width 405.0 mm (405 +- 2), thickness 12.0 mm (12 +- 0.5), height 537.6 mm.
- 17 openings + 5 seats = 22 (hole_count_ok True).
- shoulder spikes absent: top jag mean 5.29 deg after 2.5 mm smoothing.
- hardware 0 move and 0 gap at photo centres: chest-disc-l (-124.6, 410.8), chest-disc-r (162.0, 389.3), centre-module (10.2, 246.9), waist-box-l (-182.6, 149.1), waist-box-r (167.7, 142.1).
- dark bezel and lime ring visible in the chest-disc zoom; leaf 1.0 mm proud (top 11.0) and 3 lime dots.
- ball tips on all 12 drips (12 balls r 5.0) and 12 dark cores r 2.2.
- mesh watertight True, 38 bodies, 0 non-manifold edges.

## Pictures (opened)
V130-front.png, V130-three-quarter.png, V130-side.png, V130-front-vs-reference.png, V130-zoom-chest-disc-l.png, V130-zoom-chest-disc-r.png, V130-zoom-waist-box-l.png, V130-zoom-waist-box-r.png, V130-zoom-centre-module.png, V130-overlay.png.

## What still does not match
- Preview render is flat paint shading, not true transmission; photo gel has deeper internal glow and specular streaks.
- Two drips close together at x -91.5 and -87.0 mm share almost the same tip height 75.8 (both balls placed, slightly overlapping).
- Bezel is a simple annulus; photo bezel has a rounded lip.
- Drip tips still start from the photo contour spikes; balls cap them but the spike shape above the ball stays.

## Slowest step
Drip tip detection: local minima and json x windows gave 6, 7, 8, 11 then 12 after narrowing the window to +-2.8 mm. Build itself 12 s.
