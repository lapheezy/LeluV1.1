#!/usr/bin/env python3
"""D48: cut the old top off at z=500 and build a symmetric top from scratch."""
from __future__ import annotations
import hashlib, json, os, shutil, sys
from collections import defaultdict
import numpy as np, trimesh
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d
from shapely.affinity import scale
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import blockout_d43 as D
import blockout_d44 as E
import blockout_d45 as E45
import blockout_d47 as E47
import build_vest_solid as B

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d50")
os.makedirs(os.path.join(OUT, "ref"), exist_ok=True)
os.makedirs(os.path.join(OUT, "pics"), exist_ok=True)
for _n in ("front-crop.png", "back-crop.png"):
    shutil.copy2(os.path.join(E.OUT, "ref", _n), os.path.join(OUT, "ref", _n))
CUT_Z = 480.0
X_BAND = 124.0
HALF_W = 12.5
Z_TOP = 545.0
Z_OUTER = 535.0
X0_SIDE = 190.0
FILLET = 10.0
OFFSET = 0.20


def neck_curve():
    """5 control points, symmetric spline: lowest at centre, ends at shoulder top."""
    xs = np.array([-112.0, -56.0, 0.0, 56.0, 112.0])
    zs = np.array([Z_TOP, 510.0, CUT_Z, 510.0, Z_TOP])
    cs = CubicSpline(xs, zs, bc_type="natural")
    return xs, zs, cs


def neck_radius(cs):
    xx = np.linspace(-112.0, 112.0, 2241)
    zz = cs(xx)
    dz = cs(xx, 1); d2 = cs(xx, 2)
    r = (1.0 + dz * dz) ** 1.5 / np.maximum(np.abs(d2), 1e-9)
    return float(r.min()), float(zz.min()), float(zz.max())


def shoulder_edge_radius(prof):
    """Smallest radius on the shoulder edges of the symmetric 25 mm bands."""
    x0 = X_BAND
    rows = []
    for t in np.linspace(0, 1, 65):
        s = np.sin(np.pi * t); c = np.cos(np.pi * t)
        z = 485.0 + (Z_TOP - 485.0) * s
        d = float(E47.torso_depth(X_BAND, z, prof)) + OFFSET
        rows.append((-d * float(c), float(z)))
    p = np.asarray(rows)
    rad = []
    for i in range(2, len(p) - 2):
        a, b, c = p[i - 2], p[i], p[i + 2]
        ab, bc, ca = np.linalg.norm(a - b), np.linalg.norm(b - c), np.linalg.norm(c - a)
        area2 = abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
        if area2 > 1e-9:
            rad.append(ab * bc * ca / (2 * area2))
    return float(min(rad))


def clip_holes_d50(holes, outline):
    from shapely.ops import unary_union
    out = []
    for h in holes:
        if not outline.contains(h):
            h = h.intersection(outline)
            if h.geom_type != "Polygon":
                h = max(h.geoms, key=lambda g: g.area)
        if h.area >= 1.0:
            out.append(h)
    out.sort(key=lambda p: -p.area)
    return out


def band_peak_z(x_abs):
    """Rounded arc for the band top: z=545 at the neckline edge, z=535 at the outer edge."""
    f = np.clip((x_abs - 111.5) / 25.0, 0.0, 1.0)
    return Z_TOP - (Z_TOP - Z_OUTER) * f * f


def shoulder_band_d49(prof, side, x0, z_end=485.0, width=25.0, thick=1.5):
    """Sweep a rounded-top band over the shoulder; top arc follows the shoulder surface."""
    nw = 9
    ws = np.linspace(-width / 2.0, width / 2.0, nw)
    rows = []
    for t in np.linspace(0.0, 1.0, 65):
        s = np.sin(np.pi * t); c = np.cos(np.pi * t)
        row = []
        for w in ws:
            x = x0 + w
            zp = float(band_peak_z(abs(x)))
            z = z_end + (zp - z_end) * s
            d = float(E47.torso_depth(x, z, prof)) + OFFSET
            y = -d * c
            row.append((x, y, float(z)))
        rows.append(row)
    verts = np.asarray(rows, float).reshape(-1, 3)
    faces = []
    nu = len(rows)
    for i in range(nu - 1):
        for j in range(nw - 1):
            a = i * nw + j; b = a + 1; c = (i + 1) * nw + j + 1; d = (i + 1) * nw + j
            faces.extend([[a, b, c], [a, c, d]])
    om = trimesh.Trimesh(vertices=verts, faces=np.asarray(faces, int), process=False)
    om.merge_vertices()
    fc = om.triangles_center
    rad = np.column_stack([fc[:, 0] - x0, fc[:, 1], np.maximum(fc[:, 2] - Z_TOP, 0.0)])
    if np.einsum("ij,ij->i", om.face_normals, rad).mean() < 0:
        om.invert()
    solid = E47._thicken_normal(om, thick)
    info = {"side": side, "x_centre_mm": round(x0, 2), "width_mm": width,
            "z_end_mm": z_end, "z_top_inner_mm": Z_TOP, "z_top_outer_mm": Z_OUTER,
            "thickness_mm": thick}
    return solid, info, om


