#!/usr/bin/env python3
"""D10: 14-row rim table on the whole-grid solid, each rim in its own plane."""
from __future__ import annotations

import json
import os
import sys

import numpy as np
import trimesh
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_vest_solid as B  # noqa: E402
import build_back_panel as P  # noqa: E402
import prove_step8a_rims as T  # noqa: E402

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d14/rims")
DEFAULT_STL = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d10/vest-whole-grid-d10.stl")


def map_full(uz, profile, arc_tab, th_tab):
    u = np.asarray(uz[:, 0], float)
    z = np.asarray(uz[:, 1], float)
    U_TOTAL = 2.0 * B.WRAP_ARC_MM
    back = u <= B.WRAP_ARC_MM
    theta = np.empty_like(u)
    theta[back] = np.interp(u[back], arc_tab, th_tab)
    theta[~back] = np.pi - np.interp(U_TOTAL - u[~back], arc_tab, th_tab)
    xc, rx, rz = B.wrap_section(profile, z)
    return np.column_stack([xc + rx * np.sin(theta), rz * np.cos(theta), z])


def main():
    stl = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_STL
    os.makedirs(OUT, exist_ok=True)
    mesh = trimesh.load(stl, force="mesh")
    verts = np.asarray(mesh.vertices, float)
    tree = cKDTree(verts)
    profile = B.wrap_profile()
    arc_tab, th_tab = B._wrap_arc_table()
    k = B.HEIGHT_MM / B.ROUND33_H_TOTAL
    rows = []
    for idx, (sc, yc, rr, ry_c, ang) in enumerate(B.ROUND33_BACK_CELLS, 1):
        u0 = sc - B.ROUND33_SEAM_W
        zc = (yc + (B.ROUND33_H_TOTAL - B.ROUND33_TOP_Y)) * k
        s = 1.0
        if idx in (4, 8, 12, 13):
            s = {4: 0.2, 8: 0.3766, 12: 0.3697, 13: 0.2}[idx]
        pts_uz = P.ellipse_uz(u0, zc, rr * s, ry_c * k * s, ang, n=1024)
        ell_xyz = map_full(pts_uz, profile, arc_tab, th_tab)
        dist, _ = tree.query(ell_xyz)
        # outer rim vertices sit on the ellipse; inner rim is 1.5 mm away
        dist_v, _ = tree.query(verts)
        # select vertices within 0.45 mm of any expected ellipse point
        sel = np.zeros(len(verts), bool)
        for p in ell_xyz:
            near = tree.query_ball_point(p, 0.45)
            if near:
                sel[near] = True
        pts = verts[sel]
        # local plane: centroid + SVD basis
        ctr = pts.mean(0)
        uu, ss, vv = np.linalg.svd(pts - ctr, full_matrices=False)
        e1, e2 = vv[0], vv[1]
        local = np.column_stack([(pts - ctr) @ e1, (pts - ctr) @ e2])
        resid, phi, pars = T.fit_ellipse_residual(local)
        stats = T.detector_stats(phi, resid)
        rows.append({
            "opening": idx,
            "rim_vertices": int(len(pts)),
            "plane_normal": [round(float(x), 6) for x in vv[2]],
            "width_mm": round(float(2 * rr * s), 2),
            "height_mm": round(float(2 * ry_c * k * s), 2),
            "max_step_mm": stats["max_step_mm"],
            "reversals": stats["reversals"],
            "max_residual_mm": stats["max_deviation_mm"],
            "rms_residual_mm": stats["rms_deviation_mm"],
            "samples": stats["samples"],
        })
    summary = {
        "solid": stl,
        "method": "vertices near expected rim, projected into local PCA plane, ellipse fit in that plane",
        "rows": rows,
        "max_step_mm": max(r["max_step_mm"] for r in rows),
        "reversals_total": sum(r["reversals"] for r in rows),
        "max_residual_mm": max(r["max_residual_mm"] for r in rows),
        "pass_step_under_0_1": all(r["max_step_mm"] < 0.1 for r in rows),
        "pass_zero_reversals": all(r["reversals"] == 0 for r in rows),
    }
    with open(os.path.join(OUT, "step8d14-rims.json"), "w") as fh:
        json.dump(summary, fh, indent=2)
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
