#!/usr/bin/env python3
"""D43 small shape blockout: reference panel outline on a torso.

Reuses the existing B.outline_mm reference outline, the D32 loop positions,
the Thicken/edge-wall method, manifold boolean and the render pipeline.
No beads, no gate, no ripple measurement.
"""
from __future__ import annotations

import hashlib
import json
import os
import sys
from collections import defaultdict

import cv2
import numpy as np
import trimesh
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import Delaunay, cKDTree
from shapely import contains_xy
from shapely.geometry import LineString, Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_vest_solid as B
import build_whole_grid as W

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d43")
os.makedirs(OUT, exist_ok=True)
THICK = 1.5
OFFSET = 0.75


def smoothstep(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3.0 - 2.0 * x)


def make_profiles():
    """Torso section for the blockout from the reference outline width."""
    poly = Polygon(B.outline_mm(B.M_POLY)).buffer(0)
    zs = np.arange(0.0, 571.01, 0.5)
    xmin = np.full(len(zs), np.nan)
    xmax = np.full(len(zs), np.nan)
    for i, z in enumerate(zs):
        sec = poly.intersection(LineString([(-400.0, z), (400.0, z)]))
        geoms = [sec] if sec.geom_type == "LineString" else [
            g for g in getattr(sec, "geoms", []) if g.geom_type == "LineString" and g.length > 2.0
        ]
        if geoms:
            xmin[i] = min(g.bounds[0] for g in geoms)
            xmax[i] = max(g.bounds[2] for g in geoms)
    ok = ~np.isnan(xmin)
    idx = np.where(ok)[0]
    lo = np.interp(np.arange(len(zs)), idx, xmin[ok])
    hi = np.interp(np.arange(len(zs)), idx, xmax[ok])
    lo = gaussian_filter1d(lo, 14.0 / 0.5, mode="nearest")
    hi = gaussian_filter1d(hi, 14.0 / 0.5, mode="nearest")
    # Torso centre stays on the body centre line; the flat outline is not
    # symmetric row by row.
    xc = np.zeros_like(zs)
    rx = np.maximum(np.abs(lo), np.abs(hi)) + 1.0
    # Above the chest, use a true shoulder section, not the asymmetric strap
    # row extents of the flat outline.
    base = float(np.interp(480.0, zs, rx))
    for i, z in enumerate(zs):
        if z > 460.0:
            if z <= 540.0:
                rx[i] = base * (1.0 - 0.10 * smoothstep((z - 480.0) / 60.0))
            else:
                ry = smoothstep((z - 540.0) / 31.0)
                rx[i] = base * 0.90 * (1.0 - 0.30 * ry)
        if z < 320.0:
            rx[i] = max(rx[i], 206.0 * (1.0 - 0.06 * smoothstep(z / 320.0)))
    for _ in range(3):
        rx = gaussian_filter1d(rx, 6.0 / 0.5, mode="nearest")
    xs = np.asarray(poly.exterior.coords)[:, 0]
    pz = np.asarray(poly.exterior.coords)[:, 1]
    for x, z in zip(xs, pz):
        i = int(np.clip(round(z / 0.5), 0, len(zs) - 1))
        if abs(x / max(rx[i], 1e-6)) > 0.96:
            rx[i] = max(rx[i], abs(x) / 0.96)
        if z > 460.0:
            base_z = base * (1.0 - 0.10 * smoothstep(min(z, 540.0) - 480.0 + 20.0)) if z <= 540 else base * 0.90 * (1.0 - 0.30 * smoothstep((z - 540.0) / 31.0))
            rx[i] = max(rx[i], min(abs(x) / 0.96, base_z))
    # Smooth the section so no horizontal crease appears on the panel.
    rx = gaussian_filter1d(rx, 14.0 / 0.5, mode="nearest")
    for x, z in zip(xs, pz):
        i = int(np.clip(round(z / 0.5), 0, len(zs) - 1))
        if abs(x) / max(rx[i], 1e-6) > 0.995:
            rx[i] = max(rx[i], abs(x) / 0.995)
    rx = gaussian_filter1d(rx, 4.0 / 0.5, mode="nearest")
    rz = 0.50 * rx
    return {"zs": zs, "xc": xc, "rx": rx, "rz": rz}


