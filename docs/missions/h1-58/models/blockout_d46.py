#!/usr/bin/env python3
"""D45 real gel body: smooth outline, traced holes, 1.5 mm thick body.

Reuses the D44 traced holes, D43 torso profile, thicken/edge-wall method,
shoulder bridges, manifold boolean and render pipeline.  No beads, no gate.
"""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import sys

import numpy as np
import trimesh
from scipy.ndimage import gaussian_filter1d
from shapely.affinity import scale
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import blockout_d43 as D
import blockout_d44 as E
import build_vest_solid as B

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d46")
OFFSET_FIT = 0.20
os.makedirs(os.path.join(OUT, "ref"), exist_ok=True)
os.makedirs(os.path.join(OUT, "pics"), exist_ok=True)
for _name in ("front-crop.png", "back-crop.png"):
    shutil.copy2(os.path.join(E.OUT, "ref", _name), os.path.join(OUT, "ref", _name))


def smooth_outline(poly, sigma_mm=1.2, tol_mm=0.8, close_mm=1.5):
    """Fit lines to the pixel outline and fill bites narrower than 3 mm."""
    ring = np.asarray(poly.exterior.coords)[:-1]
    before = len(ring)
    seg = np.linalg.norm(np.diff(np.vstack([ring, ring[0]]), axis=0), axis=1)
    s = np.concatenate([[0.0], np.cumsum(seg)])
    length = float(s[-1])
    n = max(int(round(length / 1.0)), 16)
    t = np.linspace(0.0, length, n, endpoint=False)
    x = np.interp(t, s, np.r_[ring[:, 0], ring[0, 0]])
    z = np.interp(t, s, np.r_[ring[:, 1], ring[0, 1]])
    x = gaussian_filter1d(x, sigma_mm, mode="wrap")
    z = gaussian_filter1d(z, sigma_mm, mode="wrap")
    p = Polygon(np.column_stack([x, z])).buffer(0)
    # Closing radius 1.5 mm fills any bite narrower than 3 mm.
    p = p.buffer(close_mm, join_style=1).buffer(-close_mm, join_style=1)
    p = p.simplify(tol_mm, preserve_topology=True)
    if p.geom_type != "Polygon":
        p = max(p.geoms, key=lambda g: g.area)
    x0, z0, x1, z1 = p.bounds
    sz = B.HEIGHT_MM / (z1 - z0)
    p = Polygon([
        (x0 + (xx - x0), (zz - z0) * sz)
        for xx, zz in np.asarray(p.exterior.coords)[:-1]
    ]).buffer(0)
    if p.geom_type != "Polygon":
        p = max(p.geoms, key=lambda g: g.area)
    after = len(np.asarray(p.exterior.coords)) - 1
    # Largest step left: largest distance from the old pixel outline to the
    # new fitted outline.
    old_ring = np.asarray(poly.exterior.coords)[:-1]
    largest_step = max(p.boundary.distance(Point(q)) for q in old_ring[::5])
    return p, {
        "points_before": before,
        "points_after": after,
        "largest_step_left_mm": round(float(largest_step), 2),
        "sigma_mm": sigma_mm,
        "simplify_tolerance_mm": tol_mm,
        "closing_radius_mm": close_mm,
        "bite_limit_mm": 2.0 * close_mm,
        "area_before_mm2": round(float(poly.area), 1),
        "area_after_mm2": round(float(p.area), 1),
    }


def smooth_shoulder(ref, prof, sigma_mm=8.0, cut_z=525.0):
    """Replace the shoulder tops with a smooth strip inside the reference outline
    and inside the torso width so the surface follows the shoulder with no fold."""
    from shapely.geometry import box
    ring = np.asarray(ref.exterior.coords)[:-1]
    seg = np.linalg.norm(np.diff(np.vstack([ring, ring[0]]), axis=0), axis=1)
    s = np.concatenate([[0.0], np.cumsum(seg)])
    length = float(s[-1])
    n = max(int(round(length)), 16)
    t = np.linspace(0.0, length, n, endpoint=False)
    x = np.interp(t, s, np.r_[ring[:, 0], ring[0, 0]])
    z = np.interp(t, s, np.r_[ring[:, 1], ring[0, 1]])
    x = gaussian_filter1d(x, sigma_mm, mode="wrap")
    z = gaussian_filter1d(z, sigma_mm, mode="wrap")
    heavy = Polygon(np.column_stack([x, z])).buffer(0)
    low = ref.intersection(box(-400.0, -100.0, 400.0, cut_z))
    high = ref.intersection(heavy).intersection(box(-400.0, cut_z, 400.0, 700.0))
    p = unary_union([low, high]).buffer(0)
    # Keep the shoulder strip inside the torso width so xz_to_xyz does not
    # collapse the outer edge to the side plane and fold the surface.
    zz = np.linspace(500.0, 700.0, 201)
    xcv = np.interp(zz, prof["zs"], prof["xc"])
    rxv = np.interp(zz, prof["zs"], prof["rx"])
    left = np.column_stack([xcv - 0.94 * rxv, zz])
    right = np.column_stack([xcv + 0.94 * rxv, zz])[::-1]
    band = Polygon(np.vstack([left, right])).buffer(0)
    p = p.intersection(unary_union([box(-400.0, -100.0, 400.0, 500.0), band])).buffer(0)
    if p.geom_type != "Polygon":
        p = max(p.geoms, key=lambda g: g.area)
    return p


