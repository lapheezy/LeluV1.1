---
date: 2026-12-20
title: P185 pendant smooth outline and coverage AA attempt
by: Buffy (Codebuff)
commits: [pending]
playbooks:
  - h1-59-fast-cad-loop
---
# P185 — smooth outline and coverage AA

Pendant only. Vest, Neko, Cosmos branch and old evidence untouched.

## What was done
- Display outlines for glass, copper outer, bail rebuilt as closed cubic splines at 0.02 mm spacing (spline sigma 0.008 mm). Mesh outlines unchanged.
- 8x8 sub-point coverage AA per boundary pixel; background white for copper/bail, dark groove for glass.
- emblem_width_ok fixed to photo 10.51 +- 0.3; copper shadow #6B472F; rim and outer-edge zooms at 4x.
- Job guard PASS by its own numbers (no hand edits): emblem 10.513 mm, line 0.45, gap 0.0, tip 1.092, height 40.0, watertight, 0 non-manifold.
- Committed and pushed.

## What went wrong / still wrong
- Opened rim and outer-edge zooms: single-pixel teeth STILL present on glass edge, copper outer edge and band. AA formula kept jagged fill where coverage=1; outer edge in zoom is side strip/back plate outline not in the three AA rings. Guard has no tooth measurement; pass does not prove smooth edge.
- Next: include strip/back plate/chain rings and overwrite all pixels within 1 px of smooth outline with smooth colour.

## How to redo
Run `docs/missions/h1-59/engine/job_p185.py` in background (~8 min).