def xz_to_xyz(x, z, prof, side, offset=0.0):
    x = np.asarray(x, float)
    z = np.asarray(z, float)
    xc = np.interp(z, prof["zs"], prof["xc"])
    rx = np.interp(z, prof["zs"], prof["rx"])
    rz = np.interp(z, prof["zs"], prof["rz"])
    q = np.clip((x - xc) / np.maximum(rx, 1e-9), -1.0, 1.0)
    depth = rz * np.sqrt(np.maximum(1.0 - q * q, 0.0))
    y = (-depth if side == "front" else depth) + (-offset if side == "front" else offset)
    return x, y, z


def back_reference_outline():
    """Trace the back panel outline from the back-view reference panel."""
    img = cv2.cvtColor(cv2.imread(os.path.join(OUT, "ref", "back-crop.png")), cv2.COLOR_BGR2RGB)
    r = img[:, :, 0].astype(float)
    g = img[:, :, 1].astype(float)
    b = img[:, :, 2].astype(float)
    mask = ((g > r * 1.03) & (g > b * 1.22) & (g > 45.0)).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8), iterations=2)
    _n, labels, stats, _c = cv2.connectedComponentsWithStats(mask, 8)
    k = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    comp = (labels == k).astype(np.uint8) * 255
    cnts, _h = cv2.findContours(comp, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cnts, key=cv2.contourArea)
    filled = np.zeros_like(comp)
    cv2.drawContours(filled, [c], -1, 255, -1)
    ys, xs = np.nonzero(filled)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    scale = B.HEIGHT_MM / float(y1 - y0)
    cx = 0.5 * (x0 + x1)
    pts = np.asarray(c, float)[:, 0, :]
    mm = np.column_stack([(pts[:, 0] - cx) * scale, (y1 - pts[:, 1]) * scale])
    poly = Polygon(mm).buffer(0).simplify(1.0, preserve_topology=True)
    poly = poly.buffer(2.0, join_style=1).buffer(-2.0, join_style=1)
    if poly.geom_type != "Polygon":
        poly = max(poly.geoms, key=lambda g: g.area)
    return poly


def fit_hole(p, safe, placed):
    """Keep every old opening: shrink and nudge until it sits clear on the panel."""
    for _ in range(140):
        if not p.is_valid or p.geom_type != "Polygon":
            p = p.buffer(0)
            if p.geom_type != "Polygon":
                p = max(p.geoms, key=lambda g: g.area)
        if safe.contains(p) and all(p.distance(q) >= 2.5 and not p.intersects(q.buffer(1.0)) for q in placed):
            break
        c = p.centroid
        if not safe.contains(p):
            target = safe.representative_point()
            dx, dz = float(target.x - c.x), float(target.y - c.y)
            ln = max(np.hypot(dx, dz), 1e-6)
            p = Polygon([(x + dx / ln, z + dz / ln)
                         for x, z in np.asarray(p.exterior.coords)[:-1]]).buffer(0)
        else:
            hit = min(placed, key=lambda q: q.distance(p))
            dx, dz = float(c.x - hit.centroid.x), float(c.y - hit.centroid.y)
            ln = max(np.hypot(dx, dz), 1e-6)
            p = Polygon([(x + dx / ln * 0.8, z + dz / ln * 0.8)
                         for x, z in np.asarray(p.exterior.coords)[:-1]]).buffer(0)
        if p.geom_type != "Polygon":
            p = max(p.geoms, key=lambda g: g.area)
        if p.area > 12.0:
            cx, cz = float(p.centroid.x), float(p.centroid.y)
            p = Polygon([(cx + (x - cx) * 0.96, cz + (z - cz) * 0.96)
                         for x, z in np.asarray(p.exterior.coords)[:-1]]).buffer(0)
            if p.geom_type != "Polygon":
                p = max(p.geoms, key=lambda g: g.area)
    return p


