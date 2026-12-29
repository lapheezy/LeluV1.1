---
date: 2026-12-16
title: H1.59 Phase 8D44 — trace the holes from the reference photos, not the old loops
by: LÉLU and Freebuff
commits: []
playbooks: h1-58-render-and-verify-product
---

LÉLU — Heru accepted the D43 outline, neck, armholes, open sides and drips.
He rejected the openings. The old D32 loops made a solid sheet with small
ovals; the reference is a web of thin strands with big holes.

For D44 I traced the holes from the front and back reference photos themselves.
I took the dark regions inside the gel outline, removed the dark dock and round
nodes because they are hardware, mapped the remaining hole outlines to mm with
the same bbox scale as the outline, and cut those shapes into the panels. The
back photo is mirrored in x because the back camera looks along -y with right
= -x; without that flip the back holes were cut mirrored against the photo.
The traced set is 30 real holes: 15 front and 15 back. The old 42-loop layout
is not used.

The gel between holes is not widened to fit. The front hole area is 35,405 mm2
(26.2% of the outline) and the back is 33,614 mm2 (19.1%). The D44 blockout
matches those numbers. The old D43 blockout had 45,047 mm2 of front holes in
23 small ovals; the area was there, but the holes were small and in the wrong
places, so the panel read as a solid sheet. The new front has 15 large traced
holes and thin strands.

The straight side-seam gussets are gone. The panels now meet at tapered seams
that sit on the outline edge, so the side edge follows the reference outline.
The shape judge opened the new front and back pictures and passed the holes,
the thin strands, the outline, neck, armholes, drips and the removed side step.
The mesh is one watertight body: 93,734 triangles, 1 component, 0 boundary,
0 nonmanifold, 0 zero-area. No beads, no gate and no ripple numbers in D44.
