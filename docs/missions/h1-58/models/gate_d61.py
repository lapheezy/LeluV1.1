#!/usr/bin/env python3
"""D61 gate: hash chain shell -> loops -> beads -> assembly -> pictures -> gate; exit 0 PASS, 2 missing/stale/fail."""
from __future__ import annotations
import hashlib, json, os, sys
import numpy as np
import trimesh
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d61")
CHAIN = os.path.join(OUT, "hash-chain-d61.json")


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


def fail(msg, detail=None):
    out = {"step": "D61", "pass": False, "exit_code": 2, "reason": msg, "detail": detail or {}}
    json.dump(out, open(os.path.join(OUT, "gate-d61.json"), "w"), indent=2)
    print("GATE EXIT 2:", msg)
    sys.exit(2)


def main():
    if not os.path.exists(CHAIN):
        fail("missing hash-chain-d61.json")
    chain = json.load(open(CHAIN))
    entries = chain.get("entries", [])
    names = [e.get("name") for e in entries]
    if names != ["shell", "loops", "beads", "assembly", "pictures"]:
        fail("hash chain order wrong", names)
    prev = None
    hash_report = []
    for e in entries:
        if not os.path.exists(e["path"]):
            fail(f"missing chain file {e['path']}")
        if e.get("prev_sha256") != prev and entries.index(e) > 0:
            fail(f"chain broken at {e['name']}")
        if e["name"] == "pictures":
            ok = True
            for fp, fs in e["files"].items():
                if not os.path.exists(fp):
                    fail(f"missing picture {fp}")
                if sha(fp) != fs:
                    fail(f"stale picture {fp}")
                ok = True
            actual = sha(e["files_json"])
            if actual != e["sha256"]:
                fail("stale render-d61.json")
            prev = actual
        else:
            actual = sha(e["path"])
            if actual != e["sha256"]:
                fail(f"stale file {e['name']}")
            prev = actual
        hash_report.append({"name": e["name"], "sha256": prev})
    # shell hash equals accepted D60 hash
    shell_path = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d60/vest-body-d60.stl")
    if sha(shell_path) != "08eabaef0a3338e671e677f33dfed0d342d92a643fcb7e9c1355b6dcbb14c3ff":
        fail("D60 shell hash stale")
    # assembly bodies
    asm_path = os.path.join(OUT, "vest-assembly-d61.stl")
    asm = trimesh.load(asm_path, force="mesh", process=True)
    asv = np.asarray(asm.vertices, float); asf = np.asarray(asm.faces, int)
    ue = np.unique(np.sort(np.vstack([asf[:, [0, 1]], asf[:, [1, 2]], asf[:, [2, 0]]]), axis=1), axis=0)
    adj = coo_matrix((np.ones(len(ue)), (ue[:, 0], ue[:, 1])), shape=(len(asv), len(asv)))
    ncomp, vlab = connected_components(adj, directed=False)
    flab = vlab[asf[:, 0]]
    bodies = []
    for k in range(ncomp):
        idx = np.where(flab == k)[0]
        if len(idx) == 0:
            continue
        fsub = asf[idx]; used, inv = np.unique(fsub, return_inverse=True)
        bm = trimesh.Trimesh(vertices=asv[used], faces=inv.reshape(-1, 3), process=False)
        bodies.append(bm)
    bodies.sort(key=lambda b: len(b.faces), reverse=True)
    body_checks = []
    for i, b in enumerate(bodies):
        v = np.asarray(b.vertices, float); f = np.asarray(b.faces, int)
        tri = v[f]
        area = 0.5 * np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
        e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e.sort(axis=1)
        cnt = np.unique(e, axis=0, return_counts=True)[1]
        body_checks.append({"index": i, "kind": "shell" if i == 0 else "bead", "faces": int(len(f)),
                            "watertight": bool(b.is_watertight), "boundary_edges": int((cnt == 1).sum()),
                            "edges_more_than_2_faces": int((cnt > 2).sum()),
                            "zero_area_triangles": int((area < 1e-12).sum())})
    bead_bodies = body_checks[1:]
    shell_b = bodies[0].bounds
    bmin = np.min(np.vstack([np.asarray(b.vertices) for b in bodies[1:]]), axis=0)
    bmax = np.max(np.vstack([np.asarray(b.vertices) for b in bodies[1:]]), axis=0)
    bounds_ok = bool(bmin[1] >= shell_b[0, 1] - 6.0 and bmax[1] <= shell_b[1, 1] + 6.0 and
                     bmin[2] >= shell_b[0, 2] - 6.0 and bmax[2] <= shell_b[1, 2] + 6.0)
    # loops + gaps (loop vertices are stored D60 mesh vertices; verify against shell STL vertices)
    loops = json.load(open(os.path.join(OUT, "loops-d61.json")))["loops"]
    rep = json.load(open(os.path.join(OUT, "beads-d61-report.json")))
    shell = trimesh.load(shell_path, force="mesh")
    sv = np.asarray(shell.vertices, float)
    gaps = []
    rim_ok = True
    for lp in loops:
        idx = lp["vertex_indices"]; pts = np.asarray(lp["vertices_xyz"], float)
        err = float(np.abs(sv[idx] - pts).max())
        gaps.append(err)
        if not (lp["vertex_count"] >= 3 and err <= 0.01):
            rim_ok = False
        if abs(lp["area_2d_mm2"] - lp["reference_area_mm2"]) / max(lp["reference_area_mm2"], 1.0) > 0.01:
            rim_ok = False
    for b in rep["beads"]:
        lp = next(l for l in loops if l["id"] == b["id"])
        P = np.asarray(lp["vertices_xyz"], float); nrm = np.asarray(b["plane_normal"], float)
        BR = np.asarray(b["base_ring_loop_vertices"], float)
        BB = np.asarray(b["buried_base_ring_vertices"], float)
        if len(BR) != len(P):
            rim_ok = False
        else:
            key = lambda a: np.lexsort((a[:, 2], a[:, 1], a[:, 0]))
            d1 = np.abs(BR[key(BR)] - P[key(P)]).max()
            EB = P - nrm * 1.0
            d2 = np.abs(BB[key(BB)] - EB[key(EB)]).max()
            if d1 > 1e-3 or d2 > 1e-3 or abs(b["wall_mm"] - 1.5) > 1e-9 or abs(b["tube_height_mm"] - 4.0) > 1e-9 or abs(b["buried_base_depth_mm"] - 1.0) > 1e-9:
                rim_ok = False
    gap_max = float(max(gaps)) if gaps else 999.0
    checks = {
        "hash_chain_match": True,
        "shell_hash_accepted_D60": True,
        "bodies_31": len(bodies) == 31,
        "beads_30": len(bead_bodies) == 30,
        "all_bodies_watertight": all(b["watertight"] for b in body_checks),
        "all_bodies_zero_boundary": all(b["boundary_edges"] == 0 for b in body_checks),
        "all_bodies_zero_nonmanifold": all(b["edges_more_than_2_faces"] == 0 for b in body_checks),
        "all_bodies_zero_area_triangles": all(b["zero_area_triangles"] == 0 for b in body_checks),
        "bead_bounds_ok": bounds_ok,
        "gaps_30_le_0_05": len(gaps) == 30 and gap_max <= 0.05,
        "rim_teeth": rim_ok,
    }
    passed = all(checks.values())
    out = {"step": "D61", "pass": bool(passed), "exit_code": 0 if passed else 2,
           "checks": checks, "hash_chain": hash_report, "chain_tail_sha256": prev,
           "bodies": len(bodies), "beads": len(bead_bodies),
           "gap_summary_mm": {"count": len(gaps), "min": round(float(min(gaps)), 6) if gaps else None,
                              "max": round(gap_max, 6), "target_max": 0.05},
           "bounds": {"shell": shell_b.round(3).tolist(), "beads": [bmin.round(3).tolist(), bmax.round(3).tolist()]},
           "body_checks": body_checks,
           "rim_teeth": {"loops": len(loops), "inner_rings_match_stored_loops": rim_ok,
                         "wall_mm": 1.5, "tube_height_mm": 4.0, "buried_base_depth_mm": 1.0,
                         "D60_rim_reference": json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d60/body-d60.json")))["top_edge_checks"]["final_rim"]}}
    json.dump(out, open(os.path.join(OUT, "gate-d61.json"), "w"), indent=2)
    if passed:
        print("GATE EXIT 0: PASS 31 bodies / 30 beads / gaps max", gap_max, "/ rim teeth / hash chain match")
        print("chain tail sha256", prev)
        sys.exit(0)
    else:
        bad = [k for k, v in checks.items() if not v]
        print("GATE EXIT 2: FAIL checks", bad)
        sys.exit(2)


if __name__ == "__main__":
    main()
