---
date: 2026-12-20
title: P178 pendant band follows the measured photo band with the photo glass and P169 emblem
by: Buffy (Codebuff)
commits: [a59dafc9]
playbooks:
  - h1-59-fast-cad-loop
---
# P178 — pendant band follows the photo

Pendant only. Vest, Neko, Cosmos branch and old evidence untouched.

## What was done
- Measured photo band in P177: 1.43 y3, 1.32 y6, 1.75 y9, 1.38 y15, 1.12 y18, 1.12 y21, 1.18 y24, 1.16 y27 (y12 and widest row not usable, lug and strip cross them).
- P178: glass kept as the photo glass contour (15.953 wide, top 28.939, tip 1.866). Body = photo body T union a smooth per-side horizontal offset of the glass by that band curve, so the body reaches the photo copper outer edge at y15 (+0.42 mm) and y18 (+0.19 mm). Band rows all within 0.25 of photo (max diff 0.149 at y21); horizontal band 1.119 to 1.707 mm; at the widest row and lug band is wider (2.6 mm at widest row; the lug is copper, not a gap).
- Emblem P169 exact (scale 1.0), ratio 0.702, margin 1.584. Body-to-photo mean 0.079, max 0.593. Total 40.0, depth 9.5, 73 watertight. Bail 4.6x1.5 hole 3.0 bent 0.9, ring 3.4, groove 0.5x0.3, halo 0.35.
- Guard PASS. Commit and push.

## What went wrong
- First tries used a normal offset by the band value: the horizontal band came out too wide on sloped sides (y3 2.0 mm) and the offset curve bulged at the tip; then dividing by |nx| made it worse. The fix: build the side as a graph x = glass half width(y) + band(y), with a floor 1.12 and a smooth window to zero outside y 2.2..27.9.
- The old band guard used the normal gap (min 0.956 on slanted sides); the row measure (same as the photo measurement) gives min 1.119. Guard now uses the row measure.

## What still does not match
- Band 1.12 to 3.5 mm follows the photo, thinner than the old 1.9 target; widest row 2.6 mm; normal gap 0.956 mm at slanted sides.
- Glow a little brighter than photo; side wall bands remain.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p178.py` (about 156 s). Guard in `docs/missions/h1-59/evidence/step8p178-pendant-photo-band-build/job-p178-report.json`.
