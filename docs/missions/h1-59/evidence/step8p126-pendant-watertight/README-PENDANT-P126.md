# P126 — P125 pendant body made watertight (guard PASS)

Clock start 2026-12-20T15:24:24Z. Branch `mission/vest-pendant-looks` from `0b179469`. Pendant only; no vest files touched; Neko, Cosmos branch and old evidence untouched.

## Guard: PASS
- Height 40.0 mm, width 25.0 mm, depth 9.5 mm, frame 1.6 mm.
- Five bodies, each: 0 open edges, 0 non-manifold edges, 0 zero-area faces, 1 shell.
  - part-frame 18,408 faces, part-black-inset 37,656, part-back-plate 23,920, part-bail 5,024, part-jumper-ring 2,048.
- Pictures rendered and opened (front, side, three-quarter, front beside reference).

## Fixes from P125
- Triangle filter: centroid must be at least 0.03 mm inside the polygon and edge midpoints inside with 0.02 mm tolerance. This stops the sliver triangles along inner loops that doubled the walls.
- Dome polygon: eroded with a 0.06 mm offset pair so the tip no longer pinches to a point.
- Cleanup: merge vertices, keep the largest shell (drop debris), re-export; then count open, non-manifold and zero-area faces on the reloaded STL.
- Outline curve: the lower taper exponent changed from 1.55 to 0.84 so the r 2.2 tip circle blends smoothly into the sides instead of forming a small ball on a neck.

## Five checks against docs/missions/h1-58/reference/lelu-pendant-front.png (from the opened pictures)
1. Teardrop outline: matches as a smooth 40 x 25 teardrop with a round top and rounded point at the bottom; does not match because the photo body is more diamond-shouldered (widest above mid-height, straighter sides) and the render is fuller near the bottom.
2. Frame width: matches at a constant 1.6 mm copper band all round with rounded outer edge; does not match because the photo frame is flat-faced with a crisp inner step and a bright polished edge, not a round tube look.
3. Crown of the black inset: present as a gentle dome (+1.2 mm) with a dark gap groove; does not match because the render has no visible sharp specular streak on the black glass (the glossy highlight is too weak in these views) and the groove is barely visible.
4. Bail shape: does NOT match. The bail loop (8.5 x 3 mm, bore 1.8 mm) is buried inside the top of the frame solid, so it cannot be seen in the render. In the photo the bail is a flat strap rising above the body, with the jumper ring hanging in open air between bail and frame.
5. Jumper ring: does NOT match for the same reason: the 1.8 mm wire ring sits inside the frame top (z +-0.9, y 32.7..37.7) and is hidden. Photo shows it clearly below the bail and above the body top.

## What still does not match
- Bail and jumper ring are hidden inside the frame; they must sit above the body top with the ring in open air.
- Black inset highlight too weak; frame reads as rounded tube rather than flat-faced bezel.
- Side pad, right module and emblem are not built (body only).

## Slowest step
Mesh build of the five bodies plus four renders, 23 s per run; four runs for the filter, pinch, debris cleanup and outline blend. The report came in about 4.5 minutes after the clock start.
