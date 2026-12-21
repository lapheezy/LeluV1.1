---
date: 2026-12-20
title: P189 pendant groove/rim in 4x masks, bail fine loops, geometric layer guard (guard failed, no commit)
by: Buffy (Codebuff)
commits: [fc5777a2]
playbooks:
  - h1-59-fast-cad-loop
---
# P189 — groove/rim strokes in 4x PIL masks, real layer guard

P188 evidence committed and pushed: fc5777a2. Pendant only. Vest, Neko, Cosmos branch and old evidence untouched.

## What was done
- Groove/inner band line as 4x L-mode polygon band (LineString(_Gs2).buffer(0.46)) composited as a layer; 1x per-pixel groove drawing removed. (First try with PIL wide line gave stripes; polygon band is clean.)
- Frame and glass layer masks (front) drawn from smooth 0.02 mm splines _Ts2/_Gs2 instead of mesh triangles; black fringe fixed with 12 colour dilation passes.
- Bail outer and bore drawn from smooth splines _Bs2/_Bh2; mask pixels measure outer 4.650 mm, bore 3.038 x 3.025 mm.
- Layer deviation guard now geometric: visible 4x boundary pixels (occlusion in reverse painter order) to nearest projected outline segment. 73 layers, max 3.041 px4 worst part-screw-b, total over 0.5 px4 94565, 1/73 zero. PASS False.

## What still fails
- Most layers (screws, chains, ring, emblem) still use faceted triangle boundaries; 0.5 px4 is below the natural ~1-2 px4 raster boundary width. Need smooth spline boundaries for all visible parts or a realistic limit (~2 px4).
- L stamp circle zigzag remains (emblem circle mesh). Copper strip ripple, bail shoulder shading facets.

## Next
Keep this method; give screws, ring, emblem circle and chain links smooth 0.02 mm spline boundaries too, then re-measure with the same geometric guard.
