---
date: 2026-12-18
title: H1-59 D90 contour-following map and larger clamp margin test
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# D90 — contour-following map + larger clamp margin (kept 0, stop at D85)

Clock start: 2026-12-18T13:19:08Z. Clock stop: 2026-12-18T13:24Z area (script pass 13:19:08Z to 13:19:43Z, 34.0 s). Slowest step: edge detection + contour map + clamp + metrics, 34.0 s.

## What I did
- `docs/missions/h1-59/engine/job_d90.py` loads D85 and maps back-only vertices: outer-edge vertices (within 8 mm of the back outer contour, 10,877 verts) snap in x to the front outer contour at their own z; interior vertices use the row-extent map; z uses the hem bottom profile at the final x (85 mm taper).
- Outside-contour clamp margin raised to 1.75 mm, only for pixels outside the outer contour.

## Numbers (D85 -> D90 candidate)
- Vertex map: full-front vs back outline max 11.5 -> 336.5 mm, mean 0.43 -> 1.21 mm, bottom 33.75 -> 73.5 mm; outside outer px 2,115 -> 11,489.
- After clamp: max 339.0 mm, mean 1.20 mm, bottom 72.0 mm; outside outer px 10,137.
- Full front 54.5 / 14.77 -> 56.0 / 15.03 mm (worse); front half exact 54.5 / 15.07 mm; width 405.0 -> 405.5 mm; zero-area triangles 342; mirror row error 0.125 -> 3.625 mm.
- Top mask change 9080.3 mm2, bbox x -202.9..202.6 mm, y -0.6..110.1 mm.
- KEEP = false: the 8 mm edge band caught too many vertices (10,877), including interior and hole-edge vertices, and snapped them to the outer contour, which broke the outline, width and zero-area rule. Reverted; D85 stays (sha256 c661ad9a...). No D90 STL, loops, beads or pictures saved.

## Decision
D90 cannot beat D85. Stop at D85 as agreed. D85 remains the kept geometry: STL `docs/missions/h1-59/evidence/step8d85/vest-moulded-d85.stl`, sha256 `c661ad9a28d697996ef3bfbfb447f64dec5816fde3037fbb2178592149bab4bc`, full front 54.5 / 14.68 mm, front half 54.5 / 15.07 mm, full-front vs back outline max 11.5 mm mean 0.43 mm, bottom max 33.75 mm, 2,115 px outside outer contour.
