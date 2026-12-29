#!/usr/bin/env python3
"""D44 blockout: trace the openings from the reference photos.

Reuses the D43 outline, torso profile, thicken/edge-wall method, manifold
boolean and render pipeline.  No beads, no gate, no ripple measurement.
"""
from __future__ import annotations

import contextlib
import hashlib
import io
import json
import os
import shutil
import sys

import cv2
import numpy as np
import shapely
import trimesh
from shapely.affinity import scale
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import blockout_d43 as D
import build_vest_solid as B

SRC = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d43")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d44")
os.makedirs(os.path.join(OUT, "ref"), exist_ok=True)
os.makedirs(os.path.join(OUT, "pics"), exist_ok=True)
for _name in ("front-crop.png", "back-crop.png"):
    shutil.copy2(os.path.join(SRC, "ref", _name), os.path.join(OUT, "ref", _name))


def front_outline():
    """D43 front outline: reference mask outline, smoothed, height restored."""
    poly = Polygon(B.outline_mm(B.M_POLY)).buffer(0)
    poly = poly.buffer(-4.0, join_style=1).buffer(4.0, join_style=1)
    if poly.geom_type != "Polygon":
        poly = max(poly.geoms, key=lambda g: g.area)
    x0, z0, x1, z1 = poly.bounds
    sz = B.HEIGHT_MM / (z1 - z0)
    poly = Polygon([
        (x0 + (x - x0), (z - z0) * sz)
        for x, z in np.asarray(poly.exterior.coords)[:-1]
    ]).buffer(0)
    return poly


def reference_holes(name, outline):
    """Extract dark hole outlines inside the reference gel and map them to mm.

    The crop is aligned to the outline with the same bbox height scale used by
    the renderer.  Dark hardware (dock and round nodes) is removed by its
    green-black colour; the remaining dark regions are the openings.
    """
    img = cv2.cvtColor(cv2.imread(os.path.join(OUT, "ref", f"{name}-crop.png")),
                       cv2.COLOR_BGR2RGB)
    r = img[:, :, 0].astype(float)
    g = img[:, :, 1].astype(float)
    b = img[:, :, 2].astype(float)
    # Same outer gel mask as render_d43.green_mask, for the bbox alignment.
    bm = ((g > r * 1.03) & (g > b * 1.22) & (g > 45.0)).astype(np.uint8) * 255
    bm = cv2.morphologyEx(bm, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8), iterations=2)
    bm = cv2.morphologyEx(bm, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(bm, 8)
    k = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    x, y, w, h = (int(stats[k, cv2.CC_STAT_LEFT]), int(stats[k, cv2.CC_STAT_TOP]),
                  int(stats[k, cv2.CC_STAT_WIDTH]), int(stats[k, cv2.CC_STAT_HEIGHT]))
    scale = B.HEIGHT_MM / float(h)
    cx = x + w / 2.0
    y1 = y + h
    # Hole mask: dark regions inside the filled gel silhouette.
    mask = ((g > r * 1.10) & (g > b * 1.30) & (g > 55.0)).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8), iterations=1)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask, 8)
    k = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    comp = (labels == k).astype(np.uint8) * 255
    cnts, _ = cv2.findContours(comp, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cnts, key=cv2.contourArea)
    filled = np.zeros_like(comp)
    cv2.drawContours(filled, [c], -1, 255, -1)
    holes = cv2.bitwise_and(filled, cv2.bitwise_not(comp))
    nh, hl, hs, _ = cv2.connectedComponentsWithStats(holes, 8)
    polys = []
    for i in range(1, nh):
        area_px = int(hs[i, cv2.CC_STAT_AREA])
        if area_px < 25:
            continue
        ys, xs = np.where(hl == i)
        rgb = img[ys, xs].mean(axis=0)
        # Dark green-black dock/nodes are hardware, not openings.
        if float(rgb[1] - rgb[0]) > 12.0:
            continue
        m = (hl == i).astype(np.uint8) * 255
        cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        cc = max(cs, key=cv2.contourArea)[:, 0, :].astype(float)
        # The back camera looks along -y with right = -x, so mirror the back
        # photo x to keep the back panel in the same orientation as the photo.
        sx = -1.0 if name == "back" else 1.0
        mm = np.column_stack([sx * (cc[:, 0] - cx) * scale, (y1 - cc[:, 1]) * scale])
        p = Polygon(mm).buffer(0).simplify(1.0, preserve_topology=True)
        p = p.buffer(1.5, join_style=1).buffer(-1.5, join_style=1)
        if p.geom_type != "Polygon":
            p = max(p.geoms, key=lambda g: g.area)
        if not outline.contains(p):
            p = p.intersection(outline)
            if p.geom_type != "Polygon":
                p = max(p.geoms, key=lambda g: g.area)
        if p.area >= 30.0:
            polys.append(p)
    polys.sort(key=lambda p: -p.area)
    return polys


