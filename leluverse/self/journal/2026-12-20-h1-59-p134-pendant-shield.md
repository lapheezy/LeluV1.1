---
date: 2026-12-20
title: H1-59 P134 pendant shield outline and emblem refit
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P134 — pendant shield outline and emblem refit

Clock start 2026-12-20T16:01:14Z. Branch `mission/vest-pendant-looks` from 687e889a. Pendant only.

## What was done
- Outline: two cubic Beziers (0,0)-(9.6,27.0)-(3.0,34.0), mirrored, r1.0 tip for 45 deg sides, x scaled 1.0338 to widest 20.0 mm, body y 0..34; neck 6.29 mm. Widest at shoulder y 27, straight sides.
- Frame, glass, back plate, bail (7.0) and ring (centre 0,34.9,2.6) follow the outline.
- Emblem: apex 22, base corners +-5.5 at y 13.5, circle r5 at y15, lines 0.6 mm; auto-fit 0.46 (margin 1.55), lines 0.28 mm.
- Emblem mesh had 3 non-manifold edges; fixed with 0.02 mm buffer cleanup before meshing.
- Guard passed: 40.0 x 20.0 x 9.5 mm, body 34.0, frame 1.6, six watertight one-shell bodies. Four pictures opened.

## Checks
- Shield: yes, widest at the top shoulder, straight sides to the point, no belly; top edge still a broad rounded bar, not the photo's peak.
- Emblem bigger: no, scale 0.46, slightly smaller on screen than P133.

## What still does not match
- Emblem small, low, weak gradient, white cores.
- Top bar broad; neck 6.29; bail 7.0 slightly wider than neck.
- Ring overlaps lower bail face in front view, 0.3 mm below bail.
- Side view emblem edge glows bright; no side pad, module or chain.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p134.py`.
