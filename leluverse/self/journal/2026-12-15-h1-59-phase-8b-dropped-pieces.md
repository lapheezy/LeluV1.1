---
date: 2026-12-15
title: H1.59 Phase 8B — three dropped step 5 pieces traced and fixed
by: Buffy
commits: local H1.59 Phase 8B dropped-pieces commit
playbooks:
---

The old flat step 5 union dropped three pieces: 9,168, 1,540 and 6 faces. I
reproduced the union from `vest-solid.stl` and the 43 bead tubes and split it
before the drop.

What they were. The 9,168-face piece was the whole front bay 8 bead tube: the
old `add_beads()` scaled the front cutter path by TAPER and put it on the fixed
Y=-half plane, so the tube fell inside the neighbouring bay 2 hole and missed
the solid. The 1,540-face piece was the back bead of shoulder hole 5: TAPER was
applied twice to coords already in tapered-face coordinates, moving the bead
from [130..156, 429..437] to [103..125, 400..407]. The 6-face piece was a
zero-volume boolean micro-shell near (-15.6, -0.7, 109.5), not a bead.

Fix. `add_beads()` now uses raw cutter XZ coords and `pillow_surface_depth()`
to place each bead on the real tapered skin; `tube_mesh()` accepts per-point
depth. The union removes only sub-1e-4 mm3 micro-shell debris before splitting.
Before: raw union 508,292 faces, 4 parts, dropped 9,168/1,540/6. After: raw
union 556,496 faces, then 10 debris faces cleaned, final 556,486 faces, 1
component, 0 dropped. The fixed solid is watertight, volume 1,186,195.2 mm3.

Wrapped build. Step 8a wrapped-back STL splits into 1 component (218,250
faces) and its report has no dropped chips; the drops were only in the old
flat bead union.

Evidence: `docs/missions/h1-59/evidence/step8b/` (dropped-pieces.json,
fixed-union.json, fixed STL, front and 3q PNGs); report
`docs/missions/h1-59/PHASE-8B-DROPPED-PIECES.md`.
