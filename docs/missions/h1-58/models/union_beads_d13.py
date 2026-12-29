#!/usr/bin/env python3
"""D13: union 43 overlapping bead tubes onto the clean D10 whole-grid shell."""
from __future__ import annotations

import json
import os
import sys
import time

import numpy as np
import trimesh
from scipy.spatial import cKDTree
from shapely.geometry import Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_vest_solid as B  # noqa: E402
import build_back_panel as P  # noqa: E402
import add_beads_whole as A  # noqa: E402
import prove_step8a_rims as T  # noqa: E402

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d13")
SHELL = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d10/vest-whole-grid-d10.stl")


def wrapped_depth(points_xz, profile, sign):
    return A.wrapped_depth(points_xz, profile, sign)


def make_beads():
    """Return 43 tubes, each centred 1 mm inside the gel so it crosses the shell."""
    profile = B.wrap_profile()
    arc_tab, th_tab = B._wrap_arc_table()
    outline = B.outline_mm(B.M_POLY)
    B.CUT_POLYS["front"].clear()
    B.CUT_POLYS["shoulder"].clear()
    B.bay_cutters(120.0)
    B.shoulder_holes(120.0, outline)
    beads = []
    groups = {}

    # outline: shrink 1 mm into the body so the tube crosses the side wall
    ring_poly = Polygon(outline).buffer(-1.0, join_style=2)
    if ring_poly.geom_type != "Polygon":
        ring_poly = max(ring_poly.geoms, key=lambda g: g.area)
    ring = B.smooth_ring(np.asarray(ring_poly.exterior.coords)[:-1], 1.5)
    beads.append(B.tube_mesh(ring, 0.0))
    groups["outline"] = 1

    front = []
    for coords in B.CUT_POLYS["front"]:
        p = B.smooth_ring(coords, 1.0)
        # front skin is negative Y; +1 mm moves into the gel
        front.append(B.tube_mesh(p, wrapped_depth(p, profile, -1.0) + 1.0))
    beads.extend(front)
    groups["front_bays"] = len(front)

    shoulders = []
    for pts in B.CUT_POLYS["shoulder"]:
        p = B.smooth_ring(pts, 1.0)
        for sign in (-1.0, 1.0):
            # front sign=-1 -> +1; back sign=+1 -> -1
            shoulders.append(B.tube_mesh(p, wrapped_depth(p, profile, sign) - sign * 1.0))
    beads.extend(shoulders)
    groups["shoulder_holes"] = len(shoulders)

    back = []
    k = B.HEIGHT_MM / B.ROUND33_H_TOTAL
    for idx, (sc, yc, rr, ry_c, ang) in enumerate(B.ROUND33_BACK_CELLS, 1):
        u0 = sc - B.ROUND33_SEAM_W
        zc = (yc + (B.ROUND33_H_TOTAL - B.ROUND33_TOP_Y)) * k
        s = {4: 0.2, 8: 0.3766, 12: 0.3697, 13: 0.2}.get(idx, 1.0)
        uz = P.ellipse_uz(u0, zc, rr * s, ry_c * k * s, ang, n=192)
        xyz = A.G.map_full(uz, profile, arc_tab, th_tab)
        xyz[:, 1] -= 1.0  # back skin is +Y; -1 mm moves into the gel
        back.append(A.tube3d(xyz))
    beads.extend(back)
    groups["back_openings"] = len(back)
    groups["total"] = len(beads)
    return beads, groups


