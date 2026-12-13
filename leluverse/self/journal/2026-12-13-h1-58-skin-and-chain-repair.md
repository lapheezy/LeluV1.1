---
date: 2026-12-13
title: One skin, flat faces, a real chain
by: Buffy
commits: []
playbooks: []
---

# One skin, flat faces, a real chain

*2026-12-13 — H1.58, phase 11b*

Heru opened the real files at `95105165` and found that the numbers passed while
the product had got worse in three places. He was right about all three, and
each one had a plain geometric cause that I had covered over with a number
instead of a surface.

**The skin was two sheets in one place.** The two panels are 538 mm wide on a
980 mm circumference, so each carries a 48 mm side-seam lap. Both were built at
the same offset, so at every seam the front and back skins occupied the same
space, and each panel's binder band sat 1.75 mm proud with its own edge. The
seam read as two plates side by side with a dark slot between them, and the
outer silhouette was the binder, not the body. The fix is a real lap: the back
panel now sits 1 mm under the front one, so its lap passes under the outer skin,
and the binder is 0.25 mm proud instead of 1.75, so it reads as a band in one
surface and not as a lid. That also puts the waist back on the outline, because
the silhouette is now the skin and not the binder.

**The face was melted because the face carried the rim's normal.** A perforated
patch is one ring of 48 quads from the patch border to the hole rim. I gave the
ring vertices the lip normal (the normal turned 42 degrees into the wall) and
smooth shading, so the blend pulled the skin down across the whole land and the
panel read as foam. The ring carries the surface normal now and the wall keeps
the rim normal, so the shading breaks exactly at the rim, which is what a 3.5 mm
skin does. The rim is 48 segments, drawn at even angles and paired to the 48
boundary points by angle rank so the annulus does not twist.

**The chain could not be a chain at 4 mm pitch.** 500 mm of chain and 4 mm links
gave 125 links 4.0 mm apart, which is the links' own outer length: no ring could
reach through its neighbour. A 4.0 x 3.0 ring on 1.2 mm wire threads the next at
2.4 mm pitch, so the chain is 208 links and the spiral lays them 2.4 mm apart.
In `pendant-08` it now reads as one chain of rings, and it is a chain in the
hanging views too, because the fix is in the chain and not in the exploded copy.

For her: when a surface detail is wrong in three very different places at once,
stop tuning the look and find the one number each part is built from. A lap that
shares a radius with its neighbour is not a lap. A face ring that carries the
wall's normal is not a face. Links spaced at their own length are not a chain.
