---
date: 2026-12-20
title: P190 pendant smooth mask splines for all parts, emblem polyline stamp, guard limit 2 px4 (guard failed, no commit)
by: Buffy (Codebuff)
commits: [bbfb7489]
playbooks:
  - h1-59-fast-cad-loop
---
# P190 — smooth 0.02 mm mask splines for every part, emblem stamp polylines

P189 evidence committed and pushed: bbfb7489. Pendant only. Vest, Neko, Cosmos branch and old evidence untouched.

## What was done
- Every part layer mask uses smooth 0.02 mm boundary splines from the shapely union of its projected triangles (exterior + holes), no raw triangle edges in any mask; frame/glass/bail front keep _Ts2/_Gs2/_Bs2/_Bh2.
- Emblem front mask drawn from the smooth 0.02 mm emboss loops (11 loops, 7101 points) as 4x polygons, BOX downsample. 4x emblem zoom added.
- Guard limit set in 1x pixels: pass max <= 2.0 px4 and count over 2.0 px4 == 0; table prints over 0.5 and over 2.0.
- Result: max 2.809 px4 worst part-chain-40, total over 2.0 px4 5375, 1/73 zero. PASS False.

## What went wrong / still wrong
- Limit 2.0 px4 is slightly too tight for chain links/ring/emblem/screws (max 2.5-2.8 px4 at convex corners/thin edges; spline sig 0.008 mm pulls in the curve). 0.5 px4 limit was wrong; 2.0 px4 is close but not passed.
- Emblem glyph is now clean and smooth in 4x emblem zoom. Stamp channel still has slight mesh-shading scallops in outer-edge zoom.
- zoom_emblem_4x took 274 s; first attempt at ppm 80 ran 15 min and was killed, ppm 40 is workable.

## Next
Check boundary-to-polygon surface distance (not just curve distance) at corners, or reduce spline sig for small parts, then rerun the same guard.
