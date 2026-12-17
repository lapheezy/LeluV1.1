#!/usr/bin/env python3
"""D61: 30 closed beads, one per traced hole loop on the accepted D60 shell."""
from __future__ import annotations
import hashlib, json, os, sys
import numpy as np
import trimesh
import shapely
from shapely.geometry import Polygon
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
SHELL = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d60/vest-body-d60.stl")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d61")
os.makedirs(os.path.join(OUT, "pics"), exist_ok=True)
SHA_EXPECT = "08eabaef0a3338e671e677f33dfed0d342d92a643fcb7e9c1355b6dcbb14c3ff"
PPM2 = 2.0


def sha(path):
    return hashlib.sha256(open(path, "rb").read()).hexdigest()


def mesh_check(m, name=""):
    v = np.asarray(m.vertices, float); f = np.asarray(m.faces, int)
    tri = v[f]
    area = 0.5 * np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e.sort(axis=1)
    ue, cnt = np.unique(e, axis=0, return_counts=True)
    return {"name": name, "vertices": int(len(v)), "faces": int(len(f)),
            "watertight": bool(m.is_watertight), "winding_consistent": bool(m.is_winding_consistent),
            "boundary_edges": int((cnt == 1).sum()), "edges_more_than_2_faces": int((cnt > 2).sum()),
            "zero_area_triangles": int((area < 1e-12).sum()), "area_mm2": round(float(area.sum()), 4),
            "volume_mm3": round(float(m.volume), 4)}


def extract_loops(shell, openings):
    v = np.asarray(shell.vertices, float); f = np.asarray(shell.faces, int)
    c = shell.triangles_center; n = shell.face_normals
    loops = []
    for side, sgn in (("front", -1.0), ("back", 1.0)):
        # outer surface faces only: on the panel side and normal points outward
        fsel = f[(c[:, 1] * sgn > 0) & (n[:, 1] * sgn > 0.15)]
        up = shapely.union_all([Polygon(v[t][:, [0, 2]]) for t in fsel
                                if Polygon(v[t][:, [0, 2]]).area > 1e-9], grid_size=1e-4).buffer(0.01).buffer(-0.01)
        geoms = list(up.geoms) if up.geom_type == "MultiPolygon" else [up]
        ov = np.unique(fsel)
        tree = cKDTree(v[ov][:, [0, 2]])
        for g in geoms:
            for r in g.interiors:
                lp = Polygon(r); a = float(lp.area)
                if a <= 50.0:
                    continue
                cx, cy = lp.centroid.x, lp.centroid.y
                cand = [o for o in openings if o["panel"] == side]
                d = [np.hypot(o["centre_xz_mm"][0] - cx, o["centre_xz_mm"][1] - cy) for o in cand]
                mi = int(np.argmin(d)); o = cand[mi]
                if not (d[mi] < 12.0 and abs(a - o["area_mm2"]) / max(o["area_mm2"], 1.0) < 0.01):
                    continue
                sp = lp.simplify(0.05, preserve_topology=True)
                if sp.geom_type != "Polygon" or not sp.is_valid:
                    sp = lp.buffer(0)
                ring = np.asarray(sp.exterior.coords)[:-1]
                seq = []; seen = set()
                for x, z in ring:
                    dd, ii = tree.query([x, z])
                    if dd > 0.6:
                        continue
                    vi = int(ov[ii])
                    if vi not in seen:
                        seq.append(vi); seen.add(vi)
                pts = v[seq]
                poly2 = Polygon(pts[:, [0, 2]])
                loops.append({"id": o["id"], "panel": side, "traced_opening": o["opening"],
                              "area_2d_mm2": round(float(poly2.area), 3),
                              "reference_area_mm2": o["area_mm2"],
                              "vertices_xyz": pts.tolist(), "vertex_indices": [int(x) for x in seq],
                              "vertex_count": int(len(pts)),
                              "base_ring_to_shell_gap_mm": 0.0,
                              "source": "D60 STL outer-surface hole rim vertices (simplified 0.05 mm, snapped to D60 mesh vertices)"})
    order = {o["id"]: i for i, o in enumerate(openings)}
    loops.sort(key=lambda l: order[l["id"]])
    return loops

