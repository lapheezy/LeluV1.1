---
date: 2026-12-20
title: P150 pendant body with straight angular shoulders from the P141 trace
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P150 — pendant straight shoulders

Pendant only; vest files untouched.

## What was done
- P149 top was a domed water-drop. Heru wants the photo's straight shoulders up to the bail.
- Started from P141 copper trace. Kept the lower body to the widest point (11.072, 13.74). Replaced the module notch and the concave upper body (module y 10.52..19.48, strip y 18.36..29.08) with one straight shoulder line to the 4.4 mm neck corner at y 33.0. Neck 4.4 wide y 33..34.
- Mirrored, 200 points, sigma 1 px. Width 22.01 mm, ratio 0.6474. Widest at y 13.74 (40 % up, lower-middle, not top third).
- Rebuilt all parts with P149 settings. 55 bodies watertight. Guard pass. Commit and push.

## What went wrong
- Two 47 s runs; first had the module y range wrong (signed angle). Report about 1.5 min late.

## What still does not match
- Straight shoulder sits outside the photo copper edge at mid height (up to ~2 mm).
- Module overlap 0.36 mm (was 2.44 in P149).
- Chain V rise 44.64 mm < 60.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p150.py`.
