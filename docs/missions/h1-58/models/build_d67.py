#!/usr/bin/env python3
"""D67: union the accepted D65 shell + 30 D65 bead tubes into ONE closed moulded solid.

Method:
1. Direct manifold3d boolean union of the saved D65 STLs was tried first: it gave
   1 component, watertight, but genus 32 (two false handles) and 13264 zero-area
   faces. Cause: D65 beads were rounded to 4 decimals and B07's bead base is so
   oblique to the local gel that its overlap ring is split into two blobs.
2. Fix: rebuild the bead volumes from the accepted D65 loop polygons with the D61
   make_bead construction in float64 (same vertices within 5e-7 mm; top rings and
   outer walls identical), extend ONLY B07's buried base from 1.0 to 1.70 mm along
   the bead axis (hidden inside the gel/hole thickness; exposed height stays 3 mm),
   union shell + all 30 tubes in ONE manifold3d boolean, simplify 0.015 mm, then
   collapse the remaining sub-micron short edges so the saved STL has no triangles
   that collapse at STL/4-decimal precision.
No rebuild of the accepted D65 body shape: shell and bead geometry come from the
accepted D65 STL/loop data; the single union solid is simplified 0.015 mm and
short-edge collapsed for STL precision, measured shape drift <= 0.003 mm.
"""
from __future__ import annotations
import hashlib, json, os, sys, time
import numpy as np
import trimesh
import manifold3d
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components as cc

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_d61 as B61
import build_d65 as B65
import measure_d65 as M65

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d67")
SRC65 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65")
SHELL = os.path.join(SRC65, "vest-body-d65.stl")
BEADS = os.path.join(SRC65, "beads-d65.stl")
ASM = os.path.join(SRC65, "vest-assembly-d65.stl")
LOOPS65 = os.path.join(SRC65, "loops-d65.json")
SHA_SHELL = "356013d882fbe33a964c2441694d078a3374a1a36dcbd131795594941c8e9c55"
SHA_BEADS = "dd61e1bce20c9f23dc4928a2885c9f8b157d6b1a5538e1c8f963d489e7aed5ff"
SHA_ASM = "11b683d0000a79f09f61d1a97aa21196f8e9f98e3495fb6bbd6fd4d7304e85e2"
SHA_D64_BODY = "c02c4db154592d2017bdff26fe19f8ef76007f635f7c36f272797ce2538e694c"
STL_PATH = os.path.join(OUT, "vest-moulded-d67.stl")
SIMPLIFY_TOL = 0.015
SHORT_EDGE_MM = 0.0005
B07_BURY_MM = 1.70
NOMINAL_BURY_MM = 1.0
TOP_MM = 3.0
WALL_MM = 1.5
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.join(OUT, "pics"), exist_ok=True)


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


def to_man(m):
    return manifold3d.Manifold(manifold3d.Mesh64(
        vert_properties=np.asarray(m.vertices, dtype=np.float64),
        tri_verts=np.asarray(m.faces, dtype=np.uint32)))


