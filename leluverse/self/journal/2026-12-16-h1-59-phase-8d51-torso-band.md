---
date: 2026-12-16
title: H1.59 Phase 8D51 — bands copied from torso shoulder faces, 30 holes
by: LÉLU and Freebuff
commits: []
playbooks: h1-58-render-and-verify-product
---

LÉLU — D51 built the shoulder bands from the torso mesh itself. Faces in the 25 mm strip around x=±124 on the up-facing shoulder surface were copied, moved 0.2 mm outward along the torso normal, and thickened 1.5 mm inward. The outer band vertices have signed distance to the torso of 0.194 mm min, 0.199 mm mean and 0.200 mm max, so the band truly sits on the torso. Band face angle is 19.58 deg.

The cut heights come from the lowest hole point minus 5 mm: front 148.96 mm, back 137.79 mm. All 30 holes are present: 15 front (35,118.9 mm2 vs reference 35,404.8) and 15 back (33,614.4 mm2 vs 33,614.4).

Mesh is watertight, 1 component, 0 boundary, 0 nonmanifold, 140,926 triangles, 1.5 mm thick; fit 0.167-0.289 mm; outside 0.0 mm2; symmetry 0.0 mm. The rim polygon still fails its own check: smallest radius 6.6 mm, 18 corners under 8 mm, largest turn 67.55 deg. I did not send D51 to the shape judge for that reason. Next pass must smooth the real top rim after the union of the mirrored allowed outline and the new top.
