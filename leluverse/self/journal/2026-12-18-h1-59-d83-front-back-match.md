# H1-59 D83 — match back-half outline to front-half outline (hard 5 min)

Clock start: 2026-12-18T12:54:10Z. Clock stop: 2026-12-18T13:00:13Z. Slowest step: iterating the back-half warp and recomputing front/back masks and metrics, about 40 s for the run (30–40 s per script pass).

## Goal
Heru decided the front wins at the sides. Make the back-half x-z outline the same size and shape as the front-half outline, keep 405 mm width and 54 mm collar, do not move the front outline, keep only if front is not worse and front-vs-back outline difference drops a lot.

## Method (one method: back-half x-z warp, no clamping)
- `docs/missions/h1-59/engine/job_d83.py` loads D77 and projects front faces (centroid y<0) and back faces (centroid y>0) on one fixed x-z frame at 2 px/mm.
- For back vertices y>0 only: vertical remap moves the back hem bottom to the front hem bottom profile z(u) over an 85 mm taper; horizontal remap scales x so the back half-width at each z equals the front half-width. Shared side ramp y 0..3 mm. Front vertices y<=0 are not changed.
- Relaxed fixed-point iteration (0.65) on back mask profiles, 6 iterations, best candidate saved in memory only.

## Numbers (D77 -> best candidate)
- Front-vs-back outline difference (row extents): max 35.0 -> 13.0 mm, mean 6.5 -> 0.34 mm. Bottom profile max 96.25 -> 34.75 mm. Big drop, but not near 0.
- Front half vs front photo: 54.5 / 15.07 -> 54.5 / 15.07 mm (unchanged).
- Full front vs front photo: 54.5 / 14.77 -> 54.5 / 14.99 mm. Full mean got worse by 0.22 mm.
- Back half vs corrected back photo (D79 mask): 232.0 / 28.66 -> 221.0 / 26.02 mm (still high; sides accepted to follow front).
- Full back vs corrected back photo: 219.5 / 25.79 -> 219.5 / 25.70 mm.
- Top mask change vs D77: 3421.4 mm2, bbox x -194.1..194.1 mm, y -1.9..110.1 mm (back side/hem region moved to front width).
- Geometry: 1 body, genus 30, watertight, zero-area triangles 0, width 405.0004 mm, neck depth 54.0 mm, mirror row error 0.125 mm, loop gap check not run (candidate not saved).

## Decision
KEEP = false. The full front mean rose from 14.77 to 14.99 mm, so the front got worse. Reverted; geometry stays D77. No D83 STL, loops, beads or pictures generated.

## What is left
- Full front mean change comes from shared seam/side faces moving with the y 0..3 mm ramp. A cleaner assignment (ramp starting at y>0 with back-only vertices, or keeping seam wall fixed and tapering only outboard) should keep full front at 14.77 while still matching hem drips.
- Outline residual 13 mm max after iteration is from coupling of x scaling with bottom profile at the side tips; more iterations or a direct contour warp would get closer to 0.
- D83 is not kept. Next run should clean the seam split first or rebuild the hem from photo curves.
