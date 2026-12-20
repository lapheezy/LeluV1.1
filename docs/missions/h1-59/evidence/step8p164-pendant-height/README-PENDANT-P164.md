# P164 — U top at 40.0, 31-link strands (guard PASS)

Pendant only. Vest files untouched. Body outline, glass, emblem, strip, module, depth, frame unchanged from P163/P162. Head `997ca3be` then `22038903` (P163 evidence commit). Clock started 19:22:03Z, stop 19:26:03Z, report 19:26Z (on time; one 119 s run).

## Guard: PASS
- Total 40.0 (limit 40.0 +-0.1): pass. Depth 9.5: pass.
- Bail bore open through (7 free test points incl front/back z +-1.0): pass.
- Ring/bail intersection 0 (z gap 0.3): pass. Ring seated 1.3 mm below bore centre: pass.
- Strand rise 62.38 mm (>= 60): pass. Total chain links 63 (1 + 31 + 31): pass.
- Body-to-photo mean 0.097, max 0.593: pass. 73 bodies watertight: pass. Width 22.0: pass.

## What was built
- Bail: P163 U tab, width 5.0, thickness 2.2, base fillet 0.6 at body top 30.75, outer radius 2.2, top y 40.0. Bore 2.6 wide x 6.2 tall, y 33.0..39.2, corner r 1.0, open through.
- Ring: one torus, wire 1.0, outer 3.6, picture plane, centre (0, 34.8, 1.9); bottom y 33.0; 0.3 mm clear of the bail face.
- Chain: link 1 upright at (0, 37.6, 1.9) hooks the ring top; 31 links per strand, pitch 2.0, 10 deg V; strand rise 62.38 mm above the bail top; chain top y 102.38 (past the 40.0 picture top). Gaps between consecutive links in each strand 0.000.
- Unchanged: body outline (raw P158 contour, mean 0.097, max 0.593), glass raw contour 15.953 wide, emblem scale 1.04 margin 0.650, strip, module, depth 9.5, frame.

## Pictures (opened)
P164-front.png, P164-side.png, P164-three-quarter.png, P164-front-vs-reference.png, P164-overlay.png, P164-zoom-bail.png.

## Plain answer
- Height 40.0 now: yes. The bail U top is at y 40.0, the ring hangs at the bore bottom y 33.0, one bail and one ring, no fins.
- Chain past the top of the picture: yes. The strand rise is 62.38 mm above the bail top and the chain top is at y 102.38, so the crop for the front/side/three-quarter pictures was made from the full model and the V strands run up past the pendant; in the front picture the chain fills the frame upward.

## What still does not match
- Tabs sit lower than the photo; strip lettering edges rough; fine frame wall bands remain in the side view.
- Chain link 1 interlocks the ring on purpose (old ring-clear flag obsolete); chain plane sits at z 1.9 in front of the frame.

## Slowest step
The single 119 s job run (renders with 73 bodies). Report on time.