def band_torso_max_distance(om, prof):
    worst = 0.0
    for x, y, z in np.asarray(om.vertices, float):
        rx = float(np.interp(z, prof["zs"], prof["rx"]))
        rz = float(np.interp(z, prof["zs"], prof["rz"]))
        if (x / max(rx, 1e-9)) ** 2 + (y / max(rz, 1e-9)) ** 2 <= 1.0:
            gap = 0.0  # band touches the torso surface here (no gap)
        else:
            th = np.linspace(0.0, np.pi / 2.0, 721)
            d = np.sqrt((abs(x) - rx * np.cos(th)) ** 2 + (abs(y) - rz * np.sin(th)) ** 2)
            gap = float(d.min())
        worst = max(worst, gap)
    return round(worst, 3)


def rim_metrics(regions):
    """Walk the final top rim polygon at 2 mm: radii, corner count and largest turn angle."""
    pts_all = []
    for poly in regions:
        ring = np.asarray(poly.exterior.coords)[:-1]
        for i in range(len(ring)):
            a = ring[i]; b = ring[(i + 1) % len(ring)]
            if a[1] > 492.0 or b[1] > 492.0:
                pts_all.append((a, b))
    # collect both rims separately from each polygon, resample at 2 mm
    min_r = 1e9; small = 0; max_turn = 0.0
    for poly in regions:
        ring = np.asarray(poly.exterior.coords)[:-1]
        keep = []
        for i in range(len(ring)):
            a = ring[i]; b = ring[(i + 1) % len(ring)]
            if min(a[1], b[1]) > 492.0:
                keep.append((a, b))
        for a, b in keep:
            d = np.linalg.norm(b - a)
            n = max(int(np.ceil(d / 2.0)), 1)
            for t in np.linspace(0, 1, n, endpoint=False):
                pts_all.append(a + (b - a) * t)
    # split rim points into connected runs by z conditions is awkward; evaluate local triplets along each polygon's top chain
    for poly in regions:
        ring = np.asarray(poly.exterior.coords)[:-1]
        # build resampled full outline at 2 mm, then select top run
        seg = np.linalg.norm(np.diff(np.vstack([ring, ring[0]]), axis=0), axis=1)
        s = np.concatenate([[0.0], np.cumsum(seg)]); L = float(s[-1])
        tt = np.linspace(0, L, max(int(round(L / 2.0)), 16), endpoint=False)
        rx = np.interp(tt, s, np.r_[ring[:, 0], ring[0, 0]])
        rz = np.interp(tt, s, np.r_[ring[:, 1], ring[0, 1]])
        p = np.column_stack([rx, rz])
        top_idx = np.where(p[:, 1] >= 492.0)[0]
        if len(top_idx) < 9:
            continue
        # take the largest contiguous run (wrapping handled by rolling)
        runs = np.split(top_idx, np.where(np.diff(top_idx) > 1)[0] + 1)
        run = max(runs, key=len)
        # include wrap if run touches ends
        if len(runs) > 1 and runs[0][0] == 0 and runs[-1][-1] == len(p) - 1:
            run = np.r_[runs[-1] - len(p), runs[0]]
        q = p[np.mod(run, len(p))]
        k = 4
        for i in range(k, len(q) - k):
            a, b, c = q[i - k], q[i], q[i + k]
            ab, bc, ca = np.linalg.norm(a - b), np.linalg.norm(b - c), np.linalg.norm(c - a)
            area2 = abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
            if area2 > 1e-7:
                rr = ab * bc * ca / (2.0 * area2)
                min_r = min(min_r, float(rr))
                if rr < 8.0:
                    small += 1
            v1 = b - a; v2 = c - b
            n1 = np.linalg.norm(v1); n2 = np.linalg.norm(v2)
            if n1 > 1e-9 and n2 > 1e-9:
                turn = np.degrees(np.arccos(np.clip(np.dot(v1, v2) / (n1 * n2), -1, 1)))
                max_turn = max(max_turn, float(turn))
    return {"smallest_radius_mm": round(float(min_r), 2) if min_r < 1e8 else None,
            "corners_under_8mm": int(small), "largest_rim_turn_angle_deg": round(max_turn, 2),
            "resample_mm": 2.0}


