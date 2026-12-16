import json
import os
import sys
from collections import defaultdict

import numpy as np
import trimesh
from scipy.spatial import Delaunay, cKDTree
from shapely import contains_xy
from shapely.geometry import Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_vest_solid as B
import build_whole_grid as W

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d38")
os.makedirs(OUT, exist_ok=True)
loops = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d32/loops/loops-d25.json")))["loops"]
outline = np.asarray([l for l in loops if l["name"] == "outline"][0]["pts"], float)
outline[:, 0] = np.clip(outline[:, 0], 0.0, 980.0)
# D38: flatten the hem. Collapse every outline point below z=120 to z=0
# so the bottom edge is one straight line and the lower side has no flange.
outline[:, 1] = np.where(outline[:, 1] < 120.0, 0.0, outline[:, 1])
holes = [Polygon(np.asarray(l["pts"], float)).buffer(0) for l in loops if l["name"] != "outline"]
dom = Polygon(outline).buffer(0)
for h in holes:
    dom = dom.difference(h)
dom = dom.buffer(0)
polys = [dom] if dom.geom_type == "Polygon" else [g for g in dom.geoms if g.geom_type == "Polygon"]
print("domain polys", len(polys), "area", dom.area)

profile = B.wrap_profile()
# D38: flatten the hem. Use the body section at z=120 for every row below
# z=120, so the bottom edge is one straight hem with no flange.
for _k in ("xc", "rx", "rz"):
    _v120 = float(np.interp(120.0, profile["zs"], profile[_k]))
    profile[_k] = np.where(profile["zs"] < 120.0, _v120, profile[_k])
arc_tab, th_tab = B._wrap_arc_table()
GRID = 2.5
boundary_pts = W.sample_domain(dom, 1.5)
xs = np.arange(0.0, W.U_TOTAL + 0.01, GRID)
zs = np.arange(0.0, B.HEIGHT_MM + 0.01, GRID)
gx, gz = np.meshgrid(xs, zs)
grid_pts = np.column_stack([gx.ravel(), gz.ravel()])
grid_pts = grid_pts[contains_xy(dom, grid_pts[:, 0], grid_pts[:, 1])]
if len(grid_pts):
    d, _ = cKDTree(boundary_pts).query(grid_pts)
    grid_pts = grid_pts[d > 0.9]
p2 = np.vstack([boundary_pts, grid_pts])
_, uniq = np.unique(np.round(p2, 5), axis=0, return_index=True)
p2 = p2[np.sort(uniq)]
tri = Delaunay(p2)
cents = p2[tri.simplices].mean(axis=1)
faces = tri.simplices[contains_xy(dom, cents[:, 0], cents[:, 1])]
ab = p2[faces[:, 1]] - p2[faces[:, 0]]
ac = p2[faces[:, 2]] - p2[faces[:, 0]]
area2 = 0.5 * np.abs(ab[:, 0] * ac[:, 1] - ab[:, 1] * ac[:, 0])
faces = faces[area2 > 1e-5]
used = np.unique(faces)
remap = np.full(len(p2), -1, int)
remap[used] = np.arange(len(used))
p2u = p2[used]
faces = remap[faces]
outer_v = W.map_full(p2u, profile, arc_tab, th_tab)
outer = trimesh.Trimesh(vertices=outer_v, faces=faces, process=False)
outer.merge_vertices()
if outer.face_normals[:, 1].mean() < 0:
    outer.invert()
nrm = np.asarray(outer.vertex_normals, float)
radial = outer.vertices - outer.vertices.mean(axis=0)
if float((nrm * radial).sum(axis=1).mean()) < 0.0:
    outer.invert()
    nrm = np.asarray(outer.vertex_normals, float)
inner_v = outer.vertices - nrm * B.THICKNESS_MM
edge_faces = defaultdict(list)
for fi, f in enumerate(outer.faces):
    for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
        edge_faces[(min(a, b), max(a, b))].append((fi, a, b))
walls = []
nv = len(outer.vertices)
for key, uses in edge_faces.items():
    if len(uses) != 1:
        continue
    _, a, b = uses[0]
    walls.append([a, b + nv, b])
    walls.append([a, a + nv, b + nv])
solid = trimesh.Trimesh(
    vertices=np.vstack([outer.vertices, inner_v]),
    faces=np.vstack([outer.faces, outer.faces[:, ::-1] + nv, np.asarray(walls, int)]),
    process=False,
)
solid.merge_vertices()
arr = solid.area_faces
good = arr > 1e-12
if not np.all(good):
    solid = trimesh.Trimesh(vertices=solid.vertices, faces=solid.faces[good], process=False)
    solid.merge_vertices()
solid.remove_unreferenced_vertices()
if solid.volume < 0:
    solid.invert()
parts = sorted(solid.split(only_watertight=False), key=lambda m: len(m.faces), reverse=True)
print("parts", len(parts), [len(p.faces) for p in parts[:5]])
solid = parts[0]
solid.merge_vertices()
solid.remove_unreferenced_vertices()
stl = os.path.join(OUT, "shell-d38.stl")
solid.export(stl)
read = trimesh.load(stl, force="mesh")
stats = B.mesh_stats(read)
import hashlib
h = hashlib.sha256(open(stl, "rb").read()).hexdigest()
stats["components"] = len(read.split(only_watertight=False))
stats["sha256"] = h
stats["bytes"] = os.path.getsize(stl)
json.dump(stats, open(os.path.join(OUT, "shell-d38-report.json"), "w"), indent=2)
print(json.dumps(stats, indent=2))
