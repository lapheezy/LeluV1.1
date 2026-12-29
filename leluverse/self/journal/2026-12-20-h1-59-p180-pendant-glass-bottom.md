---
date: 2026-12-20
title: P180 pendant round glass bottom, warm copper #B07A55, smooth groove rim
by: Buffy (Codebuff)
commits: [pending]
playbooks:
  - h1-59-fast-cad-loop
---
# P180 — pendant glass bottom arc, warm copper, smooth groove rim

Pendant only. Vest, Neko, Cosmos branch and old evidence untouched.

## What was done
- Measured photo glass bottom: arc radius 0.9 mm, lowest glass 1.87 mm above copper tip.
- Rounded the glass bottom tip with a round fillet radius 0.45 mm (model lowest glass 1.899, deviation from photo contour 0.036 mm). Width 15.953 kept, top 28.903.
- Copper warmed from #8B5A3C to #B07A55; recess #5C3626 and patina #6B4A32 stay darker. Photo copper median #946237, p75 #AB734C.
- Groove rim: removed the vertex-based dark band that made sawtooth; drew one smooth antialiased closed curve 0.5 mm wide from a distance field around the glass, colour #5C3626, depth 0.3 mm kept.
- Guard PASS: band rows ok, glass 15.953 x top 28.903, bottom arc dev 0.036, emblem ratio 0.702, body-photo mean 0.079 max 0.593, total 40.0, copper all sides, watertight, 0 non-manifold.

## What went wrong
- First arc cut (circle R 1.6 then 1.9 intersect) produced a 0.75 mm step at the join and crashed on a section below the arc; fixed by using a round fillet on the outline and keeping band rows on the photo glass.
- Inserted guard lines lost indentation in patch, and pkill matched its own command line; both fixed.
- Job takes 244 s with fine dome mesh; first run timed out at 4 min tool limit, ran in background.

## What still does not match
- Copper bevel edge still shows small mesh teeth beside the smooth groove line.
- Fillet small (0.45 mm); photo bottom slightly rounder; copper tip is a sharp V.
- Copper still more orange than photo rose-brass; painted shading only.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p180.py` in background (244 s). Guard in `docs/missions/h1-59/evidence/step8p180-pendant-glass-bottom/job-p180-report.json`.
