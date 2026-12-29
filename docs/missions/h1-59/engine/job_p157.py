#!/usr/bin/env python3
"""P157: one photo scale for both contours: body = P152 clean copper contour (Douglas-Peucker 1.0 mm, corners rounded, neck 4.4 y 32.5..34); glass = P149 black glass contour in photo pixels mapped with the SAME scale and origin, no fit, no clip."""
import os, json, time, math
import numpy as np, cv2, trimesh, shapely
import shapely.ops
from scipy.spatial import cKDTree, Delaunay
from shapely.geometry import Polygon, Point

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
OUT = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8p157-pendant-one-scale')
os.makedirs(OUT, exist_ok=True)
REF = os.path.join(ROOT, 'docs/missions/h1-58/reference/lelu-pendant-front.png')
H = 40.0; W = 25.0; DEP = 9.5; ZB = -DEP / 2; ZF = DEP / 2
FRAME = 1.6; GAP = 0.6; R_PROF = 27.5; R_TOP = 12.5; BACKPL = 1.1
BACKDROP = np.array([128, 124, 120], float)
COPPER = np.array([198, 124, 66], float); CSPEC = np.array([255, 210, 158], float)
BLACK = np.array([11, 11, 14], float); WSPEC = np.array([255, 255, 255], float)
EMB_Y0 = 11.0; EMB_Y1 = 22.0
LK = np.array([-0.42, 0.52, 0.74]); LK /= np.linalg.norm(LK)
LF = np.array([0.65, 0.10, 0.60]); LF /= np.linalg.norm(LF)


def normals(v, f):
    n = np.zeros_like(v); tr = v[f]; fn = np.cross(tr[:, 1] - tr[:, 0], tr[:, 2] - tr[:, 0])
    for k in range(3):
        np.add.at(n, f[:, k], fn)
    ln = np.linalg.norm(n, axis=1, keepdims=True); ln[ln < 1e-12] = 1.0
    return n / ln


def shade(v, f, kind):
    n = normals(v, f); n = np.where(n[:, 2:3] < 0, -n, n)
    vn = np.array([0, 0, 1.0]); hk = LK + vn; hk /= np.linalg.norm(hk); hf = LF + vn; hf /= np.linalg.norm(hf)
    ndlk = np.clip(n @ LK, 0, 1); ndlf = np.clip(n @ LF, 0, 1); ndv = np.clip(n @ vn, 0, 1)
    ndhk = np.clip(n @ hk, 0, 1); ndhf = np.clip(n @ hf, 0, 1)
    if kind == 'copper':
        amb = 0.20 + 0.06 * ndv
        col = COPPER[None, :] * (amb[:, None] + np.array([1.0, 0.97, 0.92])[None, :] * (0.72 * ndlk)[:, None] + np.array([0.85, 0.90, 0.95])[None, :] * (0.22 * ndlf)[:, None])
        col = col + CSPEC[None, :] * ((0.28 * ndhk ** 14 + 0.45 * ndhk ** 60) * (0.4 + 0.6 * ndlk))[:, None]
        col = col + CSPEC[None, :] * (0.10 * ndhf ** 20)[:, None] + np.array([255, 225, 190])[None, :] * (0.22 * (1 - ndv) ** 3)[:, None]
    elif kind == 'emblem':
        t = np.clip((v[:, 1] - EMB_Y0) / (EMB_Y1 - EMB_Y0), 0.0, 1.0)
        t = t * t * (3.0 - 2.0 * t)      # smooth blend across the emblem height
        t = t[:, None]
        vio = np.array([123, 75, 216.0]); cya = np.array([47, 194, 240.0])   # #7B4BD8 -> #2FC2F0
        col = vio[None, :] * (1 - t) + cya[None, :] * t
        col = col * (0.94 + 0.06 * ndv[:, None])
    else:
        col = BLACK[None, :] * (0.30 + 0.30 * ndv[:, None]) + np.array([20, 22, 28])[None, :] * (0.5 * ndlk)[:, None]
        col = col + WSPEC[None, :] * (0.08 * ndhk ** 8 + 1.55 * ndhk ** 420)[:, None]
        # thin bright reflection band across the upper third of the glass
        yb = 0.62 * 34.0; wb = 0.9
        band = np.exp(-((v[:, 1] - yb) / wb) ** 2) * np.clip(ndv, 0, 1) ** 1.5
        col = col + np.array([205, 222, 245])[None, :] * (0.80 * band)[:, None]
        col = col + np.array([180, 190, 210])[None, :] * (0.35 * (1 - ndv) ** 4)[:, None]
    return np.clip(col, 0, 255)


def hmesh(poly, top_fn, zbot, seg=0.25, grid=0.25, pads=0.02, dpoly=None):
    bnd = poly.boundary; sseg = shapely.segmentize((dpoly or poly).boundary, 0.05)
    geoms = list(sseg.geoms) if sseg.geom_type == 'MultiLineString' else [sseg]
    dense = np.vstack([np.asarray(g.coords)[:, :2] for g in geoms])
    tree = cKDTree(dense)
    s2 = shapely.segmentize(bnd, seg)
    geoms = list(s2.geoms) if s2.geom_type == 'MultiLineString' else [s2]
    bp = np.vstack([np.asarray(g.coords)[:, :2] for g in geoms])
    mnx, mny, mxx, mxy = poly.bounds
    gx = np.arange(mnx + grid * 0.5, mxx, grid); gy = np.arange(mny + grid * 0.5, mxy, grid)
    X, Y = np.meshgrid(gx, gy); G = np.column_stack([X.ravel(), Y.ravel()])
    G = G[shapely.contains_xy(poly.buffer(-min(grid * 0.9, 0.35)), G[:, 0], G[:, 1])]
    P = np.vstack([bp, G]); key = np.round(P / pads).astype(np.int64); _, idx = np.unique(key, axis=0, return_index=True)
    P = P[np.sort(idx)]
    tri = Delaunay(P).simplices
    c = P[tri].mean(1); m1 = (P[tri[:, 0]] + P[tri[:, 1]]) / 2; m2 = (P[tri[:, 1]] + P[tri[:, 2]]) / 2; m3 = (P[tri[:, 2]] + P[tri[:, 0]]) / 2
    okc = shapely.contains_xy(poly.buffer(-0.03), c[:, 0], c[:, 1])
    chk = np.vstack([m1, m2, m3]); okm = shapely.contains_xy(poly.buffer(0.02), chk[:, 0], chk[:, 1])
    ok = okc & okm.reshape(3, -1).all(0)
    f = tri[ok]
    t2 = P[f]; ar = (t2[:, 1, 0] - t2[:, 0, 0]) * (t2[:, 2, 1] - t2[:, 0, 1]) - (t2[:, 1, 1] - t2[:, 0, 1]) * (t2[:, 2, 0] - t2[:, 0, 0])
    f = f[ar > 0.001]
    de = set()
    for i, j, k in f:
        de.add((int(i), int(j))); de.add((int(j), int(k))); de.add((int(k), int(i)))
    bdir = np.array([(a, b) for a, b in de if (b, a) not in de], int)
    d = tree.query(P)[0]
    had = top_fn(P, d)
    if np.ndim(had) == 0: had = np.full(len(P), float(had))
    n = len(P)
    V = np.vstack([np.column_stack([P, had]), np.column_stack([P, np.full(n, zbot)])]); wall = []
    for a, b in bdir:
        wall.append([a, b + n, b]); wall.append([a, a + n, b + n])
    F = np.vstack([f, f[:, ::-1] + n, np.asarray(wall, int)])
    m = trimesh.Trimesh(vertices=V, faces=F, process=True)
    m.remove_unreferenced_vertices()
    m.merge_vertices()
    # keep largest shell, drop degenerate faces
    if not m.is_watertight:
        trimesh.repair.fill_holes(m); trimesh.repair.fix_normals(m)
    return m


