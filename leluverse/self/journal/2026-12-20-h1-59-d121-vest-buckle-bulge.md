---
date: 2026-12-20
title: H1-59 D121 waist buckle bulges to x=192
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# D121 — waist buckle bulges

Clock start 2026-12-20T14:44:55Z. Branch `mission/vest-pendant-looks` from 64cc9415. Vest front only.

## What was done
- Started from the D120 build of D119: same net, pads with 6 mm growth, clipped and rounded r20, taper +2 mm over 25 mm.
- Added a gel bulge on each side, fused into the body and the outline: reaches x=+-192 mm at y=0.36H, 84 mm tall, blended over 60 mm above and below, edges rounded r 8 mm.
- Pads clipped to the new outline (0.0 mm2 outside). All 11 parts 0.0 mm2 overhang; buckles stay 34 x 66 x 12 mm at (+-168, 0.36H), no shrink, no move.
- Width 405.0 mm, height 519.5 mm, symmetry 0.0 mm, one watertight gel body, 16 open holes (32 raw).
- Gel outside the new outline: raw 334.655 mm2 from the 3 mm blur edge expansion; 3.188 mm2 beyond a 1.5 mm blur allowance. Reported, not hidden.

## How she can redo it
Run `docs/missions/h1-59/engine/job_d121.py`.

## What is still missing
Bulge is a smooth half-oval plate; no gloss or shadows; no straps; 16 small holes partly filled by pads.
