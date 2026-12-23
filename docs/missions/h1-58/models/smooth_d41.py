import json
import os
import sys

import cv2
import numpy as np
import trimesh
from scipy.ndimage import gaussian_filter1d

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import build_vest_solid as B
import render_whole_vest as R

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d41")
PICS = os.path.join(OUT, "pics")
os.makedirs(PICS, exist_ok=True)

shell = trimesh.load(os.path.join(OUT, "shell-d41.stl"), force="mesh")
V = shell.vertices

# Rebuild the D41 profile exactly as build_shell_d41 does.
profile = B.wrap_profile()
_zs = profile["zs"]
for _k in ("xc", "rx", "rz"):
    _v = float(np.interp(30.0, _zs, profile[_k]))
    profile[_k] = np.where(_zs < 30.0, _v, profile[_k])
_step = float(_zs[1] - _zs[0])
_rx0 = profile["rx"].copy()
_rxs = gaussian_filter1d(_rx0, 20.0 / _step, mode="nearest")
_w = np.clip((320.0 - _zs) / 40.0, 0.0, 1.0)
_rx = _rx0 * (1.0 - _w) + _rxs * _w
_v30 = float(np.interp(30.0, _zs, _rx))
_rx = np.where(_zs < 30.0, _v30, _rx)
_maxd = 0.35 * _step
for _ in range(3):
    _d = np.clip(np.diff(_rx), -_maxd, _maxd)
    _rx = np.concatenate([[_rx[0]], _rx[0] + np.cumsum(_d)])
    _rx = np.where(_zs > 320.0, _rx0, _rx)
    _v30 = float(np.interp(30.0, _zs, _rx))
    _rx = np.where(_zs < 30.0, _v30, _rx)
profile["rx"] = _rx
profile["rz"] = B.WRAP_DEPTH_RATIO * _rx
zs_prof = profile["zs"]
rx_prof = profile["rx"]
rz_prof = profile["rz"]
xc_prof = profile["xc"]


def val(arr, z):
    return float(np.interp(z, zs_prof, arr))


# 1) radius against z, 5 mm slices 0..300
z_rows = []
flags_step = []
prev = None
for z in range(0, 301, 5):
    r = val(rx_prof, z)
    row = {"z": z, "rx_mm": round(r, 2)}
    if prev is not None and abs(r - prev[1]) > 3.0:
        flags_step.append({"z_prev": prev[0], "z": z, "delta_mm": round(r - prev[1], 2)})
    z_rows.append(row)
    prev = (z, r)

# 2) ring radius per 5 mm slice 0..569
ring_rows = []
flags_ring = []
th = np.linspace(0.0, 2.0 * np.pi, 720, endpoint=False)
for z in range(0, 570, 5):
    sec = shell.section(plane_origin=[0.0, 0.0, float(z)], plane_normal=[0.0, 0.0, 1.0])
    if sec is None or not len(sec.vertices):
        ring_rows.append({"z": z, "n": 0})
        continue
    sv = np.asarray(sec.vertices, float)
    xc = val(xc_prof, z)
    rx = val(rx_prof, z)
    rz = val(rz_prof, z)
    dx = sv[:, 0] - xc
    y = sv[:, 1]
    r = np.sqrt(dx * dx + y * y)
    phi = np.arctan2(y, dx)
    r_ell = 1.0 / np.sqrt((np.cos(phi) / max(rx, 1e-6)) ** 2 + (np.sin(phi) / max(rz, 1e-6)) ** 2)
    ripple = float(np.max(np.abs(r - r_ell)))
    row = {"z": z, "n": int(len(r)), "r_min": round(float(r.min()), 2),
           "r_max": round(float(r.max()), 2), "r_mean": round(float(r.mean()), 2),
           "ripple_max": round(ripple, 3), "raw_span": round(float(r.max() - r.min()), 2)}
    ring_rows.append(row)
    if ripple > 3.0:
        flags_ring.append({"z": z, "ripple_max": round(ripple, 3)})

# 3) left side view lower half z 0..200 at 4 px/mm
cam = (np.array([1.0, 0.0, 0.0]), np.array([0.0, -1.0, 0.0]), np.array([0.0, 0.0, 1.0]))
centre = np.array([0.0, 0.0, 100.0])
img, px, _ = R.render_closeup(shell, cam, centre, 130.0, 105.0, min_px=840)
img = R.decorate_closeup(img, "D41 left side, lower half z 0-200, 4 px = 1 mm", px, bar_mm=20)
pic = os.path.join(PICS, "step8d41-left-side-lower.png")
cv2.imwrite(pic, img)

report = {
    "shell": "step8d41/shell-d41.stl",
    "radius_vs_z": z_rows,
    "step_flags_over_3mm": flags_step,
    "ring_radius": ring_rows,
    "ring_ripple_flags_over_3mm": flags_ring,
    "camera": {
        "position_mm": [-700.0, 0.0, 100.0],
        "look_direction": [1.0, 0.0, 0.0],
        "up": [0.0, 0.0, 1.0],
        "centre_mm": centre.tolist(),
        "crop_box_mm": {"y": [-130.0, 130.0], "z": [-5.0, 205.0]},
        "px_per_mm": round(float(px), 4),
    },
    "picture": os.path.relpath(pic, ROOT),
}
json.dump(report, open(os.path.join(OUT, "smooth-d41.json"), "w"), indent=2)
print("step_flags", len(flags_step), flags_step[:10])
print("ring_ripple_flags", len(flags_ring), flags_ring[:10])
print("profile z0..130", [round(val(rx_prof, z), 2) for z in range(0, 131, 10)])
print("picture", pic)
