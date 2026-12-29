---
date: 2026-12-16
title: H1.59 Phase 8D26 — triangle counts prove the cover map missed material
by: Buffy
commits: local H1.59 Phase 8D26 WIP
playbooks:
---

I counted shell triangles in the gap box u 398-614, z 273-498 and in a
control box u 100-200, z 200-300. The gap holds 21,264 triangle centroids
versus 6,425 in the control. The largest single triangle covers 1,534.70 mm2
in (u,z), and no centroid falls outside 0..980, 0..568.

That means the gap is not an open shell. The cover map missed material
because the first raster used a linear theta-to-u map and cell corner tests.
I rebuilt C and R with the exact arc-length map and cell-centre point tests.
Coverage inside the gap box is 48.6 percent. Rerunning the extraction gives
39 loops, and the missing list drops from 10 to 8.
