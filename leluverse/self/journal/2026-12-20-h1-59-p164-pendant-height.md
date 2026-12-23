---
date: 2026-12-20
title: P164 pendant bail U top at 40.0 with 31-link strands
by: Buffy (Codebuff)
commits: [032e09f6]
playbooks:
  - h1-59-fast-cad-loop
---
# P164 — U top 40.0, chain strands 31 links

Pendant only; vest files untouched. Body outline, glass, emblem, strip, module, depth, frame unchanged.

## What was done
- Bail: P163 U tab, top at y 40.0, width 5.0, thickness 2.2, outer radius 2.2, base fillet 0.6; bore 2.6 x 6.2, y 33.0..39.2.
- Ring: one torus wire 1.0 OD 3.6, centre (0, 34.8, 1.9), bottom y 33.0, 0.3 mm clear of bail face.
- Chain: link 1 at (0, 37.6, 1.9) hooks the ring; 31 links per strand, pitch 2.0; strand rise 62.38 mm; 63 links total; chain top y 102.38.
- Guard pass: 40.0 (+-0.1), depth 9.5, mean 0.097 max 0.593, bore open, ring/bail 0, rise 62.38 >= 60, 73 watertight. Commit and push. P163 evidence committed first (`22038903`).

## What went wrong
- Nothing broke in the run; one 119 s run. Report on time.

## What still does not match
- Tabs lower than photo; strip lettering rough; fine frame wall bands in side view.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p164.py`.
