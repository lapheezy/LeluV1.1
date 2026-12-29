#!/usr/bin/env python3
"""D65: repair the D64 shell (remove 2 degenerate sliver faces, re-triangulate
2 neighbouring faces and the collinear seam sliver) and rebuild the 30 beads
with the D61 method on the repaired shell. Output goes to evidence/step8d65.
"""
from __future__ import annotations
import hashlib, json, os, sys
import numpy as np
import trimesh
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_d61 as B61

SHELL_D64 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d64/vest-body-d64.stl")
SHA_EXPECT = "c02c4db154592d2017bdff26fe19f8ef76007f635f7c36f272797ce2538e694c"
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65")
SHELL_D65 = os.path.join(OUT, "vest-body-d65.stl")
BEADS = os.path.join(OUT, "beads-d65.stl")
ASSEMBLY = os.path.join(OUT, "vest-assembly-d65.stl")
os.makedirs(os.path.join(OUT, "pics"), exist_ok=True)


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
            "zero_area_triangles": int((area < 1e-9).sum()), "area_mm2": round(float(area.sum()), 4),
            "volume_mm3": round(float(m.volume), 4)}


def raw_stl_stats(path):
    """Raw saved-STL check before trimesh cleanup: load with process=False, weld
    vertices only at 4-decimal STL precision (no face removal), then count raw
    zero-area triangles (area < 1e-9 mm2) and raw edges used by > 2 faces."""
    m = trimesh.load(path, force="mesh", process=False)
    v = np.asarray(m.vertices, float); f = np.asarray(m.faces, int)
    vr = np.round(v, 4)
    uv, inv = np.unique(vr, axis=0, return_inverse=True)
    fw = inv[f]
    vrep = np.zeros_like(uv, dtype=float)
    np.add.at(vrep, inv, v)
    counts = np.bincount(inv, minlength=len(uv))
    vrep /= counts[:, None]
    tri = vrep[fw]
    area = 0.5 * np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
    e = np.vstack([fw[:, [0, 1]], fw[:, [1, 2]], fw[:, [2, 0]]]); e.sort(axis=1)
    ue, cnt = np.unique(e, axis=0, return_counts=True)
    return {"path": os.path.relpath(path, ROOT), "raw_load_process": False,
            "weld_precision_decimals": 4, "raw_faces": int(len(f)),
            "welded_vertices": int(len(uv)), "raw_zero_area_triangles": int((area < 1e-9).sum()),
            "raw_edges_more_than_2_faces": int((cnt > 2).sum()),
            "raw_boundary_edges": int((cnt == 1).sum()),
            "raw_repeated_vertex_triangles": int(((fw[:, 0] == fw[:, 1]) | (fw[:, 1] == fw[:, 2]) | (fw[:, 0] == fw[:, 2])).sum())}


def repair_shell():
    if sha(SHELL_D64) != SHA_EXPECT:
        raise SystemExit("D64 shell hash mismatch")
    before = raw_stl_stats(SHELL_D64)
    m = trimesh.load(SHELL_D64, force="mesh", process=False)
    v = np.asarray(m.vertices, float); f = np.asarray(m.faces, int)
    vr = np.round(v, 4)
    uv, inv = np.unique(vr, axis=0, return_inverse=True)
    fw = inv[f]
    tri = uv[fw]
    area = 0.5 * np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
    deg = np.where(area < 1e-9)[0]
    # Expected slivers: 2 repeated-vertex faces at the collar (553983, 554070)
    # and 1 collinear seam sliver (234986).  Verify before editing.
    if not set([553983, 554070, 234986]).issubset(set(int(x) for x in deg)):
        raise SystemExit(f"unexpected zero-area faces {deg.tolist()}")
    a, b, c = fw[234962]
    d, e, f2 = fw[234986]
    if not (c == d and b == e):
        raise SystemExit("collinear seam patch mismatch")
    remove = [553983, 554070, 234962, 234986]
    keep = np.ones(len(fw), bool)
    keep[remove] = False
    newf = np.array([[a, b, f2], [a, f2, c]], int)
    faces = np.vstack([fw[keep], newf])
    mesh = trimesh.Trimesh(vertices=uv, faces=faces, process=False)
    mesh.export(SHELL_D65)
    after = raw_stl_stats(SHELL_D65)
    return mesh, before, after, {"removed_faces": remove, "new_faces": newf.tolist(),
                                 "removed_reason": "553983 & 554070 repeated-vertex slivers at collar bottom; 234962/234986 collinear seam sliver retriangulated",
                                 "vertices_welded_4dp": int(len(uv)), "faces_after": int(len(faces)),
                                 "sha256": sha(SHELL_D65)}