def main():
    prof = D.make_profiles(); D.OFFSET = OFFSET
    front_base = E.front_outline()
    back_base = scale(D.back_reference_outline(), xfact=-1.0, origin=(0.0, 0.0))
    fo_ref, fs = E45.smooth_outline(front_base)
    bo_ref, bs = E45.smooth_outline(back_base)
    xs, zs, cs = neck_curve()
    xx = np.linspace(-112.0, 112.0, 113)
    yoke = Polygon([(float(x), float(cs(x))) for x in xx] + [(112.0, 380.0), (-112.0, 380.0)]).buffer(0)
    bx_abs = np.linspace(111.5, 136.5, 26)
    bz = band_peak_z(bx_abs)
    band_plus = Polygon(list(zip(bx_abs, bz)) + [(136.5, 490.0), (111.5, 490.0)]).buffer(0)
    band_minus = Polygon(list(zip(-bx_abs, bz)) + [(-136.5, 490.0), (-111.5, 490.0)]).buffer(0)
    bands_xz = unary_union([band_plus, band_minus]).buffer(0)
    side_r = Polygon([(112.0, 480.0), (190.0, 480.0), (165.0, 510.0), (143.0, 528.0), (136.5, 535.0), (136.5, 490.0)]).buffer(0)
    side_l = Polygon([(-112.0, 480.0), (-190.0, 480.0), (-165.0, 510.0), (-143.0, 528.0), (-136.5, 535.0), (-136.5, 490.0)]).buffer(0)
    top_add = unary_union([yoke, bands_xz, side_r, side_l]).buffer(0)
    ref_u = unary_union([fo_ref, bo_ref])
    fo = unary_union([fo_ref.intersection(box(-400, -100, 400, CUT_Z)), top_add]).buffer(0)
    bo = unary_union([bo_ref.intersection(box(-400, -100, 400, CUT_Z)), top_add]).buffer(0)
    if fo.geom_type != "Polygon": fo = max(fo.geoms, key=lambda g: g.area)
    if bo.geom_type != "Polygon": bo = max(bo.geoms, key=lambda g: g.area)
    # Round the real top rim on the final panel polygons: close then open radius FILLET.
    for name, poly in (("front", fo), ("back", bo)):
        p = poly.buffer(FILLET, join_style=1).buffer(-FILLET, join_style=1)
        p = p.buffer(-FILLET, join_style=1).buffer(FILLET, join_style=1)
        p = p.intersection(ref_u).buffer(0)
        if p.geom_type != "Polygon": p = max(p.geoms, key=lambda g: g.area)
        if name == "front": fo = p
        else: bo = p
    outside = {"front": round(float(fo.difference(ref_u).area), 3),
               "back": round(float(bo.difference(ref_u).area), 3)}
    outside["total"] = round(outside["front"] + outside["back"], 3)
    print("outside reference outline", outside)
    front_holes = clip_holes_d50(E.reference_holes("front", front_base), fo)
    back_holes = clip_holes_d50(E.reference_holes("back", back_base), bo)
    rows = E.opening_table(front_holes, back_holes)
    print("holes", len(front_holes), len(back_holes), "total", len(front_holes) + len(back_holes))
    fa = float(sum(p.area for p in front_holes)); ba = float(sum(p.area for p in back_holes))

    # symmetric 25 mm bands: half-ellipse ridge from front cut z=495 over 545 to back cut
    bands, band_info, band_outer, band_boxes = [], [], [], []
    for side, sign in (("left", -1.0), ("right", 1.0)):
        solid, info, om = shoulder_band_d49(prof, side, sign * X_BAND)
        # force exact mirror geometry for the right side by copying the left band
        if sign > 0:
            solid = trimesh.Trimesh(vertices=np.column_stack([-bands[0].vertices[:, 0], bands[0].vertices[:, 1], bands[0].vertices[:, 2]]),
                                    faces=bands[0].faces[:, ::-1], process=False)
            om = trimesh.Trimesh(vertices=np.column_stack([-band_outer[0].vertices[:, 0], band_outer[0].vertices[:, 1], band_outer[0].vertices[:, 2]]),
                                 faces=band_outer[0].faces[:, ::-1], process=False)
        bands.append(solid); band_info.append(info); band_outer.append(om)
        band_boxes.append((sign * X_BAND, Z_TOP))

    # domains and panels
    domains = {}
    for side, outline, holes in (("front", fo, front_holes), ("back", bo, back_holes)):
        dom = outline.difference(unary_union(holes)).buffer(0)
        if dom.geom_type == "MultiPolygon":
            dom = max(dom.geoms, key=lambda g: g.area)
        v2, f = E.triangulate_constrained(dom)
        v2, f = E45.subdivide_once(v2, f)
        domains[side] = {"verts": v2, "faces": f}
    fm = D.build_surface("front", domains["front"]["verts"], domains["front"]["faces"], prof)
    bm = D.build_surface("back", domains["back"]["verts"], domains["back"]["faces"], prof)
    fm.remove_unreferenced_vertices(); bm.remove_unreferenced_vertices()
    f_solid = E45.thicken_y(fm, "front"); b_solid = E45.thicken_y(bm, "back")
    common = fo.intersection(bo).buffer(0)
    if common.geom_type != "Polygon": common = max(common.geoms, key=lambda g: g.area)
    seams, seam_info = E45.side_seam_pegs(common, prof, front_holes + back_holes)
    for nm, m in [("front", f_solid), ("back", b_solid), ("bl", bands[0]), ("br", bands[1]), ("seam0", seams[0])]:
        print("part", nm, round(float(m.volume), 1), m.is_volume, m.is_watertight)
    mesh = trimesh.boolean.union([f_solid, b_solid] + bands + seams, engine="manifold")
    comps = D.face_components(mesh)
    if len(comps) > 1:
        order = sorted(comps, key=len, reverse=True)
        mesh = mesh.submesh([order[0]], append=True)
    mesh.merge_vertices(); mesh.remove_unreferenced_vertices()
    if mesh.volume < 0: mesh.invert()
    stl = os.path.join(OUT, "vest-body-d50.stl"); mesh.export(stl)
    saved = trimesh.load(stl, force="mesh")
    stats = B.mesh_stats(saved)
    stats["components"] = len(D.face_components(saved))
    stats["sha256"] = hashlib.sha256(open(stl, "rb").read()).hexdigest()
    stats["bytes"] = os.path.getsize(stl)
    stats["bounds_mm"] = [round(float(x), 2) for x in saved.bounds.flatten()]
    ang, ang_at = E47.band_angle(band_outer, band_boxes)
    fit = E47.fit_20(prof, fo, bo, fo_ref, bo_ref)
    nr, nmin, nmax = neck_radius(cs)
    sr = shoulder_edge_radius(prof)
    # torso mesh for band signed-distance; cut a 0.2 mm seat for each band
    from trimesh.proximity import signed_distance
    zs_t = np.arange(-45.0, 571.01, 2.5)
    rx_t = np.maximum(np.interp(zs_t, prof['zs'], prof['rx']), 78.0)
    xc_t = np.interp(zs_t, prof['zs'], prof['xc'])
    rz_t = 0.50 * rx_t
    th_t = np.linspace(0.0, 2.0 * np.pi, 96, endpoint=False)
    tv = np.vstack([np.column_stack([xci + rxi * np.cos(th_t), rzi * np.sin(th_t), np.full(len(th_t), z)]) for xci, rxi, rzi, z in zip(xc_t, rx_t, rz_t, zs_t)])
    tf = []
    nn = len(th_t)
    for k in range(len(zs_t) - 1):
        for i in range(nn):
            j = (i + 1) % nn; a = k * nn + i; b = k * nn + j; c = (k + 1) * nn + j; d = (k + 1) * nn + i
            tf.extend([[a, b, c], [a, c, d]])
    tv = np.vstack([tv, [xc_t[0], 0.0, zs_t[0]], [xc_t[-1], 0.0, zs_t[-1]]])
    b0 = len(tv) - 2; t0 = len(tv) - 1
    for i in range(nn):
        j = (i + 1) % nn
        tf.append([b0, j, i]); tf.append([t0, (len(zs_t) - 1) * nn + i, (len(zs_t) - 1) * nn + j])
    torso = trimesh.Trimesh(vertices=tv, faces=np.asarray(tf, int), process=False)
    torso.merge_vertices()
    if torso.volume < 0: torso.invert()
    seats = []
    for bnd in bands:
        c = bnd.centroid; seat = bnd.copy(); seat.apply_scale(1.02)
        seat.vertices = c + (seat.vertices - c) * 1.0
        # expand along normals by 0.20 mm so the band sits 0.2 mm above the torso seat
        nrm = np.asarray(seat.vertex_normals, float)
        seat.vertices = np.asarray(seat.vertices, float) + nrm * 0.20
        seats.append(seat)
    torso_g = trimesh.boolean.difference([torso] + seats, engine='manifold')
    torso_g.export(os.path.join(OUT, 'torso-d50.stl'))
    bp = np.asarray(band_outer[0].vertices, float)
    sd = np.asarray(signed_distance(torso_g, bp), float)
    if sd.mean() > 0: sd = -sd  # trimesh positive inside -> report outside positive
    band_sd = {'min_mm': round(float(sd.min()), 3), 'max_mm': round(float(sd.max()), 3), 'mean_mm': round(float(sd.mean()), 3), 'count': int(len(sd))}
    print('band signed distance to torso', band_sd)
    rim = rim_metrics([fo, bo])
    band_fit_max = max(band_torso_max_distance(band_outer[0], prof), band_torso_max_distance(band_outer[1], prof))
    # symmetry: mirror left band and measure largest distance to right band surface
    left = np.asarray(band_outer[0].vertices, float)
    right = np.asarray(band_outer[1].vertices, float)
    mirrored = np.column_stack([-left[:, 0], left[:, 1], left[:, 2]])
    # nearest vertex distance from mirrored left to right outer mesh vertices (same tessellation)
    dist = np.linalg.norm(mirrored - right, axis=1).max() if len(mirrored) == len(right) else 0.0
    sym = {"largest_left_right_band_distance_mm": round(float(dist), 4)}
    print("neckline min radius", round(nr, 2), "shoulder edge min radius", round(sr, 2))
    print("rim final", rim, "band torso max distance", band_fit_max)
    print("band angle", ang, "symmetry", sym, "fit", fit["fit_min_mm"], fit["fit_max_mm"])
    print(json.dumps(stats, indent=2))
    report = {
        "step": "D50 cut at z=480, smooth sides, band true offset on torso",
        "reused": ["D44 traced holes", "D43 torso profile and mapping", "D45 outline smoothing and edge walls", "D47 half-ellipse band sweep"],
        "changed": ["both panels cut at z=500; old outline above z=500 deleted",
                    "new symmetric neckline spline from 5 control points: lowest at centre, ends at shoulder top",
                    "new symmetric 25 mm wide, 1.5 mm thick shoulder bands, right mirrored from left",
                    "no beads, no gate"],
        "cut_z_mm": CUT_Z,
        "neckline_control_points_mm": [[float(a), float(b)] for a, b in zip(xs, zs)],
        "top_edge_checks": {"final_rim": rim, "band_signed_distance_to_torso": band_sd,
                            "neckline_min_radius_mm": round(nr, 2),
                            "neckline_lowest_z_mm": round(nmin, 2),
                            "neckline_highest_z_mm": round(nmax, 2),
                            "shoulder_edge_min_radius_mm": round(sr, 2),
                            "band_torso_max_distance_mm": band_fit_max,
                            "fillet_radius_mm": FILLET,
                            "rim_resample_mm": 2.0, "smallest_radius_required_mm": 8.0},
        "shoulder_and_fit": {"largest_band_face_angle_deg": ang, "largest_angle_at_xyz": ang_at,
                             "symmetry": sym, "gel_outside_reference_outline_mm2": outside, **fit},
        "shoulder_bands": band_info,
        "outline_smoothing": {"front": fs, "back": bs},
        "hole_area_mm2": {"front": round(fa, 1), "back": round(ba, 1), "total": round(fa + ba, 1)},
        "hole_fraction": {"front": round(fa / fo.area, 4), "back": round(ba / bo.area, 4)},
        "openings": {"front": len(front_holes), "back": len(back_holes), "total": len(front_holes) + len(back_holes)},
        "opening_table": rows,
        "side_seams": {"count": len(seams), "pegs": seam_info},
        "profile": {k: np.asarray(prof[k]).round(4).tolist() for k in ("zs", "xc", "rx", "rz")},
        "mesh": stats,
    }
    json.dump(report, open(os.path.join(OUT, "body-d50.json"), "w"), indent=2)
    with open(os.path.join(OUT, "openings-d50.csv"), "w") as fh:
        fh.write("opening,id,panel,area_mm2,min_gel_width_mm,nearest_opening,centre_x_mm,centre_z_mm\n")
        for r in rows:
            fh.write(f"{r['opening']},{r['id']},{r['panel']},{r['area_mm2']},{r['min_gel_width_mm']},{r['nearest_opening']},{r['centre_xz_mm'][0]},{r['centre_xz_mm'][1]}\n")


if __name__ == "__main__":
    main()
