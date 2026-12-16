import hashlib
import json
import os
import sys

import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d36")
os.makedirs(OUT, exist_ok=True)
shell = trimesh.load(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d34/shell-d34.stl"), force="mesh")
beads = trimesh.load(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d35/bead-set-d35.stl"), force="mesh")
d35 = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d35/d35-report.json")))
assembly = trimesh.util.concatenate([shell, beads])
asm_path = os.path.join(OUT, "vest-assembly-d36.stl")
assembly.export(asm_path)
asm = trimesh.load(asm_path, force="mesh")
parts = asm.split(only_watertight=False)
prov_max = max(p["max_mask_boundary_mm"] for p in d35["provenance"])
pairs = d35["clearance_pairs_under_1mm"]
min_gap = d35["min_clearance_mm"]
checks = {
    "provenance_max_le_2mm": prov_max <= 2.0,
    "provenance_max_mm": prov_max,
    "bead_count_42": d35["bead_count"] == 42,
    "bead_count": d35["bead_count"],
    "beads_watertight": d35["bead_set"]["watertight"],
    "shell_watertight": bool(shell.is_watertight),
    "assembly_watertight": bool(asm.is_watertight),
    "body_count_43": len(parts) == 43,
    "body_count": len(parts),
    "min_clearance_ge_0_05": min_gap >= 0.05,
    "min_clearance_mm": min_gap,
    "pairs_under_1mm": pairs,
    "all_bead_volumes_ge_100": all(b["volume_mm3"] >= 100 for b in d35["beads"]),
    "bead_volume_min": min(b["volume_mm3"] for b in d35["beads"]),
    "bead_volume_max": max(b["volume_mm3"] for b in d35["beads"]),
}
checks["pass"] = all(v for k, v in checks.items() if isinstance(v, bool))
checks["exit_code"] = 0 if checks["pass"] else 1
json.dump(checks, open(os.path.join(OUT, "gate-d36.json"), "w"), indent=2)
open(os.path.join(OUT, "gate-pass.exit.txt"), "w").write(str(checks["exit_code"]))
print(json.dumps(checks, indent=2))
print("assembly", asm_path, "size", os.path.getsize(asm_path))
print("sha256", hashlib.sha256(open(asm_path, "rb").read()).hexdigest())
