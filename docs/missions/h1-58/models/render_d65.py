#!/usr/bin/env python3
"""D65 renders: 30 beads rebuilt on the repaired D65 shell, assembly front/back/3q, one 8 px/mm close-up."""
from __future__ import annotations
import json, os, sys
import cv2
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import render_d43 as R
import render_d60 as R60
import render_worker

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65")
PICS = os.path.join(OUT, "pics")
PPM4 = 4.0; W4, H4 = 2400, 3000; CZ4 = 327.5
BEAD_BASE = np.array([255.0, 196.0, 70.0])


def render_cam(meshes, cam, ppm, W, H, cx=0.0, cz=CZ4):
    allv, allf, allc, off = [], [], [], 0
    for mesh, colour in meshes:
        v = np.asarray(mesh.vertices, float); f = np.asarray(mesh.faces, int)
        allv.append(v); allf.append(f + off); allc.append(colour); off += len(v)
    verts = np.vstack(allv); faces = np.vstack(allf); colours = np.vstack(allc)
    forward, right, up = cam
    local = verts - np.array([cx, 0.0, cz])
    sx = (local @ right) * ppm + W / 2.0
    sy = H / 2.0 - (local @ up) * ppm
    depth = local @ forward
    return render_worker._rasterise(np.stack([sx[faces], sy[faces]], axis=-1),
                                    (depth[faces[:, 0]], depth[faces[:, 1]], depth[faces[:, 2]]),
                                    colours, W, H)


def bar_label(img, title, sub, ppm):
    bar = np.full((84, img.shape[1], 3), 24, dtype=np.uint8)
    cv2.putText(bar, title, (20, 36), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (245, 245, 245), 2, cv2.LINE_AA)
    cv2.putText(bar, sub, (20, 68), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (205, 205, 205), 1, cv2.LINE_AA)
    bar_px = int(round(100.0 * ppm)); y0 = img.shape[0] - 34
    scale = max(1, int(round(ppm / 4.0)))
    cv2.line(img, (28, y0), (28 + bar_px, y0), (255, 255, 255), 3 + scale)
    for k in range(0, 101, 20):
        xx = 28 + int(round(k * ppm)); cv2.line(img, (xx, y0 - 9), (xx, y0 + 7), (255, 255, 255), max(1, scale))
    cv2.putText(img, "100 mm", (28 + bar_px + 16, y0 + 7), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (235, 235, 235), 2, cv2.LINE_AA)
    return np.vstack([bar, img])


