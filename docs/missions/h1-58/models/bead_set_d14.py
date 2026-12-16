#!/usr/bin/env python3
"""D14: 43 closed bead tubes as a declared bead set, no union.

Each tube comes from the D13 overlapping-bead generator: its centre path sits
1 mm inside the gel surface, so the base plane crosses into the shell.
"""
from __future__ import annotations

import json
import os
import sys

import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import union_beads_d13 as U  # noqa: E402

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d14/beads")
SHELL = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d10/vest-whole-grid-d10.stl")


def main():
    os.makedirs(OUT, exist_ok=True)
    tubes, groups = U.make_beads()
    checks = []
    for i, b in enumerate(tubes):
        b = b.copy()
        b.merge_vertices()
        b.remove_unreferenced_vertices()
        checks.append({
            "index": i,
            "watertight": bool(b.is_watertight),
            "faces": int(len(b.faces)),
            "volume_mm3": round(float(b.volume), 3),
        })
    good = [b for b, c in zip(tubes, checks) if c["watertight"]]
    if len(good) != 43:
        raise RuntimeError("bead set has %d watertight tubes, expected 43" % len(good))
    bead_set = trimesh.util.concatenate([b.copy() for b in good])
    bead_set.merge_vertices()
    stl = os.path.join(OUT, "bead-set.stl")
    bead_set.export(stl)

    # Verify only from the saved STL on disk.
    back = trimesh.load(stl, force="mesh")
    parts = back.split(only_watertight=False)
    report = {
        "file": stl,
        "source_shell": SHELL,
        "base_plane": "1 mm inside shell surface",
        "groups": {
            "front_bays": int(groups["front_bays"]),
            "shoulder_holes": int(groups["shoulder_holes"]),
            "back_openings": int(groups["back_openings"]),
            "outline": int(groups["outline"]),
            "total": int(groups["total"]),
        },
        "built_tubes": len(tubes),
        "watertight_tubes_before_export": len(good),
        "saved_stl": {
            "components": int(len(parts)),
            "all_components_watertight": bool(all(p.is_watertight for p in parts)),
            "watertight": bool(back.is_watertight),
            "triangles": int(len(back.faces)),
            "vertices": int(len(back.vertices)),
            "bounds_mm": [round(float(v), 3) for v in back.bounds.flatten()],
            "volume_mm3": round(float(back.volume), 3),
        },
        "tube_checks": checks,
    }
    with open(os.path.join(OUT, "bead-set-report.json"), "w") as fh:
        json.dump(report, fh, indent=2)
    print(json.dumps({k: report[k] for k in ("file", "groups", "saved_stl")}, indent=2))


if __name__ == "__main__":
    main()
