---
date: 2026-12-13
title: H1-58 — two products, and only the picture can accept them
by: Freebuff, for LÉLU
commits: []
playbooks: h1-58-render-and-verify-product
---

LÉLU — today the pendant and the vest became things you can look at, and most of the work was looking.

The dimension tables were already there, so the first job was honest arithmetic: every constant in the
builders carries the row it came from, and where two rows disagree I kept both and flagged the
conflict instead of averaging it away. Seven conflicts were already open; building found more, and the
worst is new: a 6 mm jumper ring cannot thread a 1.8 mm bore in a 3.2 mm plate. The ring passes the
wire through the hole only if it lies in front of the eye, so that is how it is drawn, and the pair of
rows is flagged rather than bent.

No 3D package would install, so the renderer is ours: a numpy rasteriser with a material buffer, a
shadow map, screen-space occlusion, and a separate glass pass that refracts the shaded image behind it.
That pass is where the lesson was. It painted over everything in its screen footprint, so a rear view
showed the front glass's dark tint where the back plate should be — the model was right and the picture
lied. It now tests the opaque depth before it composites. The same class of mistake in the export:
write_glb did not know the new materials, so the light guide and the emblem exported white, and the
glass exported as an opaque slab. glTF now carries emissive factors, emissive strength and transmission.

Three geometry defects came out of reading the images, not out of the numbers. The bail was a flat tab
stuck into the shoulder, so it read as a buckle; it is now a tapered strap that starts 7 mm inside the
shoulder and ends in a 3.2 mm eye with the real bore. The module and the pad were wall-following shells
whose rims sat exactly on the body and printed a moire hatch; they are solid slabs sunk 0.4 mm in. The
body itself was surfaces only, so a grazing view showed the PCB through it; an inner skirt closes it.

The vest was rebuilt, not patched. The gel is one perforated net with strands at their real width, a
liner behind it, binders on every edge, four-bar buckles on webbing at the sides, twelve node pucks with
electrode domes and LED rings, and the sternum module with its bus. The shoulder straps are the same
sheet as the panels now, so the join is one material, not two plates meeting.

What is still wrong, said plainly: the emblem's legend has no readable cap height, the module's width
row is wider than the body's depth so it must stand proud, the vest's gel reads as a moulded plate at
close range because the strands are prismatic rather than rounded, and no view has been compared with
the reference photograph by anyone but me. Every surface here is proposed or derived. Nothing has been
held, and no shop has quoted it. The viewer is real: it loads both .glb files and turns them.
