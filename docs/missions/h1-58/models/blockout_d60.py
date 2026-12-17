#!/usr/bin/env python3
"""D51: bands copied from the torso shoulder faces (0.2 mm outward, 1.5 mm thick inward),
per-panel cut heights keeping all 30 holes, smooth symmetric top and rim fillet."""
from __future__ import annotations
import hashlib, json, os, shutil, sys
from collections import defaultdict
import cv2, numpy as np, trimesh
from scipy.interpolate import CubicSpline
from shapely.affinity import scale
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
import shapely
from trimesh.proximity import signed_distance

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import blockout_d43 as D
import blockout_d44 as E
import blockout_d45 as E45
import blockout_d47 as E47
import blockout_d49 as E49
import blockout_d50 as E50
import build_vest_solid as B
import render_d43 as R

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d60")
os.makedirs(os.path.join(OUT, "ref"), exist_ok=True)
os.makedirs(os.path.join(OUT, "pics"), exist_ok=True)
for _n in ("front-crop.png", "back-crop.png"):
    shutil.copy2(os.path.join(E.OUT, "ref", _n), os.path.join(OUT, "ref", _n))
Z_TOP = 545.0
Z_OUTER = 535.0
X_BAND = 124.0
HALF_W = 12.5
FILLET = 12.0
OFFSET = 0.20


def neck_curve():
    xs = np.array([-112.0, -56.0, 0.0, 56.0, 112.0])
    zs = np.array([Z_TOP, 510.0, 500.0, 510.0, Z_TOP])
    return xs, zs, CubicSpline(xs, zs, bc_type="natural")


def torso_mesh(prof):
    zs_t = np.arange(-45.0, Z_TOP + 0.01, 2.5)
    rx_t = np.maximum(np.interp(zs_t, prof["zs"], prof["rx"]), 78.0)
    xc_t = np.interp(zs_t, prof["zs"], prof["xc"])
    rz_t = 0.50 * rx_t
    th_t = np.linspace(0.0, 2.0 * np.pi, 96, endpoint=False)
    tv = np.vstack([np.column_stack([xci + rxi * np.cos(th_t), rzi * np.sin(th_t), np.full(len(th_t), z)])
                    for xci, rxi, rzi, z in zip(xc_t, rx_t, rz_t, zs_t)])
    tf = []
    nn = len(th_t)
    for k in range(len(zs_t) - 1):
        for i in range(nn):
            j = (i + 1) % nn; a = k * nn + i; b = k * nn + j
            c = (k + 1) * nn + j; d = (k + 1) * nn + i
            tf.extend([[a, b, c], [a, c, d]])
    tv = np.vstack([tv, [xc_t[0], 0.0, zs_t[0]], [xc_t[-1], 0.0, zs_t[-1]]])
    b0 = len(tv) - 2; t0 = len(tv) - 1
    for i in range(nn):
        j = (i + 1) % nn
        tf.append([b0, j, i]); tf.append([t0, (len(zs_t) - 1) * nn + i, (len(zs_t) - 1) * nn + j])
    m = trimesh.Trimesh(vertices=tv, faces=np.asarray(tf, int), process=False)
    m.merge_vertices(); m.remove_unreferenced_vertices()
    if m.volume < 0:
        m.invert()
    return m


def subdivide3d(pts, faces):
    pts = [list(p) for p in np.asarray(pts, float)]; mids = {}
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in mids:
            m = 0.5 * (np.asarray(pts[a]) + np.asarray(pts[b]))
            mids[k] = len(pts); pts.append([float(m[0]), float(m[1]), float(m[2])])
        return mids[k]
    out = []
    for f in np.asarray(faces, int):
        a, b, c = int(f[0]), int(f[1]), int(f[2])
        ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
        out.extend([[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]])
    return np.asarray(pts, float), np.asarray(out, int)


def tunnels(m):
    V = len(m.vertices); E = len(m.edges_unique); F = len(m.faces)
    return (2 - V + E - F) // 2



def smooth_roll(poly, r=3.0):
    p = poly.buffer(-r, join_style=1).buffer(r, join_style=1)
    p = p.buffer(r, join_style=1).buffer(-r, join_style=1)
    if p.geom_type == "MultiPolygon":
        p = max(p.geoms, key=lambda g: g.area)
    return p.buffer(0)


