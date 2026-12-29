# H1.59 Phase 8C — six rings on the wrapped gel surface

The six rings were floating on the old `Y = 0` plane. This piece puts each one
on the step 8a wrapped gel surface, follows the local gel curve, and measures
the gap from the ring to the gel. The rings stay six separate closed solids in
their own file. They are never merged into the gel.

## Placement

For each ring, the script finds the outer gel surface at the old shoulder or
side position, takes the surface normal there, and turns the torus so its plane
is tangent to the gel. It then moves the ring along the normal until the
closest ring vertex is just outside the gel. The gap is the signed minimum
distance from the ring vertices to the gel surface: positive means outside.

| ring | contact point on gel (mm) | ring centre (mm) | gap to gel (mm) |
| --- | --- | --- | --- |
| shoulder-left-front | (-100.000, -72.277, 520.000) | (-101.243, -74.613, 519.929) | **0.0020** |
| shoulder-left-rear | (-140.000, -53.727, 520.000) | (-141.643, -56.816, 519.907) | **0.0332** |
| shoulder-right-front | (140.000, 68.501, 480.000) | (141.099, 70.568, 480.062) | **0.0020** |
| shoulder-right-rear | (140.000, 68.683, 500.000) | (140.977, 70.521, 500.055) | **0.0020** |
| side-loop-left | (-194.839, 0.000, 282.102) | (-196.394, 0.000, 283.014) | **0.0020** |
| side-loop-right | (201.771, 0.000, 305.101) | (204.771, 0.000, 304.694) | **0.0020** |

Maximum gap: **0.0332 mm**. Every ring is outside the gel and meets it within
0.034 mm. The old centres were at `Y = 0`; the new centres are on the front or
back skin, or on the side skin.

The four shoulder rings sit on the upper shoulder/chest area at z 480–520 mm.
The two side loops sit on the left and right side skin at z 282–305 mm. The
names are kept from the old hardware list; the contact points above are the
actual positions.

## Ring file

`evidence/step8c/vest-hardware-wrapped.stl`

- 6 separate closed torus solids
- 12,288 faces total (2,048 per ring)
- watertight true
- 6 components
- not merged into the gel

## Pictures (opened and described)

- `evidence/step8c/step8c-rings-front.png` (957 x 1236 at 0.5 mm/px): front
  view. Two orange shoulder rings sit on the upper left shoulder; the two side
  loops show as orange arcs at the left and right side edges. The gel is grey.
- `evidence/step8c/step8c-rings-3q.png` (868 x 1280): front three-quarter view.
  The left shoulder rings and both side loops are visible against the gel.
- `evidence/step8c/step8c-rings-3q-rear.png` (868 x 1280): rear three-quarter
  view. The two right shoulder rings on the back skin are visible at the upper
  left of the image, plus the side loop. Together the three views show all six
  rings in contact with the gel.

## Files

- `docs/missions/h1-58/models/place_rings_on_gel.py`
- `docs/missions/h1-59/evidence/step8c/step8c-ring-contact.json`
- `docs/missions/h1-59/evidence/step8c/vest-hardware-wrapped.stl`
- `docs/missions/h1-59/evidence/step8c/step8c-rings-front.png`
- `docs/missions/h1-59/evidence/step8c/step8c-rings-3q.png`
- `docs/missions/h1-59/evidence/step8c/step8c-rings-3q-rear.png`
