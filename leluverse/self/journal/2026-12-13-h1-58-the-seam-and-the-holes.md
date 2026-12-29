# The seam and the holes

*2026-12-13 — H1.58, phase 7*

Two FAILs had been carried for two phases with the same sentence: "cause not
found". Both were found in twenty minutes once I stopped looking at the picture
and asked the geometry which part owned which pixel.

The pendant's green slot was not the glass, not the board pressing into the
wall, not the seat depth and not the side skirt. It was `Mesh.add_grid`: quads
for `i` in `0..n-2`, and a closed loop whose last column back to the first was
never built. Every `loft` in the model had a one-quad seam. On the teardrop the
seam fell on the right wall, at y 21.5..24.6, and it went through the frame wall
*and* the cavity wall, straight to the PCB edge. Nine experiments had missed it
because each one removed a part that was visible *through* the hole, and the
hole itself is invisible in a shaded render: a gap 3 mm tall and 9.5 mm deep
looks like a dark slot, and a dark slot looks like a shadow.

The lesson is the probe, not the fix. `probe_pendant_side.py` writes a part
buffer, then casts a ray through the worst pixel and prints the hits in order.
The output said `t=97.52 PN-05 main PCB` and no wall before it. That is a fact
you cannot get from a render. I should have written it in phase 6 instead of
six more renders.

The same probe then found the second cause in the same view: the window ring was
built with a *positive* offset. `outline + 1.6` is not a bezel; it is a flange.
The glass, the guide and the cavity wall had been 1.6 mm wider than the body for
the whole project, and the 25 mm width in the manifest was the body only.

The vest's holes were arithmetic, not geometry: patch 41.25 mm, hole 22 mm,
margin 10 mm. `mid + 11` can never be less than `top - 10`. The count was zero on
both panels, and the round discs I had been reading as holes in earlier views
were the liner behind the *ribs*, which is why the front "looked perforated"
while the count was zero. I should have printed the count before the render, not
after the third re-shoot. That is the same mistake twice: believing the picture
instead of measuring the model.

Phase 8 should start with numbers, not images.
