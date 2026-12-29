import json
import os
import sys
from collections import Counter

import numpy as np
import trimesh
from scipy.ndimage import gaussian_filter1d

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_vest_solid as B

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d42")
os.makedirs(OUT, exist_ok=True)
shell = trimesh.load(
    os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d41/shell-d41.stl"),
    force="mesh",
)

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


def val(k, z):
    return float(np.interp(z, _zs, profile[k]))


def ripple_at(z):
    sec = shell.section(plane_origin=[0.0, 0.0, float(z)], plane_normal=[0.0, 0.0, 1.0])
    if sec is None or not len(sec.vertices):
        return None
    sv = np.asarray(sec.vertices, float)
    xc = val("xc", z)
    rxv = val("rx", z)
    rzv = val("rz", z)
    dx = sv[:, 0] - xc
    y = sv[:, 1]
    r = np.sqrt(dx * dx + y * y)
    phi = np.arctan2(y, dx)
    r_ell = 1.0 / np.sqrt((np.cos(phi) / max(rxv, 1e-6)) ** 2 + (np.sin(phi) / max(rzv, 1e-6)) ** 2)
    dev = r - r_ell
    # Exclude the inner wall, which sits about 1.5 mm inside the outer ellipse.
    outer = dev > -0.8
    if not outer.any():
        return None
    return {
        "z": z,
        "n": int(len(dev)),
        "ripple_outer_mm": round(float(np.max(np.abs(dev[outer]))), 3),
    }


rows = [ripple_at(z) for z in range(100, 451, 5)]
rows = [r for r in rows if r]
low = [ripple_at(z) for z in (55, 60, 65)]
low = [r for r in low if r]
max_100_450 = max(r["ripple_outer_mm"] for r in rows)
bad_100_450 = [r for r in rows if r["ripple_outer_mm"] >= 3.0]
bad_low = [r for r in low if r["ripple_outer_mm"] >= 3.0]
print("max ripple z100-450", max_100_450, "bad", bad_100_450)
print("z55/60/65", low)
report = {"method": "outer-surface radial ripple; inner wall (about 1.5 mm inside) excluded", "z100_450": rows, "z55_60_65": low, "max_100_450": max_100_450, "bad_100_450": bad_100_450, "bad_low": bad_low}
json.dump(report, open(os.path.join(OUT, "measure-d42.json"), "w"), indent=2)
