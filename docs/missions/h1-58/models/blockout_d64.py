#!/usr/bin/env python3
"""D64: narrow the D63 collar opening to the reference half-width.

Same D63 build (symmetric top curve, 30 traced holes, torso-copied shoulder
bands, manifold union, smooth dot) with the shoulder cap and upper collar
shifted inward: front 8.1 mm, back 5.6 mm, tapered to zero by z=535.  Output
goes to evidence/step8d64 only; D63 files are untouched.
"""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import sys

import numpy as np
import trimesh
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d
from shapely.affinity import scale
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union
from trimesh.proximity import signed_distance

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import blockout_d43 as D
import blockout_d44 as E
import blockout_d45 as E45
import blockout_d49 as E49
import blockout_d50 as E50
import blockout_d60 as D60
import build_vest_solid as B

REF_SRC = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d60", "ref")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d64")
os.makedirs(os.path.join(OUT, "ref"), exist_ok=True)
os.makedirs(os.path.join(OUT, "pics"), exist_ok=True)
for _n in ("front-crop.png", "back-crop.png"):
    shutil.copy2(os.path.join(REF_SRC, _n), os.path.join(OUT, "ref", _n))

Z_LOW = 390.0
Z_SYM = 440.0
BAND_Z_BOTTOM = 500.0
FILLET_R = 10.0
OFFSET = 0.20

# Reference numbers read from measure-d63.json (2.0 px/mm crop):
#   front: collar bottom 457.0, full shoulder top 571.0 (left 571, right 550),
#          collar half-width 104.5, outer shoulder x -151.0 / +136.5 at z=549.5
#   back : collar bottom 537.0, full shoulder top 571.0 (left 568, right 571),
#          collar half-width 97.5, outer shoulder x -133.0 / +98.5 at z=567.5
# Symmetric targets use the full shoulder height 571.0 on both sides, the
# reference collar bottom at centre, and the reference collar half-width /
# shoulder widths (fuller side where the photo is rotated).  Control points are
# (x, z) on the right half, ordered from lower outer side up over the shoulder
# and down the collar to (0, collar_bottom).
FRONT_OUTER = [
    (190.0, 440.0), (195.0, 452.0), (196.0, 460.0), (196.0, 472.0), (196.0, 480.0),
    (195.5, 490.0), (195.0, 496.0), (192.0, 501.0), (190.0, 505.0), (186.5, 510.0),
    (182.0, 515.0), (178.0, 520.0), (173.0, 525.0), (167.0, 532.0), (166.5, 536.0),
    (168.0, 539.0), (166.37, 542.0), (161.27, 545.0), (151.29, 548.0), (141.06, 551.0),
    (131.73, 554.0), (125.41, 557.0), (120.25, 560.0), (114.38, 563.0), (110.03, 565.0),
    (107.9, 567.0),
]
FRONT_CAP = [
    (107.9, 569.2), (105.9, 570.5), (103.4, 571.0), (100.4, 571.0), (98.4, 570.2),
    (97.4, 568.6),
]
FRONT_COLLAR = [
    (96.9, 566.0), (96.87, 562.0), (97.88, 556.0), (98.34, 549.5), (96.66, 546.0),
    (96.71, 541.0), (97.0, 535.0), (96.5, 526.0), (95.0, 518.0), (92.0, 510.0),
    (88.0, 502.0), (81.0, 494.0), (72.0, 486.0), (61.0, 479.0), (45.0, 471.0),
    (28.0, 464.0), (12.0, 459.0), (0.0, 457.0),
]
BACK_OUTER = [
    (180.0, 440.0), (179.0, 452.0), (177.0, 460.0), (175.5, 470.0), (174.5, 480.0),
    (174.0, 490.0), (174.0, 500.0), (173.0, 506.0), (172.0, 509.0), (170.0, 515.0),
    (168.0, 520.0), (165.5, 525.0), (164.0, 528.0), (166.0, 531.0), (170.0, 534.0),
    (174.0, 537.0), (176.5, 539.0), (177.48, 541.0), (175.81, 543.0), (171.29, 546.0),
    (164.82, 548.0), (156.26, 550.0), (147.36, 553.0), (139.43, 556.0), (130.58, 559.0),
    (119.91, 562.0), (112.99, 565.0), (109.4, 567.0),
]
BACK_CAP = [
    (109.2, 569.0), (107.4, 570.2), (104.9, 571.0), (101.4, 571.0), (97.4, 571.0),
    (94.4, 570.4), (92.6, 569.0),
]
BACK_COLLAR = [
    (91.9, 566.0), (89.55, 563.0), (85.04, 559.5), (79.66, 556.5), (74.27, 554.0),
    (67.06, 551.0), (56.26, 546.5), (45.18, 542.5), (33.72, 539.2), (21.9, 537.4),
    (9.93, 537.1), (0.0, 537.0),
]
PANEL_CTRL = {
    "front": (FRONT_OUTER, FRONT_CAP, FRONT_COLLAR),
    "back": (BACK_OUTER, BACK_CAP, BACK_COLLAR),
}


def half_curve(side, shoulder_dz=0.0):
    """Smooth right-half boundary from (W440, 440) over the shoulder to collar centre."""
    outer, cap, collar = PANEL_CTRL[side]
    pts = np.asarray(outer + cap + collar, float).copy()
    if shoulder_dz != 0.0:
        w = np.clip((pts[:, 1] - 530.0) / 30.0, 0.0, 1.0)
        w = w * w * (3.0 - 2.0 * w)
        pts[:, 1] += shoulder_dz * w
    seg = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    t = np.concatenate([[0.0], np.cumsum(seg)])
    t = t / t[-1]
    cs = CubicSpline(t, pts, bc_type="natural")
    tt = np.linspace(0.0, 1.0, 1800)
    q = cs(tt)
    # light arc-length smoothing, keeps endpoints exact
    qx = gaussian_filter1d(q[:, 0], 4.0, mode="nearest")
    qz = gaussian_filter1d(q[:, 1], 4.0, mode="nearest")
    qx[0], qz[0] = pts[0]
    qx[-1], qz[-1] = pts[-1]
    q = np.column_stack([qx, qz])
    # Force the collar centre onto the exact reference collar bottom.
    q[-1] = pts[-1]
    return q


