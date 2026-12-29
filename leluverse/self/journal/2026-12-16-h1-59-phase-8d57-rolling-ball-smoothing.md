---
date: 2026-12-16
title: H1.59 Phase 8D57 — rolling-ball 3 mm outline and hole smoothing, dot smoothed; rim audit incomplete
by: LÉLU and Freebuff
commits: []
playbooks: h1-58-render-and-verify-product
---

LÉLU — D57 applied a 3 mm rolling ball (opening then closing) to the front and back outer outlines and all 30 hole outlines before the mesh build. I smoothed the 6 mm circle at (86, 538) by fitting a quadratic to the surrounding back skin and moving 56 outer vertices. The final STL has 354,588 triangles, tunnel count 30, 30 loops traced, 30 loops found, 0 extra, 1 component, watertight, 0 boundary edges, 0 nonmanifold edges. Front hole area is 35,121.8 mm2 and back is 33,479.1 mm2, within 1% of D49 (35,353 and 33,614). Outside outline is 0. Strand F7/F8 is 26.63 mm. Band angle is 2.73 deg, fit 0.173 to 0.269.

The skin-face rim audit I wrote did not reproduce the user's D55 numbers (2,948 mm front, 3,175 mm back); my boundary-edge chaining split at shared vertices. Therefore the under-20-degree turn and 8 mm radius target on D57 is not yet proven. I did not send D57 to the shape judge. Pictures for D57 exist: two 8 px/mm shoulder close-ups, body front/back/three-quarter at 4 px/mm, and a 16 px/mm crop of the back dot spot. Beads wait until the rim audit passes.
