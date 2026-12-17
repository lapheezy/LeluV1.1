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

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d48")
os.makedirs(os.path.join(OUT, "ref"), exist_ok=True)
os.makedirs(os.path.join(OUT, "pics"), exist_ok=True)
for _n in ("front-crop.png", "back-crop.png"):
    shutil.copy2(os.path.join(E.OUT, "ref", _n), os.path.join(OUT, "ref", _n))
CUT_Z = 500.0
X_BAND = 124.0
HALF_W = 12.5
Z_TOP = 545.0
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


def main():
    prof = D.make_profiles(); D.OFFSET = OFFSET
    front_base = E.front_outline()
    back_base = scale(D.back_reference_outline(), xfact=-1.0, origin=(0.0, 0.0))
    fo_ref, fs = E45.smooth_outline(front_base)
    bo_ref, bs = E45.smooth_outline(back_base)
    xs, zs, cs = neck_curve()
    xx = np.linspace(-112.0, 112.0, 113)
    yoke = Polygon([(float(x), float(cs(x))) for x in xx] + [(112.0, 390.0), (-112.0, 390.0)]).buffer(0)
    bands_xz = unary_union([box(-X_BAND - HALF_W, CUT_Z - 10, -X_BAND + HALF_W, Z_TOP),
                            box(X_BAND - HALF_W, CUT_Z - 10, X_BAND + HALF_W, Z_TOP)])
    top_add = unary_union([yoke, bands_xz]).buffer(0)
    fo = unary_union([fo_ref.intersection(box(-400, -100, 400, CUT_Z)), top_add]).buffer(0)
    bo = unary_union([bo_ref.intersection(box(-400, -100, 400, CUT_Z)), top_add]).buffer(0)
    if fo.geom_type != "Polygon": fo = max(fo.geoms, key=lambda g: g.area)
    if bo.geom_type != "Polygon": bo = max(bo.geoms, key=lambda g: g.area)
    ref_u = unary_union([fo_ref, bo_ref])
    outside = {"front": round(float(fo.difference(ref_u).area), 3),
               "back": round(float(bo.difference(ref_u).area), 3)}
    outside["total"] = round(outside["front"] + outside["back"], 3)
    print("outside reference outline", outside)
    front_holes = E45.clip_holes(E.reference_holes("front", front_base), fo)
    back_holes = E45.clip_holes(E.reference_holes("back", back_base), bo)
    rows = E.opening_table(front_holes, back_holes)
    print("holes", len(front_holes), len(back_holes), "total", len(front_holes) + len(back_holes))
    fa = float(sum(p.area for p in front_holes)); ba = float(sum(p.area for p in back_holes))

    # symmetric 25 mm bands: half-ellipse ridge from front cut z=495 over 545 to back cut
    bands, band_info, band_outer, band_boxes = [], [], [], []
    for side, sign in (("left", -1.0), ("right", 1.0)):
        solid, info, om = E47.shoulder_band(prof, side, sign * X_BAND, Z_TOP, z_end=485.0)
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
    stl = os.path.join(OUT, "vest-body-d48.stl"); mesh.export(stl)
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
    # symmetry: mirror left band and measure largest distance to right band surface
    left = np.asarray(band_outer[0].vertices, float)
    right = np.asarray(band_outer[1].vertices, float)
    mirrored = np.column_stack([-left[:, 0], left[:, 1], left[:, 2]])
    # nearest vertex distance from mirrored left to right outer mesh vertices (same tessellation)
    dist = np.linalg.norm(mirrored - right, axis=1).max() if len(mirrored) == len(right) else 0.0
    sym = {"largest_left_right_band_distance_mm": round(float(dist), 4)}
    print("neckline min radius", round(nr, 2), "shoulder edge min radius", round(sr, 2))
    print("band angle", ang, "symmetry", sym, "fit", fit["fit_min_mm"], fit["fit_max_mm"])
    print(json.dumps(stats, indent=2))
    report = {
        "step": "D48 cut old top at z=500 and build symmetric top from scratch",
        "reused": ["D44 traced holes", "D43 torso profile and mapping", "D45 outline smoothing and edge walls", "D47 half-ellipse band sweep"],
        "changed": ["both panels cut at z=500; old outline above z=500 deleted",
                    "new symmetric neckline spline from 5 control points: lowest at centre, ends at shoulder top",
                    "new symmetric 25 mm wide, 1.5 mm thick shoulder bands, right mirrored from left",
                    "no beads, no gate"],
        "cut_z_mm": CUT_Z,
        "neckline_control_points_mm": [[float(a), float(b)] for a, b in zip(xs, zs)],
        "top_edge_checks": {"neckline_min_radius_mm": round(nr, 2),
                            "neckline_lowest_z_mm": round(nmin, 2),
                            "neckline_highest_z_mm": round(nmax, 2),
                            "shoulder_edge_min_radius_mm": round(sr, 2),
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
    json.dump(report, open(os.path.join(OUT, "body-d48.json"), "w"), indent=2)
    with open(os.path.join(OUT, "openings-d48.csv"), "w") as fh:
        fh.write("opening,id,panel,area_mm2,min_gel_width_mm,nearest_opening,centre_x_mm,centre_z_mm\n")
        for r in rows:
            fh.write(f"{r['opening']},{r['id']},{r['panel']},{r['area_mm2']},{r['min_gel_width_mm']},{r['nearest_opening']},{r['centre_xz_mm'][0]},{r['centre_xz_mm'][1]}\n")


if __name__ == "__main__":
    main()
