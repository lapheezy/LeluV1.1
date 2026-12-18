---
date: 2026-12-18
title: H1-59 D87 vertical-only correction pass after D85 warp
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# D87 — vertical-only correction pass after D85 warp (kept 0, D85 stays)

Clock start: 2026-12-18T13:12:45Z. Clock stop: 2026-12-18T13:14Z area (script pass 13:12:45Z to 13:13:27Z, 40.8 s). Slowest step: 8 vertical-only passes with mask profiles, 40.8 s.

## What I did
- `docs/missions/h1-59/engine/job_d87.py` loads D85 and applies only vertical movement to back-only vertices (53,701 movable, front faces fixed), using the D77 full front outline as target, 85 mm taper, 8 relaxed passes. No horizontal movement; width stays 405 mm.
- Containment check after the pass: back mask extra pixels outside the full front mask.

## Numbers (D85 -> D87 candidate)
- Full front vs front photo: 54.5 / 14.68 -> 54.5 / 14.71 mm (within D77 level 14.77; front half exact 54.5 / 15.07).
- Full front vs back outline: max 11.5 -> 11.5 mm (no change), mean 0.43 -> 0.41 mm, bottom max 33.75 -> 30.0 mm.
- Front-half vs back-half outline: max 11.5 -> 11.5 mm, mean 0.76 -> 0.75 mm.
- Back half vs corrected back photo: 221.0 / 25.78 -> 219.5 / 25.55 mm; full back corrected 219.5 / 25.87 -> 219.5 / 25.85 mm.
- Containment: extra pixels outside full front mask 53,478 -> 54,276 (not inside).
- Top mask change: 3175.7 mm2, bbox x -194.4..194.4 mm, y 0.6..110.1 mm. Width 405.0 mm, neck 54.0 mm, 1 body, genus 30, watertight, 0 zero-area triangles.
- KEEP = false: outline max did not fall (11.5 mm) and bottom max only fell 3.75 mm (33.75 -> 30.0), far from the targets max under 5 and bottom under 10. Reverted; D85 stays (sha256 c661ad9a...). No D87 STL, loops, beads or pictures saved.

## What is left
- Vertical-only correction cannot fix the 11.5 mm max at z ~132 mm (back narrower than front there) and only trims the side-tip bottom gap to 30 mm. The side-tip gap is coupled to x scaling and the fixed front seam vertices.
- Next: direct contour warp or a horizontal correction at z ~132 mm plus a side-tip-specific x/z map; containment still needs a real clamp, not just an inset.
