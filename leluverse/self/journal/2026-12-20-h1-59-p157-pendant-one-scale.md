---
date: 2026-12-20
title: P157 pendant body and glass from one photo scale
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P157 — one photo scale for body and glass

Pendant only; vest files untouched.

## What was done
- Scale from the photo: copper bail base 1336.4 px to tip 3067.0 px = 34.0 mm, so 0.019646 mm/px. Origin x_px 935.0, tip y_px 3067.0.
- Same scale and origin for both contours: P152 clean copper body (DP 1.0 mm, 9 vertices, corners rounded 2.5/1.2, neck 4.4 y32.5..34; width 19.38) and P149 black glass contour in photo pixels. No fitting, no clipping. Glass 15.953 wide, y 1.866..28.939, inside body.
- Frame gaps: top 5.061, tip 1.866, side 1.209 at y12.77, widest corners 1.943 at y10.63, min 0.664 at y16.67, max 2.287.
- Emblem scale 1.04, margin 0.650. Tabs/bail/ring/chain/depth as P156; overall 22.0; 55 watertight. Guard pass. Commit and push.

## What went wrong
- One NameError (halfw helper) in the first run. Report about 1 min late.

## What still does not match
- Red neck stands outside the photo copper at the top; top frame gap 5.06. At y16.67 the body straight edge runs 0.664 from the glass (thinner than photo copper). Tabs lower than photo; chain V rise 44.64 < 60.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p157.py`.
