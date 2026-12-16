#!/usr/bin/env python3
"""D3: build the back wall as a triangulated (u,z) mesh with explicit holes.

Each opening rim is a ring of vertices on the analytic ellipse in panel (u,z)
space, mapped through theta to the wrapped elliptical section. The outer and
inner surfaces are triangulated separately and stitched around every boundary
loop (outer panel border and every rim) to make one closed thin wall.
"""
from __future__ import annotations

import json
import os
import sys

import numpy as np
import trimesh
from shapely.geometry import Polygon as ShpPolygon

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_vest_solid as B  # noqa: E402

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d3")
PANEL_U0, PANEL_U1 = 0.0, B.WRAP_ARC_MM
PANEL_Z0, PANEL_Z1 = 195.0, 505.0
GAP = 2.5
N_ELL = 384  # chord sag for r<=40 mm: r*(1-cos(pi/N)) ~ 0.0013 mm


def ellipse_uz(u0, zc, rx, rz, ang, n=N_ELL):
    t = np.linspace(0.0, 2.0 * np.pi, n, endpoint=False)
    ca, sa = np.cos(ang), np.sin(ang)
    dx = rx * np.cos(t)
    dz = rz * np.sin(t)
    return np.column_stack([u0 + dx * ca - dz * sa, zc + dx * sa + dz * ca])


def sample_rect(x0, x1, z0, z1, step=5.0):
    pts = []
    n = max(int(round((x1 - x0) / step)), 1)
    m = max(int(round((z1 - z0) / step)), 1)
    for x in np.linspace(x0, x1, n, endpoint=False):
        pts.append((x, z0))
    for z in np.linspace(z0, z1, m, endpoint=False):
        pts.append((x1, z))
    for x in np.linspace(x1, x0, n, endpoint=False):
        pts.append((x, z1))
    for z in np.linspace(z1, z0, m, endpoint=False):
        pts.append((x0, z))
    return np.asarray(pts, float)


def map_outer(uz, profile, arc_tab, th_tab):
    u = np.asarray(uz[:, 0], float)
    z = np.asarray(uz[:, 1], float)
    theta = np.interp(np.clip(u, 0.0, B.WRAP_ARC_MM), arc_tab, th_tab)
    xc, rx, rz = B.wrap_section(profile, z)
    x = xc + rx * np.sin(theta)
    y = rz * np.cos(theta)
    return np.column_stack([x, y, z])


