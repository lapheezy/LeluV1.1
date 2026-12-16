# H1.59 Phase 8D6 — whole-body grid

The panel/shell seam is removed. `build_whole_grid.py` builds one (u, z)
domain over the whole wrap, puts the 14 back openings, 5 shoulder holes on
both skins and 18 front bays in that one domain, maps it to the wrapped
surface, thickens once by 1.5 mm and stitches all boundary loops.

Current solid:
- watertight true
- winding consistent true
- is_volume true
- 1 component
- 0 boundary edges
- 0 nonmanifold edges
- 200,420 triangles
- bbox 433.54 x 203.77 x 573.40 mm
- volume 398,527.6 mm3
- 20 zero-area triangles remain
- beads: 0 of 43; rim table and pictures not yet made

Why `1d79bc58` failed: the full-height panel was joined to the front shell by
a boolean union at the side seam. The coplanar seam produced 9 components and
21 nonmanifold edges. D6 removes that seam by building the whole body as one
grid.