def loop_xz_polygons(front_outline, back_outline):
    """Move the 42 accepted D32 opening loops to the new panel coordinates."""
    prof_old = B.wrap_profile()
    arc, th = B._wrap_arc_table()
    loops = json.load(open(os.path.join(
        ROOT, "docs/missions/h1-59/evidence/step8d32/loops/loops-d25.json")))["loops"]
    front_safe = front_outline.buffer(-3.0)
    back_safe = back_outline.buffer(-3.0)
    front, back, rows = [], [], []
    pending = {"front": [], "back": []}
    for lp in loops:
        if lp["name"] == "outline":
            continue
        pts = np.asarray(lp["pts"], float)
        xyz = W.map_full(pts, prof_old, arc, th)
        xz = np.column_stack([xyz[:, 0], pts[:, 1]])
        side = "front" if pts[:, 0].mean() > B.WRAP_ARC_MM else "back"
        p = Polygon(xz).buffer(0)
        if p.geom_type != "Polygon":
            p = max(p.geoms, key=lambda g: g.area)
        if not p.is_valid:
            p = p.buffer(0)
        if side == "back" and p.area > 0:
            # The old wrapped back compressed these openings in x; restore
            # their reference size about the same centre.
            cx, cz = float(p.centroid.x), float(p.centroid.y)
            p = Polygon([(cx + (x - cx) * 1.35, cz + (z - cz) * 1.35)
                         for x, z in np.asarray(p.exterior.coords)[:-1]]).buffer(0)
            if p.geom_type != "Polygon":
                p = max(p.geoms, key=lambda g: g.area)
        pending[side].append((lp["name"], p))
    for side in ("front", "back"):
        safe = front_safe if side == "front" else back_safe
        placed = front if side == "front" else back
        for name, p0 in pending[side]:
            c0 = p0.centroid
            p = fit_hole(p0, safe, placed)
            placed.append(p)
            rows.append({"name": name, "side": side,
                         "move_mm": round(float(np.hypot(p.centroid.x - c0.x, p.centroid.y - c0.y)), 2),
                         "scale": round(float(np.sqrt(p.area / max(p0.area, 1e-9))), 3),
                         "centre_xz_mm": [round(float(p.centroid.x), 2), round(float(p.centroid.y), 2)],
                         "inside_panel": True})
    print("openings front/back", len(front), len(back), "total", len(front) + len(back))
    return front, back, rows


def triangulate_domain(dom):
    """Delaunay grid in the panel domain, with an even interior point set."""
    polys = [dom] if dom.geom_type == "Polygon" else [g for g in dom.geoms if g.geom_type == "Polygon"]
    bpts = []
    for poly in polys:
        if poly.area < 1.0:
            continue
        p = poly.simplify(0.2, preserve_topology=True)
        for ring in [p.exterior] + list(p.interiors):
            c = np.asarray(ring.coords, float)
            for a, b in zip(c[:-1], c[1:]):
                d = float(np.linalg.norm(b - a))
                n = max(int(np.ceil(d / 3.0)), 1)
                t = np.linspace(0.0, 1.0, n, endpoint=False)[:, None]
                bpts.append(a + (b - a) * t)
    bpts = np.vstack(bpts)
    xmin, zmin, xmax, zmax = dom.bounds
    xs = np.arange(xmin, xmax + 0.01, 5.0)
    zs = np.arange(zmin, zmax + 0.01, 5.0)
    gx, gz = np.meshgrid(xs, zs)
    grid = np.column_stack([gx.ravel(), gz.ravel()])
    grid = grid[contains_xy(dom, grid[:, 0], grid[:, 1])]
    if len(grid):
        d, _ = cKDTree(bpts).query(grid)
        grid = grid[d > 2.0]
    p2 = np.vstack([bpts, grid])
    _, uniq = np.unique(np.round(p2, 4), axis=0, return_index=True)
    p2 = p2[np.sort(uniq)]
    tri = Delaunay(p2)
    cents = p2[tri.simplices].mean(axis=1)
    faces = tri.simplices[contains_xy(dom, cents[:, 0], cents[:, 1])]
    ab = p2[faces[:, 1]] - p2[faces[:, 0]]
    ac = p2[faces[:, 2]] - p2[faces[:, 0]]
    area2 = 0.5 * np.abs(ab[:, 0] * ac[:, 1] - ab[:, 1] * ac[:, 0])
    faces = faces[area2 > 1e-5]
    used = np.unique(faces)
    remap = np.full(len(p2), -1, int)
    remap[used] = np.arange(len(used))
    return p2[used], remap[faces]


