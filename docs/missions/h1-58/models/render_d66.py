#!/usr/bin/env python3
"""D66 renders: accepted D65 assembly (shell + 30 beads) front, back and three-quarter views."""
from __future__ import annotations
import hashlib, json, os, sys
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

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d66")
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
    shell_path = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65/vest-body-d65.stl")
    beads_path = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65/beads-d65.stl")
    shell = trimesh.load(shell_path, force="mesh")
    beads = trimesh.load(beads_path, force="mesh", process=False)
    info = {"step": "D66", "model": "D65 assembly (shell + 30 beads)", "px_per_mm": PPM4,
            "outline_mark": "none", "hole_mark": "none",
            "source_sha256": {"shell": sha(shell_path), "beads": sha(beads_path)},
            "pictures": []}
    views = {
        "front": render_worker._camera("front", None, None, up_axis="z"),
        "back": render_worker._camera("back", None, None, up_axis="z"),
        "three-quarter": render_worker._camera(None, azimuth=35.0, elevation=10.0, up_axis="z"),
    }
    for name, cam in views.items():
        gel_col = R60.shade_smooth(shell, *cam, R.GEL_BASE)
        bead_col = R60.shade_smooth(beads, *cam, BEAD_BASE)
        img, painted = render_cam([(shell, gel_col), (beads, bead_col)], cam, PPM4, W4, H4)
        img = bar_label(img, f"D66 RE-EXPORT — D65 ASSEMBLY — {name}",
                        "accepted D65 shell + 30 beads  |  31 separate closed bodies  |  no rebuild  |  4.0 px/mm", PPM4)
        p = os.path.join(PICS, f"step8d66-model-{name}.png")
        cv2.imwrite(p, cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
        print("wrote", p, flush=True)
        info["pictures"].append({"file": os.path.relpath(p, ROOT), "bytes": os.path.getsize(p),
                                 "sha256": sha(p), "view": name, "camera": {
                                     "forward": [round(float(x), 3) for x in cam[0]],
                                     "right": [round(float(x), 3) for x in cam[1]],
                                     "up": [round(float(x), 3) for x in cam[2]]}})
    json.dump(info, open(os.path.join(OUT, "render-d66.json"), "w"), indent=2)
    for row in info["pictures"]:
        print(row["file"], row["sha256"], flush=True)


if __name__ == "__main__":
    main()
