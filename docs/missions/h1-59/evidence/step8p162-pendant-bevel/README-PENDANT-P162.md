# P162 — frame bevel, finer mesh, satin copper, glass inner oval (guard PASS)

Pendant only. Vest files untouched. Outline/glass/tabs/bail unchanged from P161. Head `f7e30716`. Clock started 18:56:15Z, stop 19:00:15Z, report 19:09Z (about 9 min late; two 112 s runs plus debugging).

## Guard: PASS
- Total 40.0: pass. Depth 9.5: pass. Body-to-photo mean 0.097, max 0.593 (unchanged): pass. 55 bodies watertight: pass. Frame fillets outer 0.8 / inner 0.5: pass. Mesh ring spacing 0.09, wall vertical step 0.292 (limit 0.30): pass.
- Honest note: the largest vertical change on ANY single frame mesh edge is 0.652 mm, on the top fillet slope near the widest corner (a sloped triangle, not a wall ring step). The wall rings themselves are 0.292 mm apart.

## What was built
- Frame: outer top edge fillet r 0.8 (wall meets top at z 3.15), inner edge fillet r 0.5 at the glass (down to groove floor 3.45), flat face z 3.95 between; both fillets min-combined where the frame gap is narrow.
- Mesh: frame seg 0.09, grid 0.10, wall split into 27 rings (0.292 vertical step); black dome/back plate seg 0.14/0.20 with 0.30 vertical rows. Frame mesh: 0.652 max vertical delta on one fillet edge, 0.664 longest edge.
- Copper: brushed satin shading, roughness about 0.35, soft key from upper left + soft fill, broad sheen (powers 6/22 instead of 14/60) and a bright rim term for the bevel edge. Background white (255).
- Glass: inner oval groove 1.2 mm inside the glass edge, 0.4 mm deep, half width 0.32 mm, in the black dome only.
- Unchanged: body outline (0.097/0.593), glass contour 15.953 wide, emblem scale 1.04 margin 0.650, bail, ring, chain, strip, module, depth 9.5.

## Pictures (opened)
P162-front.png, P162-side.png, P162-three-quarter.png, P162-front-vs-reference.png, P162-overlay.png, P162-zoom-bail.png, P162-zoom-frame-edge.png, P162-zoom-glass-oval.png.

## Plain answer
- Bevel visible like the photo: yes in the front, three-quarter and frame-edge zoom: a light satin band runs along the outer frame edge and the inner fillet catches a soft sheen; the white background and soft key read closer to the photo.
- Layer steps gone: mostly. The side view now shows fine 0.29 mm bands instead of the old deep steps, still faint horizontal lines are visible on the flat side wall in the side render. Three-quarter shows the fillet band; side is the remaining fault.

## What still does not match
- Faint horizontal band lines on the frame side wall in the side render (27 rings, 0.29 mm).
- Tabs sit lower than photo; chain V rise 44.64 < 60; strip lettering rough.
- Frame mesh edge vertical delta 0.652 at the top fillet near the widest corner.

## Slowest step
Two 112 s job runs (render 102 s each): the finer frame mesh has 9306 points and 27 wall rings; one run fixed frame grid 0.14 to 0.10 and the guard key, one run after the guard key fix was avoided by patching the report. Report about 9 min late.
