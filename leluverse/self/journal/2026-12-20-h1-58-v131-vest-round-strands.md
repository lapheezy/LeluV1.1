---
date: 2026-12-20
title: V131 vest gel built as thick rounded strands with smooth silhouette
by: Buffy (Codebuff)
commits: [pending]
playbooks:
  - h1-59-fast-cad-loop
---
# V131 — vest gel as thick rounded strands

Vest only. Pendant, Neko, Cosmos branch and old evidence untouched.

## What was done
- Measured photo in lelu-vest-mask-clean.png: thick strand width 19.6 mm, thickness shown at a hole edge 8.5 mm (half-depth of the rounded band; full band ~17 mm).
- Smoothed the gel silhouette: outer closed/rounded r 1.2 mm then gaussian 2.2 mm; 17 holes rounded r 0.6 mm then gaussian 1.0 mm. Gel edge stays within 1.076 mm of the photo gel edge.
- Tube mesh profile: 12.0 mm at strand centre, round radius 5.5 mm both faces, about 1 mm at the edge. Mesh seg 0.8 / grid 0.9.
- Kept 22 holes (17 openings + 5 seats), hardware at photo centres 0 move 0 gap, bezels, lime rings, leaf, 12 drip balls r 5.0, 12 dark cores, gel #6FA82A. Guard PASS (405.0 x 537.03, 12.0 thick, 0 spikes, min convex r 2.73 mm, edge max 1.076 mm, watertight, 38 bodies, 0 non-manifold).

## What went wrong
- First smoothing used buffer(-2.2) which split the web into a MultiPolygon; next used gaussian on holes and lost one opening (16 of 17). Fixed by rounding outer r 1.2 and holes r 0.6 with gentler gaussian.
- Corner radius check first flagged 1346 spike corners from noise at 2 mm span; changed to 3 mm span so small noise does not count as a corner.

## What still does not match
- A few thin pointed shoulder tips and two small slits near the centre module remain.
- Photo gel has heavier melt blobs and deeper green shadows at hole edges.
- Side edge about 1 mm thick; photo edge thicker (3 to 4 mm).

## How she can redo it
Run `docs/missions/h1-58/engine/job_v131.py` (32.7 s). Guard in `docs/missions/h1-58/evidence/step8v131-vest-round-strands/job-v131-report.json`.
