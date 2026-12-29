#!/usr/bin/env python3
"""D16 picture stage. Reads only D16_INPUT and writes D16_PICS."""
from __future__ import annotations

import os
import sys

import cv2
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import build_vest_solid as B  # noqa: E402
import render_whole_vest as R  # noqa: E402
import render_worker  # noqa: E402

INPUT = os.environ.get("D16_INPUT")
OUT = os.environ.get("D16_PICS")
if not INPUT or not os.path.exists(INPUT):
    raise SystemExit(f"ERROR: missing D16_INPUT: {INPUT}")
if not OUT:
    raise SystemExit("ERROR: missing D16_PICS")
os.makedirs(OUT, exist_ok=True)
mesh = trimesh.load(INPUT, force="mesh")
print("pictures input", INPUT, len(mesh.faces))
cams = {
    "front": render_worker._camera("front", None, None, up_axis="z"),
    "back": render_worker._camera("back", None, None, up_axis="z"),
    "3q": render_worker._camera(None, 35.0, 18.0, up_axis="z"),
}
for name, cam in cams.items():
    img = R.render_view(mesh, cam, mm_per_px=1.0 / 1.5)
    path = os.path.join(OUT, f"step8d16-{name}.png")
    cv2.imwrite(path, img[:, :, ::-1])
    print("wrote", path, img.shape[1], "x", img.shape[0])
profile = B.wrap_profile()
arc_tab, th_tab = B._wrap_arc_table()
back_cam = cams["back"]
fwd, right, up = back_cam
for opening in (2, 4, 8):
    pts = R.rim_points(opening, profile, arc_tab, th_tab)
    centre = pts.mean(axis=0)
    rel = pts - centre
    half_w = float(np.max(np.abs(rel @ right))) + 10.0
    half_h = float(np.max(np.abs(rel @ up))) + 10.0
    img, ppm, painted = R.render_closeup(mesh, back_cam, centre, half_w, half_h, min_px=1500)
    out = R.decorate_closeup(img, f"back opening {opening}  centred  10 mm margin", ppm)
    path = os.path.join(OUT, f"step8d16-opening-{opening}-closeup.png")
    cv2.imwrite(path, out[:, :, ::-1])
    print("wrote", path, out.shape[1], "x", out.shape[0])
front_cam = cams["front"]
fwd_f, right_f, up_f = front_cam
bay_xyz = R.front_bay_points(profile, arc_tab, th_tab)
centre = bay_xyz.mean(axis=0)
rel = bay_xyz - centre
half_w = float(np.max(np.abs(rel @ right_f))) + 10.0
half_h = float(np.max(np.abs(rel @ up_f))) + 10.0
img, ppm, painted = R.render_closeup(mesh, front_cam, centre, half_w, half_h, min_px=1500)
out = R.decorate_closeup(img, "front bay  centred  10 mm margin", ppm)
path = os.path.join(OUT, "step8d16-front-bay-closeup.png")
cv2.imwrite(path, out[:, :, ::-1])
print("wrote", path, out.shape[1], "x", out.shape[0])
