---
date: 2026-12-16
title: H1.59 Phase 8D37 — bead volume fix
by: Buffy
commits: local H1.59 Phase 8D37
playbooks:
---

The D35 beads were all 28–42 mm3 because the tube faces connected the top
ring to the outer base ring, and the outer ring was scaled from the centre.
That made a twisted band with a thin wall, not a tube.

I rebuilt the tube with four correct rings: base, top, outer top, outer base.
The outer ring is offset 1.5 mm along each point's local in-plane outward
normal. The bead set is now 42,290.1 mm3, each bead is 228–3,227 mm3, and
every volume is within 20 percent of perimeter × 1.5 × 4. The gate passes:
42 beads, 43 bodies, watertight, minimum gap 0.0666 mm.
