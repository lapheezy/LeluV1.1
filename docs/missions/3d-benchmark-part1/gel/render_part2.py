"""Part 2: render the fixed products at the H1.58 rig.

Same 1600 x 2000, ss=2, fov 30 and the same cameras as render_views.py, so an
image can sit beside docs/missions/h1-58/views/ with nothing but the geometry
changed.

  python render_part2.py vest 01-front
  python render_part2.py vest 02-rear
  python render_part2.py pendant 05-closeup-bezel-emblem
"""

import math
import os
import sys
import time

import numpy as np

import build_pendant
import build_vest
from lelu_render import Camera, render, save_png

HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.path.abspath(os.path.join(HERE, "..", "shots"))
os.makedirs(SHOTS, exist_ok=True)
W, H = 1600, 2000


def cam(az, el, dist, target, fov=30.0):
    target = np.array(target, float)
    a, e = math.radians(az), math.radians(el)
    eye = target + dist * np.array([math.sin(a) * math.cos(e), math.sin(e),
                                    math.cos(a) * math.cos(e)])
    return Camera(eye, target, fov=fov)


VEST = {
    "01-front": (0, 0, 1085, (0, 168, 8)),
    "02-rear": (180, 0, 1085, (0, 168, 8)),
    "03-side": (90, 0, 1085, (0, 168, 8)),
    "04-three-quarter": (17, 8, 1085, (0, 168, 8)),
    "05-closeup-web": (24, 4, 330, (0, 168, 60)),
}
PENDANT = {
    "01-front": (0, 0, 105, (0, 24, 0)),
    "02-rear": (180, 0, 105, (0, 24, 0)),
    "05-closeup-bezel-emblem": (8, 2, 82, (0, 25, 0)),
    "06-closeup-bail-chain": (10, 20, 72, (0, 45, 0)),
}


def main(argv):
    what, name = argv[0], argv[1]
    t0 = time.time()
    if what == "vest":
        mesh = build_vest.build(with_form=True).build()
        view, tag = VEST, "vest"
    else:
        mesh = build_pendant.build().build()
        view, tag = PENDANT, "pendant"
    az, el, dist, tgt = view[name]
    print(f"built {what} {len(mesh.t):,} tris in {time.time() - t0:.1f} s")
    ss = 3 if (what == "pendant" and name == "05-closeup-bezel-emblem") else 2
    img = render(mesh, cam(az, el, dist, tgt), W, H, ss=ss, label=f"{what} {name}")
    out = os.path.join(SHOTS, f"part2-{tag}-{name}.png")
    save_png(img, out)
    print(f"wrote {out} in {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main(sys.argv[1:])