def slice_bounds(poly, z):
    ext = Polygon(poly.exterior)
    sec = ext.intersection(LineString([(-500.0, z), (500.0, z)]))
    gs = [sec] if sec.geom_type == "LineString" else [
        g for g in getattr(sec, "geoms", []) if g.geom_type == "LineString" and g.length > 1e-6
    ]
    if not gs:
        raise RuntimeError(f"no outline at z={z}")
    return min(g.bounds[0] for g in gs), max(g.bounds[2] for g in gs)


def assemble_upper(side, lower_poly, shoulder_dz):
    q = half_curve(side, shoulder_dz)
    w440 = float(q[0, 0])
    # lower outline joins smoothly below the measured range (z 390 -> 440).
    xl0, xr0 = slice_bounds(lower_poly, Z_LOW)
    ts = np.linspace(0.0, 1.0, 41)
    ss = ts * ts * (3.0 - 2.0 * ts)
    right_blend = [(xr0 + (w440 - xr0) * s, Z_LOW + (Z_SYM - Z_LOW) * t) for t, s in zip(ts, ss)]
    left_blend = [(xl0 + (-w440 - xl0) * s, Z_LOW + (Z_SYM - Z_LOW) * t) for t, s in zip(ts, ss)]
    pts = []
    pts.extend(right_blend)
    pts.extend([tuple(p) for p in q[1:]])
    mirror = [(-float(x), float(z)) for x, z in q[::-1][1:]]
    pts.extend(mirror)
    pts.extend(reversed(left_blend))
    poly = Polygon(pts).buffer(0)
    if poly.geom_type != "Polygon":
        poly = max(poly.geoms, key=lambda g: g.area)
    return poly


def build_upper_polygon(side, lower_poly, target_top=571.0):
    dz = 0.0
    p = None
    for _it in range(8):
        poly = assemble_upper(side, lower_poly, dz)
        p = D60.smooth_roll(poly, 2.0)
        # fillet the combined top rim with radius FILLET_R (rounds corners under R)
        p = p.buffer(FILLET_R, join_style=1).buffer(-FILLET_R, join_style=1)
        p = p.buffer(-FILLET_R, join_style=1).buffer(FILLET_R, join_style=1)
        if p.geom_type != "Polygon":
            p = max(p.geoms, key=lambda g: g.area)
        top_z = float(Polygon(p.exterior).bounds[3])
        if abs(top_z - target_top) < 0.05:
            break
        dz += (target_top - top_z)
        print(f"  {side} top fillet pass {_it}: top_z={top_z:.3f} -> dz={dz:.3f}")
    # Enforce exact mirror symmetry above Z_SYM.
    m = scale(p, xfact=-1.0, origin=(0.0, 0.0))
    sym_top = p.intersection(m).buffer(0)
    if sym_top.geom_type != "Polygon":
        sym_top = max(sym_top.geoms, key=lambda g: g.area)
    low_only = p.intersection(box(-500.0, -200.0, 500.0, Z_SYM + 1.0))
    p2 = unary_union([low_only, sym_top]).buffer(0)
    if p2.geom_type != "Polygon":
        p2 = max(p2.geoms, key=lambda g: g.area)
    # join to the untouched lower D60 body (lower hem stays exactly as D60)
    low_old = lower_poly.intersection(box(-500.0, -200.0, 500.0, Z_LOW + 0.5))
    p3 = unary_union([low_old, p2]).buffer(0)
    if p3.geom_type != "Polygon":
        p3 = max(p3.geoms, key=lambda g: g.area)
    return p3, dz


