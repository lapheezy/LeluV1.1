import json
import math
import os
import sys

import numpy as np
from PIL import Image
from shapely.geometry import Polygon

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d31")
os.makedirs(OUT, exist_ok=True)
NU, NZ = 981, 569
U = 980.0

src = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d30/mask-d30.json")))["openings"]


def ellipse_pts(c, r, ang, n=256):
    pts = []
    for k in range(n):
        t = 2 * math.pi * k / n
        x = r[0] * math.cos(t)
        y = r[1] * math.sin(t)
        u = (c[0] + x * math.cos(ang) - y * math.sin(ang)) % U
        z = c[1] + x * math.sin(ang) + y * math.cos(ang)
        pts.append((u, z))
    return pts


def poly_of(c, r, ang):
    # un-wrapped polygon around centre, no seam crossing for adjusted openings
    return Polygon([(c[0] + (p[0] - c[0]), p[1]) for p in ellipse_pts(c, r, ang)])


rows = []
for o in src:
    n = o["name"]
    c = list(o["centre_uz"])
    r = list(o["radii_uz"])
    ang = o["angle_rad"]
    if n == "opening-5":
        # designed ellipse 30.9 x 23.15; move centre 2.5 mm clear of u=0 edge
        r = [30.9, 23.15]
        c[0] = 36.0
    if n.startswith("front-bay-"):
        r = [r[0] * 0.82, r[1] * 0.82]
    if n == "front-bay-15":
        c = [935.0, 525.0]
    if n == "front-bay-16":
        c = [950.0, 560.0]
    rows.append({"name": n, "centre_uz": [round(c[0], 2), round(c[1], 2)],
                 "radii_uz": [round(r[0], 2), round(r[1], 2)],
                 "angle_rad": round(ang, 3),
                 "analytic_area": round(math.pi * r[0] * r[1], 1),
                 "perimeter": round(math.pi * (3 * (r[0] + r[1]) - math.sqrt((3 * r[0] + r[1]) * (r[0] + 3 * r[1]))), 1)})

# pair gaps (periodic copies)
pairs = []
polys = {o["name"]: poly_of(o["centre_uz"], o["radii_uz"], o["angle_rad"]) for o in rows}
for i in range(len(rows)):
    for j in range(i + 1, len(rows)):
        a, b = rows[i], rows[j]
        pb = poly_of(b["centre_uz"], b["radii_uz"], b["angle_rad"])
        gaps = []
        for shift in (-U, 0, U):
            pa = poly_of(a["centre_uz"], a["radii_uz"], a["angle_rad"])
            pb2 = Polygon([(x + shift, y) for x, y in pb.exterior.coords])
            gaps.append(pa.distance(pb2))
        g = min(gaps)
        if g < 2.0:
            pairs.append({"a": a["name"], "b": b["name"], "gap_mm": round(float(g), 2)})

# rasterize mask periodic
mask = np.ones((NU, NZ), np.uint8)
xs = np.arange(NU)
zs = np.arange(NZ)
for o in rows:
    c, r, ang = o["centre_uz"], o["radii_uz"], o["angle_rad"]
    dx = ((xs[:, None] - c[0] + U / 2) % U) - U / 2
    dz = zs[None, :] - c[1]
    ca, sa = math.cos(ang), math.sin(ang)
    xr = dx * ca + dz * sa
    yr = -dx * sa + dz * ca
    inside = (xr / r[0]) ** 2 + (yr / r[1]) ** 2 <= 1
    mask[inside] = 0
Image.fromarray((mask * 255).astype(np.uint8)).save(os.path.join(OUT, "mask-d31.png"))
np.save(os.path.join(OUT, "mask-C.npy"), mask)


def runs(col):
    out = []
    st = None
    for z, v in enumerate(col):
        if v == 0 and st is None:
            st = z
        if v == 1 and st is not None:
            out.append([st, z - 1])
            st = None
    if st is not None:
        out.append([st, len(col) - 1])
    return out


bands = {
    "u490": {"open_z_runs": runs(mask[490, :]), "covered": int(mask[490, :].sum())},
    "u0": {"open_z_runs": runs(mask[0, :]), "covered": int(mask[0, :].sum())},
    "u980": {"open_z_runs": runs(mask[980, :]), "covered": int(mask[980, :].sum())},
}
# separate-hole check: each opening must own a zero component at its centre
from scipy.ndimage import label
zero = (mask == 0)
lab, nlab = label(zero, structure=np.ones((3, 3), int))
holes = []
for o in rows:
    c, r, ang = o["centre_uz"], o["radii_uz"], o["angle_rad"]
    u0 = int(round(c[0])) % NU
    z0 = int(round(c[1]))
    lid = int(lab[u0, z0]) if 0 <= z0 < NZ else 0
    area_cells = int((lab == lid).sum()) if lid else 0
    holes.append({"name": o["name"], "separate": bool(lid > 0), "component_id": lid,
                  "component_cells": area_cells, "area": o["analytic_area"]})
res = {"openings": rows, "pairs_under_2mm": pairs, "bands": bands,
       "separate": holes, "covered_cells": int(mask.sum())}
json.dump(res, open(os.path.join(OUT, "mask-d31.json"), "w"), indent=2)
print("covered", int(mask.sum()), "pairs_under_2mm", len(pairs), pairs[:20])
print("bands", bands)
print("not separate", [h["name"] for h in holes if not h["separate"]])
print("components", nlab)