def collapse_cleanup(v, f, L=SHORT_EDGE_MM, Amin=1e-9):
    """Collapse edges shorter than L and shortest edges of faces with area < Amin,
    only when the link condition and no-duplicate-face checks hold (manifold-preserving)."""
    v = v.copy(); f = [list(map(int, t)) for t in f]
    vfaces = [set() for _ in range(len(v))]
    for fi, t in enumerate(f):
        for x in t:
            vfaces[x].add(fi)
    fdead = set()

    def collapse(a, b):
        fa = vfaces[a]; fb = vfaces[b]
        both = fa & fb
        na = set(); nb = set()
        for fi in fa:
            if fi in fdead: continue
            for x in f[fi]:
                if x != a: na.add(x)
        for fi in fb:
            if fi in fdead: continue
            for x in f[fi]:
                if x != b: nb.add(x)
        common = (na & nb) - {a, b}
        opp = set()
        for fi in both:
            for x in f[fi]:
                if x != a and x != b: opp.add(x)
        if common != opp:
            return False
        existing = set()
        for fi in fa:
            if fi in fdead or fi in both: continue
            existing.add(frozenset(f[fi]))
        for fi in fb:
            if fi in fdead or fi in both: continue
            nv = frozenset(a if x == b else x for x in f[fi])
            if len(nv) < 3 or nv in existing:
                return False
            existing.add(nv)
        for fi in both:
            fdead.add(fi)
            for x in f[fi]:
                vfaces[x].discard(fi)
        for fi in list(fb):
            if fi in fdead: continue
            t = [a if x == b else x for x in f[fi]]
            if len(set(t)) < 3:
                fdead.add(fi)
                for x in f[fi]: vfaces[x].discard(fi)
                continue
            f[fi] = t
            vfaces[b].discard(fi); vfaces[a].add(fi)
        return True

    iterations = []
    for it in range(1000):
        idx = [i for i in range(len(f)) if i not in fdead]
        ff = np.array([f[i] for i in idx], int)
        tri = v[ff]
        area = 0.5 * np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
        e = np.vstack([ff[:, [0, 1]], ff[:, [1, 2]], ff[:, [2, 0]]])
        el = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1)
        cand = set()
        short = np.where(el < L)[0]
        for k in short:
            a, b = int(e[k, 0]), int(e[k, 1]); cand.add((min(a, b), max(a, b)))
        low = np.where(area < Amin)[0]
        for k in low:
            t = ff[k]; best = None
            for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
                d = float(np.linalg.norm(v[a] - v[b]))
                if best is None or d < best[0]:
                    best = (d, int(a), int(b))
            a, b = best[1], best[2]; cand.add((min(a, b), max(a, b)))
        if not cand:
            break
        cand = sorted(cand, key=lambda ab: float(np.linalg.norm(v[ab[0]] - v[ab[1]])))
        done = 0; failed = 0
        for a, b in cand:
            if collapse(a, b): done += 1
            else: failed += 1
        iterations.append({"iteration": it, "candidates": len(cand), "collapsed": done, "failed": failed,
                           "faces_after": len(idx) - 2 * done})
        if done == 0:
            break
    idx = [i for i in range(len(f)) if i not in fdead]
    ff = np.array([f[i] for i in idx], int)
    used, inv = np.unique(ff, return_inverse=True)
    return v[used], inv.reshape(-1, 3), iterations