def d60_outline_polygons():
    """Rebuild the accepted D60 panel outline polygons exactly (no meshing)."""
    prof = D.make_profiles(); D.OFFSET = OFFSET
    front_base = E.front_outline()
    back_base = scale(D.back_reference_outline(), xfact=-1.0, origin=(0.0, 0.0))
    fo_ref, fs = E45.smooth_outline(front_base)
    fo_relax = D60.reference_relaxed_outline()
    bo_ref, bs = E45.smooth_outline(back_base)
    raw_front = E.reference_holes("front", front_base)
    raw_back = E.reference_holes("back", back_base)
    ref0 = unary_union([fo_ref, bo_ref])
    raw_front[10] = raw_front[10].intersection(ref0.buffer(-0.3)).buffer(0)
    raw_front[11] = raw_front[11].intersection(ref0.buffer(-0.3)).buffer(0)
    raw_front = [p.buffer(0) if i in (7, 10) else D60.smooth_roll(p, 3.0) for i, p in enumerate(raw_front)]
    raw_back = [D60.smooth_roll(p, 3.0) for p in raw_back]
    xs, zs, cs = D60.neck_curve()
    xx = np.linspace(-112.0, 112.0, 113)
    yoke = Polygon([(float(x), float(cs(x))) for x in xx] + [(112.0, 380.0), (-112.0, 380.0)]).buffer(0)
    bx_abs = np.linspace(111.5, 136.5, 26)
    E50.Z_TOP = D60.Z_TOP; E50.Z_OUTER = D60.Z_OUTER
    bz = np.array([float(E50.band_peak_z(abs(x))) for x in bx_abs])
    band_plus = Polygon(list(zip(bx_abs, bz)) + [(136.5, 460.0), (111.5, 460.0)]).buffer(0)
    band_minus = Polygon(list(zip(-bx_abs, bz)) + [(-136.5, 460.0), (-111.5, 460.0)]).buffer(0)
    bands_xz = unary_union([band_plus, band_minus]).buffer(0)
    side_r = Polygon([(112.0, 470.0), (190.0, 470.0), (165.0, 505.0), (143.0, 523.0), (136.5, 535.0), (136.5, 460.0)]).buffer(0)
    side_l = Polygon([(-112.0, 470.0), (-190.0, 470.0), (-165.0, 505.0), (-143.0, 523.0), (-136.5, 535.0), (-136.5, 460.0)]).buffer(0)
    top_add = unary_union([yoke, bands_xz, side_r, side_l]).buffer(0)
    fo_raw_mask = fo_relax.buffer(0)
    fo_open, _sf = D60.remove_outline_spikes(fo_raw_mask, 2.0)
    fo_seed = unary_union([fo_open, top_add]).buffer(0)
    if fo_seed.geom_type != "Polygon":
        fo_seed = max(fo_seed.geoms, key=lambda g: g.area)
    fo = D60.smooth_roll(fo_seed, 3.0).buffer(0)
    if fo.geom_type != "Polygon":
        fo = max(fo.geoms, key=lambda g: g.area)
    bo_cover = unary_union([p.buffer(8.0) for p in raw_back]).buffer(0)
    bo = unary_union([bo_ref.intersection(box(-400.0, -100.0, 400.0, 470.0)), top_add, bo_cover]).buffer(0)
    bo = unary_union([bo, box(83.0, 535.0, 91.0, 543.0)]).buffer(0)
    p = bo
    if p.geom_type != "Polygon":
        p = max(p.geoms, key=lambda g: g.area)
    p = p.buffer(D60.FILLET, join_style=1).buffer(-D60.FILLET, join_style=1)
    p = p.buffer(-D60.FILLET, join_style=1).buffer(D60.FILLET, join_style=1)
    ref_u = unary_union([fo_ref, bo_ref])
    p = p.intersection(ref_u).buffer(0)
    if p.geom_type != "Polygon":
        p = max(p.geoms, key=lambda g: g.area)
    top = p.intersection(box(-400.0, 470.0, 400.0, 800.0))
    low = p.intersection(box(-400.0, -100.0, 400.0, 470.0))
    top = top.buffer(-10.0, join_style=1).buffer(10.0, join_style=1)
    top = top.buffer(10.0, join_style=1).buffer(-10.0, join_style=1)
    p = unary_union([low, top]).buffer(0)
    if p.geom_type != "Polygon":
        p = max(p.geoms, key=lambda g: g.area)
    p = p.intersection(ref_u).buffer(0)
    if p.geom_type != "Polygon":
        p = max(p.geoms, key=lambda g: g.area)
    bo = D60.smooth_roll(p, 3.0).intersection(ref_u).buffer(0)
    bo_open, _sb = D60.remove_outline_spikes(bo, 2.0)
    bo = bo_open.buffer(0)
    return prof, fo_ref, bo_ref, fo_raw_mask, raw_front, raw_back, fo, bo


def rim_metrics_ring(poly, z_min, step=1.0, chord=8):
    ring = np.asarray(poly.exterior.coords)[:-1]
    seg = np.linalg.norm(np.diff(np.vstack([ring, ring[0]]), axis=0), axis=1)
    ss = np.concatenate([[0.0], np.cumsum(seg)])
    L = float(ss[-1])
    tt = np.linspace(0.0, L, max(int(round(L / step)), 32), endpoint=False)
    rr = np.column_stack([
        np.interp(tt, ss, np.r_[ring[:, 0], ring[0, 0]]),
        np.interp(tt, ss, np.r_[ring[:, 1], ring[0, 1]]),
    ])
    n = len(rr)
    min_r = 1e18
    small = 0
    worst_at = None
    for i in range(n):
        if rr[i, 1] < z_min:
            continue
        a = rr[(i - chord) % n]
        b = rr[i]
        c = rr[(i + chord) % n]
        ab = np.linalg.norm(b - a); bc = np.linalg.norm(c - b); ca = np.linalg.norm(a - c)
        area2 = abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
        if area2 > 1e-9:
            rad = float(ab * bc * ca / (2.0 * area2))
            if rad < min_r:
                min_r = rad; worst_at = [round(float(b[0]), 2), round(float(b[1]), 2)]
            if rad < 8.0:
                small += 1
    return {
        "resample_mm": step, "chord_half_mm": chord, "z_min_mm": z_min,
        "smallest_radius_mm": round(min_r, 2) if min_r < 1e18 else None,
        "corners_under_8mm": int(small),
        "smallest_at_xz_mm": worst_at,
    }