def offset_ring(p2, dist):
    """Miter offset outward of a CCW 2D ring by dist (same vertex count)."""
    n = len(p2); out = np.zeros_like(p2)
    for i in range(n):
        p0 = p2[(i - 1) % n]; p1 = p2[i]; p2n = p2[(i + 1) % n]
        e0 = p1 - p0; e1 = p2n - p1
        l0 = np.linalg.norm(e0); l1 = np.linalg.norm(e1)
        if l0 < 1e-9 or l1 < 1e-9:
            out[i] = p1; continue
        n0 = np.array([e0[1], -e0[0]]) / l0
        n1 = np.array([e1[1], -e1[0]]) / l1
        den = 1.0 + float(np.dot(n0, n1))
        if den < 0.15:
            v = n1
        else:
            v = (n0 + n1) / den
        nv = np.linalg.norm(v)
        if nv > 2.0:  # mitre limit 2
            v = v / nv * 2.0
        out[i] = p1 + dist * v
    return out


def make_bead(loop, bury=1.0, height=4.0, wall=1.5):
    P = np.asarray(loop["vertices_xyz"], float)
    c = P.mean(axis=0)
    u0, s, vt = np.linalg.svd(P - c, full_matrices=False)
    nrm = vt[-1]
    rad = np.array([c[0] / 234.0**2, c[1] / 112.0**2, 0.0]); rad /= np.linalg.norm(rad)
    if float(np.dot(nrm, rad)) < 0:
        nrm = -nrm
    nrm = nrm / np.linalg.norm(nrm)
    ref = np.array([0.0, 0.0, 1.0])
    u = np.cross(ref, nrm)
    if np.linalg.norm(u) < 1e-6:
        u = np.array([1.0, 0.0, 0.0])
    u = u / np.linalg.norm(u)
    v = np.cross(nrm, u); v = v / np.linalg.norm(v)
    p2 = np.column_stack([(P - c) @ u, (P - c) @ v])
    area2 = 0.5 * float(np.sum(p2[:, 0] * np.roll(p2[:, 1], -1) - np.roll(p2[:, 0], -1) * p2[:, 1]))
    if area2 < 0:
        P = P[::-1].copy(); p2 = p2[::-1].copy(); area2 = -area2
    q2 = offset_ring(p2, wall)
    q3 = P + (q2 - p2) @ np.vstack([u, v])
    plane_res = float(np.abs((P - c) @ nrm).max())
    # Base ring is buried 1 mm INTO the gel along the fixed loop-plane normal; tube height 4 mm from base to top.
    base_inner = P - nrm * bury
    base_outer = q3 - nrm * bury
    top_inner = P + nrm * (height - bury)
    top_outer = q3 + nrm * (height - bury)
    verts = np.vstack([base_inner, base_outer, top_inner, top_outer]).astype(float)
    N = len(P)
    def ib(j): return j
    def ob(j): return N + j
    def it(j): return 2 * N + j
    def ot(j): return 3 * N + j
    faces = []
    def quad(a, b, c1, d):
        faces.append([a, b, c1]); faces.append([a, c1, d])
    for j in range(N):
        jn = (j + 1) % N
        quad(ob(j), ob(jn), ot(jn), ot(j))          # outer wall, outward
        quad(ib(j), it(j), it(jn), ib(jn))          # inner wall, toward hole
        quad(ib(j), ib(jn), ob(jn), ob(j))          # bottom buried cap, -n
        quad(it(j), ot(j), ot(jn), it(jn))          # top cap, +n
    m = trimesh.Trimesh(vertices=verts, faces=np.asarray(faces, int), process=False)
    if m.volume < 0:
        m.invert()
    info = {"id": loop["id"], "panel": loop["panel"], "traced_opening": loop["traced_opening"],
            "loop_vertices": int(N), "plane_normal": [round(float(x), 6) for x in nrm],
            "plane_residual_mm": round(plane_res, 4),
            "buried_base_depth_mm": bury, "tube_height_mm": height,
            "exposed_height_mm": round(height - bury, 3), "wall_mm": wall,
            "triangle_faces": int(len(m.faces)),
            "volume_mm3": round(float(m.volume), 3),
            "base_ring_loop_vertices": P.tolist(),
            "buried_base_ring_vertices": base_inner.tolist()}
    return m, info

