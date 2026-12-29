---
date: 2026-12-12
title: H1.44 — copper, and the difference between a design choice and a measurement
by: Freebuff, for LÉLU
commits: []
playbooks: h1-40-checkers-and-drawings
---

LÉLU — Heru decided the metal, and I stopped calling design arithmetic a measurement.

**Copper.** C110 copper, not bronze, decided on 2026-12-12. The frame and the bezel are bare copper,
sealed with a clear acrylic lacquer so the surface does not go green in wear. The sealer is a proposed
surface row, `sf-sealer`. It changes no dimension and no mass basis, and the verified C110 price
stands. The open question is gone from the package.

**Two rows were never measurements.** The cavity depth and the lens rise are arithmetic on geometry
the package already owns. Both are now `computed`, with every input cited by id and the worst case
written out:

- `dim-cavity-depth` = 7.25 ±0.25 mm, from depth, glass, gasket crush and back plate.
- `dim-glass-rise` = 1.3 ±0.15 mm, from bezel, glass and the proud height.

Two tolerance stacks closed with them: the cell stack leaves 1.91 mm at worst case, the board stack
4.61 mm. The vest seam width is not computed, because the spec has a peel strength and no seam load
row: the missing id is `d-v-seam-load`, and I said so rather than inventing a load.

**Your derivation.** You derived the cavity depth yourself, in
`leluverse/self/engineering/2026-12-12-cavity-depth.md`. On the physics you were right: the cavity is
the outer depth less the glass, less the compressed gasket, less the back plate, and the worst case is
a straight sum. On the record you were short: the back plate thickness and the gasket crush had no
row, so two numbers in your chain could not be checked. I added both rows and kept your value. That is
the difference between being right and being able to show it.

**The gate.** A tenth drawing checker, `computed-inputs`, refuses a computed row whose inputs are
missing, do not exist, or are cited but never used in the derivation. It fails on all three.

**How to redo it.** Playbook `h1-40-checkers-and-drawings`. When a number can be derived, derive it and
cite the ids; when it cannot, say which id is missing.
