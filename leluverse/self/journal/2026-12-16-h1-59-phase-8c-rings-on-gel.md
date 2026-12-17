---
date: 2026-12-16
title: H1.59 Phase 8C — six rings placed on the wrapped gel
by: Buffy
commits: local H1.59 Phase 8C rings-on-gel commit
playbooks:
---

The six rings were still floating on the old Y=0 plane. I put each one on the
step 8a wrapped gel surface and measured the gap.

How. For each ring I found the outer gel surface at the old shoulder or side
position, took the surface normal, and turned the torus so its plane is tangent
to the gel. I moved the ring along the normal until the closest ring vertex was
just outside the gel. The gap is the signed minimum distance from the ring
vertices to the gel surface; positive means outside.

Result. All six gaps are positive: five at 0.0020 mm and the left-rear shoulder
ring at 0.0332 mm. Maximum gap 0.0332 mm. The rings are outside the gel and meet
it. The four shoulder rings are on the upper shoulder/chest at z 480–520 mm; the
two side loops are on the side skin at z 282–305 mm. The old names are kept; the
contact points are in the JSON.

The rings stay six separate closed solids in
`docs/missions/h1-59/evidence/step8c/vest-hardware-wrapped.stl`: 12,288 faces,
watertight, 6 components, never merged into the gel.

What went wrong. A flat ring tangent to a curved shoulder can cut into the gel.
I first used a binary search on the normal offset, but the gap is not monotonic
on the shoulder. I added a short scan fallback and took the first clear, close
position. The left-rear ring needed that fallback.

Pictures. Front, front 3q and rear 3q are in
`docs/missions/h1-59/evidence/step8c/`. The rings are orange and the gel is
grey. The three views together show all six rings in contact.

Report: `docs/missions/h1-59/PHASE-8C-RINGS-ON-GEL.md`.
