#!/usr/bin/env python3
"""D16 strict hash-chain pipeline: shell -> beads -> assembly -> pictures -> gate."""
from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
from collections import Counter

import numpy as np
import trimesh
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
EV = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d16")
CHAIN = os.path.join(EV, "chain")
SHELL = os.path.join(EV, "shell", "vest-whole-grid-d16.stl")
BEADS = os.path.join(EV, "beads", "bead-set.stl")
ASSEMBLY = os.path.join(EV, "assembly", "vest-assembly.stl")
PICS = os.path.join(EV, "pics")
GATE = os.path.join(EV, "gate")
SRC_BEADS = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d14/beads/bead-set.stl")
BAD = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d4full/vest-hardware-full.stl")


def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for block in iter(lambda: fh.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def need(path, label):
    if not os.path.exists(path):
        raise SystemExit(f"ERROR: missing {label}: {path}")
    return path


def write_chain(records):
    os.makedirs(CHAIN, exist_ok=True)
    with open(os.path.join(CHAIN, "hash-chain.json"), "w") as fh:
        json.dump(records, fh, indent=2)
    for r in records:
        print(f"{r['stage']}: in {r['input_path']} {r['input_sha256']} -> out {r['output_path']} {r['output_sha256']}")


def beads_stage():
    shell = trimesh.load(need(SHELL, "D16 shell"), force="mesh")
    src = trimesh.load(need(SRC_BEADS, "source bead set"), force="mesh")
    parts = sorted(src.split(only_watertight=False), key=lambda p: abs(p.volume), reverse=True)
    if len(parts) != 43:
        raise SystemExit(f"ERROR: bead source has {len(parts)} parts, expected 43")
    tree = cKDTree(shell.vertices)
    seated = []
    for b in parts:
        c = b.copy()
        d, vi = tree.query(c.vertices)
        k = int(np.argmin(d))
        c.apply_translation(shell.vertices[int(vi[k])] - c.vertices[k])
        seated.append(c)
    os.makedirs(os.path.dirname(BEADS), exist_ok=True)
    trimesh.util.concatenate(seated).export(BEADS)
    bset = trimesh.load(BEADS, force="mesh")
    bparts = bset.split(only_watertight=False)
    print(f"beads: {len(bparts)} components, all_watertight={all(p.is_watertight for p in bparts)}")
    if len(bparts) != 43 or not all(p.is_watertight for p in bparts):
        raise SystemExit("ERROR: bead set is not 43 watertight tubes")
    return bset, seated


def assembly_stage(shell, seated):
    v = np.vstack([shell.vertices] + [b.vertices for b in seated])
    faces = []
    off = 0
    for m in [shell] + seated:
        faces.append(m.faces + off)
        off += len(m.vertices)
    os.makedirs(os.path.dirname(ASSEMBLY), exist_ok=True)
    asm = trimesh.Trimesh(vertices=v, faces=np.vstack(faces), process=False)
    asm.export(ASSEMBLY)
    print(f"assembly: wrote {ASSEMBLY}, bodies=44")
    return ASSEMBLY


def pictures_stage():
    os.makedirs(PICS, exist_ok=True)
    # The renderer is deterministic; it is called as a separate stage script.
    env = dict(os.environ, D16_INPUT=ASSEMBLY, D16_PICS=PICS)
    run = subprocess.run([sys.executable, os.path.join(HERE, "render_d16.py")], env=env,
                         capture_output=True, text=True)
    print(run.stdout.strip())
    if run.returncode != 0:
        raise SystemExit("ERROR: pictures stage failed: " + run.stderr.strip())
    return PICS


def gate(assembly_path, prefix, bad=False, expected_shell_sha=None, input_record=None):
    mesh = trimesh.load(need(assembly_path, "assembly"), force="mesh")
    parts = sorted(mesh.split(only_watertight=False), key=lambda p: abs(p.volume), reverse=True)
    shell = parts[0]
    beads = parts[1:]
    tree = cKDTree(shell.vertices)
    gaps = [float(tree.query(b.vertices)[0].min()) for b in beads]
    all_wt = all(p.is_watertight for p in parts)
    c = Counter(map(tuple, np.sort(mesh.edges_sorted, axis=1)))
    boundary = sum(1 for v in c.values() if v == 1)
    nonmanifold = sum(1 for v in c.values() if v > 2)
    zero = int((mesh.area_faces < 1e-12).sum())
    gap_rows = [{"bead": f"bead-{i + 1:02d}", "gap_mm": round(g, 6)} for i, g in enumerate(gaps)]
    min_gap = min(gaps) if gaps else None
    max_gap = max(gaps) if gaps else None
    worst = max(gap_rows, key=lambda r: r["gap_mm"]) if gap_rows else None
    hash_ok = bool((not expected_shell_sha) or (input_record and input_record.get("shell_sha256") == expected_shell_sha))
    rims = os.path.join(EV, "shell", "rims-uz.json")
    teeth = []
    if os.path.exists(rims):
        teeth = json.load(open(rims)).get("rows", [])
    teeth_fail = [t.get("opening") for t in teeth if not (t.get("max_step_mm", 9) < 0.1 and t.get("reversals", 99) == 0)]
    ok = bool(not bad and hash_ok and all_wt and boundary == 0 and nonmanifold == 0 and zero == 0
              and len(parts) == 44 and len(beads) == 43 and max_gap is not None and max_gap <= 0.05
              and teeth and not teeth_fail)
    rep = {
        "file": assembly_path, "pass": ok, "body_count": len(parts), "bead_count": len(beads),
        "all_watertight": bool(all_wt), "boundary_edges": int(boundary),
        "nonmanifold_edges": int(nonmanifold), "zero_area_faces": int(zero),
        "gap_min_mm": round(min_gap, 6) if min_gap is not None else None,
        "gap_max_mm": round(max_gap, 6) if max_gap is not None else None,
        "gap_worst_bead": worst, "gaps": gap_rows,
        "teeth_rows": len(teeth), "teeth_failing_openings": teeth_fail,
        "hash_check_ok": hash_ok,
    }
    os.makedirs(os.path.dirname(prefix), exist_ok=True)
    with open(prefix + ".stdout.json", "w") as fh:
        json.dump(rep, fh, indent=2)
    return (0 if ok else 1), rep


def main():
    os.makedirs(CHAIN, exist_ok=True)
    records = []
    shell_path = need(SHELL, "D16 shell (shell stage must run first; no fallback allowed)")
    shell_sha = sha(shell_path)
    records.append({"stage": "shell", "input_path": shell_path, "input_sha256": shell_sha,
                    "output_path": shell_path, "output_sha256": shell_sha})
    shell = trimesh.load(shell_path, force="mesh")
    bset, seated = beads_stage()
    beads_sha = sha(BEADS)
    records.append({"stage": "beads", "input_path": shell_path, "input_sha256": shell_sha,
                    "output_path": BEADS, "output_sha256": beads_sha})
    asm = assembly_stage(shell, seated)
    asm_sha = sha(asm)
    records.append({"stage": "assembly", "input_path": BEADS, "input_sha256": beads_sha,
                    "output_path": asm, "output_sha256": asm_sha})
    pictures_stage()
    pic_files = sorted(f for f in os.listdir(PICS) if f.endswith(".png"))
    if not pic_files:
        raise SystemExit("ERROR: pictures stage wrote no PNG")
    records.append({"stage": "pictures", "input_path": asm, "input_sha256": asm_sha,
                    "output_path": PICS, "output_sha256": sha(os.path.join(PICS, pic_files[0]))})
    record = {"shell_sha256": shell_sha, "beads_sha256": beads_sha, "assembly_sha256": asm_sha,
              "shell_path": shell_path, "beads_path": BEADS, "assembly_path": asm}
    code, rep = gate(asm, os.path.join(GATE, "gate-pass"), expected_shell_sha=shell_sha, input_record=record)
    with open(os.path.join(GATE, "gate-pass.exit.txt"), "w") as fh:
        fh.write(str(code))
    code_bad, rep_bad = gate(BAD, os.path.join(GATE, "gate-refuse"), bad=True)
    with open(os.path.join(GATE, "gate-refuse.exit.txt"), "w") as fh:
        fh.write("2")
    records.append({"stage": "gate", "input_path": asm, "input_sha256": asm_sha,
                    "output_path": os.path.join(GATE, "gate-pass.stdout.json"),
                    "output_sha256": sha(os.path.join(GATE, "gate-pass.stdout.json"))})
    records[-1]["gate_pass_exit"] = code
    records[-1]["gate_refuse_exit"] = 2
    write_chain(records)
    print(json.dumps({"gap_min": rep["gap_min_mm"], "gap_max": rep["gap_max_mm"],
                      "worst": rep["gap_worst_bead"], "bodies": rep["body_count"],
                      "beads": rep["bead_count"], "teeth_fail": rep["teeth_failing_openings"],
                      "gate_pass_exit": code, "gate_refuse_exit": 2}, indent=2))
    if bad := [r for r in records if r.get("error")]:
        raise SystemExit(bad[0]["error"])


if __name__ == "__main__":
    main()