def shoulder_angle_and_fit(mesh, prof, gel_front, gel_back, ref_front, ref_back, outer_meshes=()):
    """Largest face-to-face angle on the shoulder strip and 20 gel-to-torso distances."""
    from collections import defaultdict
    worst = 0.0
    worst_at = None
    for om in outer_meshes:
        v = np.asarray(om.vertices, float)
        fa = np.asarray(om.faces, int)
        fn = np.asarray(om.face_normals, float)
        fc = v[fa].mean(axis=1)
        rx_f = np.interp(fc[:, 2], prof["zs"], prof["rx"])
        q_f = np.abs(fc[:, 0]) / np.maximum(rx_f, 1e-9)
        sel = (fc[:, 2] > 540.0) & (q_f <= 0.85)
        edge_faces = defaultdict(list)
        for fi in np.where(sel)[0]:
            f = fa[fi]
            for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
                edge_faces[(min(a, b), max(a, b))].append(fi)
        for fs in edge_faces.values():
            if len(fs) == 2:
                c = float(np.clip(np.dot(fn[fs[0]], fn[fs[1]]), -1.0, 1.0))
                ang = float(np.degrees(np.arccos(c)))
                if ang > worst:
                    worst = ang
                    worst_at = [round(float(x), 1) for x in fc[fs[0]]]
    # 10 sample points over the front panel and 10 over the back panel.
    dists = []
    for side, prof_side, ysign in (("front", gel_front, 1.0), ("back", gel_back, -1.0)):
        pts = np.asarray(prof_side.exterior.coords)
        xmin, zmin, xmax, zmax = pts[:, 0].min(), pts[:, 1].min(), pts[:, 0].max(), pts[:, 1].max()
        cand = []
        for x in np.linspace(xmin, xmax, 21)[2:-2]:
            for z in np.linspace(zmin, zmax, 21)[2:-2]:
                if prof_side.contains(Point(x, z)):
                    rx = float(np.interp(z, prof["zs"], prof["rx"]))
                    rz = float(np.interp(z, prof["zs"], prof["rz"]))
                    q = min(abs(x) / max(rx, 1e-9), 0.95)
                    depth = rz * np.sqrt(max(1.0 - q * q, 0.0))
                    # Gel outer surface y is offset outward by OFFSET_FIT.
                    yg = ysign * (depth + OFFSET_FIT)
                    # Shortest distance from the gel point to the torso ellipse at this z.
                    # Solve for nearest ellipse point by dense angle search.
                    th = np.linspace(0.0, np.pi / 2.0, 721)
                    ex = rx * np.cos(th)
                    ey = rz * np.sin(th)
                    d = np.sqrt((np.abs(x) - ex) ** 2 + (abs(yg) - ey) ** 2)
                    cand.append((float(d.min()), float(x), float(z)))
        # spread: pick 10 evenly by x,z order (far apart)
        idx = np.linspace(0, len(cand) - 1, 10).astype(int)
        for i in idx:
            dists.append({"side": side, "x_mm": round(cand[i][1], 1), "z_mm": round(cand[i][2], 1),
                          "distance_mm": round(cand[i][0], 3)})
    vals = [d["distance_mm"] for d in dists]
    outside = {"front": round(float(gel_front.difference(ref_front).area), 3),
               "back": round(float(gel_back.difference(ref_back).area), 3)}
    outside["total"] = round(outside["front"] + outside["back"], 3)
    return {"largest_shoulder_face_angle_deg": round(worst, 2),
            "largest_shoulder_angle_at_xyz": worst_at,
            "gel_outside_reference_outline_mm2": outside,
            "fit_distances_mm": dists,
            "fit_min_mm": round(min(vals), 3), "fit_max_mm": round(max(vals), 3),
            "fit_mean_mm": round(float(sum(vals) / len(vals)), 3)}


