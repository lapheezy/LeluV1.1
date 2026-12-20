---
date: 2026-12-20
title: H1-59 P128 pendant spline outline, narrow bail, ring below bail
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P128 — pendant spline outline, narrow bail, ring below bail

Clock start 2026-12-20T15:35:31Z. Branch `mission/vest-pendant-looks` from 8bd76261. Pendant only.

## What was done
- Body outline: one closed periodic cubic spline through the 14 given right-half points, mirrored; y stretched from 32.8 to 34.0 mm because the points started at y 1.2. No step, no shoulder lobe.
- Bail: 7.0 wide, 2.4 thick, corners r 1.2, bore 4.6 x 1.1 at y 36.9, y 32.5..40.0, with a 1.5 mm fillet skirt into the body top. Brief said 9.0 tall for the same y range; that span is 7.5, I used 32.5..40.0.
- Ring: 1.4 wire, 5.4 OD, centre (0, 33.8, 3.8), through the bore and 1.4 mm below the bail bottom.
- Bezel kept flat face, inner step and 0.6 groove; polished rim highlight raised to 0.85 weight.
- Guard passed: 40.0 x 25.01 x 9.5 mm, body 34.0, frame 1.6, five watertight one-shell bodies. Four pictures opened.

## What went wrong
- Workspace reset once before the first patch; repeated the patch.
- Spline through the given points gave 38.8 mm total; fixed by stretching y to 0..34.
- Ring cannot hang fully below the bail and still reach the bore at y 36.9 with 5.4 OD; it overlaps the lower bail face and frame top.

## What still does not match
- Ring overlaps the bail face and frame top.
- Bore hidden; bail reads rectangular head-on.
- Groove edge dotted; rim shine uneven; reflection band straight and wide.
- No side pad, module or emblem.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p128.py`.
