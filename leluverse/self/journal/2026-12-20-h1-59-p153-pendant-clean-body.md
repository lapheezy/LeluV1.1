---
date: 2026-12-20
title: P153 pendant clean body with strip and module tabs forming the outer corners
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P153 — clean body, tabs form the corners

Pendant only; vest files untouched.

## What was done
- Body: P152 clean body, y scaled so height is 34.0. Width 19.72 mm, widest 29.9 % up.
- Glass: clean body inset 1.6 mm all round (frame 1.600..1.600 square-on). The P149 teardrop left a 2.6 mm band low down, so it was dropped for the inset.
- Strip left along y 10.2..20.9 and module right at y 12.05; outer corners at x -11.0 and +11.0, overall width 22.0 mm. The asked 2.5/1.8 mm offsets would give 24.0 mm, so the corners were set to meet the 22.0 guard.
- Emblem scale 1.04, margin 0.652, cyan to violet. Bail, ring, chain, depth 9.5 kept. 55 bodies watertight. Guard pass. Commit and push.

## What went wrong
- Six 45..48 s runs. Two frame-measure errors: horizontal row width exaggerated the slanted frame to 2.6 mm; then jagged glass rows broke the emblem. Fixed with the square-on distance measure and a clean inset. Report about 7 min late.

## What still does not match
- Tabs sit lower than in the photo; model neck is a tall straight column; glass is one dome; chain V rise 44.64 mm < 60.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p153.py`.
