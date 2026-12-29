import json
import os
import sys

import numpy as np
import trimesh
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_vest_solid as B
import build_whole_grid as W

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d35")
os.makedirs(OUT, exist_ok=True)
shell = trimesh.load(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d34/shell-d34.stl"), force="mesh")
loops = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d32/loops/loops-d25.json")))["loops"]
C = np.load(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d32/mask-C.npy"))
NU, NZ = C.shape
# mask boundary points
bp = []
for i in range(NU):
    for j in range(NZ):
        if not C[i, j]:
            continue
        if i == 0 or i == NU - 1 or j == 0 or j == NZ - 1 or not (C[(i - 1) % NU, j] and C[(i + 1) % NU, j] and C[i, j - 1] and C[i, j + 1]):
            bp.append((i + 0.5, j + 0.5))
bp = np.asarray(bp)
tree = cKDTree(bp)
profile = B.wrap_profile()
arc_tab, th_tab = B._wrap_arc_table()


def to3d(pts):
    return W.map_full(np.asarray(pts, float), profile, arc_tab, th_tab)


def plane_normal(p3):
    c = p3.mean(axis=0)
    u, s, vt = np.linalg.svd(p3 - c)
    n = vt[-1]
    return c, n / np.linalg.norm(n)


prov = []
depth = []
beads = []
for l in loops:
    name = l["name"]
    pts = np.asarray(l["pts"], float)
    d, _ = tree.query(pts)
    prov.append({"name": name, "provenance": "mask", "max_mask_boundary_mm": round(float(d.max()), 4), "points": len(pts)})
    if name == "outline":
        continue
    p3 = to3d(pts)
    c, n = plane_normal(p3)
    xc, rx, rz = B.wrap_section(profile, np.array([c[2]]))
    axis = np.array([float(xc[0]), 0.0, c[2]])
    if np.dot(n, axis - c) < 0:
        n = -n
    origin = c + n * 0.01
    loc, idx, tri = shell.ray.intersects_location(ray_origins=[origin], ray_directions=[n], multiple_hits=False)
    free = float(np.linalg.norm(loc[0] - origin)) if len(loc) else 999.0
    depth.append({"name": name, "free_length_mm": round(free, 3), "type": "through-hole" if free > 5 else "pocket"})
    if free <= 5:
        continue
    # tube: base 1 mm inside, 4 mm long, 1.5 mm wall
    base = p3 - n * 1.0
    top = base + n * 4.0
    ctr = p3.mean(axis=0)
    rad = np.linalg.norm(p3 - ctr, axis=1).mean()
    scale = (rad + 1.5) / max(rad, 1e-6)
    outer_base = ctr + (base - ctr) * scale
    outer_top = ctr + (top - ctr) * scale
    nv = len(p3)
    V = np.vstack([base, top, outer_base, outer_top])
    faces = []
    for i in range(nv):
        j = (i + 1) % nv
        faces += [[i, j, nv + j], [i, nv + j, nv + i]]
        faces += [[nv + i, nv + j, 2 * nv + j], [nv + i, 2 * nv + j, 2 * nv + i]]
        faces += [[2 * nv + i, 2 * nv + j, 3 * nv + j], [2 * nv + i, 3 * nv + j, 3 * nv + i]]
        faces += [[3 * nv + i, 3 * nv + j, j], [3 * nv + i, j, i]]
    m = trimesh.Trimesh(vertices=V, faces=np.asarray(faces), process=True)
    m.merge_vertices()
    if m.volume < 0:
        m.invert()
    beads.append({"name": name, "volume_mm3": round(float(m.volume), 3), "faces": len(m.faces), "watertight": bool(m.is_watertight), "mesh": m})

# clearance between bead vertices
clear = []
for i in range(len(beads)):
    for j in range(i + 1, len(beads)):
        a = beads[i]["mesh"].vertices
        b = beads[j]["mesh"].vertices
        d = cKDTree(a).query(b)[0].min()
        if d < 1.0:
            clear.append({"a": beads[i]["name"], "b": beads[j]["name"], "distance_mm": round(float(d), 4)})
min_clear = min([c["distance_mm"] for c in clear], default=None)
# save bead set
if beads:
    allv = []
    allf = []
    off = 0
    for b in beads:
        allv.append(b["mesh"].vertices)
        allf.append(b["mesh"].faces + off)
        off += len(b["mesh"].vertices)
    bm = trimesh.Trimesh(vertices=np.vstack(allv), faces=np.vstack(allf), process=False)
    bm.export(os.path.join(OUT, "bead-set-d35.stl"))
    bm_stats = {"components": len(bm.split(only_watertight=False)), "watertight": bool(bm.is_watertight), "volume": round(float(bm.volume), 3), "triangles": len(bm.faces)}
else:
    bm_stats = {}
res = {
    "provenance": prov,
    "depth": depth,
    "shallow": [d for d in depth if d["free_length_mm"] <= 5],
    "beads": [{k: v for k, v in b.items() if k != "mesh"} for b in beads],
    "bead_count": len(beads),
    "clearance_pairs_under_1mm": clear,
    "min_clearance_mm": min_clear,
    "bead_set": bm_stats,
    "gate": {
        "beads_watertight": all(b["watertight"] for b in beads),
        "bead_count": len(beads),
        "min_clearance_ge_1mm": (min_clear is None or min_clear >= 1.0),
    },
}
json.dump(res, open(os.path.join(OUT, "d35-report.json"), "w"), indent=2)
print(json.dumps({k: v for k, v in res.items() if k not in ("provenance", "depth", "beads")}, indent=2))
print("provenance max", max(p["max_mask_boundary_mm"] for p in prov))
print("depth rows", len(depth), "shallow", len(res["shallow"]))
print("beads", len(beads), "min_clear", min_clear)
