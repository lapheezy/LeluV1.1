---
date: 2026-12-15
title: H1.59 Phase 5A — trace the vest export, diagnose it, prove the cut
by: Buffy
commits: local H1.59 Phase 5A commit
playbooks:
---

Heru accepted Phase 4 and set Phase 5A: trace the vest export, diagnose the
shipped model, prove the cut, and write the rebuild plan.

The export truth. `docs/missions/h1-58/models/export_glb.py` lines 24–29 build
`build_vest.build().build()` and write `vest.glb`. The file was last written by
commit `79313044` on 2026-12-13 23:29:36 UTC (phase B): its own MANIFEST says
140,918 triangles, 388,780 vertices, 147 parts, and that matches the shipped
file exactly. After that there are 41 commits up to round 33 `d92ec0c6`, and
none of them committed a new `vest.glb`. No test compares the export to the
builder, so the stale file passed every round unnoticed. Two side facts: the
branch this mission works on carries round 32 code (`build_vest.py` blob
`5f5d4592`), not round 33 (`e90d3190`); and the shipped file still contains
`shoulder strap A/B` parts, which is why Heru sees straps.

I built round 33 in memory from a `git archive d92ec0c6` copy: 13.0 s, 523,626
triangles, 263 parts, 335 × 412 × 194 mm, watertight false, 326,142 components,
1,146,938 open edges. Against the shipped file the symmetric Hausdorff is
92.29 mm, the volume delta is −76.2 %, and the shapes differ by 73 mm in width
and 70 mm in height. Different garment, and both are soups.

The diagnosis. I added `mesh components` (face connectivity, colour per
component, counts). On the shipped model: 125,766 components, 120,360 of them a
single triangle, median size one triangle, the largest only 810 triangles
(0.57 %). The teeth detector on the shipped shoulders gives 5.76 / 5.74 mm with
6 / 5 reversals, the neckline 4.45 mm with 29 reversals, the top-view chest and
back rims 8.12 and 6.84 mm with 157 and 165 reversals. Verdict: many pieces
that only touch in space, not one solid.

The cut proof. `engineering/proofs/cut_proof.py`: a 120 × 3 × 70 mm panel, one
smooth curve z = 18 − 0.0018 x², a closed cutter above it, a manifold3d
difference, a 5 mm sheet that overlaps the cut face by 0.4 mm, a manifold3d
union. Result: cut panel watertight and one component; welded solid watertight
and one component; teeth detector 0.0127 mm and zero reversals; cut edge 0.000 mm
from the curve over 962 vertices. One thing I learned: at 0.1 mm/px the same
edge gave one reversal because a 0.1 mm pixel step is above the detector's
0.0375 mm significance; at 0.025 mm/px the step falls below it and the answer
is clean. So edge quality is measured at 0.025 mm/px from now on.

The plan flags one decision before any code: the clean mask at the 412 mm
height is 311.6 mm wide, the reference reading gives 0.7651 mm/px (477 × 631),
and the 980 mm chest row implies about 405 mm wide. Heru has to pick the width
scale. Then the rebuild runs in eight steps with numbers, replaces the patch
lattice and the per-part glTF writer, and gates the export on the checks.

Still open: the outline scale decision; self-intersection and thin-wall checks
are still capped for big meshes; the round 33 builder itself emits a soup.
