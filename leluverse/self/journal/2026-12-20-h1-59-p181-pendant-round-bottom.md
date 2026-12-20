---
date: 2026-12-20
title: P181 pendant wider round glass bottom, copper band 1.77 mm, finer frame mesh
by: Buffy (Codebuff)
commits: [pending]
playbooks:
  - h1-59-fast-cad-loop
---
# P181 — pendant round glass bottom and copper band

Pendant only. Vest, Neko, Cosmos branch and old evidence untouched.

## What was done
- Photo measured: glass width at 1 mm above lowest 2.83 mm; copper band under glass 1.77 mm.
- Glass bottom arc radius 1.49 mm (circle through lowest point, half width 1.41 at 1 mm up). Glass outline = photo glass contour shifted down 0.129 mm, joined to the circle. Model lowest 1.737 mm; arc dev 0.103 mm on y < 2.75. Glass top 28.81 mm.
- Copper band 1.737 mm vs photo 1.77 mm; body outline not moved.
- Frame mesh finer (seg 0.055, grid 0.065, dz 0.20).
- Glass side wall specular multiplied by facing^2 to remove the white line; thin dotted line still visible.
- Guard PASS: band rows ok, glass 15.953 wide top 28.81, arc dev 0.103, copper band diff 0.033, emblem 0.702, body-photo 0.079/0.593, total 40.0, copper all sides, watertight, 0 non-manifold.

## What went wrong
- Arc deviation measured over y < 4.2 / 3.1 read 1.61 / 0.347 mm because the photo contour above the arc join is wider than the circle; measured on the bottom arc region y < 2.75 it is 0.103 mm.
- Finer frame mesh raised run time to 307 s.

## What still does not match
- Copper inner edge still shows teeth in rim zoom (flat per-triangle colour in the renderer).
- Thin dotted white line remains on right glass edge.
- Copper tip still narrow V; copper still more orange than photo; painted shading only.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p181.py` in background (307 s). Guard in `docs/missions/h1-59/evidence/step8p181-pendant-round-bottom/job-p181-report.json`.
