#!/usr/bin/env python3
"""D4: measure the explicit back-panel rims, residual to exact (u,z) ellipse, and render 1:1 close-ups."""
from __future__ import annotations

import json
import os
import sys

import cv2
import numpy as np
import trimesh
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import build_vest_solid as B  # noqa: E402
import build_back_panel as P  # noqa: E402
import prove_step8a_rims as T  # noqa: E402
import render_worker  # noqa: E402

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d4")
STL = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d3/back-panel-holes.stl")


def exact_ellipse(u0, zc, rx, rz, ang, n=4096):
    t = np.linspace(0.0, 2.0 * np.pi, n, endpoint=False)
    ca, sa = np.cos(ang), np.sin(ang)
    dx = rx * np.cos(t)
    dz = rz * np.sin(t)
    return np.column_stack([u0 + dx * ca - dz * sa, zc + dx * sa + dz * ca])


def main():
    os.makedirs(OUT, exist_ok=True)
    solid, cells, outer, verts2, faces = P.build_panel()
    k = B.HEIGHT_MM / B.ROUND33_H_TOTAL
    rows = []
    rim_xyz = {}
    for idx, ((sc, yc, rr, ry_c, ang), cell) in enumerate(zip(B.ROUND33_BACK_CELLS, cells), 1):
        u0 = sc - B.ROUND33_SEAM_W
        zc = (yc + (B.ROUND33_H_TOTAL - B.ROUND33_TOP_Y)) * k
        s = cell["scale"]
        rx, rz = rr * s, ry_c * k * s
        ell = exact_ellipse(u0, zc, rx, rz, ang, 4096)
        tree = cKDTree(ell)
        dist, _ = tree.query(verts2)
        sel = dist < 0.02
        pts = verts2[sel]
        # distance to the exact ellipse in (u,z)
        residual = dist[sel]
        # exact ellipse fit in (u,z) for the teeth rule
        resid, phi, pars = T.fit_ellipse_residual(pts)
        stats = T.detector_stats(phi, resid)
        # also radial residual around the expected ellipse
        phi_exp = np.arctan2((pts[:, 1] - zc), (pts[:, 0] - u0) - 0.0)
        rows.append({
            "opening": idx,
            "width_mm": round(float(2.0 * rx), 2),
            "height_mm": round(float(2.0 * rz), 2),
            "rim_vertices": int(len(pts)),
            "max_step_mm": stats["max_step_mm"],
            "reversals": stats["reversals"],
            "max_residual_mm": round(float(residual.max()), 6),
            "mean_residual_mm": round(float(residual.mean()), 6),
        })
        rim_xyz[idx] = map_outer_pts(pts, outer)
    summary = {
        "solid": STL,
        "solid_faces": int(len(solid.faces)),
        "watertight": bool(solid.is_watertight),
        "components": len(solid.split(only_watertight=False)),
        "max_step_mm": max(r["max_step_mm"] for r in rows),
        "reversals_total": sum(r["reversals"] for r in rows),
        "max_residual_mm": max(r["max_residual_mm"] for r in rows),
        "rows": rows,
    }
    with open(os.path.join(OUT, "step8d4-panel-rims.json"), "w") as fh:
        json.dump(summary, fh, indent=2)

    # 1:1 back-view close-ups, same framing rule as the earlier close-ups.
    mesh = trimesh.load(STL, force="mesh")
    cam_back = render_worker._camera("back", None, None, up_axis="z")
    image, meta = T.render_view(mesh, cam_back, 1.0)
    forward, right, up = cam_back
    vertices = mesh.vertices
    centre = vertices.mean(axis=0)
    local = vertices - centre
    px = local @ right
    py = local @ up
    sx0 = px + 46.0 - px.min()
    sy0 = 46.0 + py.max() - py

    def project(p):
        return (float((p - centre) @ right + 46.0 - px.min()),
                float(46.0 + py.max() - float((p - centre) @ up)))

    for op in (2, 4, 8):
        row = rows[op - 1]
        img = T.closeup(
            image, project, rim_xyz[op], 16,
            f"back opening {op} rim (panel, back view) | step {row['max_step_mm']:.3f} mm | {row['reversals']} rev | max res {row['max_residual_mm']:.4f} mm"
        )
        cv2.imwrite(os.path.join(OUT, f"step8d4-opening-{op}-closeup.png"), img)
    print(json.dumps(summary, indent=2))


def map_outer_pts(pts_uz, outer):
    # Map (u,z) through the same formula used by build_back_panel.
    prof = B.wrap_profile()
    arc, th = B._wrap_arc_table()
    return P.map_outer(np.asarray(pts_uz, float), prof, arc, th)


if __name__ == "__main__":
    main()
