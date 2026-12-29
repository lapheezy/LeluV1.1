---
date: 2026-12-21
title: "H1-59 P206 pendant emblem from photo band as sharp polygons"
by: Freebuff
commits: ["d6115e15", "d53b0666"]
playbooks: ["h1-59-fast-cad-loop"]
---

P206 built the pendant emblem directly from the committed photo-band emblem mask. The job took the mask contours with holes, simplified them with approxPolyDP at epsilon 0.02 mm, converted to mm in the P202 frame, and extruded the sharp polygons as square-top straight-side bodies. The emblem render is flat emissive with glow and bloom off, rendered at 40 px/mm. Render/job/STL commit is d6115e15; report commit is d53b0666. Job pass is True: IoU 0.9426, worst edge ramp 1.175 px, all seven named features 100% covered, symmetry 0.03853 mm, watertight with 0 open and 0 non-manifold edges, margin 2.35 mm, glass luminance 24.3. Next time, measure edge ramps perpendicular to the edge and ignore polygon corner points so staircase pixels do not inflate the ramp.