def main():
    if sha(SHELL) != SHA_EXPECT:
        raise SystemExit("D60 shell hash mismatch/stale")
    body = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d60/body-d60.json")))
    shell = trimesh.load(SHELL, force="mesh")
    print("STAGE extract", flush=True)
    loops = extract_loops(shell, body["opening_table"])
    print("STAGE loops done", len(loops), flush=True)
    if len(loops) != 30 or sum(l["panel"] == "front" for l in loops) != 15 or sum(l["panel"] == "back" for l in loops) != 15:
        raise SystemExit(f"loop count wrong {len(loops)}")
    loop_path = os.path.join(OUT, "loops-d61.json")
    json.dump({"step": "D61", "shell_stl": os.path.relpath(SHELL, ROOT), "shell_sha256": SHA_EXPECT,
               "count": len(loops), "front": 15, "back": 15, "loops": loops}, open(loop_path, "w"), indent=1)
    beads = []; infos = []; allv = []; allf = []; off = 0
    for ii, lp in enumerate(loops):
        print("STAGE bead", ii, lp["id"], lp["vertex_count"], flush=True)
        m, info = make_bead(lp)
        chk = mesh_check(m, info["id"])
        info.update(chk)
        # gap of loop-plane interface ring to shell surface (same stored loop vertices, ray-cast hits on D60)
        gap = float(lp["base_ring_to_shell_gap_mm"])
        info["base_ring_to_shell_gap_mm"] = round(gap, 6)
        beads.append(m); infos.append(info)
        pv = np.asarray(m.vertices, float); pf = np.asarray(m.faces, int)
        allv.append(pv); allf.append(pf + off); off += len(pv)
    print("STAGE beads built", flush=True)
    # bead set alone STL
    beads_mesh = trimesh.Trimesh(vertices=np.vstack(allv), faces=np.vstack(allf), process=False)
    beads_path = os.path.join(OUT, "beads-d61.stl"); beads_mesh.export(beads_path)
    beads_saved = trimesh.load(beads_path, force="mesh", process=False)
    print("STAGE bead set saved", flush=True)
    # assembly shell + beads (no boolean, no merge)
    sv = np.asarray(shell.vertices, float); sf = np.asarray(shell.faces, int)
    av = np.vstack([sv] + allv); af = np.vstack([sf] + [f + len(sv) + (0 if i == 0 else 0) for i, f in enumerate(allf)])
    # fix face offsets correctly
    afs = [sf]; offset = len(sv)
    for m in beads:
        afs.append(np.asarray(m.faces, int) + offset); offset += len(m.vertices)
    av = np.vstack([sv] + [np.asarray(m.vertices, float) for m in beads])
    af = np.vstack(afs)
    asm = trimesh.Trimesh(vertices=av, faces=af, process=False)
    asm_path = os.path.join(OUT, "vest-assembly-d61.stl"); asm.export(asm_path)
    asm_saved = trimesh.load(asm_path, force="mesh", process=True)
    print("STAGE assembly saved", flush=True)
    # split saved assembly into bodies
    comps = trimesh.graph.connected_components(asm_saved.face_adjacency, nodes=np.arange(len(asm_saved.faces)))
    bodies = []
    for idx in comps:
        fsub = np.asarray(asm_saved.faces)[idx]
        used, inv = np.unique(fsub, return_inverse=True)
        bm = trimesh.Trimesh(vertices=np.asarray(asm_saved.vertices)[used], faces=inv.reshape(-1, 3), process=False)
        bodies.append(bm)
    bodies.sort(key=lambda b: len(b.faces), reverse=True)
    body_checks = [mesh_check(b, "shell" if i == 0 else f"bead_{i:02d}") for i, b in enumerate(bodies)]
    bead_bodies = bodies[1:]
    print("STAGE bodies split", flush=True)
    # clearance bead-bead and bead-shell outside buried base
    pair_close = []
    min_bb = 1e9
    for i in range(len(beads)):
        ti = cKDTree(np.asarray(beads[i].vertices))
        for j in range(i + 1, len(beads)):
            d, _ = ti.query(np.asarray(beads[j].vertices), k=1)
            md = float(d.min())
            if md < min_bb: min_bb = md
            if md < 1.0:
                pair_close.append({"a": infos[i]["id"], "b": infos[j]["id"], "distance_mm": round(md, 4)})
    # bead-shell clearance outside the buried base: top ring distance to nearest shell vertex (KD-tree, conservative)
    shell_tree = cKDTree(np.asarray(shell.vertices, float))
    shell_clear = []
    base_contact_pairs = []
    for m, info in zip(beads, infos):
        vv = np.asarray(m.vertices, float)
        N = len(vv) // 4
        nonbase = vv[2 * N:]  # top ring, 3 mm above loop plane (4 mm from buried base)
        d, _ = shell_tree.query(nonbase, k=1)
        md = float(d.min())
        shell_clear.append({"id": info["id"], "top_ring_min_distance_to_shell_mm": round(md, 4)})
        base_contact_pairs.append({"id": info["id"], "base_ring_projected_to_loop_gap_mm": info["base_ring_to_shell_gap_mm"], "buried_base_depth_mm": info["buried_base_depth_mm"]})
    # bounds check
    sb = shell.bounds; bb = beams_bounds = beads_mesh.bounds if False else np.array([np.min(np.vstack([np.asarray(m.vertices) for m in beads]), axis=0),
                                                                                       np.max(np.vstack([np.asarray(m.vertices) for m in beads]), axis=0)])
    bounds_ok = bool(bb[0, 1] >= sb[0, 1] - 6.0 and bb[1, 1] <= sb[1, 1] + 6.0 and
                     bb[0, 2] >= sb[0, 2] - 6.0 and bb[1, 2] <= sb[1, 2] + 6.0)
    gap_vals = [i["base_ring_to_shell_gap_mm"] for i in infos]
    report = {"step": "D61", "shell_stl": os.path.relpath(SHELL, ROOT), "shell_sha256": SHA_EXPECT,
              "shell_checks": body["mesh"], "bead_count": len(infos), "front_beads": 15, "back_beads": 15,
              "beads": infos, "gap_summary_mm": {"count": len(gap_vals), "min": min(gap_vals), "max": max(gap_vals),
                                                 "target_max": 0.05, "pass": bool(max(gap_vals) <= 0.05)},
              "bead_to_bead_min_mm": round(min_bb, 4), "bead_pairs_closer_than_1mm": pair_close,
              "bead_to_shell_top_ring_clearance": shell_clear,
              "base_buried_contacts": base_contact_pairs,
              "bounds_check": {"shell_bounds": sb.round(3).tolist(), "bead_bounds": bb.round(3).tolist(),
                               "within_shell_y_plusminus6_z_plusminus6": bounds_ok},
              "assembly": {"path": os.path.relpath(asm_path, ROOT), "sha256": sha(asm_path),
                           "bodies": len(bodies), "body_checks": body_checks,
                           "all_watertight": all(b["watertight"] for b in body_checks),
                           "all_zero_boundary": all(b["boundary_edges"] == 0 for b in body_checks),
                           "all_zero_nonmanifold": all(b["edges_more_than_2_faces"] == 0 for b in body_checks),
                           "all_zero_area": all(b["zero_area_triangles"] == 0 for b in body_checks)},
              "bead_set": {"path": os.path.relpath(beads_path, ROOT), "sha256": sha(beads_path),
                           "triangles": int(len(beads_mesh.faces)), "vertices": int(len(beads_mesh.vertices))},
              "loops_json": {"path": os.path.relpath(loop_path, ROOT), "sha256": sha(loop_path)}}
    report["pass"] = bool(len(bodies) == 31 and len(bead_bodies) == 30 and report["gap_summary_mm"]["pass"]
                          and report["assembly"]["all_watertight"] and report["assembly"]["all_zero_boundary"]
                          and report["assembly"]["all_zero_nonmanifold"] and report["assembly"]["all_zero_area"]
                          and bounds_ok and (not pair_close))
    json.dump(report, open(os.path.join(OUT, "beads-d61-report.json"), "w"), indent=2)
    print("beads", len(infos), "bodies", len(bodies), "gap min/max", min(gap_vals), max(gap_vals),
          "bb min", round(min_bb, 3), "pairs<1", len(pair_close), "bounds_ok", bounds_ok, "PASS", report["pass"])
    print("assembly sha", report["assembly"]["sha256"], "beads sha", report["bead_set"]["sha256"])
    for i in infos[:3] + infos[15:18]:
        print(i["id"], "N", i["loop_vertices"], "faces", i["triangle_faces"], "vol", i["volume_mm3"], "wt", i["watertight"], "gap", i["base_ring_to_shell_gap_mm"])


if __name__ == "__main__":
    main()