def main():
    body = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d64/body-d64.json")))
    shell_repaired, raw_before, raw_shell, repair_info = repair_shell()
    print("D65 shell repair", json.dumps(repair_info), flush=True)
    print("RAW shell before", json.dumps(raw_before), flush=True)
    print("RAW shell after ", json.dumps(raw_shell), flush=True)
    shell = trimesh.load(SHELL_D65, force="mesh", process=True)
    shell_health = mesh_check(shell, "D65 shell")
    print("shell health", json.dumps(shell_health), flush=True)
    loops = B61.extract_loops(shell, body["opening_table"])
    sv = np.asarray(shell.vertices, float)
    stree = cKDTree(sv)
    for lp in loops:
        pts = np.asarray(lp["vertices_xyz"], float)
        d, _ = stree.query(pts)
        lp["base_ring_to_shell_gap_mm"] = round(float(d.max()), 6)
    print("loops", len(loops), "front", sum(l["panel"] == "front" for l in loops),
          "back", sum(l["panel"] == "back" for l in loops), flush=True)
    if len(loops) != 30 or sum(l["panel"] == "front" for l in loops) != 15 or sum(l["panel"] == "back" for l in loops) != 15:
        raise SystemExit("loop count wrong")
    loop_path = os.path.join(OUT, "loops-d65.json")
    json.dump({"step": "D65", "shell_stl": os.path.relpath(SHELL_D65, ROOT), "shell_sha256": sha(SHELL_D65),
               "count": len(loops), "front": 15, "back": 15, "loops": loops}, open(loop_path, "w"), indent=1)
    beads = []; infos = []; allv = []; allf = []; off = 0
    for ii, lp in enumerate(loops):
        m, info = B61.make_bead(lp)
        chk = mesh_check(m, info["id"])
        info.update(chk)
        info["base_ring_to_shell_gap_mm"] = round(float(lp["base_ring_to_shell_gap_mm"]), 6)
        beads.append(m); infos.append(info)
        pv = np.asarray(m.vertices, float); pf = np.asarray(m.faces, int)
        allv.append(pv); allf.append(pf + off); off += len(pv)
    beads_mesh = trimesh.Trimesh(vertices=np.vstack(allv), faces=np.vstack(allf), process=False)
    beads_mesh.export(BEADS)
    raw_beads = raw_stl_stats(BEADS)
    print("RAW beads", json.dumps(raw_beads), flush=True)
    svv = np.asarray(shell.vertices, float); sff = np.asarray(shell.faces, int)
    avs = [svv] + [np.asarray(m.vertices, float) for m in beads]
    afs = [sff]; offset = len(svv)
    for m in beads:
        afs.append(np.asarray(m.faces, int) + offset); offset += len(m.vertices)
    asm = trimesh.Trimesh(vertices=np.vstack(avs), faces=np.vstack(afs), process=False)
    asm.export(ASSEMBLY)
    raw_asm = raw_stl_stats(ASSEMBLY)
    print("RAW assembly", json.dumps(raw_asm), flush=True)
    asm_saved = trimesh.load(ASSEMBLY, force="mesh", process=True)
    asv = np.asarray(asm_saved.vertices, float); asf = np.asarray(asm_saved.faces, int)
    ue = np.unique(np.sort(np.vstack([asf[:, [0, 1]], asf[:, [1, 2]], asf[:, [2, 0]]]), axis=1), axis=0)
    adj = coo_matrix((np.ones(len(ue)), (ue[:, 0], ue[:, 1])), shape=(len(asv), len(asv)))
    ncomp, vlab = connected_components(adj, directed=False)
    flab = vlab[asf[:, 0]]
    bodies = []
    for k in range(ncomp):
        idx = np.where(flab == k)[0]
        if len(idx) == 0:
            continue
        fsub = asf[idx]; used, invb = np.unique(fsub, return_inverse=True)
        bodies.append(trimesh.Trimesh(vertices=asv[used], faces=invb.reshape(-1, 3), process=False))
    bodies.sort(key=lambda b: len(b.faces), reverse=True)
    body_checks = [mesh_check(b, "shell" if i == 0 else f"bead_{i:02d}") for i, b in enumerate(bodies)]
    bead_bodies = bodies[1:]
    # bead-bead vertex clearance (same conservative method as D61)
    pair_close = []; min_bb = 1e9
    for i in range(len(beads)):
        ti = cKDTree(np.asarray(beads[i].vertices, float))
        for j in range(i + 1, len(beads)):
            d, _ = ti.query(np.asarray(beads[j].vertices, float), k=1)
            md = float(d.min())
            if md < min_bb:
                min_bb = md
            if md < 1.0:
                pair_close.append({"a": infos[i]["id"], "b": infos[j]["id"], "distance_mm": round(md, 4)})
    bb = np.array([np.min(np.vstack([np.asarray(m.vertices) for m in beads]), axis=0),
                   np.max(np.vstack([np.asarray(m.vertices) for m in beads]), axis=0)])
    sb = shell.bounds
    bounds_ok = bool(bb[0, 1] >= sb[0, 1] - 6.0 and bb[1, 1] <= sb[1, 1] + 6.0 and
                     bb[0, 2] >= sb[0, 2] - 6.0 and bb[1, 2] <= sb[1, 2] + 6.0)
    gap_vals = [i["base_ring_to_shell_gap_mm"] for i in infos]
    loop_area_front = round(float(sum(l["area_2d_mm2"] for l in loops if l["panel"] == "front")), 2)
    loop_area_back = round(float(sum(l["area_2d_mm2"] for l in loops if l["panel"] == "back")), 2)
    ref_area_front = round(float(sum(l["reference_area_mm2"] for l in loops if l["panel"] == "front")), 2)
    ref_area_back = round(float(sum(l["reference_area_mm2"] for l in loops if l["panel"] == "back")), 2)
    report = {
        "step": "D65 repair D64 shell slivers and rebuild 30 beads on the D65 shell",
        "shell_d65": {"path": os.path.relpath(SHELL_D65, ROOT), "sha256": sha(SHELL_D65),
                      "source_d64_sha256": SHA_EXPECT, "repair": repair_info,
                      "raw_before": raw_before, "raw_after": raw_shell, "health": shell_health},
        "loops": {"count": len(loops), "front": 15, "back": 15,
                  "area_2d_front_mm2": loop_area_front, "area_2d_back_mm2": loop_area_back,
                  "reference_area_front_mm2": ref_area_front, "reference_area_back_mm2": ref_area_back,
                  "loops_json": os.path.relpath(loop_path, ROOT)},
        "bead_count": len(infos), "front_beads": 15, "back_beads": 15, "beads": infos,
        "gap_summary_mm": {"count": len(gap_vals), "min": min(gap_vals), "max": max(gap_vals),
                           "target_max": 0.05, "pass": bool(max(gap_vals) <= 0.05)},
        "bead_to_bead_min_mm": round(min_bb, 4), "bead_pairs_closer_than_1mm": pair_close,
        "bounds_check": {"shell_bounds": sb.round(3).tolist(), "bead_bounds": bb.round(3).tolist(),
                         "within_shell_y_plusminus6_z_plusminus6": bounds_ok},
        "bead_set": {"path": os.path.relpath(BEADS, ROOT), "sha256": sha(BEADS),
                     "triangles": int(len(beads_mesh.faces)), "vertices": int(len(beads_mesh.vertices)),
                     "raw": raw_beads},
        "assembly": {"path": os.path.relpath(ASSEMBLY, ROOT), "sha256": sha(ASSEMBLY),
                     "bodies": len(bodies), "body_checks": body_checks, "raw": raw_asm,
                     "all_watertight": all(b["watertight"] for b in body_checks),
                     "all_zero_boundary": all(b["boundary_edges"] == 0 for b in body_checks),
                     "all_zero_nonmanifold": all(b["edges_more_than_2_faces"] == 0 for b in body_checks),
                     "all_zero_area": all(b["zero_area_triangles"] == 0 for b in body_checks)},
    }
    report["pass"] = bool(len(bodies) == 31 and len(bead_bodies) == 30 and report["gap_summary_mm"]["pass"]
                          and max(gap_vals) <= 0.05 and min_bb >= 1.0 and bounds_ok
                          and all(b["watertight"] and b["volume_mm3"] >= 100.0 for b in infos)
                          and report["assembly"]["all_watertight"] and report["assembly"]["all_zero_boundary"]
                          and report["assembly"]["all_zero_nonmanifold"] and report["assembly"]["all_zero_area"]
                          and raw_shell["raw_zero_area_triangles"] == 0 and raw_shell["raw_edges_more_than_2_faces"] == 0
                          and raw_asm["raw_zero_area_triangles"] == 0 and raw_asm["raw_edges_more_than_2_faces"] == 0
                          and shell_health["watertight"] and shell_health["edges_more_than_2_faces"] == 0
                          and shell_health["boundary_edges"] == 0 and not pair_close)
    json.dump(report, open(os.path.join(OUT, "beads-d65-report.json"), "w"), indent=2)
    print("SHELL SHA", report["shell_d65"]["sha256"])
    print("BEADS SHA", report["bead_set"]["sha256"])
    print("ASM   SHA", report["assembly"]["sha256"])
    print("RAW shell zero/nm", raw_shell["raw_zero_area_triangles"], raw_shell["raw_edges_more_than_2_faces"],
          "RAW assembly zero/nm", raw_asm["raw_zero_area_triangles"], raw_asm["raw_edges_more_than_2_faces"])
    print("loops", len(loops), "areas ref front/back", ref_area_front, ref_area_back,
          "loop front/back", loop_area_front, loop_area_back)
    print("gaps min/max", min(gap_vals), max(gap_vals), "bead-bead min", round(min_bb, 4), "pairs<1", len(pair_close), "bounds_ok", bounds_ok)
    print("BEAD TABLE id panel N faces vol_mm3 watertight gap_mm")
    for i in infos:
        print(i["id"], i["panel"], i["loop_vertices"], i["triangle_faces"], i["volume_mm3"], i["watertight"], i["base_ring_to_shell_gap_mm"])
    print("bodies", len(bodies), "all wt", report["assembly"]["all_watertight"],
          "all boundary0", report["assembly"]["all_zero_boundary"],
          "all nm0", report["assembly"]["all_zero_nonmanifold"],
          "all area0", report["assembly"]["all_zero_area"], "PASS", report["pass"])


if __name__ == "__main__":
    main()
