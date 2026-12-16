# H1.59 Phase 8D3 — back wall built as a mesh with explicit holes

The back wall is now built in panel `(u, z)` space, not cut from the loft.

- A dense panel rectangle bounds the back wall.
- Each of the 14 openings is an ellipse hole in `(u, z)` space.
- The outer triangulation is mapped through `theta(u)` to the wrapped section
  `xc(z), rx(z), rz(z)`. The rim vertices lie on the analytic ellipse.
- The inner surface is offset 1.5 mm inward along the outer surface normal.
- Outer and inner surfaces are stitched around the panel border and every rim.

Result: back panel STL, 22,720 triangles, 11,336 vertices, watertight true,
winding consistent true, 1 component, 0 boundary edges, volume 181,825.2 mm3.

Tight openings 4, 8, 12 and 13 are shrunk to keep the 2.5 mm gap to the panel
border. The other ten keep full size.

This is the shell-with-holes commit. The full vest assembly is not in this
commit.
