#!/usr/bin/env python3
"""D4: assemble the full wrapped vest on the explicit back panel."""
from __future__ import annotations

import json
import os
import sys
import time

import numpy as np
import trimesh
from shapely.geometry import Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_vest_solid as B  # noqa: E402
import build_back_panel as P  # noqa: E402

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d4full")
EXPORTS = os.path.join(ROOT, ".lelu-engineering/projects/h1-58-vest/exports")


def wrapped_depth(points_xz, profile, sign):
    pts = np.asarray(points_xz, float)
    xc, rx, rz = B.wrap_section(profile, pts[:, 1])
    s = np.clip((pts[:, 0] - xc) / np.maximum(rx, 1e-6), -1.0, 1.0)
    return sign * rz * np.sqrt(np.clip(1.0 - s * s, 0.0, 1.0))


def main():
    t0 = time.time()
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(EXPORTS, exist_ok=True)
    B.WRAP_SEGMENTS = 96
    B.WRAP_Z_STEP_MM = 1.0
    from trimesh import boolean

    panel, cells, _outer_panel, _v2, _f2 = P.build_panel()
    profile = B.wrap_profile()
    outline = B.outline_mm(B.M_POLY)
    poly = Polygon(outline)
    reach = float(profile["rz"].max()) + 30.0
    prism = B.prism_along_y(np.asarray(poly.exterior.coords)[:-1], -reach, reach)
    outer_loft = B.wrap_loft(profile, 0.0)
    outer = boolean.intersection([outer_loft, prism], engine="manifold")
    outer.merge_vertices()
    inner_poly = poly.buffer(-B.THICKNESS_MM, join_style=2)
    if inner_poly.geom_type != "Polygon":
        inner_poly = max(inner_poly.geoms, key=lambda g: g.area)
    inner_prism = B.prism_along_y(np.asarray(inner_poly.exterior.coords)[:-1], -reach, reach)
    inner = boolean.intersection([B.wrap_loft(profile, B.THICKNESS_MM), inner_prism], engine="manifold")
    inner.merge_vertices()
    shell = boolean.difference([outer, inner], engine="manifold")
    shell.merge_vertices()
    front, bay_rows = B.bay_cutters(reach)
    shoulder, sh_rows = B.shoulder_holes(reach, outline)
    # window for the panel: 1 mm inside panel border, mapped to XZ
    win_uz = P.sample_rect(1.0, B.WRAP_ARC_MM - 1.0, P.PANEL_Z0 + 1.0, P.PANEL_Z1 - 1.0, 5.0)
    arc_tab, th_tab = B._wrap_arc_table()
    win_xyz = P.map_outer(win_uz, profile, arc_tab, th_tab)
    win_poly = Polygon(win_xyz[:, [0, 2]])
    if not win_poly.is_valid:
        win_poly = win_poly.buffer(0)
    if win_poly.geom_type != "Polygon":
        win_poly = max(win_poly.geoms, key=lambda g: g.area)
    window = B.prism_along_y(np.asarray(win_poly.exterior.coords)[:-1], 0.0, reach)
    shell = boolean.difference([shell] + front + shoulder + [window], engine="manifold")
    shell.merge_vertices()
    solid = boolean.union([shell, panel], engine="manifold")
    solid.merge_vertices()
    parts = sorted(solid.split(only_watertight=False), key=lambda m: len(m.faces), reverse=True)
    chips = [int(len(p.faces)) for p in parts[1:]]
    solid = parts[0]
    # beads: outline, front bays, shoulder holes (both skins), and panel back rims
    beads = [B.tube_mesh(B.smooth_ring(outline, 1.5), 0.0)]
    for coords in B.CUT_POLYS["front"]:
        p = B.smooth_ring(coords, 1.0)
        beads.append(B.tube_mesh(p, wrapped_depth(p, profile, -1.0)))
    for pts in B.CUT_POLYS["shoulder"]:
        p = B.smooth_ring(pts, 1.0)
        beads.append(B.tube_mesh(p, wrapped_depth(p, profile, -1.0)))
        beads.append(B.tube_mesh(p, wrapped_depth(p, profile, 1.0)))
    k = B.HEIGHT_MM / B.ROUND33_H_TOTAL
    for idx, ((sc, yc, rr, ry_c, ang), cell) in enumerate(zip(B.ROUND33_BACK_CELLS, cells), 1):
        u0 = sc - B.ROUND33_SEAM_W
        zc = (yc + (B.ROUND33_H_TOTAL - B.ROUND33_TOP_Y)) * k
        s = cell["scale"]
        pts_uz = P.ellipse_uz(u0, zc, rr * s, ry_c * k * s, ang, n=192)
        xyz = P.map_outer(pts_uz, profile, arc_tab, th_tab)
        beads.append(B.tube_mesh(xyz[:, [0, 2]], xyz[:, 1] - 0.5))
    beads = [b for b in beads if b.is_watertight and len(b.faces) > 0]
    beaded = boolean.union([solid] + beads, engine="manifold")
    # clean tiny debris shells before splitting
    parts = sorted(beaded.split(only_watertight=False), key=lambda m: len(m.faces), reverse=True)
    debris = [p for p in parts if abs(float(p.volume)) < 1e-3 and float(p.area) < 0.1]
    keep = [p for p in parts if p not in debris]
    if len(keep) == 1:
        beaded = keep[0]
        beaded.merge_vertices()
    beaded_parts = sorted(beaded.split(only_watertight=False), key=lambda m: len(m.faces), reverse=True)
    beaded = beaded_parts[0]
    chips_b = [int(len(p.faces)) for p in beaded_parts[1:]]
    dropped_info = [{"faces": int(len(p.faces)), "bounds_mm": [round(float(v), 2) for v in p.bounds.flatten()]} for p in beaded_parts[1:]]
    stl = os.path.join(OUT, "vest-full-d4.stl")
    beaded.export(stl)
    beaded.export(os.path.join(EXPORTS, "vest-full-d4.stl"))
    # rings: reuse the accepted step 8C ring solids as the separate hardware file
    ring_src = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8c/vest-hardware-wrapped.stl")
    hardware = trimesh.load(ring_src, force="mesh")
    hw_stl = os.path.join(OUT, "vest-hardware-full.stl")
    hardware.export(hw_stl)
    hw_stl_exp = os.path.join(EXPORTS, "vest-hardware-full.stl")
    hardware.export(hw_stl_exp)
    stats = B.mesh_stats(beaded)
    comps = len(beaded.split(only_watertight=False))
    report = {
        "solid": stl,
        "inspect": {**stats, "components": comps},
        "dropped_chip_faces": {"shell_union": chips, "beads_union": chips_b},
        "dropped_info": dropped_info,
        "counts": {"front_bays": len(front), "shoulder_holes": len(shoulder), "back_openings": 14, "beads": len(beads)},
        "hardware": {"file": hw_stl, "type": "accepted step 8C six rings", "merged_with_gel": False,
                     "components": len(hardware.split(only_watertight=False))},
        "seconds": round(time.time() - t0, 1),
    }
    with open(os.path.join(OUT, "vest-full-d4-report.json"), "w") as fh:
        json.dump(report, fh, indent=2)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
