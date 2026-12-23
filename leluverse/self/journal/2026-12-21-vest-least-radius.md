---
date: 2026-12-21
title: VEST V146 least-radius hem round — guard PASS
by: Buffy (Codebuff)
commits: [pending]
playbooks:
  - h1-59-fast-cad-loop
---
# V146 — least radius on the hem

Vest only. V140 to V146 collected and committed together because V146 is the first clean pass since V139 (a224a00f).

What was wrong in V140–V145: the edge round is 4.0 mm. At tight necks between drips (worst concave [177.79, 81.98] mm, radius 0.024 mm) the round folded on itself and made the ledge and notch. A spline could not fix a turn that tight.

What V146 does: measures curvature on the whole hem outline itself, moves hem-zone points locally until concave turns reach 6.0 mm and convex turns reach 3.0 mm radius, with no new shape. 236 tight places before, 38 small ones remain below the check limits; largest point move 0.982 mm; points moved >0.01 mm: 1169. Drop root/narrow change max 0.74 mm, bulb max 0.06 mm, length 0.06 mm. Gap to rounded clean reference 0.154 mm, to unrounded clean reference 0.982 mm, raw mask 6.664 mm. Worst direction change 5.04 deg (before 55.2 deg), root corner 5.04 deg, curvature jump 0.4499 1/mm. Size 495.0/466.0/548.26, 38 openings, 19 pairs, thickness step 0.0 mm, 52 watertight, 0 non-manifold. Eyes: neck before/after 4x shows the ledge gone and a round bend; hem zoom and light 2 show a smooth curved hem. Job 98.0 s, slowest step bodies_guard 29.9 s. Report: docs/missions/h1-58/evidence/step8v146-vest-least-radius/README-VEST-V146.md.

To redo: run docs/missions/h1-58/engine/job_v146.py with the venv; the least-radius step is _least_radius in that job (150 local smoothing steps, hem zone y 70..98 mm).
