---
date: 2026-12-20
title: H1-59 P143 flat neck and rounded bail on the pendant
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P143 — flat neck, rounded bail, no ears

Clock start 2026-12-20T16:52:29Z. Pendant only; glass, emblem, side parts, depth and frame kept from P142.

## What was done
- Body outline ends in a flat neck 5.6 mm wide from y 33.0 to 34.0, flat top at 34.0. Smoothstep blend from y 30.2 to 33.0; below 30.2 exactly P141. (P141 is only 1.4 mm wide at y 33, so the blend must start below 33 to avoid a step.)
- Bail 5.6 wide, y 33.0..40.0, 3.0 thick, top r 2.8, base fillet r 1.2, bore 2.4 x 3.0 at y 36.6. Same width as the neck, so no ears.
- Ring unchanged: wire 1.2, OD 4.6, centre (0, 34.6, 2.5), z 1.9..3.1, 0.4 mm gap, intersection volume 0.0.
- Emblem 0.94, margin 0.612; side parts unchanged. Guard pass: 40.0 tall, 34.0 body, neck 5.6, 9.5 deep, frame 1.6, ten watertight. Six pictures opened.

## What went wrong
- Nothing failed this turn; one run of 33 s.

## What still does not match
- Bail taller than the photo (7.0 vs about 4 mm); ring on the bail face, not hanging below.
- Small shoulder bumps and V notch at the neck blend (y ~30.5).
- Overlay leaves the photo at the top (max 1.62 mm); frame kinks at widest point stay; no chain.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p143.py`.