def build_panel():
    profile = B.wrap_profile()
    arc_tab, th_tab = B._wrap_arc_table()
    body_keep = ShpPolygon(B.outline_mm(B.M_POLY)).buffer(-GAP)
    k = B.HEIGHT_MM / B.ROUND33_H_TOTAL
    cells = []
    holes_uz = []
    for idx, (sc, yc, rr, ry_c, ang) in enumerate(B.ROUND33_BACK_CELLS):
        u0 = sc - B.ROUND33_SEAM_W
        zc = (yc + (B.ROUND33_H_TOTAL - B.ROUND33_TOP_Y)) * k
        rx, rz = rr, ry_c * k
        # Shrink only the four tight openings (4, 8, 12, 13) to keep the
        # 2.5 mm gap to the panel border; all others keep their full size.
        s = 1.0
        if idx + 1 in (4, 8, 12, 13):
            lo, hi = 0.2, 1.0
            for _ in range(40):
                mid = 0.5 * (lo + hi)
                pts = ellipse_uz(u0, zc, rx * mid, rz * mid, ang)
                inside_panel = (pts[:, 0].min() >= PANEL_U0 + GAP and pts[:, 0].max() <= PANEL_U1 - GAP
                                and pts[:, 1].min() >= PANEL_Z0 + GAP and pts[:, 1].max() <= PANEL_Z1 - GAP)
                mapped = map_outer(pts, profile, arc_tab, th_tab)
                inside_body = body_keep.contains(ShpPolygon(mapped[:, [0, 2]]))
                if inside_panel and inside_body:
                    lo = mid
                else:
                    hi = mid
            s = lo
        rx_s, rz_s = rx * s, rz * s
        pts = ellipse_uz(u0, zc, rx_s, rz_s, ang)
        holes_uz.append(pts)
        # cell rectangle around the rim with 2.5 mm gap
        cells.append({
            "opening": idx + 1,
            "u_mm": round(float(u0), 2),
            "z_mm": round(float(zc), 2),
            "scale": round(float(s), 4),
            "width_u_mm": round(float(2.0 * rx_s), 2),
            "height_z_mm": round(float(2.0 * rz_s), 2),
            "cell_u_mm": [round(float(pts[:, 0].min() - GAP), 2), round(float(pts[:, 0].max() + GAP), 2)],
            "cell_z_mm": [round(float(pts[:, 1].min() - GAP), 2), round(float(pts[:, 1].max() + GAP), 2)],
        })
    border = sample_rect(PANEL_U0, PANEL_U1, PANEL_Z0, PANEL_Z1, 5.0)
    domain = ShpPolygon(border, holes=[h for h in holes_uz])
    if not domain.is_valid:
        domain = domain.buffer(0)
    verts2, faces = trimesh.creation.triangulate_polygon(domain)
    verts2 = np.asarray(verts2, float)
    faces = np.asarray(faces, int)
    outer_v = map_outer(verts2, profile, arc_tab, th_tab)
    outer = trimesh.Trimesh(vertices=outer_v, faces=faces, process=False)
    outer.merge_vertices()
    if outer.face_normals[:, 1].mean() < 0:
        outer.invert()
    # offset inward along the outer vertex normals by 1.5 mm
    nrm = np.asarray(outer.vertex_normals, float)
    inner_v = outer.vertices - nrm * B.THICKNESS_MM
    # boundary loops of the outer triangulation
    edges = outer.edges_sorted
    _, counts = np.unique(edges, axis=0, return_counts=True)
    # Build boundary edges directly from faces to keep orientation
    from collections import defaultdict
    edge_faces = defaultdict(list)
    for fi, f in enumerate(outer.faces):
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
            edge_faces[(min(a, b), max(a, b))].append((fi, a, b))
    wall_faces = []
    nv = len(outer.vertices)
    for key, uses in edge_faces.items():
        if len(uses) != 1:
            continue
        _, a, b = uses[0]
        # outer face has edge a->b; wall quad wraps outward
        wall_faces.append([a, b + nv, b])
        wall_faces.append([a, a + nv, b + nv])
    verts = np.vstack([outer.vertices, inner_v])
    all_faces = np.vstack([
        outer.faces,
        outer.faces[:, ::-1] + nv,
        np.asarray(wall_faces, int),
    ])
    solid = trimesh.Trimesh(vertices=verts, faces=all_faces, process=True)
    solid.merge_vertices()
    if solid.volume < 0:
        solid.invert()
    return solid, cells, outer, verts2, faces


def main():
    os.makedirs(OUT, exist_ok=True)
    solid, cells, outer, verts2, faces = build_panel()
    stl = os.path.join(OUT, "back-panel-holes.stl")
    solid.export(stl)
    parts = solid.split(only_watertight=False)
    stats = {
        "triangles": int(len(solid.faces)),
        "vertices": int(len(solid.vertices)),
        "watertight": bool(solid.is_watertight),
        "winding_consistent": bool(solid.is_winding_consistent),
        "is_volume": bool(solid.is_volume),
        "components": len(parts),
        "boundary_edges": int((np.unique(solid.edges_sorted, axis=0, return_counts=True)[1] == 1).sum()),
        "volume_mm3": round(float(solid.volume), 1),
        "bbox_mm": [round(float(v), 2) for v in solid.bounds.flatten()],
        "cells": cells,
    }
    with open(os.path.join(OUT, "back-panel-report.json"), "w") as fh:
        json.dump(stats, fh, indent=2)
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()