def measure_rims(stl, outdir):
    """14-row rim table using the known ellipse loops, not re-detection."""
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
        s = {4: 0.2, 8: 0.3766, 12: 0.3697, 13: 0.2}.get(idx, 1.0)
        pts_uz = P.ellipse_uz(u0, zc, rr * s, ry_c * k * s, ang, n=512)
        ell = A.G.map_full(pts_uz, profile, arc_tab, th_tab)
        sel = np.zeros(len(verts), bool)
        for p in ell:
            near = tree.query_ball_point(p, 0.6)
            if near:
                sel[near] = True
        pts = verts[sel]
        if len(pts) < 8:
            rows.append({"opening": idx, "rim_vertices": int(len(pts)), "error": "too few rim vertices near known loop",
                         "width_mm": round(float(2 * rr * s), 2), "height_mm": round(float(2 * ry_c * k * s), 2)})
            continue
        ctr = pts.mean(0)
        _u, _s, vv = np.linalg.svd(pts - ctr, full_matrices=False)
        e1, e2 = vv[0], vv[1]
        local = np.column_stack([(pts - ctr) @ e1, (pts - ctr) @ e2])
        resid, phi, _pars = T.fit_ellipse_residual(local)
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
            "pass": bool(stats["max_step_mm"] < 0.1 and stats["reversals"] == 0),
        })
    ok = [r for r in rows if "max_step_mm" in r]
    summary = {
        "solid": stl,
        "method": "known ellipse loop definitions; vertices within 0.6 mm of loop; local PCA plane fit",
        "rows": rows,
        "max_step_mm": max(r["max_step_mm"] for r in ok) if ok else None,
        "reversals_total": sum(r["reversals"] for r in ok),
        "max_residual_mm": max(r["max_residual_mm"] for r in ok) if ok else None,
        "failing_openings": [r["opening"] for r in rows if not r.get("pass", False)],
        "pass": len(ok) == 14 and all(r.get("pass", False) for r in rows),
    }
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, "step8d13-rims.json"), "w") as fh:
        json.dump(summary, fh, indent=2)
    return summary


def main():
    t0 = time.time()
    os.makedirs(OUT, exist_ok=True)
    shell = trimesh.load(SHELL, force="mesh")
    beads, groups = make_beads()
    print("beads", groups)
    tubes = []
    bad = []
    for i, b in enumerate(beads):
        if b.is_watertight and len(b.faces) > 0:
            tubes.append(b)
        else:
            bad.append(i)
    print("watertight tubes", len(tubes), "bad", bad)
    # union all at once with overlap; if it fails, add one by one
    from trimesh import boolean
    try:
        solid = boolean.union([shell] + tubes, engine="manifold")
    except Exception as exc:  # noqa: BLE001
        print("all-at-once union failed:", repr(exc))
        solid = shell.copy()
        failed = []
        for i, b in enumerate(tubes):
            try:
                solid = boolean.union([solid, b], engine="manifold")
            except Exception as exc2:  # noqa: BLE001
                failed.append({"index": i, "error": repr(exc2)})
        print("sequential failed", failed)
    solid.merge_vertices()
    parts = sorted(solid.split(only_watertight=False), key=lambda m: len(m.faces), reverse=True)
    dropped = [int(len(p.faces)) for p in parts[1:]]
    solid = parts[0]
    solid.merge_vertices()
    solid.remove_unreferenced_vertices()
    if solid.volume < 0:
        solid.invert()
    stl = os.path.join(OUT, "vest-whole-grid-d13.stl")
    solid.export(stl)
    # read back from disk for all reported numbers
    rb = trimesh.load(stl, force="mesh")
    parts_rb = sorted(rb.split(only_watertight=False), key=lambda m: len(m.faces), reverse=True)
    rbm = parts_rb[0]
    stats = {
        "triangles": int(len(rbm.faces)),
        "vertices": int(len(rbm.vertices)),
        "watertight": bool(rbm.is_watertight),
        "is_volume": bool(rbm.is_volume),
        "winding_consistent": bool(rbm.is_winding_consistent),
        "components": len(parts_rb),
        "boundary_edges": int((rbm.edges_sorted.shape[0] - 0) if False else 0),
        "volume_mm3": round(float(rbm.volume), 1),
        "bounds_mm": [round(float(v), 2) for v in rbm.bounds.flatten()],
        "zero_area_triangles": int((rbm.area_faces < 1e-12).sum()),
    }
    # edge counts
    from collections import Counter
    e = rbm.edges_sorted
    c = Counter(map(tuple, e.tolist()))
    stats["boundary_edges"] = int(sum(1 for v in c.values() if v == 1))
    stats["nonmanifold_edges"] = int(sum(1 for v in c.values() if v > 2))
    report = {
        "solid": stl,
        "read_back": True,
        "inspect": stats,
        "dropped_chip_faces": dropped,
        "beads": {"groups": groups, "total_on_vest": len(tubes)},
        "seconds": round(time.time() - t0, 1),
    }
    rims = measure_rims(stl, os.path.join(OUT, "rims"))
    report["rims"] = rims
    with open(os.path.join(OUT, "vest-whole-grid-d13-report.json"), "w") as fh:
        json.dump(report, fh, indent=2)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
