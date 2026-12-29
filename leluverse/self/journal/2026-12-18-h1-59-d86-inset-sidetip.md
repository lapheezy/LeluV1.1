---
date: 2026-12-18
title: H1-59 D86 containment inset and side-tip hem fix test
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# D86 — containment inset + side-tip hem fix (kept 0, D85 stays)

Clock start: 2026-12-18T13:09:56Z. Clock stop: 2026-12-18T13:14Z area (script pass 13:10:32Z to 13:11:20Z, 48.0 s). Slowest step: back-only warp with 12 relaxed passes, 48.0 s.

## What I did
- `docs/missions/h1-59/engine/job_d86.py`: same clean seam split as D85, but changed warp order to horizontal width scaling first, then vertical hem remap at the new x (side-tip fix), and inset the target by 0.25 mm (narrower width, higher bottom) for containment.
- 12 relaxed passes, 85 mm taper.

## Numbers (D85 -> D86 candidate)
- Full front vs front photo: 54.5 / 14.68 -> 54.5 / 14.76 mm (worse than D85 by 0.08 mm).
- Front half vs front photo: 54.5 / 15.07 -> 54.5 / 15.07 mm (exact).
- Full front vs back outline: max 11.5 -> 15.5 mm, mean 0.43 -> 0.47 mm; bottom max 33.75 -> 43.75 mm (worse).
- Front-half vs back-half outline: max 11.5 -> 15.5 mm, mean 0.76 -> 0.76 mm.
- Back half vs corrected back photo: 221.0 / 25.78 -> 219.0 / 25.67 mm; full back corrected 219.5 / 25.87 -> 219.0 / 25.93 mm.
- Top mask change: 3893.2 mm2, bbox x -202.6..202.6 mm, y 0.1..115.1 mm. Width 405.0 mm, neck 54.0 mm, 1 body, genus 30, watertight, 0 zero-area triangles.
- KEEP = false: front got worse than D85 (14.76 > 14.68) and outline max/bottom got worse (15.5 / 43.75). Reverted; D85 geometry stays (STL sha256 c661ad9a...). No D86 STL, loops, beads or pictures saved.

## What is left
- Changing warp order to horizontal-then-vertical made the side-tip bottom gap worse (33.75 -> 43.75 mm) and the outline max worse (11.5 -> 15.5 mm). The coupling needs a different fix, such as a final vertical-only correction pass after the D85 warp, or a direct contour warp.
- Containment inset alone did not stop the back mask from exceeding the full front mask (extra px 68k), and it moved the full front mean back toward 14.77 mm.
- D85 remains the kept geometry.
