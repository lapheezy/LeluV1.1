---
date: 2026-12-20
title: H1-59 P138 bigger pendant emblem, cyan to violet, no white
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P138 — bigger pendant emblem, cyan to violet, no white

Clock start 2026-12-20T16:21:00Z. Branch `mission/vest-pendant-looks` from 8b509283. Pendant only.

## What was done
- Emblem shape: apex 23, base corners +-6.5 at y 11, circle r5.6 at y 15.5, lines 0.55, margin target 0.6.
- Auto-fit over pivot 15..21: best scale 0.56 at pivot 21, margin 0.682; screen x +-3.79, y 14.13..22.27, line 0.31 mm.
- Colour: smoothstep blend #7B4BD8 bottom to #2FC2F0 top, white add and white core removed, glow reduced; recessed depth kept.
- Emblem polygon 0.03 mm buffer cleanup for watertightness. Everything else unchanged. Guard passed: 40.0 x 20.0 body, overall 23.77, 9.5 deep, frame 1.6, ten watertight bodies, margin 0.682. Seven pictures opened.

## Checks
- Nearly fills glass: partly; bigger and higher than P137 but covers about half glass width (full target does not fit the slim glass).
- Cyan to violet, no white: yes.

## What still does not match
- Scale 0.56, line 0.31 mm vs target 0.55; reflection band washes apex slightly.
- Ring over lower bail; no chain; side view emblem bar bright.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p138.py`.
