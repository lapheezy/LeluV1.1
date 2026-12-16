import json
import os
import sys
from collections import defaultdict

import cv2
import numpy as np
import trimesh
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import polygonize, unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_whole_grid as G  # noqa: E402

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d24")
MAPS = os.path.join(OUT, "maps")
C = np.load(os.path.join(MAPS, "C.npy"))
R = np.load(os.path.join(MAPS, "R.npy"))
NU, NZ = C.shape


def chain_edges(edges):
    # Undirected chaining so neighbour cells that emit the shared edge in
    # opposite directions still make one closed loop.
    adj = defaultdict(list)
    for eid, (a, b) in enumerate(edges):
        adj[a].append((b, eid))
        adj[b].append((a, eid))
    used = [False] * len(edges)
    loops = []
    for eid0, (a0, b0) in enumerate(edges):
        if used[eid0]:
            continue
        used[eid0] = True
        start = a0
        cur = b0
        pts = [start, cur]
        while cur != start:
            nxt = None
            for nb, eid in adj.get(cur, []):
                if not used[eid]:
                    used[eid] = True
                    nxt = nb
                    break
            if nxt is None:
                break
            cur = nxt
            if cur != start:
                pts.append(cur)
        if cur == start and len(pts) >= 3:
            loops.append(np.array(pts, float))
    return loops


def perimeter(loop):
    d = np.diff(np.vstack([loop, loop[:1]]), axis=0)
    return float(np.linalg.norm(d, axis=1).sum())


def area(loop):
    x, y = loop[:, 0], loop[:, 1]
    return float(0.5 * abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))))


def resample(loop, step=0.5, minsep=0.2):
    loop = np.vstack([loop, loop[:1]])
    seg = np.linalg.norm(np.diff(loop, axis=0), axis=1)
    cum = np.concatenate([[0.0], np.cumsum(seg)])
    total = cum[-1]
    n = max(int(total / step), 3)
    ts = np.linspace(0, total, n, endpoint=False)
    pts = []
    for t in ts:
        k = np.searchsorted(cum, t, side="right") - 1
        k = min(max(k, 0), len(seg) - 1)
        f = 0.0 if seg[k] <= 1e-12 else (t - cum[k]) / seg[k]
        p = loop[k] + f * (loop[k + 1] - loop[k])
        if not pts or np.linalg.norm(p - pts[-1]) >= minsep:
            pts.append(p)
    if len(pts) > 1 and np.linalg.norm(pts[0] - pts[-1]) < minsep:
        pts.pop()
    return np.array(pts, float)


# STEP 2: C boundary loops
edges = []
for i in range(NU):
    for j in range(NZ):
        if not C[i, j]:
            continue
        if i == 0 or not C[i - 1, j]:
            edges.append(((i, j), (i, j + 1)))
        if i == NU - 1 or not C[i + 1, j]:
            edges.append(((i + 1, j + 1), (i + 1, j)))
        if j == 0 or not C[i, j - 1]:
            edges.append(((i + 1, j), (i, j)))
        if j == NZ - 1 or not C[i, j + 1]:
            edges.append(((i, j + 1), (i + 1, j)))
