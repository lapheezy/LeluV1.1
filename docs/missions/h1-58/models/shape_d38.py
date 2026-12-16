import json
import os
import sys

import cv2
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import build_vest_solid as B
import render_whole_vest as R
import render_worker

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d38")
os.makedirs(OUT, exist_ok=True)
mesh = trimesh.load(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d34/shell-d34.stl"), force="mesh")
V = mesh.vertices
z = V[:, 2]
half = []
for zz in [0, 5, 10, 20, 30, 50, 80, 120, 200, 300, 400, 500, 560]:
    sel = np.abs(z - zz) <= 1.0
    half.append({"z": zz, "half_width": round(float((V[sel, 0].max() - V[sel, 0].min()) / 2), 2) if sel.any() else None})
# top edge max z per u bin
prof = B.wrap_profile()
arc, th = B._wrap_arc_table()
xc, rx, rz = B.wrap_section(prof, z)
s = np.clip((V[:, 0] - xc) / np.maximum(rx, 1e-9), -1, 1)
c = np.clip(V[:, 1] / np.maximum(rz, 1e-9), -1, 1)
theta = np.arctan2(s, c)
u = np.empty_like(theta)
back = (theta >= -np.pi / 2) & (theta <= np.pi / 2)
u[back] = np.interp(theta[back], th, arc)
t2 = np.where(theta[~back] < np.pi / 2, theta[~back] + 2 * np.pi, theta[~back])
u[~back] = 2 * B.WRAP_ARC_MM - np.interp(np.pi - t2, th, arc)
tops = []
for a in range(0, 980, 20):
    sel = (u >= a) & (u < a + 20)
    tops.append({"u0": a, "u1": a + 20, "max_z": round(float(z[sel].max()), 2) if sel.any() else None})
steps = []
for i in range(len(tops) - 1):
    if tops[i]["max_z"] is not None and tops[i + 1]["max_z"] is not None:
        d = abs(tops[i + 1]["max_z"] - tops[i]["max_z"])
        if d > 2.0:
            steps.append({"u0": tops[i]["u0"], "u1": tops[i + 1]["u1"], "step": round(d, 2)})
# render front at 4 px/mm
cam = render_worker._camera("front", None, None, up_axis="z")
fwd, right, up = cam
img = R.render_view(mesh, cam, mm_per_px=1.0 / 4.0)
centre = V.mean(axis=0)
local = V - centre
px = local @ right / 0.25
py = local @ up / 0.25
sx = px + 46.0 - px.min()
sy = 46.0 + py.max() - py
# crop boxes in x,z mm
boxes = {
    "hem": (-220.0, 220.0, 0.0, 120.0),
    "left-shoulder": (-220.0, -100.0, 480.0, 569.0),
}
crops = {}
for name, (x0, x1, z0, z1) in boxes.items():
    # project box corners to image
    corners = np.array([[x0, 0, z0], [x1, 0, z0], [x0, 0, z1], [x1, 0, z1]], float)
    rel = corners - centre
    qx = rel @ right / 0.25 + 46.0 - px.min()
    qy = 46.0 + py.max() - rel @ up / 0.25
    ix0, ix1 = int(max(0, qx.min())), int(min(img.shape[1], qx.max()))
    iy0, iy1 = int(max(0, qy.min())), int(min(img.shape[0], qy.max()))
    crop = img[iy0:iy1, ix0:ix1].copy()
    path = os.path.join(OUT, f"step8d38-{name}.png")
    cv2.imwrite(path, crop)
    cent = V[mesh.faces].mean(axis=1)
    cnt = int(((cent[:, 0] >= x0) & (cent[:, 0] <= x1) & (cent[:, 2] >= z0) & (cent[:, 2] <= z1)).sum())
    crops[name] = {"path": path, "box_mm": [x0, x1, z0, z1], "triangles": cnt, "size_px": [int(crop.shape[1]), int(crop.shape[0])]}
res = {"half_width": half, "top_edge": tops, "steps_over_2mm": steps, "crops": crops}
json.dump(res, open(os.path.join(OUT, "shape-d38.json"), "w"), indent=2)
print(json.dumps(res, indent=2))
