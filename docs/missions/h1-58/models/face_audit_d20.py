#!/usr/bin/env python3
"""D20: (u,z) face audit for the 14 back openings."""
from __future__ import annotations

import json
import os
import sys

import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_vest_solid as B  # noqa: E402
import build_whole_grid as W  # noqa: E402

BACKUP = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d18/shell/vest-whole-grid-d18.stl")
LOOPS = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d18/shell/loops.json")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d20/faces")


def local_q(du, dz, rx, rz, ang):
    ca, sa = np.cos(-ang), np.sin(-ang)
    lx = ca * du - sa * dz
    lz = sa * du + ca * dz
    return np.sqrt((lx / max(rx, 1e-9)) ** 2 + (lz / max(rz, 1e-9)) ** 2)


def main():
    os.makedirs(OUT, exist_ok=True)
    shell_path = BACKUP
    candidates = [
        os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d20/shell/vest-whole-grid-d20.stl"),
        BACKUP,
    ]
    for c in candidates:
        if os.path.exists(c):
            shell_path = c
            break
    loops_path = LOOPS
    d20_loops = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d20/shell/loops.json")
    if os.path.exists(d20_loops) and shell_path != BACKUP:
        loops_path = d20_loops
    m = trimesh.load(shell_path, force="mesh")
    loops = json.load(open(loops_path))["loops"]
    profile = B.wrap_profile()
    arc_tab, th_tab = B._wrap_arc_table()

    # Recover (u,z) for every vertex. Back half only (y >= 0); front y <= 0.
    # xz_to_u is the back branch, which is what the back openings use.
    u = W.xz_to_u(m.vertices[:, 0], m.vertices[:, 2], profile, arc_tab, th_tab, False)
    z = m.vertices[:, 2].copy()
    uz = np.column_stack([u, z])

    f = m.faces
    f_uz = uz[f].mean(axis=1)
    f_xyz = m.vertices[f].mean(axis=1)
    f_area = m.area_faces.astype(float)
    # projected area in (u,z)
    p0, p1, p2 = uz[f[:, 0]], uz[f[:, 1]], uz[f[:, 2]]
    f_area_uz = 0.5 * np.abs((p1[:, 0] - p0[:, 0]) * (p2[:, 1] - p0[:, 1]) -
                             (p2[:, 0] - p0[:, 0]) * (p1[:, 1] - p0[:, 1]))

    rows = []
    for lp in loops:
        if lp.get("kind") != "back_opening":
            continue
        name = lp["name"]
        opening = int(lp["opening"])
        c = np.asarray(lp["centre_uz"], float)
        rx, rz = [float(v) for v in lp["radii_uz"]]
        ang = float(lp["angle_rad"])
        q = local_q(f_uz[:, 0] - c[0], f_uz[:, 1] - c[1], rx, rz, ang)
        # back half only: y of face centre > 0
        mask = (q < 1.0) & (f_xyz[:, 1] > 0.0)
        idx = np.nonzero(mask)[0]

        # Opening plane from the stored loop vertices in 3D.
        vi = np.asarray(lp.get("vertex_indices", []), int)
        vi = vi[(vi >= 0) & (vi < len(m.vertices))]
        if len(vi) >= 3:
            lv = m.vertices[vi]
            pc = lv.mean(axis=0)
            _, _, vt = np.linalg.svd(lv - pc, full_matrices=False)
            nrm = vt[-1]
            nrm = nrm / max(np.linalg.norm(nrm), 1e-12)
            # Orient outward (away from body centre, roughly +y on back).
            if nrm[1] < 0:
                nrm = -nrm
            dist = (f_xyz[idx] - pc) @ nrm
        else:
            pc = np.zeros(3)
            nrm = np.array([0.0, 1.0, 0.0])
            dist = np.zeros(len(idx))

        absd = np.abs(dist)
        near = absd <= 5.0
        far = ~near
        largest_i = int(idx[np.argmax(f_area[idx])]) if len(idx) else None
        largest_uz_i = int(idx[np.argmax(f_area_uz[idx])]) if len(idx) else None
        near_idx = idx[near]
        near_sorted = near_idx[np.argsort(-f_area[near_idx])] if len(near_idx) else near_idx
        near_faces = []
        for fi in near_sorted[:20]:
            near_faces.append({
                "face": int(fi),
                "area_mm2": round(float(f_area[fi]), 4),
                "area_uz_mm2": round(float(f_area_uz[fi]), 4),
                "centre_xyz": [round(float(v), 3) for v in f_xyz[fi]],
                "centre_uz": [round(float(v), 3) for v in f_uz[fi]],
                "distance_mm": round(float(absd[list(idx).index(fi)]), 4),
            })
        rows.append({
            "opening": opening,
            "name": name,
            "centre_uz": [float(c[0]), float(c[1])],
            "radii_uz": [rx, rz],
            "angle_rad": ang,
            "stored_loop_vertices": int(len(vi)),
            "inside_uz_faces": int(len(idx)),
            "near_plane_le_5mm": int(near.sum()),
            "far_wall_gt_5mm": int(far.sum()),
            "min_distance_mm": round(float(absd.min()), 4) if len(absd) else None,
            "max_distance_mm": round(float(absd.max()), 4) if len(absd) else None,
            "largest_face_area_mm2": round(float(f_area[largest_i]), 4) if largest_i is not None else None,
            "largest_face_centre_xyz": [round(float(v), 3) for v in f_xyz[largest_i]] if largest_i is not None else None,
            "largest_face_distance_mm": round(float(absd[list(idx).index(largest_i)]), 4) if largest_i is not None else None,
            "largest_face_area_uz_mm2": round(float(f_area_uz[largest_uz_i]), 4) if largest_uz_i is not None else None,
            "near_face_top20": near_faces,
            "plane_point": [round(float(v), 4) for v in pc],
            "plane_normal": [round(float(v), 6) for v in nrm],
        })

    out = {
        "shell": shell_path,
        "loops": loops_path,
        "method": "faces whose (u,z) centre lies inside exact ellipse on back half; real sheet only if face centre within 5 mm of opening plane",
        "note": "near-plane faces include rim wall faces; they are candidates, not proof of a disc",
        "rows": rows,
    }
    path = os.path.join(OUT, "face-audit-d20.json")
    with open(path, "w") as fh:
        json.dump(out, fh, indent=2)
    print("shell", shell_path)
    print("opening inside_uz near<=5mm far>5mm min_d max_d largest_area_mm2 largest_d")
    for r in rows:
        print(r["opening"], r["inside_uz_faces"], r["near_plane_le_5mm"], r["far_wall_gt_5mm"],
              r["min_distance_mm"], r["max_distance_mm"], r["largest_face_area_mm2"], r["largest_face_distance_mm"])
    print("wrote", path)


if __name__ == "__main__":
    main()