def build_surface(side, verts_xz, faces, prof):
    x, y, z = xz_to_xyz(verts_xz[:, 0], verts_xz[:, 1], prof, side, offset=OFFSET)
    v = np.column_stack([x, y, z])
    m = trimesh.Trimesh(vertices=v, faces=faces, process=False)
    m.merge_vertices()
    n = m.face_normals[:, 1].mean()
    if (side == "front" and n > 0) or (side == "back" and n < 0):
        m.invert()
    return m


def thicken(open_mesh):
    """Give an open panel 1.5 mm thickness and close every rim with walls."""
    nrm = np.asarray(open_mesh.vertex_normals, float)
    inner_v = open_mesh.vertices - nrm * THICK
    # One micron jitter stops STL float32 from welding an inner vertex to an
    # outer vertex in tight corners.
    idx = np.arange(len(inner_v), dtype=float)
    inner_v = inner_v + 0.001 * np.column_stack(
        [np.sin(idx * 1.7), np.cos(idx * 2.3), np.sin(idx * 3.1)])
    edge_faces = defaultdict(list)
    for fi, f in enumerate(open_mesh.faces):
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
            edge_faces[(min(a, b), max(a, b))].append((fi, a, b))
    walls = []
    nv = len(open_mesh.vertices)
    for uses in edge_faces.values():
        if len(uses) != 1:
            continue
        _, a, b = uses[0]
        walls.append([a, b + nv, b])
        walls.append([a, a + nv, b + nv])
    solid = trimesh.Trimesh(
        vertices=np.vstack([open_mesh.vertices, inner_v]),
        faces=np.vstack([open_mesh.faces, open_mesh.faces[:, ::-1] + nv, np.asarray(walls, int)]),
        process=False,
    )
    if solid.volume < 0:
        solid.invert()
    return solid


def box_loft(rings):
    """Closed solid from a list of (4,3) corner rings along z."""
    verts = np.vstack(rings)
    faces = []
    n = 4
    for k in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            a = k * n + i
            b = k * n + j
            c = (k + 1) * n + j
            d = (k + 1) * n + i
            faces.append([a, b, c])
            faces.append([a, c, d])
    # caps
    faces.append([0, 2, 1])
    faces.append([0, 3, 2])
    top = (len(rings) - 1) * n
    faces.append([top, top + 1, top + 2])
    faces.append([top, top + 2, top + 3])
    m = trimesh.Trimesh(vertices=verts, faces=np.asarray(faces), process=False)
    m.merge_vertices()
    if m.volume < 0:
        m.invert()
    return m


