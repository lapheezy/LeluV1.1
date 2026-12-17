---
date: 2026-12-16
title: H1.59 Phase 8D3 — back wall as a mesh with explicit holes
by: Buffy
commits: local H1.59 Phase 8D3 back-panel commit
playbooks:
---

I built the back wall as a mesh in panel (u,z) space instead of cutting the
loft with a boolean.

The panel is one triangulated rectangle with 14 ellipse holes. Every vertex is
mapped through theta(u) to the wrapped section xc(z), rx(z), rz(z), so the rim
vertices lie on the analytic ellipse. The inner surface is offset 1.5 mm inward
along the outer normal. Outer and inner surfaces are stitched around the panel
border and every rim.

The panel STL is watertight, winding consistent, one component, zero boundary
edges: 22,720 triangles, 11,336 vertices, volume 181,825.2 mm3. Openings 4, 8,
12 and 13 are shrunk to keep the 2.5 mm gap to the panel border.

Not yet done: full vest assembly with front bays, shoulder holes, beads and
rings, and the teeth detector on the assembled solid.
