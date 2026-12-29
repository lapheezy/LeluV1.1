import hashlib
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
import render_whole_vest as R
import render_worker
import build_vest_solid as B
import build_whole_grid as W

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d40")
PICS = os.path.join(OUT, "pics")
os.makedirs(PICS, exist_ok=True)
asm = trimesh.load(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d40/vest-assembly-d40.stl"), force="mesh")
beads = trimesh.load(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d37/bead-set-d37.stl"), force="mesh")
shell = trimesh.load(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d40/shell-d40.stl"), force="mesh")

views = {
    "assembly-front": render_worker._camera("front", None, None, up_axis="z"),
    "assembly-back": render_worker._camera("back", None, None, up_axis="z"),
    "assembly-3q": render_worker._camera(None, 35.0, 15.0, up_axis="z"),
}
paths = []
for name, cam in views.items():
    img = R.render_view(asm, cam, mm_per_px=1.0 / 4.0)
    cv2.putText(img, f"D40 assembly {name}  4 px = 1 mm", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2, cv2.LINE_AA)
    p = os.path.join(PICS, f"step8d40-{name}.png")
    cv2.imwrite(p, img)
    paths.append(p)
img = R.render_view(beads, render_worker._camera("front", None, None, up_axis="z"), mm_per_px=1.0 / 4.0)
cv2.putText(img, "D40 bead set  4 px = 1 mm", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2, cv2.LINE_AA)
p = os.path.join(PICS, "step8d40-bead-set.png")
cv2.imwrite(p, img)
paths.append(p)

# Hem crop: camera below the hem, looking up at the bottom edge and bottom face.
hem_cam = render_worker._camera(None, 0.0, -25.0, up_axis="z")
hem_centre = np.array([0.0, 0.0, 60.0])
hem_img, hem_px, _ = R.render_closeup(shell, hem_cam, hem_centre, 220.0, 70.0, min_px=1760)
hem_img = R.decorate_closeup(hem_img, "D40 hem, z 0-120, camera below front", hem_px, bar_mm=20)
p = os.path.join(PICS, "step8d40-hem.png")
cv2.imwrite(p, hem_img)
paths.append(p)

# Left shoulder crop.
sh_cam = render_worker._camera("front", None, None, up_axis="z")
sh_centre = np.array([-160.0, 0.0, 525.0])
sh_img, sh_px, _ = R.render_closeup(shell, sh_cam, sh_centre, 60.0, 45.0, min_px=480)
sh_img = R.decorate_closeup(sh_img, "D40 left shoulder, z 480-569", sh_px, bar_mm=20)
p = os.path.join(PICS, "step8d40-left-shoulder.png")
cv2.imwrite(p, sh_img)
paths.append(p)

# Mask half-width vs 3D half-width.
C = np.load(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d40/mask-C.npy"))
V = shell.vertices
rows = []
for z in range(0, 131, 10):
    j = min(568, z)
    u = np.where(C[:, j] > 0)[0]
    if len(u):
        # Convert the mask's u extent to the same x half-width as the shell.
        arc_tab, th_tab = B._wrap_arc_table()
        _prof = B.wrap_profile()
        for _k in ("xc", "rx", "rz"):
            _v = float(np.interp(30.0, _prof["zs"], _prof[_k]))
            _prof[_k] = np.where(_prof["zs"] < 30.0, _v, _prof[_k])
        xc, rx, _rz = B.wrap_section(_prof, np.array([float(z)]))
        uu = u.astype(float)
        th = np.where(uu <= B.WRAP_ARC_MM,
                      np.interp(uu, arc_tab, th_tab),
                      np.pi - np.interp(W.U_TOTAL - uu, arc_tab, th_tab))
        xx = xc[0] + rx[0] * np.sin(th)
        mask_half = float((xx.max() - xx.min()) / 2.0)
    else:
        mask_half = 0.0
    sec = shell.section(plane_origin=[0.0, 0.0, float(z)], plane_normal=[0.0, 0.0, 1.0])
    if sec is not None and len(sec.vertices):
        sv = np.asarray(sec.vertices)
        shell_half = float((sv[:, 0].max() - sv[:, 0].min()) / 2.0)
    else:
        shell_half = 0.0
    rows.append({"z": z, "mask_half_mm": round(mask_half, 2), "shell_half_mm": round(shell_half, 2),
                 "diff_mm": round(shell_half - mask_half, 2)})
report = {
    "shell": "step8d40/shell-d40.stl",
    "assembly": "step8d40/vest-assembly-d40.stl",
    "half_width": rows,
    "hem_camera": {"centre_mm": hem_centre.tolist(), "forward": [round(float(v), 4) for v in hem_cam[0]],
                   "right": [round(float(v), 4) for v in hem_cam[1]], "up": [round(float(v), 4) for v in hem_cam[2]],
                   "camera_position_mm": [0.0, -200.0, 60.0], "look_direction": [round(float(v), 4) for v in hem_cam[0]]},
    "pictures": [os.path.relpath(p, ROOT) for p in paths],
}
json.dump(report, open(os.path.join(OUT, "render-d40.json"), "w"), indent=2)
print(json.dumps(report, indent=2))
