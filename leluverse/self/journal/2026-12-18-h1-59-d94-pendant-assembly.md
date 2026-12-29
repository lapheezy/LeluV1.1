---
date: 2026-12-18
title: H1-59 D94 pendant declared assembly and upright renderer
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# D94 — pendant declared assembly of 7 closed bodies

Clock start 2026-12-18T18:17:22Z. Clock stop 2026-12-18T18:20Z. Slowest step: the first render check, which showed the copper bezel blue because OpenCV expects BGR, and the pads drawn on the front because the painter sort was per body instead of global. I fixed both in the same turn.

## What was done
- Replaced the failed D93 boolean union with a declared assembly of 7 separate closed bodies: body, bezel, bail ring, 4 pads.
- Body: closed teardrop extrusion minus front display recess. Bezel: closed ring, 1.6 mm wide, overlaps body 0.3 mm. Bail: closed strap ring with 1.8 mm bore, overlaps body 0.8 mm. Pads: 4 closed cylinders, 3.0 mm dia, 7.5 mm spacing, proud 0.6 mm, overlap 0.6 mm.
- Saved STL has 7 components, all watertight, 0 boundary, 0 non-manifold, 0 zero-area. Bbox 25.0 x 45.2 x 11.3 mm. Bezel gap 0.0, pad gap 0.0, bail bore ray clear.
- Renderer fixed: front/back along Z, side along X, global depth sort, BGR copper colour. Pictures opened: upright teardrop, copper bezel brown-orange, light grey body, dark grey pads on back, side view, front beside reference at same height.

## Files
- `docs/missions/h1-59/engine/job_d94.py`
- `docs/missions/h1-59/evidence/step8d94-pendant/README-PENDANT-D94.md`
- `docs/missions/h1-59/evidence/step8d94-pendant/pendant-copper-bezel-d94.stl`
- `docs/missions/h1-59/evidence/step8d94-pendant/job-d94-report.json`
- `docs/missions/h1-59/evidence/step8d94-pendant/D94-pendant-front.png`, `D94-pendant-back.png`, `D94-pendant-side.png`, `D94-pendant-front-vs-reference.png`
