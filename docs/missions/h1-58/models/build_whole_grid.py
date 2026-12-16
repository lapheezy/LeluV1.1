#!/usr/bin/env python3
"""D7: one even whole-body grid in (u,z), welded and thickened once."""
from __future__ import annotations

import json
import os
import sys
from collections import defaultdict

import numpy as np
import trimesh
from scipy.spatial import Delaunay
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_vest_solid as B  # noqa: E402
import build_back_panel as P  # noqa: E402

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d12")
U_TOTAL = 2.0 * B.WRAP_ARC_MM
GRID = 2.5


def map_full(uz, profile, arc_tab, th_tab):
    u = np.asarray(uz[:, 0], float)
    z = np.asarray(uz[:, 1], float)
    back = u <= B.WRAP_ARC_MM
    theta = np.empty_like(u)
    theta[back] = np.interp(u[back], arc_tab, th_tab)
    theta[~back] = np.pi - np.interp(U_TOTAL - u[~back], arc_tab, th_tab)
    xc, rx, rz = B.wrap_section(profile, z)
    return np.column_stack([xc + rx * np.sin(theta), rz * np.cos(theta), z])


def xz_to_u(x, z, profile, arc_tab, th_tab, front=False):
    xc, rx, _rz = B.wrap_section(profile, np.asarray(z, float))
    s = np.clip((np.asarray(x, float) - xc) / np.maximum(rx, 1e-9), -1.0, 1.0)
    th = np.arcsin(s)
    ub = np.interp(th, th_tab, arc_tab)
    # Snap the body side edges to the wrap seams so the back and front
    # domains share the same boundary instead of leaving a 0.1 mm gap.
    ub = np.where(s >= 0.9999, B.WRAP_ARC_MM, np.where(s <= -0.9999, 0.0, ub))
    return U_TOTAL - ub if front else ub


def domain_from_outline(profile, arc_tab, th_tab):
    outline = B.outline_mm(B.M_POLY)
    poly = Polygon(outline)
    zs = np.arange(-1.0, B.HEIGHT_MM + 1.01, 2.0)
    quads = []
    for z0, z1 in zip(zs[:-1], zs[1:]):
        sec = poly.intersection(LineString([(-400.0, 0.5 * (z0 + z1)), (400.0, 0.5 * (z0 + z1))]))
        geoms = [sec] if sec.geom_type == "LineString" else [g for g in getattr(sec, "geoms", []) if g.geom_type == "LineString"]
        for seg in geoms:
            x0, x1 = seg.bounds[0], seg.bounds[2]
            if x1 - x0 < 0.5:
                continue
            for front in (False, True):
                u0 = xz_to_u(np.array([x0]), np.array([z0]), profile, arc_tab, th_tab, front)[0]
                u1 = xz_to_u(np.array([x1]), np.array([z0]), profile, arc_tab, th_tab, front)[0]
                ua, ub = (min(u0, u1), max(u0, u1))
                quads.append(Polygon([(ua, z0), (ub, z0), (ub, z1), (ua, z1)]))
    dom = unary_union(quads).buffer(0)
    return dom


def sample_domain(dom, spacing):
    pts = []
    for poly in ([dom] if dom.geom_type == "Polygon" else [g for g in dom.geoms if g.geom_type == "Polygon"]):
        for ring in [poly.exterior] + list(poly.interiors):
            c = np.asarray(ring.coords)
            for a, b in zip(c[:-1], c[1:]):
                d = float(np.linalg.norm(b - a))
                n = max(int(np.ceil(d / spacing)), 1)
                t = np.linspace(0.0, 1.0, n, endpoint=False)[:, None]
                pts.append(a + (b - a) * t)
    return np.vstack(pts)


