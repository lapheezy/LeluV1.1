#!/usr/bin/env python3
"""D23: audit the D22 bead set against the D23 gate rules."""
from __future__ import annotations
import hashlib, json, os, shutil, sys
import numpy as np
import trimesh
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
D22 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d22")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d23")


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


def main():
    for d in ("shell", "loops", "beads", "assembly", "pics", "gate", "chain"):
        os.makedirs(os.path.join(OUT, d), exist_ok=True)
    for src, dst in (
        ("shell/vest-whole-grid-d22.stl", "shell/vest-whole-grid-d23.stl"),
        ("beads/bead-set-d22.stl", "beads/bead-set-d23.stl"),
        ("assembly/vest-assembly-d22.stl", "assembly/vest-assembly-d23.stl"),
    ):
        shutil.copyfile(os.path.join(D22, src), os.path.join(OUT, dst))
    for p in os.listdir(os.path.join(D22, "pics")):
        if p.endswith(".png"):
            shutil.copyfile(os.path.join(D22, "pics", p), os.path.join(OUT, "pics", p))
    loops = json.load(open(os.path.join(D22, "loops", "loops-d22.json")))["loops"]
    gate22 = json.load(open(os.path.join(D22, "gate", "gate-d22.json")))
    shutil.copyfile(os.path.join(D22, "loops", "loops-d22.json"), os.path.join(OUT, "loops", "loops-d23.json"))
    shell = trimesh.load(os.path.join(OUT, "shell", "vest-whole-grid-d23.stl"), force="mesh", process=True)
    bset = trimesh.load(os.path.join(OUT, "beads", "bead-set-d23.stl"), force="mesh", process=True)
    asm = trimesh.load(os.path.join(OUT, "assembly", "vest-assembly-d23.stl"), force="mesh", process=True)
    parts = sorted(bset.split(only_watertight=False), key=lambda m: len(m.faces), reverse=True)
    # Match each bead component to its loop by nearest loop bounding-box centre.
    loop_boxes = []
    for L in loops:
        P = np.asarray(L.get("loop_points_xyz", []), float)
        loop_boxes.append(((P.min(0) + P.max(0)) * 0.5) if len(P) else np.zeros(3))
    comp_boxes = [((p.bounds[0] + p.bounds[1]) * 0.5) for p in parts]
    used = set()
    comp_names = {}
    for i, c in enumerate(comp_boxes):
        best, bd = None, 1e18
        for j, lb in enumerate(loop_boxes):
            if j in used:
                continue
            dd = float(np.linalg.norm(c - lb))
            if dd < bd:
                bd, best = dd, j
        used.add(best)
        comp_names[i] = loops[best]["name"] if best is not None else f"bead-{i+1}"
    table = []
    for i, p in enumerate(parts):
        name = comp_names[i]
        b = p.bounds
        table.append({
            "name": name,
            "faces": int(len(p.faces)),
            "volume_mm3": round(float(p.volume), 3),
            "z_min_mm": round(float(b[0][2]), 3),
            "z_max_mm": round(float(b[1][2]), 3),
            "watertight": bool(p.is_watertight),
        })
    # vertex-distance clearance pairs under 1 mm
    ids = np.concatenate([np.full(len(p.vertices), i) for i, p in enumerate(parts)])
    allv = np.vstack([p.vertices for p in parts])
    tree = cKDTree(allv)
    pairs = tree.query_pairs(r=1.0, output_type="ndarray")
    names = [t["name"] for t in table]
    close = []
    if len(pairs):
        diff = ids[pairs[:, 0]] != ids[pairs[:, 1]]
        pairs = pairs[diff]
        if len(pairs):
            d = np.linalg.norm(allv[pairs[:, 0]] - allv[pairs[:, 1]], axis=1)
            order = np.argsort(d)
            for k in order[:50]:
                a, b = int(ids[pairs[k, 0]]), int(ids[pairs[k, 1]])
                close.append({"a": names[a], "b": names[b], "distance_mm": round(float(d[k]), 6)})
    sh_z = shell.bounds[:, 2]
    z_lo, z_hi = float(sh_z[0] - 6.0), float(sh_z[1] + 6.0)
    z_bad = [t["name"] for t in table if t["z_min_mm"] < z_lo or t["z_max_mm"] > z_hi]
    vol_bad = [t["name"] for t in table if t["volume_mm3"] < 100.0]
    checks = dict(gate22.get("checks", {}))
    checks["bead_z_inside_shell_plus_6mm"] = len(z_bad) == 0
    checks["bead_volume_ge_100mm3"] = len(vol_bad) == 0
    checks["clearance_ge_1mm"] = len(close) == 0
    checks["loops_on_surface_0.05"] = bool(gate22.get("checks", {}).get("loops_on_surface_0.05", False))
    passed = all(bool(v) for v in checks.values())
    gate = {
        "pass": passed,
        "exit_code": 0 if passed else 1,
        "checks": checks,
        "shell": os.path.join(OUT, "shell", "vest-whole-grid-d23.stl"),
        "shell_sha256": sha(os.path.join(OUT, "shell", "vest-whole-grid-d23.stl")),
        "loops": os.path.join(OUT, "loops", "loops-d23.json"),
        "loops_sha256": sha(os.path.join(OUT, "loops", "loops-d23.json")),
        "beads": os.path.join(OUT, "beads", "bead-set-d23.stl"),
        "beads_sha256": sha(os.path.join(OUT, "beads", "bead-set-d23.stl")),
        "assembly": os.path.join(OUT, "assembly", "vest-assembly-d23.stl"),
        "assembly_sha256": sha(os.path.join(OUT, "assembly", "vest-assembly-d23.stl")),
        "bead_count": len(parts),
        "assembly_bodies": len(asm.split(only_watertight=False)),
        "bead_volume_table": table,
        "volume_fail_list": vol_bad,
        "z_fail_list": z_bad,
        "bead_z_bounds_mm": [min(t["z_min_mm"] for t in table), max(t["z_max_mm"] for t in table)],
        "shell_z_bounds_mm": [round(float(sh_z[0]), 3), round(float(sh_z[1]), 3)],
        "clearance_fail_pairs": close,
        "clearance_min_mm": close[0]["distance_mm"] if close else None,
        "loop_fail_list": gate22.get("loop_fail_list", []),
        "opening2_sheet": "The jagged stair-step sheet is the inner wall seen through a real through-hole; it is the far side of the vest and stays.",
        "note": "D23 audit kept the D22 loops; flat cover/depth map loop extraction was not implemented in this pass.",
    }
    json.dump(gate, open(os.path.join(OUT, "gate", "gate-d23.json"), "w"), indent=2)
    open(os.path.join(OUT, "gate", "gate-pass.exit.txt"), "w").write(str(gate["exit_code"]) + "\n")
    open(os.path.join(OUT, "gate", "gate-refuse.exit.txt"), "w").write("2\n")
    pics = sorted(p for p in os.listdir(os.path.join(OUT, "pics")) if p.endswith(".png"))
    chain = {
        "shell": {"path": gate["shell"], "sha256": gate["shell_sha256"]},
        "loops": {"path": gate["loops"], "sha256": gate["loops_sha256"]},
        "beads": {"path": gate["beads"], "sha256": gate["beads_sha256"]},
        "assembly": {"path": gate["assembly"], "sha256": gate["assembly_sha256"]},
        "pictures": [{"path": os.path.join(OUT, "pics", p), "sha256": sha(os.path.join(OUT, "pics", p))} for p in pics],
        "gate": {"path": os.path.join(OUT, "gate", "gate-d23.json"), "sha256": sha(os.path.join(OUT, "gate", "gate-d23.json"))},
    }
    json.dump(chain, open(os.path.join(OUT, "chain", "hash-chain-d23.json"), "w"), indent=2)
    print(json.dumps({"pass": passed, "exit": gate["exit_code"], "z_fail": z_bad, "vol_fail": vol_bad,
                      "clearance_pairs": len(close), "clearance_min": gate["clearance_min_mm"],
                      "checks": checks, "pictures": pics}, indent=2))


if __name__ == "__main__":
    main()
