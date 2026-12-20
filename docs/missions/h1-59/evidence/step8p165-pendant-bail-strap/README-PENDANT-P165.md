# P165 — bail: thin strap with a round hole, thin wire ring (guard PASS)

Pendant only. Vest files untouched. Body outline, glass, emblem, strip, module, depth, frame unchanged from P164. Head `f7f3a0fb`. Clock started 19:26:29Z, stop 19:30:29Z, report 19:32Z (about 1 min late; one patch failure, then one 119 s run).

## Guard: PASS
- Total 40.0 (40.0 +-0.1): pass. Depth 9.5: pass.
- Bail hole open through (7 free test points incl front/back z +-0.7): pass.
- Bail width 4.6 (limit 4.6 +-0.2): pass. Bail thickness 1.5 (limit 1.5 +-0.2): pass.
- Ring outer 3.4 measured (limit 3.4 +-0.2): pass. Ring/bail intersection 0 (z gap 0.3): pass. Ring top y 36.3 passes through the hole (35.5..38.5): pass.
- Body-to-photo mean 0.097, max 0.593: pass. 73 bodies watertight: pass.
- Chain stays 63 links (1 + 31 + 31), strand rise 62.38 mm: pass.

## What was built
- Bail: one strap 4.6 wide, 1.5 thick, base at body top 30.75 with base fillet 0.6, straight sides, top rounded r 2.3 at y 40.0. One round hole 3.0 diameter, centre y 37.0 (y 35.5..38.5), open through, corner r 0. No slot.
- Ring: one torus, wire 0.9, outer 3.4, picture plane, centre (0, 34.6, 1.5); 0.3 mm clear of strap face 0.75; top y 36.3, bottom y 32.9.
- Chain: link 1 upright at (0, 37.35, 1.5) hooks the ring top; 31 links per strand, pitch 2.0; chain top y 102.38.
- Old ring-seat flag replaced by ring_top_through_hole; old chain-clear-of-ring flag stays obsolete (link 1 hooks ring on purpose).

## Pictures (opened)
P165-front.png, P165-side.png, P165-three-quarter.png, P165-front-vs-reference.png, P165-overlay.png, P165-zoom-bail.png, plus zoom frame edge and zoom glass oval.

## Plain answer
- Bail is a thin strap with a round hole now: yes. The zoom shows a 1.5 mm slab with one round 3.0 hole and no slot; width 4.6 with round top.
- Ring is a thin wire loop: yes. Wire 0.9, outer 3.4, hangs in front of the strap with its top inside the hole; reads as a wire loop, not a donut.

## What still does not match
- Tabs lower than photo; strip lettering edges rough; fine frame wall bands in side view.
- In the front view the ring crosses the lower half of the hole only (y 35.5..36.3); the chain hook link stands in the hole above it.

## Slowest step
The patch step failed once on a wrong text match, then the single 119 s job run. Report about 1 min late.
