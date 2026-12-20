---
date: 2026-12-20
title: H1-59 D109 mirrored mask half with opening and SDF smoothing
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# D109 — mirrored mask half, 7 mm opening, 10 mm blur

Clock start 2026-12-20T13:25:40Z. Branch `mission/vest-pendant-looks` from 24adde7f. Vest front only.

## What was done
- Mirrored the mask right half (axis = median row centre, px 339) about x=0, 8x binary, 7 mm disc opening, SDF, 10 mm blur, 0.5 mm level set.
- Kept the largest island: 5 holes, 12 mm thick, 6 mm lips, width 405.0 mm, centred x=0, symmetry deviation 0.0 mm.
- One watertight body, 186,716 faces, 1 STL component, bbox 405.0 x 460.65 x 12.0 mm. Opened front-vs-reference and shoulder/lip zoom.

## What went wrong / still missing
- Opening + 10 mm blur cut the thin bands: level set split into 3 islands; only the largest kept, so the panel is a crown plus a lower band with 5 holes, not a vest.
- Mask right half is skewed, so mirroring gives twin shoulder spikes and a wide solid centre block.
- No hardware; flat lime colour. Clock ran over by about 7 minutes.
