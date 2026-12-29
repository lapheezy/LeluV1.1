---
date: 2026-12-20
title: P169 pendant emblem triangle base low, A over circle
by: Buffy (Codebuff)
commits: [66133909]
playbooks:
  - h1-59-fast-cad-loop
---
# P169 — A over circle

Pendant only; vest files untouched. Emblem only changed.

## What was done
- Circle (0, 15.10) r 5.60 unchanged; triangle apex (0, 22.80), base corners (+-5.00, 11.50), base line y 11.50; vertical apex to circle bottom 9.50; inner arc rx 4.80 ry 2.00 under base; lines 0.75.
- Glow equal along the whole shape, cyan #2FC2F0 to violet #7B4BD8, no white.
- Guard pass: 40.0, ratio 0.702, margin 1.584, line 0.75, apex 22.8, mean 0.097 max 0.593, 73 watertight. Commit and push.

## What went wrong
- First patch failed on an EMB_Y0 text match; the job already resets the colour span from the emblem bounds, so the patch dropped that line and ran.

## What still does not match
- Outer span 9.13..23.17 vs photo 9.47..22.77 (line thickness); tabs lower than photo; strip lettering rough; fine wall bands in side view.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p169.py`.