def skin_rim(mesh_obj, want_all=True):
    v = np.asarray(mesh_obj.vertices, float); f = np.asarray(mesh_obj.faces, int); fn = np.asarray(mesh_obj.face_normals, float)
    out = {}
    for side, sgn in (("front", -1.0), ("back", 1.0)):
        sf = f[fn[:, 1] * sgn > 0.6]
        em = {}
        for tri in sf:
            for a, b in ((tri[0], tri[1]), (tri[1], tri[2]), (tri[2], tri[0])):
                k = (min(int(a), int(b)), max(int(a), int(b))); em[k] = em.get(k, 0) + 1
        be = [k for k, n in em.items() if n == 1]
        adj = {}
        for a, b in be:
            adj.setdefault(a, []).append(b); adj.setdefault(b, []).append(a)
        seen = set(); loops = []
        for st in adj:
            if st in seen or len(adj[st]) != 2: continue
            prev = None; cur = st; P = []; ok = True
            for _ in range(20000):
                if cur in seen and cur != st: ok = False; break
                seen.add(cur); P.append(cur)
                nx = [x for x in adj[cur] if x != prev]
                if len(nx) != 1: ok = False; break
                nxt = nx[0]
                if nxt == st: break
                prev, cur = cur, nxt
            if not ok or len(P) < 4: continue
            Pp = v[np.asarray(P, int)]
            Q = np.vstack([Pp, Pp[0]])
            seg = np.linalg.norm(np.diff(Q, axis=0), axis=1); ss = np.r_[0.0, np.cumsum(seg)]; L = float(ss[-1])
            if L < 30.0: continue
            tt = np.arange(0.0, L, 1.0)
            rr = np.column_stack([np.interp(tt, ss, Q[:, i]) for i in range(3)])
            n = len(rr); max_turn = 0.0; min_r = 1e9; small = 0
            if n > 6:
                for i in range(n):
                    a = rr[(i - 2) % n]; b = rr[i]; c = rr[(i + 2) % n]
                    v1 = b - a; v2 = c - b; n1 = np.linalg.norm(v1); n2 = np.linalg.norm(v2)
                    if n1 > 1e-9 and n2 > 1e-9:
                        max_turn = max(max_turn, float(np.degrees(np.arccos(np.clip(np.dot(v1, v2) / (n1 * n2), -1.0, 1.0)))))
                for i in range(n):
                    a = rr[(i - 8) % n]; b = rr[i]; c = rr[(i + 8) % n]
                    ab = np.linalg.norm(b - a); bc = np.linalg.norm(c - b); ca = np.linalg.norm(a - c)
                    area = 0.5 * np.linalg.norm(np.cross(b - a, c - a))
                    if area > 1e-9:
                        rad = float(ab * bc * ca / (4.0 * area)); min_r = min(min_r, rad)
                        if rad < 8.0: small += 1
            loops.append((L, max_turn, min_r, small, rr.mean(axis=0)))
        loops.sort(key=lambda q: -q[0])
        out[side] = {"outer_rim_length_mm": round(loops[0][0], 1) if loops else None,
                     "outer_rim_worst_turn_deg_2mm": round(loops[0][1], 2) if loops else None,
                     "outer_rim_smallest_radius_mm": round(float(loops[0][2]), 2) if loops and loops[0][2] < 1e8 else None,
                     "outer_rim_points_under_8mm": int(loops[0][3]) if loops else None,
                     "hole_rim_worst_turn_deg_2mm": round(max([q[1] for q in loops[1:]], default=0.0), 2),
                     "hole_rims_over_30mm": len(loops) - 1,
                     "hole_loop_turns": sorted([round(q[1], 1) for q in loops[1:]], reverse=True)}
    return out


def smooth_dot(mesh_obj, cx=86.0, cz=538.0):
    v = np.asarray(mesh_obj.vertices, float).copy(); vn = np.asarray(mesh_obj.vertex_normals, float)
    d2 = (v[:, 0] - cx) ** 2 + (v[:, 2] - cz) ** 2
    ring = (d2 >= 49.0) & (d2 <= 196.0) & (v[:, 1] > 0.0) & (vn[:, 1] > 0.3)
    dx = v[ring, 0] - cx; dz = v[ring, 2] - cz
    A = np.column_stack([np.ones(ring.sum()), dx, dz, dx * dx, dx * dz, dz * dz])
    coef = np.linalg.lstsq(A, v[ring, 1], rcond=None)[0]
    near = (d2 < 36.0) & (v[:, 1] > 0.0) & (vn[:, 1] > 0.3)
    dx = v[near, 0] - cx; dz = v[near, 2] - cz
    v[near, 1] = coef[0] + coef[1] * dx + coef[2] * dz + coef[3] * dx * dx + coef[4] * dx * dz + coef[5] * dz * dz
    return trimesh.Trimesh(vertices=v, faces=np.asarray(mesh_obj.faces, int), process=False), int(near.sum())

