---
date: 2026-12-15
title: H1.59 Phase 8A — wrapped back (490 mm arc) and round 33 back openings
by: Buffy
commits: local H1.59 Phase 8A wrapped back commit
playbooks:
---

Heru answered the back-opening question: the back is wrapped, option (b),
with a 490 mm arc. The old flat 266 / 122 mm back face is not the shape.

What was done. I added a wrapped-back body to
`docs/missions/h1-58/models/build_vest_solid.py` (`--stage 8a`). The torso is
a smooth loft of horizontal ellipses: at every height the section is an
ellipse with the outline's local centre and half-width, and half-depth
0.498127 x half-width. That ratio makes the rear half of a 405 mm wide chest
ellipse exactly 490 mm long. The outer and inner lofts are intersected with
the accepted outline prism and differenced to a 1.5 mm wall shell. The 18
front bays and 5 shoulder holes are cut as before. The 14 round 33 back cells
now sit at their real arc spacing `u = s - 48` on that curved back; heights
and vertical semi-axes use the height scale k = 1.3863. Thin side strands
below 50 mm wide do not move the seam. Every one of the 14 openings lands on
the outline (97.3 to 100 % footprint overlap) and no two overlap. The solid
is watertight, 1 component, 0 boundary edges, 0 non-manifold edges, 218,250
triangles, euler -66. Build-scale front, back and 3q plus a rear 3q PNG are
committed under `docs/missions/h1-59/evidence/step8a/` with the size printed
on each picture.

What went wrong. The first wrapped attempt mapped opening arc positions with
the rough envelope of the outline; two openings fell into side slots where
there is no gel. I changed the opening mapping to use the real body row edges
(50 mm minimum interval) and the openings moved fully onto the back. My first
loft also showed horizontal shading bands from the stepped envelope; a
Gaussian-smoothed envelope with a Pchip profile fixed the surface. The
three-quarter renders still show fine shading facets on the cut rims of the
top and hem, which are from the outline prism, not holes.

How she can redo it. Run
`.lelu-engineering/shared/venv/bin/python docs/missions/h1-58/models/build_vest_solid.py --stage 8a --out .lelu-engineering/projects/h1-58-vest/exports --render-dir docs/missions/h1-59/evidence/step8a`,
then `lelu-eng mesh inspect --project h1-58-vest --in -` with
`{"path":"exports/vest-step8a-wrapped-back.stl"}`. Copy the STL and report
JSON into `docs/missions/h1-59/evidence/step8a/`.

Next: Piece B (trace and fix the three dropped step 5 union pieces), Piece C
(ring contact on the gel), Piece D (gate PASS + teeth branch), Piece E
(acceptance run).
