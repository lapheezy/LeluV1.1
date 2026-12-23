# P142 — side parts follow the sloping frame edges (guard PASS)

Clock start 2026-12-20T16:45:02Z. Stop 16:49:02Z (edits inside 4:00). Report 16:50Z. Branch `mission/vest-pendant-looks` from `6bccdbd4`. Pendant only. Body outline, glass, emblem, bail, ring, depth and frame unchanged from P141.

## Guard: PASS
- Total 40.0 mm, body 34.0 mm, depth 9.5 mm (9.9 or less), frame 1.6 mm: pass.
- 10 bodies, all watertight, 0 open / 0 non-manifold / 0 zero-area faces, 1 shell each: pass.
- Largest side-part distance outside the traced outline: 2.437 mm (part-module), limit 2.5: pass.

## Side parts (steps 1, 2, 4)
- Strip: 2.6 x 11.0 x 1.1 mm, corner r 0.6, thickness z +-0.55. Centred at y 23.72 mm where the frame is 10.5 mm wide (middle of 8..13). Local left edge angle: 31.72 deg from vertical (leans toward the centre going up). Long axis along that edge. Inner face pushed 1.2 mm inside; the min overlap along the length is 1.237 mm. x range -8.81 .. -1.27 mm.
- Text: "EEG SENSOR", letters 1.1 mm, centred on the outer face, cut 0.20 mm into the mesh (z 0.35 floor in a 0.55 top), still watertight.
- Module: 5.0 x 8.0 x 2.4 mm, corner r 0.6, z -1.0..1.4, centred on the right edge at y 15.0. Local right edge angle: -13.94 deg from vertical (leans toward the centre going up). x range 5.63 .. 12.16 mm.
- Module overlap: the brief asked 1.2 mm overlap. With a 5.0 mm width, a 1.2 mm overlap leaves the outer face 3.8 mm outside the outline, over the 2.5 mm guard limit. So the inner face is pushed in 2.8 mm: min overlap 1.677 mm, largest outside point 2.437 mm. This is the one number that differs from the brief text; the guard forced it.
- Screws: r 0.85, 0.3 mm proud (top z 1.7), slot 0.3 mm deep (floor z 1.4), slot and positions along the module long axis at -2.2 and +2.2 mm from the module centre. x ranges 8.56..10.30 (a) and 7.50..9.24 (b).
- All five pictures opened: front, side, three-quarter, vs photo, overlay.

## Parts outside the outline (step 3)
- Strip 1.311 mm, module 2.437 mm, screw-b 0.687 mm, screw-a inside the outline. Largest side-part distance: 2.437 mm.
- Not counted in the side-part guard: bail 6.0 mm (it sits above the body apex because total height is 40.0 and body 34.0), ring 2.9 mm (ring in front of the bail, above the apex). Both are as P141 and not changed this turn.
- Picture check: yes, the parts follow the frame now. The strip lies flat along the left sloping edge with readable text, and the smaller module lies flush along the right sloping edge; they no longer stick out as wings.

## What still does not match
- Module sits higher than the photo (photo module centre is near y 10, model at y 15) so it lies on the straight upper edge.
- Module overlap is 1.68 mm (inset 2.8 mm), not the 1.2 mm asked, to keep 2.44 mm outside.
- Frame kinks and small spikes at the widest point (y ~11) are still there from the P141 outline; not touched this turn.
- Body apex still pokes through the bail base ("ears"); no chain; side view emblem edge shows as a bright bar; text pocket stair-stepped.

## Slowest step
Three runs of 30 s each: one syntax error from the report text patch (extra closing brace), then the distance check first counted the bail (6.0 mm above the apex), so I limited it to the side parts. Final run 30 s.
