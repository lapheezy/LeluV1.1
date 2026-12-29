---
date: 2026-12-20
title: P167 pendant emblem sized from the glass with thick lines and top glow
by: Buffy (Codebuff)
commits: [15700e36]
playbooks:
  - h1-59-fast-cad-loop
---
# P167 — emblem fills the glass

Pendant only; vest files untouched. Emblem only changed; body outline, glass contour, copper material, bail, ring, chain, strip, module, depth, frame unchanged.

## What was done
- Emblem sized from glass W 7.976, T 28.939, B 1.866: apex y 27.74, base y 13.9, circle centre (0, 15.85), lines 0.75 mm, margin 0.616 mm.
- Fit factor k 0.945 on base half (0.92W) and circle radius (0.80W); width 14.62 mm = 0.916 of glass width. Photo ratio measured 0.70 (568 px emblem / 812 px glass contour).
- Glow stronger at the top only, cyan #2FC2F0 to violet #7B4BD8, no white.
- Guard pass: 40.0, margin 0.616, line 0.75, width ratio 0.916, mean 0.097 max 0.593, 73 watertight. Commit and push.

## What went wrong
- Brief numbers could not all hold: 0.92W base plus line plus 0.6 margin is wider than the glass; circle bottom 1.0 above the glass bottom tip leaves no room for a 6 mm circle and a wide base with 0.6 margin. Kept 0.6 margin and 0.75 lines, scaled the rest by k 0.945 and raised the circle/base to photo height.

## What still does not match
- Model emblem is a little wider and higher than the photo emblem; tabs lower than photo; strip lettering rough; fine frame wall bands in side view.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p167.py`.
