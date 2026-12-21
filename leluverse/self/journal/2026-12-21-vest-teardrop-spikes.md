---
date: 2026-12-21
title: VEST V147 teardrop drops and no spikes — guard PASS
by: Buffy (Codebuff)
commits: [pending]
playbooks:
  - h1-59-fast-cad-loop
---
# V147 — teardrop again, no spikes

Vest only, started from V146 (165e4d9c). V147 rebuilt all 10 drops as teardrops: round bulb at the tip (circle radius B/2 from tip), neck at cleaned mask narrowest width, then root; profile uses a quintic blend so curvature is smooth at the neck. Root/narrow/bulb/length now match mask: narrow change max 0.02 mm, bulb 0.0 mm, root max 0.49 mm, length 0.06 mm. Least radius 6/3 mm is weighted in the hem/root zone only, so necks and bulbs keep their shape. Thin spikes: 8 found before (at x ±239.0, ±186.3, ±178.5, ±152.0 mm near y 80.4..82.8), 0 after; local cosine-weighted smoothing removes remaining spikes without touching other areas. Checks: dir 4.56 deg, root corner 3.88 deg, jump 0.2862 1/mm, gap clean 0.274 mm, size 495.0/466.0/548.26, 38 openings, 19 pairs, symmetry 0.05, thickness step 0.0, 52 watertight, 0 non-manifold. Job 92.9 s, slowest bodies_guard 29.6 s. Report: docs/missions/h1-58/evidence/step8v147-vest-teardrop-spikes/README-VEST-V147.md. Redo with docs/missions/h1-58/engine/job_v147.py.
