---
date: 2026-12-20
title: H1-59 P148 open pendant bail, link through the bore and V chain
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P148 — open bail and V chain

Pendant only from 3a7ecf89. Body, glass, emblem, side parts, depth and frame kept.

## What was done
- Bail 5.0 wide, y 34..40, 2.0 thick, outer capsule r 2.5, oval bore 3.8x4.6 at y 37.0, walls 0.6/0.7, hole open.
- Link 1 outer 3.2x2.4 wire 0.6 flat in XY at (0,37,0) through the bore, clearance 0.67-0.7 all round. Hole visible 80.3%.
- V chain: 22 links each at 10 deg left and right, pitch 2.0 (touch), alternate 90 deg, 45 links total. Links touch inside strands (gap 0.000); link-link and link-ring intersections 0.0.
- Ring kept as P145 in front, not in the bore.
- Guard: pendant 40.0, bail 5.0, depth 9.5, frame 1.6, hole 80.3%, intersections 0, 55 watertight all pass; strand rise 44.64 mm fails the 60 mm ask (22 links too few). Committed because only that one number failed, per the brief.

## What went wrong
- Two failed runs: rounded-rectangle bore with r = half width gave nan; used LineString.buffer capsules. Clock ~1 min late.
- Pitch 2.3 leaves 0.3 gaps; used touching pitch 2.0.

## What still does not match
- Strand rise 44.64 not 60; chain stays inside the frame.
- 1.5 mm gap from link 1 to the strands; photo chain spreads wider; photo bail is a folded loop.
- Frame V crease; frame kinks at widest point; side view emblem bar.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p148.py`.