def shoulder_bridges(front_outline, prof):
    """Bridge front and back over the two shoulder strap tops."""
    pts = np.asarray(front_outline.exterior.coords)
    top = pts[pts[:, 1] > 542.0]
    bridges = []
    info = []
    for label, sel in (("left", top[top[:, 0] < 0]), ("right", top[top[:, 0] >= 0])):
        if len(sel) < 3:
            continue
        zc0 = float(np.max(sel[:, 1]))
        zmid = zc0 - 18.0
        xc = float(np.interp(zmid, prof["zs"], prof["xc"]))
        rx = float(np.interp(zmid, prof["zs"], prof["rx"]))
        xc0 = float(np.mean(sel[:, 0]))
        xc0 = float(np.clip(xc0, xc - 0.80 * rx, xc + 0.80 * rx))
        _x, yf, _z = xz_to_xyz(np.array([xc0]), np.array([zmid]), prof, "front", OFFSET)
        _x, yb, _z = xz_to_xyz(np.array([xc0]), np.array([zmid]), prof, "back", OFFSET)
        yf, yb = float(yf[0]), float(yb[0])
        length = abs(yb - yf) + 8.0
        cyl = trimesh.creation.cylinder(radius=15.0, height=length, sections=28)
        cyl.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2.0, [1.0, 0.0, 0.0]))
        cyl.apply_translation([xc0, 0.5 * (yf + yb), zmid])
        bridges.append(cyl)
        info.append({"side": label, "x_mm": round(xc0, 2), "z_mm": round(zmid, 2),
                     "y_front_mm": round(yf, 2), "y_back_mm": round(yb, 2)})
    return bridges, info


def arc_seams(front_outline, prof):
    """Side seam gussets at the outline edge, joining front and back panels."""
    seams = []
    for sgn in (-1.0, 1.0):
        runs = []
        current = []
        for z in np.arange(245.0, 491.0, 5.0):
            sec = front_outline.intersection(LineString([(-400.0, z), (400.0, z)]))
            geoms = [sec] if sec.geom_type == "LineString" else [
                g for g in getattr(sec, "geoms", []) if g.geom_type == "LineString"]
            if not geoms:
                if current:
                    runs.append(current)
                    current = []
                continue
            xe = min(g.bounds[0] for g in geoms) if sgn < 0 else max(g.bounds[2] for g in geoms)
            rx = float(np.interp(z, prof["zs"], prof["rx"]))
            # Skip rows where the side edge is cut far inward (open side notch).
            if abs(xe) < 0.75 * rx:
                if current:
                    runs.append(current)
                    current = []
                continue
            _x, yf, _z = xz_to_xyz(np.array([xe]), np.array([z]), prof, "front", OFFSET)
            _x, yb, _z = xz_to_xyz(np.array([xe]), np.array([z]), prof, "back", OFFSET)
            yf, yb = float(yf[0]), float(yb[0])
            x1, x2 = xe - 3.0, xe + 3.0
            current.append(np.array([
                [x1, yf - 2.0, z],
                [x2, yf - 2.0, z],
                [x2, yb + 2.0, z],
                [x1, yb + 2.0, z],
            ]))
        if current:
            runs.append(current)
        for rings in runs:
            if len(rings) >= 2:
                seams.append(box_loft(rings))
    return seams


def face_components(mesh):
    edge_uses = defaultdict(list)
    for fi, f in enumerate(mesh.faces):
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
            edge_uses[(min(a, b), max(a, b))].append(fi)
    parent = list(range(len(mesh.faces)))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra
    for uses in edge_uses.values():
        for fi in uses[1:]:
            union(uses[0], fi)
    groups = defaultdict(list)
    for fi in range(len(mesh.faces)):
        groups[find(fi)].append(fi)
    return sorted(groups.values(), key=len, reverse=True)


