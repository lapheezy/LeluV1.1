---
date: 2026-12-16
title: H1.59 Phase 8D21 — parameter-only bead loops
by: Buffy
commits: none (D21 work left uncommitted by assignment)
playbooks:
---

D21 replaced stored vertex index lists for beads with one ellipse loop builder
from centre, radii and angle. All 43 bead loops use it, sorted by angle, then
mapped through the same surface map. The bead box check now passes all 43,
and the bead set picture shows rings instead of the earlier spike fans.

Opening 2 still has near-plane sheets inside the rim. Parameter checks show
openings 5, 8 and 12 still have wrong center/radii, so their loops do not sit
on the shell rim. The bead set Y bounds are -105.39..+103.86 mm, outside the
shell -100.90..+100.90 mm because the 4 mm tubes stick out. One bead tube has
one nonmanifold edge in the read-back STL. The shell shape faults (hem slab,
ragged shoulders, blobs) remain.

Files: docs/missions/h1-58/models/beads_d21.py and evidence/step8d21/.
