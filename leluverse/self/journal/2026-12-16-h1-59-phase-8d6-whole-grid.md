---
date: 2026-12-16
title: H1.59 Phase 8D6 — whole-body grid
by: Buffy
commits: local H1.59 Phase 8D6 whole-grid commit
playbooks:
---

The panel/shell seam is removed. One (u,z) domain now covers the whole wrap,
with all 14 back openings, 5 shoulder holes on both skins and 18 front bays
as boundary loops. It maps to the wrapped surface, is thickened once by
1.5 mm, and all boundary loops are stitched.

The solid is watertight, one component, zero boundary edges and zero
nonmanifold edges, 200,420 triangles, volume 398,527.6 mm3. Twenty zero-area
triangles remain, and the 43 beads, rim table and pictures are not done yet.

Why 1d79bc58 failed: the full-height panel was joined to the front shell by a
boolean union at the side seam. That coplanar seam left 9 components and 21
nonmanifold edges.
