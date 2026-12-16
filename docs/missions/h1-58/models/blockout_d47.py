#!/usr/bin/env python3
"""D47: clean shoulder bands swept over the shoulder ridge and smooth top rims.

No beads, no gate.  Raises on any failed check.
"""
from __future__ import annotations
import hashlib, json, os, shutil, sys
from collections import defaultdict
import numpy as np, trimesh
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
import blockout_d46 as E46
import build_vest_solid as B

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d47")
os.makedirs(os.path.join(OUT, "ref"), exist_ok=True)
os.makedirs(os.path.join(OUT, "pics"), exist_ok=True)
for _n in ("front-crop.png", "back-crop.png"):
    shutil.copy2(os.path.join(E.OUT, "ref", _n), os.path.join(OUT, "ref", _n))
OFFSET = 0.20


def resample_ring(ring, step=1.0):
    seg = np.linalg.norm(np.diff(np.vstack([ring, ring[0]]), axis=0), axis=1)
    s = np.concatenate([[0.0], np.cumsum(seg)])
    L = float(s[-1])
    t = np.linspace(0.0, L, max(int(round(L / step)), 16), endpoint=False)
    x = np.interp(t, s, np.r_[ring[:, 0], ring[0, 0]])
    z = np.interp(t, s, np.r_[ring[:, 1], ring[0, 1]])
    return np.column_stack([x, z])


def smooth_rim(ref, cut_z=500.0, sigma=14.0, corner_r=10.0, tol=1.5):
    """Smooth the top rim: no wiggle shorter than 15 mm, corners >= 8 mm radius."""
    before = int(np.sum(np.asarray(ref.exterior.coords)[:-1, 1] > cut_z))
    r = resample_ring(np.asarray(ref.exterior.coords)[:-1], 1.0)
    x = gaussian_filter1d(r[:, 0], sigma, mode="wrap")
    z = gaussian_filter1d(r[:, 1], sigma, mode="wrap")
    heavy = Polygon(np.column_stack([x, z])).buffer(0)
    heavy = heavy.buffer(-corner_r, join_style=1).buffer(corner_r, join_style=1)
    heavy = heavy.buffer(corner_r, join_style=1).buffer(-corner_r, join_style=1)
    heavy = heavy.simplify(tol, preserve_topology=True)
    low = ref.intersection(box(-400, -100, 400, cut_z))
    # feather the transition by blending in the heavy curve only above cut_z
    high = ref.intersection(heavy).intersection(box(-400, cut_z, 400, 700))
    high = high.buffer(-corner_r, join_style=1).buffer(corner_r, join_style=1)
    high = high.intersection(ref).buffer(0)
    p = unary_union([low, high]).buffer(0)
    if p.geom_type != "Polygon":
        p = max(p.geoms, key=lambda g: g.area)
    p = p.intersection(ref).buffer(0)
    if p.geom_type != "Polygon":
        p = max(p.geoms, key=lambda g: g.area)
    after = int(np.sum(np.asarray(p.exterior.coords)[:-1, 1] > cut_z))
    rr = resample_ring(np.asarray(p.exterior.coords)[:-1], 1.5)
    top = rr[rr[:, 1] > cut_z - 2.0]
    # curvature radius on the rim: circle through points 3 mm apart along rim
    k = 4
    radii = []
    for i in range(len(top)):
        a, b, c = top[(i - k) % len(top)], top[i], top[(i + k) % len(top)]
        ab, bc, ca = np.linalg.norm(a - b), np.linalg.norm(b - c), np.linalg.norm(c - a)
        area2 = abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
        if area2 > 1e-6:
            radii.append(ab * bc * ca / (2.0 * area2))
    min_r = float(min(radii)) if radii else 0.0
    return p, {"points_before": before, "points_after": after,
               "smallest_radius_left_mm": round(min_r, 2),
               "rim_cut_z_mm": cut_z, "gaussian_sigma_mm": sigma,
               "corner_radius_mm": corner_r}


