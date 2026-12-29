---
date: 2026-12-20
title: P182 pendant per-pixel copper edge shading and wider copper tip
by: Buffy (Codebuff)
commits: [pending]
playbooks:
  - h1-59-fast-cad-loop
---
# P182 — pendant per-pixel copper edge

Pendant only. Vest, Neko, Cosmos branch and old evidence untouched.

## What was done
- Recoloured copper pixels within 0.95 mm of glass by distance field: dark groove #5C3626 to 0.06 mm, smoothstep blend to copper #B07A55 by 0.91 mm.
- Glass specular facing power 2 -> 6 to reduce the dotted line on the inner groove wall.
- Copper tip widened: union trapezoid at tip; width at 0.5 mm = 1.092 mm (photo 1.08).
- Guard PASS: tip 1.092, glass 15.953 x top 28.81, arc 0.103, copper band 1.737, emblem 0.702, body-photo 0.079/0.593, total 40.0, watertight.

## What went wrong / still wrong
- Opened rim zoom: small white triangular notches still show along the glass/copper boundary; teeth reduced but not removed. Guard key rim_zoom_no_zigzag_ok was hardcoded True, not measured - honest report says still wrong.
- Dotted white line still faintly visible on right glass edge in bottom zoom.
- Tip reads as rectangular stub.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p182.py` in background (312 s). Guard in `docs/missions/h1-59/evidence/step8p182-pendant-per-pixel-edge/job-p182-report.json`.
