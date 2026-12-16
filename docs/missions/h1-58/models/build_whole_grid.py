#!/usr/bin/env python3
"""D6: one whole-body surface grid in (u,z), no panel/shell seam."""
from __future__ import annotations

import json
import os
import sys

import numpy as np
import trimesh
from shapely.geometry import Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_vest_solid as B  # noqa: E402
import build_back_panel as P  # noqa: E402

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d6")
U_TOTAL = 2.0 * B.WRAP_ARC_MM


def map_full(uz, profile, arc_tab, th_tab):
    u = np.asarray(uz[:, 0], float)
    z = np.asarray(uz[:, 1], float)
    back = u <= B.WRAP_ARC_MM
    theta = np.empty_like(u)
    theta[back] = np.interp(u[back], arc_tab, th_tab)
    theta[~back] = np.pi - np.interp(U_TOTAL - u[~back], arc_tab, th_tab)
    xc, rx, rz = B.wrap_section(profile, z)
    x = xc + rx * np.sin(theta)
    y = rz * np.cos(theta)
    return np.column_stack([x, y, z])


def xz_to_u(x, z, profile, arc_tab, th_tab, front=False):
    xc, rx, _rz = B.wrap_section(profile, np.asarray(z, float))
    s = np.clip((np.asarray(x, float) - xc) / np.maximum(rx, 1e-9), -1.0, 1.0)
    th = np.arcsin(s)
    ub = np.interp(th, th_tab, arc_tab)
    return U_TOTAL - ub if front else ub


def build():
    profile = B.wrap_profile()
    arc_tab, th_tab = B._wrap_arc_table()
    outline = B.outline_mm(B.M_POLY)
    # back and front domain polygons from the outline
    ub = xz_to_u(outline[:, 0], outline[:, 1], profile, arc_tab, th_tab, False)
    uf = xz_to_u(outline[:, 0], outline[:, 1], profile, arc_tab, th_tab, True)
    back_poly = Polygon(np.column_stack([ub, outline[:, 1]]))
    front_poly = Polygon(np.column_stack([uf, outline[:, 1]]))
    if not back_poly.is_valid:
        back_poly = back_poly.buffer(0)
    if not front_poly.is_valid:
        front_poly = front_poly.buffer(0)
    domain = unary_union([back_poly, front_poly])
    # Merge the two side seams so the back and front halves are one polygon.
    domain = domain.buffer(0.01).buffer(-0.01)
    holes = []
    # back openings
    k = B.HEIGHT_MM / B.ROUND33_H_TOTAL
    cells = []
    for idx, (sc, yc, rr, ry_c, ang) in enumerate(B.ROUND33_BACK_CELLS):
        u0 = sc - B.ROUND33_SEAM_W
        zc = (yc + (B.ROUND33_H_TOTAL - B.ROUND33_TOP_Y)) * k
        s = 1.0
        if idx + 1 in (4, 8, 12, 13):
            # use the settled panel scales
            s = {4: 0.2, 8: 0.3766, 12: 0.3697, 13: 0.2}[idx + 1]
        pts = P.ellipse_uz(u0, zc, rr * s, ry_c * k * s, ang, n=384)
        holes.append(Polygon(pts))
        cells.append({"opening": idx + 1, "scale": s, "width": round(2 * rr * s, 2), "height": round(2 * ry_c * k * s, 2)})
    # shoulder holes, both skins
    B.CUT_POLYS["shoulder"].clear()
    B.shoulder_holes(120.0, outline)
    for pts in B.CUT_POLYS["shoulder"]:
        pts = np.asarray(pts, float)
        for front in (False, True):
            uu = xz_to_u(pts[:, 0], pts[:, 1], profile, arc_tab, th_tab, front)
            holes.append(Polygon(np.column_stack([uu, pts[:, 1]])))
    # front bays
    B.CUT_POLYS["front"].clear()
    B.bay_cutters(120.0)
    for pts in B.CUT_POLYS["front"]:
        pts = np.asarray(pts, float)
        uu = xz_to_u(pts[:, 0], pts[:, 1], profile, arc_tab, th_tab, True)
        holes.append(Polygon(np.column_stack([uu, pts[:, 1]])))
    domain = domain.difference(unary_union([h for h in holes if h.is_valid]))
    polys = [domain] if domain.geom_type == "Polygon" else [g for g in domain.geoms if g.geom_type == "Polygon"]
    # Triangulate every piece, then merge by coordinate when the two halves meet
    # at the side seams. No seam between a back panel and a front shell.
    all_v = []
    all_f = []
    off = 0
    for poly in polys:
        v, f = trimesh.creation.triangulate_polygon(poly)
        v = np.asarray(v, float)
        f = np.asarray(f, int) + off
        all_v.append(v)
        all_f.append(f)
        off += len(v)
    verts2 = np.vstack(all_v)
    faces = np.vstack(all_f)
    outer_v = map_full(verts2, profile, arc_tab, th_tab)
    outer = trimesh.Trimesh(vertices=outer_v, faces=faces, process=False)
    outer.merge_vertices()
    if outer.face_normals[:, 1].mean() < 0:
        outer.invert()
    nrm = np.asarray(outer.vertex_normals, float)
    inner_v = outer.vertices - nrm * B.THICKNESS_MM
    from collections import defaultdict
    edge_faces = defaultdict(list)
    for fi, f in enumerate(outer.faces):
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
            edge_faces[(min(a, b), max(a, b))].append((fi, a, b))
    walls = []
    nv = len(outer.vertices)
    for key, uses in edge_faces.items():
        if len(uses) != 1:
            continue
        _, a, b = uses[0]
        walls.append([a, b + nv, b])
        walls.append([a, a + nv, b + nv])
    solid = trimesh.Trimesh(
        vertices=np.vstack([outer.vertices, inner_v]),
        faces=np.vstack([outer.faces, outer.faces[:, ::-1] + nv, np.asarray(walls, int)]),
        process=True,
    )
    solid.merge_vertices()
    if solid.volume < 0:
        solid.invert()
    # Drop tiny closed islands left by earcut/hole intersection; keep the one
    # main closed shell.
    parts = sorted(solid.split(only_watertight=False), key=lambda m: len(m.faces), reverse=True)
    solid = parts[0]
    solid.merge_vertices()
    return solid, cells, outer


def main():
    os.makedirs(OUT, exist_ok=True)
    solid, cells, outer = build()
    stl = os.path.join(OUT, "vest-whole-grid.stl")
    solid.export(stl)
    parts = solid.split(only_watertight=False)
    stats = B.mesh_stats(solid)
    report = {
        "solid": stl,
        "inspect": {**stats, "components": len(parts)},
        "cells": cells,
        "beads": 0,
        "note": "whole-body grid; beads not yet added",
    }
    with open(os.path.join(OUT, "vest-whole-grid-report.json"), "w") as fh:
        json.dump(report, fh, indent=2)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