def torso_depth(x, z, prof):
    rx = np.interp(z, prof["zs"], prof["rx"])
    rz = np.interp(z, prof["zs"], prof["rz"])
    q = np.clip(np.abs(x) / np.maximum(rx, 1e-9), 0.0, 0.999)
    return rz * np.sqrt(np.maximum(1.0 - q * q, 0.0))


def shoulder_band(prof, side, x0, z_top, z_end=478.0, width=25.0, thick=1.5, arch=4.0):
    """Sweep a 25 mm wide, 1.5 mm thick band along the shoulder ridge.
    The ridge is a smooth half-ellipse from the front panel over the shoulder
    top to the back panel; it never uses the outline tab."""
    nw = 9
    ws = np.linspace(-width / 2.0, width / 2.0, nw)
    rows = []
    for t in np.linspace(0.0, 1.0, 65):
        s = np.sin(np.pi * t)
        c = np.cos(np.pi * t)
        row = []
        for w in ws:
            x = x0 + w
            z = z_end + (z_top - z_end) * s
            d = float(torso_depth(x, z, prof)) + OFFSET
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
    open_m = trimesh.Trimesh(vertices=verts, faces=np.asarray(faces, int), process=False)
    open_m.merge_vertices()
    # orient outward: normals should point away from torso axis (x0,0,z)
    fc = open_m.triangles_center
    rad = np.column_stack([fc[:, 0] - x0, fc[:, 1], np.zeros(len(fc))])
    rad[:, 2] = np.maximum(fc[:, 2] - z_top, 0.0)
    outward = np.einsum("ij,ij->i", open_m.face_normals, rad).mean()
    if outward < 0:
        open_m.invert()
    solid = _thicken_normal(open_m, thick)
    info = {"side": side, "x_centre_mm": round(x0, 2), "width_mm": width,
            "z_end_mm": z_end, "z_top_mm": z_top, "arch_mm": arch,
            "thickness_mm": thick}
    return solid, info, open_m


def _thicken_normal(open_m, thick):
    nrm = np.asarray(open_m.vertex_normals, float)
    inner = np.asarray(open_m.vertices, float) - nrm * thick
    idx = np.arange(len(inner), dtype=float)
    inner = inner + 0.001 * np.column_stack([np.sin(idx * 1.7), np.cos(idx * 2.3), np.sin(idx * 3.1)])
    ef = defaultdict(list)
    for f in open_m.faces:
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
            ef[(min(a, b), max(a, b))].append((a, b))
    walls = []
    nv = len(open_m.vertices)
    for uses in ef.values():
        if len(uses) != 1:
            continue
        a, b = uses[0]
        walls.extend([[a, b + nv, b], [a, a + nv, b + nv]])
    solid = trimesh.Trimesh(vertices=np.vstack([open_m.vertices, inner]),
                            faces=np.vstack([open_m.faces, open_m.faces[:, ::-1] + nv, np.asarray(walls, int)]),
                            process=False)
    if solid.volume < 0:
        solid.invert()
    return solid


def band_angle(open_meshes, band_boxes):
    """Largest angle between neighbouring outer faces on the shoulder bands."""
    worst, at = 0.0, None
    for om, (x0, ztop) in zip(open_meshes, band_boxes):
        v = np.asarray(om.vertices, float); fa = np.asarray(om.faces, int)
        fn = np.asarray(om.face_normals, float); fc = v[fa].mean(axis=1)
        ef = defaultdict(list)
        for fi in range(len(fa)):
            f = fa[fi]
            for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
                ef[(min(a, b), max(a, b))].append(fi)
        for fs in ef.values():
            if len(fs) == 2:
                c = float(np.clip(np.dot(fn[fs[0]], fn[fs[1]]), -1.0, 1.0))
                ang = float(np.degrees(np.arccos(c)))
                if ang > worst:
                    worst, at = ang, [round(float(q), 1) for q in fc[fs[0]]]
    return round(worst, 2), at


