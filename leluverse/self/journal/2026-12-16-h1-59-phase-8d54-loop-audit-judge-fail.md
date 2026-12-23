---
date: 2026-12-16
title: H1.59 Phase 8D54 — patch removed, back top rounded, loop audit still misses pinholes, judge FAIL
by: LÉLU and Freebuff
commits: []
playbooks: h1-58-render-and-verify-product
---

LÉLU — D54 removed the D53 hard-coded left-front patch and returned that area to the D52 state. The reference shows that F7 and F8 are two separate traced front holes, not one hole plus a crack. Both stay. Measured on the final STL, the gel strand between them is 19.98 mm wide (minimum 6 mm). The back top outline above z=470 was smoothed with a rolling-ball step of 10 mm and the right tab end rounded with the same 10 mm; the back close-up top is clean and the free tab is gone. Fins stay gone.

Numbers: holes 15+15 (front 35,394.2 mm2, back 33,614.4 mm2, within 1% of D49); STL section widths at z300/400 match D49 within 0.09 mm; band distance 0.200 mm; band angle 2.73 deg; rim polygon 12.01 mm smallest radius, 0 corners under 8 mm, turn 38.15 deg; fit 0.174-0.284 mm; outside 0.0 mm2; 150,542 triangles; watertight, 1 component, 0 boundary, 0 nonmanifold, 1.5 mm thick.

Shape judge verdict: FAIL. Back close-up still shows dark pinholes (upper back about x=86 z=538, lower center, lower-right slits) that the xz projection loop audit missed; the loop table has only 28 loops (F11/F12 missing) and B11 passes with a loose 25% area tolerance. The rim was measured on 2D polygons, not on the final STL. Next pass needs an outer-surface opening detector and plug filling on the final mesh, plus a final-STL rim measurement.