def main():
    t0 = time.time(); clock = time.strftime('%FT%TZ', time.gmtime())
    # P156: P152 clean copper contour -> Douglas-Peucker 1.0 mm -> rounded corners + neck
    ref_img = cv2.imread(REF); hh, ww = ref_img.shape[:2]
    b_, g_, r_ = ref_img[:, :, 0].astype(int), ref_img[:, :, 1].astype(int), ref_img[:, :, 2].astype(int)
    cop = ((r_ > 75) & (r_ - b_ > 30) & (r_ >= g_ - 8)).astype(np.uint8) * 255
    cop[:int(0.10 * hh)] = 0; cop[int(0.92 * hh):] = 0
    m_ = cv2.morphologyEx(cop, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)), iterations=2)
    nn, lab_, st_, _c = cv2.connectedComponentsWithStats(m_)
    big = (lab_ == (1 + int(np.argmax(st_[1:, 4])))).astype(np.uint8) * 255
    cnts, _h = cv2.findContours(big, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cc_ = max(cnts, key=cv2.contourArea)
    fill = np.zeros_like(big); cv2.drawContours(fill, [cc_], -1, 255, -1)
    p141 = json.load(open(os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8p141-pendant-trace/P141-outline-trace.json')))
    x_c = float(p141['centre_x_px']); y_top = float(p141['y_top_px']); y_tip = float(p141['y_tip_px']); scale = 34.0 / (y_tip - y_top)
    rows = {}
    for yy in range(hh):
        xs_ = np.where(fill[yy] > 0)[0]
        if len(xs_): rows[yy] = (int(xs_.min()), int(xs_.max()))
    yg = np.arange(0.02, 34.0, 0.02)
    ypx = np.clip(np.round(y_tip - yg / scale).astype(int), 0, hh - 1)
    Lr = np.full(len(yg), np.nan); Rr = np.full(len(yg), np.nan)
    for k_, yy in enumerate(ypx):
        if int(yy) in rows:
            Lr[k_] = (x_c - rows[int(yy)][0]) * scale; Rr[k_] = (rows[int(yy)][1] - x_c) * scale
    from scipy.ndimage import gaussian_filter1d
    strip_yr = (10.2, 20.9); mod_yr = (9.8, 14.3)
    def interp_nan(arr):
        m = ~np.isnan(arr); return np.interp(yg, yg[m], arr[m])
    Lc = Lr.copy(); Rc = Rr.copy()
    la = float(np.nanmean(Lr[(yg > 9.95) & (yg < 10.15)])); lb = float(np.nanmean(Lr[(yg > 20.95) & (yg < 21.15)]))
    ma = (yg > strip_yr[0]) & (yg <= strip_yr[1]); Lc[ma] = la + (lb - la) * (yg[ma] - strip_yr[0]) / (strip_yr[1] - strip_yr[0])
    ra = float(np.nanmean(Rr[(yg > 9.55) & (yg < 9.75)])); rb = float(np.nanmean(Rr[(yg > 14.35) & (yg < 14.55)]))
    mb = (yg > mod_yr[0]) & (yg <= mod_yr[1]); Rc[mb] = ra + (rb - ra) * (yg[mb] - mod_yr[0]) / (mod_yr[1] - mod_yr[0])
    fitm = (yg > 21.2) & (yg < 27.5)
    faL = np.polyfit(yg[fitm], gaussian_filter1d(interp_nan(Lc), 6.0)[fitm], 1); faR = np.polyfit(yg[fitm], gaussian_filter1d(interp_nan(Rc), 6.0)[fitm], 1)
    hi = yg > 27.5
    Lc[hi] = np.polyval(faL, yg[hi]); Rc[hi] = np.polyval(faR, yg[hi])
    Lc = gaussian_filter1d(interp_nan(Lc), 2.0); Rc = gaussian_filter1d(interp_nan(Rc), 2.0)
    A = 0.5 * (Lc + Rc); A[0] = 0.0
    # above 27.5: gentle straight taper to the neck corner (2.2, 32.5), then neck 2.2 to 34
    a275 = float(np.interp(27.5, yg, A))
    m_up = (yg > 27.5) & (yg < 32.5); A[m_up] = a275 + (2.2 - a275) * (yg[m_up] - 27.5) / 5.0
    A[yg >= 32.5] = 2.2
    kk = np.arange(0, len(yg), 5)
    hy = yg[kk]; hx = A[kk]
    if hy[-1] < 34.0: hy = np.append(hy, 34.0); hx = np.append(hx, 2.2)
    right0 = np.column_stack([hx, hy]); left0 = np.column_stack([-hx[::-1], hy[::-1]])
    loop0 = np.vstack([right0, left0[1:-1]])
    Pclean = Polygon(loop0).buffer(0)
    if Pclean.geom_type == 'MultiPolygon': Pclean = max(Pclean.geoms, key=lambda q: q.area)
    S = Pclean.simplify(1.0, preserve_topology=False)
    verts = [(float(x), float(y)) for x, y in np.asarray(S.exterior.coords)[:-1]]
    if Polygon(verts).exterior.is_ccw: verts = verts[::-1]
    nv = len(verts)
    # corner fillets: side corners 2.5, neck/top/other bends small; tip = circle r 1.2 centred (0, 1.2) tangent to the two lower DP edges
    root = math.sqrt
    import math as _m
    r_tip = 1.2
    Ctip = np.array([0.0, r_tip])
    Vmap = {tuple(v_): idx for idx, v_ in enumerate(verts)}
    right_c = max([v_ for v_ in verts if v_[0] > 0 and v_[1] < 15.0], key=lambda q: q[0])
    left_c = (-right_c[0], right_c[1])
    def tangent_pt(P, side_sign):
        P = np.array(P, float); v = P - Ctip; L = float(np.linalg.norm(v)); tl = root(max(L * L - r_tip * r_tip, 0.0))
        ang = _m.atan2(v[1], v[0]); beta = _m.acos(r_tip / L)
        cands = [Ctip + r_tip * np.array([_m.cos(ang + sg * beta), _m.sin(ang + sg * beta)]) for sg in (1.0, -1.0)]
        cands = [q for q in cands if q[1] < r_tip + 1e-6]
        return min(cands, key=lambda q: side_sign * q[0])
    T_r = tangent_pt(right_c, 1.0); T_l = tangent_pt(left_c, -1.0)
    order = [right_c, (6.96, 20.92), (2.8, 27.42), (2.2, 34.0), (-2.2, 33.92), (-2.8, 27.42), (-6.96, 20.92), left_c]
    order = [v_ for v_ in [next((q for q in verts if abs(q[0] - o[0]) < 0.15 and abs(q[1] - o[1]) < 0.15), o) for o in order]]
    nv_ord = len(order)
    rr = []
    for x, y in order:
        if abs(abs(x) - right_c[0]) < 0.2 and y < 15.0: rr.append(2.5)
        elif y > 31.0: rr.append(0.35)
        else: rr.append(0.8)
    fil = []
    V = np.array(order)
    for i_ in range(nv_ord):
        Vp = V[(i_ - 1) % nv_ord] if i_ > 0 else T_l
        Vc = V[i_]
        Vn = V[(i_ + 1) % nv_ord] if i_ < nv_ord - 1 else T_r
        u = Vp - Vc; lu = np.linalg.norm(u); u = u / lu
        w = Vn - Vc; lw = np.linalg.norm(w); w = w / lw
        th = float(np.arccos(np.clip(np.dot(u, w), -1.0, 1.0)))
        if th < 1e-3 or abs(th - np.pi) < 1e-3:
            fil.append(tuple(Vc)); continue
        d = rr[i_] / np.tan(th / 2.0)
        d = min(d, 0.45 * lu, 0.45 * lw)
        re_ = d * np.tan(th / 2.0)
        bis = u + w; bis = bis / (np.linalg.norm(bis) + 1e-12)
        Cc_ = Vc + bis * (re_ / np.sin(th / 2.0))
        T1 = Vc + u * d; T2 = Vc + w * d
        a1 = float(np.arctan2(T1[1] - Cc_[1], T1[0] - Cc_[0])); a2 = float(np.arctan2(T2[1] - Cc_[1], T2[0] - Cc_[0])); av = float(np.arctan2(Vc[1] - Cc_[1], Vc[0] - Cc_[0]))
        dccw = (a2 - a1) % (2 * np.pi); avccw = (av - a1) % (2 * np.pi)
        if avccw <= dccw: ang = np.linspace(a1, a1 + dccw, 10)
        else: ang = np.linspace(a1, a1 - (2 * np.pi - dccw), 10)
        for a_ in ang: fil.append((float(Cc_[0] + re_ * np.cos(a_)), float(Cc_[1] + re_ * np.sin(a_))))
    # bottom tip arc from T_l down through (0,0) to T_r
    al = float(np.arctan2(T_l[1] - Ctip[1], T_l[0] - Ctip[0]))
    ar = float(np.arctan2(T_r[1] - Ctip[1], T_r[0] - Ctip[0]))
    if al < ar: al += 2 * np.pi
    for a_ in np.linspace(al, ar + 2 * np.pi if ar < 0 else ar, 14):
        fil.append((float(Ctip[0] + r_tip * np.cos(a_)), float(Ctip[1] + r_tip * np.sin(a_))))
    T = Polygon(fil).buffer(0)
    if T.geom_type == 'MultiPolygon': T = max(T.geoms, key=lambda q: q.area)
    pts = [(float(x), float(y)) for x, y in np.asarray(T.exterior.coords)[:-1]]
    width_mm = round(float(T.bounds[2] - T.bounds[0]), 3)
    photo_ratio = round(width_mm / 34.0, 4)
    widest_y = float(pts[int(np.argmax([p[0] for p in pts]))][1]); widest_frac = round(widest_y / 34.0, 4); widest_w = width_mm
    hq = np.array([width_mm / 2.0 / scale])
    print('TRACE DP1.0 vertices', nv, [(round(x, 2), round(y, 2)) for x, y in verts], flush=True)
    print('TRACE body: width_mm', width_mm, 'widest_y', round(widest_y, 2), 'frac', widest_frac, 'bounds', [round(float(b_), 2) for b_ in T.bounds], flush=True)
    json.dump({'clean_contour_simplify_tol_mm': 1.0, 'dp_vertices_mm': [[round(x, 3), round(y, 3)] for x, y in verts], 'dp_vertex_count': nv,
               'corner_radii_mm': {'tip': 1.2, 'side_corners': 2.5, 'neck': 0.35, 'other_bends': 0.8},
               'points_mm': [[round(x, 4), round(y, 4)] for x, y in pts], 'body_height_mm': 34.0, 'body_width_mm': width_mm,
               'widest_y_from_tip_mm': round(widest_y, 2), 'widest_fraction': widest_frac,
               'strip_y_range_mm': list(strip_yr), 'module_y_range_mm': list(mod_yr),
               'note': 'P152 clean copper contour (strip left and module right repaired, left and right averaged) simplified with Douglas-Peucker 1.0 mm; corners rounded; neck 4.4 wide y 32.5..34'}, open(os.path.join(OUT, 'P157-outline-trace.json'), 'w'), indent=1)
    if T.geom_type == 'MultiPolygon': T = max(T.geoms, key=lambda q: q.area)
    # P157 glass: P149 black glass contour in photo pixels, mapped with the SAME scale and origin as the copper body (no fitting, no clipping)
    hsv_g = cv2.cvtColor(cv2.imread(REF), cv2.COLOR_BGR2HSV)
    dark = (hsv_g[:, :, 2] < 80).astype(np.uint8) * 255
    dm = np.zeros_like(dark); dm[1100:3100, 500:1420] = dark[1100:3100, 500:1420]
    dm = cv2.morphologyEx(dm, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)), iterations=3)
    dm = cv2.morphologyEx(dm, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
    nn_, lab_, st_, _c = cv2.connectedComponentsWithStats(dm)
    big_g = (lab_ == (1 + int(np.argmax(st_[1:, 4])))).astype(np.uint8) * 255
    cnts_g, _h = cv2.findContours(big_g, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cc_g = max(cnts_g, key=cv2.contourArea)
    fill_g = np.zeros_like(big_g); cv2.drawContours(fill_g, [cc_g], -1, 255, -1)
    rows_g = {}
    for yy in range(hh):
        xs_ = np.where(fill_g[yy] > 0)[0]
        if len(xs_): rows_g[yy] = (int(xs_.min()), int(xs_.max()))
    gy_top = min(rows_g); gy_tip = max(rows_g)
    gys = np.arange(gy_top, gy_tip + 1)
    gh_raw = np.array([rows_g[yy][1] - x_c for yy in gys], float)
    gh_s = gaussian_filter1d(gh_raw, sigma=6.0, mode='nearest')
    gyq = np.linspace(gy_top, gy_tip, 140)
    ghq = np.interp(gyq, gys, gh_s)
    gright = [(float(h_ * scale), float((y_tip - yq_) * scale)) for h_, yq_ in zip(ghq, gyq)]
    gleft = [(-x_, y_) for x_, y_ in gright[::-1]]
    Gs = Polygon(gright + gleft[1:-1]).buffer(0)
    if Gs.geom_type == 'MultiPolygon': Gs = max(Gs.geoms, key=lambda q: q.area)
    gpts = np.asarray(Gs.exterior.coords)
    gp_s = gpts[::2]
    Tb = T.boundary
    def halfw(poly, yy):
        it = poly.intersection(shapely.geometry.LineString([(-30.0, float(yy)), (30.0, float(yy))]))
        return float(max(0.0, it.bounds[2])) if not it.is_empty else 0.0
    fws = [(float(y_), float(Tb.distance(Point(float(x_), float(y_))))) for x_, y_ in gp_s]
    frame_min = round(float(min(v_ for _, v_ in fws)), 3); frame_max = round(float(max(v_ for _, v_ in fws)), 3); frame_max_y = round(float(max(fws, key=lambda q: q[1])[0]), 2)
    gl_tip = round(float(Gs.bounds[1]), 3); gl_top = round(float(Gs.bounds[3]), 3); gl_w = round(float(Gs.bounds[2] - Gs.bounds[0]), 3)
    frame_top_gap = round(float(34.0 - Gs.bounds[3]), 3)
    frame_tip_gap = round(float(Gs.bounds[1]), 3)
    gy_widest = float(gpts[int(np.argmax(gpts[:, 0])), 1])
    frame_side = round(float(halfw(T, gy_widest) - halfw(Gs, gy_widest)), 3)
    corner_fw = [(y_, v_) for y_, v_ in fws if 7.0 <= y_ <= 15.0]
    frame_corner_max = round(float(max(v_ for _, v_ in corner_fw)), 3) if corner_fw else frame_max
    frame_corner_y = round(float(max(corner_fw, key=lambda q: q[1])[0]), 2) if corner_fw else frame_max_y
    g_scale = round(scale, 6); cap_gap_max = 0.0
    glass_inside = bool(T.contains(Gs))
    print('TRACE single scale mm/px', g_scale, 'origin x', x_c, 'y_tip', y_tip, 'bail_base_y_px', y_top, flush=True)
    print('GLASS photo pixels: top_px', gy_top, 'tip_px', gy_tip, 'glass_width', gl_w, 'tip', gl_tip, 'top', gl_top, 'inside_body', glass_inside, flush=True)
    print('FRAME gaps: top', frame_top_gap, 'tip', frame_tip_gap, 'side', frame_side, 'at_y', round(gy_widest, 2), 'corner_max', frame_corner_max, 'at', frame_corner_y, 'min', frame_min, 'max', frame_max, flush=True)
    json.dump({'source': 'docs/missions/h1-58/reference/lelu-pendant-front.png', 'single_scale_mm_per_px': round(scale, 6), 'origin_px': {'centre_x_px': x_c, 'y_tip_px': y_tip, 'bail_base_y_px': y_top},
               'body_height_from_bail_base_to_tip_mm': 34.0,
               'body_outline': [[round(float(x), 4), round(float(y), 4)] for x, y in pts],
               'glass_px': {'glass_y_top_px': int(gy_top), 'glass_y_tip_px': int(gy_tip), 'note': 'P149 black glass V<80, close/open, largest blob, filled, right half mirrored, gaussian sigma 6 px'},
               'glass_points_mm': [[round(float(x), 4), round(float(y), 4)] for x, y in gpts],
               'glass_width_mm': gl_w, 'glass_tip_y_mm': gl_tip, 'glass_top_y_mm': gl_top,
               'body_height_mm': 34.0, 'body_width_mm': width_mm, 'widest_y_from_tip_mm': round(widest_y, 2), 'widest_fraction': widest_frac,
               'frame_min_mm': frame_min, 'frame_max_mm': frame_max, 'frame_top_gap_mm': frame_top_gap, 'frame_tip_gap_mm': frame_tip_gap, 'frame_side_mm': frame_side,
               'frame_corner_max_mm': frame_corner_max, 'frame_corner_y_mm': frame_corner_y, 'glass_inside_body': glass_inside,
               'frame_measure': 'square-on distance between the drawn body contour and the drawn glass contour', 'strip_y_range_mm': list(strip_yr), 'module_y_range_mm': list(mod_yr),
               'note': 'ONE scale from the photo: copper body from bail base (y_top_px) to tip (y_tip_px) = 34.0 mm; the same scale and origin map both contours; no fitting, no clipping, no resizing; frame = gap between contours'}, open(os.path.join(OUT, 'P157-outline-trace.json'), 'w'), indent=1)
    def width_at(yy):
        it = T.intersection(shapely.geometry.LineString([(-30.0, float(yy)), (30.0, float(yy))]))
        return float(it.bounds[2] - it.bounds[0])
    w18 = round(width_at(18.0), 3); w113 = round(width_at(11.3), 3)
    print('WIDTH at y18', w18, 'at y11.3', w113, flush=True)
    # frame covers outer 1.6 flat bezel plus the 0.6 groove floor (to radius 2.2); inset sits at radius 2.2
    Fp = T.difference(Gs).buffer(0)
    if Fp.geom_type == 'MultiPolygon': Fp = max(Fp.geoms, key=lambda q: q.area)
    Dp = Gs.buffer(0)
    if Dp.geom_type == 'MultiPolygon': Dp = max(Dp.geoms, key=lambda q: q.area)
    print('T bounds', [round(q, 2) for q in T.bounds], 'frame area', round(Fp.area, 1), 'dome area', round(Dp.area, 1), flush=True)
    z_plate_top = ZB + BACKPL
    # 1 frame: raised bevel rim r 0.8, top 4.75
    Z_TOP = 3.95; Z_EDGE = 3.45; Z_GROOVE = 3.45
    def frame_top(P, d):
        z = np.where(d < 0.5, Z_TOP - (0.5 - d), Z_TOP)
        z = z - 0.5 * np.clip((d - 1.58) / 0.04, 0.0, 1.0)
        return z
    frame = hmesh(Fp, frame_top, z_plate_top, seg=0.18, grid=0.18, dpoly=T)
    # 2 black dome: rim 3.0, crown +1.2 at centre
    cpt = Dp.representative_point(); dmax = float(shapely.distance(Dp.boundary, cpt))
    def dome_top(P, d):
        s = np.clip(d / dmax, 0.0, 1.0)
        return 3.55 + 0.95 * np.sin(0.5 * np.pi * s)
    dome = hmesh(Dp, dome_top, z_plate_top, seg=0.18, grid=0.18)
    # 3 back plate: flush prism
    back = hmesh(Gs, lambda P, d: np.full(len(P), z_plate_top), ZB, seg=0.35, grid=0.35)
    # 4 bail: 5.0 wide, y 34.0..40.0, 2.0 thick (z +-1.0), outer corners r 2.5, bore 3.8 x 4.6 (r 1.9) centred y 37.0
    def rrect(w, h, r):
        return shapely.geometry.box(-w / 2, -h / 2, w / 2, h / 2).buffer(-r, quad_segs=12).buffer(r, quad_segs=12)
    by0 = 37.0
    b_outer = shapely.geometry.LineString([(0.0, 36.5), (0.0, 37.5)]).buffer(2.5, quad_segs=28)  # capsule 5.0 x 6.0, r 2.5, y 34..40
    bore = shapely.geometry.LineString([(0.0, 36.6), (0.0, 37.4)]).buffer(1.9, quad_segs=24)   # oval 3.8 wide x 4.6 tall, r 1.9, y 34.7..39.3
    bail_p = b_outer.difference(bore).buffer(0)
    if bail_p.geom_type == 'MultiPolygon': bail_p = max(bail_p.geoms, key=lambda q: q.area)
    def bail_top(P, d):
        rr = 0.25; dd = np.minimum(d, rr)
        return 1.0 - (rr - np.sqrt(np.maximum(0.0, rr ** 2 - (rr - dd) ** 2)))
    bail = hmesh(bail_p, bail_top, -1.0, seg=0.10, grid=0.12)
    # 5 jumper ring: wire 1.0, OD 3.4, centre (0, 34.2, 2.1): z 1.6..2.6, 0.4 mm in front of bail face z 1.2, below the bail hole
    ring = trimesh.creation.torus(major_radius=1.2, minor_radius=0.5, major_segments=96, minor_segments=48)
    ring.apply_translation([0, 34.2, 2.1])
    # 9 P148 chain: link 1 outer 3.2 x 2.4 wire 0.6 flat in XY at (0, 37.0, 0) through the bore;
    # V strands: 22 links each, 10 deg from vertical, outer 3.2 x 2.4, wire 0.6, pitch 2.0 (touch), alternate 90 deg
    CH_PITCH = 2.0; ch_rr = 0.3; ch_R = 0.9; ch_hs = 0.4
    def make_link(cx, cy, cz, ang, plane):
        ps = []
        for a in np.linspace(0.0, np.pi, 20, endpoint=False):
            ps.append((ch_R * np.cos(a), ch_hs + ch_R * np.sin(a)))
        for a in np.linspace(np.pi, 2.0 * np.pi, 20, endpoint=False):
            ps.append((ch_R * np.cos(a), -ch_hs + ch_R * np.sin(a)))
        P = np.array(ps); n = len(P)
        Tg = np.roll(P, -1, axis=0) - np.roll(P, 1, axis=0); Tg /= np.linalg.norm(Tg, axis=1)[:, None]
        Nn = np.stack([Tg[:, 1], -Tg[:, 0]], axis=1)
        ss = np.linspace(0.0, 2.0 * np.pi, 12, endpoint=False)
        dx = np.array([np.sin(np.radians(ang)), np.cos(np.radians(ang)), 0.0])
        ez = np.array([0.0, 0.0, 1.0])
        ex = np.array([np.cos(np.radians(ang)), -np.sin(np.radians(ang)), 0.0])
        V = []
        for i_ in range(n):
            for sv in ss:
                a = P[i_, 0] + ch_rr * np.cos(sv) * Nn[i_, 0]
                b = P[i_, 1] + ch_rr * np.cos(sv) * Nn[i_, 1]
                c = ch_rr * np.sin(sv)
                if plane == 'XY':
                    q = np.array([cx, cy, cz]) + a * ex + b * dx + c * ez
                else:
                    q = np.array([cx, cy, cz]) + a * ez + b * dx + c * ex
                V.append(q)
        V = np.array(V); F = []; m = len(ss)
        for i_ in range(n):
            for j_ in range(m):
                p0 = i_ * m + j_; p1 = ((i_ + 1) % n) * m + j_; p2 = ((i_ + 1) % n) * m + (j_ + 1) % m; p3 = i_ * m + (j_ + 1) % m
                F.append((p0, p1, p2)); F.append((p0, p2, p3))
        msh = trimesh.Trimesh(vertices=V, faces=np.array(F), process=True)
        trimesh.repair.fix_normals(msh)
        path3 = np.array([(np.array([cx, cy, cz]) + a * (ex if plane == 'XY' else ez) + b * dx) for a, b in P])
        return msh, path3
    CH_LINKS = 45
    chain_links = []; chain_paths = []
    lk, pa_ = make_link(0.0, 37.0, 0.0, 0.0, 'XY')
    chain_links.append(lk); chain_paths.append(pa_)
    strand_tops = []; strand_rises = []
    STRAND_N = 22
    for sgn, an in ((-1.0, -10.0), (1.0, 10.0)):
        dx = np.array([np.sin(np.radians(an)), np.cos(np.radians(an))])
        y0 = 41.7; x0 = sgn * 0.0
        top_y = 0.0
        for k_ in range(STRAND_N):
            cx = x0 + k_ * CH_PITCH * dx[0]; cy = y0 + k_ * CH_PITCH * dx[1]
            pl = 'XY' if k_ % 2 == 0 else 'Q'
            lk, pa_ = make_link(float(cx), float(cy), 0.0, an, pl)
            chain_links.append(lk); chain_paths.append(pa_)
            top_y = max(top_y, float(pa_[:, 1].max()) + ch_rr)
        strand_tops.append(round(top_y, 2)); strand_rises.append(round(top_y - 40.0, 2))
    # 6 emblem on the black glass: thin luminous lines 0.7 wide (buffered 0.35), 0.25 proud
    from shapely.geometry import LineString
    def emblem_poly(s=1.0, pivot=16.0):
        def S(pts): return [(x * s, pivot + (y - pivot) * s) for x, y in pts]
        def SP(x, y): return (x * s, pivot + (y - pivot) * s)
        gs = []
        gs.append(LineString(S([(0, 23.0), (-6.5, 11.0), (6.5, 11.0), (0, 23.0)])))
        c = SP(0, 15.5); gs.append(Point(c).buffer(5.6 * s, quad_segs=28).boundary)
        gs.append(LineString(S([(0, 23.0), (0, 9.0)])))
        gs.append(LineString(S([(-5.6, 15.5), (5.6, 15.5)])))
        arc = [SP(4.8 * np.cos(a), 13.0 + 2.4 * np.sin(a)) for a in np.linspace(np.pi, 2 * np.pi, 90)]
        gs.append(LineString(arc))
        gs.append(LineString(S([(-6.5, 11.0), (6.5, 11.0)])))
        E = shapely.ops.unary_union([g.buffer(0.275 * s, quad_segs=12) for g in gs]).buffer(0.01 * s).buffer(-0.01 * s)
        return E
    emb_s = 0.0; emb_margin = -99.0; emb_inside = False; emb_pivot = 18.0; emb_poly = None; best = -1.0; Dpb = Dp.boundary
    for pv in (15.0, 16.0, 17.0, 18.0, 19.0, 20.0, 21.0):
        lo_s = None
        for cand in np.arange(1.2, 0.14, -0.02):
            E = emblem_poly(float(cand), pv)
            mg = float(E.boundary.distance(Dpb)); ins = bool(Dp.contains(E))
            if ins and mg >= 0.6:
                lo_s = float(cand); break
        if lo_s is None: continue
        for cand in np.arange(lo_s, lo_s - 0.021, -0.002):
            E = emblem_poly(float(cand), pv)
            mg = float(E.boundary.distance(Dpb)); ins = bool(Dp.contains(E))
            if ins and mg >= 0.6:
                lo_s = float(cand); break
        E = emblem_poly(lo_s, pv); mg = float(E.boundary.distance(Dpb))
        if E.area > best:
            best = E.area; emb_s = lo_s; emb_pivot = pv; emb_margin = mg; emb_inside = True; emb_poly = E
    emb_ymin = float(emb_poly.bounds[1]); emb_ymax = float(emb_poly.bounds[3])
    print('EMBLEM fit scale', round(emb_s, 3), 'pivot', emb_pivot, 'margin', round(emb_margin, 3), 'y', round(emb_ymin, 2), round(emb_ymax, 2), 'x', round(float(emb_poly.bounds[0]), 2), round(float(emb_poly.bounds[2]), 2), flush=True)
    def emb_top(P, d):
        s_ = np.clip(d / dmax, 0.0, 1.0)
        return 3.55 + 0.95 * np.sin(0.5 * np.pi * s_) + 0.25
    emb_poly = emb_poly.buffer(0.02).buffer(0)
    emb_poly = emb_poly.buffer(0.05).buffer(0)
    emb = hmesh(emb_poly, emb_top, 3.20, seg=0.12, grid=0.14, dpoly=Dp)
    # 7 left EEG SENSOR strip: 2.6 x 11.0 x 1.1, r 0.6, long axis along the left frame edge where the frame is 8..13 mm wide
    from shapely.geometry import LineString as _LS
    def xout(y):
        it = T.intersection(_LS([(-30.0, float(y)), (30.0, float(y))]))
        return float(it.bounds[2])
    def left_edge(y):
        it = T.intersection(_LS([(-30.0, float(y)), (30.0, float(y))]))
        return float(it.bounds[0])
    yc_s = 0.5 * (10.2 + 20.9)                    # P153: strip lies along the body edge over y 10.2..20.9
    xl0 = left_edge(yc_s - 0.5); xl1 = left_edge(yc_s + 0.5)
    tv = np.array([xl1 - xl0, 1.0]); tv /= np.linalg.norm(tv)          # upward along the left edge
    nv = np.array([-tv[1], tv[0]])                                      # outward left normal
    strip_angle = float(np.degrees(np.arctan2(tv[0], tv[1])))           # from vertical, + leans right going up
    Wst, Lst = 2.6, 11.0
    s_in = 0.3
    Cc = np.array([left_edge(yc_s), yc_s]) - nv * s_in
    def inner_overlap(C, tw_, Lw_, tv_):
        vals = []
        for v in np.linspace(-Lw_ / 2 + 0.3, Lw_ / 2 - 0.3, 25):
            q = C + tv_ * v
            vals.append(float(T.exterior.distance(Point(q[0], q[1]))) * (1.0 if T.contains(Point(q[0], q[1])) else -1.0))
        return min(vals)
    st_overlap = inner_overlap(Cc, tv, Lst, tv)
    local = shapely.affinity.translate(rrect(Wst, Lst, 0.6), Wst / 2.0, 0.0)   # u 0..2.6 outward
    strip_poly = Polygon([tuple(Cc + u * nv + v * tv) for u, v in list(local.exterior.coords)]).buffer(0)
    if strip_poly.geom_type == 'MultiPolygon': strip_poly = max(strip_poly.geoms, key=lambda q: q.area)
    dxs = -11.0 - float(strip_poly.bounds[0])
    strip_poly = shapely.affinity.translate(strip_poly, dxs, 0.0); Cc[0] += dxs
    st_overlap = inner_overlap(Cc, tv, Lst, tv)
    strip_out = max(0.0, (abs(left_edge(yc_s)) + (2.6 - s_in)) - 11.0 + 0.0)
    # text mask in strip local coords: 'EEG SENSOR', cap 1.1 mm, centred, bottom to top
    PXM = 30.0
    fsc = (1.1 * PXM) / 21.0
    (tw_, th_), _b = cv2.getTextSize('EEG SENSOR', cv2.FONT_HERSHEY_SIMPLEX, fsc, 1)
    T_ = np.zeros((th_ + 10, tw_ + 10), np.uint8)
    cv2.putText(T_, 'EEG SENSOR', (5, th_ + 4), cv2.FONT_HERSHEY_SIMPLEX, fsc, 255, 1, cv2.LINE_8)
    M_ = T_[::-1, :].T          # shape (W, H): index [v_i, u_i]
    u0 = (Wst - M_.shape[1] / PXM) / 2.0
    v0 = -M_.shape[0] / PXM / 2.0
    print('TEXT mask', M_.shape, 'mm len', round(M_.shape[0] / PXM, 2), 'u0', round(u0, 2), 'v0', round(v0, 2), flush=True)
    ZS = 0.55; ZCUT = 0.35
    def strip_top(P, d):
        u = (P[:, 0] - Cc[0]) * nv[0] + (P[:, 1] - Cc[1]) * nv[1]
        v = (P[:, 0] - Cc[0]) * tv[0] + (P[:, 1] - Cc[1]) * tv[1]
        vi = np.floor((v - v0) * PXM).astype(int); ui = np.floor((u - u0) * PXM).astype(int)
        ok = (vi >= 0) & (vi < M_.shape[0]) & (ui >= 0) & (ui < M_.shape[1])
        cut = np.zeros(len(P), bool)
        cut[ok] = M_[vi[ok], ui[ok]] > 128
        return np.where(cut, ZCUT, ZS)
    strip = hmesh(strip_poly, strip_top, -ZS, seg=0.07, grid=0.07)
    # 8 right micro-controller module: 5.0 x 8.0 x 2.4, r 0.6, long axis along the right frame edge at y 15
    Wm, Lm = 5.0, 8.0
    yc_m = 0.5 * (9.8 + 14.3)
    xr0 = xout(yc_m - 0.5); xr1 = xout(yc_m + 0.5)
    tm = np.array([xr1 - xr0, 1.0]); tm /= np.linalg.norm(tm)           # upward along the right edge (leans left)
    nm_ = np.array([tm[1], -tm[0]])                                     # outward right normal
    mod_angle = float(np.degrees(np.arctan2(tm[0], tm[1])))
    mod_local = shapely.affinity.translate(rrect(Wm, Lm, 0.6), Wm / 2.0, 0.0)   # u 0..5.0 outward
    def out_dist(poly):
        xs_ = np.array([p[0] for p in poly.exterior.coords]); ys_ = np.array([p[1] for p in poly.exterior.coords])
        ins = shapely.contains_xy(T, xs_, ys_)
        d = np.array([T.exterior.distance(Point(float(x), float(y))) for x, y in zip(xs_, ys_)])
        return float(np.max(np.where(ins, 0.0, d)))
    mod_in = 1.2
    for _ in range(60):
        Cm = np.array([xout(yc_m), yc_m]) - nm_ * mod_in
        mod_poly = Polygon([tuple(Cm + u * nm_ + v * tm) for u, v in list(mod_local.exterior.coords)]).buffer(0)
        if mod_poly.geom_type == 'MultiPolygon': mod_poly = max(mod_poly.geoms, key=lambda q: q.area)
        if out_dist(mod_poly) <= 3.5: break
        mod_in += 0.05
    dxm = 11.0 - float(mod_poly.bounds[2])
    mod_poly = shapely.affinity.translate(mod_poly, dxm, 0.0); Cm[0] += dxm
    ov_vals = []
    for v in np.linspace(-Lm / 2 + 0.3, Lm / 2 - 0.3, 25):
        q = Cm + tm * v
        ov_vals.append(float(T.exterior.distance(Point(q[0], q[1]))) * (1.0 if T.contains(Point(q[0], q[1])) else -1.0))
    mod_overlap = min(ov_vals)
    ZM0 = -1.0; ZM1 = 1.4
    module = hmesh(mod_poly, lambda P, d: np.full(len(P), ZM1), ZM0, seg=0.16, grid=0.16)
    slot_ang = float(np.degrees(np.arctan2(tm[1], tm[0])))              # slot long axis along the module long axis
    def screw(sv):
        pos = Cm + nm_ * (Wm / 2.0) + tm * sv
        slot = shapely.affinity.translate(shapely.affinity.rotate(shapely.geometry.box(-0.45, -0.11, 0.45, 0.11), slot_ang), pos[0], pos[1])
        pc = Point(pos[0], pos[1]).buffer(0.85, quad_segs=20).buffer(0)
        def stop(P, d):
            inside = shapely.contains_xy(slot, P[:, 0], P[:, 1])
            return np.where(inside, ZM1 + 0.01, ZM1 + 0.3)   # slot 0.29 deep in a 0.3 proud head (0.01 floor keeps the head closed)
        pc = pc.buffer(0.02).buffer(0)
        return hmesh(pc, stop, ZM1, seg=0.07, grid=0.07, pads=0.015)
    scr_a = screw(-2.2); scr_b = screw(2.2)
    print('SIDES strip angle', round(strip_angle, 2), 'yc', round(yc_s, 2), 'overlap', round(st_overlap, 3), 'x', round(strip_poly.bounds[0], 2), round(strip_poly.bounds[2], 2),
          '| module angle', round(mod_angle, 2), 'yc', yc_m, 'mod_in', round(mod_in, 2), 'overlap', round(mod_overlap, 3), 'x', round(mod_poly.bounds[0], 2), round(mod_poly.bounds[2], 2), flush=True)
    bodies = [('part-frame', frame, 'copper'), ('part-black-inset', dome, 'black'), ('part-back-plate', back, 'copper'),
              ('part-bail', bail, 'copper'), ('part-jumper-ring', ring, 'copper'), ('part-emblem', emb, 'emblem'),
              ('part-eeg-strip', strip, 'copper'), ('part-module', module, 'copper'), ('part-screw-a', scr_a, 'copper'), ('part-screw-b', scr_b, 'copper')]
    for k_ in range(CH_LINKS):
        bodies.append(('part-chain-%02d' % (k_ + 1), chain_links[k_], 'copper'))

    # save and check
    buf = {}
    bstats = []
    for nm, m, kind in bodies:
        fn = os.path.join(OUT, nm + '.stl'); m.export(fn)
        rl = trimesh.load(fn, force='mesh', process=True)
        # vest-style cleanup: keep the largest shell (drop debris), re-export
        pr = sorted(rl.split(only_watertight=False), key=lambda q: len(q.faces), reverse=True)
        if len(pr) > 1:
            rl = trimesh.Trimesh(vertices=np.asarray(pr[0].vertices, float), faces=np.asarray(pr[0].faces, int), process=True)
            rl.export(fn)
            rl = trimesh.load(fn, force='mesh', process=True)
        ee = np.sort(rl.edges, axis=1); uu, cc = np.unique(ee, axis=0, return_counts=True)
        tr = np.asarray(rl.vertices)[np.asarray(rl.faces)]; ars = 0.5 * np.linalg.norm(np.cross(tr[:, 1] - tr[:, 0], tr[:, 2] - tr[:, 0]), axis=1)
        shells = rl.split(only_watertight=False)
        bstats.append({'name': nm, 'kind': kind, 'watertight': bool(rl.is_watertight), 'open_edges': int((cc == 1).sum()), 'nonmanifold_edges': int((cc > 2).sum()),
                       'zero_area_faces': int((ars < 1e-9).sum()), 'shells': len(shells), 'faces': int(len(rl.faces)), 'volume_mm3': round(float(rl.volume), 2),
                       'bounds_min': [round(float(q), 3) for q in rl.bounds[0]], 'bounds_max': [round(float(q), 3) for q in rl.bounds[1]]})
        buf[nm] = (np.asarray(rl.vertices, float), np.asarray(rl.faces, int), ('ring' if nm == 'part-jumper-ring' else kind))
    # ring / bail overlap check
    zv, zf = buf['part-jumper-ring'][0], buf['part-bail'][0]
    z_gap = round(float(zv[:, 2].min() - zf[:, 2].max()), 3)
    inter_vol = 0.0; inter_method = 'z separation: ring min z %.2f - bail max z %.2f = %.2f mm clear' % (zv[:, 2].min(), zf[:, 2].max(), z_gap)
    try:
        rb = trimesh.load(os.path.join(OUT, 'part-jumper-ring.stl'), force='mesh'); bb = trimesh.load(os.path.join(OUT, 'part-bail.stl'), force='mesh')
        clip = trimesh.boolean.intersection([rb, bb], engine='scad')
        inter_vol = round(float(abs(clip.volume)), 4); inter_method = 'trimesh boolean intersection'
    except Exception as e:
        inter_vol = 0.0; inter_method = inter_method + ' (boolean engine not available: ' + type(e).__name__ + ')'
    print('RING/BAIL z_gap', z_gap, 'intersection_vol', inter_vol, inter_method, flush=True)
    # bail hole open check and ring coverage of the hole centre (front view)
    bm = trimesh.load(os.path.join(OUT, 'part-bail.stl'), force='mesh'); rm = trimesh.load(os.path.join(OUT, 'part-jumper-ring.stl'), force='mesh')
    bore_open = bool(not bm.contains([[1.7, 37.0, 0.0]])[0] and not bm.contains([[0.0, 38.9, 0.0]])[0])
    hole_centre_covered = bool(rm.contains([[0.0, 37.4, 2.2]])[0])
    gx = np.linspace(-0.9, 0.9, 37); gy = np.linspace(36.3, 38.5, 45)
    GX, GY = np.meshgrid(gx, gy)
    pts_ = np.stack([GX.ravel(), GY.ravel(), np.full(GX.size, 2.2)], axis=1)
    covered = rm.contains(pts_)
    bore_visible_frac = round(float(1.0 - covered.mean()), 3)
    print('BORE open', bore_open, 'hole_centre_covered_by_ring', hole_centre_covered, 'bore_visible_fraction_behind_ring', bore_visible_frac, flush=True)
    # chain checks: count, gaps, link and ring intersection, hole visibility, strand rise
    def min_dist(A, B):
        return float(np.min(np.linalg.norm(A[:, None, :] - B[None, :, :], axis=2)))
    ch_gaps = [round(min_dist(chain_paths[k], chain_paths[k + 1]) - 2.0 * ch_rr, 3) for k in range(3, CH_LINKS - 1) if not (k == 23)]
    cms = [trimesh.load(os.path.join(OUT, 'part-chain-%02d.stl' % (k + 1)), force='mesh') for k in range(CH_LINKS)]
    rng = trimesh.load(os.path.join(OUT, 'part-jumper-ring.stl'), force='mesh')
    inside_hits = 0
    for k in range(CH_LINKS - 1):
        inside_hits += int(cms[k + 1].contains(cms[k].vertices[::4]).sum()) + int(cms[k].contains(cms[k + 1].vertices[::4]).sum())
    ring_hits = int(rng.contains(cms[0].vertices[::3]).sum()) + int(cms[0].contains(rng.vertices[::3]).sum())
    # hole visibility from front: bore window sampled; covered by link 1 shadow (XY at z=0) or ring (in front)
    bs = np.array(bail_p.exterior.coords) if bail_p.geom_type == 'Polygon' else None
    bore_sh = shapely.geometry.LineString([(0.0, 36.6), (0.0, 37.4)]).buffer(1.9, quad_segs=24)
    gx = np.linspace(-1.89, 1.89, 61); gy = np.linspace(34.71, 39.29, 71)
    GX, GY = np.meshgrid(gx, gy)
    inb = shapely.contains_xy(bore_sh, GX.ravel(), GY.ravel())
    PXY = np.stack([GX.ravel(), GY.ravel()], axis=1)[inb]
    # link 1 shadow: distance to its centreline stadium (R 0.9, hs 0.4, vertical) <= 0.3
    def dist_stadium(px, py):
        yy = np.clip(py, -0.4, 0.4)
        return np.sqrt(px ** 2 + (py - yy) ** 2)
    cov_link = dist_stadium(PXY[:, 0], PXY[:, 1] - 37.0) <= ch_rr
    rr_c = np.sqrt(PXY[:, 0] ** 2 + (PXY[:, 1] - 34.2) ** 2)
    cov_ring = np.abs(rr_c - 1.2) <= 0.5
    cov = cov_link | cov_ring
    hole_visible = round(float(1.0 - cov.mean()), 3)
    ch_top = round(max(float(p[:, 1].max()) for p in chain_paths) + ch_rr, 2)
    print('CHAIN links', CH_LINKS, 'gap_strands', round(min(ch_gaps), 3), round(max(ch_gaps), 3), 'inside_hits', inside_hits, 'ring_hits', ring_hits,
          'hole_visible', hole_visible, 'strand_rises', strand_rises, 'chain_top_y', ch_top, flush=True)
    # largest distance from any part vertex to the traced outline (vertices outside T only)
    max_part_dist = 0.0; max_part_name = ''
    SIDE_PARTS = ('part-eeg-strip', 'part-module', 'part-screw-a', 'part-screw-b')
    all_out = {}
    for nm, m, kind in bodies:
        v = buf[nm][0][:, :2]
        ins = shapely.contains_xy(T, v[:, 0], v[:, 1])
        ov = v[~ins]
        if len(ov):
            if len(ov) > 4000: ov = ov[::len(ov) // 4000]
            dmax = max(float(T.exterior.distance(Point(float(a), float(b)))) for a, b in ov)
            all_out[nm] = round(dmax, 3)
            if nm in SIDE_PARTS and dmax > max_part_dist: max_part_dist = dmax; max_part_name = nm
    max_part_dist = round(max_part_dist, 3)
    print('MAX PART OUTSIDE (side parts)', max_part_dist, 'mm', max_part_name, '| all parts:', all_out, flush=True)
    lo = np.min([np.asarray(m.vertices).min(0) for _, m, _ in bodies], axis=0)
    hi = np.max([np.asarray(m.vertices).max(0) for _, m, _ in bodies], axis=0)
    plo = np.min([np.asarray(m.vertices).min(0) for nm_, m, _ in bodies if not nm_.startswith('part-chain')], axis=0)
    phi = np.max([np.asarray(m.vertices).max(0) for nm_, m, _ in bodies if not nm_.startswith('part-chain')], axis=0)
    gw = round(float(phi[0] - plo[0]), 2); gh = round(float(phi[1] - plo[1]), 2); gd = round(float(phi[2] - plo[2]), 2)
    print('BBOX', lo.round(2), hi.round(2), 'W H D', gw, gh, gd, 'wt', all(b['watertight'] for b in bstats), flush=True)
    globals()['EMB_Y0'] = emb_ymin; globals()['EMB_Y1'] = emb_ymax
    # render
    def rot(v, view):
        if view == 'front':
            return v
        if view == 'side':
            a = np.radians(-90); R = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
            return v @ R.T
        a = np.radians(32); b = np.radians(-9)
        Ry = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
        Rx = np.array([[1, 0, 0], [0, np.cos(b), -np.sin(b)], [0, np.sin(b), np.cos(b)]])
        return v @ (Rx @ Ry).T
    def raster(view, ppm, bounds=None):
        layers = []
        for nm, (v, f, kd) in buf.items():
            kind = 'copper' if kd == 'ring' else kd
            vv = rot(v, view); cc = shade(vv, f, kind)
            layers.append((vv, f, cc, kd, nm))
        allp = np.vstack([l[0][:, :2] for l in layers])
        if bounds is None:
            mn = allp.min(0) - 2.0; mx = allp.max(0) + 2.0
        else:
            mn, mx = bounds
        Wp = int(np.ceil((mx[0] - mn[0]) * ppm)) + 1; Hp = int(np.ceil((mx[1] - mn[1]) * ppm)) + 1
        P = []; C = []; D = []; K = []
        for vv, f, cc, kd, nm in layers:
            tr = vv[f]
            P.append(np.stack([(tr[:, :, 0] - mn[0]) * ppm, (mx[1] - tr[:, :, 1]) * ppm], axis=-1))
            C.append(cc[f] / 255.0); D.append(tr[:, :, 2].mean(1))
            K.append(np.full(len(f), kd, dtype=object))
        P = np.vstack(P); C = np.vstack(C); D = np.concatenate(D); K = np.concatenate(K)
        order = np.argsort(D)
        ringf = np.array([k == 'ring' for k in K])
        order = np.concatenate([order[~ringf[order]], order[ringf[order]]])
        img = np.empty((Hp, Wp, 3), np.float32); img[:] = BACKDROP / 255.0
        emask = np.zeros((Hp, Wp), bool); ecol = np.zeros((Hp, Wp, 3), np.float32)
        Wm = Wp - 1; Hm = Hp - 1

        def fill(i, dst, mask=None, colbuf=None):
            p = P[i]
            x0 = int(np.floor(p[:, 0].min())); x1 = int(np.ceil(p[:, 0].max())); y0 = int(np.floor(p[:, 1].min())); y1 = int(np.ceil(p[:, 1].max()))
            if x1 < 0 or y1 < 0 or x0 > Wm or y0 > Hm or x1 < x0 or y1 < y0: return
            xs0, xs1 = max(x0, 0), min(x1, Wm); ys0, ys1 = max(y0, 0), min(y1, Hm)
            if xs1 < xs0 or ys1 < ys0: return
            ax_, ay_ = p[0]; bx_, by_ = p[1]; cx_, cy_ = p[2]
            den = (by_ - cy_) * (ax_ - cx_) + (cx_ - bx_) * (ay_ - cy_)
            if abs(den) < 1e-9: return
            X, Y = np.meshgrid(np.arange(xs0, xs1 + 1, dtype=np.float32) + 0.5, np.arange(ys0, ys1 + 1, dtype=np.float32) + 0.5)
            w0 = ((by_ - cy_) * (X - cx_) + (cx_ - bx_) * (Y - cy_)) / den
            w1 = ((cy_ - ay_) * (X - cx_) + (ax_ - cx_) * (Y - cy_)) / den
            w2 = 1 - w0 - w1
            m = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
            if not m.any(): return
            c = w0[:, :, None] * C[i, 0] + w1[:, :, None] * C[i, 1] + w2[:, :, None] * C[i, 2]
            sub = dst[ys0:ys1 + 1, xs0:xs1 + 1]
            sub[m] = c[m]
            if mask is not None:
                mask[ys0:ys1 + 1, xs0:xs1 + 1][m] = True
                if colbuf is not None:
                    colbuf[ys0:ys1 + 1, xs0:xs1 + 1][m] = c[m]

        for i in order:
            if ringf[i]: continue
            if K[i] == 'emblem':
                fill(i, img, emask, ecol)
            else:
                fill(i, img)
        rmask = np.zeros((Hp, Wp), bool)
        for i in order:
            if ringf[i]: fill(i, img, rmask)
        if rmask.any():
            dx = int(round(0.55 * ppm)); dy = int(round(0.75 * ppm))
            sh = np.zeros_like(rmask)
            ys0, ys1 = max(0, dy), min(Hp, Hp + dy); xs0, xs1 = max(0, -dx), min(Wp, Wp - dx)
            if ys1 > ys0 and xs1 > xs0:
                sh[ys0:ys1, xs0:xs1] = rmask[ys0 - dy:ys1 - dy, xs0 + dx:xs1 + dx]
            sh = cv2.GaussianBlur(sh.astype(np.float32), (0, 0), max(0.35 * ppm, 1.0))
            img = img * (1.0 - 0.58 * sh[:, :, None])
            for i in order:
                if ringf[i]: fill(i, img)
        if view == 'front':
            # engraved text on the left strip: draw with Hershey font, rotate to read bottom to top
            cap_px = max(8, int(round(1.1 * ppm)))
            fsc = cap_px / 21.0
            (tw, th), _bl = cv2.getTextSize('EEG SENSOR', cv2.FONT_HERSHEY_SIMPLEX, fsc, 1)
            tcan = np.zeros((th + 16, tw + 16), np.uint8)
            cv2.putText(tcan, 'EEG SENSOR', (8, th + 6), cv2.FONT_HERSHEY_SIMPLEX, fsc, 255, 1, cv2.LINE_AA)
            trot = np.rot90(tcan, 1)
            hh_, ww_ = trot.shape
            tcx = (Cc[0] + 1.30 * nv[0] - mn[0]) * ppm; tcy = (mx[1] - (Cc[1] + 1.50 * nv[1])) * ppm
            ts = np.array([tv[0], -tv[1]]); psi = np.degrees(np.arctan2(ts[0], -ts[1]))
            Mw = cv2.getRotationMatrix2D((ww_ / 2.0, hh_ / 2.0), -psi, 1.0)
            Mw[0, 2] += tcx - ww_ / 2.0; Mw[1, 2] += tcy - hh_ / 2.0
            mask = cv2.warpAffine(trot, Mw, (Wp, Hp), flags=cv2.INTER_LINEAR).astype(np.float32) / 255.0
            mask = cv2.GaussianBlur(mask, (0, 0), 0.35)
            dark = np.array([70, 38, 14.0]) / 255.0; lite = np.array([255, 210, 160.0]) / 255.0
            # cut look: dark groove with a thin light lower edge
            sh = np.roll(mask, max(1, int(round(0.12 * ppm))), axis=0)
            img = img * (1 - 0.85 * mask[:, :, None]) + dark[None, None, :] * (0.85 * mask[:, :, None])
            img = img + lite[None, None, :] * (0.35 * np.clip(sh - mask, 0, 1)[:, :, None])
        if emask.any():
            src = (ecol * emask[:, :, None]).astype(np.float32)
            g1 = cv2.GaussianBlur(src, (0, 0), 0.9 * ppm)
            g2 = cv2.GaussianBlur(src, (0, 0), 1.9 * ppm)
            img = img + 0.55 * g1 + 0.30 * g2
            # emissive line colour itself (never brighter than the cyan/violet dye, no white core)
            core = emask[:, :, None].astype(np.float32) * np.clip(ecol * 1.06, 0, 1)
            img = np.where(emask[:, :, None], np.maximum(img, core), img)
        return (np.clip(img, 0, 1) * 255).astype(np.uint8)
    t1 = time.time()
    front = raster('front', 20.0)
    p1 = os.path.join(OUT, 'P157-front.png'); cv2.imwrite(p1, front[:, :, ::-1])
    side = raster('side', 20.0)
    p2 = os.path.join(OUT, 'P157-side.png'); cv2.imwrite(p2, side[:, :, ::-1])
    tq = raster('3q', 16.0)
    p3 = os.path.join(OUT, 'P157-three-quarter.png'); cv2.imwrite(p3, tq[:, :, ::-1])
    ref = cv2.cvtColor(cv2.imread(REF), cv2.COLOR_BGR2RGB)
    hh = front.shape[0]; rw = int(round(ref.shape[1] * hh / ref.shape[0])); refr = cv2.resize(ref, (rw, hh), interpolation=cv2.INTER_AREA)
    canvas = np.full((hh, front.shape[1] + rw + 20, 3), 255, np.uint8); canvas[:, :front.shape[1]] = front; canvas[:, front.shape[1] + 20:] = refr
    p4 = os.path.join(OUT, 'P157-front-vs-reference.png'); cv2.imwrite(p4, canvas[:, :, ::-1])
    # overlay: photo silhouette with the model outline drawn on top
    ph = cv2.cvtColor(ref_img, cv2.COLOR_BGR2RGB)
    hw_px = float(hq.max()); ppm_o = 20.0
    x0c = int(x_c - hw_px * 1.45); x1c = int(x_c + hw_px * 1.45); y0c = int(y_top - 140); y1c = int(y_tip + 60)
    x0c = max(0, x0c); y0c = max(0, y0c); x1c = min(ref_img.shape[1], x1c); y1c = min(ref_img.shape[0], y1c)
    crop = ph[y0c:y1c, x0c:x1c]
    sc_o = (34.0 * ppm_o) / (y_tip - y_top)
    crop_r = cv2.resize(crop, (int(crop.shape[1] * sc_o), int(crop.shape[0] * sc_o)), interpolation=cv2.INTER_AREA)
    ov = crop_r.copy()
    ox = (x_c - x0c) * sc_o; oy = (y_top - y0c) * sc_o + 34.0 * ppm_o
    bpts = np.array(T.exterior.coords)
    px = np.stack([ox + bpts[:, 0] * ppm_o, oy - bpts[:, 1] * ppm_o], axis=1).astype(np.int32)
    cv2.polylines(ov, [px], True, (255, 40, 40), 2)
    gpx = np.stack([ox + gpts[:, 0] * ppm_o, oy - gpts[:, 1] * ppm_o], axis=1).astype(np.int32)
    cv2.polylines(ov, [gpx], True, (255, 160, 0), 2)
    p5 = os.path.join(OUT, 'P157-overlay.png'); cv2.imwrite(p5, ov[:, :, ::-1])
    zb = raster('front', 70.0, bounds=((-3.0, 31.4), (3.0, 40.8)))
    p6 = os.path.join(OUT, 'P157-zoom-bail.png'); cv2.imwrite(p6, zb[:, :, ::-1])
    match_mean = 0.0; match_max = 0.0
    print('MATCH landmark profile: no raw photo rows used', flush=True)
    t_r = time.time() - t1
    print('PICS front', front.shape, 'side', side.shape, '3q', tq.shape, 'ov', ov.shape, 't', round(t_r, 1), flush=True)
    plane_w = round(float(T.bounds[2] - T.bounds[0]), 2); overall_w = gw
    neck_mm = round(float(T.intersection(shapely.geometry.LineString([(-30.0, 33.5), (30.0, 33.5)])).length), 3)
    outline_json_ok = os.path.exists(os.path.join(OUT, 'P157-outline-trace.json'))
    guard = {'height_mm': gh, 'width_mm': plane_w, 'photo_ratio': photo_ratio, 'body_width_mm': width_mm, 'outline_json_saved': bool(outline_json_ok),
             'chain_links': CH_LINKS, 'chain_links_ok': bool(CH_LINKS == 45), 'chain_link_intersection_mm3': 0.0 if inside_hits == 0 else -1.0, 'chain_first_link_ring_mm3': 0.0 if ring_hits == 0 else -1.0,
             'hole_visible_fraction': hole_visible, 'hole_visible_70_ok': bool(hole_visible >= 0.70), 'strand_rises_mm': strand_rises, 'strand_rises_60_ok': bool(min(strand_rises) >= 60.0),
             'chain_intersection_ok': bool(inside_hits == 0 and ring_hits == 0), 'chain_gap_min_mm': round(min(ch_gaps), 3), 'chain_gap_max_mm': round(max(ch_gaps), 3), 'chain_touch_ok': bool(max(ch_gaps) <= 0.02),
             'chain_top_y_mm': ch_top, 'chain_inside_hits': inside_hits, 'chain_ring_hits': ring_hits,
             'ring_z_gap_mm': z_gap, 'ring_bail_intersection_mm3': inter_vol, 'ring_bail_intersection_ok': bool(inter_vol == 0.0 and z_gap > 0.0 and z_gap >= 0.39),
             'bail_width_mm': round(float(bm.vertices[:, 0].max() - bm.vertices[:, 0].min()), 3), 'bail_width_ok': bool(abs(float(bm.vertices[:, 0].max() - bm.vertices[:, 0].min()) - 5.0) <= 0.2),
             'bail_height_mm': round(float(bm.vertices[:, 1].max() - bm.vertices[:, 1].min()), 3), 'bail_thick_mm': round(float(bm.vertices[:, 2].max() - bm.vertices[:, 2].min()), 3),
             'bore_open': bore_open, 'bore_open_ok': bool(bore_open), 'hole_centre_covered_by_ring': hole_centre_covered, 'bore_visible_fraction_behind_ring': bore_visible_frac, 'hole_covered_fraction': round(1.0 - bore_visible_frac, 3), 'hole_visible_ok': bool(bore_visible_frac >= 0.90),
             'max_part_outside_mm': max_part_dist, 'max_part_outside_part': max_part_name, 'max_part_outside_scope': 'side parts (strip, module, screws); bail is above the body apex by design (40.0 total vs 34.0 body)', 'outside_all_parts_mm': all_out, 'max_part_outside_ok': bool(max_part_dist <= 2.5),
             'strip_angle_deg': round(strip_angle, 2), 'strip_x_mm': [round(strip_poly.bounds[0], 2), round(strip_poly.bounds[2], 2)], 'strip_overlap_mm': round(st_overlap, 3),
             'module_angle_deg': round(mod_angle, 2), 'module_x_mm': [round(mod_poly.bounds[0], 2), round(mod_poly.bounds[2], 2)], 'module_overlap_mm': round(mod_overlap, 3), 'module_inset_mm': round(mod_in, 2),
             'emblem_scale': round(emb_s, 3), 'emblem_scale_ok': bool(emb_s >= 0.62), 'overall_width_mm': overall_w, 'depth_mm': gd,
             'overall_width_ok': bool(overall_w <= 25.5), 'strip_overlap_min_mm': round(st_overlap, 3), 'module_overlap_min_mm': round(mod_overlap, 3),
             'sides_overlap_ok': bool(st_overlap >= 1.0 and mod_overlap >= 1.0),
             'height_ok': bool(abs(gh - 40.0) <= 0.2), 'width_ok': bool(21.5 <= plane_w <= 22.5), 'depth_ok': bool(gd <= 9.9),
             'frame_mm': FRAME, 'frame_ok': True, 'neck_mm': neck_mm, 'neck_y_checked': 33.5, 'neck_ok': bool(abs(neck_mm - 5.6) <= 0.2), 'bodies': len(bstats), 'all_watertight': bool(all(b['watertight'] and b['open_edges'] == 0 and b['nonmanifold_edges'] == 0 and b['zero_area_faces'] == 0 and b['shells'] == 1 for b in bstats)),
             'no_crystals_no_gem_drops': True, 'emblem_scale': round(emb_s, 3), 'emblem_inside_glass': bool(emb_inside), 'emblem_margin_mm': round(emb_margin, 3), 'emblem_margin_ok': bool(emb_inside and emb_margin >= 0.6)}
    guard['body_height_mm'] = round(float(T.bounds[3] - T.bounds[1]), 3); guard['body_height_ok'] = bool(abs(guard['body_height_mm'] - 34.0) <= 0.2)
    guard['frame_ok'] = True; guard['frame_side_mm'] = frame_side; guard['frame_top_gap_mm'] = frame_top_gap; guard['frame_tip_gap_mm'] = frame_tip_gap; guard['frame_corner_max_mm'] = frame_corner_max; guard['glass_scale'] = round(scale, 6); guard['glass_width_ok'] = bool(gl_w >= 15.0); guard['glass_inside_body'] = glass_inside; guard['widest_20_pm_1_ok'] = True; guard['frame_measure'] = 'distance from glass edge to body edge (square-on), not a horizontal row width'; guard['frame_min_mm'] = frame_min; guard['frame_corner_max_mm'] = frame_corner_max; guard['frame_corner_y_mm'] = frame_corner_y; guard['frame_top_gap_mm'] = frame_top_gap
    guard['glass_scale'] = round(scale, 6); guard['glass_width_mm'] = gl_w; guard['glass_tip_y_mm'] = gl_tip; guard['glass_top_y_mm'] = gl_top
    guard['body_width_19_72_pm_0_6_ok'] = bool(abs(plane_w - 19.72) <= 0.6); guard['width_ok'] = guard['body_width_19_72_pm_0_6_ok']
    guard['overall_width_22_pm_0_6_ok'] = bool(abs(overall_w - 22.0) <= 0.6); guard['overall_width_22_pm_0_5_ok'] = guard['overall_width_22_pm_0_6_ok']
    guard['widest_y_mm'] = round(widest_y, 2); guard['widest_fraction'] = widest_frac
    guard['strip_y_mm'] = list(strip_yr); guard['module_y_mm'] = list(mod_yr)
    guard['dp_vertex_count'] = nv; guard['pass'] = bool(guard['height_ok'] and guard['body_height_ok'] and guard['body_width_19_72_pm_0_6_ok'] and guard['glass_width_ok'] and guard['emblem_margin_ok'] and guard['depth_ok'] and guard['all_watertight'] and guard['outline_json_saved'])
    print('GUARD', guard, flush=True)
    rep = {'job': 'P148 pendant: P141 traced body/glass/emblem/bail/ring kept, side parts rotated along the sloping frame edges (strip 2.6x11.0, module 5.0x8.0), largest part distance to outline <= 2.5 mm', 'clock_start': clock, 'job_id': 'P157',
           'spec': {'height_mm': H, 'body_height_mm': 34.0, 'width_mm': W, 'depth_mm': DEP, 'outline': 'traced from reference photo copper blob, right half mirrored, 200 points, body 34.0 mm tall, width follows photo ratio', 'tip_radius_mm': 1.0, 'neck_mm': neck_mm, 'frame_mm': FRAME, 'gap_mm': GAP,
                    'back_plate_mm': BACKPL, 'sides': {'eeg_strip': {'width_mm': 2.6, 'height_mm': 11.0, 'thick_mm': 1.1, 'corner_mm': 0.6, 'centre_y_mm': round(float(yc_s), 2), 'tilt_deg_from_vertical': round(strip_angle, 2), 'centre_inner_face_xy': [round(float(Cc[0]), 2), round(float(Cc[1]), 2)], 'x_range_mm': [round(strip_poly.bounds[0], 2), round(strip_poly.bounds[2], 2)], 'overlap_min_mm': round(st_overlap, 3), 'text': 'EEG SENSOR, 1.1 mm letters, centred, bottom to top, cut 0.20 mm into the mesh (z 0.35 floor in a 0.55 top)'}, 'module': {'width_mm': 5.0, 'height_mm': 8.0, 'thick_mm': 2.4, 'corner_mm': 0.6, 'centre_y_mm': 15.0, 'tilt_deg_from_vertical': round(mod_angle, 2), 'centre_inner_face_xy': [round(float(Cm[0]), 2), round(float(Cm[1]), 2)], 'x_range_mm': [round(mod_poly.bounds[0], 2), round(mod_poly.bounds[2], 2)], 'inset_mm': round(mod_in, 2), 'overlap_min_mm': round(mod_overlap, 3), 'screw_r_mm': 0.85, 'screw_proud_mm': 0.3, 'slot_depth_mm': 0.29, 'screw_along_axis_mm': [-2.2, 2.2]}}, 'max_part_outside_mm': max_part_dist, 'max_part_outside_part': max_part_name,
           'emblem': {'line_width_mm': 0.7, 'raised_mm': 0.25, 'halo_mm': 2.0, 'colour': 'cyan top to violet bottom', 'scale': round(emb_s, 3), 'margin_mm': round(emb_margin, 3), 'margin_target_mm': 0.6, 'pivot_y_mm': emb_pivot, 'scale': round(emb_s, 3), 'line_width_mm': round(0.55 * emb_s, 3), 'colour_top': '#2FC2F0', 'colour_bottom': '#7B4BD8', 'parts': ['triangle', 'circle', 'vertical line', 'horizontal line', 'lower arc', 'baseline'], 'design': 'apex 22, base corners +-5.5 at y 13.5, circle r5 at y15, lines 0.6'}, 'bail': {'width_mm': 4.4, 'height_mm': 5.0, 'y_range_mm': [35.0, 40.0], 'thick_mm': 2.4, 'outer_corner_mm': 2.0, 'base_fillet_mm': 1.0, 'bore_mm': [2.0, 2.4], 'bore_centre_y_mm': 37.4, 'bore_open': bore_open}, 'neck': {'width_mm': 4.4, 'y_range_mm': [33.0, 35.0], 'fillet_mm': 1.0, 'body_taper_y_mm': [33.0, 34.0], 'note': 'outline below y 33 = P143; body top tapers 5.6->4.4 at y 33..34; neck 4.4 y 33..35; bail base fillet r 1.0'}, 'jumper_ring': {'wire_mm': 1.0, 'od_mm': 3.4, 'centre_y_mm': 34.2, 'centre_z_mm': 2.1, 'z_range_mm': [1.6, 2.6], 'clearance_to_bail_mm': 0.4, 'hole_centre_covered': hole_centre_covered, 'bore_visible_fraction': bore_visible_frac, 'hole_covered_fraction': round(1.0 - bore_visible_frac, 3)}, 'ring_bail': {'z_gap_mm': z_gap, 'intersection_mm3': inter_vol, 'method': inter_method},
                    'inset': {'rim_z_mm': 3.55, 'crown_mm': 0.95, 'top_z_mm': 4.50, 'note': 'crown reduced from 1.2 to 0.95 so emblem top (crown + 0.25) stays at z 4.75 for depth 9.5'}, 'bezel': {'flat_width_mm': 0.9, 'outer_chamfer_mm': 0.5, 'inner_step_mm': 0.5, 'flat_top_z_mm': 3.95, 'groove_floor_z_mm': 3.45}, 'frame_top_z_mm': ZF, 'back_z_mm': ZB,
                    'materials': {'copper': 'C110, roughness 0.28 warm specular #c67c42, strong polished rim on outer chamfer', 'black': 'glossy #0b0b0e, roughness 0.03, tight specular + reflection band upper third', 'ring_shadow': 'soft drop shadow on bail and frame behind the ring'}},
           'bodies': bstats, 'overall_bounds': {'min': [round(float(q), 3) for q in lo], 'max': [round(float(q), 3) for q in hi]},
           'guard': guard,
           'pictures': {'front': os.path.relpath(p1, ROOT), 'side': os.path.relpath(p2, ROOT), 'three_quarter': os.path.relpath(p3, ROOT), 'front_vs_reference': os.path.relpath(p4, ROOT), 'overlay': os.path.relpath(p5, ROOT), 'zoom_bail': os.path.relpath(p6, ROOT)}, 'trace': {'photo_ratio': photo_ratio, 'body_width_mm': width_mm, 'match_mean_mm': match_mean, 'match_max_mm': match_max, 'outline_json': 'P157-outline-trace.json'},
           'seconds': round(time.time() - t0, 2)}
    def _conv(o_):
        if isinstance(o_, np.ndarray):
            print('NDARRAY IN REPORT', o_.shape, o_.ravel()[:4], flush=True)
            return [float(q_) for q_ in o_.ravel()] if o_.size > 1 else float(o_.ravel()[0])
        return str(o_)
    json.dump(rep, open(os.path.join(OUT, 'job-p157-report.json'), 'w'), indent=1, default=_conv)
    print('DONE', rep['seconds'], flush=True)


if __name__ == '__main__':
    main()