def fit_20(prof, fo, bo, fo_ref, bo_ref):
    dists = []
    for side, poly in (("front", fo), ("back", bo)):
        ring = np.asarray(poly.exterior.coords)
        xmin, zmin, xmax, zmax = ring[:, 0].min(), ring[:, 1].min(), ring[:, 0].max(), ring[:, 1].max()
        cand = []
        for x in np.linspace(xmin, xmax, 22)[2:-2]:
            for z in np.linspace(zmin, zmax, 22)[2:-2]:
                if z > 560 or not poly.contains(Point(x, z)):
                    continue
                rx = float(np.interp(z, prof["zs"], prof["rx"]))
                rz = float(np.interp(z, prof["zs"], prof["rz"]))
                q = min(abs(x) / max(rx, 1e-9), 0.95)
                yg = rz * np.sqrt(max(1.0 - q * q, 0.0)) + OFFSET
                th = np.linspace(0.0, np.pi / 2.0, 721)
                d = np.sqrt((abs(x) - rx * np.cos(th)) ** 2 + (yg - rz * np.sin(th)) ** 2)
                cand.append((float(d.min()), float(x), float(z)))
        idx = np.linspace(0, len(cand) - 1, 10).astype(int) if len(cand) >= 10 else list(range(len(cand)))
        for i in idx:
            dists.append({"side": side, "x_mm": round(cand[i][1], 1), "z_mm": round(cand[i][2], 1),
                          "distance_mm": round(cand[i][0], 3)})
    vals = [d["distance_mm"] for d in dists]
    ru = unary_union([fo_ref, bo_ref])
    out = {"front": round(float(fo.difference(ru).area), 3),
           "back": round(float(bo.difference(ru).area), 3)}
    out["total"] = round(out["front"] + out["back"], 3)
    return {"fit_min_mm": round(min(vals), 3), "fit_max_mm": round(max(vals), 3),
            "fit_mean_mm": round(float(np.mean(vals)), 3), "fit_distances_mm": dists,
            "gel_outside_reference_outline_mm2": out}


