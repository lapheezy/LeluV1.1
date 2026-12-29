"""H1.58 phase A baseline: six views per product at 594ea37f, one rig.

The point of this file is comparability. Every view of a product uses the same
target, the same distance, the same 30 degree lens and the same 1200 x 1500
frame, so a front and a rear can be laid side by side without rescaling.

Axes: X right, Y up, Z toward the viewer. Front is +Z (azimuth 0).
  left  = the camera stands at -X, the side the pendant's own sensor pad is on
  right = the camera stands at +X, the side its module is on
  top   = the camera looks straight down -Y, with +Z up in the frame

The pendant rig frames the whole necklace, body and chain loop, so its body is
small in the frame. That is deliberate: a 500 mm loop and a 40 mm body cannot
share a tight frame, and the reference view set this is compared against is of
the product, not of a crop.

Run:  python3 render_baseline.py pendant
      python3 render_baseline.py vest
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
OUT = os.path.abspath(os.path.join(HERE, "..", "views"))
W, H = 1200, 1500
FOV = 30.0

VIEWS = [
    ("01-front", 0.0, 0.0, (0.0, 1.0, 0.0)),
    ("02-rear", 180.0, 0.0, (0.0, 1.0, 0.0)),
    ("03-left", -90.0, 0.0, (0.0, 1.0, 0.0)),
    ("04-right", 90.0, 0.0, (0.0, 1.0, 0.0)),
    ("05-three-quarter", 35.0, 12.0, (0.0, 1.0, 0.0)),
    ("06-top", 0.0, 90.0, (0.0, 0.0, 1.0)),
]

RIG = {
    "pendant": dict(target=(0.0, 128.0, 0.0), dist=520.0),
    "vest": dict(target=(0.0, 168.0, 8.0), dist=1085.0),
}


def camera(az_deg, el_deg, up, target, dist):
    target = np.array(target, float)
    a, e = math.radians(az_deg), math.radians(el_deg)
    eye = target + dist * np.array([math.sin(a) * math.cos(e), math.sin(e),
                                    math.cos(a) * math.cos(e)])
    return Camera(eye, target, up=up, fov=FOV)


def main(argv):
    which = argv[0] if argv else "pendant"
    if which not in RIG:
        raise SystemExit("name one product: pendant or vest")
    rig = RIG[which]
    t0 = time.time()
    print(f"[{which}] building")
    mesh = (build_pendant.build().build() if which == "pendant"
            else build_vest.build().build())
    print(f"[{which}] {len(mesh.t):,} tris, {time.time() - t0:.0f} s")
    for name, az, el, up in VIEWS:
        path = os.path.join(OUT, f"baseline-{which}-{name}.png")
        t1 = time.time()
        img = render(mesh, camera(az, el, up, rig["target"], rig["dist"]),
                     W, H, ss=2, label=f"baseline {which} {name}")
        save_png(img, path)
        print(f"[{which}] {name} {time.time() - t1:.0f} s -> {path}")
    print(f"[{which}] done in {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main(sys.argv[1:])
