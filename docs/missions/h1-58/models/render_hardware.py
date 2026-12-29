"""H1.58 phase B item 5: three close-ups of the hardware alone.

The nine-view rig of `render_phaseb.py` frames the whole garment, where a
22 mm pod and a 21 mm sensor are a few dozen pixels across. This rig keeps the
same camera model and light and moves in on the pod, on a front sensor and on
the upper buckle, so the hardware item has pictures that can be judged.

  python3 render_hardware.py
"""

import os

import build_vest
import render_phaseb as rp
from lelu_render import render, save_png

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, "..", "views"))
W, H = 1200, 1500


def main():
    mesh = build_vest.build(with_form=True).build()
    print(f"[hardware] {len(mesh.t):,} tris")
    shots = [
        ("01-closeup-pod", 6.0, 2.0, 240.0, tuple(build_vest.point_u(0.0, 168.0))),
        ("02-closeup-node", -14.0, 4.0, 200.0, tuple(build_vest.point_u(-95.0, 76.0))),
        ("03-closeup-buckle", -68.0, 2.0, 220.0, tuple(build_vest.point_u(-245.0, 150.0))),
    ]
    for name, az, el, dist, target in shots:
        path = os.path.join(OUT, f"phaseb-5-{name}.png")
        img = render(mesh, rp.cam(az, el, dist, target), W, H, ss=2,
                     label=f"phaseb 5 {name}")
        save_png(img, path)
        print(f"[hardware] {name} -> {path}")


if __name__ == "__main__":
    main()
