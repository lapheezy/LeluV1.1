"""Build one product for the production pipeline and write its GLB.

  python pipeline_build.py --kind vest --out /tmp/model.glb
  python pipeline_build.py --kind pendant --out /tmp/model.glb

This is the procedural lane the pipeline calls when the three.ws Forge has no
key. It uses the part 2 forks in this folder: the measured torso, the variable
gel thickness and the transmission materials.
"""

import argparse
import os
import sys
import time

import build_pendant
import build_vest
from lelu_geometry import write_glb


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--kind", choices=["vest", "pendant"], required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args(argv)
    t0 = time.time()
    mesh = build_vest.build(with_form=True).build() if args.kind == "vest" else build_pendant.build().build()
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    write_glb(mesh, args.out, name=args.kind)
    stats = {"vest": build_vest.WEB_STATS}.get(args.kind, {})
    for name, st in stats.items():
        print(f"web {name}: coverage {st['cov']}, openings {st['openings']}, "
              f"thickness through {st['thick_mm']}")
    print(f"built {args.kind}: triangles {len(mesh.t):,} vertices {len(mesh.v):,} "
          f"parts {len(mesh.parts)} in {time.time() - t0:.1f} s")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
