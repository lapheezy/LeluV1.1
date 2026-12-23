---
date: 2026-12-15
title: H1.59 Phase 8A2 — rim proof (teeth numbers and 1:1 close-ups)
by: Buffy
commits: local H1.59 Phase 8A2 rim proof commit
playbooks:
---

Heru challenged the claim that the fine lines on the step 8a cut rims were
only render shading. He was right about the back opening rims.

What I did. Wrote `docs/missions/h1-58/models/prove_step8a_rims.py` and ran the
teeth detector rule (same smooth-fit / residual / reversal rule as
`mesh_worker.op_ragged_edge`) on the actual rim edges of the step 8a STL. For
back openings and shoulder holes the rim edges are the mesh edges where the
hole wall meets the outer back skin; for the hem and shoulder edges they are
the mesh edges where the outline prism wall meets the outer skin, measured
against the accepted smooth outline. I also rendered three 1:1 close-ups
(1 px = 1 mm, 20 mm scale bar) and opened them.

Numbers. Back opening rims are STEPPED: max deviation 27.35 mm, max step
27.57 mm, 614 reversals in total across 14 openings (worst cell 4: 111
reversals; cell 2 close-up: 20.11 mm step, 32 reversals). Shoulder top edges:
0.0348 mm, 0 reversals, SMOOTH. Hem edge: 0.0318 mm, 0 reversals, SMOOTH.
Five shoulder-hole rims: max step 0.0327 mm, 0 reversals, SMOOTH.

Cause. `back_cutters_wrapped()` uses `profile["body_lo"]` / `body_hi` row
edges per cutter vertex; those row edges jump between heights (39.83 mm at
z 261.05–261.55 mm, 55.68 mm at z 386.05–386.55 mm), shearing cutter polygons
into long chords. The rims are really saw-toothed in the solid. Not fixed in
this proof piece; smoothing the body-row edges before cutter placement is the
next fix.

Evidence: `docs/missions/h1-59/evidence/step8a2/` (rim teeth JSON and three
close-up PNGs); report `docs/missions/h1-59/PHASE-8A2-RIM-PROOF.md`.
Redo: run
`.lelu-engineering/shared/venv/bin/python docs/missions/h1-58/models/prove_step8a_rims.py`.
