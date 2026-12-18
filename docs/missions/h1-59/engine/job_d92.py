#!/usr/bin/env python3
"""D92: lift the six D91 rings along their axes until no ring vertex is inside D85."""
from __future__ import annotations
import json, os, sys, time, hashlib
import numpy as np
import cv2
import trimesh
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import parts

FAST = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d92-fast")
os.makedirs(FAST, exist_ok=True)
D85 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d85/vest-moulded-d85.stl")
D91_REP = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d91-fast/job-d91-report.json")
LOOPS = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d85/loops-d85.json")
STEP = 0.1


def sha256(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def outside_signed(gel, v):
    cp, dist, tid = trimesh.proximity.closest_point(gel, v)
    n = gel.face_normals[tid]
    s = np.einsum("ij,ij->i", v - cp, n)
    return dist * np.where(s >= 0, 1.0, -1.0)


def render_scene(bodies, view="front", ppm=1.2, angle=0.0, center=None, half=None, bg=238):
    all_tri, all_col, all_depth = [], [], []
    for mesh, col in bodies:
        v = np.asarray(mesh.vertices, float); f = np.asarray(mesh.faces, int)
        tri = v[f]
        if angle:
            a = np.deg2rad(angle); c, s = np.cos(a), np.sin(a)
            R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
            tri = tri @ R.T
        fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        ln = np.linalg.norm(fn, axis=1); ln[ln == 0] = 1; fn = fn / ln[:, None]
        depth = tri[:, :, 1].mean(1)
        light = np.array([0.25, -0.85, 0.45]) if view != "back" else np.array([-0.25, 0.85, 0.45])
        light = light / np.linalg.norm(light)
        shade = np.clip(np.abs(fn @ light), 0, 1)
        base = np.asarray(col, float)
        cols = np.clip(base[None, :] * (0.45 + 0.65 * shade[:, None]), 0, 255).astype(np.uint8)
        all_tri.append(tri); all_col.append(cols); all_depth.append(depth)
    tri = np.concatenate(all_tri); cols = np.concatenate(all_col); depth = np.concatenate(all_depth)
    p = tri[:, :, [0, 2]]
    if center is not None and half is not None:
        mn = np.array([center[0] - half, center[2] - half]); mx = np.array([center[0] + half, center[2] + half])
        W = H = int(round(2 * half * ppm))
        px = (p[:, :, 0] - mn[0]) * ppm; py = (mx[1] - p[:, :, 1]) * ppm
    else:
        mn = p.reshape(-1, 2).min(0); mx = p.reshape(-1, 2).max(0)
        W = int(round((mx[0] - mn[0]) * ppm)) + 20; H = int(round((mx[1] - mn[1]) * ppm)) + 20
        px = (p[:, :, 0] - mn[0]) * ppm + 10; py = (mx[1] - p[:, :, 1]) * ppm + 10
    img = np.full((H, W, 3), bg, np.uint8)
    order = np.argsort(-depth) if view != "back" else np.argsort(depth)
    for i in order:
        poly = np.array([[px[i, 0], py[i, 0]], [px[i, 1], py[i, 1]], [px[i, 2], py[i, 2]]], np.int32)
        cv2.fillConvexPoly(img, poly, tuple(int(c) for c in cols[i]))
    return img


def component_info(mesh):
    v = np.asarray(mesh.vertices, float); f = np.asarray(mesh.faces, int)
    n = len(v)
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    g = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n))
    ncomp, lab = connected_components(g, directed=False)
    out = []
    for c in range(ncomp):
        fidx = np.where(lab[f[:, 0]] == c)[0]; fc = f[fidx]
        edges = np.sort(np.vstack([fc[:, [0, 1]], fc[:, [1, 2]], fc[:, [2, 0]]]), axis=1)
        uniq, cnt = np.unique(edges, axis=0, return_counts=True)
        tri = v[fc]
        area = 0.5 * np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
        vol = float(np.einsum("ij,ij->i", tri[:, 0], np.cross(tri[:, 1], tri[:, 2])).sum() / 6.0)
        out.append({"faces": int(len(fc)), "watertight": bool((cnt == 2).all()),
                    "boundary_edges": int((cnt == 1).sum()), "nonmanifold_edges": int((cnt > 2).sum()),
                    "zero_area_triangles": int((area < 1e-12).sum()), "volume": round(vol, 3),
                    "bounds_min": [round(float(x), 3) for x in v[fc].reshape(-1, 3).min(0)],
                    "bounds_max": [round(float(x), 3) for x in v[fc].reshape(-1, 3).max(0)]})
    return out


