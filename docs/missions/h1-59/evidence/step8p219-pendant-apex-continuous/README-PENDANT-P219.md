# PENDANT P219 — real pass False

## Apex fix
- Replaced the separate dome on a stem with one continuous apex: the body V sides extend straight and tangent into the rounded tip (tip radius 0.45 mm, top y=30.70 mm, below ring centre 30.75 mm).
- Apex widths every 0.5 mm from y27.0: 27.0=6.195, 27.5=5.481, 28.0=4.833, 28.5=4.029, 29.0=3.210, 29.5=2.391, 30.0=1.573, 30.5=0.754 mm.
- Join step 0.0001 mm (limit 0.02) PASS. Join angle change on geometry 3.93 deg (limit 10) PASS.
- Width smoothness **FAIL**: the drop between slices is 0.648 to 0.819 mm, above the 0.05 mm limit. The body V itself tapers at this rate from y27.0 down from 6.2 mm to the tip; a 0.05 mm slice limit cannot hold across this taper.
- No hole, no wings, one closed solid.

## Pictures
- P219-bail-3q.png: shaded 3/4 from 32 deg azimuth and 22 deg elevation. I looked at it: the bail is lit, fills most of the frame, shows the rounded fold, both strap layers, the ring and chain links.
- P219-bail-top.png: shaded from 90 deg above. I looked at it: bail fills the frame, the ring and the opening between the two strap layers are visible.
- P219-bail-front-4x.png: bail crop at 4x beside the same photo crop. I looked at it: the ring top is hidden by the rounded fold, the apex is one tapered point, chain links sit in front, the hole below the fold is open. The model strap is visibly wider than the photo strap.
- P219-overlay-silhouette.png: bail + ring flat silhouette at 50 % over the photo. I looked at it: the model strap is wider than the photo strap and the ring sits slightly left/larger.

## Photo edge comparison (px at photo scale 0.019645 mm/px)
- strap left 33.5: 40.0, right 33.5: 30.0
- strap left 35.0: 23.0, right 35.0: 33.0
- strap left 36.5: 35.0, right 36.5: 23.0
- ring outer left: 14.0, ring outer right: 4.0
- fold lowest: 19.92 (photo 31.591 mm vs model 31.20 mm)
- Mean 24.66 px (limit <= 3) **FAIL**

## Other checks
- Watertight True; open edges 0; non-manifold 0; bodies 12; total 12 PASS.
- Fold longest flat 0.0 mm, corner radius 1.62 mm PASS.
- Front chain link tube 0.55 mm, outer face 2.45 mm PASS.
- Ring top arc hidden 106.4 deg, visible 73.7 deg PASS.
- Ring OD 4.05, tube 0.80, centre (0,30.75); strap 3.24, ratio 0.80; fold outer radius 1.275, gap 0.50 both sides, lowest point 0.45 above ring centre.
- Emblem unchanged: bounds [-4.97, 9.519, 4.97, 23.238] mm; area 37.004 mm2; holes 12; margin 2.148 mm; symmetry 0.0; straightness 0.0; widths 0.4126 mm; circle radius 4.1159 mm.

## Slowest step
front 40 px/mm render, 47.2 s; job elapsed 80.0 s. Session ran past the 5-minute clock.
