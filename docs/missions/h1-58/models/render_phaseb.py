"""H1.58 phase B evidence: nine views per item, one rig, posted as each item ends.

Six product views plus three close-ups: the web, the hem (with its drips from
item 2 on) and a buckle. The rig is fixed so every item can be compared with
the one before it and with the six phase A baselines.

  python3 render_phaseb.py 1
  python3 render_phaseb.py 2 --form

`--form` builds the neutral grey torso, which item 4 introduces and every later
item keeps.
"""

import math
import os
import sys

import numpy as np

import build_vest
from lelu_render import Camera, render, save_png

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, "..", "views"))
W, H = 1200, 1500
TARGET = (0.0, -75.0, 8.0)
DIST = 1450.0


def cam(az, el, dist, target, fov=30.0):
    target = np.array(target, float)
    a, e = math.radians(az), math.radians(el)
    eye = target + dist * np.array([math.sin(a) * math.cos(e), math.sin(e),
                                    math.cos(a) * math.cos(e)])
    return Camera(eye, target, fov=fov)


def views():
    front_web = tuple(build_vest.point_u(-113.0, 118.0))
    front_drip = tuple(build_vest.point_u(-48.0, -24.0))
    seam_upper = tuple(build_vest.point_u(-245.0, 190.0))
    return [
        ("01-front", 0.0, 0.0, DIST, TARGET),
        ("02-rear", 180.0, 0.0, DIST, TARGET),
        ("03-left", -90.0, 0.0, DIST, TARGET),
        ("04-right", 90.0, 0.0, DIST, TARGET),
        ("05-three-quarter", 34.0, 10.0, DIST, TARGET),
        ("06-top", 0.0, 78.0, DIST, TARGET),
        ("07-closeup-web", 8.0, 4.0, 430.0, front_web),
        ("08-closeup-hem", 6.0, -8.0, 360.0, front_drip),
        ("09-closeup-buckle", -78.0, 2.0, 300.0, seam_upper),
    ]


def main(argv):
    item = argv[0] if argv and argv[0].isdigit() else "1"
    form = "--form" in argv
    print(f"[phase B item {item}] building{' with form' if form else ''}")
    mesh = build_vest.build(with_form=form).build()
    print(f"[phase B item {item}] {len(mesh.t):,} tris")
    only = [a for a in argv if a.isdigit() and a != item]
    for name, az, el, dist, target in views():
        if only and not any(name.startswith(o) for o in only):
            continue
        path = os.path.join(OUT, f"phaseb-{item}-{name}.png")
        img = render(mesh, cam(az, el, dist, target), W, H, ss=2,
                     label=f"phaseb {item} {name}")
        save_png(img, path)
        print(f"[phase B item {item}] {name} -> {path}")


if __name__ == "__main__":
    main(sys.argv[1:])