def main():
    t0 = time.time()
    gel = trimesh.load(D85, force="mesh", process=False)
    gel_vol = float(gel.volume); gel_bounds = gel.bounds.copy()
    rep91 = json.load(open(D91_REP))
    rec91 = {r["name"]: r for r in rep91["rings"]}
    parts_data = {r["name"]: r for r in json.load(open(os.path.join(HERE, "parts", "six_rings.json")))["rings"]}
    rings = parts.build_six_rings()
    loops = json.load(open(LOOPS))["loops"]
    loop_pts = np.vstack([np.asarray(l["vertices_xyz"], float) for l in loops])
    loop_tree = cKDTree(loop_pts)
    out_rings = []
    for r in rings:
        r91 = rec91[r["name"]]
        axis = np.asarray(r91["axis"], float); axis = axis / np.linalg.norm(axis)
        center = np.asarray(r91["center_mm"], float)
        old_axis = np.asarray(r91["old_axis"], float); old_axis = old_axis / np.linalg.norm(old_axis)
        m = r["mesh"].copy()
        v0 = np.asarray(m.vertices, float)
        v0 = v0 - v0.mean(0)
        R = trimesh.geometry.align_vectors(old_axis, axis)
        v0 = v0 @ R[:3, :3].T + center

        if r["name"] == "side-loop-left":
            hit = np.asarray(r91["contact_point_mm"], float)
            fn_all = gel.face_normals; cen_all = gel.triangles_center
            sel = (fn_all @ axis > 0.15) & (np.linalg.norm(cen_all - hit, axis=1) < 14.0)
            surf = gel.submesh([np.where(sel)[0]], append=True)
        else:
            surf = gel

        def eval_lift(steps):
            vv = v0 + (steps * STEP) * axis
            sd = outside_signed(surf, vv)
            return float(sd.min()), float(sd.max()), int((sd < 0).sum()), vv, sd

        mn, mx, nin, vv, sd = eval_lift(0)
        # choose first 0.1 mm step with no inside vertex and min gap 0.00-0.10 mm
        n = 0 if (nin == 0 and 0.0 <= mn <= 0.10) else max(1, int(np.ceil((0.02 - mn) / STEP)))
        for _ in range(6):
            mn, mx, nin, vv, sd = eval_lift(n)
            if nin == 0 and 0.0 <= mn <= 0.10:
                break
            adj = int(round((0.05 - mn) / STEP))
            if adj == 0:
                adj = 1 if mn < 0 else -1
            n = max(0, n + adj)
        m.vertices = vv
        d_loop, _ = loop_tree.query(vv)
        out_rings.append({
            "name": r["name"], "mesh": m, "axis": [round(float(x), 5) for x in axis],
            "contact_point_mm": r91["contact_point_mm"],
            "d91_center_mm": [round(float(x), 3) for x in center],
            "center_mm": [round(float(x), 3) for x in m.centroid],
            "lift_mm": round(float(n * STEP), 3),
            "min_gap_mm": round(mn, 4), "max_gap_mm": round(mx, 4),
            "inside_vertices": int(nin),
            "bbox_min_mm": [round(float(x), 3) for x in m.bounds[0]],
            "bbox_max_mm": [round(float(x), 3) for x in m.bounds[1]],
            "major_radius_mm": r["major_radius_mm"], "minor_radius_mm": r["minor_radius_mm"],
            "watertight": bool(m.is_watertight), "faces": int(len(m.faces)),
            "min_dist_to_hole_loop_mm": round(float(d_loop.min()), 3),
        })
        print("RING", r["name"], "lift_mm", out_rings[-1]["lift_mm"], "min_gap", out_rings[-1]["min_gap_mm"],
              "max_gap", out_rings[-1]["max_gap_mm"], "inside", out_rings[-1]["inside_vertices"],
              "center", out_rings[-1]["center_mm"], "axis", out_rings[-1]["axis"],
              "hole_dist", out_rings[-1]["min_dist_to_hole_loop_mm"], flush=True)
    clear = []
    for i in range(len(out_rings)):
        for j in range(i + 1, len(out_rings)):
            a = np.asarray(out_rings[i]["mesh"].vertices, float); b = np.asarray(out_rings[j]["mesh"].vertices, float)
            d, _ = cKDTree(b).query(a)
            clear.append({"a": out_rings[i]["name"], "b": out_rings[j]["name"], "min_clearance_mm": round(float(d.min()), 3)})
    min_clear = min(c["min_clearance_mm"] for c in clear)
    print("RING CLEARANCE min", min_clear, flush=True)
    asm = trimesh.util.concatenate([gel] + [r["mesh"] for r in out_rings])
    stl_path = os.path.join(FAST, "vest-d85-six-rings-d92.stl")
    asm.export(stl_path)
    chk = trimesh.load(stl_path, force="mesh", process=True)
    comp_info = component_info(chk)
    gel_comp = max(comp_info, key=lambda x: abs(x["volume"]))
    gel_unchanged = (abs(gel_comp["volume"] - gel_vol) < 1e-2 and
                     np.allclose(gel_comp["bounds_min"], gel_bounds[0], atol=1e-2) and
                     np.allclose(gel_comp["bounds_max"], gel_bounds[1], atol=1e-2))
    width = gel_comp["bounds_max"][0] - gel_comp["bounds_min"][0]
    print("ASSEMBLY bodies", len(comp_info), "gel_unchanged", gel_unchanged, "width", round(width, 3),
          "all_watertight", all(c["watertight"] for c in comp_info),
          "boundary", sum(c["boundary_edges"] for c in comp_info),
          "nonmanifold", sum(c["nonmanifold_edges"] for c in comp_info),
          "zero_area", sum(c["zero_area_triangles"] for c in comp_info), flush=True)
    gel_col = (150, 160, 165); ring_col = (30, 120, 245)
    bodies = [(gel, gel_col)] + [(r["mesh"], ring_col) for r in out_rings]
    pics = {}
    for name, view, ang in [("front", "front", 0.0), ("back", "back", 0.0), ("three-quarter", "front", 35.0)]:
        img = render_scene(bodies, view=view, ppm=1.2, angle=ang, bg=238)
        p = os.path.join(FAST, f"D92-{name}.png"); cv2.imwrite(p, img); pics[name] = p
    c = np.asarray(out_rings[0]["center_mm"], float)
    img = render_scene(bodies, view="front", ppm=8.0, center=c, half=18.0, bg=242)
    p = os.path.join(FAST, "D92-closeup-chest-ring.png"); cv2.imwrite(p, img); pics["closeup_chest"] = p
    cs = np.asarray(out_rings[4]["center_mm"], float)  # side-loop-left
    img = render_scene(bodies, view="front", ppm=8.0, angle=90.0, center=[0.0, 0.0, cs[2]], half=18.0, bg=242)
    p = os.path.join(FAST, "D92-closeup-side-loop.png"); cv2.imwrite(p, img); pics["closeup_side"] = p
    rep = {
        "job": "D92 lift six rings until no vertex inside D85",
        "d85_stl": os.path.relpath(D85, ROOT), "d85_sha256": sha256(D85),
        "assembly_stl": os.path.relpath(stl_path, ROOT), "assembly_sha256": sha256(stl_path),
        "assembly_bytes": os.path.getsize(stl_path),
        "rings": [{k: v for k, v in r.items() if k != "mesh"} for r in out_rings],
        "ring_clearance": clear, "min_ring_clearance_mm": min_clear,
        "assembly": {"bodies": len(comp_info), "components": comp_info,
                     "gel_unchanged": bool(gel_unchanged), "gel_volume_mm3": round(gel_vol, 3),
                     "chest_width_mm": round(float(width), 3),
                     "all_watertight": all(c["watertight"] for c in comp_info),
                     "total_boundary_edges": sum(c["boundary_edges"] for c in comp_info),
                     "total_nonmanifold_edges": sum(c["nonmanifold_edges"] for c in comp_info),
                     "total_zero_area_triangles": sum(c["zero_area_triangles"] for c in comp_info)},
        "pictures": {k: os.path.relpath(v, ROOT) for k, v in pics.items()},
        "seconds": round(time.time() - t0, 2),
    }
    json.dump(rep, open(os.path.join(FAST, "job-d92-report.json"), "w"), indent=1)
    print("DONE seconds", rep["seconds"], flush=True)


if __name__ == "__main__":
    main()
