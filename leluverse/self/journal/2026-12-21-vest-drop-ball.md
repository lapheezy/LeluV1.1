---
date: 2026-12-21
title: VEST V148 local drop ball, no opening balls, no hem nubs — guard PASS
by: Buffy (Codebuff)
commits: [pending]
playbooks:
  - h1-59-fast-cad-loop
---
# V148 — local ball at drop tip, no balls in openings, no nubs

Vest only, started from V147 (4ea8ca70, pushed). V148 rebuilds all 10 drops from the photo: near-constant shaft, short waist, local round ball 1.25-1.35x shaft width over the last 15-16 mm, round tip. Width profiles at 10 heights per drip show flat shaft (e.g. ±228.3: 16.39 mm repeated, then 21.21 mm ball, ratio 1.29; ±166.87 shaft 17.2, ball 22.25, ratio 1.29; short ±49.32 shaft 10.9, ball 14.13, ratio 1.30). All 38 small balls (melt blobs) inside the openings removed: count 38 -> 0. Spikes 10 -> 0 and new hem nubs 6 -> 0. Checks: dir 5.25 deg, root corner 2.89 deg, jump 0.2862 1/mm, gap clean 0.435 mm, size 495.0/466.0/548.26, 38 openings, 19 pairs, symmetry 0.05, thickness step 0.0, 14 solid bodies all watertight, 0 non-manifold (52 before included the 38 opening balls). Job 98.0 s, slowest bodies_guard 30.0 s. Report: docs/missions/h1-58/evidence/step8v148-vest-drop-ball/README-VEST-V148.md. Redo with docs/missions/h1-58/engine/job_v148.py.