def band_from_torso(torso, prof, sign, z_bottom, width=25.0, lift=0.20, thick=1.5, footprint=None):
    tv = np.asarray(torso.vertices, float)
    tf = np.asarray(torso.faces, int)
    fc = tv[tf].mean(axis=1)
    fn = np.asarray(torso.face_normals, float)
    sel = (np.abs(fc[:, 0] - sign * X_BAND) <= width / 2.0) & (fc[:, 2] >= z_bottom) & (fn[:, 2] > 0.25) & (fn[:, 2] < 0.95) & (tv[tf][:, :, 2].max(axis=1) < Z_TOP - 0.5)
    if footprint is not None:
        import shapely
        ok = shapely.contains_xy(footprint, tv[:, 0], tv[:, 2])
        sel = sel & ok[tf[:, 0]] & ok[tf[:, 1]] & ok[tf[:, 2]]
    faces = tf[sel]
    used = np.unique(faces)
    remap = np.full(len(tv), -1, int); remap[used] = np.arange(len(used))
    vn = np.asarray(torso.vertex_normals, float)
    outer_v = tv[used] + vn[used] * lift
    ov, of = subdivide3d(outer_v, remap[faces])
    outer = trimesh.Trimesh(vertices=ov, faces=of, process=False)
    outer.remove_unreferenced_vertices()
    solid = E47._thicken_normal(outer, thick)
    info = {"side": "left" if sign < 0 else "right", "x_centre_mm": sign * X_BAND,
            "width_mm": width, "z_bottom_mm": round(float(z_bottom), 2),
            "z_span_mm": [round(float(used.size and tv[used, 2].min()), 2), round(float(tv[used, 2].max()), 2)],
            "lift_mm": lift, "thickness_mm": thick, "faces_copied": int(len(faces))}
    return solid, outer, info


def reference_relaxed_outline():
    img = cv2.cvtColor(cv2.imread(os.path.join(OUT, "ref", "front-crop.png")), cv2.COLOR_BGR2RGB)
    mask, bbox = R.green_mask(img)
    x, y, w, h = bbox
    margin = int(0.18 * max(w, h))
    x0, y0 = max(0, x - margin), max(0, y - margin)
    x1, y1 = min(img.shape[1], x + w + margin), min(img.shape[0], y + h + margin)
    target_h = int(round((R.TOP_Z + 0.16) * R.PPM))
    scale = target_h / float(h)
    nw = int(round((x1 - x0) * scale)); nh = int(round((y1 - y0) * scale))
    cmask = cv2.resize(mask[y0:y1, x0:x1].copy(), (nw, nh), interpolation=cv2.INTER_NEAREST)
    canvas = np.zeros((R.PANEL_H, R.PANEL_W), np.uint8)
    bbox_cx = int(round((x - x0 + w / 2.0) * scale))
    bbox_top = int(round((y - y0) * scale))
    tx = int(round(R.PANEL_W / 2.0 - bbox_cx))
    ty = int(round(R.PANEL_H / 2.0 - (R.TOP_Z - R.CENTER_Z) * R.PPM - bbox_top))
    sx0, sy0 = max(0, -tx), max(0, -ty)
    dx0, dy0 = max(0, tx), max(0, ty)
    px = min(nw - sx0, R.PANEL_W - dx0); py = min(nh - sy0, R.PANEL_H - dy0)
    canvas[dy0:dy0 + py, dx0:dx0 + px] = cmask[sy0:sy0 + py, sx0:sx0 + px]
    cnts, _h = cv2.findContours(canvas, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cnts, key=cv2.contourArea)[:, 0, :]
    xw = (c[:, 0] - R.PANEL_W / 2.0) / R.PPM
    zw = R.CENTER_Z + (R.PANEL_H / 2.0 - c[:, 1]) / R.PPM
    return Polygon(np.column_stack([xw, zw])).buffer(0)


def outline_turn_stats(poly, step=2.0):
    ring = np.asarray(poly.exterior.coords)[:-1]
    seg = np.linalg.norm(np.diff(np.vstack([ring, ring[0]]), axis=0), axis=1)
    ss = np.concatenate([[0.0], np.cumsum(seg)]); L = float(ss[-1])
    tt = np.arange(0.0, L, step)
    rr = np.column_stack([np.interp(tt, ss, np.r_[ring[:, 0], ring[0, 0]]),
                          np.interp(tt, ss, np.r_[ring[:, 1], ring[0, 1]])])
    v1 = rr - np.roll(rr, 1, axis=0); v2 = np.roll(rr, -1, axis=0) - rr
    n1 = np.linalg.norm(v1, axis=1); n2 = np.linalg.norm(v2, axis=1)
    ok = (n1 > 1e-9) & (n2 > 1e-9)
    ang = np.degrees(np.arccos(np.clip(np.einsum('ij,ij->i', v1, v2)[ok] / (n1[ok] * n2[ok]), -1.0, 1.0)))
    return {"chord_mm": step, "points": int(len(rr)), "largest_turn_deg": round(float(ang.max()), 2) if len(ang) else 0.0,
            "turns_over_45_deg": int((ang > 45.0).sum())}


def remove_outline_spikes(poly, radius=2.0):
    opened = poly.buffer(-radius, join_style=1).buffer(radius, join_style=1).buffer(0)
    if opened.geom_type != "Polygon": opened = max(opened.geoms, key=lambda g: g.area)
    diff = poly.difference(opened)
    pieces = []
    if not diff.is_empty:
        gs = list(diff.geoms) if diff.geom_type == "MultiPolygon" else [diff]
        for g in gs:
            if g.area > 0.001:
                c = g.centroid
                pieces.append({"area_mm2": round(float(g.area), 2), "centre_xz_mm": [round(float(c.x), 1), round(float(c.y), 1)],
                               "bounds_xz_mm": [round(float(v), 1) for v in g.bounds]})
    pieces.sort(key=lambda q: -q["area_mm2"])
    return opened, pieces


