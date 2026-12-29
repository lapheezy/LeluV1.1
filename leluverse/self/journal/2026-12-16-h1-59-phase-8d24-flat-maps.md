---
date: 2026-12-16
title: H1.59 Phase 8D24 — flat cover and depth maps
by: Buffy
commits: local H1.59 Phase 8D24 WIP
playbooks:
---

I built the cover map C and depth map R on a 1 mm (u,z) grid over the shell
triangles. C marks columns that hold material; R stores the largest radial
distance of material in each column. Both maps are saved as PNG so the gel
shape and the missing surface can be checked visually.

The loop extraction, bead rebuild and gate come next. The previous rounds
failed because the code for the flat maps was not written. This step puts the
maps on disk before any loop or bead is touched.
