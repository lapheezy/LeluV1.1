---
date: 2026-12-15
title: H1.59 Phase 5B — the vest as one solid at 405 mm, steps 1 to 4
by: Buffy
commits: local H1.59 Phase 5B solid commit
playbooks:
---

Heru accepted the scale 0.6923076923 mm/px (405.0 mm at the widest chest row,
571.15 mm tall) and replaced the IoU test with a smoothness test: curve within
0.7 mm of the raw contour both ways, area within 1.5 % of the 137,585 mm2 RDP
polygon, teeth at most 0.15 mm and 0 reversals at 0.025 mm per pixel, tips
kept.

What was done. `docs/missions/h1-58/models/build_vest_solid.py` is rewritten on
trimesh + manifold3d + shapely. The outline is a periodic Fourier low-pass
(harmonic cutoff K = 900) of the raw mask contour resampled by arc length; it
cannot self-loop. It is sampled at 8192 points: 0.668 mm raw->curve, 0.481 mm
curve->raw, area 136,352 mm2 (−0.90 %), teeth 0.038 mm / 0 reversals, 10 drips
and both shoulder tips kept. The solid is an outer loft minus an inner loft
offset 3.5 mm, cut by 18 bay prisms (areas equal to the void list), 14 back
ellipses and 5 shoulder holes, then split into a chest piece and a shoulder
piece that overlap 0.4 mm and are unioned. Final `vest-solid.stl`: watertight,
1 component, 0 boundary edges, 0 non-manifold edges, 0 zero-area triangles,
volume 2,561,326 mm3, bbox 432.06 x 202.5 x 571.53 mm.

What went wrong. OCCT `Spline` interpolation through dense points self-loops
and the OCP wheel has no `Tcolgp_Array1OfPnt`, so the approximating fit is not
available; that is why the first turn of Phase 5B failed at step 1. In this
turn the back-opening rows did not fit the non-convex outline and the first
overlap boxes were swapped (a 0.4 mm gap, six surface components); both are
fixed. The final solid has 1 component.

How she can redo it. Run
`.lelu-engineering/shared/venv/bin/python docs/missions/h1-58/models/build_vest_solid.py --out .lelu-engineering/projects/h1-58-vest/exports`,
then `lelu-eng mesh inspect --project h1-58-vest --in -` with
`{"path":"exports/vest-solid.stl"}`.
