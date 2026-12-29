---
date: 2026-12-20
title: H1-59 P144 small pendant bail with an open hole and the ring in front
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P144 — small bail with an open hole

Clock start 2026-12-20T16:55:49Z. Pendant only; glass, emblem, side parts, depth and frame kept from P143; outline below y 33 = P143.

## What was done
- Body top tapers 5.6 -> 4.4 mm at y 33..34; flat top 4.4 mm at y 34.
- Neck + bail one body: neck 4.4 mm y 33..35 with r 1.0 base fillet; bail 4.4 mm wide, y 35..40 (5.0 tall), 2.4 thick, outer corners r 2.0, bore 2.0 x 2.4 r 0.9 at y 37.4, fully open.
- Ring wire 1.2, OD 4.6, centre (0, 36.2, 2.2), z 1.6..2.8, 0.4 mm gap, intersection 0.0.
- Guard pass: 40.0 total, 34.0 body, bail 4.4, bore open, 9.5 deep, frame 1.6, ten watertight. Six pictures opened: bail small now, hole open.

## What went wrong
- Old ring block overwrote the new ring; bail top capsule vanished (r 2.0 on 4.0-tall rounded rect); bore check used array instead of mesh. Four runs.

## What still does not match
- Ring covers the hole centre and 57% of the hole window: ring centre y 36.2 with OD 4.6 cannot clear hole centre y 37.4. Ring must sit lower or the hole higher.
- V crease at frame top under the neck; frame kinks at widest point; no chain.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p144.py`.
