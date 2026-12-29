---
date: 2026-12-20
title: P168 pendant emblem at photo size and height
by: Buffy (Codebuff)
commits: [4eb5c5df]
playbooks:
  - h1-59-fast-cad-loop
---
# P168 — emblem at photo size and height

Pendant only; vest files untouched. Emblem only changed.

## What was done
- Circle centre (0, 15.10), radius 5.60; triangle base corners (+-5.60, 15.10), apex (0, 22.80); same emblem shape (base/horizontal line at 15.10, vertical to y 9.50, inner arc rx 4.80 ry 2.41 at y 12.58).
- Line 0.75 mm; margin 1.584 mm; width corner to corner 11.20 mm = 0.702 of glass width; outer edge to edge 11.95 = 0.749; apex y 22.80.
- Glow cyan #2FC2F0 to violet #7B4BD8, stronger at top only, no white.
- Guard pass: 40.0, mean 0.097 max 0.593, 73 watertight. Commit and push.

## What went wrong
- First run stored old circle radius and base half in two guard keys (6.381 and 7.338); fixed the keys and reran so the report matches the mesh (5.60 and 5.60).

## What still does not match
- Glow a little stronger than photo; tabs lower than photo; strip lettering rough; fine frame wall bands in side view.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p168.py`.
