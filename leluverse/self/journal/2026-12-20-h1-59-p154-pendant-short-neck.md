---
date: 2026-12-20
title: P154 pendant short neck and wide shoulder from four landmarks
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P154 — short neck, shoulder at y 20

Pendant only; vest files untouched.

## What was done
- Body from four landmarks: tip circle r 1.2, widest 19.72 at y 20.0, soft top corner 6.0 half width at y 27.0, neck 4.4 wide at y 32.5 to 34.0. Smoothstep profile per side, mirrored, 200 points.
- Neck column now 1.5 mm (was 11 mm). Widest at y 19.95 = 58.7 % up.
- Glass = body inset 1.6 sides and bottom + circle cap R 5.0 with apex at y 30.9. Band frame 1.600..1.600 square-on. Bottom axis gap 3.875, neck above glass solid 3.1.
- Emblem scale 0.72, margin 0.708. Tabs as P153, overall width 22.0. Echo: 55 bodies watertight. Guard pass. Commit and push.

## What went wrong
- Three 43 s runs: cap circle built as intersection cut the glass to a stub; then R 3.73 gave 2.06 frame; R 5.0 passed. Report about 2 min late.

## What still does not match
- Body shoulder wider than photo copper on the upper sides; bottom tip rounder than photo V; tabs lower; chain V rise 44.64 mm < 60.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p154.py`.
