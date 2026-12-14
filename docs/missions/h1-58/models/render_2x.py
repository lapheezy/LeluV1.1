"""H1.58 B2 round 9: the front view at twice the resolution, for the void count.

    python3 render_2x.py

The harness counts an opening as a void of at least 0.0016 of the frame. At
1200 x 1500 a pinhole can be one pixel wide and count; at 2400 x 3000 the same
pinhole covers four pixels and is measured, not guessed. Nothing else changes:
same camera, same form, same lighting.
"""
import build_vest as bv
from lelu_render import render, save_png

m = bv.build(with_form=True).build()
cam = bv.camera(2400, 3000)
img = render(m, cam, 2400, 3000, ss=2, background=("grad", 0.82, 0.90))
save_png(img, "../views/phaseb-24-01-front-2x.png")
print("wrote ../views/phaseb-24-01-front-2x.png")
