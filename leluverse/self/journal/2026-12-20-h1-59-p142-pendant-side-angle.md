---
date: 2026-12-20
title: H1-59 P142 side parts follow the sloping pendant frame
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P142 — side parts along the sloping frame

Clock start 2026-12-20T16:45:02Z. Pendant only; body outline, glass, emblem, bail, ring, depth and frame kept from P141.

## What was done
- Strip 2.6 x 11.0 x 1.1, r 0.6, centred y 23.72 (frame 10.5 mm wide), long axis along the local left edge: angle 31.72 deg from vertical. Inner overlap 1.237 mm. x -8.81..-1.27. Text "EEG SENSOR" 1.1 mm centred, cut 0.20 mm into the mesh.
- Module 5.0 x 8.0 x 2.4, r 0.6, centred right edge y 15.0, angle -13.94 deg from vertical. x 5.63..12.16. Inner face inset 2.8 mm (overlap 1.677) so the outer face stands 2.437 mm outside, under the 2.5 mm guard. Brief asked 1.2 mm overlap; that gives 3.8 mm outside and fails the guard.
- Screws r 0.85, 0.3 proud, slot 0.3 deep, along the module long axis at -2.2 and +2.2 mm.
- Guard pass: 40.0 tall, 34.0 body, 9.5 deep, frame 1.6, ten watertight bodies, largest side-part outside distance 2.437 mm. Five pictures opened: parts follow the edges now.

## What went wrong
- Report text patch had an extra brace.
- Distance check first included the bail (6.0 mm above the apex by design); limited to side parts.

## What still does not match
- Module sits higher than the photo (y 15 vs about y 10).
- Frame kinks at the widest point stay; no chain; apex through bail base.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p142.py`.
