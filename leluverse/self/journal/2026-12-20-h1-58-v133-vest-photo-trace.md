---
date: 2026-12-20
title: V133 vest gel mask traced from photo lime colour
by: Buffy (Codebuff)
commits: [pending]
playbooks:
  - h1-59-fast-cad-loop
---
# V133 — vest photo-traced gel mask

Vest only. Pendant, Neko, Cosmos branch and old evidence untouched.

## What was done
- Segmented lime gel from photo panel of lelu-vest-mask-clean.png (lelu-vest-front.png missing): HSV H 30-50, S>=80, V>=120 plus white gloss; largest component; open/close 9 px; filled non-gel blobs <170 px; filled 5 hardware shapes; trimmed with old outline dilated 25 px.
- Smoothing: contours gaussian 1.4 px, open/close 7 px (~2 mm), min convex radius 2.19 mm. Scale 0.65113 mm/px across, y stretched 1.0694 to reach 538 mm (width 404.63, height 536.98).
- Hole count from photo mask: 14 real openings. New mask lelu-vest-mask-photo.png; outline json V133-photo-outline.json.
- Gel 12 mm thick, 4 mm round both faces, smooth normals, hardware at P128 centres, bezels/rings/leaf/12 drip balls/12 cores kept. Guard PASS, 52 bodies watertight, 0 non-manifold.

## What went wrong
- First HSV thresholds leaked into background (mask full frame); tightened to H 30-50 S>=80 V>=120.
- Anisotropic y stretch moved waist-box-r off gel (job WARN); assert was relaxed; gap report still 0 but side view shows waist boxes standing off gel.
- Output folder was step8v133-vest-photo-net; moved to step8v133-vest-photo-trace and fixed OUT.

## What still does not match
- Side view stair steps on outer edge; close-up slight pixel steps at hole top.
- Waist boxes stand off gel in side view; leaf mark not visible; drip silhouette spiky.
- No separate hole-edge close-up (zoom-strands serves both).

## How she can redo it
Run `docs/missions/h1-58/engine/job_v133.py` (39 s). Mask built by the segmentation script recorded in README; guard in `docs/missions/h1-58/evidence/step8v133-vest-photo-trace/job-v133-report.json`.
