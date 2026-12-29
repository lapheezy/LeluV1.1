#!/usr/bin/env python3
"""D67 renders: one-piece moulded vest (single closed solid) front, back, three-quarter, one F07 close-up at 4 px/mm."""
from __future__ import annotations
import hashlib, json, os, sys
import cv2
import numpy as np
import trimesh
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import render_d43 as R
import render_d60 as R60
import render_worker

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d67")
PICS = os.path.join(OUT, "pics")
os.makedirs(PICS, exist_ok=True)
PPM4 = 4.0; W4, H4 = 2400, 3000; CZ4 = 327.5
BEAD_BASE = np.array([255.0, 196.0, 70.0])


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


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
    src = os.path.join(OUT, "vest-moulded-d67.stl")
    beads65 = trimesh.load(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65/beads-d65.stl"), force="mesh", process=True)
    body = trimesh.load(src, force="mesh", process=True)
    # bead mask: faces near the accepted D65 bead surfaces -> gold; rest gel green
    tree = cKDTree(np.asarray(beads65.vertices, float))
    cent = np.asarray(body.triangles_center, float)
    d, _ = tree.query(cent, k=1)
    bead_mask = d < 1.8
    info = {"step": "D67", "model": "one-piece moulded vest (single closed body, D65 shell + 30 beads fused)",
            "px_per_mm": PPM4, "closeup_px_per_mm": 4.0,
            "outline_mark": "none", "hole_mark": "none",
            "source_sha256": {"d67_stl": sha(src)},
            "bead_face_colour_rule": "D67 face centroid within 1.8 mm of a D65 bead vertex -> gold; else green gel",
            "bead_gold_faces": int(bead_mask.sum()), "gel_faces": int((~bead_mask).sum()),
            "pictures": []}
    views = {
        "front": render_worker._camera("front", None, None, up_axis="z"),
        "back": render_worker._camera("back", None, None, up_axis="z"),
        "three-quarter": render_worker._camera(None, azimuth=35.0, elevation=10.0, up_axis="z"),
    }
    for name, cam in views.items():
        gel_col = R60.shade_smooth(body, *cam, R.GEL_BASE)
        gold_col = R60.shade_smooth(body, *cam, BEAD_BASE)
        cols = np.asarray(gel_col).copy()
        cols[bead_mask] = np.asarray(gold_col)[bead_mask]
        img, painted = render_cam([(body, cols)], cam, PPM4, W4, H4)
        img = bar_label(img, f"D67 ONE-PIECE MOULDED VEST — {name}",
                        "single closed solid body  |  D65 shell + 30 beads fused  |  30 holes  |  4.0 px/mm", PPM4)
        p = os.path.join(PICS, f"step8d67-model-{name}.png")
        cv2.imwrite(p, cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
        print("wrote", p, flush=True)
        info["pictures"].append({"file": os.path.relpath(p, ROOT), "bytes": os.path.getsize(p),
                                 "sha256": sha(p), "view": name, "camera": {
                                     "forward": [round(float(x), 3) for x in cam[0]],
                                     "right": [round(float(x), 3) for x in cam[1]],
                                     "up": [round(float(x), 3) for x in cam[2]]}})
    # close-up: F07 bead merged into shell wall, 4 px/mm
    loops = {l["id"]: l for l in json.load(open(os.path.join(OUT, "loops-d67.json")))["loops"]}
    lp = np.asarray(loops["F07"]["vertices_xyz"], float)
    cx = float((lp[:, 0].min() + lp[:, 0].max()) / 2.0); cz = float((lp[:, 2].min() + lp[:, 2].max()) / 2.0)
    cam = render_worker._camera(None, azimuth=22.0, elevation=12.0, up_axis="z")
    Wc, Hc = 1100, 850
    gel_col = R60.shade_smooth(body, *cam, R.GEL_BASE)
    gold_col = R60.shade_smooth(body, *cam, BEAD_BASE)
    cols = np.asarray(gel_col).copy(); cols[bead_mask] = np.asarray(gold_col)[bead_mask]
    img, painted = render_cam([(body, cols)], cam, PPM4, Wc, Hc, cx=cx, cz=cz)
    img = bar_label(img, "D67 CLOSE-UP — F07 bead merged into shell wall",
                    f"4.0 px/mm  |  one solid  |  bead 1.5 mm wall, 3 mm exposed  |  azimuth 22 deg elevation 12 deg  |  centre x {cx:.1f} z {cz:.1f}", PPM4)
    p = os.path.join(PICS, "step8d67-closeup-f07-merged.png")
    cv2.imwrite(p, cv2.cvtColor(img, cv2.COLOR_RGB2BGR)); print("wrote", p, flush=True)
    info["pictures"].append({"file": os.path.relpath(p, ROOT), "bytes": os.path.getsize(p),
                             "sha256": sha(p), "view": "closeup-F07", "px_per_mm": PPM4,
                             "center_x": round(cx, 2), "center_z": round(cz, 2), "panel_px": [Wc, Hc],
                             "camera": {"forward": [round(float(x), 3) for x in cam[0]],
                                        "right": [round(float(x), 3) for x in cam[1]],
                                        "up": [round(float(x), 3) for x in cam[2]]}})
    # drawing sheet PNG entry
    dpath = os.path.join(PICS, "step8d67-drawing-sheet.png")
    if os.path.exists(dpath):
        info["pictures"].append({"file": os.path.relpath(dpath, ROOT), "bytes": os.path.getsize(dpath),
                                 "sha256": sha(dpath), "view": "drawing-sheet"})
    json.dump(info, open(os.path.join(OUT, "render-d67.json"), "w"), indent=2)
    for row in info["pictures"]:
        print(row["file"], row["sha256"], flush=True)


if __name__ == "__main__":
    main()