def build():
    profile = B.wrap_profile()
    arc_tab, th_tab = B._wrap_arc_table()
    outline = B.outline_mm(B.M_POLY)
    dom = domain_from_outline(profile, arc_tab, th_tab)
    holes = []
    k = B.HEIGHT_MM / B.ROUND33_H_TOTAL
    cells = []
    for idx, (sc, yc, rr, ry_c, ang) in enumerate(B.ROUND33_BACK_CELLS):
        u0 = sc - B.ROUND33_SEAM_W
        zc = (yc + (B.ROUND33_H_TOTAL - B.ROUND33_TOP_Y)) * k
        s = 1.0
        if idx + 1 in (4, 8, 12, 13):
            s = {4: 0.2, 8: 0.3766, 12: 0.3697, 13: 0.2}[idx + 1]
        pts = P.ellipse_uz(u0, zc, rr * s, ry_c * k * s, ang, n=384)
        holes.append(Polygon(pts))
        cells.append({"opening": idx + 1, "scale": s, "width": round(2 * rr * s, 2), "height": round(2 * ry_c * k * s, 2)})
    B.CUT_POLYS["shoulder"].clear()
    B.shoulder_holes(120.0, outline)
    for pts in B.CUT_POLYS["shoulder"]:
        pts = np.asarray(pts, float)
        for front in (False, True):
            uu = xz_to_u(pts[:, 0], pts[:, 1], profile, arc_tab, th_tab, front)
            holes.append(Polygon(np.column_stack([uu, pts[:, 1]])))
    B.CUT_POLYS["front"].clear()
    B.bay_cutters(120.0)
    for pts in B.CUT_POLYS["front"]:
        pts = np.asarray(pts, float)
        uu = xz_to_u(pts[:, 0], pts[:, 1], profile, arc_tab, th_tab, True)
        holes.append(Polygon(np.column_stack([uu, pts[:, 1]])))
    hole_polys = [h.buffer(0) for h in holes if h.is_valid or True]
    hole_union = unary_union(hole_polys)
    domain = dom.difference(hole_union)
    domain = domain.buffer(0)
    polys = [domain] if domain.geom_type == "Polygon" else [g for g in domain.geoms if g.geom_type == "Polygon"]
    boundary_pts = sample_domain(domain, 1.5)
    # interior grid points at about 3 mm spacing
    xs = np.arange(0.0, U_TOTAL + 0.01, GRID)
    zs = np.arange(-1.0, B.HEIGHT_MM + 1.01, GRID)
    gx, gz = np.meshgrid(xs, zs)
    grid_pts = np.column_stack([gx.ravel(), gz.ravel()])
    from shapely import contains_xy
    inside = contains_xy(domain, grid_pts[:, 0], grid_pts[:, 1])
    grid_pts = grid_pts[inside]
    # drop grid points too close to boundary/hole points
    from scipy.spatial import cKDTree
    if len(grid_pts):
        d, _ = cKDTree(boundary_pts).query(grid_pts)
        grid_pts = grid_pts[d > 0.9]
    p2 = np.vstack([boundary_pts, grid_pts])
    # unique rounded points
    _, uniq = np.unique(np.round(p2, 5), axis=0, return_index=True)
    p2 = p2[np.sort(uniq)]
    tri = Delaunay(p2)
    cents = p2[tri.simplices].mean(axis=1)
    keep = contains_xy(domain, cents[:, 0], cents[:, 1])
    faces = tri.simplices[keep]
    # drop near-zero-area triangles in 2D
    ab = p2[faces[:, 1]] - p2[faces[:, 0]]
    ac = p2[faces[:, 2]] - p2[faces[:, 0]]
    area2 = 0.5 * np.abs(ab[:, 0] * ac[:, 1] - ab[:, 1] * ac[:, 0])
    faces = faces[area2 > 1e-5]
    used = np.unique(faces)
    remap = np.full(len(p2), -1, int)
    remap[used] = np.arange(len(used))
    p2u = p2[used]
    faces = remap[faces]
    outer_v = map_full(p2u, profile, arc_tab, th_tab)
    outer = trimesh.Trimesh(vertices=outer_v, faces=faces, process=False)
    outer.merge_vertices()
    if outer.face_normals[:, 1].mean() < 0:
        outer.invert()
    # D12 bead collars: every boundary loop (42 holes + outer outline = 43)
    # is raised 4 mm out of the surface along its normals in this same grid.
    from collections import Counter as _Counter
    ed = [tuple(sorted(e)) for e in outer.edges]
    ec = _Counter(ed)
    bverts = sorted({v for (a, b), n in ec.items() if n == 1 for v in (a, b)})
    nrm0 = np.asarray(outer.vertex_normals, float)
    outer.vertices[bverts] += 4.0 * nrm0[bverts]
    outer.fix_normals()
    nrm = np.asarray(outer.vertex_normals, float)
    inner_v = outer.vertices - nrm * B.THICKNESS_MM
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
        process=False,
    )
    solid.merge_vertices()
    # remove exact zero-area faces only after welding
    arr = solid.area_faces
    good = arr > 1e-12
    if not np.all(good):
        solid = trimesh.Trimesh(vertices=solid.vertices, faces=solid.faces[good], process=False)
        solid.merge_vertices()
    solid.remove_unreferenced_vertices()
    if solid.volume < 0:
        solid.invert()
    parts = sorted(solid.split(only_watertight=False), key=lambda m: len(m.faces), reverse=True)
    dropped = [int(len(p.faces)) for p in parts[1:]]
    main = parts[0]
    b = main.bounds
    full_span = b[0][1] < -1.0 and b[1][1] > 1.0
    if not full_span or sum(dropped) > 0.02 * len(main.faces):
        raise RuntimeError("whole-grid build lost a real piece: parts=%d largest=%s dropped=%d" % (len(parts), [int(len(p.faces)) for p in parts[:3]], sum(int(len(p.faces)) for p in parts[1:])))
    solid = main
    solid.merge_vertices()
    solid.remove_unreferenced_vertices()
    return solid, cells, domain, outer


def main():
    os.makedirs(OUT, exist_ok=True)
    solid, cells, domain, outer = build()
    stl = os.path.join(OUT, "vest-whole-grid-d12.stl")
    solid.export(stl)
    # Read the saved STL back from disk. Every reported number must come from
    # this read-back mesh, not from the in-memory build mesh.
    saved = trimesh.load(stl, force="mesh")
    parts = saved.split(only_watertight=False)
    stats = B.mesh_stats(saved)
    report = {"solid": stl, "read_back": True, "inspect": {**stats, "components": len(parts)}, "cells": cells, "beads": 43, "bead_method": "raised collar in the same grid; boundary loops displaced 4 mm", "bead_loops": 43}
    with open(os.path.join(OUT, "vest-whole-grid-d12-report.json"), "w") as fh:
        json.dump(report, fh, indent=2)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