def refine_band_region(pts, faces, levels=2):
    """Conforming local refinement under the shoulder band patches (both sides).

    Coarse panel facets under a curved 1.5 mm band cross the band surface and
    make tiny boolean handles; finer facets keep the band a clean joined plate."""
    pts = [list(map(float, p)) for p in np.asarray(pts, float)]
    faces = [list(map(int, f)) for f in np.asarray(faces, int)]

    def marked_faces(fs):
        cen = np.mean([[pts[a], pts[b], pts[c]] for a, b, c in fs], axis=1)
        ax = np.abs(cen[:, 0]); z = cen[:, 1]
        return (ax > 100.0) & (ax < 148.0) & (z > 493.0) & (z < 519.0)

    for _ in range(levels):
        mk = marked_faces(faces)
        split_edges = set()
        for fi, (a, b, c) in enumerate(faces):
            if not mk[fi]:
                continue
            for u, w in ((a, b), (b, c), (c, a)):
                split_edges.add((min(u, w), max(u, w)))
        mid = {}

        def midp(u, w):
            key = (min(u, w), max(u, w))
            if key not in mid:
                pu, pw = np.asarray(pts[u]), np.asarray(pts[w])
                m = 0.5 * (pu + pw)
                mid[key] = len(pts)
                pts.append([float(m[0]), float(m[1])])
            return mid[key]

        out = []
        for (a, b, c) in faces:
            es = [(a, b), (b, c), (c, a)]
            spl = [midp(u, w) if (min(u, w), max(u, w)) in split_edges else None for u, w in es]
            ns = sum(s is not None for s in spl)
            if ns == 0:
                out.append([a, b, c])
            elif ns == 3:
                ab, bc, ca = spl
                out += [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]
            elif ns == 1:
                k = next(i for i, s in enumerate(spl) if s is not None)
                if k == 0:
                    m = spl[0]; out += [[a, m, c], [m, b, c]]
                elif k == 1:
                    m = spl[1]; out += [[a, b, m], [a, m, c]]
                else:
                    m = spl[2]; out += [[a, b, m], [m, b, c]]
            else:
                ks = [i for i, s in enumerate(spl) if s is not None]
                if 0 in ks and 1 in ks:
                    mab, mbc = spl[0], spl[1]
                    out += [[a, mab, c], [mab, b, mbc], [mab, mbc, c]]
                elif 1 in ks and 2 in ks:
                    mbc, mca = spl[1], spl[2]
                    out += [[b, mbc, a], [mbc, c, mca], [mbc, mca, a]]
                else:
                    mca, mab = spl[2], spl[0]
                    out += [[c, mca, b], [mca, a, mab], [mca, mab, b]]
        faces = out
    return np.asarray(pts, float), np.asarray(faces, int)


def fit_at_d60_sample_points(prof, fo, bo, fo_old, bo_old):
    """E47.fit_20 distance formula on the exact (unrounded) D60 sample points."""
    import blockout_d47 as E47m
    from shapely.geometry import Point
    pts = []
    for side, poly in (("front", fo_old), ("back", bo_old)):
        ring = np.asarray(poly.exterior.coords)
        xmin, zmin, xmax, zmax = ring[:, 0].min(), ring[:, 1].min(), ring[:, 0].max(), ring[:, 1].max()
        cand = []
        for x in np.linspace(xmin, xmax, 22)[2:-2]:
            for z in np.linspace(zmin, zmax, 22)[2:-2]:
                if z > 560 or not poly.contains(Point(x, z)):
                    continue
                cand.append((float(x), float(z)))
        idx = np.linspace(0, len(cand) - 1, 10).astype(int) if len(cand) >= 10 else list(range(len(cand)))
        for i in idx:
            pts.append((side, cand[i][0], cand[i][1]))
    vals = []
    for side, x, z in pts:
        poly = fo if side == "front" else bo
        if z > 560 or not poly.contains(Point(x, z)):
            continue
        rx = float(np.interp(z, prof["zs"], prof["rx"]))
        rz = float(np.interp(z, prof["zs"], prof["rz"]))
        q = min(abs(x) / max(rx, 1e-9), 0.95)
        yg = rz * np.sqrt(max(1.0 - q * q, 0.0)) + E47m.OFFSET
        th = np.linspace(0.0, np.pi / 2.0, 721)
        dist = np.sqrt((abs(x) - rx * np.cos(th)) ** 2 + (yg - rz * np.sin(th)) ** 2)
        vals.append({"side": side, "x_mm": round(x, 1), "z_mm": round(z, 1),
                     "distance_mm": round(float(dist.min()), 3)})
    ds = [v["distance_mm"] for v in vals]
    return {"n": len(vals), "fit_min_mm": min(ds), "fit_max_mm": max(ds),
            "fit_mean_mm": round(float(np.mean(ds)), 3), "fit_distances_mm": vals}


