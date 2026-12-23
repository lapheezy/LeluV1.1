---
date: 2026-12-15
title: H1.59 Phase 5C — back openings source, evidence, bead and walls, hardware, export gate
by: Buffy
commits: local H1.59 Phase 5C commit
playbooks:
---

Heru accepted steps 1 to 4 and gave two corrections, then steps 5 to 7.

What was done. (1) The 14 back openings now come from the round 33 layout
(`origin/vest-round33`, build_vest.py line 2375, `vest_web.layout(VW.SEED+9,
46, 540, 40, 220, [4,4,4,3], ...)`), 14 cells listed in
`docs/missions/h1-59/PHASE-5C-BEAD-HARDWARE-GATE.md`; in the 405 mm frame
(scale k = 571.1538/412) they are wider than the flat back face, so Heru has
to choose how to place them. (2) The evidence is now tracked: step4, step5,
step6, step7 under `docs/missions/h1-59/evidence/`, with front and 3q PNGs and
the STLs. (3) Step 5: gel walls 1.5 mm and 43 round beads of 1.5 mm diameter
along the outline and every opening rim; `vest-step5-bead.stl` inspect:
watertight, 1 component, 0 boundary, 0 non-manifold, euler -218, 497,578
triangles. (4) Step 6: `vest-hardware.stl` holds six torus rings as separate
closed solids, component_count 6, never merged with the gel. (5) Step 7: new
`mesh export_gate` operation in mesh_worker; it refuses `models/vest.glb`,
`vest-step2-shell.stl` and `vest-hardware.stl` with exit code 2 and the exact
reasons; no gated file was written.

What went wrong. The first round 33 mapping (a linear s across the width) put
several openings outside the outline; a compressed mapping fits all 14 but
overlaps cells 9–11, so it is shown as a question, not as accepted. The bead
union dropped three disconnected pieces (9,168 / 1,540 / 6 faces) that were not
traced. This turn ran to about 105 minutes, over the 60 minute cap.

How she can redo it. `.lelu-engineering/shared/venv/bin/python
docs/missions/h1-58/models/build_vest_solid.py --out .lelu-engineering/projects/h1-58-vest/exports`,
then `lelu-eng mesh inspect --project h1-58-vest --in -` and `lelu-eng mesh
export_gate --project h1-58-vest --in -` with `{"path": ..., "dest": ...}`.