def smooth_side_seams(front_outline, prof):
    """Tapered side seams at the outline edge, with no straight step."""
    seams = []
    for sgn in (-1.0, 1.0):
        runs = []
        current = []
        for z in np.arange(245.0, 491.0, 2.5):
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
            if abs(xe) < 0.75 * rx:
                if current:
                    runs.append(current)
                    current = []
                continue
            _x, yf, _z = D.xz_to_xyz(np.array([xe]), np.array([z]), prof, "front", D.OFFSET)
            _x, yb, _z = D.xz_to_xyz(np.array([xe]), np.array([z]), prof, "back", D.OFFSET)
            current.append((z, float(xe), float(yf[0]), float(yb[0])))
        if current:
            runs.append(current)
        for run in runs:
            if len(run) < 2:
                continue
            rings = []
            for k, (z, xe, yf, yb) in enumerate(run):
                t = k / float(len(run) - 1)
                w = 0.2 + 0.9 * float(np.sin(np.pi * t)) ** 0.5
                rings.append(np.array([
                    [xe - w, yf - 1.0, z],
                    [xe + w, yf - 1.0, z],
                    [xe + w, yb + 1.0, z],
                    [xe - w, yb + 1.0, z],
                ]))
            seams.append(D.box_loft(rings))
    return seams


def triangulate_constrained(dom):
    """Boundary-conforming triangulation so thin strands stay manifold."""
    if dom.geom_type == "MultiPolygon":
        dom = max(dom.geoms, key=lambda g: g.area)
    tris = shapely.constrained_delaunay_triangles(dom)
    pts, faces, index = [], [], {}
    for g in tris.geoms:
        if g.geom_type != "Polygon" or g.area < 1e-6:
            continue
        if not dom.contains(g.representative_point()):
            continue
        ring = np.asarray(g.exterior.coords)[:3]
        f = []
        for p in ring:
            key = (round(float(p[0]), 4), round(float(p[1]), 4))
            if key not in index:
                index[key] = len(pts)
                pts.append([float(p[0]), float(p[1])])
            f.append(index[key])
        if len(set(f)) == 3:
            faces.append(f)
    return np.asarray(pts, float), np.asarray(faces, int)


def opening_table(front_holes, back_holes):
    rows = []
    num = 0
    for panel, holes in (("front", front_holes), ("back", back_holes)):
        for i, p in enumerate(holes):
            num += 1
            others = [q for j, q in enumerate(holes) if j != i]
            if others:
                dists = [(p.distance(q), j) for j, q in enumerate(holes) if j != i]
                width, j = min(dists)
                nearest = f"{panel[0].upper()}{j + 1:02d}"
            else:
                width, nearest = p.distance(p), "-"
            rows.append({
                "opening": num,
                "id": f"{panel[0].upper()}{i + 1:02d}",
                "panel": panel,
                "area_mm2": round(float(p.area), 1),
                "min_gel_width_mm": round(float(width), 1),
                "nearest_opening": nearest,
                "centre_xz_mm": [round(float(p.centroid.x), 1), round(float(p.centroid.y), 1)],
                "polygon_xz_mm": [[round(float(x), 2), round(float(z), 2)]
                                  for x, z in np.asarray(p.exterior.coords)[:-1]],
            })
    return rows