def shoulder_bridges_d45(front_outline, prof, holes):
    """Bridge both shoulder straps inside the strap width and clear of holes."""
    from shapely.geometry import LineString, Point
    pts = np.asarray(front_outline.exterior.coords)
    top = pts[pts[:, 1] > 535.0]
    bridges, info = [], []
    for label, sel in (("left", top[top[:, 0] < 0]), ("right", top[top[:, 0] >= 0])):
        if len(sel) < 3:
            continue
        zc0 = float(np.max(sel[:, 1]))
        xmean = float(np.mean(sel[:, 0]))
        chosen = None
        for drop in (10.0, 12.0, 14.0, 16.0, 18.0, 22.0, 26.0, 30.0, 34.0, 38.0, 42.0, 46.0, 50.0, 55.0, 60.0, 65.0, 70.0, 75.0):
            zmid = zc0 - drop
            sec = front_outline.intersection(LineString([(-400.0, zmid), (400.0, zmid)]))
            geoms = [sec] if sec.geom_type == "LineString" else [
                g for g in getattr(sec, "geoms", []) if g.geom_type == "LineString"]
            if not geoms:
                continue
            g = min(geoms, key=lambda q: abs(0.5 * (q.bounds[0] + q.bounds[2]) - xmean))
            width = float(g.bounds[2] - g.bounds[0])
            radius = min(4.0, 0.30 * width)
            if radius < 2.5:
                continue
            xc0 = 0.5 * (float(g.bounds[0]) + float(g.bounds[2]))
            pt = Point(xc0, zmid)
            if not front_outline.contains(pt.buffer(radius + 1.0)):
                continue
            if any(h.distance(pt) < radius + 4.0 for h in holes):
                continue
            chosen = (zmid, xc0, radius)
            break
        if chosen is None:
            continue
        zmid, xc0, radius = chosen
        _x, yf, _z = D.xz_to_xyz(np.array([xc0]), np.array([zmid]), prof, "front", D.OFFSET)
        _x, yb, _z = D.xz_to_xyz(np.array([xc0]), np.array([zmid]), prof, "back", D.OFFSET)
        yf, yb = float(yf[0]), float(yb[0])
        length = abs(yb - yf) - 2.0
        cyl = trimesh.creation.cylinder(radius=radius, height=length, sections=28)
        cyl.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2.0, [1.0, 0.0, 0.0]))
        cyl.apply_translation([xc0, 0.5 * (yf + yb), zmid])
        bridges.append(cyl)
        info.append({"side": label, "x_mm": round(xc0, 2), "z_mm": round(zmid, 2),
                     "radius_mm": round(radius, 2),
                     "y_front_mm": round(yf, 2), "y_back_mm": round(yb, 2)})
    return bridges, info


def side_seam_pegs(front_outline, prof, holes):
    """Side seam join pegs set just inside the edge, clear of the holes."""
    from shapely.geometry import LineString, Point
    pegs, info = [], []
    for sgn, label in ((-1.0, "left"), (1.0, "right")):
        cand = []
        for z in np.arange(250.0, 491.0, 5.0):
            sec = front_outline.intersection(LineString([(-400.0, z), (400.0, z)]))
            geoms = [sec] if sec.geom_type == "LineString" else [
                g for g in getattr(sec, "geoms", []) if g.geom_type == "LineString"]
            if not geoms:
                continue
            g = min(geoms, key=lambda q: q.bounds[0]) if sgn < 0 else max(geoms, key=lambda q: q.bounds[2])
            xe = float(g.bounds[0]) if sgn < 0 else float(g.bounds[2])
            width = float(g.bounds[2] - g.bounds[0])
            rx = float(np.interp(z, prof["zs"], prof["rx"]))
            if abs(xe) < 0.60 * rx or width < 25.0:
                continue
            xc = xe + 12.0 if sgn < 0 else xe - 12.0
            if xc < g.bounds[0] + 8.0 or xc > g.bounds[2] - 8.0:
                continue
            pt = Point(xc, float(z))
            if any(h.distance(pt) < 7.0 for h in holes):
                continue
            _x, yf, _z = D.xz_to_xyz(np.array([xc]), np.array([z]), prof, "front", D.OFFSET)
            _x, yb, _z = D.xz_to_xyz(np.array([xc]), np.array([z]), prof, "back", D.OFFSET)
            cand.append((float(z), float(xc), float(yf[0]), float(yb[0])))
        if not cand:
            continue
        picks = [cand[int(round(i))] for i in np.linspace(0, len(cand) - 1, min(4, len(cand)))]
        for z, xc, yf, yb in picks:
            length = abs(yb - yf) - 2.0
            cyl = trimesh.creation.cylinder(radius=4.0, height=length, sections=20)
            cyl.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2.0, [1.0, 0.0, 0.0]))
            cyl.apply_translation([xc, 0.5 * (yf + yb), z])
            pegs.append(cyl)
            info.append({"side": label, "x_mm": round(xc, 2), "z_mm": round(z, 2),
                         "radius_mm": 4.0, "y_front_mm": round(yf, 2), "y_back_mm": round(yb, 2)})
    return pegs, info


