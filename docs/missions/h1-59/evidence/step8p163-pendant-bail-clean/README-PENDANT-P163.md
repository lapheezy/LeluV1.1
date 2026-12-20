# P163 — one bail tab, one ring, chain on ring (guard FAIL on total height only: no commit)

Pendant only. Vest files untouched. Body outline, glass, emblem, strip, module, depth unchanged from P162. Head `997ca3be`. Clock started 19:11:58Z, stop 19:15:58Z, report 19:21Z (about 5 min late; 3 runs of 111-113 s plus debugging).

## Guard
- Bail bore open through: pass (7 test points free in bore and at z +-1.0).
- Ring/bail intersection 0: pass (z gap 0.3 mm clear; ring z 1.4..2.4, bail z -1.1..1.1).
- Ring seated 1.0 mm below the bore centre (needs 0.6..1.6): pass. Ring bottom y 32.6 at the bore bottom.
- No fins: pass. Highest body vertex above y 30.2 has |x| 2.215 mm, inside the 2.5 mm bail half width; bail tab covers the old flat corners.
- Body-to-photo mean 0.097, max 0.593: pass. 55 bodies watertight: pass. Depth 9.5: pass.
- TOTAL HEIGHT 39.4 vs guard 40.0: FAIL by 0.6 mm. The brief fixes the top of the U at y 39.4, so the pendant top is 39.4. Nothing else reaches 40.0.
- Old extra flags not in this guard: chain_ring_hits 19 (chain link 1 now interlocks the ring on purpose), hole_visible 0.487 (the ring sits in front of the bore as in the photo).

## What was built
- Bail: one copper tab, 5.0 wide, 2.2 thick, base at body top 30.75 with base fillet r 0.6, straight sides to 37.2, outer U radius 2.2, top y 39.4. Bore 2.6 wide x 5.6 tall (y 32.6..38.2, corner r 1.0), open through.
- Ring: one torus, wire 1.0, outer 3.6, picture plane, centre (0, 34.4, 1.9); 0.3 mm clear of the bail face; bottom y 32.6.
- Chain: link 1 turned upright (Q plane) at (0, 37.25, 1.9) hooking the ring top; strand links at z 1.9; 45 links, same V, strand rise 44.64.
- No second plate, no separate neck piece.

## Pictures (opened)
P163-front.png, P163-side.png, P163-three-quarter.png, P163-front-vs-reference.png, P163-zoom-bail.png, plus P163-overlay.png.

## Plain answer
- Top: now one U-shaped copper tab growing straight out of the body top, one ring in front of its bore, chain coming down into the ring. In the front and zoom it reads as one bail and one ring like the photo. A 0.2 mm ledge of the 4.6 mm flat remains at each side of the 5.0 mm bail foot (bail slightly wider, as the photo has it); no thin fins stick out sideways in front or three-quarter.
- Side view still shows the fine frame wall bands from P162.

## What still does not match
- Total height 39.4, not 40.0 (guard mismatch from the 39.4 U top).
- Chain link 1 interlocks the ring (contact, 19 sampled vertices inside each other) and the chain plane is at z 1.9; old "chain clear of ring" flag is obsolete.
- 0.2 mm body flat ledge visible at the bail foot; fine frame wall bands; tabs lower than photo; chain V rise 44.64 < 60.

## Slowest step
Four 112 s job runs and debugging: missing rrect helper after the bail rewrite, bore test points, link 1 height. Report about 5 min late.