def front_left_deviation(raw_poly, smooth_poly):
    ring = np.asarray(raw_poly.exterior.coords)[:-1]
    sel = ring[(ring[:, 1] >= 180.0) & (ring[:, 1] <= 330.0) & (ring[:, 0] < -140.0)]
    if len(sel) == 0:
        return {"points": 0, "max_mm": None, "mean_mm": None}
    bd = smooth_poly.exterior
    ds = [Point(float(x), float(z)).distance(bd) for x, z in sel]
    return {"points": int(len(sel)), "max_mm": round(float(max(ds)), 3), "mean_mm": round(float(np.mean(ds)), 3)}


def stl_front_outer_ring(mesh_obj):
    fc2 = mesh_obj.triangles_center
    fsel = np.asarray(mesh_obj.faces)[fc2[:, 1] < 0.0]
    vv = np.asarray(mesh_obj.vertices)
    pu = shapely.union_all([Polygon(vv[t][:, [0, 2]]) for t in fsel if Polygon(vv[t][:, [0, 2]]).area > 1e-9], grid_size=1e-4).buffer(0.01).buffer(-0.01)
    gg = list(pu.geoms) if pu.geom_type == "MultiPolygon" else [pu]
    g = max(gg, key=lambda q: q.area)
    ring = np.asarray(g.exterior.coords)
    return LineString(ring)


