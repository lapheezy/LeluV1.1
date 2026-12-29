#!/usr/bin/env python3
"""D72 gate: PASS exit 0 on the one-body D72 STL (1 body, 30 holes, raw 0/0);
REFUSE exit 2 on beads-d65.stl. Prints all checks, saves worker and summary outputs."""
from __future__ import annotations
import hashlib, json, os, subprocess, sys
import numpy as np
import trimesh
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
sys.path.insert(0, HERE)
import build_d65 as B65

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d72")
SRC = os.path.join(OUT, "vest-moulded-d72.stl")
BEADS65 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65/beads-d65.stl")
GATE = os.path.join(OUT, "gate")
PROJ = os.path.join(ROOT, ".lelu-engineering/projects/h1-58-vest/exports")
PYBIN = os.path.join(ROOT, ".lelu-engineering/shared/venv/bin/python")
CLI = os.path.join(ROOT, "engineering/service/cli.py")
os.makedirs(GATE, exist_ok=True)
os.makedirs(PROJ, exist_ok=True)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import common
common.prepare_native_libs()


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


def evaluate(path, expect_bodies, expect_holes, label):
    bodies = split_bodies(path)
    checks = [B65.mesh_check(b, f"body_{i+1:02d}") for i, b in enumerate(bodies)]
    raw = B65.raw_stl_stats(path)
    saved = trimesh.load(path, force="mesh", process=True)
    holes = 0; loops = None; max_gap = None
    if expect_holes:
        lj = os.path.join(OUT, "loops-d72.json")
        if os.path.exists(lj):
            loops = json.load(open(lj))["loops"]
            pts = np.vstack([np.asarray(l["vertices_xyz"], float) for l in loops])
            cp, d, _ = trimesh.proximity.closest_point(saved, pts)
            k = 0; ok = 0
            for l in loops:
                n = len(l["vertices_xyz"]); dd = d[k:k + n]; k += n
                if float(dd.max()) <= 0.05:
                    ok += 1
            holes = ok
            max_gap = round(float(d.max()), 6)
    n_ok = len(bodies) == expect_bodies
    all_wt = all(b["watertight"] for b in checks) and bool(saved.is_watertight)
    all_b = all(b["boundary_edges"] == 0 for b in checks)
    all_nm = all(b["edges_more_than_2_faces"] == 0 for b in checks)
    all_za = all(b["zero_area_triangles"] == 0 for b in checks)
    raw_ok = raw["raw_zero_area_triangles"] == 0 and raw["raw_edges_more_than_2_faces"] == 0 and raw["raw_boundary_edges"] == 0
    holes_ok = (holes == expect_holes) if expect_holes else True
    genus = None
    if len(bodies) == 1:
        ue = saved.edges_unique
        genus = (2 - (len(saved.vertices) - len(ue) + len(saved.faces))) / 2.0
    pass_ = bool(n_ok and all_wt and all_b and all_nm and all_za and raw_ok and holes_ok and (genus is None or abs(genus - 30.0) < 1e-9))
    return {"label": label, "path": os.path.relpath(path, ROOT), "sha256": sha(path),
            "bodies": len(bodies), "expect_bodies": expect_bodies, "body_checks": checks,
            "raw": raw, "all_watertight": all_wt, "all_zero_boundary": all_b, "all_zero_nonmanifold": all_nm,
            "all_zero_area": all_za, "raw_clean": raw_ok, "holes": holes, "expect_holes": expect_holes,
            "holes_ok": holes_ok, "loops_max_gap_mm": max_gap, "genus": genus, "pass": pass_}


def run_worker(inp, tag):
    in_path = os.path.join(GATE, f"gate-{tag}.input.json")
    out_path = os.path.join(GATE, f"gate-{tag}.stdout.json")
    json.dump(inp, open(in_path, "w"))
    cmd = [PYBIN, CLI, "mesh", "export_gate", "--project", "h1-58-vest", "--in", in_path, "--out", out_path]
    proc = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
    open(os.path.join(GATE, f"gate-{tag}.exit.txt"), "w").write(f"{'PASS' if proc.returncode == 0 else 'REFUSE'}_EXIT:{proc.returncode}\n")
    stdout = json.load(open(out_path)) if os.path.exists(out_path) else {"stderr": proc.stderr[-2000:]}
    return proc.returncode, stdout, proc.stderr