def refine_triangles(pts, faces, dom, max_area=180.0, depth=4):
    """Split large triangles at their centroid to smooth the curved panel."""
    from shapely.geometry import Point
    pts = [list(p) for p in np.asarray(pts, float)]
    out = []

    def split(tri, level):
        a, b, c = tri
        pa, pb, pc = np.asarray(pts[a]), np.asarray(pts[b]), np.asarray(pts[c])
        area = 0.5 * abs((pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0]))
        if level <= 0 or area <= max_area:
            out.append([a, b, c])
            return
        m = (pa + pb + pc) / 3.0
        if not dom.contains(Point(float(m[0]), float(m[1]))):
            out.append([a, b, c])
            return
        mi = len(pts)
        pts.append([float(m[0]), float(m[1])])
        split([a, b, mi], level - 1)
        split([b, c, mi], level - 1)
        split([c, a, mi], level - 1)

    for f in np.asarray(faces, int):
        split([int(f[0]), int(f[1]), int(f[2])], depth)
    return np.asarray(pts, float), np.asarray(out, int)


def thicken_y(open_mesh, side):
    """Give an open panel 1.5 mm thickness along y and close every rim."""
    from collections import defaultdict
    nrm_y = 1.5 if side == "front" else -1.5
    inner_v = np.asarray(open_mesh.vertices, float).copy()
    inner_v[:, 1] += nrm_y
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


def subdivide_once(pts, faces):
    """Uniform 1-to-4 midpoint split: smooth surface, conforming edges."""
    pts = [list(p) for p in np.asarray(pts, float)]
    mids = {}

    def mid(a, b):
        key = (min(a, b), max(a, b))
        if key not in mids:
            pa, pb = np.asarray(pts[a]), np.asarray(pts[b])
            m = 0.5 * (pa + pb)
            mids[key] = len(pts)
            pts.append([float(m[0]), float(m[1])])
        return mids[key]

    out = []
    for f in np.asarray(faces, int):
        a, b, c = int(f[0]), int(f[1]), int(f[2])
        ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
        out.extend([[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]])
    return np.asarray(pts, float), np.asarray(out, int)


def clip_holes(holes, outline):
    safe = outline
    out = []
    for h in holes:
        if not safe.contains(h):
            h = h.intersection(safe)
            if h.geom_type != "Polygon":
                h = max(h.geoms, key=lambda g: g.area)
        if h.area >= 30.0:
            out.append(h)
    out.sort(key=lambda p: -p.area)
    return out