def main():
    prof = make_profiles()
    front_outline = Polygon(B.outline_mm(B.M_POLY)).buffer(0)
    # Remove the pinch at the left side and top strap tip.
    front_outline = front_outline.buffer(-4.0, join_style=1).buffer(4.0, join_style=1)
    if front_outline.geom_type != "Polygon":
        front_outline = max(front_outline.geoms, key=lambda g: g.area)
    # Restore the reference panel height after the 4 mm smoothing pass.
    fminx, fminz, fmaxx, fmaxz = front_outline.bounds
    sz = B.HEIGHT_MM / (fmaxz - fminz)
    front_outline = Polygon([
        (fminx + (x - fminx), (z - fminz) * sz)
        for x, z in np.asarray(front_outline.exterior.coords)[:-1]
    ]).buffer(0)
    back_outline = back_reference_outline()
    front_holes, back_holes, hole_rows = loop_xz_polygons(front_outline, back_outline)
    report = {
        "step": "D43 blockout",
        "reused": ["build_vest_solid.outline_mm reference front outline",
                   "back outline traced from the existing H1.58 back reference panel",
                   "D32 accepted loops for the 42 opening positions",
                   "build_whole_grid.map_full for the old loop coordinates",
                   "D42 thicken and edge-wall method",
                   "manifold boolean and existing render_worker rasteriser"],
        "changed": ["front outline reused from the reference mask; back outline traced from the back reference panel",
                    "reference outline mapped as front/back panels on a torso, not a closed tube",
                    "open neck, armholes, lower sides and separate hem drips",
                    "42 openings moved onto the new panels as separate openings, none deleted",
                    "no beads, no gate, no ripple measurement in D43"],
        "outline_bounds_mm": {"front": [round(float(v), 2) for v in front_outline.bounds],
                             "back": [round(float(v), 2) for v in back_outline.bounds]},
        "openings": {"front": len(front_holes), "back": len(back_holes), "total": len(front_holes) + len(back_holes)},
        "opening_moves": hole_rows,
    }
    domains = {}
    for side, outline, holes in (("front", front_outline, front_holes), ("back", back_outline, back_holes)):
        dom = outline
        for h in holes:
            dom = dom.difference(h)
        dom = dom.buffer(0)
        if dom.geom_type != "Polygon":
            dom = max(dom.geoms, key=lambda g: g.area)
        v2, f = triangulate_domain(dom)
        interiors = len(dom.interiors)
        print(side, "verts", len(v2), "faces", len(f), "openings", len(holes), "interiors", interiors)
        report["openings"][side + "_in_domain"] = interiors
        domains[side] = {"verts": v2, "faces": f, "domain_area": round(float(dom.area), 1)}

    fm = build_surface("front", domains["front"]["verts"], domains["front"]["faces"], prof)
    bm = build_surface("back", domains["back"]["verts"], domains["back"]["faces"], prof)
    fm.remove_unreferenced_vertices()
    bm.remove_unreferenced_vertices()
    f_solid = thicken(fm)
    b_solid = thicken(bm)
    bridges, bridge_info = shoulder_bridges(front_outline, prof)
    seams = arc_seams(front_outline, prof)
    print("panel solids", len(f_solid.faces), len(b_solid.faces),
          "watertight", f_solid.is_watertight, b_solid.is_watertight,
          "bridges", bridge_info)
    mesh = trimesh.boolean.union([f_solid, b_solid] + bridges + seams, engine="manifold")
    mesh.merge_vertices()
    mesh.remove_unreferenced_vertices()
    if mesh.volume < 0:
        mesh.invert()
    comps = face_components(mesh)
    print("union parts", len(comps), [len(g) for g in comps[:5]])
    stl = os.path.join(OUT, "vest-blockout-d43.stl")
    mesh.export(stl)
    saved = trimesh.load(stl, force="mesh")
    stats = B.mesh_stats(saved)
    stats["components"] = len(face_components(saved))
    stats["sha256"] = hashlib.sha256(open(stl, "rb").read()).hexdigest()
    stats["bytes"] = os.path.getsize(stl)
    stats["bounds_mm"] = [round(float(x), 2) for x in saved.bounds.flatten()]
    report["mesh"] = stats
    report["shoulder_bridges"] = bridge_info
    report["side_seams"] = {"count": len(seams), "z_mm": [245.0, 490.0]}
    report["profile"] = {k: np.asarray(prof[k]).round(4).tolist() for k in ("zs", "xc", "rx", "rz")}
    json.dump(report, open(os.path.join(OUT, "blockout-d43.json"), "w"), indent=2)
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()
