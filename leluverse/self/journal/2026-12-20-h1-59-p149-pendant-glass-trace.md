---
date: 2026-12-20
title: P149 pendant body retraced from the black glass, not the copper
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P149 — pendant body from the black glass

Pendant only; vest files untouched.

## What was done
- Heru's kink at y 11 came from the P141 copper trace, which included the EEG strip and module.
- Retraced the body from the black glass inset only: dark blob, filled, right half mirrored, sigma 6 px, offset +1.6 mm, 200 points, body 34.0 mm tall.
- Width 21.06 mm, ratio 0.6194, widest at y 13.86 mm from tip. Smooth outline, no bumps at strip or module.
- New outline JSON P149-outline-trace.json beside the old P141 trace (old one kept).
- Rebuilt frame, glass, back plate, emblem, strip, module, screws, bail 5.0 with 3.8x4.6 bore, ring, 45-link V chain. 55 bodies watertight.
- Screw slot 0.29 mm deep so the head stays closed (at 0.30 it gave 1 non-manifold edge per screw).
- Guard pass. Commit and push.

## What went wrong
- Two 49 s runs; first failed on the screw slot and a shift bug in the glass line. Report about 1 min late.

## What still does not match
- Body 1.1 mm narrower than the old copper trace; photo frame swells around strip and module, model frame does not.
- Chain V rise 44.64 mm < 60 (22 links per strand too few), same as P148.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p149.py`.