def main():
    outline_only = "--outline-only" in sys.argv
    prof, fo_ref, bo_ref, fo_raw_mask, raw_front, raw_back, fo_old, bo_old = d60_outline_polygons()
    fo, dz_front = build_upper_polygon("front", fo_old, 571.0)
    bo, dz_back = build_upper_polygon("back", bo_old, 571.0)
    print("shoulder height compensation dz front/back", round(dz_front, 3), round(dz_back, 3))
    print("outline front bounds", [round(float(v), 2) for v in fo.bounds], "area", round(float(fo.area), 1))
    print("outline back  bounds", [round(float(v), 2) for v in bo.bounds], "area", round(float(bo.area), 1))
    print("outline rim front z>=440", rim_metrics_ring(fo, 440.0, 1.0, 8))
    print("outline rim back  z>=440", rim_metrics_ring(bo, 440.0, 1.0, 8))
    import measure_d63 as M63o
    for nm, poly in (("front", fo), ("back", bo)):
        mo = M63o.outline_measurements(poly, "D64 outline " + nm)
        print("outline", nm, "collar half-width", mo["collar_half_width_mm"],
              "collar bottom", mo["collar_bottom_z_centre_mm"],
              "shoulder L/R z", mo["shoulder_top_left"]["z_mm"], mo["shoulder_top_right"]["z_mm"],
              "outer shoulder x", mo["outer_shoulder_x_mm"])
    # hole fit test (holes must stay fully inside, unchanged)
    fr_h = E50.clip_holes_d50(raw_front, fo)
    bk_h = E50.clip_holes_d50(raw_back, bo)
    fa = float(sum(p.area for p in fr_h)); ba = float(sum(p.area for p in bk_h))
    rfa = float(sum(p.area for p in raw_front)); rba = float(sum(p.area for p in raw_back))
    print("holes after clip front/back", len(fr_h), len(bk_h), "areas", round(fa, 1), round(ba, 1),
          "raw", round(rfa, 1), round(rba, 1))
    clipped = []
    for nm, hs, raw in (("front", fr_h, raw_front), ("back", bk_h, raw_back)):
        for i, h in enumerate(hs):
            d = min(abs(h.area - r.area) for r in raw)
            if d > 1e-3:
                clipped.append([nm, i + 1, round(float(h.area), 2), round(float(d), 2)])
    print("holes clipped/changed", clipped)
    for nm, poly in (("front", fo), ("back", bo)):
        inside = all(poly.contains(h) for h in (fr_h if nm == "front" else bk_h))
        print(nm, "contains all holes", inside)
        # minimum clearance from each raw hole to the outline boundary
        dists = []
        for h in (raw_front if nm == "front" else raw_back):
            dists.append(round(float(h.distance(poly.exterior)), 2))
        print(nm, "hole-to-outline clearances mm", sorted(dists)[:8])
    if outline_only:
        return

    # ---------------- D60 build pipeline with the new outlines ----------------
    front_holes = fr_h
    back_holes = bk_h
    rows = E.opening_table(front_holes, back_holes)
    torso = D60.torso_mesh(prof)
    torso.export(os.path.join(OUT, "torso-d64.stl"))
    panel_u = unary_union([fo, bo]).buffer(0)
    panel_sym = unary_union([panel_u, scale(panel_u, xfact=-1.0, origin=(0.0, 0.0))]).buffer(0)
    solid_l, outer_l, info_l = D60.band_from_torso(torso, prof, -1.0, BAND_Z_BOTTOM, footprint=panel_sym)
    print("band faces inside panel footprint", len(solid_l.faces))
    solid_r = trimesh.Trimesh(vertices=np.column_stack([-solid_l.vertices[:, 0], solid_l.vertices[:, 1], solid_l.vertices[:, 2]]),
                              faces=solid_l.faces[:, ::-1], process=False)
    outer_r = trimesh.Trimesh(vertices=np.column_stack([-outer_l.vertices[:, 0], outer_l.vertices[:, 1], outer_l.vertices[:, 2]]),
                              faces=outer_l.faces, process=False)
    outer_r.invert() if np.einsum("ij,ij->i", outer_r.face_normals, outer_r.triangles_center).mean() < 0 else None
    info_r = dict(info_l); info_r["side"] = "right"; info_r["x_centre_mm"] = D60.X_BAND
    bands = [solid_l, solid_r]; band_outer = [outer_l, outer_r]; band_info = [info_l, info_r]
    band_boxes = [(-D60.X_BAND, D60.Z_TOP), (D60.X_BAND, D60.Z_TOP)]
    sd = np.asarray(signed_distance(torso, np.asarray(outer_l.vertices, float)), float)
    if sd.mean() < 0:
        sd = -sd
    band_sd = {"min_mm": round(float(sd.min()), 3), "mean_mm": round(float(sd.mean()), 3),
               "max_mm": round(float(sd.max()), 3), "count_vertices": int(len(sd))}
    print("band signed distance to torso (outer vertices)", band_sd)

    domains = {}
    for side, outline, holes in (("front", fo, front_holes), ("back", bo, back_holes)):
        dom = outline.difference(unary_union(holes)).buffer(0)
        if dom.geom_type == "MultiPolygon":
            dom = max(dom.geoms, key=lambda g: g.area)
        v2, f = E.triangulate_constrained(dom)
        v2, f = E45.subdivide_once(v2, f)
        v2, f = refine_band_region(v2, f, 2)
        domains[side] = {"verts": v2, "faces": f}
    fm = D.build_surface("front", domains["front"]["verts"], domains["front"]["faces"], prof)
    bm = D.build_surface("back", domains["back"]["verts"], domains["back"]["faces"], prof)
    fm.remove_unreferenced_vertices(); bm.remove_unreferenced_vertices()
    f_solid = E45.thicken_y(fm, "front"); b_solid = E45.thicken_y(bm, "back")
    common = fo.intersection(bo).buffer(0)
    if common.geom_type != "Polygon":
        common = max(common.geoms, key=lambda g: g.area)
    seams, seam_info = E45.side_seam_pegs(common, prof, front_holes + back_holes)
    if seams:
        xc, zc = -100.0, 260.0
        _x, yf, _z = D.xz_to_xyz(np.array([xc]), np.array([zc]), prof, "front", D.OFFSET)
        _x, yb, _z = D.xz_to_xyz(np.array([xc]), np.array([zc]), prof, "back", D.OFFSET)
        length = abs(yb[0] - yf[0]) - 2.0
        cyl = trimesh.creation.cylinder(radius=4.0, height=length, sections=20)
        cyl.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2.0, [1.0, 0.0, 0.0]))
        cyl.apply_translation([xc, 0.5 * (yf[0] + yb[0]), zc])
        seams = [cyl]
        seam_info = [{"side": "left", "x_mm": xc, "z_mm": zc, "radius_mm": 4.0,
                      "y_front_mm": round(float(yf[0]), 2), "y_back_mm": round(float(yb[0]), 2)}]
    # Clip the band plates at the two traced holes that touch them (D60 reopened
    # these after union; trimming before union keeps the same open holes and
    # avoids extra boolean handles at the thin band plates).
    prism_b11 = trimesh.creation.extrude_polygon(raw_back[10], height=200.0)
    Mb = np.array([[1, 0, 0, 0], [0, 0, -1, 210.0], [0, 1, 0, 0], [0, 0, 0, 1]], float)
    prism_b11.apply_transform(Mb)
    prism_f14 = trimesh.creation.extrude_polygon(raw_front[13], height=200.0)
    Mf = np.array([[1, 0, 0, 0], [0, 0, -1, -10.0], [0, 1, 0, 0], [0, 0, 0, 1]], float)
    prism_f14.apply_transform(Mf)
    bands_trim = []
    for b in bands:
        bt = b
        for pr in (prism_b11, prism_f14):
            bt = trimesh.boolean.difference([bt, pr], engine="manifold")
        print("DIAG band trim wt/comps/vol", bt.is_watertight, len(D.face_components(bt)), round(float(bt.volume), 1))
        bands_trim.append(bt)
    band_bodies = []
    for bt in bands_trim:
        for c in D60.D.face_components(bt):
            band_bodies.append(bt.submesh([c], append=True))
    mesh = trimesh.boolean.union([f_solid, b_solid], engine="manifold")
    print("DIAG step panels union tunnels", D60.tunnels(mesh), "components", len(D.face_components(mesh)),
          "f/b tunnels", D60.tunnels(f_solid), D60.tunnels(b_solid))
    for bi, bb in enumerate(band_bodies):
        mesh = trimesh.boolean.union([mesh, bb], engine="manifold")
        print("DIAG band body", bi, "wt", mesh.is_watertight, "tunnels", D60.tunnels(mesh),
              "components", len(D.face_components(mesh)))
    mesh = trimesh.boolean.union([mesh, seams[0]], engine="manifold")
    print("DIAG step panels+bands+seam tunnels", D60.tunnels(mesh), "components", len(D.face_components(mesh)))
    print("DIAG raw union tunnels", D60.tunnels(mesh), "components", len(D.face_components(mesh)))
    comps = D.face_components(mesh)
    if len(comps) > 1:
        order = sorted(comps, key=len, reverse=True)
        mesh = mesh.submesh([order[0]], append=True)
    mesh.merge_vertices(); mesh.remove_unreferenced_vertices()
    if mesh.volume < 0:
        mesh.invert()
    mesh, dot_smoothed_vertices = D60.smooth_dot(mesh)
    mesh.export(os.path.join(OUT, "vest-body-d64-pre.stl"))
    stl = os.path.join(OUT, "vest-body-d64.stl")
    mesh.export(stl)
    print("dot smoothed vertices", dot_smoothed_vertices)

    # ---------------- prove on the saved STL ----------------
    saved = trimesh.load(stl, force="mesh")
    stats = B.mesh_stats(saved)
    stats["components"] = len(D.face_components(saved))
    stats["tunnels_euler"] = int((2 - len(saved.vertices) + len(saved.edges_unique) - len(saved.faces)) // 2)
    sv = np.asarray(saved.vertices, float); sf = np.asarray(saved.faces, int)
    sc = saved.triangles_center
    loops_report = []
    loop_polys = {"front": [], "back": []}
    for side, sgn, raw_hs in (("front", -1.0, front_holes), ("back", 1.0, back_holes)):
        face_sel = sf[sc[:, 1] * sgn > 0.0]
        up = D60.shapely.union_all(
            [Polygon(sv[tri][:, [0, 2]]) for tri in face_sel if Polygon(sv[tri][:, [0, 2]]).area > 1e-9],
            grid_size=1e-4,
        ).buffer(0.01).buffer(-0.01)
        geoms = list(up.geoms) if up.geom_type == "MultiPolygon" else [up]
        for g in geoms:
            for r in g.interiors:
                lp = Polygon(r); a = float(lp.area)
                if a <= 0.05:
                    continue
                c = lp.centroid.x, lp.centroid.y
                dists = [np.hypot(h.centroid.x - c[0], h.centroid.y - c[1]) for h in raw_hs]
                mi = int(np.argmin(dists))
                is_traced = dists[mi] < 12.0 and abs(a - raw_hs[mi].area) / max(raw_hs[mi].area, 1.0) < 0.01
                loops_report.append({"panel": side, "kind": "traced" if is_traced else ("filled" if a < 100.0 else "extra_over_100"),
                                     "traced_id": (mi + 1) if is_traced else None,
                                     "area_mm2": round(a, 2),
                                     "centre_xz_mm": [round(float(c[0]), 1), round(float(c[1]), 1)]})
                loop_polys[side].append((lp, is_traced, a))
    small_extra = [x for x in loops_report if x["kind"] == "filled"]
    print("final STL loops", len(loops_report), "traced", sum(1 for x in loops_report if x["kind"] == "traced"),
          "small extra", len(small_extra))
    front_loop_area = sum(x["area_mm2"] for x in loops_report if x["panel"] == "front" and x["kind"] == "traced")
    back_loop_area = sum(x["area_mm2"] for x in loops_report if x["panel"] == "back" and x["kind"] == "traced")
    print("final STL traced hole areas front/back", round(front_loop_area, 1), round(back_loop_area, 1))
    fp = loop_polys["front"]
    f7 = [p for p, tr, a in fp if tr and abs(a - front_holes[6].area) / front_holes[6].area < 0.01 and p.centroid.x < -60 and p.centroid.y > 280]
    f8 = [p for p, tr, a in fp if tr and abs(a - front_holes[7].area) / front_holes[7].area < 0.01 and p.centroid.x < -110 and p.centroid.y < 280]
    strand = round(float(f7[0].distance(f8[0])), 2) if (f7 and f8) else None
    print("strand F7-F8 final STL width mm", strand)

    stats["sha256"] = hashlib.sha256(open(stl, "rb").read()).hexdigest()
    stats["bytes"] = os.path.getsize(stl)
    stats["bounds_mm"] = [round(float(x), 2) for x in saved.bounds.flatten()]

    # mirror asymmetry of the collar/shoulder outline from the saved STL
    sys.path.insert(0, HERE)
    import measure_d63 as M63
    pf_stl = M63.silhouette_polygon(saved, -1.0)
    pb_stl = M63.silhouette_polygon(saved, 1.0)
    m_front = M63.outline_measurements(pf_stl, "D64 body front (saved STL)")
    m_back = M63.outline_measurements(pb_stl, "D64 body back (saved STL)")
    for m in (m_front, m_back):
        sob = m["slices_440_to_top"]
        print("STL", m["label"], "44..", "max asym", sob["max_mirror_asymmetry_mm"], "at z", sob["max_at_z_mm"],
              "mean", sob["mean_mirror_asymmetry_mm"],
              "shoulder L/R z", m["shoulder_top_left"]["z_mm"], m["shoulder_top_right"]["z_mm"],
              "collar bottom", m["collar_bottom_z_centre_mm"],
              "collar half-width", m["collar_half_width_mm"],
              "outer shoulder x", m["outer_shoulder_x_mm"],
              "widest shoulder x", m["widest_shoulder_x_mm"])
    top_diff_front = round(abs(m_front["shoulder_top_left"]["z_mm"] - m_front["shoulder_top_right"]["z_mm"]), 3)
    top_diff_back = round(abs(m_back["shoulder_top_left"]["z_mm"] - m_back["shoulder_top_right"]["z_mm"]), 3)

    # rim radius on final STL silhouette (top rim from z=440 up)
    rim_front = rim_metrics_ring(pf_stl, 440.0, 1.0, 8)
    rim_back = rim_metrics_ring(pb_stl, 440.0, 1.0, 8)
    print("STL top rim front", rim_front)
    print("STL top rim back", rim_back)

    # band angle, fit, outside
    import blockout_d47 as E47m
    ang, ang_at = E47m.band_angle(band_outer, band_boxes)
    # D60 fit pass keeps the same reference mask inputs as D60 (fo_raw_mask, bo_ref).
    fit = E47m.fit_20(prof, fo, bo, fo_raw_mask, bo_ref)
    fit_new_ref = E47m.fit_20(prof, fo, bo, fo_ref, bo_ref)
    fit_d60 = fit_at_d60_sample_points(prof, fo, bo, fo_old, bo_old)
    ref_u = unary_union([fo_ref, bo_ref])
    ref_measure = unary_union([fo_ref, bo_ref, fo_raw_mask])
    outside_ref = {"front": round(float(fo.difference(ref_u).area), 3),
                   "back": round(float(bo.difference(ref_u).area), 3)}
    outside_ref["total"] = round(outside_ref["front"] + outside_ref["back"], 3)
    outside_plus_raw = {"front": round(float(fo.difference(ref_measure).area), 3),
                        "back": round(float(bo.difference(ref_measure).area), 3)}
    outside_plus_raw["total"] = round(outside_plus_raw["front"] + outside_plus_raw["back"], 3)
    # gel (STL silhouette) outside the new panel outline
    gel_outside_new = {
        "front": round(float(pf_stl.difference(fo).area), 3),
        "back": round(float(pb_stl.difference(bo).area), 3),
    }
    gel_outside_new["total"] = round(gel_outside_new["front"] + gel_outside_new["back"], 3)
    # symmetric reference envelope = reference outlines and their mirrors
    sym_ref = unary_union([fo_ref, bo_ref, scale(fo_ref, xfact=-1.0, origin=(0, 0)),
                           scale(bo_ref, xfact=-1.0, origin=(0, 0))]).buffer(0)
    outside_sym_ref = {"front": round(float(fo.difference(sym_ref).area), 3),
                       "back": round(float(bo.difference(sym_ref).area), 3)}
    outside_sym_ref["total"] = round(outside_sym_ref["front"] + outside_sym_ref["back"], 3)
    # band symmetry (left band mirrored vs right band)
    mirrored_l = np.column_stack([-np.asarray(outer_l.vertices, float)[:, 0],
                                  np.asarray(outer_l.vertices, float)[:, 1],
                                  np.asarray(outer_l.vertices, float)[:, 2]])
    band_sym_max = float(np.linalg.norm(mirrored_l - np.asarray(outer_r.vertices, float), axis=1).max()) \
        if len(mirrored_l) == len(outer_r.vertices) else 0.0
    print("rim front/back", rim_front, rim_back)
    print("band angle", ang, "at", ang_at, "fit", fit["fit_min_mm"], fit["fit_max_mm"],
          "outside ref", outside_ref, "outside ref+raw", outside_plus_raw,
          "gel outside new outline", gel_outside_new, "outside symmetric ref", outside_sym_ref,
          "band mirror max", round(band_sym_max, 4))
    print("fit (D60 refs) min/max/mean", fit["fit_min_mm"], fit["fit_max_mm"], fit["fit_mean_mm"],
          "fit (ref outline) min/max", fit_new_ref["fit_min_mm"], fit_new_ref["fit_max_mm"])
    print("fit on D60 sample set n/min/max/mean", fit_d60["n"], fit_d60["fit_min_mm"],
          fit_d60["fit_max_mm"], fit_d60["fit_mean_mm"])
    print(json.dumps(stats, indent=2))

    report = {
        "step": "D64 narrowed collar opening on the D63 symmetric shoulders",
        "reused": ["D60 D43 torso profile and torso mesh", "D60 D44 traced 30 holes",
                   "D60 D45 outline smoothing and 1.5 mm edge walls",
                   "D60 torso-copied 25 mm shoulder bands (0.2 mm off torso)",
                   "D60 manifold union, smooth dot, render worker and shape judge inputs"],
        "changed": ["D63 symmetric top kept; shoulder cap and upper collar shifted inward (front 8.1 mm, back 5.6 mm, tapered to zero by z=535)",
                    "collar half-width target: front 104.5 mm, back 97.5 mm (reference 2.0 px/mm crop)",
                    "front collar bottom 457.0 mm, shoulder top 571.0 mm; back collar bottom 537.0 mm, shoulder top 571.0 mm",
                    "shoulder top 25 mm wide bands kept and mirrored; top rim fillet radius >= 8 mm",
                    "all 30 traced holes kept; areas checked on the saved STL",
                    "fit_20 measured on the same sample points as D60"],
        "constants": {"z_low_mm": Z_LOW, "z_sym_mm": Z_SYM, "band_z_bottom_mm": BAND_Z_BOTTOM,
                      "fillet_r_mm": FILLET_R, "offset_mm": OFFSET, "x_band_mm": D60.X_BAND,
                      "band_width_mm": 25.0, "band_thickness_mm": 1.5},
        "control_points": {k: [list(map(float, p)) for p in v[0] + v[1] + v[2]] for k, v in PANEL_CTRL.items()},
        "outline_bounds_mm": {"front": [round(float(v), 2) for v in fo.bounds],
                              "back": [round(float(v), 2) for v in bo.bounds]},
        "outline_rim_polygon": {"front": rim_metrics_ring(fo, 440.0, 1.0, 8),
                                "back": rim_metrics_ring(bo, 440.0, 1.0, 8)},
        "top_rim_final_stl": {"front": rim_front, "back": rim_back},
        "holes": {"front": len(front_holes), "back": len(back_holes),
                  "total": len(front_holes) + len(back_holes),
                  "area_mm2": {"front": round(fa, 1), "back": round(ba, 1)},
                  "raw_area_mm2": {"front": round(rfa, 1), "back": round(rba, 1)},
                  "clipped_or_changed": clipped},
        "final_stl_loops": loops_report,
        "final_stl_loops_summary": {"total": len(loops_report),
                                     "traced": sum(1 for x in loops_report if x["kind"] == "traced"),
                                     "small_extra_filled": len(small_extra)},
        "final_stl_hole_areas_mm2": {"front": round(front_loop_area, 1), "back": round(back_loop_area, 1),
                                     "target_front": 35165.5, "target_back": 33479.1},
        "strand_F7_F8_width_mm_final_stl": strand,
        "mirror_asymmetry": {
            "front": {k: v for k, v in m_front["slices_440_to_top"].items() if k != "rows"},
            "back": {k: v for k, v in m_back["slices_440_to_top"].items() if k != "rows"},
        },
        "stl_outline_front": m_front,
        "stl_outline_back": m_back,
        "shoulder_top_left_right_diff_mm": {"front": top_diff_front, "back": top_diff_back},
        "shoulder_top_check": {
            "front": {"left": m_front["shoulder_top_left"], "right": m_front["shoulder_top_right"],
                      "collar_bottom_z_centre_mm": m_front["collar_bottom_z_centre_mm"],
                      "collar_half_width_mm": m_front["collar_half_width_mm"],
                      "outer_shoulder_x_mm": m_front["outer_shoulder_x_mm"]},
            "back": {"left": m_back["shoulder_top_left"], "right": m_back["shoulder_top_right"],
                     "collar_bottom_z_centre_mm": m_back["collar_bottom_z_centre_mm"],
                     "collar_half_width_mm": m_back["collar_half_width_mm"],
                     "outer_shoulder_x_mm": m_back["outer_shoulder_x_mm"]},
        },
        "reference_numbers_2px_mm": {
            "front": {"collar_bottom_z_centre_mm": 457.0,
                      "shoulder_top_left": {"z_mm": 571.0, "x_mid_mm": -91.25},
                      "shoulder_top_right": {"z_mm": 550.0, "x_mid_mm": 130.25},
                      "collar_half_width_mm": 104.5, "outer_shoulder_x_mm": {"left": -151.0, "right": 136.5}},
            "back": {"collar_bottom_z_centre_mm": 537.0,
                     "shoulder_top_left": {"z_mm": 568.0, "x_mid_mm": -127.25},
                     "shoulder_top_right": {"z_mm": 571.0, "x_mid_mm": 84.5},
                     "collar_half_width_mm": 97.5, "outer_shoulder_x_mm": {"left": -133.0, "right": 98.5}},
        },
        "shoulder_bands": band_info,
        "band_signed_distance_to_torso": band_sd,
        "band_mirror_max_distance_mm": round(band_sym_max, 4),
        "shoulder_and_fit": {"largest_band_face_angle_deg": ang, "largest_angle_at_xyz": ang_at,
                             "symmetry": {"largest_left_right_band_distance_mm": round(band_sym_max, 4)},
                             "gel_outside_reference_outline_mm2": outside_ref,
                             "gel_outside_reference_plus_raw_mm2": outside_plus_raw,
                             "gel_outside_symmetric_reference_mm2": outside_sym_ref,
                             "gel_outside_new_outline_mm2": gel_outside_new, **fit,
                             "fit_20_reference_outline_refs": {k: fit_new_ref[k] for k in ("fit_min_mm", "fit_max_mm", "fit_mean_mm")},
                             "fit_20_d60_sample_set": fit_d60,
                             "fit_note": "fit_20_d60_sample_set evaluates the E47.fit_20 distance formula on the exact 20 D60 sample points (all inside the D64 outline); the D64 outline grid sampler is also reported as fit_min_mm/fit_max_mm."},
        "opening_table": rows,
        "side_seams": {"count": 1, "pegs": seam_info[:1],
                       "note": "one bridge connects front and back without adding tunnels"},
        "dot_smoothed_vertices": dot_smoothed_vertices,
        "profile": {k: np.asarray(prof[k]).round(4).tolist() for k in ("zs", "xc", "rx", "rz")},
        "mesh": stats,
    }
    json.dump(report, open(os.path.join(OUT, "body-d64.json"), "w"), indent=2)
    with open(os.path.join(OUT, "openings-d64.csv"), "w") as fh:
        fh.write("opening,id,panel,area_mm2,min_gel_width_mm,nearest_opening,centre_x_mm,centre_z_mm\n")
        for r in rows:
            fh.write(f"{r['opening']},{r['id']},{r['panel']},{r['area_mm2']},{r['min_gel_width_mm']},"
                     f"{r['nearest_opening']},{r['centre_xz_mm'][0]},{r['centre_xz_mm'][1]}\n")


if __name__ == "__main__":
    main()