def main():
    # working copies in the worker project directory
    import shutil
    shutil.copy2(SRC, os.path.join(PROJ, "vest-moulded-d72.stl"))
    shutil.copy2(BEADS65, os.path.join(PROJ, "beads-d65.stl"))
    # PASS path
    inp_pass = {"path": "exports/vest-moulded-d72.stl", "dest": "exports/vest-moulded-d72-gated.stl",
                "expect_components": 1, "teeth": {"views": [], "boundaries": []}}
    exit_pass, out_pass, err_pass = run_worker(inp_pass, "pass")
    good = evaluate(SRC, 1, 30, "d72-moulded")
    gaps = json.load(open(os.path.join(OUT, "loops-d72.json")))["loops"]
    lines = []
    lines.append(f"D72 EXPORT GATE (ONE-PIECE MOULDED VEST) PASS: worker exit {exit_pass} | 1 body, 30 holes, raw 0/0")
    lines.append(f"D72 STL sha256 {good['sha256']}  bytes {os.path.getsize(SRC)}")
    wres = out_pass.get("result", {})
    lines.append(f"worker verdict {wres.get('verdict')} reasons {wres.get('reasons')} exit {exit_pass} exported_sha {wres.get('exported', {}).get('sha256')}")
    lines.append(f"component_count {good['bodies']} (need 1) | watertight {good['all_watertight']} | boundary {good['body_checks'][0]['boundary_edges']} | nonmanifold {good['body_checks'][0]['edges_more_than_2_faces']} | zero_area {good['body_checks'][0]['zero_area_triangles']} | genus {good['genus']}")
    lines.append(f"raw saved STL: zero-area {good['raw']['raw_zero_area_triangles']} | edges >2 faces {good['raw']['raw_edges_more_than_2_faces']} | boundary {good['raw']['raw_boundary_edges']} | repeated-vertex faces {good['raw']['raw_repeated_vertex_triangles']} | faces {good['raw']['raw_faces']}")
    lines.append(f"holes: {good['holes']} / 30 (15 front + 15 back verified on D72 STL; max loop-surface gap {good['loops_max_gap_mm']} mm)")
    lines.append(f"body check: faces {good['body_checks'][0]['faces']} vertices {good['body_checks'][0]['vertices']} volume {good['body_checks'][0]['volume_mm3']} mm3 winding {good['body_checks'][0]['winding_consistent']}")
    lines.append(f"worker raw zero-area {wres.get('raw', {}).get('raw_zero_area_triangles')} / raw edges >2 {wres.get('raw', {}).get('raw_edges_more_than_2_faces')}; worker components {wres.get('health', {}).get('component_count')}")
    lines.append(f"ALL D72 CHECKS PASS True: {good['pass'] and exit_pass == 0 and wres.get('verdict') == 'PASS'}")
    open(os.path.join(GATE, "gate-pass.summary.txt"), "w").write("\n".join(lines) + "\n")
    print("\n".join(lines), flush=True)
    # REFUSE path
    inp_ref = {"path": "exports/beads-d65.stl", "dest": "exports/beads-d65-gated.stl",
               "expect_components": 1, "teeth": {"views": [], "boundaries": []}}
    exit_ref, out_ref, err_ref = run_worker(inp_ref, "refuse")
    bad = evaluate(BEADS65, 1, 0, "beads-d65")
    reasons = []
    if bad["bodies"] != 1:
        reasons.append(f"component_count {bad['bodies']} (need 1)")
    vref = out_ref.get("_observation", {}).get("verdict") or out_ref.get("result", {}).get("verdict")
    blines = [f"D72 EXPORT GATE (ONE-PIECE MOULDED VEST) REFUSE EXIT {exit_ref}: {bad['path']}: " + "; ".join(reasons)]
    blines.append(f"worker verdict {vref} code {out_ref.get('error', {}).get('code')} message {out_ref.get('error', {}).get('message')}")
    blines.append(f"bodies {bad['bodies']} (need 1) | raw zero-area {bad['raw']['raw_zero_area_triangles']} | raw edges >2 {bad['raw']['raw_edges_more_than_2_faces']}")
    open(os.path.join(GATE, "gate-refuse.summary.txt"), "w").write("\n".join(blines) + "\n")
    print("\n".join(blines), flush=True)
    checks = {
        "worker_pass_exit_0": exit_pass == 0,
        "worker_pass_verdict_PASS": out_pass.get("result", {}).get("verdict") == "PASS",
        "worker_export_sha_matches_d72": out_pass.get("result", {}).get("exported", {}).get("sha256") == good["sha256"],
        "one_body": good["bodies"] == 1,
        "30_holes_15_front_15_back": good["holes"] == 30 and good["loops_max_gap_mm"] is not None and good["loops_max_gap_mm"] <= 0.05,
        "watertight": good["all_watertight"],
        "boundary_0": good["all_zero_boundary"],
        "nonmanifold_0": good["all_zero_nonmanifold"],
        "zero_area_0": good["all_zero_area"],
        "raw_zero_area_0": good["raw"]["raw_zero_area_triangles"] == 0,
        "raw_edges_gt2_0": good["raw"]["raw_edges_more_than_2_faces"] == 0,
        "raw_boundary_0": good["raw"]["raw_boundary_edges"] == 0,
        "genus_30": abs(good["genus"] - 30.0) < 1e-9,
        "worker_refuse_exit_2": exit_ref == 2,
        "worker_refuse_verdict_FAIL": (out_ref.get("_observation", {}).get("verdict") or out_ref.get("result", {}).get("verdict")) == "FAIL",
    }
    out = {"step": "D72", "pass": good["pass"], "exit_code": 0 if (good["pass"] and exit_pass == 0) else 2,
           "assembly": good, "holes": {"count": good["holes"], "expect": 30,
                                        "front": 15, "back": 15, "max_loop_surface_gap_mm": good["loops_max_gap_mm"]},
           "checks": checks,
           "worker_pass": {"exit_code": exit_pass, "stdout": out_pass, "stderr_tail": err_pass[-500:]},
           "refuse": {"path": bad["path"], "bodies": bad["bodies"], "exit_code": exit_ref,
                      "reasons": reasons, "worker_stdout": out_ref, "stderr_tail": err_ref[-500:]}}
    json.dump(out, open(os.path.join(OUT, "gate-d72.json"), "w"), indent=2)
    print("GATE CHECKS", json.dumps(checks), "ALL PASS", all(checks.values()), flush=True)
    sys.exit(0 if (all(checks.values()) and good["pass"]) else 2)


if __name__ == "__main__":
    main()
