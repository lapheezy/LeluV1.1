---
date: 2026-12-20
title: P179 pendant deep glow at the emblem and smooth glass rim
by: Buffy (Codebuff)
commits: [pending]
playbooks:
  - h1-59-fast-cad-loop
---
# P179 — pendant deep glass glow, smooth rim

Pendant only. Vest, Neko, Cosmos branch and old evidence untouched.

## What was done
- Glass base darkened toward the rim (0.22 at rim to 1.0 at 2.8 mm inside, smooth falloff using distance to glass edge), so black glass is darkest at the rim.
- Emblem glow rebuilt as four halo layers (0.30, 0.80, 2.10, 4.60 mm); narrow layers bright near the emblem, wide layers fade to zero at the rim. Cyan to violet gradient and photo colours kept.
- Dome grid refined (seg/grid 0.09, dz 0.15) to remove dark pixel steps on the glass side wall. Glass outline unchanged on the photo line.
- Guard PASS: band max diff 0.149 mm on 8 rows, band 1.119..1.707, glass 15.953 wide, top 28.939, emblem ratio 0.702, body-photo mean 0.079 max 0.593, total 40.0, watertight True.

## What went wrong
- First run timed out at the 4 min tool limit because the finer dome mesh made the job take 220 s (render 208.8 s). Restarted in background and waited.
- Forgot to rename the OUT folder in the first patch (step8p179-pendant-photo-band-build); fixed to step8p179-pendant-glass-glow.

## What still does not match
- Photo glow is softer and more cyan-white at the top of the triangle.
- Copper frame inner edge shows small mesh notches in the rim zoom; the glass wall itself has no steps.
- Painted shading, not true glass refraction.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p179.py` in background (about 220 s). Guard in `docs/missions/h1-59/evidence/step8p179-pendant-glass-glow/job-p179-report.json`.
