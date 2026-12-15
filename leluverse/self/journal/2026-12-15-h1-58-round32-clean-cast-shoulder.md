---
date: 2026-12-15
title: H1.58 round 32 clean cast shoulder sheets
by: Buffy
commits: pending round 32 local commit
playbooks: h1-58-cast-shoulder-sheet.json
---

Round 32 replaced the rough cut shoulder walls and hole edges with smooth
closed-curve geometry. The top surface still starts from the clipped O-grid
triangulation, but the outer wall/fillet and each hole wall now follow clean
closed curves: the outer curve is the O-grid perimeter and each hole is an
exact ellipse in (u, q). The outer top edge sits on the curve, and hole
boundary vertices snap to the ellipse before the walls are built. The right
large hole was shortened to rv 0.069 (measured 30.6 mm). The sheet surface is
soft-clamped to the smoothed ceiling + 0.2 mm (0 violations, worst 0.200 mm).

Measured results: left holes 13.6 x 32.1, 17.1 x 31.5, 10.4 x 23.3 mm; right
holes 20.9 x 30.6, 8.0 x 25.8 mm. Rim bead radius 1.5 mm, wall 5.0 mm, fillet
0.4 mm, joins 0.000 mm. Front projected spans 67.5 mm left and 57.3 mm right.
Back gap 0.062 / 1.802 / 2.993 mm over 33,966 points, over 3 mm 0; 18 bays
open; 12 drips, 0 contacts.

Guards moved: silhouette 0.9519 (was 0.9695, below the 0.968 limit) and web
IoU 0.9104 (was 0.9467, below the 0.945 limit). The orthographic gel mask shows
remaining ragged shoulder top-edge notches after the sheet was lowered onto
the ceiling; this is not a pass and is documented in PROGRESS.md. The 46 tests
pass with the new ceiling <= 0.2 mm assertions and right-hole length check.

Pictures: 14 `round32-*` images in `docs/missions/h1-58/views/` with captions
in `PROGRESS.md` and `views/INDEX.md`.
