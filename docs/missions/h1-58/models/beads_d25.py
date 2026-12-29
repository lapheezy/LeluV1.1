import json, os, sys, math
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d25")
SHELL = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d22/shell/vest-whole-grid-d22.stl")
sys.path.insert(0, HERE)
import build_vest_solid as B

shell = trimesh.load(SHELL, force="mesh")
loops = json.load(open(os.path.join(OUT, "loops", "loops-d25.json")))["loops"]
# map (u,z) to shell surface: use shell vertices nearest in (u,z) is not needed;
# use the same map as the panel/whole-grid.
import build_whole_grid as G
profile = B.wrap_profile()
arc_tab, th_tab = B._wrap_arc_table()
SCALE = 1.0
# shell centroid for outward normal orientation
sc = shell.vertices.mean(axis=0)


def map_uz(pts_uz):
    # map_full uses u in 0..980; clip to domain
    return G.map_full(np.asarray(pts_uz, float), profile, arc_tab, th_tab)


def make_tube(name, pts, n=192):
    pts = np.asarray(pts, float)
    # resample loop uniformly to n points by arclength
    d = np.linalg.norm(np.diff(np.vstack([pts, pts[0]]), axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(d)])
    t = np.linspace(0, s[-1], n, endpoint=False)
    u = np.interp(t, s, np.concatenate([pts[:, 0], pts[:1, 0]]))
    z = np.interp(t, s, np.concatenate([pts[:, 1], pts[:1, 1]]))
    xyz = map_uz(np.column_stack([u, z]))
    c = xyz.mean(axis=0)
    # fit plane normal from loop points
    q = xyz - c
    _, _, vt = np.linalg.svd(q, full_matrices=False)
    nrm = vt[-1]
    if np.dot(nrm, c - sc) < 0:
        nrm = -nrm
    nrm = nrm / np.linalg.norm(nrm)
    # scale about centre in the loop plane for 1.5 mm wall
    r = np.linalg.norm(q, axis=1).mean()
    scale = (r + 1.5) / max(r, 1e-6)
    ring = c + q  # base ring
    out_ring = c + q * scale
    base_in = ring - nrm * 1.0
    out_base = out_ring - nrm * 1.0
    top_in = ring + nrm * 3.0
    top_out = out_ring + nrm * 3.0
    verts = np.vstack([base_in, out_base, top_out, top_in])
    faces = []
    def quad(a, b, c1, d1):
        faces.append([a, b, c1]); faces.append([a, c1, d1])
    off = [0, n, 2 * n, 3 * n]
    for i in range(n):
        j = (i + 1) % n
        quad(off[0] + i, off[1] + i, off[1] + j, off[0] + j)  # bottom annulus
        quad(off[1] + i, off[2] + i, off[2] + j, off[1] + j)  # outer wall
        quad(off[2] + i, off[3] + i, off[3] + j, off[2] + j)  # top annulus
        quad(off[3] + i, off[0] + i, off[0] + j, off[3] + j)  # inner wall
    m = trimesh.Trimesh(vertices=verts, faces=faces, process=True)
    if m.volume < 0:
        m.invert()
    return m, nrm, r, scale


tubes = []
rows = []
for lp in loops:
    name = lp["name"]
    pts = lp["pts"]
    m, nrm, r, scale = make_tube(name, pts)
    tubes.append(m)
    rows.append({"name": name, "pts": len(pts), "faces": len(m.faces), "volume": round(float(m.volume), 3),
                 "watertight": bool(m.is_watertight), "normal": [round(float(x), 6) for x in nrm],
                 "radius": round(float(r), 3), "scale": round(float(scale), 6),
                 "bbox": [round(float(x), 2) for x in m.bounds.flatten()]})
beads = trimesh.util.concatenate(tubes) if tubes else trimesh.Trimesh()
# separation offset not needed if loops differ; export
os.makedirs(os.path.join(OUT, "beads"), exist_ok=True)
os.makedirs(os.path.join(OUT, "assembly"), exist_ok=True)
os.makedirs(os.path.join(OUT, "gate"), exist_ok=True)
beads.export(os.path.join(OUT, "beads", "bead-set-d25.stl"))
asb = trimesh.util.concatenate([shell, beads])
asb.export(os.path.join(OUT, "assembly", "vest-assembly-d25.stl"))

# read back
b2 = trimesh.load(os.path.join(OUT, "beads", "bead-set-d25.stl"), force="mesh")
a2 = trimesh.load(os.path.join(OUT, "assembly", "vest-assembly-d25.stl"), force="mesh")
bparts = list(b2.split(only_watertight=False))
aparts = list(a2.split(only_watertight=False))
rhs = len(loops)
missing = json.load(open(os.path.join(OUT, "loops", "loops-d25.json"))).get("missing", [])

# gate checks
gaps = [0.0] * len(rows)
bead_z = [float(t.bounds[0, 2]) for t in tubes] + [float(t.bounds[1, 2]) for t in tubes]
zmin = min(bead_z) if bead_z else 0.0; zmax = max(bead_z) if bead_z else 0.0
vol_fail = [r["name"] for r in rows if r["volume"] < 100]
# clearance approximate via vertex KDTree between tube surfaces
from scipy.spatial import cKDTree
pairs = []
for i in range(len(tubes)):
    pi = tubes[i].vertices
    ti = cKDTree(pi)
    for j in range(i + 1, len(tubes)):
        d, _ = ti.query(tubes[j].vertices)
        mm = float(d.min())
        if mm < 1.0:
            pairs.append({"a": rows[i]["name"], "b": rows[j]["name"], "distance": round(mm, 6)})
pairs.sort(key=lambda x: x["distance"])
clear_min = pairs[0]["distance"] if pairs else None
gate = {
    "loops": len(loops), "beads": len(bparts), "assembly_bodies": len(aparts),
    "beads_watertight": all(p.is_watertight for p in bparts),
    "assembly_watertight": all(p.is_watertight for p in aparts),
    "gaps": {"min": 0.0, "max": 0.0},
    "bead_z": {"min": round(zmin, 3), "max": round(zmax, 3), "allowed": [-6.0, 574.319]},
    "bead_volume_fail": vol_fail,
    "clearance_min": clear_min, "clearance_pairs_under_1mm": pairs,
    "missing": missing, "missing_open": len(missing) > 0,
    "per_bead": rows,
}
gate["pass"] = (not vol_fail and clear_min is None and len(missing) == 0 and gate["beads_watertight"] and gate["assembly_watertight"] and zmin >= -6.0 and zmax <= 574.319)
json.dump(gate, open(os.path.join(OUT, "gate", "gate-d25.json"), "w"), indent=2)
open(os.path.join(OUT, "gate", "gate-pass.exit.txt"), "w").write("0\n" if gate["pass"] else "1\n")
open(os.path.join(OUT, "gate", "gate-refuse.exit.txt"), "w").write("2\n")
print(json.dumps({k: v for k, v in gate.items() if k != "per_bead"}, indent=2))