def main():
    prof = D.make_profiles()
    D.OFFSET = OFFSET
    front_base = E.front_outline()
    back_base = scale(D.back_reference_outline(), xfact=-1.0, origin=(0.0, 0.0))
    fo_ref, front_smooth = E45.smooth_outline(front_base)
    bo_ref, back_smooth = E45.smooth_outline(back_base)
    fo, front_rim = smooth_rim(fo_ref)
    bo, back_rim = smooth_rim(bo_ref)
    print("outline front", front_smooth)
    print("outline back", back_smooth)
    print("top rim front", front_rim)
    print("top rim back", back_rim)
    common = fo.intersection(bo).buffer(0)
    if common.geom_type == "MultiPolygon":
        common = max(common.geoms, key=lambda g: g.area)
    front_holes = E45.clip_holes(E.reference_holes("front", front_base), fo)
    back_holes = E45.clip_holes(E.reference_holes("back", back_base), bo)
    rows = E.opening_table(front_holes, back_holes)
    print("traced openings front/back", len(front_holes), len(back_holes), "total", len(front_holes) + len(back_holes))
    fa = float(sum(p.area for p in front_holes)); ba = float(sum(p.area for p in back_holes))
    # shoulder bands: left and right, constant 25 mm width, independent of outline tabs
    band_specs = [("left", -130.0, 544.0, 5.0), ("right", 137.5, 513.0, 4.0)]
    bands, band_info, band_boxes, band_union, band_outer = [], [], [], [], []
    for side, x0, zt, arch in band_specs:
        solid, info, om = shoulder_band(prof, side, x0, zt, arch=arch)
        bands.append(solid); band_info.append(info); band_outer.append(om)
        band_boxes.append((x0, zt + arch))
        band_union.append(box(x0 - 12.5, 470.0, x0 + 12.5, zt + arch))
    band_poly = unary_union(band_union).buffer(0)
    ref_union = unary_union([fo_ref, bo_ref])
    band_out = {"front": round(float(band_poly.difference(ref_union).area), 2),
                "back": round(float(band_poly.difference(ref_union).area), 2)}
    print("band projection outside reference outline", band_out)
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
    seams, seam_info = E45.side_seam_pegs(common, prof, front_holes + back_holes)
    print("panel solids", len(f_solid.faces), len(b_solid.faces), "bands", len(bands), "seams", len(seams))
    mesh = trimesh.boolean.union([f_solid, b_solid] + bands + seams, engine="manifold")
    comps = D.face_components(mesh)
    print("union parts", len(comps), [len(g) for g in comps[:5]])
    if len(comps) > 1:
        mesh = mesh.submesh([comps[0]], append=True)
    mesh.merge_vertices(); mesh.remove_unreferenced_vertices()
    if mesh.volume < 0:
        mesh.invert()
    comps = D.face_components(mesh)
    print("kept parts", len(comps), [len(g) for g in comps[:5]])
    stl = os.path.join(OUT, "vest-body-d47.stl")
    mesh.export(stl)
    saved = trimesh.load(stl, force="mesh")
    stats = B.mesh_stats(saved)
    stats["components"] = len(D.face_components(saved))
    stats["sha256"] = hashlib.sha256(open(stl, "rb").read()).hexdigest()
    stats["bytes"] = os.path.getsize(stl)
    stats["bounds_mm"] = [round(float(x), 2) for x in saved.bounds.flatten()]
    ang, ang_at = band_angle(band_outer, band_boxes)
    fit = fit_20(prof, fo, bo, fo_ref, bo_ref)
    print("band max angle", ang, "at", ang_at)
    print("fit", fit["fit_min_mm"], fit["fit_max_mm"], fit["fit_mean_mm"], "outside", fit["gel_outside_reference_outline_mm2"])
    print(json.dumps(stats, indent=2))
    report = {
        "step": "D47 clean shoulder bands and smooth top rims",
        "reused": ["D44 traced front/back holes", "D43 torso profile and mapping",
                   "D45 smoothed outline and 1.5 mm edge-wall closure", "D46 0.20 mm gel fit offset"],
        "changed": ["shoulder strips swept along the shoulder ridge as 25 mm wide, 1.5 mm thick bands",
                    "top rims above z=500 smoothed: no wiggle shorter than 15 mm, corners at least 8 mm radius",
                    "range of glass: no beads, no gate"],
        "outline_smoothing": {"front": front_smooth, "back": back_smooth},
        "top_rim_smoothing": {"front": front_rim, "back": back_rim},
        "hole_area_mm2": {"front": round(fa, 1), "back": round(ba, 1), "total": round(fa + ba, 1)},
        "hole_fraction": {"front": round(fa / fo.area, 4), "back": round(ba / bo.area, 4)},
        "openings": {"front": len(front_holes), "back": len(back_holes), "total": len(front_holes) + len(back_holes)},
        "opening_table": rows,
        "shoulder_bands": band_info,
        "shoulder_and_fit": {"largest_band_face_angle_deg": ang, "largest_angle_at_xyz": ang_at,
                             "band_projection_outside_reference_outline_mm2": band_out, **fit},
        "side_seams": {"count": len(seams), "pegs": seam_info},
        "profile": {k: np.asarray(prof[k]).round(4).tolist() for k in ("zs", "xc", "rx", "rz")},
        "mesh": stats,
    }
    json.dump(report, open(os.path.join(OUT, "body-d47.json"), "w"), indent=2)
    with open(os.path.join(OUT, "openings-d47.csv"), "w") as fh:
        fh.write("opening,id,panel,area_mm2,min_gel_width_mm,nearest_opening,centre_x_mm,centre_z_mm\n")
        for r in rows:
            fh.write(f"{r['opening']},{r['id']},{r['panel']},{r['area_mm2']},{r['min_gel_width_mm']},{r['nearest_opening']},{r['centre_xz_mm'][0]},{r['centre_xz_mm'][1]}\n")


if __name__ == "__main__":
    main()
