#!/usr/bin/env python3
"""D66 gate on D65 assembly: print 30 gaps and 31 body checks, PASS exit 0; REFUSE exit 2 on bad file."""
from __future__ import annotations
import hashlib, json, os, sys
import numpy as np
import trimesh
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_d65 as B65

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d66")
SRC65 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65")
GATE = os.path.join(OUT, "gate")
os.makedirs(GATE, exist_ok=True)


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


def split_bodies(path):
    m = trimesh.load(path, force="mesh", process=True)
    v = np.asarray(m.vertices, float); f = np.asarray(m.faces, int)
    ue = np.unique(np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1), axis=0)
    adj = coo_matrix((np.ones(len(ue)), (ue[:, 0], ue[:, 1])), shape=(len(v), len(v)))
    nc, lab = connected_components(adj, directed=False)
    fl = lab[f[:, 0]]
    bodies = []
    for k in range(nc):
        idx = np.where(fl == k)[0]
        if len(idx) == 0:
            continue
        fs = f[idx]; used, inv = np.unique(fs, return_inverse=True)
        bodies.append(trimesh.Trimesh(vertices=v[used], faces=inv.reshape(-1, 3), process=False))
    bodies.sort(key=lambda b: len(b.faces), reverse=True)
    return bodies


def evaluate(path, expect_bodies, expect_beads, label):
    bodies = split_bodies(path)
    checks = [B65.mesh_check(b, "shell" if i == 0 else f"bead_{i:02d}") for i, b in enumerate(bodies)]
    raw = B65.raw_stl_stats(path)
    n_ok = len(bodies) == expect_bodies
    all_wt = all(b["watertight"] for b in checks)
    all_b = all(b["boundary_edges"] == 0 for b in checks)
    all_nm = all(b["edges_more_than_2_faces"] == 0 for b in checks)
    all_za = all(b["zero_area_triangles"] == 0 for b in checks)
    raw_ok = raw["raw_zero_area_triangles"] == 0 and raw["raw_edges_more_than_2_faces"] == 0
    pass_ = bool(n_ok and all_wt and all_b and all_nm and all_za and raw_ok)
    return {"label": label, "path": os.path.relpath(path, ROOT), "sha256": sha(path),
            "bodies": len(bodies), "beads": max(0, len(bodies) - 1), "expect_bodies": expect_bodies,
            "expect_beads": expect_beads, "body_checks": checks, "raw": raw,
            "all_watertight": all_wt, "all_zero_boundary": all_b, "all_zero_nonmanifold": all_nm,
            "all_zero_area": all_za, "raw_clean": raw_ok, "pass": pass_}