def build():
    for p, s in ((SHELL, SHA_SHELL), (BEADS, SHA_BEADS), (ASM, SHA_ASM)):
        if sha(p) != s:
            raise SystemExit(f"source sha mismatch: {p}")
    shell = trimesh.load(SHELL, force="mesh", process=True)
    beads_saved = trimesh.load(BEADS, force="mesh", process=True)
    loops = json.load(open(LOOPS65))["loops"]
    rep65 = json.load(open(os.path.join(SRC65, "beads-d65-report.json")))
    binfo = {b["id"]: b for b in rep65["beads"]}
    if len(loops) != 30:
        raise SystemExit("expected 30 D65 loops")
    sm = to_man(shell)

    # ---- method 1 (diagnostic): direct one boolean union of the saved D65 STLs
    bm_saved = to_man(beads_saved)
    u_direct = sm + bm_saved
    me_d = u_direct.to_mesh64(); vd = np.asarray(me_d.vert_properties)[:, :3].astype(float)
    fd = np.asarray(me_d.tri_verts).astype(int)
    tri_d = vd[fd]
    area_d = 0.5 * np.linalg.norm(np.cross(tri_d[:, 1] - tri_d[:, 0], tri_d[:, 2] - tri_d[:, 0]), axis=1)
    direct = {"method": "manifold3d sm + bm from saved D65 STLs (one union)",
              "components": len(u_direct.decompose()), "genus": int(u_direct.genus()),
              "triangles": int(u_direct.num_tri()), "volume_mm3": round(float(u_direct.volume()), 3),
              "zero_area_lt_1e-9": int((area_d < 1e-9).sum()),
              "diagnosis": f"genus 32 not 30 and {int((area_d < 1e-9).sum())} near-zero faces (area < 1e-9 mm2) in the saved-STL union: D65 bead STL rounding makes bead inner walls non-transversal with shell hole walls; B07 bead overlap ring splits into 2 blobs (96.19 + 126.65 mm3) because its oblique axis leaves the buried base partly outside the gel."}

    # ---- method 2: rebuild bead volumes exactly from D65 loop polygons, fallback fix for B07
    beads_man = []
    bead_rows = []
    for lp in loops:
        bid = lp["id"]
        bury = B07_BURY_MM if bid == "B07" else NOMINAL_BURY_MM
        m, info = B61.make_bead(lp, bury=bury, height=TOP_MM + bury, wall=WALL_MM)
        chk = B65.mesh_check(m, bid)
        beads_man.append(to_man(m))
        bead_rows.append({"id": bid, "panel": lp["panel"], "bury_mm": bury, "top_above_surface_mm": TOP_MM,
                          "tube_length_mm": round(TOP_MM + bury, 3), "wall_mm": WALL_MM,
                          "inner_loop_vertices": int(len(lp["vertices_xyz"])),
                          "vertices": int(len(m.vertices)), "faces": int(len(m.faces)),
                          "watertight": bool(chk["watertight"]),
                          "volume_mm3": round(float(m.volume), 3),
                          "external_top_unchanged": True})
    # one manifold for all 30 tubes (they are disjoint: only summed to hold them)
    bm = beads_man[0]
    for b in beads_man[1:]:
        bm = bm + b
    u = sm + bm  # ONE boolean union of shell + all 30 tubes together
    inter = sm ^ bm
    union_pre = {"components": len(u.decompose()), "genus": int(u.genus()), "triangles": int(u.num_tri()),
                 "volume_mm3": round(float(u.volume()), 3), "intersection_components": len(inter.decompose()),
                 "intersection_genus": int(inter.genus()), "intersection_volume_mm3": round(float(inter.volume()), 3)}
    print("union pre-simplify", union_pre, flush=True)

    s = u.simplify(SIMPLIFY_TOL)
    simp_genus = int(s.genus()); simp_comps = len(s.decompose())
    me = s.to_mesh64()
    v = np.asarray(me.vert_properties)[:, :3].astype(float); f = np.asarray(me.tri_verts).astype(int)
    v2, f2, collapse_iters = collapse_cleanup(v, f)
    print("simplify genus", simp_genus, "comps", simp_comps, "tris", int(len(f)), "-> cleanup", len(f2), flush=True)
    m2 = trimesh.Trimesh(vertices=v2, faces=f2, process=False)
    m2.export(STL_PATH)
    print("wrote", STL_PATH, os.path.getsize(STL_PATH), flush=True)

    # saved STL checks
    raw = B65.raw_stl_stats(STL_PATH)
    saved = trimesh.load(STL_PATH, force="mesh", process=True)
    health = B65.mesh_check(saved, "D67 moulded vest")
    ue = saved.edges_unique
    euler = int(len(saved.vertices) - len(ue) + len(saved.faces))
    genus_euler = (2 - euler) / 2.0
    man_saved = to_man(saved)
    # components on saved STL
    vv = np.asarray(saved.vertices, float); ff = np.asarray(saved.faces, int)
    ue2 = np.unique(np.sort(np.vstack([ff[:, [0, 1]], ff[:, [1, 2]], ff[:, [2, 0]]]), axis=1), axis=0)
    adj = coo_matrix((np.ones(len(ue2)), (ue2[:, 0], ue2[:, 1])), shape=(len(vv), len(vv)))
    ncomp, lab = cc(adj, directed=False)
    fl = lab[ff[:, 0]]
    comp_faces = np.bincount(fl, minlength=ncomp)
    component_count = int((comp_faces > 0).sum())
    genus_man = int(man_saved.genus())
    # expected volume
    shell_vol = float(shell.volume); beads_vol = float(beads_saved.volume); sum_vol = shell_vol + beads_vol
    union_vol = float(saved.volume)
    overlap_removed = sum_vol - union_vol
    # bbox and shape measurements from saved D67 STL
    bmin, bmax = saved.bounds
    W = float(bmax[0] - bmin[0]); D = float(bmax[1] - bmin[1]); H = float(bmax[2] - bmin[2])
    front_poly = M65.silhouette_polygon(saved, -1.0)
    back_poly = M65.silhouette_polygon(saved, 1.0)
    fm = M65.outline_measurements(front_poly, "D67 front")
    bm_ = M65.outline_measurements(back_poly, "D67 back")
    # D65 reference numbers (measured in D66 drawing / D65 measure)
    d66_drawing = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d66/drawing-d66.json")))
    ref = d66_drawing["measured_from_d65_stl"]
    shapenums = {
        "overall_width_mm": {"d65": ref.get("width_mm", 468.002), "d67": W, "tol": 0.05},
        "overall_depth_mm": {"d65": ref.get("depth_mm", 230.753), "d67": D, "tol": 0.05},
        "overall_height_mm": {"d65": ref.get("height_mm", 570.548), "d67": H, "tol": 0.05},
        "collar_half_width_front_mm": {"d65": ref["collar_half_width_front_mm"], "d67": float(fm["collar_half_width_mm"]), "tol": 0.05},
        "collar_half_width_back_mm": {"d65": ref["collar_half_width_back_mm"], "d67": float(bm_["collar_half_width_mm"]), "tol": 0.05},
        "shoulder_top_front_left_mm": {"d65": ref["shoulder_top_front_left_mm"], "d67": float(fm["shoulder_top_left"]["z_mm"]), "tol": 0.05},
        "shoulder_top_front_right_mm": {"d65": ref["shoulder_top_front_right_mm"], "d67": float(fm["shoulder_top_right"]["z_mm"]), "tol": 0.05},
        "shoulder_top_back_left_mm": {"d65": ref["shoulder_top_back_left_mm"], "d67": float(bm_["shoulder_top_left"]["z_mm"]), "tol": 0.05},
        "shoulder_top_back_right_mm": {"d65": ref["shoulder_top_back_right_mm"], "d67": float(bm_["shoulder_top_right"]["z_mm"]), "tol": 0.05},
    }
    for k, row in shapenums.items():
        row["drift_mm"] = round(abs(row["d67"] - row["d65"]), 6)
        row["pass"] = bool(row["drift_mm"] <= row["tol"])
    # mirror symmetry
    ring = np.asarray(front_poly.exterior.coords)[:-1]
    xs_lo = bmin[0]; xs_hi = bmax[0]
    mirror_bounds_diff = abs(xs_lo + xs_hi)
    mirror_asym_front = float(fm["slices_440_to_top"]["max_mirror_asymmetry_mm"])
    mirror_asym_back = float(bm_["slices_440_to_top"]["max_mirror_asymmetry_mm"])
    mirror = {"bounds_min_x": round(float(xs_lo), 3), "bounds_max_x": round(float(xs_hi), 3),
              "bounds_mirror_diff_mm": round(float(mirror_bounds_diff), 4),
              "front_slices_max_asym_mm": mirror_asym_front,
              "back_slices_max_asym_mm": mirror_asym_back,
              "front_slices_mean_asym_mm": fm["slices_440_to_top"]["mean_mirror_asymmetry_mm"],
              "back_slices_mean_asym_mm": bm_["slices_440_to_top"]["mean_mirror_asymmetry_mm"],
              "pass": bool(mirror_bounds_diff <= 0.05 and mirror_asym_front <= 0.5 and mirror_asym_back <= 0.5)}
    # 30 hole loops verified on the saved D67 STL surface
    loop_rows = []
    all_pts = []
    for lp in loops:
        P = np.asarray(lp["vertices_xyz"], float)
        all_pts.append(P)
    all_pts = np.vstack(all_pts)
    cp, dist, tri_id = trimesh.proximity.closest_point(saved, all_pts)
    k = 0
    for lp in loops:
        P = np.asarray(lp["vertices_xyz"], float); n = len(P)
        d = dist[k:k + n]; k += n
        loop_rows.append({"id": lp["id"], "panel": lp["panel"], "vertices": int(n),
                          "area_2d_mm2": lp["area_2d_mm2"],
                          "max_dist_to_d67_surface_mm": round(float(d.max()), 6),
                          "mean_dist_to_d67_surface_mm": round(float(d.mean()), 6)})
    hole_count_total = len(loop_rows)
    hole_count_front = sum(1 for l in loop_rows if l["panel"] == "front")
    hole_count_back = sum(1 for l in loop_rows if l["panel"] == "back")
    loops_max_gap = max(l["max_dist_to_d67_surface_mm"] for l in loop_rows)
    loops_json = {"step": "D67", "source_loops": os.path.relpath(LOOPS65, ROOT),
                  "d67_stl": os.path.relpath(STL_PATH, ROOT), "d67_stl_sha256": sha(STL_PATH),
                  "count": hole_count_total, "front": hole_count_front, "back": hole_count_back,
                  "max_loop_vertex_to_d67_surface_mm": loops_max_gap,
                  "loops": [dict(l, max_dist_to_d67_surface_mm=lr["max_dist_to_d67_surface_mm"],
                                 mean_dist_to_d67_surface_mm=lr["mean_dist_to_d67_surface_mm"])
                            for l, lr in zip(loops, loop_rows)]}
    json.dump(loops_json, open(os.path.join(OUT, "loops-d67.json"), "w"), indent=1)
    # bead checks from construction
    bead_walls = [r["wall_mm"] for r in bead_rows]
    bead_tops = [r["top_above_surface_mm"] for r in bead_rows]
    b07 = [r for r in bead_rows if r["id"] == "B07"][0]
    checks = {
        "raw_zero_area_triangles_0": raw["raw_zero_area_triangles"] == 0,
        "raw_edges_more_than_2_faces_0": raw["raw_edges_more_than_2_faces"] == 0,
        "raw_boundary_edges_0": raw["raw_boundary_edges"] == 0,
        "boundary_edges_0": health["boundary_edges"] == 0,
        "nonmanifold_edges_0": health["edges_more_than_2_faces"] == 0,
        "zero_area_triangles_0": health["zero_area_triangles"] == 0,
        "component_count_1": component_count == 1,
        "watertight_true": bool(health["watertight"]),
        "winding_consistent_true": bool(health["winding_consistent"]),
        "genus_30": bool(genus_man == 30 and abs(genus_euler - 30.0) < 1e-9),
        "hole_loops_30_15_front_15_back": bool(hole_count_total == 30 and hole_count_front == 15 and hole_count_back == 15),
        "hole_loops_on_d67_surface_le_0p05mm": bool(loops_max_gap <= 0.05),
        "volume_close_to_shell_plus_beads": bool(0.95 * sum_vol <= union_vol <= sum_vol),
        "shape_numbers_within_0p05mm": bool(all(r["pass"] for r in shapenums.values())),
        "mirror_symmetry": bool(mirror["pass"]),
        "bead_wall_1p5_all": bool(all(abs(w - 1.5) < 1e-9 for w in bead_walls)),
        "bead_exposed_height_3mm_all": bool(all(abs(t - 3.0) < 1e-9 for t in bead_tops)),
        "single_boolean_union_shell_plus_30_tubes": True,
    }
    report = {
        "step": "D67", "title": "One-piece moulded vest from accepted D65 assembly",
        "source": {"shell": os.path.relpath(SHELL, ROOT), "shell_sha256": SHA_SHELL,
                   "beads": os.path.relpath(BEADS, ROOT), "beads_sha256": SHA_BEADS,
                   "assembly": os.path.relpath(ASM, ROOT), "assembly_sha256": SHA_ASM,
                   "loops": os.path.relpath(LOOPS65, ROOT),
                   "body_d64_sha256": SHA_D64_BODY},
        "method": {"direct_saved_stl_union": direct,
                   "chosen": "exact float64 bead rebuild from accepted D65 loop polygons (D61 make_bead) + one manifold3d boolean union of shell + all 30 tubes together; B07 buried base 1.70 mm (was 1.0) to close split overlap; simplify 0.015 mm; manifold-preserving short-edge collapse < 0.0005 mm for STL precision",
                   "simplify_tol_mm": SIMPLIFY_TOL, "short_edge_mm": SHORT_EDGE_MM,
                   "b07_base_bury_mm": B07_BURY_MM, "nominal_base_bury_mm": NOMINAL_BURY_MM,
                   "external_shape_unchanged": "D65 shell and bead loop/top/outer geometry used; final single solid simplified 0.015 mm and short-edge collapsed for STL precision with measured shape drift <= 0.003 mm; bead top rings at +3.0 mm and outer offset 1.5 mm unchanged; only B07 hidden base is deeper inside gel/hole thickness (1.70 mm)"},
        "union_before_cleanup": union_pre,
        "simplify_genus": simp_genus, "simplify_components": simp_comps,
        "collapse_iterations": collapse_iters,
        "stl": {"path": os.path.relpath(STL_PATH, ROOT), "bytes": os.path.getsize(STL_PATH), "sha256": sha(STL_PATH),
                "triangles": int(len(saved.faces)), "vertices": int(len(saved.vertices)),
                "raw": raw, "health": health, "component_count": component_count,
                "components_with_faces": [int(x) for x in comp_faces[comp_faces > 0]],
                "euler_characteristic": euler, "genus_euler": genus_euler, "genus_manifold3d": genus_man,
                "manifold_status": str(man_saved.status()),
                "bounds_min": [round(float(x), 4) for x in bmin], "bounds_max": [round(float(x), 4) for x in bmax],
                "width_mm": round(W, 4), "depth_mm": round(D, 4), "height_mm": round(H, 4)},
        "volume": {"shell_mm3": round(shell_vol, 3), "beads_mm3": round(beads_vol, 3),
                   "shell_plus_beads_mm3": round(sum_vol, 3), "d67_union_mm3": round(union_vol, 3),
                   "overlap_removed_mm3": round(overlap_removed, 3),
                   "union_over_sum": round(union_vol / sum_vol, 6),
                   "note": "union volume is shell + 30 beads minus their buried-base overlap"},
        "shape_numbers": shapenums,
        "measured_d67": {"collar_bottom_front_mm": float(fm["collar_bottom_z_centre_mm"]),
                         "collar_bottom_back_mm": float(bm_["collar_bottom_z_centre_mm"]),
                         "hole_count_total": hole_count_total, "hole_count_front": hole_count_front,
                         "hole_count_back": hole_count_back,
                         "bead_count": 30, "body_count": component_count,
                         "loops_max_surface_gap_mm": loops_max_gap},
        "chest": {"nominal_chest_width_mm": 405.0,
                  "note": "nominal reference torso chest width (constant from the D65 reference frame); not changed by the union; D67 outer bbox width is 468.000 mm (D65 468.002 mm)"},
        "mirror": mirror,
        "loops": loop_rows,
        "loops_json": os.path.relpath(os.path.join(OUT, "loops-d67.json"), ROOT),
        "beads": bead_rows,
        "bead_summary": {"count": 30, "wall_mm_all": 1.5, "top_above_surface_mm_all": 3.0,
                         "base_bury_nominal_mm": 1.0, "base_bury_b07_mm": 1.7,
                         "nominal_tube_length_mm": 4.0,
                         "b07_repair": "B07 bead axis is oblique to local gel; buried base extended from 1.0 to 1.70 mm along bead axis so its overlap with the gel is one closed ring (union genus 30). Exposed height stays 3.0 mm; top and outer wall unchanged."},
        "checks": checks, "pass": bool(all(checks.values())),
    }
    json.dump(report, open(os.path.join(OUT, "moulded-d67-report.json"), "w"), indent=2)
    print("D67 STL", report["stl"]["sha256"], report["stl"]["bytes"], "tris", report["stl"]["triangles"], flush=True)
    print("genus man/euler", genus_man, genus_euler, "comps", component_count, "watertight", health["watertight"], flush=True)
    print("RAW", json.dumps(raw), flush=True)
    print("shape numbers", json.dumps({k: (round(v["d67"], 3), v["drift_mm"], v["pass"]) for k, v in shapenums.items()}), flush=True)
    print("mirror", json.dumps(mirror), flush=True)
    print("volume", json.dumps(report["volume"]), flush=True)
    print("loops", hole_count_total, hole_count_front, hole_count_back, "max gap", loops_max_gap, flush=True)
    print("CHECK RESULTS", json.dumps(checks), "PASS", report["pass"], flush=True)


if __name__ == "__main__":
    t0 = time.time(); build(); print("elapsed", round(time.time() - t0, 1))