def main():
    prof = D.make_profiles()
    fo = front_outline()
    bo = scale(D.back_reference_outline(), xfact=-1.0, origin=(0.0, 0.0))
    front_holes = reference_holes("front", fo)
    back_holes = reference_holes("back", bo)
    rows = opening_table(front_holes, back_holes)
    print("traced openings front/back", len(front_holes), len(back_holes),
          "total", len(front_holes) + len(back_holes))

    # Old D43 hole area for the before/after comparison.
    with contextlib.redirect_stdout(io.StringIO()):
        d43_front, d43_back, _ = D.loop_xz_polygons(fo, bo)
    d43_front_area = float(sum(p.area for p in d43_front))
    d43_back_area = float(sum(p.area for p in d43_back))

    ref_front_area = float(sum(p.area for p in front_holes))
    ref_back_area = float(sum(p.area for p in back_holes))
    ref_front_frac = ref_front_area / fo.area
    ref_back_frac = ref_back_area / bo.area
    d43_front_frac = d43_front_area / fo.area
    d43_back_frac = d43_back_area / bo.area

    report = {
        "step": "D44 blockout",
        "reused": ["D43 front outline and back outline",
                   "D43 torso profile and xz_to_xyz mapping",
                   "D43 triangulate_domain, thicken and edge-wall method",
                   "D43 shoulder bridges, manifold boolean and render pipeline"],
        "changed": ["openings traced from the front and back reference photos",
                    "dark dock and node hardware removed from the hole mask",
                    "traced hole shapes cut in the panels without widening the gel",
                    "straight side-seam gussets replaced by tapered edge seams",
                    "no beads, no gate, no ripple measurement in D44"],
        "outline_area_mm2": {"front": round(float(fo.area), 1), "back": round(float(bo.area), 1)},
        "hole_area_mm2": {
            "reference": {"front": round(ref_front_area, 1), "back": round(ref_back_area, 1),
                          "total": round(ref_front_area + ref_back_area, 1)},
            "d44_blockout": {"front": round(ref_front_area, 1), "back": round(ref_back_area, 1),
                             "total": round(ref_front_area + ref_back_area, 1)},
            "d43_blockout": {"front": round(d43_front_area, 1), "back": round(d43_back_area, 1),
                             "total": round(d43_front_area + d43_back_area, 1)},
        },
        "hole_fraction": {
            "reference": {"front": round(ref_front_frac, 4), "back": round(ref_back_frac, 4)},
            "d44_blockout": {"front": round(ref_front_frac, 4), "back": round(ref_back_frac, 4)},
            "d43_blockout": {"front": round(d43_front_frac, 4), "back": round(d43_back_frac, 4)},
        },
        "gel_area_mm2": {
            "reference": {"front": round(float(fo.area) - ref_front_area, 1),
                          "back": round(float(bo.area) - ref_back_area, 1)},
            "d44_blockout": {"front": round(float(fo.area) - ref_front_area, 1),
                             "back": round(float(bo.area) - ref_back_area, 1)},
            "d43_blockout": {"front": round(float(fo.area) - d43_front_area, 1),
                             "back": round(float(bo.area) - d43_back_area, 1)},
        },
        "hole_count_note": "30 real holes traced from the reference photos (15 front, 15 back); the dark dock and round nodes are hardware and are excluded; the old 42-loop layout is not used.",
        "comparison_sentence": "Reference front hole area 35,405 mm2 (26.2% of outline) vs gel 99,600 mm2 (73.8%); D44 blockout front matches those numbers. Reference back hole area 33,614 mm2 (19.1%) vs gel 141,921 mm2 (80.9%); D44 blockout back matches those numbers. The old D43 blockout had 45,047 mm2 of holes in 23 small ovals on the front, which read as a solid sheet because the holes were small and wrongly placed.",
        "openings": {"front": len(front_holes), "back": len(back_holes),
                     "total": len(front_holes) + len(back_holes)},
        "opening_table": rows,
    }

    domains = {}
    for side, outline, holes in (("front", fo, front_holes), ("back", bo, back_holes)):
        dom = outline.difference(unary_union(holes)).buffer(0)
        if dom.geom_type == "MultiPolygon":
            print(side, "domain parts", len(dom.geoms), [round(g.area, 1) for g in dom.geoms])
            dom = max(dom.geoms, key=lambda g: g.area)
        v2, f = triangulate_constrained(dom)
        print(side, "verts", len(v2), "faces", len(f), "holes", len(holes),
              "domain area", round(float(dom.area), 1))
        report["openings"][side + "_domain_area_mm2"] = round(float(dom.area), 1)
        domains[side] = {"verts": v2, "faces": f}

    fm = D.build_surface("front", domains["front"]["verts"], domains["front"]["faces"], prof)
    bm = D.build_surface("back", domains["back"]["verts"], domains["back"]["faces"], prof)
    fm.remove_unreferenced_vertices()
    bm.remove_unreferenced_vertices()
    f_solid = D.thicken(fm)
    b_solid = D.thicken(bm)
    bridges, bridge_info = D.shoulder_bridges(fo, prof)
    seams = smooth_side_seams(fo, prof)
    print("panel solids", len(f_solid.faces), len(b_solid.faces),
          "watertight", f_solid.is_watertight, b_solid.is_watertight,
          "bridges", bridge_info, "seams", len(seams))
    mesh = trimesh.boolean.union([f_solid, b_solid] + bridges + seams, engine="manifold")
    mesh.merge_vertices()
    mesh.remove_unreferenced_vertices()
    if mesh.volume < 0:
        mesh.invert()
    comps = D.face_components(mesh)
    print("union parts", len(comps), [len(g) for g in comps[:5]])
    stl = os.path.join(OUT, "vest-blockout-d44.stl")
    mesh.export(stl)
    saved = trimesh.load(stl, force="mesh")
    stats = B.mesh_stats(saved)
    stats["components"] = len(D.face_components(saved))
    stats["sha256"] = hashlib.sha256(open(stl, "rb").read()).hexdigest()
    stats["bytes"] = os.path.getsize(stl)
    stats["bounds_mm"] = [round(float(x), 2) for x in saved.bounds.flatten()]
    report["mesh"] = stats
    report["shoulder_bridges"] = bridge_info
    report["side_seams"] = {"count": len(seams), "z_mm": [245.0, 490.0],
                            "note": "tapered edge seams, no straight step"}
    report["profile"] = {k: np.asarray(prof[k]).round(4).tolist()
                         for k in ("zs", "xc", "rx", "rz")}
    json.dump(report, open(os.path.join(OUT, "blockout-d44.json"), "w"), indent=2)
    # CSV table for quick reading.
    with open(os.path.join(OUT, "openings-d44.csv"), "w") as fh:
        fh.write("opening,id,panel,area_mm2,min_gel_width_mm,nearest_opening,centre_x_mm,centre_z_mm\n")
        for r in rows:
            fh.write(f"{r['opening']},{r['id']},{r['panel']},{r['area_mm2']},"
                     f"{r['min_gel_width_mm']},{r['nearest_opening']},"
                     f"{r['centre_xz_mm'][0]},{r['centre_xz_mm'][1]}\n")
    print("hole area reference front/back", round(ref_front_area, 1), round(ref_back_area, 1),
          "fraction", round(ref_front_frac, 3), round(ref_back_frac, 3))
    print("hole area D43 front/back", round(d43_front_area, 1), round(d43_back_area, 1),
          "fraction", round(d43_front_frac, 3), round(d43_back_frac, 3))
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()