cnts, _hier = cv2.findContours(C.astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
c_loops = []
for cnt in cnts:
    r = np.asarray(cnt, float).reshape(-1, 2)
    if len(r) >= 3 and perimeter(r) >= 20.0:
        c_loops.append(r)

meta = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d23/loops/loops-d23.json")))
by_name = {x["name"]: x for x in meta["loops"]}
opening_centres = {f"opening-{k}": by_name[f"opening-{k}"]["centre_uz"] for k in range(1, 15)}
loop_records = []
used = set()
for l in c_loops:
    poly = Polygon(l)
    name = "outline" if poly.area > 0.8 * max(Polygon(x).area for x in c_loops) else None
    if name is None:
        for nm, c in opening_centres.items():
            if nm not in used and poly.contains(Point(c[0], c[1])):
                name = nm
                break
    if name:
        used.add(name)
    loop_records.append({"name": name or "c_contour", "source": "C", "points": l, "area": area(l), "perimeter": perimeter(l)})

# STEP 3: R pocket loops
shell_path = os.path.join(OUT, "shell/vest-whole-grid-d23.stl")
if not os.path.exists(shell_path):
    shell_path = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d23/shell/vest-whole-grid-d23.stl")
mesh = trimesh.load(shell_path, force="mesh")
profile = G.B.wrap_profile()
arc_tab, th_tab = G.B._wrap_arc_table()
all_names = [f"front-bay-{k:02d}" for k in range(1, 19)] + [f"shoulder-{k:02d}-{side}" for k in range(1, 6) for side in ("back", "front")]
no_pocket = []
for nm in all_names:
    seed = by_name[nm].get("centre_uz")
    if not seed:
        no_pocket.append(nm)
        continue
    su, sz = float(seed[0]), float(seed[1])
    ii, jj = int(round(su)), int(round(sz))
    vals = []
    for i in range(max(0, ii - 6), min(NU, ii + 7)):
        for j in range(max(0, jj - 6), min(NZ, jj + 7)):
            d = np.hypot(i - su, j - sz)
            if C[i, j] and 3.0 <= d <= 6.0 and R[i, j] > 0:
                vals.append(R[i, j])
    if not vals:
        no_pocket.append(nm)
        continue
    R0 = float(np.median(vals))
    T = R0 - 0.5
    # collect contour segments from cell edges where R crosses T
    segs = []
    for i in range(NU - 1):
        for j in range(NZ - 1):
            r00, r10, r11, r01 = R[i, j], R[i + 1, j], R[i + 1, j + 1], R[i, j + 1]
            c00, c10, c11, c01 = C[i, j], C[i + 1, j], C[i + 1, j + 1], C[i, j + 1]
            if not (c00 and c10 and c11 and c01):
                continue
            vals4 = [r00, r10, r11, r01]
            if not (min(vals4) < T <= max(vals4)):
                continue
            pts = []
            # bottom edge r00-r10 at z=j
            if (r00 >= T) != (r10 >= T):
                f = (T - r00) / (r10 - r00) if r10 != r00 else 0.5
                pts.append((i + f, j))
            # right edge r10-r11 at u=i+1
            if (r10 >= T) != (r11 >= T):
                f = (T - r10) / (r11 - r10) if r11 != r10 else 0.5
                pts.append((i + 1, j + f))
            # top edge r11-r01 at z=j+1
            if (r11 >= T) != (r01 >= T):
                f = (T - r11) / (r01 - r11) if r01 != r11 else 0.5
                pts.append((i + 1 - f, j + 1))
            # left edge r01-r00 at u=i
            if (r01 >= T) != (r00 >= T):
                f = (T - r01) / (r00 - r01) if r00 != r01 else 0.5
                pts.append((i, j + 1 - f))
            if len(pts) == 2:
                segs.append(((round(pts[0][0], 5), round(pts[0][1], 5)), (round(pts[1][0], 5), round(pts[1][1], 5))))
            elif len(pts) == 4:
                segs.append(((round(pts[0][0], 5), round(pts[0][1], 5)), (round(pts[1][0], 5), round(pts[1][1], 5))))
                segs.append(((round(pts[2][0], 5), round(pts[2][1], 5)), (round(pts[3][0], 5), round(pts[3][1], 5))))
    mask = ((R < T) & (C > 0)).astype(np.uint8)
    scnts, _sh = cv2.findContours(mask, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
    loops = [np.asarray(c, float).reshape(-1, 2) for c in scnts if len(c) >= 3]
    seed_pt = Point(su, sz)
    found = None
    for l in loops:
        if Polygon(l).buffer(0).contains(seed_pt):
            found = l
            break
    if found is None:
        # pick nearest loop centroid
        if loops:
            found = min(loops, key=lambda l: np.linalg.norm(l.mean(axis=0) - np.array([su, sz])))
        else:
            no_pocket.append(nm)
            continue
    loop_records.append({"name": nm, "source": "R", "points": found, "area": area(found), "perimeter": perimeter(found)})

# STEP 2 resample + STEP 4 snap
for rec in loop_records:
    r = resample(rec["points"])
    rec["resampled"] = r
    rec["samples"] = int(len(r))
    rec["perimeter"] = round(perimeter(r), 3)
    rec["area"] = round(area(r), 3)
    xyz = G.map_full(r, profile, arc_tab, th_tab)
    rec["xyz"] = xyz
    rec["snap_max_mm"] = None

# snap using nearest shell vertex first for speed, then exact surface
from scipy.spatial import cKDTree
tree = cKDTree(mesh.vertices)
snap_max = []
for rec in loop_records:
    d, _ = tree.query(rec["xyz"])
    rec["snap_vertex_max_mm"] = round(float(np.max(d)), 4)
    # exact closest point on surface for max sample
    idx = int(np.argmax(d))
    cp, dist, _tri = trimesh.proximity.closest_point(mesh, rec["xyz"][idx:idx + 1])
    rec["snap_exact_max_mm"] = round(float(dist[0]), 6)
    snap_max.append(rec["snap_exact_max_mm"])

summary = {
    "covered_cells": int(C.sum()),
    "C_loops": len(c_loops),
    "total_loops": len(loop_records),
    "no_pocket": no_pocket,
    "max_snap_mm": max(snap_max) if snap_max else None,
    "loops": [
        {
            "name": r["name"], "source": r["source"], "point_count": r["samples"],
            "perimeter_mm": r["perimeter"], "area_mm2": r["area"],
            "snap_vertex_max_mm": r["snap_vertex_max_mm"], "snap_exact_max_mm": r["snap_exact_max_mm"],
            "uz": r["resampled"].round(4).tolist(),
        } for r in loop_records
    ],
}
os.makedirs(os.path.join(OUT, "loops"), exist_ok=True)
with open(os.path.join(OUT, "loops/loops-d24.json"), "w") as fh:
    json.dump(summary, fh, indent=2)
print("covered", int(C.sum()), "C_loops", len(c_loops), "total", len(loop_records))
print("no_pocket", no_pocket)
for r in loop_records:
    print(r["name"], r["source"], r["samples"], r["perimeter"], r["snap_exact_max_mm"])
print("max_snap", summary["max_snap_mm"])
