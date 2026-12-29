#!/usr/bin/env python3
"""D62 STEP read-back renders: tessellate the 31 solids in vest-assembly-d62.step and render front + 3q."""
from __future__ import annotations
import json, os, sys, time
import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import common
common.prepare_native_libs()
from OCP.STEPControl import STEPControl_Reader
from OCP.IFSelect import IFSelect_RetDone
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_SOLID, TopAbs_FACE, TopAbs_REVERSED
from OCP.TopoDS import TopoDS
from OCP.TopLoc import TopLoc_Location
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.BRep import BRep_Tool
from OCP.BRepGProp import BRepGProp
from OCP.GProp import GProp_GProps

import render_worker
import render_d43 as R
import render_d60 as R60
from render_d61 import render_cam, bar_label, BEAD_BASE


def main():
    t0 = time.time()
    out = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d62")
    pics = os.path.join(out, "pics")
    os.makedirs(pics, exist_ok=True)
    step = os.path.join(out, "vest-assembly-d62.step")
    reader = STEPControl_Reader()
    status = reader.ReadFile(step)
    assert status == IFSelect_RetDone, f"STEP read failed {status}"
    reader.TransferRoots()
    shape = reader.OneShape()
    solids = []
    exp = TopExp_Explorer(shape, TopAbs_SOLID)
    while exp.More():
        solids.append(TopoDS.Solid(exp.Current()))
        exp.Next()
    print("read-back solids", len(solids), "in", round(time.time() - t0, 1), "s", flush=True)
    assert len(solids) == 31
    # volumes to identify the shell (largest solid)
    vols = []
    for s in solids:
        p = GProp_GProps()
        BRepGProp.VolumeProperties_s(s, p)
        vols.append(p.Mass())
    shell_i = int(np.argmax(vols))
    parts = []
    for i, s in enumerate(solids):
        BRepMesh_IncrementalMesh(s, 0.45, False, 0.30, True)
        verts = []
        tris = []
        off = 0
        fexp = TopExp_Explorer(s, TopAbs_FACE)
        while fexp.More():
            face = TopoDS.Face(fexp.Current())
            loc = TopLoc_Location()
            tri = BRep_Tool.Triangulation_s(face, loc)
            if tri is not None:
                trsf = loc.Transformation()
                n = tri.NbNodes()
                for k in range(1, n + 1):
                    p = tri.Node(k).Transformed(trsf)
                    verts.append((p.X(), p.Y(), p.Z()))
                rev = face.Orientation() == TopAbs_REVERSED
                for k in range(1, tri.NbTriangles() + 1):
                    a, b, c = tri.Triangle(k).Get()
                    if rev:
                        b, c = c, b
                    tris.append((a - 1 + off, b - 1 + off, c - 1 + off))
                off += n
            fexp.Next()
        if tris:
            parts.append((np.asarray(verts, float), np.asarray(tris, int)))
        print("solid", i, "verts", len(verts), "tris", len(tris), "vol", round(vols[i], 1), flush=True)
    # union vertices append into one mesh for rendering, with per-part face colours
    meshes = []
    for i, (v, f) in enumerate(parts):
        import trimesh
        m = trimesh.Trimesh(vertices=v, faces=f, process=False)
        meshes.append((m, i == shell_i))
    allv = np.vstack([np.asarray(m.vertices, float) for m, _ in meshes])
    bounds = {"min": [round(float(x), 3) for x in allv.min(axis=0)],
              "max": [round(float(x), 3) for x in allv.max(axis=0)]}
    info = {"step": "D62", "source_step": os.path.relpath(step, ROOT), "solids_read_back": len(solids),
            "tessellated_solids": len(parts), "shell_solid_index": shell_i,
            "shell_volume_mm3": round(float(vols[shell_i]), 1),
            "bead_volume_sum_mm3": round(float(sum(v for i, v in enumerate(vols) if i != shell_i)), 1),
            "triangles": int(sum(len(m.faces) for m, _ in meshes)), "bounds_mm": bounds,
            "px_per_mm": 4.0, "pictures": []}
    views = {
        "front": render_worker._camera("front", None, None, up_axis="z"),
        "three-quarter": render_worker._camera(None, azimuth=35.0, elevation=10.0, up_axis="z"),
    }
    W, H, PPM = 2400, 2800, 4.0
    cz = float((bounds["min"][2] + bounds["max"][2]) / 2.0)
    for name, cam in views.items():
        layers = []
        for m, is_shell in meshes:
            col = R.GEL_BASE if is_shell else BEAD_BASE
            layers.append((m, R60.shade_smooth(m, *cam, col)))
        img, painted = render_cam(layers, cam, PPM, W, H, cx=0.0, cz=cz)
        sub = ("STEP read-back, 31 named solids  |  1 gel shell (green) + 30 beads (gold)  |  no STL used for render  |  4.0 px/mm"
               if name == "front" else
               "STEP read-back, 31 named solids  |  azimuth 35 deg elevation 10 deg  |  no STL used for render  |  4.0 px/mm")
        img = bar_label(img, f"D62 STEP READ-BACK — {name}", sub, PPM)
        p = os.path.join(pics, f"step8d62-step-readback-{name}.png")
        cv2.imwrite(p, cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
        info["pictures"].append(os.path.relpath(p, ROOT))
        print("wrote", p, "painted", painted, flush=True)
    info["seconds"] = round(time.time() - t0, 1)
    json.dump(info, open(os.path.join(out, "step-readback-render-d62.json"), "w"), indent=2)
    print(json.dumps(info, indent=1))


if __name__ == "__main__":
    main()
