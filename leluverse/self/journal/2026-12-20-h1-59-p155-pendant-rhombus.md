---
date: 2026-12-20
title: P155 pendant body is a rhombus with rounded corners
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P155 — rounded rhombus body

Pendant only; vest files untouched.

## What was done
- Body: straight edges between rounded corners: side corners +-9.86 at y 20 with r 3.0, tip r 1.2 at (0,0), neck 4.4 wide y 32.5..34, flat top 34. 200 points, mirrored. Width 19.71, widest y 20.14 (59.2 %).
- Glass: P149 teardrop scaled x 0.924 and clipped to the 1.6 mm inset. 20.5 % cut off; frame 1.600 top, sides and corners (no thick band; glass is a rounded diamond).
- Emblem scale 0.70, margin 0.614. Tabs as P154, overall width 22.0. 55 bodies watertight. Guard pass. Commit and push.

## What went wrong
- First run crashed writing the report JSON: a value named frame_top clashed with the frame mesh function. Renamed to frame_top_band. Report about 2.5 min late.

## What still does not match
- Glass is the inset diamond, not the photo teardrop; red upper edges outside the photo copper, lower edges inside it; tabs lower than photo; chain V rise 44.64 < 60.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p155.py`.