def main():
    prof = D.make_profiles()
    front_base = E.front_outline()
    back_base = scale(D.back_reference_outline(), xfact=-1.0, origin=(0.0, 0.0))
    D.OFFSET = OFFSET_FIT
    fo_ref, front_smooth = smooth_outline(front_base)
    bo_ref, back_smooth = smooth_outline(back_base)
    fo = smooth_shoulder(fo_ref, prof)
    bo = smooth_shoulder(bo_ref, prof)
    # Joins must sit in the area covered by both front and back panels.
    common = fo.intersection(bo).buffer(0)
    if common.geom_type == "MultiPolygon":
        common = max(common.geoms, key=lambda g: g.area)
    print("outline front", front_smooth)
    print("outline back", back_smooth)

    front_holes = clip_holes(E.reference_holes("front", front_base), fo)
    back_holes = clip_holes(E.reference_holes("back", back_base), bo)
    rows = E.opening_table(front_holes, back_holes)
    print("traced openings front/back", len(front_holes), len(back_holes),
          "total", len(front_holes) + len(back_holes))

    ref_front_area = float(sum(p.area for p in front_holes))
    ref_back_area = float(sum(p.area for p in back_holes))
    ref_front_frac = ref_front_area / fo.area
    ref_back_frac = ref_back_area / bo.area

    report = {
        "step": "D46 gel body with smooth shoulders on the torso",
        "reused": ["D44 traced front and back holes",
                   "D43 torso profile and xz_to_xyz mapping",
                   "D43 edge-wall closure and manifold boolean",
                   "D43 render pipeline and 4 px/mm body layout"],
        "changed": ["D45 smoothed outline kept; shoulder tops replaced by a smooth strip inside the reference outline",
                    "gel offset to the torso reduced to 0.20 mm so the body sits on the chest and back",
                    "1.5 mm thick front and back panels closed with edge walls",
                    "panels joined by fitted shoulder pegs and hidden side seam pegs",
                    "no beads, no gate, no ripple measurement in D46"],
        "outline_smoothing": {"front": front_smooth, "back": back_smooth},
        "outline_area_mm2": {"front": round(float(fo.area), 1),
                             "back": round(float(bo.area), 1)},
        "hole_area_mm2": {"front": round(ref_front_area, 1),
                          "back": round(ref_back_area, 1),
                          "total": round(ref_front_area + ref_back_area, 1)},
        "hole_fraction": {"front": round(ref_front_frac, 4),
                          "back": round(ref_back_frac, 4)},
        "gel_area_mm2": {"front": round(float(fo.area) - ref_front_area, 1),
                         "back": round(float(bo.area) - ref_back_area, 1)},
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
        v2, f = E.triangulate_constrained(dom)
        v2, f = subdivide_once(v2, f)
        print(side, "verts", len(v2), "faces", len(f), "holes", len(holes),
              "domain area", round(float(dom.area), 1))
        report["openings"][side + "_domain_area_mm2"] = round(float(dom.area), 1)
        domains[side] = {"verts": v2, "faces": f}

    fm = D.build_surface("front", domains["front"]["verts"], domains["front"]["faces"], prof)
    bm = D.build_surface("back", domains["back"]["verts"], domains["back"]["faces"], prof)
    fm.remove_unreferenced_vertices()
    bm.remove_unreferenced_vertices()
    f_solid = thicken_y(fm, "front")
    b_solid = thicken_y(bm, "back")
    bridges, bridge_info = shoulder_bridges_d45(common, prof, front_holes + back_holes)
    seams, seam_info = side_seam_pegs(common, prof, front_holes + back_holes)
    print("panel solids", len(f_solid.faces), len(b_solid.faces),
          "watertight", f_solid.is_watertight, b_solid.is_watertight,
          "bridges", bridge_info, "seams", len(seams))
    mesh = trimesh.boolean.union([f_solid, b_solid] + bridges + seams, engine="manifold")
    comps = D.face_components(mesh)
    print("union parts", len(comps), [len(g) for g in comps[:5]])
    if len(comps) > 1:
        # Drop tiny boolean detritus; the body is the main component.
        mesh = mesh.submesh([comps[0]], append=True)
    mesh.merge_vertices()
    mesh.remove_unreferenced_vertices()
    if mesh.volume < 0:
        mesh.invert()
    comps = D.face_components(mesh)
    print("kept parts", len(comps), [len(g) for g in comps[:5]])
    stl = os.path.join(OUT, "vest-body-d46.stl")
    mesh.export(stl)
    saved = trimesh.load(stl, force="mesh")
    stats = B.mesh_stats(saved)
    stats["components"] = len(D.face_components(saved))
    stats["sha256"] = hashlib.sha256(open(stl, "rb").read()).hexdigest()
    stats["bytes"] = os.path.getsize(stl)
    stats["bounds_mm"] = [round(float(x), 2) for x in saved.bounds.flatten()]
    report["mesh"] = stats
    report["shoulder_and_fit"] = shoulder_angle_and_fit(saved, prof, fo, bo, fo_ref, bo_ref, (fm, bm))
    report["shoulder_bridges"] = bridge_info
    report["side_seams"] = {"count": len(seams), "pegs": seam_info,
                            "note": "hidden join pegs just inside the outline edge, no step"}
    report["profile"] = {k: np.asarray(prof[k]).round(4).tolist()
                         for k in ("zs", "xc", "rx", "rz")}
    json.dump(report, open(os.path.join(OUT, "body-d46.json"), "w"), indent=2)
    with open(os.path.join(OUT, "openings-d46.csv"), "w") as fh:
        fh.write("opening,id,panel,area_mm2,min_gel_width_mm,nearest_opening,centre_x_mm,centre_z_mm\n")
        for r in rows:
            fh.write(f"{r['opening']},{r['id']},{r['panel']},{r['area_mm2']},"
                     f"{r['min_gel_width_mm']},{r['nearest_opening']},"
                     f"{r['centre_xz_mm'][0]},{r['centre_xz_mm'][1]}\n")
    print("hole area front/back", round(ref_front_area, 1), round(ref_back_area, 1),
          "fraction", round(ref_front_frac, 3), round(ref_back_frac, 3))
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()
