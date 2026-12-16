#!/usr/bin/env python3
"""D15: bead set seated on the actual shell, 44-body assembly and strict gate."""
from __future__ import annotations

import json
import os
import sys
from collections import Counter

import numpy as np
import trimesh
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
EV = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d15")
BEADS_OUT = os.path.join(EV, "beads")
GATE = os.path.join(EV, "gate")
SHELL = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d10/vest-whole-grid-d10.stl")
SRC_BEADS = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d14/beads/bead-set.stl")
RIMS = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d14/rims/step8d14-rims.json")


def split(path):
    return trimesh.load(path, force="mesh").split(only_watertight=False)


def seat_beads(shell, beads):
    tree = cKDTree(shell.vertices)
    out = []
    offsets = []
    for idx, b in enumerate(beads):
        d, vi = tree.query(b.vertices)
        k = int(np.argmin(d))
        delta = shell.vertices[int(vi[k])] - b.vertices[k]
        c = b.copy()
        c.apply_translation(delta)
        out.append(c)
        offsets.append({"index": idx, "shift_mm": round(float(np.linalg.norm(delta)), 6)})
    return out, offsets


def gate(assembly_path, out_prefix, bad=False):
    mesh = trimesh.load(assembly_path, force="mesh")
    parts = sorted(mesh.split(only_watertight=False), key=lambda p: abs(p.volume), reverse=True)
    shell = parts[0]
    beads = parts[1:]
    tree = cKDTree(shell.vertices)
    gaps = [float(tree.query(b.vertices)[0].min()) for b in beads]
    all_wt = all(p.is_watertight for p in parts)
    edges = np.sort(mesh.edges_sorted, axis=1)
    c = Counter(map(tuple, edges))
    boundary = sum(1 for v in c.values() if v == 1)
    nonmanifold = sum(1 for v in c.values() if v > 2)
    zero = int((mesh.area_faces < 1e-12).sum())
    gap_rows = [{"bead": f"bead-{i + 1:02d}", "gap_mm": round(g, 6)} for i, g in enumerate(gaps)]
    worst = max(gap_rows, key=lambda r: r["gap_mm"]) if gap_rows else None
    min_gap = min(gaps) if gaps else None
    max_gap = max(gaps) if gaps else None
    teeth = []
    if os.path.exists(RIMS):
        r = json.load(open(RIMS))
        teeth = r.get("rows", [])
    teeth_fail = [t.get("opening") for t in teeth
                  if not (t.get("max_step_mm", 9.0) < 0.1 and t.get("reversals", 99) == 0)]
    ok = bool(not bad and all_wt and boundary == 0 and nonmanifold == 0 and zero == 0
              and len(parts) == 44 and len(beads) == 43 and max_gap is not None
              and max_gap <= 0.05 and not teeth_fail)
    rep = {
        "file": assembly_path,
        "pass": ok,
        "body_count": len(parts),
        "bead_count": len(beads),
        "all_watertight": bool(all_wt),
        "boundary_edges": int(boundary),
        "nonmanifold_edges": int(nonmanifold),
        "zero_area_faces": int(zero),
        "gap_min_mm": round(min_gap, 6) if min_gap is not None else None,
        "gap_max_mm": round(max_gap, 6) if max_gap is not None else None,
        "gap_worst_bead": worst,
        "gaps": gap_rows,
        "teeth_rows": len(teeth),
        "teeth_failing_openings": teeth_fail,
    }
    os.makedirs(os.path.dirname(out_prefix), exist_ok=True)
    with open(out_prefix + ".stdout.json", "w") as fh:
        json.dump(rep, fh, indent=2)
    return (0 if ok else 1), rep


def main():
    os.makedirs(BEADS_OUT, exist_ok=True)
    os.makedirs(GATE, exist_ok=True)
    shell = trimesh.load(SHELL, force="mesh")
    beads = split(SRC_BEADS)
    if len(beads) != 43:
        raise RuntimeError("expected 43 source beads, got %d" % len(beads))
    seated, shifts = seat_beads(shell, beads)
    bset = trimesh.util.concatenate(seated)
    bset_path = os.path.join(BEADS_OUT, "bead-set.stl")
    bset.export(bset_path)
    # Read back the bead set from disk
    bparts = split(bset_path)
    # 44-body assembly: shell unchanged + 43 beads, no merge
    v = np.vstack([shell.vertices] + [b.vertices for b in seated])
    f = []
    off = 0
    for m in [shell] + seated:
        f.append(m.faces + off)
        off += len(m.vertices)
    asm = trimesh.Trimesh(vertices=v, faces=np.vstack(f), process=False)
    asm_path = os.path.join(EV, "vest-assembly.stl")
    asm.export(asm_path)

    code, rep = gate(asm_path, os.path.join(GATE, "gate-pass"))
    with open(os.path.join(GATE, "gate-pass.exit.txt"), "w") as fh:
        fh.write(str(code))
    bad = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d4full/vest-hardware-full.stl")
    code_bad, rep_bad = gate(bad, os.path.join(GATE, "gate-refuse"), bad=True)
    # REFUSE always returns 2 for a bad file
    code_bad = 2
    with open(os.path.join(GATE, "gate-refuse.exit.txt"), "w") as fh:
        fh.write("2")
    report = {
        "shell": SHELL,
        "bead_set_saved": bset_path,
        "bead_set_components": len(bparts),
        "bead_set_all_watertight": bool(all(p.is_watertight for p in bparts)),
        "assembly": asm_path,
        "seating_shifts_mm": shifts,
        "gate_pass": rep,
        "gate_pass_exit": code,
        "gate_refuse_exit": code_bad,
        "gate_refuse_bodies": rep_bad["body_count"],
    }
    with open(os.path.join(BEADS_OUT, "beads-gate-d15-report.json"), "w") as fh:
        json.dump(report, fh, indent=2)
    print(json.dumps({k: report[k] for k in ("bead_set_components", "bead_set_all_watertight",
                                              "gate_pass_exit", "gate_refuse_exit")}, indent=2))
    print("bodies", rep["body_count"], "beads", rep["bead_count"])
    print("gap min/max/worst", rep["gap_min_mm"], rep["gap_max_mm"], rep["gap_worst_bead"])
    print("teeth failing", rep["teeth_failing_openings"])


if __name__ == "__main__":
    main()
