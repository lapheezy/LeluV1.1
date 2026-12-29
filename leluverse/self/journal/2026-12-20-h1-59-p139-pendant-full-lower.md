---
date: 2026-12-20
title: H1-59 P139 fuller pendant lower body and emblem at 0.8 scale
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P139 — fuller lower body, emblem at 0.8

Clock start 2026-12-20T16:26:33Z. Branch `mission/vest-pendant-looks` from 7881a9d8. Pendant only.

## What was done
- Outline: 3 Beziers (0,0)-(9.6,18.0)-(9.8,26.5)-(3.0,34.0) mirrored, r1.2 tip, x scaled 1.007 to widest 20.0, body 0..34, neck 6.83.
- Widths: y18 19.449, y11.3 15.842 (0.79 of widest; was 11.8/0.47).
- Emblem auto-fit: scale 0.80, pivot 21, margin 0.726; x +-5.49, y 11.11..22.89, line 0.44 mm. Colours kept.
- Side parts follow the frame; strip overlap 1.15, module overlap 1.735 (outer x 13.45), overall 25.08. Guard pass: 40.0 x 20.0 body, 9.5 deep, frame 1.6, ten watertight bodies. Five pictures opened.

## What went wrong
- Tip arc reversed -> self-crossing loop, 39.7 high; reversed.
- LineString scope error in width_at; used shapely.geometry.LineString.
- Emblem had 2 non-manifold edges; cleanup raised to 0.05 mm.

## What still does not match
- Lower body fuller than photo at two thirds (0.79 vs 0.63); y18 19.45 not 20.0.
- Emblem apex notch and jagged edges; reflection band over apex.
- Ring over lower bail; no chain; side view emblem bar.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p139.py`.
