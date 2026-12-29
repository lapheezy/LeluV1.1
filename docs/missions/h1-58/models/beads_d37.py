import hashlib
import json
import os
import sys

import cv2
import numpy as np
import trimesh
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import build_vest_solid as B
import build_whole_grid as W
import render_whole_vest as R
import render_worker

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d37")
PICS = os.path.join(OUT, "pics")
os.makedirs(PICS, exist_ok=True)
shell = trimesh.load(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d34/shell-d34.stl"), force="mesh")
loops = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d32/loops/loops-d25.json")))["loops"]
profile = B.wrap_profile()
arc_tab, th_tab = B._wrap_arc_table()


def to3d(pts):
    return W.map_full(np.asarray(pts, float), profile, arc_tab, th_tab)


def plane_normal(p3):
    c = p3.mean(axis=0)
    _u, _s, vt = np.linalg.svd(p3 - c)
    n = vt[-1]
    return c, n / np.linalg.norm(n)


beads = []
rows = []
for l in loops:
    name = l["name"]
    if name == "outline":
        continue
    pts = np.asarray(l["pts"], float)
    p3 = to3d(pts)
    c, n = plane_normal(p3)
    xc, _rx, _rz = B.wrap_section(profile, np.array([c[2]]))
    axis = np.array([float(xc[0]), 0.0, c[2]])
    if np.dot(n, axis - c) < 0:
        n = -n
    base = p3 - n * 1.0
    top = base + n * 4.0
    # Constant 1.5 mm wall: offset each loop point along its local in-plane
    # outward normal, not along a ray from the centroid.
    tangent = np.roll(p3, -1, axis=0) - np.roll(p3, 1, axis=0)
    radial = p3 - c
    radial = radial - np.outer(radial @ n, n)
    side = np.cross(n, tangent)
    side = side / np.maximum(np.linalg.norm(side, axis=1)[:, None], 1e-9)
    flip = np.sign(np.sum(side * radial, axis=1))[:, None]
    side = side * np.where(flip == 0, 1.0, flip)
    outer_base = base + side * 1.5
    outer_top = top + side * 1.5
    nv = len(p3)
    V = np.vstack([base, top, outer_base, outer_top])
    faces = []
    for i in range(nv):
        j = (i + 1) % nv
        # inner wall: base -> top
        faces += [[i, j, nv + j], [i, nv + j, nv + i]]
        # end face: top -> outer_top
        faces += [[nv + i, nv + j, 3 * nv + j], [nv + i, 3 * nv + j, 3 * nv + i]]
        # outer wall: outer_top -> outer_base
        faces += [[3 * nv + i, 3 * nv + j, 2 * nv + j], [3 * nv + i, 2 * nv + j, 2 * nv + i]]
        # base face: outer_base -> base
        faces += [[2 * nv + i, 2 * nv + j, j], [2 * nv + i, j, i]]
    m = trimesh.Trimesh(vertices=V, faces=np.asarray(faces), process=True)
    m.merge_vertices()
    m.fix_normals()
    if m.volume < 0:
        m.invert()
    per = float(sum(np.linalg.norm(p3[(i + 1) % nv] - p3[i]) for i in range(nv)))
    expected = per * 1.5 * 4.0
    b = m.bounds
    rows.append({
        "name": name,
        "loop_perimeter_mm": round(per, 3),
        "wall_mm": 1.5,
        "length_mm": 4.0,
        "volume_mm3": round(float(m.volume), 3),
        "expected_mm3": round(expected, 3),
        "ratio": round(float(m.volume) / expected, 4) if expected else None,
        "bbox_mm": [round(float(v), 3) for v in b.flatten()],
        "watertight": bool(m.is_watertight),
    })
    beads.append({"name": name, "mesh": m, "volume": float(m.volume), "watertight": bool(m.is_watertight)})

# clearance
clear = []
for i in range(len(beads)):
    for j in range(i + 1, len(beads)):
        d = cKDTree(beads[i]["mesh"].vertices).query(beads[j]["mesh"].vertices)[0].min()
        if d < 1.0:
            clear.append({"a": beads[i]["name"], "b": beads[j]["name"], "distance_mm": round(float(d), 4)})
min_clear = min([c["distance_mm"] for c in clear], default=None)

# bead set
allv, allf, off = [], [], 0
for b in beads:
    allv.append(b["mesh"].vertices)
    allf.append(b["mesh"].faces + off)
    off += len(b["mesh"].vertices)
bm = trimesh.Trimesh(vertices=np.vstack(allv), faces=np.vstack(allf), process=False)
bm.export(os.path.join(OUT, "bead-set-d37.stl"))
# assembly
asm = trimesh.util.concatenate([shell, bm])
asm.export(os.path.join(OUT, "vest-assembly-d37.stl"))

checks = {
    "bead_count": len(beads),
    "beads_watertight": all(b["watertight"] for b in beads),
    "bead_set_watertight": bool(bm.is_watertight),
    "assembly_watertight": bool(asm.is_watertight),
    "body_count": len(asm.split(only_watertight=False)),
    "min_clearance_mm": min_clear,
    "clearance_ok": min_clear is not None and min_clear >= 0.05,
    "all_volumes_ge_100": all(r["volume_mm3"] >= 100 for r in rows),
    "all_ratios_080_120": all(0.8 <= r["ratio"] <= 1.2 for r in rows),
}
checks["pass"] = all([
    checks["bead_count"] == 42,
    checks["beads_watertight"],
    checks["bead_set_watertight"],
    checks["assembly_watertight"],
    checks["body_count"] == 43,
    checks["clearance_ok"],
    checks["all_volumes_ge_100"],
    checks["all_ratios_080_120"],
])
res = {
    "rows": rows,
    "outline": "left out: outline is the perimeter trim, not a 4 mm through-hole bead; expected about 18,900 mm3 if built",
    "clearance_pairs_under_1mm": clear,
    "checks": checks,
    "bead_set_volume_mm3": round(float(bm.volume), 3),
    "bead_set_triangles": len(bm.faces),
    "assembly_volume_mm3": round(float(asm.volume), 3),
    "assembly_triangles": len(asm.faces),
}
json.dump(res, open(os.path.join(OUT, "d37-report.json"), "w"), indent=2)

# pictures
views = {
    "assembly-front": render_worker._camera("front", None, None, up_axis="z"),
    "assembly-back": render_worker._camera("back", None, None, up_axis="z"),
    "assembly-3q": render_worker._camera(None, 35.0, 15.0, up_axis="z"),
}
paths = []
for name, cam in views.items():
    img = R.render_view(asm, cam, mm_per_px=1.0 / 4.0)
    cv2.putText(img, f"D37 assembly {name}  4 px = 1 mm", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2, cv2.LINE_AA)
    p = os.path.join(PICS, f"step8d37-{name}.png")
    cv2.imwrite(p, img)
    paths.append(p)
img = R.render_view(bm, render_worker._camera("front", None, None, up_axis="z"), mm_per_px=1.0 / 4.0)
cv2.putText(img, "D37 bead set  4 px = 1 mm", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2, cv2.LINE_AA)
p = os.path.join(PICS, "step8d37-bead-set.png")
cv2.imwrite(p, img)
paths.append(p)
chain = {}
for p in paths + [os.path.join(OUT, "d37-report.json"), os.path.join(OUT, "bead-set-d37.stl"), os.path.join(OUT, "vest-assembly-d37.stl")]:
    chain[os.path.relpath(p, ROOT)] = hashlib.sha256(open(p, "rb").read()).hexdigest()
json.dump(chain, open(os.path.join(OUT, "hash-chain-d37.json"), "w"), indent=2)
print(json.dumps({"checks": checks, "total_bead_volume": res["bead_set_volume_mm3"], "min_clear": min_clear, "rows": len(rows)}, indent=2))
