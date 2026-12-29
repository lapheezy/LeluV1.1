"""Part 2: build the fixed vest and pendant, export GLBs, reopen and measure.

Run:
  python export_part2.py vest      # build, write, reopen, report
  python export_part2.py pendant

The measure step reads the file back from disk: a GLB parsed twice (trimesh and
the JSON chunk) so the triangle, vertex and material numbers are the ones in the
file, not the ones in memory before the write.
"""

import json
import os
import struct
import sys
import time

import numpy as np

import build_pendant
import build_vest
from lelu_geometry import write_glb

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.abspath(os.path.join(HERE, "..", "models"))
SHOTS = os.path.abspath(os.path.join(HERE, "..", "shots"))
os.makedirs(MODELS, exist_ok=True)
os.makedirs(SHOTS, exist_ok=True)


def glb_json(path):
    with open(path, "rb") as fh:
        magic, ver, total = struct.unpack("<III", fh.read(12))
        assert magic == 0x46546C67, "not a GLB"
        clen, ctype = struct.unpack("<II", fh.read(8))
        return json.loads(fh.read(clen))


def measure(path):
    import trimesh
    g = glb_json(path)
    scene = trimesh.load(path, force="scene")
    tris = sum(len(m.faces) for m in scene.geometry.values())
    verts = sum(len(m.vertices) for m in scene.geometry.values())
    mats = [m.get("name", "?") for m in g.get("materials", [])]
    trans = [m.get("name") for m in g.get("materials", [])
             if "KHR_materials_transmission" in (m.get("extensions") or {})]
    return dict(
        path=os.path.relpath(path, os.path.dirname(HERE)),
        bytes=os.path.getsize(path),
        triangles=int(tris), vertices=int(verts),
        mesh_objects=len(scene.geometry),
        materials=mats,
        transmission_materials=trans,
        extensions=g.get("extensionsUsed", []),
        alpha_blend=[m.get("name") for m in g.get("materials", [])
                     if m.get("alphaMode") == "BLEND"],
        trimesh_watertight=bool(all(m.is_watertight for m in scene.geometry.values())),
        bounds_mm=[round(float(x), 1) for x in
                   np.ptp(np.concatenate([m.vertices for m in scene.geometry.values()]), axis=0)],
    )


def main(argv):
    what = argv[0] if argv else "vest"
    t0 = time.time()
    if what == "vest":
        mesh = build_vest.build(with_form=True).build()
        out = os.path.join(MODELS, "part2-vest-new.glb")
    elif what == "pendant":
        mesh = build_pendant.build().build()
        out = os.path.join(MODELS, "part2-pendant-new.glb")
    else:
        raise SystemExit("use vest or pendant")
    print(f"built {what}: {len(mesh.t):,} tris, {len(mesh.v):,} verts, "
          f"{time.time() - t0:.1f} s")
    write_glb(mesh, out, name=what)
    print(f"wrote {out} {os.path.getsize(out):,} B")
    m = measure(out)
    print(json.dumps(m, indent=2))
    with open(os.path.join(SHOTS, f"part2-{what}-glb.json"), "w") as fh:
        json.dump(dict(build_seconds=round(time.time() - t0, 2),
                       in_memory=dict(triangles=int(len(mesh.t)),
                                      vertices=int(len(mesh.v)),
                                      parts=len(mesh.parts),
                                      materials=sorted({int(x) for x in mesh.m})),
                       file=m), fh, indent=2)
    return m


if __name__ == "__main__":
    main(sys.argv[1:])
