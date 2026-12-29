---
date: 2026-12-21
title: P200 pendant exact straight emblem, photo-measured lug, folded strap bail with visible fold and opening
by: Buffy (Codebuff)
commits: [pending]
playbooks:
  - h1-59-fast-cad-loop
---
# P200 — exact emblem, small lug, folded bail

Started from P199 (2968514b). Pendant only. Vest V148, Neko and Cosmos untouched.

## What was done
- Emblem rebuilt as exact geometry, not a trace: three separate flat-capped straight strips for the triangle (apex y 22.65, base y 10.30 half 5.50), one straight vertical rectangle x=0, one true circle annulus centre y 13.80 r 3.65, uniform 0.50 mm line. Numeric checks: side dev 0.0291 mm, vertical dev 0.0 mm, circle roundness 0.0 mm, base tilt 0.0 deg. Overlay image P200-emblem-overlay.png draws the render lines in 1 px red on the photo; max gaps 60.92 px left side, 47.74 px right side, 54.13 px base, 0.0 px vertical, 39.76 px circle (photo lines are curved/bulged; exact straight geometry is per the brief).
- Lug: photo-measured 1.75 x 4.85 mm, outer x 10.95, proud 0.395 mm (frame under lug z 3.65), pins 0.26 mm diameter with bright rims, overlaps bezel edge x 9.52 with no gap and no backing plate. Photo vs render max diff 0.08 mm.
- Bail: folded strap loop, width 2.32, depth 2.10, wall 0.62, top 38.80, bottom 33.50, rotated 20 deg so the fold, front strap face and dark right opening show; top crown rounded across X by subdividing the extrusion and warping the top; chain end links placed sideways through the opening; dark slot artifact removed. Silhouette photo vs render max dev 0.103 mm (limit 0.15).
- 70 bodies, all watertight, 0 non-manifold edges, 0 zero-area slivers, glass near black luminance 22.3.

## Gotchas
- Closed LineString buffer with mitre join spikes the apex past the endpoint; use separate flat-capped segment strips.
- Extrusion has vertices only at the width ends, so a top crown warp needs one trimesh.remesh.subdivide first.
- The photo emblem outline is actually a bulged/bell shape with extra inner diagonals; the brief demanded exact straight sides, so overlay gaps are reported honestly instead of tracing.

## Result
- Job P200 pass True. Clock 122.7 s; slowest step front_1x 61.6 s. Total session work exceeded the 5-minute visible clock because of several failed runs and measurement passes; the job run itself is 122.7 s.
- Evidence: docs/missions/h1-59/evidence/step8p200-pendant-emblem-straight/README-PENDANT-P200.md.
