---
date: 2026-12-20
title: P165 pendant bail thin strap with round hole and thin wire ring
by: Buffy (Codebuff)
commits: [386d4eb5]
playbooks:
  - h1-59-fast-cad-loop
---
# P165 — bail strap 4.6 x 1.5, round hole 3.0, ring wire 0.9 OD 3.4

Pendant only; vest files untouched. Body outline, glass, emblem, strip, module, depth, frame unchanged.

## What was done
- Bail: one strap 4.6 wide, 1.5 thick, base fillet 0.6 at body top 30.75, top round r 2.3 at y 40.0; one round hole 3.0 diameter at y 37.0, open through, no slot.
- Ring: one torus, wire 0.9, outer 3.4, centre (0, 34.6, 1.5), 0.3 mm clear of strap face; top y 36.3 passes through the hole.
- Chain: link 1 at (0, 37.35, 1.5) hooks the ring; 63 links (1 + 31 + 31), strand rise 62.38 mm, chain top y 102.38.
- Guard pass: height 40.0, bail 4.6 wide / 1.5 thick, ring outer 3.4, hole open, ring/bail 0, mean 0.097 max 0.593, 73 watertight. Commit and push.

## What went wrong
- First patch failed on a wrong text match for the zoom line; re-patched and it ran in 119 s.

## What still does not match
- Tabs lower than photo; strip lettering rough; fine frame wall bands in side view.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p165.py`.
