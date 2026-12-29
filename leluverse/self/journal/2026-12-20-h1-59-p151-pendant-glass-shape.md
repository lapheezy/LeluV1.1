---
date: 2026-12-20
title: P151 pendant keeps the P150 body and gets the photo glass teardrop inside it
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P151 — photo glass inside the P150 body

Pendant only; vest files untouched.

## What was done
- Kept the P150 body. Replaced the kite glass with the P149 traced teardrop.
- Took the P149 glass, centred it, placed bottom tip at y 1.6 and top at y 32.4, scaled x 1.05332 and y 1.00136, clipped to the 1.6 mm body inset so the frame is never thin.
- Frame: 1.76 to 1.95 mm at top and sides, 2.98 mm at the widest corners (y 13.41), bottom tip 2.11 mm.
- Back plate follows the glass. Emblem refits: scale 0.94, margin 0.646 mm, cyan to violet kept. Bail, ring, chain, side parts, depth 9.5 unchanged.
- 55 bodies watertight. Guard pass. Commit and push.

## What went wrong
- First fit with a plain uniform scale put the glass 0.7 mm from the body at the neck: the P149 teardrop is wider than the P150 upper body. Fixed with the 1.6 inset clip. Report about 1.5 min late.

## What still does not match
- Upper glass follows the straight shoulder inset, narrower than the P149 teardrop there.
- Module overlap 0.358 mm; chain V rise 44.64 mm < 60.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p151.py`.
