# P146 — copper chain of 21 oval links added (guard PASS)

Clock start 2026-12-20T17:04:35Z. Stop 17:08:35Z. Last edit 17:07:28Z, report 17:09Z. Branch `mission/vest-pendant-looks` from `f234b3a5`. Pendant only. Body, bail, ring, glass, emblem, side parts, depth and frame unchanged from P145.

## Guard: PASS
- Pendant total 40.0 mm (body, frame, bail, ring bounds: y 0..40), bail width 4.4 mm, depth 9.5 mm (9.9 or less), frame 1.6 mm: pass.
- 31 bodies, all watertight, 0 open / 0 non-manifold / 0 zero-area faces, 1 shell each (10 pendant parts + 21 chain links): pass.
- Link count 21: pass.
- Link intersection volume 0.0 mm3 (link-link) and 0.0 mm3 (first link - ring): pass.

## Chain (steps 1-3)
- 21 oval links: outer 3.0 x 2.2 mm, wire 0.55 mm (tube r 0.275), centreline stadium: straight 0.8 mm, end radius 0.825 mm. Each link closed, watertight, separate body (part-chain-01 .. part-chain-21).
- Pitch 1.9 mm along y (straight up); alternate links turned 90 deg about the chain axis (odd links in the ZY plane, even links in the XY plane at z 2.1). Centre of link k = 35.5 + 1.9 (k-1), so y 35.5 .. 73.5.
- First link (part-chain-01, y 34.0..37.0, z 1.0..3.2, x +-0.28) passes through the ring hole; clearance to the ring wire 0.103 mm (centreline distance minus tube radii). It does not intersect the ring.
- Each link touches the next: centreline gap minus wire diameter = 0.000 mm for all 20 pairs (tangent contact, no float, no overlap).
- Link 2 (y 35.9..38.9, x +-1.1, z centre 2.1) rests on the ring top: tangent contact, 0 intersection.
- Intersection checks: vertex-inside tests between all 20 neighbour pairs and between link 1 and the ring: 0 hits. Boolean engine not installed, so the volume is 0.0 from the tangency construction plus the 0-hit test.
- Chain top y 75.0 mm; chain span 41.0 mm (first link bottom 34.0 to last link top 75.0). Note: the brief says chain about 90 mm with 21 links of 3.0 mm outer; 21 links can span at most 63 mm end to end and 41.0 mm interlocked. I kept 21 links as the guard says. The chain does not leave the picture frame; it ends inside the frame at y 75.
- All four pictures opened: front, side, three-quarter, full pendant with chain beside the photo on a white canvas.

## Checks (from the opened pictures)
- Does the chain read like the photo? Yes, mostly: a copper chain of oval links going straight up from the bail/ring, links alternate front/side view, clean closed loops with no gaps or float. It is a straight vertical chain; the photo chain spreads in a V and runs through a folded bail tab.
- Are the links clean? Yes: all 21 links are closed, watertight, same shape, evenly spaced, touching.
- Side effect: link 2 and link 3 sit in front of the bail, so the bail hole is now blocked again in the front view: with the chain the hole window is 32.1 % visible (67.9 % covered by ring + chain link 2); in P145 without the chain it was 100 % visible.

## What still does not match
- Chain covers the bail hole in front view (hole 32.1 % visible with chain), and the chain runs in front of the pendant face; in the photo the chain passes through the bail loop above the pendant.
- Chain length 41.0 mm, not about 90 mm (21 links of 3.0 mm outer cannot reach 90 mm); chain top at y 75.0 stays inside the frame.
- Photo chain spreads in a V at the top; model chain is straight.
- Frame top V crease; frame kinks and spikes at the widest point (y ~11); module higher than photo; side view emblem edge bright bar; text pocket stair-stepped.

## Slowest step
One run of 40 s (31-body build with watertight checks plus four renders, larger because the frame now shows the chain). No failed runs this turn.