def main():
    rep = json.load(open(os.path.join(OUT, "beads-d65-report.json")))
    body_rep = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d64/body-d64.json")))
    loops = {l["id"]: l for l in json.load(open(os.path.join(OUT, "loops-d65.json")))["loops"]}
    prof = {k: np.asarray(v, float) for k, v in body_rep["profile"].items()}
    shell = trimesh.load(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65/vest-body-d65.stl"), force="mesh")
    beads = trimesh.load(os.path.join(OUT, "beads-d65.stl"), force="mesh", process=False)
    body = R60.body_mesh_d45(prof, shrink=6.0)
    info = {"step": "D65", "px_per_mm": PPM4, "closeup_px_per_mm": 8.0,
            "outline_mark": "none", "hole_mark": "none", "pictures": [], "closeup_cameras": {}}
    views = {
        "front": render_worker._camera("front", None, None, up_axis="z"),
        "back": render_worker._camera("back", None, None, up_axis="z"),
        "three-quarter": render_worker._camera(None, azimuth=35.0, elevation=10.0, up_axis="z"),
    }
    # bead set alone front/back: show the 15 front beads in the front view and 15 back beads in the back view
    def side_mesh(mesh, sgn):
        ff = np.asarray(mesh.faces, int); vv = np.asarray(mesh.vertices, float)
        keep = (mesh.triangles_center[:, 1] * sgn > 0)
        used, inv = np.unique(ff[keep], return_inverse=True)
        return trimesh.Trimesh(vertices=vv[used], faces=inv.reshape(-1, 3), process=False)
    for name, cam, sgn in (("front", views["front"], -1.0), ("back", views["back"], 1.0)):
        bm = side_mesh(beads, sgn)
        bc = R60.shade_smooth(bm, *cam, BEAD_BASE)
        img, painted = render_cam([(bm, bc)], cam, PPM4, W4, H4)
        img = bar_label(img, f"D65 BEAD SET ALONE — {name} (15 {name} beads)",
                        "30 beads total  |  1.5 mm wall  |  4 mm tall  |  1 mm buried base  |  4.0 px/mm", PPM4)
        p = os.path.join(PICS, f"step8d65-bead-set-{name}.png")
        cv2.imwrite(p, cv2.cvtColor(img, cv2.COLOR_RGB2BGR)); print("wrote", p)
        info["pictures"].append(os.path.relpath(p, ROOT))
    # assembly front/back/3q
    for name, cam in (("front", views["front"]), ("back", views["back"]), ("three-quarter", views["three-quarter"])):
        body_col = R60.shade_smooth(body, *cam, R.BODY_BASE)
        gel_col = R60.shade_smooth(shell, *cam, R.GEL_BASE)
        bead_col = R60.shade_smooth(beads, *cam, BEAD_BASE)
        img, painted = render_cam([(body, body_col), (shell, gel_col), (beads, bead_col)], cam, PPM4, W4, H4)
        img = bar_label(img, f"D65 ASSEMBLY — {name}",
                        "D65 shell + 30 beads  |  31 separate closed bodies  |  no boolean  |  4.0 px/mm", PPM4)
        p = os.path.join(PICS, f"step8d65-assembly-{name}.png")
        cv2.imwrite(p, cv2.cvtColor(img, cv2.COLOR_RGB2BGR)); print("wrote", p)
        info["pictures"].append(os.path.relpath(p, ROOT))
    # 8 px/mm close-ups: front hole F07, back hole B08
    PPM8 = 8.0; W8, H8 = 1500, 1200
    for hid, axis, az, el in (("F07", "front", 22.0, 12.0),):
        cam = render_worker._camera(None, azimuth=az, elevation=el, up_axis="z")
        lp = np.asarray(loops[hid]["vertices_xyz"], float)
        cx = float((lp[:, 0].min() + lp[:, 0].max()) / 2.0); cz = float((lp[:, 2].min() + lp[:, 2].max()) / 2.0)
        body_col = R60.shade_smooth(body, *cam, R.BODY_BASE)
        gel_col = R60.shade_smooth(shell, *cam, R.GEL_BASE)
        bead_col = R60.shade_smooth(beads, *cam, BEAD_BASE)
        img, painted = render_cam([(body, body_col), (shell, gel_col), (beads, bead_col)], cam, PPM8, W8, H8, cx=cx, cz=cz)
        img = bar_label(img, f"D65 CLOSE-UP — {axis} hole {hid} with bead",
                        f"8.0 px/mm  |  azimuth {az:.0f} deg elevation {el:.0f} deg  |  bead 1.5 mm wall, 4 mm tall, 1 mm buried  |  centre x {cx:.1f} z {cz:.1f}", PPM8)
        p = os.path.join(PICS, f"step8d65-closeup-{axis}-{hid}.png")
        cv2.imwrite(p, cv2.cvtColor(img, cv2.COLOR_RGB2BGR)); print("wrote", p)
        info["pictures"].append(os.path.relpath(p, ROOT))
        info["closeup_cameras"][f"{axis}-{hid}"] = {
            "forward": [round(float(x), 3) for x in cam[0]], "right": [round(float(x), 3) for x in cam[1]],
            "up": [round(float(x), 3) for x in cam[2]], "px_per_mm": PPM8, "center_x": round(cx, 2),
            "center_z": round(cz, 2), "panel_px": [W8, H8], "azimuth": az, "elevation": el}
    json.dump(info, open(os.path.join(OUT, "render-d65.json"), "w"), indent=2)


if __name__ == "__main__":
    main()
