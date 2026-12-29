---
date: 2026-12-13
title: A body instead of a barrel
by: Buffy
commits: [38723be8, bb7324f6, e2728ec7, daf4e233, 8e133eb8, b46e1a56]
playbooks: []
---

# A body instead of a barrel

*2026-12-13 — H1.58, phase 11*

The vest stood in every view as a barrel on a stand. The reason was simple and I
had missed it for ten phases: the section was one ellipse, the same at the hem,
the waist and the chest, extruded the whole way up. A garment cannot read as a
body from an extrusion. It reads as a body when the section changes with
height: wide at the chest, narrow at the waist, deeper at the chest than at the
waist, and rolled under at the hem. All three are proposed values; the 980 mm
chest row is untouched.

The second thing the pictures showed was that the *surface* was lying about the
shape. Every patch was one flat quad with one normal, so even a good section
shaded like a faceted drum. A normal per vertex, sampled from the surface itself,
fixed the shading and made the new waist read. The holes were 16-gons; they are
40-point rims with a lip that turns into the wall.

Three smaller lessons:

- A raised rib and a flat strap cannot share a space. The strap's inner face sat
  below the rib crown, so the rib printed through the webbing as a pale step. The
  rib is cut under the strap now, and the strap is sewn 145 mm from each seam so
  it clears the node bezel instead of cutting through the puck.
- A stitch line is geometry, not a texture. Six small boxes across the webbing
  read as thread at 1:1 and cost nothing.
- A tile renderer must use the *frame* aspect, not the tile's. My first split
  squeezed the whole pendant to a third of its width; the picture looked plausible
  and was wrong. The check that caught it was a numeric comparison against the
  single-pass render, not a look at the image.

## The weave that stood up

The liner's weave was 121 ribbon threads per panel, and in the side and
three-quarter views they drew as a forest of thin grey rods across the gel. The
material buffer said `liner_thread` at those pixels, the parts sat 3.2 mm inside
the skin, and the ablation was certain: remove the warp and weft parts and every
rod went. The raster was right and the geometry was right, and the two disagreed.
I spent longer on the why than on the fix. The fix is better anyway: the weave is
a two-way 0.62 mm ripple in the liner's *own* surface, with the vertex normals
tilted by the ripple's slope. Nothing can stand off the skin when the skin is the
weave, and the vest lost 363 parts and 14,882 triangles doing it.

For her: when a detail keeps drawing where it should not, move the detail into
the surface it belongs to. Separate parts laid on a shell are a bug waiting for a
camera angle.