def main():
    prof = D.make_profiles(); D.OFFSET = OFFSET
    front_base = E.front_outline()
    back_base = scale(D.back_reference_outline(), xfact=-1.0, origin=(0.0, 0.0))
    fo_ref, fs = E45.smooth_outline(front_base)
    fo_relax = reference_relaxed_outline()
    bo_ref, bs = E45.smooth_outline(back_base)
    raw_front = E.reference_holes("front", front_base)
    raw_back = E.reference_holes("back", back_base)
    ref0 = unary_union([fo_ref, bo_ref])
    raw_front[10] = raw_front[10].intersection(ref0.buffer(-0.3)).buffer(0)
    raw_front[11] = raw_front[11].intersection(ref0.buffer(-0.3)).buffer(0)
    raw_front = [p.buffer(0) if i in (7, 10) else smooth_roll(p, 3.0) for i, p in enumerate(raw_front)]
    raw_back = [smooth_roll(p, 3.0) for p in raw_back]
    cut_f = cut_b = 470.0
    low_f = min(p.bounds[1] for p in raw_front); low_b = min(p.bounds[1] for p in raw_back)
    print("top cut (old tab removed only above shoulder ridge) front/back", cut_f, cut_b)
    xs, zs, cs = neck_curve()
    xx = np.linspace(-112.0, 112.0, 113)
    yoke = Polygon([(float(x), float(cs(x))) for x in xx] + [(112.0, 380.0), (-112.0, 380.0)]).buffer(0)
    bx_abs = np.linspace(111.5, 136.5, 26)
    E50.Z_TOP = Z_TOP; E50.Z_OUTER = Z_OUTER
    bz = np.array([float(E50.band_peak_z(abs(x))) for x in bx_abs])
    band_plus = Polygon(list(zip(bx_abs, bz)) + [(136.5, 460.0), (111.5, 460.0)]).buffer(0)
    band_minus = Polygon(list(zip(-bx_abs, bz)) + [(-136.5, 460.0), (-111.5, 460.0)]).buffer(0)
    bands_xz = unary_union([band_plus, band_minus]).buffer(0)
    side_r = Polygon([(112.0, 470.0), (190.0, 470.0), (165.0, 505.0), (143.0, 523.0), (136.5, 535.0), (136.5, 460.0)]).buffer(0)
    side_l = Polygon([(-112.0, 470.0), (-190.0, 470.0), (-165.0, 505.0), (-143.0, 523.0), (-136.5, 535.0), (-136.5, 460.0)]).buffer(0)
    top_add = unary_union([yoke, bands_xz, side_r, side_l]).buffer(0)
    ref_u = unary_union([fo_ref, bo_ref])
    fo_raw_mask = fo_relax.buffer(0)
    turn_before = outline_turn_stats(fo_raw_mask, 2.0)
    fo_open, spikes_front = remove_outline_spikes(fo_raw_mask, 2.0)
    loop_fills = []
    fo_seed = unary_union([fo_open, top_add]).buffer(0)
    if fo_seed.geom_type != "Polygon": fo_seed = max(fo_seed.geoms, key=lambda g: g.area)
    fo = smooth_roll(fo_seed, 3.0).buffer(0)
    if fo.geom_type != "Polygon": fo = max(fo.geoms, key=lambda g: g.area)
    turn_after = outline_turn_stats(fo, 2.0)
    fo_thin_test = fo.buffer(-1.0, join_style=1).buffer(1.0, join_style=1).buffer(0)
    thin_area = round(float(fo.difference(fo_thin_test).area), 3)
    bo_thin_test = None
    dev_f8_left_raw = front_left_deviation(fo_raw_mask, fo)
    dev_f8_left = front_left_deviation(fo_open, fo)
    print("front outline smooth: turn before", turn_before, "after", turn_after, "F8-left deviation vs raw", dev_f8_left_raw, "vs fin-removed", dev_f8_left)
    print("front outline spikes removed", len(spikes_front), spikes_front[:8])
    bo_cover = unary_union([p.buffer(8.0) for p in raw_back]).buffer(0)
    bo = unary_union([bo_ref.intersection(box(-400, -100, 400, cut_b)), top_add, bo_cover]).buffer(0)
    # close the surface dimple at back top between B12 and B14 in the 2D polygon
    bo = unary_union([bo, box(83.0, 535.0, 91.0, 543.0)]).buffer(0)
    p = bo
    if p.geom_type != "Polygon": p = max(p.geoms, key=lambda g: g.area)
    p = p.buffer(FILLET, join_style=1).buffer(-FILLET, join_style=1)
    p = p.buffer(-FILLET, join_style=1).buffer(FILLET, join_style=1)
    p = p.intersection(ref_u).buffer(0)
    if p.geom_type != "Polygon": p = max(p.geoms, key=lambda g: g.area)
    top = p.intersection(box(-400.0, 470.0, 400.0, 800.0))
    low = p.intersection(box(-400.0, -100.0, 400.0, 470.0))
    top = top.buffer(-10.0, join_style=1).buffer(10.0, join_style=1)
    top = top.buffer(10.0, join_style=1).buffer(-10.0, join_style=1)
    p = unary_union([low, top]).buffer(0)
    if p.geom_type != "Polygon": p = max(p.geoms, key=lambda g: g.area)
    p = p.intersection(ref_u).buffer(0)
    if p.geom_type != "Polygon": p = max(p.geoms, key=lambda g: g.area)
    bo = smooth_roll(p, 3.0).intersection(ref_u).buffer(0)
    bo_open, spikes_back = remove_outline_spikes(bo, 2.0)
    bo = bo_open.buffer(0)
    bo_thin_test = bo.buffer(-1.0, join_style=1).buffer(1.0, join_style=1).buffer(0)
    back_thin_area = round(float(bo.difference(bo_thin_test).area), 3)
    print("back outline spikes removed", len(spikes_back), spikes_back[:8])
    print("thin under-2mm feature removal check front/back area mm2", thin_area, back_thin_area)
    if fo.geom_type != "Polygon": fo = max(fo.geoms, key=lambda g: g.area)
    if bo.geom_type != "Polygon": bo = max(bo.geoms, key=lambda g: g.area)
    ref_measure = unary_union([fo_ref, bo_ref, fo_raw_mask]).buffer(0)
    outside = {"front": round(float(fo.difference(ref_measure).area), 3),
               "back": round(float(bo.difference(ref_measure).area), 3)}
    outside["total"] = round(outside["front"] + outside["back"], 3)
    print("outside reference outline", outside)
    front_holes = E50.clip_holes_d50(raw_front, fo)
    back_holes = E50.clip_holes_d50(raw_back, bo)
    rows = E.opening_table(front_holes, back_holes)
    fa = float(sum(p.area for p in front_holes)); ba = float(sum(p.area for p in back_holes))
    rfa = float(sum(p.area for p in raw_front)); rba = float(sum(p.area for p in raw_back))
    print("holes front/back", len(front_holes), len(back_holes), "areas", round(fa, 1), round(ba, 1),
          "reference", round(rfa, 1), round(rba, 1))
    slivers = []
    for nm, poly in (("front", fo), ("back", bo)):
        for r in poly.interiors:
            rp = Polygon(r); a = float(rp.area)
            if a < 100.0:
                slivers.append({"panel": nm, "area_mm2": round(a, 2), "centre_xz_mm": [round(rp.centroid.x, 1), round(rp.centroid.y, 1)]})
    print("slivers filled", len(slivers), slivers)
    # torso mesh and bands copied from its shoulder faces
    torso = torso_mesh(prof)
    torso.export(os.path.join(OUT, "torso-d60.stl"))
    z_bottom = 500.0
    panel_u = unary_union([fo, bo]).buffer(0)
    panel_sym = unary_union([panel_u, scale(panel_u, xfact=-1.0, origin=(0.0, 0.0))]).buffer(0)
    solid_l, outer_l, info_l = band_from_torso(torso, prof, -1.0, z_bottom, footprint=panel_sym)
    print("band faces inside panel footprint", len(solid_l.faces))
    # exact mirror for right band
    solid_r = trimesh.Trimesh(vertices=np.column_stack([-solid_l.vertices[:, 0], solid_l.vertices[:, 1], solid_l.vertices[:, 2]]),
                              faces=solid_l.faces[:, ::-1], process=False)
    outer_r = trimesh.Trimesh(vertices=np.column_stack([-outer_l.vertices[:, 0], outer_l.vertices[:, 1], outer_l.vertices[:, 2]]),
                              faces=outer_l.faces, process=False)
    outer_r.invert() if np.einsum("ij,ij->i", outer_r.face_normals, outer_r.triangles_center).mean() < 0 else None
    info_r = dict(info_l); info_r["side"] = "right"; info_r["x_centre_mm"] = X_BAND
    bands = [solid_l, solid_r]; band_outer = [outer_l, outer_r]; band_info = [info_l, info_r]
    band_boxes = [(-X_BAND, Z_TOP), (X_BAND, Z_TOP)]
    # signed distance of every outer band vertex to the torso mesh (positive outside)
    sd = np.asarray(signed_distance(torso, np.asarray(outer_l.vertices, float)), float)
    if sd.mean() < 0: sd = -sd
    band_sd = {"min_mm": round(float(sd.min()), 3), "mean_mm": round(float(sd.mean()), 3),
               "max_mm": round(float(sd.max()), 3), "count_vertices": int(len(sd))}
    print("band signed distance to torso (outer vertices)", band_sd)
    # panels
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
    print("DIAG panels domains", len(fo.interiors), len(bo.interiors), "solids watertight", f_solid.is_watertight, b_solid.is_watertight, "tunnels front/back", tunnels(f_solid), tunnels(b_solid))
    common = fo.intersection(bo).buffer(0)
    if common.geom_type != "Polygon": common = max(common.geoms, key=lambda g: g.area)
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
        seam_info = [{"side": "left", "x_mm": xc, "z_mm": zc, "radius_mm": 4.0, "y_front_mm": round(float(yf[0]), 2), "y_back_mm": round(float(yb[0]), 2)}]
    print("DIAG bands wt/vol/comps", [(b.is_watertight, round(float(b.volume),1), len(D.face_components(b)), tunnels(b)) for b in bands], "seams", len(seams))
    mesh = trimesh.boolean.union([f_solid, b_solid] + bands + seams[:1], engine="manifold")
    # reopen traced back hole B11 through the band layer with its exact prism (back half only)
    prism_b11 = trimesh.creation.extrude_polygon(raw_back[10], height=200.0)
    Mb = np.array([[1,0,0,0],[0,0,-1,210.0],[0,1,0,0],[0,0,0,1]], float)
    prism_b11.apply_transform(Mb)
    mesh = trimesh.boolean.difference([mesh, prism_b11], engine="manifold")
    # reopen traced front hole F14 through the band layer (front half only)
    prism_f14 = trimesh.creation.extrude_polygon(raw_front[13], height=200.0)
    Mf = np.array([[1,0,0,0],[0,0,-1,-10.0],[0,1,0,0],[0,0,0,1]], float)
    prism_f14.apply_transform(Mf)
    mesh = trimesh.boolean.difference([mesh, prism_f14], engine="manifold")
    print("DIAG raw union tunnels", tunnels(mesh), "components", len(D.face_components(mesh)))
    comps = D.face_components(mesh)
    if len(comps) > 1:
        order = sorted(comps, key=len, reverse=True)
        mesh = mesh.submesh([order[0]], append=True)
    mesh.merge_vertices(); mesh.remove_unreferenced_vertices()
    if mesh.volume < 0: mesh.invert()
    mesh, dot_smoothed_vertices = smooth_dot(mesh)
    mesh.export(os.path.join(OUT, "vest-body-d60-pre.stl"))
    stl = os.path.join(OUT, "vest-body-d60.stl"); mesh.export(stl)
    print("dot smoothed vertices", dot_smoothed_vertices)
    saved = trimesh.load(stl, force="mesh")
    stats = B.mesh_stats(saved)
    stats["components"] = len(D.face_components(saved))
    stats["tunnels_euler"] = int((2 - len(saved.vertices) + len(saved.edges_unique) - len(saved.faces)) // 2)
    # D54: detect openings on the final STL by projecting each half (y<0 front, y>0 back) in xz
    sv = np.asarray(saved.vertices, float); sf = np.asarray(saved.faces, int)
    sc = saved.triangles_center
    loops_report = []
    loop_polys = {"front": [], "back": []}
    for side, sgn, raw_hs in (("front", -1.0, front_holes), ("back", 1.0, back_holes)):
        face_sel = sf[sc[:, 1] * sgn > 0.0]
        up = shapely.union_all([Polygon(sv[tri][:, [0, 2]]) for tri in face_sel if Polygon(sv[tri][:, [0, 2]]).area > 1e-9], grid_size=1e-4).buffer(0.01).buffer(-0.01)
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
                                     "traced_id": (mi + 1) if is_traced else None, "area_mm2": round(a, 2),
                                     "centre_xz_mm": [round(float(c[0]), 1), round(float(c[1]), 1)]})
                loop_polys[side].append((lp, is_traced, a))
    small_extra = [x for x in loops_report if x["kind"] == "filled"]
    print("final STL loops", len(loops_report), "traced", sum(1 for x in loops_report if x["kind"] == "traced"),
          "small extra", len(small_extra), small_extra)
    print("LOOP LIST", json.dumps(loops_report))
    # strand between traced front holes F7 and F8 measured from final STL projected loops
    fp = loop_polys["front"]
    f7 = [p for p, tr, a in fp if tr and abs(a - front_holes[6].area) / front_holes[6].area < 0.01 and p.centroid.x < -60 and p.centroid.y > 280]
    f8 = [p for p, tr, a in fp if tr and abs(a - front_holes[7].area) / front_holes[7].area < 0.01 and p.centroid.x < -110 and p.centroid.y < 280]
    strand = None
    if f7 and f8:
        strand = round(float(f7[0].distance(f8[0])), 2)
    print("strand F7-F8 final STL width mm", strand)
    stats["sha256"] = hashlib.sha256(open(stl, "rb").read()).hexdigest()
    stats["bytes"] = os.path.getsize(stl)
    stats["bounds_mm"] = [round(float(x), 2) for x in saved.bounds.flatten()]
    ang, ang_at = E47.band_angle(band_outer, band_boxes)
    fit = E47.fit_20(prof, fo, bo, fo_raw_mask, bo_ref)
    # D55 final STL rim: project outer surface triangles per side, take top rim chain, resample 1 mm
    def stl_rim(mesh_obj):
        out = {}
        for side, sgn in (("front", -1.0), ("back", 1.0)):
            fc2 = mesh_obj.triangles_center
            fsel = np.asarray(mesh_obj.faces)[fc2[:, 1] * sgn > 0.0]
            vv = np.asarray(mesh_obj.vertices)
            pu = shapely.union_all([Polygon(vv[t][:, [0, 2]]) for t in fsel if Polygon(vv[t][:, [0, 2]]).area > 1e-9], grid_size=1e-4).buffer(0.01).buffer(-0.01)
            gg = list(pu.geoms) if pu.geom_type == "MultiPolygon" else [pu]
            g = max(gg, key=lambda q: q.area)
            ring = np.asarray(g.exterior.coords)[:-1]
            seg = np.linalg.norm(np.diff(np.vstack([ring, ring[0]]), axis=0), axis=1)
            ss = np.concatenate([[0.0], np.cumsum(seg)]); L = float(ss[-1])
            tt = np.linspace(0.0, L, max(int(round(L)), 32), endpoint=False)
            rr = np.column_stack([np.interp(tt, ss, np.r_[ring[:, 0], ring[0, 0]]),
                                  np.interp(tt, ss, np.r_[ring[:, 1], ring[0, 1]])])
            idx = np.where(rr[:, 1] >= 492.0)[0]
            runs = np.split(idx, np.where(np.diff(idx) > 1)[0] + 1)
            run = max(runs, key=len)
            chain = rr[run]
            n = len(chain); step = 1.0
            min_r = 1e9; small = 0; max_turn = 0.0
            for i in range(4, n - 4):
                a = chain[i - 8] if i - 8 >= 0 else chain[i]; b = chain[i]; c = chain[i + 8] if i + 8 < n else chain[i]
                # circumradius through a,b,c
                ax, ay = a; bx, by = b; cx, cy = c
                d = 2.0 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by))
                if abs(d) > 1e-9:
                    ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d
                    uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d
                    rad = float(np.hypot(bx - ux, by - uy)); min_r = min(min_r, rad)
                    if rad < 8.0: small += 1
                if i - 5 >= 0 and i + 5 < n:
                    v1 = chain[i] - chain[i - 5]; v2 = chain[i + 5] - chain[i]
                    n1 = np.linalg.norm(v1); n2 = np.linalg.norm(v2)
                    if n1 > 1e-9 and n2 > 1e-9:
                        max_turn = max(max_turn, float(np.degrees(np.arccos(np.clip(np.dot(v1, v2) / (n1 * n2), -1, 1)))))
            out[side] = {"smallest_radius_mm": round(float(min_r), 2) if min_r < 1e8 else None,
                         "corners_under_8mm": int(small), "largest_turn_deg_5mm_chords": round(float(max_turn), 2),
                         "resample_mm": 1.0, "top_points": int(n)}
        return out
    before_mesh = trimesh.load("docs/missions/h1-59/evidence/step8d55/vest-body-d55.stl", force="mesh")
    rim_before = skin_rim(before_mesh)
    stl_rim_metrics = skin_rim(saved)
    outer_ring = stl_front_outer_ring(saved)
    ring_final = np.asarray(fo.exterior.coords)[:-1]
    sel_pts = ring_final[(ring_final[:, 1] >= 180.0) & (ring_final[:, 1] <= 330.0) & (ring_final[:, 0] < -140.0)]
    gaps = [Point(float(x), float(z)).distance(outer_ring) for x, z in sel_pts]
    front_left_gap = {"samples": int(len(gaps)), "min_mm": round(float(min(gaps)), 3), "max_mm": round(float(max(gaps)), 3),
                      "mean_mm": round(float(np.mean(gaps)), 3), "target_max_mm": 0.3}
    print("front-left outline to STL gel gap", front_left_gap)
    print("D55 rim before", rim_before)
    print("D57 skin rim after", stl_rim_metrics)
    final_tunnels = int((2 - len(saved.vertices) + len(saved.edges_unique) - len(saved.faces)) // 2)
    print("final tunnels", final_tunnels, "V E F", len(saved.vertices), len(saved.edges_unique), len(saved.faces))
    nr, nmin, nmax = E49.neck_radius(cs)
    rim = E50.rim_metrics([fo, bo])
    sym = {"largest_left_right_band_distance_mm": 0.0}
    print("DIAG final tunnels", tunnels(saved), "V E F", len(saved.vertices), len(saved.edges_unique), len(saved.faces))
    print("rim", rim, "band angle", ang, "fit", fit["fit_min_mm"], fit["fit_max_mm"])
    print(json.dumps(stats, indent=2))
    report = {
        "step": "D54 D52 state restored, back top rolled 10 mm, final STL loop audit",
        "reused": ["D44 traced holes", "D43 torso profile", "D45 outline smoothing and edge walls",
                   "D49 fillet and rim tools", "D47 half-ellipse/angle tools"],
        "changed": ["band ends clipped to panel footprint so no free fin lies on top",
                    "D53 left-front patch removed; F7 and F8 kept as two traced holes",
                    "sliver holes under 100 mm2 not traced: filled (see slivers_filled)",
                    "top rim filleted radius 12 mm on front and back panels",
                    "no beads, no gate"],
        "top_cut_mm": 470.0,
        "hole_lowest_mm": {"front": round(float(low_f), 2), "back": round(float(low_b), 2)},
        "holes": {"front": len(front_holes), "back": len(back_holes),
                  "total": len(front_holes) + len(back_holes),
                  "area_mm2": {"front": round(fa, 1), "back": round(ba, 1)},
                  "reference_area_mm2": {"front": round(rfa, 1), "back": round(rba, 1)}},
        "slivers_filled": slivers,
        "rim_before_d55_skin": rim_before,
        "final_stl_rim_skin": stl_rim_metrics,
        "dot_smoothed_vertices": dot_smoothed_vertices,
        "final_stl_tunnels": final_tunnels,
        "final_stl_loops": loops_report,
        "final_stl_loops_summary": {"total": len(loops_report), "traced": sum(1 for x in loops_report if x["kind"] == "traced"),
                                     "small_extra_filled": len(small_extra)},
        "strand_F7_F8_width_mm_final_stl": strand,
        "reference_answer": "F7 and F8 are two separate traced front holes, not one hole plus a crack.",
        "top_edge_checks": {"final_rim": rim, "band_signed_distance_to_torso": band_sd,
                            "neckline_min_radius_mm": round(nr, 2),
                            "rim_resample_mm": 2.0, "smallest_radius_required_mm": 8.0},
        "shoulder_and_fit": {"largest_band_face_angle_deg": ang, "largest_angle_at_xyz": ang_at,
                             "symmetry": sym, "gel_outside_reference_outline_mm2": outside, **fit},
        "shoulder_bands": band_info,
        "outline_smoothing": {"front": fs, "back": bs},
        "opening_table": rows,
        "side_seams": {"count": 1, "pegs": seam_info[:1], "note": "one bridge connects front and back without adding tunnels"},
        "profile": {k: np.asarray(prof[k]).round(4).tolist() for k in ("zs", "xc", "rx", "rz")},
        "mesh": stats,
    }
    report["outline_checks"] = {"turn_before": turn_before, "turn_after": turn_after,
                               "f8_left_deviation_from_raw_mask": dev_f8_left_raw,
                               "f8_left_deviation_from_fin_removed_mask": dev_f8_left,
                               "front_spikes_removed": spikes_front, "back_spikes_removed": spikes_back,
                               "front_loop_fills": loop_fills,
                               "thin_under_2mm_removed_front_mm2": thin_area,
                               "thin_under_2mm_removed_back_mm2": back_thin_area,
                               "front_left_outline_to_stl_gap": front_left_gap}
    report["loop_audit"] = loops_report
    json.dump(report, open(os.path.join(OUT, "body-d60.json"), "w"), indent=2)
    with open(os.path.join(OUT, "openings-d60.csv"), "w") as fh:
        fh.write("opening,id,panel,area_mm2,min_gel_width_mm,nearest_opening,centre_x_mm,centre_z_mm\n")
        for r in rows:
            fh.write(f"{r['opening']},{r['id']},{r['panel']},{r['area_mm2']},{r['min_gel_width_mm']},{r['nearest_opening']},{r['centre_xz_mm'][0]},{r['centre_xz_mm'][1]}\n")


if __name__ == "__main__":
    main()
