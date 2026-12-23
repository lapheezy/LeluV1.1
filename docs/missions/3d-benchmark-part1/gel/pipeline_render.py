"""Render one product for the production pipeline: preview, then final.

  python pipeline_render.py --kind vest --size preview --out /tmp/preview.png
  python pipeline_render.py --kind vest --size final   --out /tmp/final.png

Preview is 800 x 1000 at one sample per pixel; final is 1600 x 2000 at two.
Same camera, same light. The pipeline times the two passes separately.
"""

import argparse
import math
import os
import sys
import time

import numpy as np

import build_pendant
import build_vest
from lelu_render import Camera, render, save_png

SIZES = {"preview": (800, 1000, 1), "final": (1600, 2000, 2)}

# the H1.58 rig, kept so a pipeline image sits beside an H1.58 image unchanged
VIEW = {
    "vest": (17.0, 8.0, 1085.0, (0.0, 168.0, 8.0)),
    "pendant": (20.0, 6.0, 82.0, (0.0, 25.0, 0.0)),
}


def cam(az, el, dist, target, fov=30.0):
    t = np.array(target, float)
    a, e = math.radians(az), math.radians(el)
    eye = t + dist * np.array([math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)])
    return Camera(eye, t, fov=fov)


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--kind", choices=["vest", "pendant"], required=True)
    ap.add_argument("--size", choices=["preview", "final"], required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args(argv)
    w, h, ss = SIZES[args.size]
    t0 = time.time()
    mesh = build_vest.build(with_form=True).build() if args.kind == "vest" else build_pendant.build().build()
    az, el, dist, target = VIEW[args.kind]
    img = render(mesh, cam(az, el, dist, target), w, h, ss=ss, label=f"{args.kind} {args.size}")
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    save_png(img, args.out)
    print(f"rendered {args.kind} {args.size} {w}x{h} ss={ss} in {time.time() - t0:.1f} s")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
