---
date: 2026-12-20
title: P183 pendant closed glass-copper join, per-pixel dark lip, tapered copper tip
by: Buffy (Codebuff)
commits: [pending]
playbooks:
  - h1-59-fast-cad-loop
---
# P183 — closed glass-copper join

Pendant only. Vest, Neko, Cosmos branch and old evidence untouched.

## What was done
- Found the V182 "frame_min_gap 0.879" was the copper band margin (T to glass contour), not a frame-glass gap; frame polygon already shared the glass boundary. White triangles were specular highlights not background.
- Frame polygon now T minus Gs shrunk 0.08 mm (0.08 mm overlap into glass). Gap measured on frame inner ring: 0.08 mm inside, clearance 0.0.
- Per-pixel join: all outside-glass pixels within 0.95 mm recoloured to CDARK->COPPER smoothstep; inside glass 0.14 mm dark lip; whitish pixels suppressed within 0.45 mm of rim.
- Smooth 30-point taper tip polygon; tip width 1.092 mm at 0.5 mm.
- Rim zoom rendered with 3x supersample. Full views 1x (3x on all views too slow, killed after 9 min).
- Guard PASS after fixing the frame gap measurement in the report (job source updated to match).

## What went wrong / still wrong
- 3x supersample on all views blew the clock: mesh+first render > 9 min, killed. Rim zoom only at 3x.
- Rim zoom now has no white at the join, but glass silhouette edge against copper still serrated.
- Tip still stub-like in bottom zoom.
- Job now ~10 min total vs 5 min clock.

## How to redo
Run `docs/missions/h1-59/engine/job_p183.py` in background (~10 min). Evidence in `docs/missions/h1-59/evidence/step8p183-pendant-closed-gap/`.