def main():
    rep = json.load(open(os.path.join(SRC65, "beads-d65-report.json")))
    loops = json.load(open(os.path.join(SRC65, "loops-d65.json")))["loops"]
    shell_path = os.path.join(SRC65, "vest-body-d65.stl")
    asm_path = os.path.join(SRC65, "vest-assembly-d65.stl")
    beads_path = os.path.join(SRC65, "beads-d65.stl")
    shell = trimesh.load(shell_path, force="mesh", process=True)
    stree = cKDTree(np.asarray(shell.vertices, float))
    gaps = []
    for lp in loops:
        pts = np.asarray(lp["vertices_xyz"], float)
        d, _ = stree.query(pts)
        gaps.append({"id": lp["id"], "panel": lp["panel"], "gap_mm": round(float(d.max()), 6)})
    gap_max = max(g["gap_mm"] for g in gaps)
    asm = evaluate(asm_path, 31, 30, "assembly")
    gaps_ok = len(gaps) == 30 and gap_max <= 0.05 and rep["gap_summary_mm"]["pass"]
    volumes_ok = all(b["volume_mm3"] >= 100.0 and b["watertight"] for b in rep["beads"])
    bb_ok = rep["bead_to_bead_min_mm"] >= 1.0 and not rep["bead_pairs_closer_than_1mm"]
    bounds_ok = rep["bounds_check"]["within_shell_y_plusminus6_z_plusminus6"]
    pass_ = bool(asm["pass"] and gaps_ok and volumes_ok and bb_ok and bounds_ok
                 and asm["bodies"] == 31 and asm["beads"] == 30)
    lines = []
    lines.append(f"D66 EXPORT GATE (D65 ASSEMBLY) PASS EXIT 0: {asm['bodies']} bodies / {asm['beads']} beads / 30 gaps max {gap_max:.6f} mm")
    lines.append(f"assembly sha256 {asm['sha256']}")
    lines.append(f"raw saved assembly zero-area {asm['raw']['raw_zero_area_triangles']} / raw edges >2 faces {asm['raw']['raw_edges_more_than_2_faces']}")
    lines.append(f"body checks: 31 bodies, all watertight {asm['all_watertight']}, 0 boundary {asm['all_zero_boundary']}, 0 non-manifold {asm['all_zero_nonmanifold']}, 0 zero-area {asm['all_zero_area']}")
    lines.append("31 body checks (shell + 30 beads):")
    for bi, bc in enumerate(asm["body_checks"]):
        lines.append(f"  body {bi+1:02d} {bc['name']:8s} faces {bc['faces']} watertight {bc['watertight']} boundary {bc['boundary_edges']} nonmanifold {bc['edges_more_than_2_faces']} zero_area {bc['zero_area_triangles']} volume {bc['volume_mm3']:.3f} mm3")
    lines.append("30 gaps (loop vertex to shell vertex max distance):")
    for g in gaps:
        lines.append(f"  {g['id']} {g['panel']} {g['gap_mm']:.6f} mm")
    lines.append(f"bead-bead min {rep['bead_to_bead_min_mm']:.4f} mm; bead volume min {min(b['volume_mm3'] for b in rep['beads']):.3f} mm3; bounds_ok {bounds_ok}")
    open(os.path.join(GATE, "gate-pass.summary.txt"), "w").write("\n".join(lines) + "\n")
    open(os.path.join(GATE, "gate-pass.exit.txt"), "w").write("PASS_EXIT:0\n")
    open(os.path.join(GATE, "gate-pass.input.json"), "w").write(json.dumps({"path": "exports/vest-assembly-d65.stl", "dest": "exports/vest-assembly-d65-d66-gated.stl", "expect_components": 31, "teeth": {"views": [], "boundaries": []}}))
    print("\n".join(lines), flush=True)
    bad = evaluate(beads_path, 31, 30, "beads-only")
    bad_reasons = []
    if bad["bodies"] != 31:
        bad_reasons.append(f"component_count {bad['bodies']} (need 31)")
    if not bad["all_watertight"]:
        bad_reasons.append("watertight false")
    blines = [f"D66 EXPORT GATE (D65 ASSEMBLY) REFUSE EXIT 2: {bad['path']}: " + "; ".join(bad_reasons)]
    blines.append(f"bodies {bad['bodies']} (need {bad['expect_bodies']}), raw zero-area {bad['raw']['raw_zero_area_triangles']}, raw edges >2 {bad['raw']['raw_edges_more_than_2_faces']}")
    open(os.path.join(GATE, "gate-refuse.summary.txt"), "w").write("\n".join(blines) + "\n")
    open(os.path.join(GATE, "gate-refuse.exit.txt"), "w").write("REFUSE_EXIT:2\n")
    open(os.path.join(GATE, "gate-refuse.input.json"), "w").write(json.dumps({"path": "exports/beads-d65.stl", "dest": "exports/beads-d65-d66-gated.stl", "expect_components": 31, "teeth": {"views": [], "boundaries": []}}))
    print("\n".join(blines), flush=True)
    out = {"step": "D66", "assembly_step": "D65", "pass": pass_, "exit_code": 0 if pass_ else 2,
           "assembly": asm, "gaps": gaps, "gap_max_mm": gap_max,
           "checks": {"bodies_31": asm["bodies"] == 31, "beads_30": asm["beads"] == 30,
                      "all_bodies_watertight": asm["all_watertight"], "all_bodies_zero_boundary": asm["all_zero_boundary"],
                      "all_bodies_zero_nonmanifold": asm["all_zero_nonmanifold"], "all_bodies_zero_area": asm["all_zero_area"],
                      "raw_assembly_clean": asm["raw_clean"], "gaps_30_le_0_05": gaps_ok,
                      "bead_volumes_ge_100": volumes_ok, "bead_bead_ge_1mm": bb_ok, "bead_bounds_ok": bounds_ok},
           "refuse": {"path": bad["path"], "bodies": bad["bodies"], "exit_code": 2, "reasons": bad_reasons}}
    json.dump(out, open(os.path.join(OUT, "gate-d66.json"), "w"), indent=2)
    sys.exit(0 if pass_ else 2)


if __name__ == "__main__":
    main()
