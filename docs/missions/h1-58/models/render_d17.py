#!/usr/bin/env python3
"""D17 picture stage. Exact 1 px/mm close-up of opening 2, centred on a
1500 px canvas with two-sided light. Reads only D17_INPUT and writes D17_PICS."""
from __future__ import annotations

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
import build_vest_solid as B  # noqa: E402
import build_whole_grid as W  # noqa: E402
import render_whole_vest as R  # noqa: E402
import render_worker  # noqa: E402

INPUT = os.environ.get("D17_INPUT")
OUT = os.environ.get("D17_PICS")
LOOPS = os.environ.get("D17_LOOPS")
if not INPUT or not os.path.exists(INPUT):
    raise SystemExit(f"ERROR: missing D17_INPUT: {INPUT}")
if not OUT:
    raise SystemExit("ERROR: missing D17_PICS")
os.makedirs(OUT, exist_ok=True)
mesh = trimesh.load(INPUT, force="mesh")
loops = json.load(open(LOOPS)) if LOOPS and os.path.exists(LOOPS) else None
profile = B.wrap_profile()
arc_tab, th_tab = B._wrap_arc_table()
cams = {
    "front": render_worker._camera("front", None, None, up_axis="z"),
    "back": render_worker._camera("back", None, None, up_axis="z"),
    "3q": render_worker._camera(None, 35.0, 18.0, up_axis="z"),
}
for name, cam in cams.items():
    img = R.render_view(mesh, cam, mm_per_px=1.0 / 1.5)
    path = os.path.join(OUT, f"step8d17-{name}.png")
    cv2.imwrite(path, img[:, :, ::-1])
    print("wrote", path, img.shape[1], "x", img.shape[0], "px/mm", 1.5)

# exact 1 px/mm back view, centred on the stored opening-2 loop
entry = None
if loops:
    entry = next((l for l in loops["loops"] if l.get("opening") == 2), None)
if entry:
    idx = entry["vertex_indices"]
    pts = np.asarray(mesh.vertices, float)[idx]
    centre = pts.mean(axis=0)
else:
    pts = R.rim_points(2, profile, arc_tab, th_tab)
    centre = pts.mean(axis=0)
forward, right, up = cams["back"]
vertices = np.asarray(mesh.vertices, float)
faces = np.asarray(mesh.faces, int)
local = vertices - centre
size = 1500
px = local @ right * 1.0 + size / 2.0
py = size / 2.0 - local @ up * 1.0
depth = local @ forward
colours = R._colours(mesh, forward, right, up)
image, painted = render_worker._rasterise(
    np.stack([px[faces], py[faces]], axis=-1),
    (depth[faces[:, 0]], depth[faces[:, 1]], depth[faces[:, 2]]),
    colours, size, size,
)
# light neutral background for the unpainted area, keep the render
bg = np.full_like(image, 210)
mask = image.sum(axis=2) == 0
image[mask] = bg[mask]
out = R.decorate_closeup(image, "back opening 2  centred  1 px = 1 mm", 1.0)
path = os.path.join(OUT, "step8d17-opening-2-closeup.png")
cv2.imwrite(path, out[:, :, ::-1])
print("wrote", path, out.shape[1], "x", out.shape[0], "px_per_mm", 1.0, "painted", painted)
