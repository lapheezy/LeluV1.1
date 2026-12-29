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
import build_whole_grid as G

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d33")
os.makedirs(OUT, exist_ok=True)
C = np.load(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d32/mask-C.npy"))
NU, NZ = C.shape
NZV = NZ + 1
prof = B.wrap_profile()
arc, th = B._wrap_arc_table()
# grid vertices: u 0..980, z 0..568
uu, zz = np.meshgrid(np.arange(NU, dtype=float), np.arange(NZV, dtype=float), indexing="ij")
uz = np.column_stack([uu.ravel(), zz.ravel()])
outer = G.map_full(uz, prof, arc, th).reshape(NU, NZV, 3)
xc, rx, rz = B.wrap_section(prof, outer[:, :, 2])
dx = outer[:, :, 0] - xc
dy = outer[:, :, 1]
norm = np.sqrt(dx * dx + dy * dy)
norm[norm < 1e-9] = 1.0
inner = outer.copy()
inner[:, :, 0] -= 1.5 * dx / norm
inner[:, :, 1] -= 1.5 * dy / norm

nvert = NU * NZV
def vid(i, j):
    return (i % NU) * NZV + j

outer_f = []
inner_f = []
wall_f = []
# covered cells
ci, cj = np.where(C > 0)
for i, j in zip(ci, cj):
    if i == NU - 1:
        continue
    a, b, c, d = vid(i, j), vid(i + 1, j), vid(i + 1, j + 1), vid(i, j + 1)
    outer_f.append((a, b, c))
    outer_f.append((a, c, d))
    inner_f.append((a + nvert, c + nvert, b + nvert))
    inner_f.append((a + nvert, d + nvert, c + nvert))
    # sides where neighbour uncovered (periodic i)
    if C[(i - 1) % NU, j] == 0:
        wall_f.append((a, b + nvert, b)); wall_f.append((a, a + nvert, b + nvert))
    if C[(i + 1) % NU, j] == 0:
        wall_f.append((b, c + nvert, c)); wall_f.append((b, b + nvert, c + nvert))
    if j == 0 or C[i, j - 1] == 0:
        wall_f.append((d, a + nvert, a)); wall_f.append((d, d + nvert, a + nvert))
    if j == NZ - 1 or C[i, j + 1] == 0:
        wall_f.append((c, d + nvert, d)); wall_f.append((c, c + nvert, d + nvert))
V = np.vstack([outer.reshape(-1, 3), inner.reshape(-1, 3)])
F = np.vstack([np.asarray(outer_f), np.asarray(inner_f), np.asarray(wall_f)])
m = trimesh.Trimesh(vertices=V, faces=F, process=True)
m.merge_vertices()
# no networkx; orient by volume
if m.volume < 0:
    m.invert()
m.remove_unreferenced_vertices()
stl = os.path.join(OUT, "shell-d33.stl")
m.export(stl)
r = trimesh.load(stl, force="mesh")
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
nfc = len(r.faces)
if nfc:
    rows = np.concatenate([r.face_adjacency[:,0], r.face_adjacency[:,1]])
    cols = np.concatenate([r.face_adjacency[:,1], r.face_adjacency[:,0]])
    mat = coo_matrix((np.ones(len(rows)), (rows, cols)), shape=(nfc,nfc))
    ncomp, _ = connected_components(mat, directed=False)
else:
    ncomp = 0
stats = {
    "triangles": int(len(r.faces)),
    "vertices": int(len(r.vertices)),
    "watertight": bool(r.is_watertight),
    "is_volume": bool(r.is_volume),
    "winding_consistent": bool(r.is_winding_consistent),
    "boundary_edges": int((np.bincount(r.edges_unique_inverse) == 1).sum()),
    "nonmanifold_edges": int((np.bincount(r.edges_unique_inverse) > 2).sum()),
    "zero_area_faces": int((r.area_faces < 1e-12).sum()),
    "components": int(ncomp),
    "volume_mm3": round(float(r.volume), 2),
    "bbox_mm": [round(float(v), 2) for v in r.bounds.flatten()],
}
# snap loops
loops = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d32/loops/loops-d25.json")))["loops"]
tree = cKDTree(outer.reshape(-1, 3))
snap = []
for l in loops:
    pts = np.asarray(l["pts"], float)
    xyz = G.map_full(pts, prof, arc, th)
    d, _ = tree.query(xyz)
    snap.append({"name": l["name"], "points": len(pts), "max_snap_mm": round(float(d.max()), 3), "mean_snap_mm": round(float(d.mean()), 3)})
snap.sort(key=lambda x: -x["max_snap_mm"])
largest = snap[0]
report = {"shell": stats, "snap": snap, "largest_snap": largest}
json.dump(report, open(os.path.join(OUT, "shell-d33-report.json"), "w"), indent=2)
print(json.dumps(stats, indent=2))
print("snap largest", largest)
print("snap over 1.5", [s for s in snap if s["max_snap_mm"] > 1.5])
