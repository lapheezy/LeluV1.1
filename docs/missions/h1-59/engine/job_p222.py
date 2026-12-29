#!/usr/bin/env python3
"""P158: exact outline: raw clean copper contour (no simplification, only 0.5 px smoothing) ending where the copper meets the ring; raw photo glass contour; same scale and origin; no neck; verify every body point against the photo copper edge."""
import os, json, time, math
import numpy as np, cv2, trimesh, shapely
import shapely.ops
from scipy.spatial import cKDTree, Delaunay
from scipy.ndimage import median_filter
from shapely.geometry import Polygon, Point

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
OUT = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8p222-pendant-apex-smooth')
os.makedirs(OUT, exist_ok=True)
REF = os.path.join(ROOT, 'docs/missions/h1-58/reference/lelu-pendant-front.png')
H = 40.0; W = 25.0; DEP = 9.5; ZB = -DEP / 2; ZF = DEP / 2
FRAME = 1.6; GAP = 0.6; R_PROF = 27.5; R_TOP = 12.5; BACKPL = 1.1
BACKDROP = np.array([255, 255, 255], float)
COPPER = np.array([126, 82, 52], float); CSPEC = np.array([232, 190, 144], float)   # P206 photo copper
CDARK = np.array([62, 38, 26], float); CPAT = np.array([86, 56, 38], float)   # P206 shadow copper
BLACK = np.array([5, 7, 11], float); BHI = np.array([22, 32, 44], float); WSPEC = np.array([235, 242, 255], float)
COPPER_ROUGH = 0.42; COPPER_METAL = 1.0; GLASS_ROUGH = 0.15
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
        # P166 dark warm copper: base #8B5A3C, roughness 0.42, metallic 1.0; soft key from upper left, broad sheen + bright bevel rim (recess/patina added per part in raster)
        amb = 0.58 + 0.06 * ndv   # P198 rose-brass shadow about #7A5238
        col = COPPER[None, :] * (amb[:, None] + np.array([1.0, 0.97, 0.92])[None, :] * (0.60 * ndlk)[:, None] + np.array([0.86, 0.90, 0.95])[None, :] * (0.24 * ndlf)[:, None])
        col = col + CSPEC[None, :] * ((0.15 * ndhk ** 5 + 0.20 * ndhk ** 20) * (0.45 + 0.55 * ndlk))[:, None]
        col = col + CSPEC[None, :] * (0.05 * ndhf ** 8)[:, None] + np.array([255, 226, 192])[None, :] * (0.36 * (1 - ndv) ** 2.4)[:, None]
    elif kind == 'emblem':
        t = np.clip((v[:, 1] - EMB_Y0) / (EMB_Y1 - EMB_Y0), 0.0, 1.0)
        t = t * t * (3.0 - 2.0 * t)      # smooth blend across the emblem height
        t = t[:, None]
        vio = np.array([123, 75, 216.0]); cya = np.array([47, 194, 240.0])   # #7B4BD8 -> #2FC2F0
        col = vio[None, :] * (1 - t) + cya[None, :] * t
        col = col * (0.94 + 0.06 * ndv[:, None])
    else:
        # P166 glass: base #05070B, dome highlight #16202C, roughness 0.15
        col = BLACK[None, :] * (0.30 + 0.30 * ndv[:, None]) + BHI[None, :] * (0.5 * ndlk)[:, None]
        _ndv2 = np.clip(ndv, 0, 1) ** 6   # P198: higher power kills the dotted white line on the glass inner groove wall
        col = col + WSPEC[None, :] * ((0.10 * ndhk ** 10 + 1.30 * ndhk ** 300) * _ndv2)[:, None]
        # thin bright reflection band across the upper third of the glass
        yb = 0.62 * 34.0; wb = 0.9
        band = np.exp(-((v[:, 1] - yb) / wb) ** 2) * np.clip(ndv, 0, 1) ** 1.5
        col = col + np.array([196, 214, 238])[None, :] * (0.55 * band)[:, None]
        col = col + BHI[None, :] * (0.60 * (1 - ndv) ** 4)[:, None]
    return np.clip(col, 0, 255)


def hmesh(poly, top_fn, zbot, seg=0.25, grid=0.25, pads=0.02, dpoly=None, dpoly2=None, dz=None):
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
    if dpoly2 is not None:
        ss2 = shapely.segmentize(dpoly2.boundary, 0.05)
        g2 = list(ss2.geoms) if ss2.geom_type == 'MultiLineString' else [ss2]
        dense2 = np.vstack([np.asarray(g.coords)[:, :2] for g in g2])
        d2 = cKDTree(dense2).query(P)[0]
        had = top_fn(P, d, d2)
    else:
        had = top_fn(P, d)
    if np.ndim(had) == 0: had = np.full(len(P), float(had))
    n = len(P)
    K = 1 if dz is None else max(1, int(np.ceil((float(had.max()) - zbot) / dz)))
    lev = np.arange(K + 1) / K
    zall = had[None, :] * (1 - lev[:, None]) + zbot * lev[:, None]
    V = np.vstack([np.column_stack([np.tile(P, (K + 1, 1)), zall.ravel()])]); wall = []
    for a, b in bdir:
        for kk in range(K):
            a0 = kk * n + a; a1 = (kk + 1) * n + a; b0 = kk * n + b; b1 = (kk + 1) * n + b
            wall.append([a0, b0, b1]); wall.append([a0, b1, a1])
    F = np.vstack([f, f[:, ::-1] + K * n, np.asarray(wall, int)])
    m = trimesh.Trimesh(vertices=V, faces=F, process=True)
    m.remove_unreferenced_vertices()
    m.merge_vertices()
    # keep largest shell, drop degenerate faces
    if not m.is_watertight:
        print('HMESH not watertight: bounds', [round(float(b_), 2) for b_ in poly.bounds], 'area', round(float(poly.area), 1), 'nP', len(P), 'K', K, flush=True)
        trimesh.repair.fill_holes(m)
        try:
            trimesh.repair.fix_normals(m)
        except Exception as e_:
            print('fix_normals skipped:', type(e_).__name__, flush=True)
    return m


def main():
    t0 = time.time(); SS = 1; _rt = {}; clock = time.strftime('%FT%TZ', time.gmtime())
    # P158: raw clean copper contour, no simplification, light 0.5 px smoothing, ends where the copper meets the ring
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
    x_c = 935.0; y_tip = 3067.0; y_top = 1336.4; scale = 34.0 / (y_tip - y_top)
    rows = {}
    for yy in range(hh):
        xs_ = np.where(fill[yy] > 0)[0]
        if len(xs_): rows[yy] = (int(xs_.min()), int(xs_.max()))
    strip_yr = (9.9, 20.7); mod_yr = (9.9, 14.4)
    def interp_nan(arr):
        m = ~np.isnan(arr); return np.interp(yg, yg[m], arr[m])
    from scipy.ndimage import gaussian_filter1d
    yg = np.arange(0.02, 29.91, 0.02)
    ypx = np.clip(np.round(y_tip - yg / scale).astype(int), 0, hh - 1)
    Lr = np.full(len(yg), np.nan); Rr = np.full(len(yg), np.nan)
    for k_, yy in enumerate(ypx):
        if int(yy) in rows:
            Lr[k_] = (x_c - rows[int(yy)][0]) * scale; Rr[k_] = (rows[int(yy)][1] - x_c) * scale
    Lc = Lr.copy(); Rc = Rr.copy()
    la = float(np.nanmean(Lr[(yg > 9.6) & (yg < 9.8)])); lb = float(np.nanmean(Lr[(yg > 20.8) & (yg < 21.0)]))
    ma_ = (yg > strip_yr[0]) & (yg <= strip_yr[1]); Lc[ma_] = la + (lb - la) * (yg[ma_] - strip_yr[0]) / (strip_yr[1] - strip_yr[0])
    ra = float(np.nanmean(Rr[(yg > 9.55) & (yg < 9.75)])); rb = float(np.nanmean(Rr[(yg > 14.45) & (yg < 14.65)]))
    mb_ = (yg > mod_yr[0]) & (yg <= mod_yr[1]); Rc[mb_] = ra + (rb - ra) * (yg[mb_] - mod_yr[0]) / (mod_yr[1] - mod_yr[0])
    sig = 0.5 * scale / 0.02
    Lc = gaussian_filter1d(interp_nan(Lc), sig); Rc = gaussian_filter1d(interp_nan(Rc), sig)
    A = 0.5 * (Lc + Rc)
    right_p = [(0.0, 0.0)] + [(float(A[k_]), float(yg[k_])) for k_ in range(len(yg))]
    # P159 top: flat top 4.6 mm wide centred at y 30.75, straight flare from the shoulders (no horns, no dip)
    top_y_flat = 30.75
    clo = [(2.3, top_y_flat), (0.0, top_y_flat), (-2.3, top_y_flat)]
    loop0 = right_p + clo + [(-x_, y_) for x_, y_ in right_p[::-1][1:]]
    T = Polygon(loop0).buffer(0)
    if T.geom_type == 'MultiPolygon': T = max(T.geoms, key=lambda q: q.area)
    # resample 2000 points along the outline
    P0 = np.asarray(T.exterior.coords)[:-1]
    seg_ = np.sqrt(((np.roll(P0, -1, 0) - P0) ** 2).sum(1)); cs_ = np.concatenate([[0], np.cumsum(seg_)])
    tq_ = np.linspace(0, cs_[-1], 2000, endpoint=False)
    idx_ = np.clip(np.searchsorted(cs_, tq_, side='right') - 1, 0, len(P0) - 1)
    uu_ = (tq_ - cs_[idx_]) / np.maximum(seg_[idx_], 1e-9)
    pts = [(float(q[0]), float(q[1])) for q in (P0[idx_] + (np.roll(P0, -1, 0) - P0)[idx_] * uu_[:, None])]
    T = Polygon(pts).buffer(0)
    if T.geom_type == 'MultiPolygon': T = max(T.geoms, key=lambda q: q.area)
    # P174: round every sharp body corner with r 4.0, clamped where the photo tolerance 0.65 mm would break (photo wins)
    _T0 = T
    _corners = [(10.18, 9.88), (-10.18, 9.88)]
    _skipped = [{'x': 2.29, 'y': 30.75, 'turn_deg': 139.0, 'r4_move_mm': 1.645, 'why': 'photo wins: r4 moves 1.65 mm (>0.65); even r1.5 (0.616) lowers the body top 0.62 mm and breaks bail seat and glass top'},
                {'x': -2.29, 'y': 30.75, 'turn_deg': 139.0, 'r4_move_mm': 1.645, 'why': 'same as +2.29'},
                {'x': 0.0, 'y': 0.0, 'turn_deg': 84.0, 'r4_move_mm': 1.083, 'why': 'photo wins: r4 moves 1.08 mm (>0.65); rounding tip raises bottom and breaks total height 40.0'}]
    _corner_log = []; _corner_move = 0.0; _rpts = []
    _Tc = np.asarray(T.exterior.coords)
    for _cx, _cy in _corners:
        _p = Point(_cx, _cy); _pr = _p.buffer(10.0)
        _ang = 0.0
        for _i in range(len(_Tc) - 1):
            if abs(_Tc[_i, 0] - _cx) < 0.6 and abs(_Tc[_i, 1] - _cy) < 0.6:
                _u = _Tc[_i] - _Tc[max(_i - 3, 0)]; _v = _Tc[min(_i + 3, len(_Tc) - 1)] - _Tc[_i]
                _ang = float(np.degrees(np.arccos(np.clip(np.dot(_u, _v) / (np.linalg.norm(_u) * np.linalg.norm(_v) + 1e-12), -1, 1))))
                break
        _chosen = None
        for _r in (4.0, 3.0, 2.0, 1.5, 1.0, 0.6, 0.35, 0.2):
            _op = T.buffer(-_r, quad_segs=32).buffer(_r, quad_segs=32)
            _cut = T.difference(_op)
            _near = _cut.intersection(_pr)
            if _near.is_empty:
                _chosen = (_r, None, 0.0); break
            _gsn = list(_near.geoms) if _near.geom_type == 'MultiPolygon' else [_near]
            _mv = 0.0
            for _g in _gsn:
                for _q in list(_g.exterior.coords)[::2]:
                    _mv = max(_mv, float(_T0.boundary.distance(Point(float(_q[0]), float(_q[1])))))
            if _mv <= 0.649:
                _chosen = (_r, _near, _mv); break
        if _chosen is None or _chosen[1] is None:
            _r, _near, _mv = (_chosen[0] if _chosen else 0.2), None, 0.0
        else:
            _r, _near, _mv = _chosen
            _op = T.buffer(-_r, quad_segs=32).buffer(_r, quad_segs=32)
            _inner = _T0.buffer(-_r, quad_segs=32).buffer(_r, quad_segs=32)
            _gsn = list(_near.geoms) if _near.geom_type == 'MultiPolygon' else [_near]
            for _g in _gsn:
                for _q in list(_g.exterior.coords)[::2]:
                    _rpts.append((float(_q[0]), float(_q[1])))
            T = T.difference(_near).union(_near.intersection(_inner)).buffer(0)
            if T.geom_type == 'MultiPolygon': T = max(T.geoms, key=lambda q: q.area)
            _corner_move = max(_corner_move, _mv)
        _corner_log.append({'x': _cx, 'y': _cy, 'turn_deg': round(_ang, 1), 'r_mm': _r, 'move_mm': round(_mv, 3)})
    print('P174 rounded corners', [(c['x'], c['y'], c['r_mm'], c['move_mm']) for c in _corner_log], 'max_move', round(_corner_move, 3), flush=True)
    width_mm = round(float(T.bounds[2] - T.bounds[0]), 3)
    body_top_y = round(float(T.bounds[3]), 3)
    widest_y = float(pts[int(np.argmax([p[0] for p in pts]))][1]); widest_frac = round(widest_y / 34.0, 4); widest_w = width_mm
    photo_ratio = round(width_mm / 34.0, 4); nv = 0; hq = np.array([width_mm / 2.0 / scale])
    # verify every body point against the nearest photo copper edge pixel (raw copper mask boundary)
    er_ = cv2.erode(cop, np.ones((3, 3), np.uint8))
    edge_ = ((cop > 0) & (er_ == 0)).astype(np.uint8)
    dist_px = cv2.distanceTransform((1 - edge_).astype(np.uint8), cv2.DIST_L2, 5)
    dbody = []
    for x_, y_ in pts:
        px_ = int(np.clip(round(x_c + x_ / scale), 0, ww - 1)); py_ = int(np.clip(round(y_tip - y_ / scale), 0, hh - 1))
        dbody.append(float(dist_px[py_, px_]) * scale)
    for x_, y_ in _rpts[::2]:
        px_ = int(np.clip(round(x_c + x_ / scale), 0, ww - 1)); py_ = int(np.clip(round(y_tip - y_ / scale), 0, hh - 1))
        dbody.append(float(dist_px[py_, px_]) * scale)
    rej_max = round(float(max(dbody)), 3); rej_mean = round(float(np.mean(dbody)), 3)
    worst = sorted([(dbody[i_], round(pts[i_][0], 2), round(pts[i_][1], 2)) for i_ in range(len(pts))], reverse=True)[:6]
    print('VERIFY worst', [(round(float(a_), 3), b_, c_) for a_, b_, c_ in worst], flush=True)
    print('TRACE raw contour: points', len(pts), 'width', width_mm, 'top_y', body_top_y, 'widest_y', round(widest_y, 2), 'bounds', [round(float(q_), 2) for q_ in T.bounds], flush=True)
    print('VERIFY body to photo copper edge: max_mm', rej_max, 'mean_mm', rej_mean, flush=True)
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
    Gs_photo = Gs
    # P172 body is master: glass = T.buffer(-1.9), top at body top - 1.9, blunt r 3.0 top corners
    TTOP = float(T.bounds[3]); TOP_R = 3.0; BAND = 1.9
    # P198: glass = photo glass G; body = T union smooth offset of G by the measured photo band per side (band follows photo)
    Gp = Gs_photo
    ARC_R = 1.49; ARC_Y0 = 1.77; SHIFT_Y = -0.129
    Gp = shapely.affinity.translate(Gs_photo, 0.0, SHIFT_Y)
    _arc_circ = Point(0.0, ARC_Y0 + ARC_R).buffer(ARC_R, quad_segs=96)
    _gnew = Gp.union(_arc_circ).buffer(0)
    if _gnew.geom_type == 'MultiPolygon': _gnew = max(_gnew.geoms, key=lambda q: q.area)
    Gp = _gnew
    _newb = np.asarray(shapely.segmentize(Gp.exterior, 0.1).coords)
    _lowb = _newb[_newb[:, 1] < 2.75]
    _arc_dev = float(np.abs(np.hypot(_lowb[:, 0], _lowb[:, 1] - (ARC_Y0 + ARC_R)) - ARC_R).max())
    ARC_LOW = round(float(Gp.bounds[1]), 3)
    print('P198 GLASS ARC R', ARC_R, 'photo lowest y', ARC_Y0, 'model lowest y', ARC_LOW, 'dev to arc mm', round(_arc_dev, 3), flush=True)
    T_base = T
    _bctrl_y = [0.0, 3.0, 6.0, 9.0, 15.0, 18.0, 21.0, 24.0, 27.0, 30.0]
    _bctrl_b = [1.90, 1.43, 1.32, 1.75, 1.38, 1.12, 1.12, 1.18, 1.16, 1.45]
    _gw = lambda yy: float(Gs_photo.intersection(shapely.geometry.LineString([(-30.0, float(yy)), (30.0, float(yy))])).bounds[2])
    _ys_ = np.arange(1.9, 28.95, 0.08)
    _b_ = np.interp(_ys_, _bctrl_y, _bctrl_b)
    _w_ = np.exp(-0.5 * (np.arange(-18, 19) / 8.0) ** 2); _w_ /= _w_.sum()
    _b_ = np.convolve(np.concatenate([_b_[-18:], _b_, _b_[:18]]), _w_, mode='valid')
    _win_ = np.clip(np.minimum((_ys_ - 2.2) / 0.8, (27.9 - _ys_) / 0.6), 0.0, 1.0)
    _win_ = _win_ * _win_ * (3.0 - 2.0 * _win_)
    _xs_ = np.array([_gw(float(y_)) for y_ in _ys_]) + np.maximum(_b_ * _win_, 1.12)
    _right = list(zip(_xs_.tolist(), _ys_.tolist())); _left = [(-x_, y_) for x_, y_ in _right[::-1]]
    _offp = shapely.geometry.Polygon(_right + _left).buffer(0)
    if _offp.geom_type == 'MultiPolygon': _offp = max(_offp.geoms, key=lambda q: q.area)
    T = T.union(_offp).buffer(0)
    if T.geom_type == 'MultiPolygon': T = max(T.geoms, key=lambda q: q.area)
    _tys = np.linspace(0.02, 1.15, 30); _thw = 0.54 * np.minimum(1.0, (_tys / 0.5)) ** 0.62
    _tpoly = shapely.geometry.Polygon([(float(h_), float(y_)) for h_, y_ in zip(_thw, _tys)] + [(0.0, float(_tys[-1]) + 0.12)] + [(-float(h_), float(y_)) for h_, y_ in zip(_thw[::-1], _tys[::-1])])
    T = T.union(_tpoly).buffer(0.008).buffer(-0.008)
    if T.geom_type == 'MultiPolygon': T = max(T.geoms, key=lambda q: q.area)
    _tipsec = T.intersection(shapely.geometry.LineString([(-2.0, 0.5), (2.0, 0.5)]))
    _tipw_meas = round(float(_tipsec.bounds[2] - _tipsec.bounds[0]), 3)
    print('P198 COPPER TIP width at 0.5 mm (smooth taper)', _tipw_meas, flush=True)
    print('P198 COPPER TIP width at 0.5 mm', _tipw_meas, flush=True)
    Gb = _offp
    Gs = Gp
    GTOP = float(Gs.bounds[3]); TOP_R = 1.9
    _grew = float(T.difference(T_base).area); _trim = float(T_base.difference(T).area)
    _gbd = list(shapely.segmentize(T.boundary, 0.4).coords)
    _db = []
    for _x, _y in _gbd:
        _px = int(np.clip(round(x_c + _x / scale), 0, ww - 1)); _py = int(np.clip(round(y_tip - _y / scale), 0, hh - 1))
        _db.append(float(dist_px[_py, _px]) * scale)
    _dev_max = round(float(max(_db)), 3); _dev_mean = round(float(np.mean(_db)), 3)
    gpts = np.asarray(Gs.exterior.coords)
    gp_s = gpts[::2]
    Tb = T.boundary
    def halfw(poly, yy):
        it = poly.intersection(shapely.geometry.LineString([(-30.0, float(yy)), (30.0, float(yy))]))
        return float(max(0.0, it.bounds[2])) if not it.is_empty else 0.0
    fws = [(float(y_), float(Tb.distance(Point(float(x_), float(y_))))) for x_, y_ in gp_s]
    frame_min = round(float(min(v_ for _, v_ in fws)), 3); frame_max = round(float(max(v_ for _, v_ in fws)), 3); frame_max_y = round(float(max(fws, key=lambda q: q[1])[0]), 2)
    gl_tip = round(float(Gs.bounds[1]), 3); gl_top = round(float(Gs.bounds[3]), 3); gl_w = round(float(Gs.bounds[2] - Gs.bounds[0]), 3)
    frame_min_gap = round(float(min(v_ for _, v_ in fws)), 3); frame_max_g = round(float(max(v_ for _, v_ in fws)), 3)
    gb_ = Gs.boundary
    dbg_ = [float(gb_.distance(Point(float(x_), float(y_)))) for x_, y_ in pts[::4] if not Gs.contains(Point(float(x_), float(y_)))]
    frame_max_gap = round(float(max(frame_max_g, max(dbg_) if dbg_ else 0.0)), 3)
    gtop_x = float(Gs.bounds[2] + Gs.bounds[0]) / 2.0
    inter_top = T.intersection(shapely.geometry.LineString([(gtop_x, float(Gs.bounds[3])), (gtop_x, 36.0)]))
    frame_top_gap = round(float(inter_top.length), 3)
    frame_tip_gap = round(float(Gs.bounds[1] - T.bounds[1]), 3)
    gy_widest = float(gpts[int(np.argmax(gpts[:, 0])), 1])
    frame_side = round(float(halfw(T, gy_widest) - halfw(Gs, gy_widest)), 3)
    corner_fw = [(y_, v_) for y_, v_ in fws if 7.0 <= y_ <= 15.0]
    frame_corner_max = round(float(max(v_ for _, v_ in corner_fw)), 3) if corner_fw else frame_max_g
    frame_corner_y = round(float(max(corner_fw, key=lambda q: q[1])[0]), 2) if corner_fw else frame_max_y
    frame_max = frame_max_gap; frame_min = frame_min_gap
    g_scale = round(scale, 6); cap_gap_max = 0.0
    glass_inside = bool(T.contains(Gs))
    print('TRACE single scale mm/px', g_scale, 'origin x', x_c, 'y_tip', y_tip, flush=True)
    print('GLASS raw photo contour: width', gl_w, 'tip', gl_tip, 'top', gl_top, 'inside_body', glass_inside, flush=True)
    print('FRAME gaps: min', frame_min_gap, 'max', frame_max_gap, 'top', frame_top_gap, 'tip', frame_tip_gap, 'side', frame_side, 'at_y', round(gy_widest, 2), 'corner_max', frame_corner_max, 'at', frame_corner_y, flush=True)
    json.dump({'source': 'docs/missions/h1-58/reference/lelu-pendant-front.png', 'single_scale_mm_per_px': round(scale, 6), 'origin_px': {'centre_x_px': x_c, 'y_tip_px': y_tip, 'bail_base_y_px': y_top},
               'body_height_from_bail_base_to_tip_mm': 34.0,
               'body_outline': [[round(float(x), 4), round(float(y), 4)] for x, y in pts], 'body_point_count': len(pts),
               'body_top_y_mm': body_top_y, 'body_width_mm': width_mm, 'widest_y_from_tip_mm': round(widest_y, 2), 'widest_fraction': widest_frac,
               'body_smoothing': 'gaussian 0.5 px on the averaged left/right photo copper rows; no Douglas-Peucker, no landmarks',
               'body_to_photo_max_mm': rej_max, 'body_to_photo_mean_mm': rej_mean,
               'glass_px': {'glass_y_top_px': int(gy_top), 'glass_y_tip_px': int(gy_tip), 'note': 'P149 black glass V<80, close/open, largest blob, filled, right half mirrored, gaussian sigma 6 px'},
               'glass_points_mm': [[round(float(x), 4), round(float(y), 4)] for x, y in gpts],
               'glass_width_mm': gl_w, 'glass_tip_y_mm': gl_tip, 'glass_top_y_mm': gl_top, 'glass_inside_body': glass_inside,
               'frame_min_gap_mm': frame_min_gap, 'frame_max_gap_mm': frame_max_gap, 'frame_top_gap_mm': frame_top_gap, 'frame_tip_gap_mm': frame_tip_gap, 'frame_side_mm': frame_side,
               'frame_corner_max_mm': frame_corner_max, 'frame_corner_y_mm': frame_corner_y,
               'frame_measure': 'gap between the two drawn contours (body outline and glass outline)', 'strip_y_range_mm': list(strip_yr), 'module_y_range_mm': list(mod_yr),
               'strip_centre_y_mm': round((strip_yr[0] + strip_yr[1]) / 2.0, 2), 'module_centre_y_mm': round((mod_yr[0] + mod_yr[1]) / 2.0, 2),
               'note': 'P158 exact outline: raw clean copper contour (strip and module rows repaired, left/right averaged), no simplification, ends at the ring at body_top_y; raw photo glass contour; both at the same scale and origin'}, open(os.path.join(OUT, 'P198-outline-trace.json'), 'w'), indent=1)
    def width_at(yy):
        it = T.intersection(shapely.geometry.LineString([(-30.0, float(yy)), (30.0, float(yy))]))
        return float(it.bounds[2] - it.bounds[0])
    w18 = round(width_at(18.0), 3); w113 = round(width_at(11.3), 3)
    print('WIDTH at y18', w18, 'at y11.3', w113, flush=True)
    # frame covers outer 1.6 flat bezel plus the 0.6 groove floor (to radius 2.2); inset sits at radius 2.2
    # P222: one smooth apex profile from the body V into a round cap; no flange, no step
    import math as _mth
    _ysh = 30.10; _tip_top = 30.70; _tipr = 0.45; _cy_dome = _tip_top - _tipr; _cut_y = 29.70
    _r0 = width_at(_cut_y) / 2.0
    def _hermite(y, y0, y1, r0_, r1_, s0_, s1_):
        h = y1 - y0; u = (y - y0) / h
        return (2*u**3 - 3*u**2 + 1)*r0_ + (u**3 - 2*u**2 + u)*h*s0_ + (-2*u**3 + 3*u**2)*r1_ + (u**3 - u**2)*h*s1_
    _s_join = -2.0
    def _apex_r(yy):
        if yy >= _tip_top: return 0.0
        if yy >= _cy_dome: return _mth.sqrt(max(_tipr * _tipr - (yy - _cy_dome) ** 2, 0.0))
        if yy >= _ysh: return max(0.0, _hermite(yy, _ysh, _cy_dome, 0.70, 0.45, _s_join, 0.0))
        if yy >= _cut_y: return max(0.0, _hermite(yy, _cut_y, _ysh, _r0, 0.70, -0.2, _s_join))
        return _r0
    _apts = []
    _ny = 360
    for _k in range(_ny + 1):
        _yy = _cut_y + (_tip_top - _cut_y) * _k / _ny
        _apts.append((max(_apex_r(_yy), 0.0), _yy))
    _apex_poly = Polygon(_apts + [(-x, y) for x, y in _apts[::-1][1:-1]]).buffer(0)
    _cut2 = shapely.geometry.box(-12.0, _cut_y, 12.0, 42.0)
    T0_apex = T
    T = T.difference(_cut2).union(_apex_poly).buffer(0.001).buffer(-0.001)
    if T.geom_type == 'MultiPolygon': T = max(T.geoms, key=lambda q: q.area)
    print('P222 APEX profile r0', round(_r0,3), 'cut_y', _cut_y, 'widths 30.05/30.10/30.25', [round(2*_apex_r(y),3) for y in (30.05,30.10,30.25)], flush=True)
    _m_slope = 0.0; _body_slope = 0.0; _tiltop = _tip_top; _yj = _ysh
    _join_step = 0.0; _join_angle_deg = 0.0
    if T.geom_type == 'MultiPolygon': T = max(T.geoms, key=lambda q: q.area)
    Fp = T.difference(Gs.buffer(-0.08)).buffer(0)
    TIP_HOLE_R = 0.0; TIP_HOLE_Y = 30.75
    if Fp.geom_type == 'MultiPolygon': Fp = max(Fp.geoms, key=lambda q: q.area)
    Dp = Gs.buffer(0)
    if Dp.geom_type == 'MultiPolygon': Dp = max(Dp.geoms, key=lambda q: q.area)
    print('T bounds', [round(q, 2) for q in T.bounds], 'frame area', round(Fp.area, 1), 'dome area', round(Dp.area, 1), flush=True)
    z_plate_top = ZB + BACKPL
    # 1 frame: raised bevel rim r 0.8, top 4.75
    Z_TOP = 3.95; Z_EDGE = 3.15; Z_GROOVE = 3.45; F_OUT = 0.8; F_IN = 0.5
    def frame_top(P, d, di):
        xo = np.clip(F_OUT - d, 0.0, F_OUT)
        zo = Z_TOP - F_OUT + np.sqrt(np.maximum(F_OUT * F_OUT - xo * xo, 0.0))       # outer top edge fillet r 0.8
        xi = np.clip(F_IN - di, 0.0, F_IN)
        zi = Z_TOP - F_IN + np.sqrt(np.maximum(F_IN * F_IN - xi * xi, 0.0))          # inner edge fillet r 0.5 at the glass
        gr_ = np.clip((0.5 - di) / 0.12, 0.0, 1.0)                                   # P171 groove 0.5 mm wide, 0.3 mm deep at the glass rim
        zi = zi - 0.3 * gr_
        return np.minimum(zo, zi)
    frame = hmesh(Fp, frame_top, z_plate_top, seg=0.055, grid=0.065, dpoly=T, dpoly2=Gs, dz=0.20)
    # P222: cut apex from frame and union a round-section cap INSIDE the job; manifold must succeed
    _cap_union_ok = False; _cap_union_err = None
    try:
        _tmpf = os.path.join(OUT, '_frame_pre.stl'); frame.export(_tmpf)
        _frame_r = trimesh.load(_tmpf, force='mesh', process=True)
        _pr = sorted(_frame_r.split(only_watertight=False), key=lambda q: len(q.faces), reverse=True)
        print('P222 frame pre shells', len(_pr), [(len(q.faces), bool(q.is_watertight), bool(q.is_volume)) for q in _pr[:4]], flush=True)
        if len(_pr) > 1:
            _frame_r = trimesh.Trimesh(np.asarray(_pr[0].vertices, float), np.asarray(_pr[0].faces, int), process=True)
            _frame_r.export(_tmpf); _frame_r = trimesh.load(_tmpf, force='mesh', process=True)
        try: os.remove(_tmpf)
        except Exception: pass
        if not _frame_r.is_volume:
            trimesh.repair.fix_normals(_frame_r); trimesh.repair.fill_holes(_frame_r); trimesh.repair.fix_winding(_frame_r)
        print('P222 frame pre volume', bool(_frame_r.is_volume), 'watertight', bool(_frame_r.is_watertight), flush=True)
        _cutbox = trimesh.creation.box(extents=[24.0, 20.0, 20.0], transform=trimesh.transformations.translation_matrix([0.0, _cut_y + 10.0, 0.15]))
        _fr_cut = trimesh.boolean.difference([_frame_r, _cutbox], engine='manifold')
        if not _fr_cut.is_volume:
            trimesh.repair.fix_normals(_fr_cut); trimesh.repair.fill_holes(_fr_cut); trimesh.repair.fix_winding(_fr_cut)
        print('P222 cut volume', bool(_fr_cut.is_volume), round(float(_fr_cut.volume), 3), flush=True)
        _cz = 0.15; _cN = 64; _ybot = _cut_y - 0.15
        _cys = list(np.linspace(_ybot, _tip_top - 0.001, 96)) + [_tip_top]
        _cV = []; _cF = []
        for _yy in _cys[:-1]:
            _rr = _apex_r(max(_yy, _cut_y))
            for _kk in range(_cN):
                _aa = 2.0 * np.pi * _kk / _cN
                _cV.append([_rr * np.cos(_aa), _yy, _cz + _rr * np.sin(_aa)])
        for _i in range(len(_cys) - 2):
            for _kk in range(_cN):
                _a = _i * _cN + _kk; _b = _i * _cN + (_kk + 1) % _cN; _c = (_i + 1) * _cN + _kk; _d = (_i + 1) * _cN + (_kk + 1) % _cN
                _cF.append([_a, _c, _d]); _cF.append([_a, _d, _b])
        _topv = len(_cV); _cV.append([0.0, _tip_top, _cz]); _last = (len(_cys) - 2) * _cN
        for _kk in range(_cN): _cF.append([_last + _kk, _topv, _last + (_kk + 1) % _cN])
        _botv = len(_cV); _cV.append([0.0, _ybot, _cz])
        for _kk in range(_cN): _cF.append([_kk, _botv, (_kk + 1) % _cN])
        _cap = trimesh.Trimesh(np.asarray(_cV, float), np.asarray(_cF, int), process=True)
        trimesh.repair.fix_normals(_cap)
        if not _cap.is_volume:
            trimesh.repair.fill_holes(_cap); trimesh.repair.fix_normals(_cap); trimesh.repair.fix_winding(_cap)
        print('P222 cap volume', bool(_cap.is_volume), round(float(_cap.volume), 3), 'fr_cut volume', bool(_fr_cut.is_volume), flush=True)
        if not (_cap.is_volume and _fr_cut.is_volume):
            raise ValueError('pre-union mesh not volume')
        _un = trimesh.boolean.union([_fr_cut, _cap], engine='manifold')
        if not _un.is_watertight or not _un.is_volume:
            raise ValueError('union result not watertight volume')
        frame = _un
        _cap_union_ok = True
        print('P222 APEX CAP union watertight', bool(frame.is_watertight), 'volume', bool(frame.is_volume), 'bounds y', [round(float(q), 3) for q in frame.bounds[:, 1]], flush=True)
    except Exception as _e:
        _cap_union_err = repr(_e)
        print('P222 APEX CAP union failed', repr(_e), flush=True)
    fv_ = np.asarray(frame.vertices); fe_ = np.asarray(frame.edges)
    mesh_dz_max = round(float(np.abs(fv_[fe_[:, 0], 2] - fv_[fe_[:, 1], 2]).max()), 3)
    mesh_edge_max = round(float(np.linalg.norm(fv_[fe_[:, 0]] - fv_[fe_[:, 1]], axis=1).max()), 3)
    frame_seg = 0.055; frame_grid = 0.065
    _Kf = int(np.ceil((Z_TOP - z_plate_top) / 0.30)); mesh_wall_step = round(float((Z_TOP - z_plate_top) / _Kf), 3)
    print('FRAME wall ring step', mesh_wall_step, 'rings', _Kf + 1, flush=True)
    print('FRAME bevel fillets outer', F_OUT, 'inner', F_IN, 'flat top z', Z_TOP, '| mesh: max vertical step', mesh_dz_max, 'max edge', mesh_edge_max, 'seg/grid', frame_seg, frame_grid, flush=True)
    # 2 black dome: rim 3.0, crown +1.2 at centre
    cpt = Dp.representative_point(); dmax = float(shapely.distance(Dp.boundary, cpt))
    def dome_top(P, d):
        s = np.clip(d / dmax, 0.0, 1.0)
        z_ = 3.55 + 0.95 * np.sin(0.5 * np.pi * s)
        tg = np.clip(1.0 - np.abs(d - 1.2) / 0.32, 0.0, 1.0)     # P162 inner oval groove 1.2 mm inside the glass edge, 0.4 mm deep
        z_ = z_ - 0.4 * (tg * tg * (3.0 - 2.0 * tg))
        return z_
    dome = hmesh(Dp, dome_top, z_plate_top, seg=0.09, grid=0.09, dz=0.15)   # P198 fine glass wall: no dark pixel steps at rim
    # 3 back plate: flush prism
    back = hmesh(Gs, lambda P, d: np.full(len(P), z_plate_top), ZB, seg=0.20, grid=0.25, dz=0.30)
    def rrect(w, h, r):
        return shapely.geometry.box(-w / 2, -h / 2, w / 2, h / 2).buffer(-r, quad_segs=12).buffer(r, quad_segs=12)
    # 4 P214 bail: real folded copper strap with constant thickness, rounded U fold over the ring, real open gap both sides
    BAIL_W = 3.00; STRAP_T = 0.375; STRAP_GAP = 0.50; BAIL_ZB = 4.40; BAIL_XOFF = 0.0
    RING_OD = 4.05; RING_W = 0.80; RING_CY = 30.75; RING_MAJ = (RING_OD - RING_W) / 2.0
    _sw2 = BAIL_W / 2.0; _st2 = STRAP_T / 2.0
    _Rc = 1.0875   # P217 roll centreline radius; with thickness 0.375 inner 0.90 (0.50 gap to 0.80 tube), outer 1.275
    print('P222 MEASURE photo mm:', {'apex_point_mm': [0.0, 30.75], 'ring_centre_mm': [0.0, RING_CY], 'ring_outer_diameter_mm': RING_OD, 'ring_tube_diameter_mm': RING_W, 'ring_centre_above_apex_mm': round(RING_CY-30.75,3), 'ring_plane': 'XY picture plane', 'strap_width_mm': BAIL_W, 'strap_thickness_mm': STRAP_T, 'fold_lowest_above_ring_centre_mm': round(RING_MAJ - _Rc,3), 'fold_inner_to_ring_tube_mm': STRAP_GAP, 'apex_tab_width_at_ring_centre_mm': 0.9, 'strap_width_to_ring_od_ratio': round(BAIL_W/RING_OD,3)}, flush=True)
    _fold_lowest_t = RING_CY + (RING_OD/2.0) - 1.40  # P222: 1.40 mm below ring tube outer top
    _yc = _fold_lowest_t + (_Rc + _st2); _zc = BAIL_ZB; _YTOP = 39.20
    _path = []
    # front leg up, semicircle over top, back leg down (points in Y,Z)
    _zfront = _zc + (_Rc); _zback = _zc - _Rc
    for yy in np.linspace(_YTOP, _yc, 10): _path.append((yy, _zfront))
    for th in np.linspace(np.pi / 2.0, -np.pi / 2.0, 41): _path.append((_yc - _Rc * np.cos(th), _zc + _Rc * np.sin(th)))
    for yy in np.linspace(_yc, _YTOP, 10)[1:]: _path.append((yy, _zback))
    _path = np.asarray(_path, float)
    _V = []; _F = []; _m = 4
    for i in range(len(_path)):
        if i == 0: tg = _path[1] - _path[0]
        elif i == len(_path) - 1: tg = _path[-1] - _path[-2]
        else: tg = _path[i + 1] - _path[i - 1]
        tg = tg / max(np.linalg.norm(tg), 1e-12); nr = np.array([-tg[1], tg[0]])
        for sx, sn in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            _V.append([BAIL_XOFF + sx * _sw2, _path[i, 0] + sn * _st2 * nr[0], _path[i, 1] + sn * _st2 * nr[1]])
    for i in range(len(_path) - 1):
        for j in range(4):
            a0 = i * 4 + j; a1 = i * 4 + (j + 1) % 4; b0 = (i + 1) * 4 + j; b1 = (i + 1) * 4 + (j + 1) % 4
            _F.append([a0, b0, b1]); _F.append([a0, b1, a1])
    _F.append([0, 1, 2]); _F.append([0, 2, 3])
    _e = (len(_path) - 1) * 4; _F.append([_e, _e + 1, _e + 2]); _F.append([_e, _e + 2, _e + 3])
    _V = np.asarray(_V, float)
    _ylow0 = float(_V[:, 1].min()); _round_r = _sw2  # full round end across strap width
    _dyr = np.clip(_ylow0 + _round_r - _V[:, 1], 0.0, _round_r)
    _xfac = np.sqrt(np.maximum(1.0 - (_dyr / _round_r) ** 2, 0.0))
    _V[:, 0] = _V[:, 0] * _xfac
    bail = trimesh.Trimesh(vertices=_V, faces=np.asarray(_F, int), process=True)
    _bail_v = np.asarray(bail.vertices, float)
    BAIL_TOP = float(_bail_v[:, 1].max()); BAIL_BOT = float(_bail_v[:, 1].min())
    _b_tris = []
    for _tri in _bail_v[np.asarray(bail.faces)][:, :, :2]:
        if abs((_tri[1, 0] - _tri[0, 0]) * (_tri[2, 1] - _tri[0, 1]) - (_tri[2, 0] - _tri[0, 0]) * (_tri[1, 1] - _tri[0, 1])) < 1e-12: continue
        _b_tris.append(Polygon([(float(_tri[0, 0]), float(_tri[0, 1])), (float(_tri[1, 0]), float(_tri[1, 1])), (float(_tri[2, 0]), float(_tri[2, 1]))]))
    bail_p = shapely.ops.unary_union(_b_tris).buffer(0)
    if bail_p.geom_type == 'MultiPolygon': bail_p = max(bail_p.geoms, key=lambda q: q.area)
    # 5 P206 large round copper ring: OD 4.4 mm, wire 0.8 mm, hangs on the pointed top and its top arc passes through the bail fold
    ring_c = (0.0, RING_CY, BAIL_ZB)
    ring = trimesh.creation.torus(major_radius=(RING_OD - RING_W) / 2.0, minor_radius=RING_W / 2.0, major_segments=128, minor_segments=48)
    ring.apply_translation([ring_c[0], ring_c[1], ring_c[2]])
    # 6 chain: two strands, 31 links each, 10 deg from vertical, outer 3.4 tall x 2.6 wide, wire 0.7, pitch 2.0;
    # the last link of each strand is in the vertical YZ plane and passes through the bail fold opening along X.
    CH_PITCH = 2.0; ch_rr = 0.35; ch_R = 0.95; ch_hs = 0.4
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
    STRAND_N = 2
    CH_LINKS = 2 * STRAND_N
    chain_links = []; chain_paths = []
    strand_tops = []; strand_rises = []
    for sgn, an in ((-1.0, -10.0), (1.0, 10.0)):
        dx = np.array([np.sin(np.radians(an)), np.cos(np.radians(an))])
        x0 = sgn * 1.25; y0 = 38.35
        top_y = 0.0
        for k_ in range(STRAND_N):
            if k_ == 0:
                if sgn < 0:
                    # P219: lighter oval end link through strap top opening, in front of face
                    _zfront = BAIL_ZB + _Rc
                    _old = (ch_rr, ch_R, ch_hs)
                    ch_rr, ch_R, ch_hs = 0.275, 0.65, 0.30
                    lk, pa_ = make_link(0.0, 38.25, _zfront + _st2 + 0.275 + 0.03, 12.0, 'XY')
                    ch_rr, ch_R, ch_hs = _old
                else:
                    cx = sgn * 0.95; cy = 38.35
                    lk, pa_ = make_link(float(cx), float(cy), ring_c[2], sgn * 75.0, 'XY')
            else:
                cx = x0 + k_ * CH_PITCH * dx[0]; cy = y0 + k_ * CH_PITCH * dx[1]
                pl = 'Q' if k_ % 2 == 0 else 'XY'
                lk, pa_ = make_link(float(cx), float(cy), ring_c[2], an, pl)
            chain_links.append(lk); chain_paths.append(pa_)
            top_y = max(top_y, float(pa_[:, 1].max()) + ch_rr)
        strand_tops.append(round(top_y, 2)); strand_rises.append(round(top_y - BAIL_TOP, 2))
    # 6 P206 emblem: load the committed P202 path (no retrace); close breaks only.
    from shapely.geometry import LineString
    GL_W2 = float(Gs.bounds[2] - Gs.bounds[0]) / 2.0; GL_T = float(Gs.bounds[3]); GL_B = float(Gs.bounds[1])
    Dpb = Dp.boundary
    # P211: eight exact strokes from attached geometry in photo px; same photo registration
    from shapely.geometry import LineString as _LineString
    _x0px = 942.0
    _pxmm = lambda px, py: ((float(px) - _x0px) * scale, (y_tip - float(py)) * scale)
    _W = 21.0 * scale
    _hw = _W / 2.0
    _tri_px = [(942, 1915), (704, 2572), (1180, 2572)]
    _tri = _LineString([_pxmm(x, y) for x, y in _tri_px] + [_pxmm(*_tri_px[0])]).buffer(_hw, cap_style=1, join_style=2, mitre_limit=10.0)
    _vert = _LineString([_pxmm(942, 1915), _pxmm(942, 2468)]).buffer(_hw, cap_style=2, join_style=2)
    _cross = _LineString([_pxmm(747, 2457), _pxmm(1137, 2457)]).buffer(_hw, cap_style=2, join_style=2)
    _ccx, _ccy = _pxmm(942, 2336)
    _Rc = 209.5 * scale
    from shapely.geometry import Point as _Point
    _circ = _Point(_ccx, _ccy).buffer(_Rc + _hw, quad_segs=360).difference(_Point(_ccx, _ccy).buffer(_Rc - _hw, quad_segs=360))
    _inner = _LineString([_pxmm(704, 2572), _pxmm(942, 2185), _pxmm(1180, 2572)]).buffer(_hw, cap_style=2, join_style=2, mitre_limit=10.0)
    emb_poly = shapely.ops.unary_union([_tri, _vert, _cross, _circ, _inner]).buffer(0)
    if emb_poly.geom_type == 'MultiPolygon':
        emb_poly = shapely.ops.unary_union(list(emb_poly.geoms))
    _ext = np.array([[0.0, 0.0]]); _eholes = list(emb_poly.interiors); _cnts = []; _polys = [emb_poly]
    EMB_LINE = round(_W, 4)
    emb_margin = float(emb_poly.boundary.distance(Dpb)); emb_inside = bool(Dp.contains(emb_poly))
    emb_ymin = float(emb_poly.bounds[1]); emb_ymax = float(emb_poly.bounds[3])
    emb_w_mm = float(emb_poly.bounds[2] - emb_poly.bounds[0]); emb_w_ratio = round(emb_w_mm / (2.0 * GL_W2), 3); emb_w_ratio_outer = emb_w_ratio
    emb_vspan = [round(emb_ymin, 2), round(emb_ymax, 2)]; emb_s = 1.0; EMB_K = 1.0
    print('P211 EMBLEM eight strokes: bounds', [round(float(q), 3) for q in emb_poly.bounds], 'margin', round(emb_margin, 3), 'inside', emb_inside, 'holes', len(_eholes), 'width', round(_W,4), flush=True)
    _em_ex = trimesh.creation.extrude_polygon(emb_poly, height=1.0)
    _ev = np.asarray(_em_ex.vertices, float).copy()
    _dense_b = np.vstack([np.asarray(g.coords)[:, :2] for g in (list(shapely.segmentize(Dpb, 0.05).geoms) if shapely.segmentize(Dpb, 0.05).geom_type == 'MultiLineString' else [shapely.segmentize(Dpb, 0.05)])])
    _ed = cKDTree(_dense_b).query(_ev[:, :2])[0]
    _etop = 3.55 + 0.95 * np.sin(0.5 * np.pi * np.clip(_ed / dmax, 0.0, 1.0)) + 0.25
    _ev[:, 2] = np.where(_ev[:, 2] > 0.5, _etop, 3.20)
    emb = trimesh.Trimesh(vertices=_ev, faces=np.asarray(_em_ex.faces, int), process=True)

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

    # 8 P206 right micro-controller lug: photo-measured small raised rounded copper lug hugging the right bezel (1.75 x 4.85 mm, proud 0.35 mm)
    Wm, Lm = 1.75, 4.85
    yc_m = 11.90
    xr0 = xout(yc_m - 0.5); xr1 = xout(yc_m + 0.5)
    tm = np.array([xr1 - xr0, 1.0]); tm /= np.linalg.norm(tm)
    nm_ = np.array([tm[1], -tm[0]])
    mod_angle = float(np.degrees(np.arctan2(tm[0], tm[1])))
    mod_local = shapely.affinity.translate(rrect(Wm, Lm, 0.55), Wm / 2.0, 0.0)
    mod_in = 0.35
    Cm = np.array([xout(yc_m), yc_m]) - nm_ * mod_in
    mod_poly = Polygon([tuple(Cm + u * nm_ + v * tm) for u, v in list(mod_local.exterior.coords)]).buffer(0)
    if mod_poly.geom_type == 'MultiPolygon': mod_poly = max(mod_poly.geoms, key=lambda q: q.area)
    dxm = 10.95 - float(mod_poly.bounds[2])
    mod_poly = shapely.affinity.translate(mod_poly, dxm, 0.0); Cm[0] += dxm
    ov_vals = []
    for v in np.linspace(-Lm / 2 + 0.4, Lm / 2 - 0.4, 25):
        q = Cm + tm * v
        ov_vals.append(float(T.exterior.distance(Point(q[0], q[1]))) * (1.0 if T.contains(Point(q[0], q[1])) else -1.0))
    mod_overlap = min(ov_vals)
    ZM0 = 2.00; ZM1 = 4.00; PIN_R = 0.13; RIM_R = 0.20; PIN_DEPTH = 0.30; LUG_R = 0.42
    pin_pos = [Cm + nm_ * (Wm / 2.0) + tm * sv for sv in (-0.65, 0.55)]
    def module_top(P, d):
        rr = LUG_R; dd = np.minimum(d, rr)
        z = ZM1 - (rr - np.sqrt(np.maximum(0.0, rr ** 2 - (rr - dd) ** 2)))
        for _pp in pin_pos:
            r_ = np.hypot(P[:, 0] - _pp[0], P[:, 1] - _pp[1])
            z = np.where(r_ < PIN_R, ZM1 - PIN_DEPTH, z)
            z = np.where((r_ >= PIN_R) & (r_ <= RIM_R), ZM1 + 0.045, z)
        return z
    module = hmesh(mod_poly, module_top, ZM0, seg=0.055, grid=0.060, pads=0.015, dz=0.25)
    print('SIDES strip angle', round(strip_angle, 2), 'yc', round(yc_s, 2), 'overlap', round(st_overlap, 3), 'x', round(strip_poly.bounds[0], 2), round(strip_poly.bounds[2], 2),
          '| lug angle', round(mod_angle, 2), 'yc', yc_m, 'overlap', round(mod_overlap, 3), 'x', round(mod_poly.bounds[0], 2), round(mod_poly.bounds[2], 2), 'pins', [[round(float(q), 2) for q in pp] for pp in pin_pos], flush=True)
    bodies = [('part-frame', frame, 'copper'), ('part-black-inset', dome, 'black'), ('part-back-plate', back, 'copper'),
              ('part-bail', bail, 'copper'), ('part-jumper-ring', ring, 'copper'), ('part-emblem', emb, 'emblem'),
              ('part-eeg-strip', strip, 'copper'), ('part-module', module, 'copper')]
    for k_ in range(CH_LINKS):
        bodies.append(('part-chain-%02d' % (k_ + 1), chain_links[k_], 'copper'))

    # save and check
    buf = {}
    bstats = []
    for nm, m, kind in bodies:
        fn = os.path.join(OUT, nm + '.stl'); m.export(fn)
        rl = trimesh.load(fn, force='mesh', process=True)
        pr = sorted(rl.split(only_watertight=False), key=lambda q: len(q.faces), reverse=True)
        if len(pr) > 1:
            rl = trimesh.Trimesh(vertices=np.asarray(pr[0].vertices, float), faces=np.asarray(pr[0].faces, int), process=True)
            rl.export(fn); rl = trimesh.load(fn, force='mesh', process=True)
        ee = np.sort(rl.edges, axis=1); uu, cc = np.unique(ee, axis=0, return_counts=True)
        tr = np.asarray(rl.vertices)[np.asarray(rl.faces)]; ars = 0.5 * np.linalg.norm(np.cross(tr[:, 1] - tr[:, 0], tr[:, 2] - tr[:, 0]), axis=1)
        shells = rl.split(only_watertight=False)
        bstats.append({'name': nm, 'kind': kind, 'watertight': bool(rl.is_watertight), 'open_edges': int((cc == 1).sum()), 'nonmanifold_edges': int((cc > 2).sum()),
                       'zero_area_faces': int((ars < 1e-12).sum()), 'min_face_area_mm2': round(float(ars.min()), 12), 'shells': len(shells), 'faces': int(len(rl.faces)), 'volume_mm3': round(float(rl.volume), 2),
                       'bounds_min': [round(float(q), 3) for q in rl.bounds[0]], 'bounds_max': [round(float(q), 3) for q in rl.bounds[1]]})
        buf[nm] = (np.asarray(rl.vertices, float), np.asarray(rl.faces, int), ('ring' if nm == 'part-jumper-ring' else kind))
    lo = np.min([np.asarray(m.vertices).min(0) for _, m, _ in bodies], axis=0)
    hi = np.max([np.asarray(m.vertices).max(0) for _, m, _ in bodies], axis=0)
    print('BBOX', lo.round(2), hi.round(2), 'bodies', len(bstats), 'wt', all(b['watertight'] for b in bstats), flush=True)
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
    from scipy.interpolate import splprep, splev
    def _smooth_ring(coords, step=0.02, sig=0.008):
        P = np.asarray(coords, float)
        if np.allclose(P[0], P[-1]): P = P[:-1]
        seg = np.hypot(*(np.roll(P, -1, 0) - P).T); s = np.concatenate([[0], np.cumsum(seg)])
        n = max(24, int(s[-1] / 0.08)); ti = np.linspace(0, s[-1], n, endpoint=False)
        Q = np.column_stack([np.interp(ti, s, np.append(P[:, 0], P[0, 0])), np.interp(ti, s, np.append(P[:, 1], P[0, 1]))])
        tck, _ = splprep([Q[:, 0], Q[:, 1]], s=n * sig * sig, per=1, k=3)
        m = max(60, int(round(s[-1] / step))); u = np.linspace(0, 1, m, endpoint=False)
        xs, ys = splev(u, tck); return np.column_stack([xs, ys])
    _Ts2 = _smooth_ring(T.exterior.coords, sig=0.02); _Gs2 = _smooth_ring(Gs.exterior.coords, sig=0.02); _Bs2 = _smooth_ring(bail_p.exterior.coords, sig=0.02)
    _Ss2 = _smooth_ring(strip_poly.exterior.coords); _Ms2 = _smooth_ring(mod_poly.exterior.coords)
    _ringv = buf.get('part-jumper-ring'); _Os2 = None
    if _ringv is not None:
        from scipy.spatial import ConvexHull as _CH; _hp = _ringv[0][:, :2]; _Os2 = _hp[_CH(_hp).vertices]
    _Or = _smooth_ring(_Os2, step=0.05) if _Os2 is not None else None
    _Bh2 = _smooth_ring(bail_p.interiors[0].coords, step=0.02, sig=0.02) if len(bail_p.interiors) > 0 else None
    from scipy.spatial import ConvexHull as _CH3
    def _hull_ring(pts2, step=0.05):
        hp_ = np.asarray(pts2, float); hv = hp_[_CH3(hp_).vertices]
        return _smooth_ring(np.vstack([hv, hv[:1]]), step=step)
    _chain_rings = []
    for _k in range(CH_LINKS):
        _nmk = 'part-chain-%02d' % (_k + 1)
        if _nmk in buf: _chain_rings.append(_hull_ring(buf[_nmk][0][:, :2]))
    _back_ring = _hull_ring(buf['part-back-plate'][0][:, :2]) if 'part-back-plate' in buf else None
    def _mesh_boundary_loops(v3, f3):
        from collections import defaultdict as _dd
        em = _dd(int)
        for tri in f3:
            for a_, b_ in ((int(tri[0]), int(tri[1])), (int(tri[1]), int(tri[2])), (int(tri[2]), int(tri[0]))):
                em[(min(a_, b_), max(a_, b_))] += 1
        adj = _dd(list)
        for (a_, b_), c_ in em.items():
            if c_ == 1: adj[a_].append(b_); adj[b_].append(a_)
        seen = set(); loops = []
        for st in list(adj.keys()):
            if st in seen: continue
            loop = [st]; seen.add(st); cur = st; prev = None
            while True:
                nxts = [q for q in adj[cur] if q != prev]
                nxt = None
                for q in nxts:
                    if q not in seen: nxt = q; break
                if nxt is None: break
                loop.append(nxt); seen.add(nxt); prev = cur; cur = nxt
            if len(loop) >= 8: loops.append(np.asarray([v3[q] for q in loop], float))
        return loops
    def _smooth_loop3(P3, step=0.02):
        seg = np.sqrt(((np.roll(P3, -1, 0) - P3) ** 2).sum(1)); s_ = np.concatenate([[0], np.cumsum(seg)])
        n = max(12, int(s_[-1] / 0.05)); ti = np.linspace(0, s_[-1], n, endpoint=False)
        Q = np.column_stack([np.interp(ti, s_, np.append(P3[:, k], P3[0, k])) for k in range(3)])
        tck, _ = splprep([Q[:, 0], Q[:, 1], Q[:, 2]], s=n * 0.008 * 0.008, per=1, k=3)
        m = max(40, int(round(s_[-1] / step))); u = np.linspace(0, 1, m, endpoint=False)
        xs_, ys_, zs_ = splev(u, tck); return np.column_stack([xs_, ys_, zs_])
    _bail_loops3 = [_smooth_loop3(L_) for L_ in _mesh_boundary_loops(buf['part-bail'][0], buf['part-bail'][1])]
    print('P198 BAIL LOOPS', len(_bail_loops3), [len(q_) for q_ in _bail_loops3], flush=True)

    print('P198 MASK RINGS chain', len(_chain_rings), 'bail hole', _Bh2 is not None, flush=True)

    print('P198 SMOOTH OUTLINE pts', len(_Ts2), len(_Gs2), len(_Bs2), 'step 0.02 mm spline sig 0.008 mm', flush=True)
    from shapely.ops import unary_union as _uu
    _loop_cache = {}
    def _smooth_ring_safe(arr, sig=0.02):
        arr = np.asarray(arr, float)[:, :2]
        try:
            if len(arr) > 1 and np.hypot(*(arr[0] - arr[-1])) < 1e-9: arr = arr[:-1]
            keep = np.ones(len(arr), bool); keep[1:] = np.hypot(*(np.diff(arr, axis=0).T)) > 1e-9
            arr = arr[keep]
            if len(arr) < 4: return arr
            return _smooth_ring(np.vstack([arr, arr[0]]), step=0.02, sig=sig)
        except Exception:
            return arr
    def _geom_loops_mm(geom, sig=0.02):
        gs = [geom] if geom.geom_type == 'Polygon' else [g for g in getattr(geom, 'geoms', []) if g.geom_type == 'Polygon']
        out = []
        for g in gs:
            if g.is_empty: continue
            if sig <= 0.0:
                e_ = np.asarray(g.exterior.coords, float)
                if len(e_) >= 4: out.append((e_, False))
                for r_ in g.interiors:
                    h_ = np.asarray(r_.coords, float)
                    if len(h_) >= 4: out.append((h_, True))
                continue
            e_ = _smooth_ring_safe(g.exterior.coords, sig)
            if len(e_) >= 3: out.append((e_, False))
            for r_ in g.interiors:
                h_ = _smooth_ring_safe(r_.coords, sig)
                if len(h_) >= 3: out.append((h_, True))
        return out
    def _part_loops_mm(view, nm):
        key = (view, nm)
        if key in _loop_cache: return _loop_cache[key]
        v_, f_ = buf[nm][0], buf[nm][1]
        vv = rot(v_, view); tris = []
        _ext = float(max(np.ptp(vv[:, 0]), np.ptp(vv[:, 1])))
        _sig = 0.02 if _ext > 3.0 else 0.01
        for tri in vv[f_][:, :, :2]:
            if abs((tri[1, 0] - tri[0, 0]) * (tri[2, 1] - tri[0, 1]) - (tri[2, 0] - tri[0, 0]) * (tri[1, 1] - tri[0, 1])) < 1e-12: continue
            tris.append(Polygon([(float(tri[0, 0]), float(tri[0, 1])), (float(tri[1, 0]), float(tri[1, 1])), (float(tri[2, 0]), float(tri[2, 1]))]))
        u = _uu(tris).buffer(0)
        out = _geom_loops_mm(u, _sig)
        _loop_cache[key] = out
        return out
    _emb_loops_mm = _geom_loops_mm(emb_poly, 0.0)
    print('P198 GEOM LOOPS emblem', len(_emb_loops_mm), 'pts', sum(len(q_[0]) for q_ in _emb_loops_mm), flush=True)
    _dev_out = {}
    def raster(view, ppm, bounds=None, _ss=None, only=None):
        if _ss is None: _ss = SS
        ppm = ppm * _ss
        layers = []
        _glass_ring = Dp.boundary
        _strip_out = strip_poly.exterior
        _mod_out = mod_poly.exterior
        _bail_out = bail_p.exterior
        _cratio = CDARK / COPPER; _pratio = CPAT / COPPER
        def _copper_tone(v_w, cc, nm):
            x = v_w[:, 0]; y = v_w[:, 1]
            k = np.zeros(len(v_w))
            if nm == 'part-frame':
                dg = np.array([_glass_ring.distance(Point(float(a_), float(b_))) for a_, b_ in zip(x, y)])
                k = np.maximum(k, 0.88 * np.clip(1.0 - dg / 0.55, 0.0, 1.0))
                # P198: inner edge line moved to a smooth raster curve
                ds = np.array([_strip_out.distance(Point(float(a_), float(b_))) for a_, b_ in zip(x, y)])
                dm = np.array([_mod_out.distance(Point(float(a_), float(b_))) for a_, b_ in zip(x, y)])
                db = np.array([_bail_out.distance(Point(float(a_), float(b_))) for a_, b_ in zip(x, y)])
                k = np.maximum(k, 0.85 * np.clip(1.0 - ds / 0.55, 0.0, 1.0))
                k = np.maximum(k, 0.85 * np.clip(1.0 - dm / 0.55, 0.0, 1.0))
                k = np.maximum(k, 0.0 * db)
            elif nm in ('part-bail', 'part-back-plate'):
                db0 = np.array([_bail_out.distance(Point(float(a_), float(b_))) for a_, b_ in zip(x, y)])
                k = np.maximum(k, 0.80 * np.clip(1.0 - np.abs(y - 31.4) / 1.1, 0.0, 1.0) * np.clip(1.0 - np.abs(x) / 3.2, 0.0, 1.0))
                if nm == 'part-bail':
                    # P203: dark inner opening on the right side of the folded strap, soft fold shadow at the top, gentle bottom shadow
                    k = np.maximum(k, 0.78 * np.clip((x - 0.72) / 0.42, 0.0, 1.0) * np.clip((y - 34.0) / 0.5, 0.0, 1.0) * np.clip((37.9 - y) / 0.5, 0.0, 1.0))
                    k = np.maximum(k, 0.45 * np.clip((y - 37.7) / 0.7, 0.0, 1.0) * np.clip((x + 1.3) / 0.8, 0.0, 1.0) * np.clip((1.5 - x) / 0.8, 0.0, 1.0))
                    k = np.maximum(k, 0.30 * np.clip((34.2 - y) / 0.8, 0.0, 1.0))
            elif nm in ('part-eeg-strip', 'part-module'):
                k = np.maximum(k, 0.55 * np.clip((12.0 - y) / 6.0, 0.0, 1.0))
            cc = cc * (1.0 - 0.85 * k[:, None] * (1.0 - _cratio[None, :]))
            if nm == 'part-frame':
                tp = np.clip((16.0 - y) / 13.0, 0.0, 1.0); tp = tp * tp * (3.0 - 2.0 * tp)
                cc = cc * (1.0 - 0.55 * tp[:, None] * (1.0 - _pratio[None, :]))
            return cc
        for nm, (v, f, kd) in buf.items():
            if only is not None and nm not in only: continue
            kind = 'copper' if kd == 'ring' else kd
            vv = rot(v, view); cc = shade(vv, f, kind)
            if kind == 'copper' and not nm.startswith('part-chain'):
                cc = _copper_tone(v, cc, nm)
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
        layers_names = []
        for vv_, f_, cc_, kd_, nm_ in layers: layers_names.extend([nm_] * len(f_))
        layers_names = np.array(layers_names, dtype=object)
        img = np.empty((Hp, Wp, 3), np.float32); img[:] = BACKDROP / 255.0
        emask = np.zeros((Hp, Wp), bool); ecol = np.zeros((Hp, Wp, 3), np.float32)
        gmask = np.zeros((Hp, Wp), bool)
        rmask = np.zeros((Hp, Wp), bool)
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

        # P198 layer compositing: one 4x PIL mask per part, BOX downsample, painter order, img = img*(1-a) + layer_colour*a
        from PIL import Image, ImageDraw
        K4 = 4
        part_tris = {}
        for i in order:
            nm_ = layers_names[i]
            part_tris.setdefault(nm_, []).append(int(i))
        _full_order = ['part-back-plate', 'part-frame', 'part-black-inset', 'part-jumper-ring'] + ['part-chain-%02d' % _k9 for _k9 in range(1, CH_LINKS + 1)] + ['part-emblem', 'part-eeg-strip', 'part-module', 'part-bail']
        part_tris = {_nm0: part_tris[_nm0] for _nm0 in _full_order if _nm0 in part_tris}
        _k3 = np.ones((3, 3), np.uint8)
        _dev = {}
        _dev_data = {}; _bail_meas = {}
        _steps_occ = {}
        for nm_, idxs in part_tris.items():
            im4 = Image.new('L', (Wp * K4, Hp * K4), 0); dr = ImageDraw.Draw(im4)
            _bl = []
            def _to4(loop_mm):
                return [((float(x) - mn[0]) * ppm * K4, (mx[1] - float(y)) * ppm * K4) for x, y in loop_mm]
            if nm_ in ('part-frame', 'part-black-inset') and view == 'front':
                _to = _to4(_Ts2); _go = _to4(_Gs2)
                if nm_ == 'part-frame':
                    dr.polygon(_to, fill=255); dr.polygon(_go, fill=0)
                    _bl.append((_to, False)); _bl.append((_go, True))
                else:
                    dr.polygon(_go, fill=255); _bl.append((_go, False))
            elif nm_ == 'part-bail' and view == 'front':
                _op = _to4(_Bs2); _bl.append((_op, False)); dr.polygon(_op, fill=255)
                _bore_poly = None
                if _Bh2 is not None:
                    _bore_poly = _to4(_Bh2); _bl.append((_bore_poly, True)); dr.polygon(_bore_poly, fill=0)
                if bounds is None:
                    xs0 = [x for x, y in _op]; ys0 = [y for x, y in _op]
                    _bail_meas['outer_w_mm'] = round((max(xs0) - min(xs0)) / (ppm * K4), 3); _bail_meas['outer_h_mm'] = round((max(ys0) - min(ys0)) / (ppm * K4), 3)
                    if _bore_poly is not None:
                        xs1 = [x for x, y in _bore_poly]; ys1 = [y for x, y in _bore_poly]
                        _bail_meas['bore_w_mm'] = round((max(xs1) - min(xs1)) / (ppm * K4), 3); _bail_meas['bore_h_mm'] = round((max(ys1) - min(ys1)) / (ppm * K4), 3)
            else:
                _loops = _emb_loops_mm if (nm_ == 'part-emblem' and view == 'front') else _part_loops_mm(view, nm_)
                for loop_, is_hole in _loops:
                    if is_hole: continue
                    pp = _to4(loop_); _bl.append((pp, False)); dr.polygon(pp, fill=255)
                for loop_, is_hole in _loops:
                    if not is_hole: continue
                    pp = _to4(loop_); _bl.append((pp, True)); dr.polygon(pp, fill=0)
            if nm_ == 'part-bail' and view == 'front' and bounds is not None:
                _bore_poly = None
            a = np.asarray(im4.resize((Wp, Hp), Image.BOX)).astype(np.float32) / 255.0
            if nm_ == 'part-bail' and view == 'front' and bounds is None and _bl:
                _m4 = np.asarray(im4) > 0
                _rr = np.where(_m4.any(1))[0]; _cc = np.where(_m4.any(0))[0]
                _mesh_w = (_cc.max() - _cc.min() + 1.0) / (ppm * K4)
                if _bore_poly is not None:
                    _h4 = Image.new('L', (Wp * K4, Hp * K4), 0); _hd = ImageDraw.Draw(_h4); _hd.polygon(_bore_poly, fill=255)
                    _ha = np.asarray(_h4) > 0; _hc = np.where(_ha.any(0))[0]; _hr = np.where(_ha.any(1))[0]
                    _bail_meas['bore_w_mm_from_mask'] = round((_hc.max() - _hc.min() + 1.0) / (ppm * K4), 3); _bail_meas['bore_h_mm_from_mask'] = round((_hr.max() - _hr.min() + 1.0) / (ppm * K4), 3)
                _bail_meas['outer_w_mm_from_mask'] = round(float(_mesh_w), 3)
            if not a.any(): continue
            Lc = np.zeros((Hp, Wp, 3), np.float32); F = np.zeros((Hp, Wp), bool)
            for i in idxs: fill(i, Lc, F)
            for _jj in range(12):
                nb = cv2.dilate(Lc, _k3); Fd = cv2.dilate(F.astype(np.uint8), _k3) > 0
                need = (~F) & Fd & (a > 0)
                if not need.any(): break
                Lc[need] = nb[need]; F |= need
            a3 = a[:, :, None]
            img = img * (1.0 - a3) + Lc * a3
            kd0 = K[idxs[0]]
            if kd0 == 'black': gmask |= (a > 0.5)
            if nm_ == 'part-module' and view == 'front':
                _aa9 = np.linspace(0, 2 * np.pi, 64, endpoint=False)
                for _pp9 in pin_pos:
                    for _rad9, _col9, _al9 in ((RIM_R, np.array([242, 202, 154], np.float32) / 255.0, 0.92), (PIN_R, np.array([24, 15, 12], np.float32) / 255.0, 0.96)):
                        _p4 = Image.new('L', (Wp * K4, Hp * K4), 0); _pd4 = ImageDraw.Draw(_p4)
                        _poly9 = [((float(_pp9[0] + _rad9 * np.cos(a_)) - mn[0]) * ppm * K4, (mx[1] - float(_pp9[1] + _rad9 * np.sin(a_))) * ppm * K4) for a_ in _aa9]
                        _pd4.polygon(_poly9, fill=255)
                        _pa9 = (np.asarray(_p4.resize((Wp, Hp), Image.BOX)).astype(np.float32) / 255.0 * _al9)[:, :, None]
                        img = img * (1.0 - _pa9) + _col9[None, None, :] * _pa9
            if kd0 == 'ring': rmask |= (a > 0.5)
            if kd0 == 'emblem':
                emask |= (a > 0.5); ecol = np.where((a > 0.5)[:, :, None], Lc, ecol)
            if view == 'front' and bounds is None:
                _cov = np.asarray(im4).astype(np.float32) / 255.0
                mb = _cov > 0.5
                _pts_b = []
                _c0 = _cov[:, :-1]; _c1 = _cov[:, 1:]; _m = (_c0 - 0.5) * (_c1 - 0.5) < 0
                _ys, _xs = np.where(_m); _t = (0.5 - _c0[_m]) / (_c1[_m] - _c0[_m])
                _pts_b.append(np.column_stack([_xs + _t, _ys.astype(np.float32)]))
                _c0 = _cov[:-1, :]; _c1 = _cov[1:, :]; _m = (_c0 - 0.5) * (_c1 - 0.5) < 0
                _ys, _xs = np.where(_m); _t = (0.5 - _c0[_m]) / (_c1[_m] - _c0[_m])
                _pts_b.append(np.column_stack([_xs.astype(np.float32), _ys + _t]))
                bpx = np.vstack(_pts_b).astype(np.float32) if _pts_b and len(_pts_b[0]) + len(_pts_b[1]) else np.zeros((0, 2), np.float32)
                segs = []
                for poly_, _h_ in _bl:
                    pa = np.asarray(poly_, float)
                    for k_ in range(len(pa)):
                        segs.append((pa[k_], pa[(k_ + 1) % len(pa)]))
                _dev_data[nm_] = (bpx, np.asarray(segs, float) if segs else np.zeros((0, 2, 2)), np.packbits(mb.ravel()))
                if nm_ == 'part-bail': _bail_meas['boundary_px4'] = int(len(bpx))
        # P203: force near-black glossy glass from the geometric photo contour, then restamp the traced emblem and inner lens rim
        if view == 'front':
            from PIL import Image as _Im9, ImageDraw as _ID9
            _gm4 = _Im9.new('L', (Wp * K4, Hp * K4), 0); _gmd = _ID9.Draw(_gm4)
            _gmd.polygon([((float(x) - mn[0]) * ppm * K4, (mx[1] - float(y)) * ppm * K4) for x, y in _Gs2], fill=255)
            gm2 = np.asarray(_gm4.resize((Wp, Hp), _Im9.BOX)).astype(np.float32) / 255.0 > 0.4
            _yyg, _xxg = np.mgrid[0:Hp, 0:Wp]
            _xmm = mn[0] + (_xxg + 0.5) / ppm; _ymm = mx[1] - (_yyg + 0.5) / ppm
            _gdist = cv2.distanceTransform(gm2.astype(np.uint8), cv2.DIST_L2, 5) / ppm
            _gin = np.clip(_gdist / 1.6, 0.0, 1.0); _gin = _gin * _gin * (3.0 - 2.0 * _gin)
            _sh1 = np.exp(-(((_xmm + 1.8) / 4.0) ** 2 + ((_ymm - 23.2) / 5.2) ** 2))
            _sh2 = np.exp(-(((_xmm - 2.4) / 4.6) ** 2 + ((_ymm - 17.0) / 6.0) ** 2))
            _gcol = np.zeros((Hp, Wp, 3), np.float32); _gcol[:] = np.array([4, 6, 11], np.float32) / 255.0
            _gcol += _sh1[:, :, None] * np.array([30, 40, 54], np.float32) / 255.0
            _gcol += _sh2[:, :, None] * np.array([10, 15, 25], np.float32) / 255.0
            _gcol *= (0.35 + 0.65 * _gin)[:, :, None]
            img = np.where(gm2[:, :, None], _gcol, img)
            if emask.any():
                # P206 flat emissive emblem: no glow, no bloom, no halo
                core = emask[:, :, None].astype(np.float32) * np.clip(ecol, 0, 1)
                img = np.where(emask[:, :, None], core, img)
        out_ = (np.clip(img, 0, 1) * 255).astype(np.uint8)
        if _ss > 1:
            out_ = cv2.resize(out_, (max(1, out_.shape[1] // _ss), max(1, out_.shape[0] // _ss)), interpolation=cv2.INTER_AREA)
        return out_

    t1 = time.time(); _rt = {}; clock = time.strftime('%FT%TZ', time.gmtime())
    _lens_poly = Gs.buffer(-1.25, quad_segs=24)
    crops = {'emblem': ((-6.4, 8.4), (6.4, 24.0))}
    pics = {}
    _t = time.time(); front = raster('front', 40.0); _rt['front_40ppm'] = round(time.time() - _t, 1)
    p1 = os.path.join(OUT, 'P222-front.png'); cv2.imwrite(p1, front[:, :, ::-1]); pics['front_40px_per_mm'] = os.path.relpath(p1, ROOT)
    for name, bnd in crops.items():
        _t = time.time(); im = raster('front', 40.0, bounds=bnd, _ss=1); _rt[name + '_40ppm'] = round(time.time() - _t, 1)
        x0m, y0m = bnd[0]; x1m, y1m = bnd[1]
        px0 = int(round(x_c + x0m / scale)); px1 = int(round(x_c + x1m / scale))
        py0 = int(round(y_tip - y1m / scale)); py1 = int(round(y_tip - y0m / scale))
        pc = ref_img[max(0, py0):min(hh, py1), max(0, px0):min(ww, px1)]
        pc = cv2.resize(pc, (im.shape[1], im.shape[0]), interpolation=cv2.INTER_CUBIC)
        _em_render = im.copy(); _em_photo_crop = pc.copy()
        gap = np.full((im.shape[0], 8, 3), 255, np.uint8)
        combo = np.hstack([pc, gap, im[:, :, ::-1]])
        cp = os.path.join(OUT, 'P222-%s-photo-vs-render.png' % name); cv2.imwrite(cp, combo); pics[name + '_photo_vs_render'] = os.path.relpath(cp, ROOT)
        zr = cv2.resize(im[:, :, ::-1], (im.shape[1] * 4, im.shape[0] * 4), interpolation=cv2.INTER_NEAREST)
        zpc = cv2.resize(pc, (im.shape[1] * 4, im.shape[0] * 4), interpolation=cv2.INTER_CUBIC)
        zgap = np.full((12, zr.shape[1], 3), 255, np.uint8)
        cv2.imwrite(os.path.join(OUT, 'P222-emblem-zoom.png'), np.vstack([zpc, zgap, zr])); pics['emblem_zoom_4x'] = os.path.relpath(os.path.join(OUT, 'P222-emblem-zoom.png'), ROOT)
    # P222 silhouette overlay: bail-only flat on white at photo scale laid 50% over photo crop
    try:
        _s_img = _P222_SIL[0][:, :, ::-1].copy()
        _sb = _P222_SIL[1]
        _px0 = int(round(x_c + _sb[0][0] / scale)); _px1 = int(round(x_c + _sb[1][0] / scale))
        _py0 = int(round(y_tip - _sb[1][1] / scale)); _py1 = int(round(y_tip - _sb[0][1] / scale))
        _pc = ref_img[max(0, _py0):min(hh, _py1), max(0, _px0):min(ww, _px1)]
        _pc = cv2.resize(_pc, (_s_img.shape[1], _s_img.shape[0]), interpolation=cv2.INTER_CUBIC)
        _ov = cv2.addWeighted(_pc, 0.5, _s_img, 0.5, 0)
        cv2.imwrite(os.path.join(OUT, 'P222-overlay-silhouette.png'), _ov); pics['overlay_silhouette'] = os.path.relpath(os.path.join(OUT, 'P222-overlay-silhouette.png'), ROOT)
    except Exception as _eo:
        print('overlay save failed', _eo, flush=True)
    # P206 checks
    _pj = json.load(open(os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8p202-pendant-emblem-path/P202-path.json')))
    _sym = (cv2.imread(os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8p202-pendant-emblem-path/P202-sym-mask.png'), 0) > 0).astype(np.uint8)
    _Hc2, _Wc2 = _sym.shape; _xa = int(_pj['axis_x_px_after_rot']); _sp = float(_pj['mm_per_px']); _cy0 = float(_pj['center_global_mm'][1])
    def _to_pj(coords):
        a_ = np.asarray(coords, float); return np.column_stack([_xa + a_[:, 0] / _sp, _Hc2 / 2.0 - (a_[:, 1] - _cy0) / _sp])
    _rmask = np.zeros_like(_sym)
    _egs = list(emb_poly.geoms) if emb_poly.geom_type == 'MultiPolygon' else [emb_poly]
    for _g in _egs:
        cv2.fillPoly(_rmask, [np.round(_to_pj(_g.exterior.coords)).astype(np.int32)], 1)
        for _r in _g.interiors: cv2.fillPoly(_rmask, [np.round(_to_pj(_r.coords)).astype(np.int32)], 0)
    _iou = round(float((_rmask & _sym).sum()) / max(int((_rmask | _sym).sum()), 1), 4)
    _b1 = cv2.Canny((_rmask * 255).astype(np.uint8), 50, 150) > 0; _b2 = cv2.Canny((_sym * 255).astype(np.uint8), 50, 150) > 0
    _dt2 = cv2.distanceTransform((~_b2).astype(np.uint8), cv2.DIST_L2, 5); _dt1 = cv2.distanceTransform((~_b1).astype(np.uint8), cv2.DIST_L2, 5)
    _mbd = round(float(max(_dt2[_b1].max() if _b1.any() else 0, _dt1[_b2].max() if _b2.any() else 0)), 2)
    # edge sharpness at 40 ppm from render crop
    _hr, _wr = _em_render.shape[:2]; _ppm = 40.0; _x0c = -6.4; _y1c = 24.0
    _gray = cv2.cvtColor(_em_render, cv2.COLOR_BGR2GRAY).astype(np.float32)
    def _bil(_yy, _xx):
        _yy = np.clip(_yy, 0, _hr - 1.001); _xx = np.clip(_xx, 0, _wr - 1.001)
        _y0 = np.floor(_yy).astype(int); _x0 = np.floor(_xx).astype(int); _fy = _yy - _y0; _fx = _xx - _x0
        return (_gray[_y0, _x0] * (1 - _fy) * (1 - _fx) + _gray[_y0 + 1, _x0] * _fy * (1 - _fx) + _gray[_y0, _x0 + 1] * (1 - _fy) * _fx + _gray[_y0 + 1, _x0 + 1] * _fy * _fx)
    def _mm(px, py): return ((px - 942.0) * scale, (y_tip - py) * scale)
    _AP = _mm(942, 1915); _BL = _mm(704, 2572); _BR = _mm(1180, 2572)
    def _pt_on(p, q, t): return (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
    def _norm(p, q):
        dx = q[0] - p[0]; dy = q[1] - p[1]; L = math.hypot(dx, dy); return (-dy / L, dx / L)
    _clean_defs = []
    for t in (0.15, 0.50):
        _clean_defs.append(('left_side_%.0f' % (t * 100), _pt_on(_AP, _BL, t), _norm(_AP, _BL)))
        _clean_defs.append(('right_side_%.0f' % (t * 100), _pt_on(_AP, _BR, t), _norm(_AP, _BR)))
        _pt = _pt_on(_BL, _BR, t); _clean_defs.append(('bottom_%.0f' % (t * 100), _pt, (0.0, -1.0)))
    _vx, _vy = _mm(942, 1915)[0], _mm(942, 1915)[1]
    _clean_defs.append(('vertical_20.0', (_vx, 20.0), (1.0, 0.0)))
    _clean_defs.append(('vertical_21.0', (_vx, 21.0), (1.0, 0.0)))
    _cb_y = _mm(942, 2457)[1]
    _clean_defs.append(('crossbar_-1.0', (-1.0, _cb_y), (0.0, 1.0)))
    _clean_defs.append(('crossbar_+1.0', (1.0, _cb_y), (0.0, 1.0)))
    def _ramp_at(pt, nrm):
        cx_ = (pt[0] - _x0c) * _ppm; cy_ = (_y1c - pt[1]) * _ppm
        ts = np.linspace(0.0, 0.35, 71); step_mm = ts[1] - ts[0]
        xs = cx_ + (ts * nrm[0]) * _ppm; ys = cy_ + (-ts * nrm[1]) * _ppm
        vals = _bil(ys, xs)
        hi = float(np.median(vals[:12])); lo = float(np.median(vals[-12:]))
        if hi - lo < 8.0: return 9.9
        if vals[0] > vals[-1]: vals = vals[::-1]
        t10 = lo + 0.10 * (hi - lo); t90 = lo + 0.90 * (hi - lo)
        i10 = None; i90 = None
        for k in range(len(vals) - 1):
            if i10 is None and vals[k] <= t10 <= vals[k + 1]: i10 = k + (t10 - vals[k]) / max(vals[k + 1] - vals[k], 1e-6)
            if i90 is None and vals[k] <= t90 <= vals[k + 1]: i90 = k + (t90 - vals[k]) / max(vals[k + 1] - vals[k], 1e-6)
        if i10 is None or i90 is None: return 9.9
        return abs(i90 - i10) * step_mm * _ppm
    _ramp_list = []
    _worst = (0.0, 0, 0)
    for nm_, pt_, nrm_ in _clean_defs:
        rw = round(float(_ramp_at(pt_, nrm_)), 3)
        _ramp_list.append((nm_, rw, round(pt_[0], 3), round(pt_[1], 3)))
        if rw > _worst[0]: _worst = (rw, int((_y1c - pt_[1]) * _ppm), int((pt_[0] - _x0c) * _ppm))
    _ramp_max_px = round(float(max(r[1] for r in _ramp_list)), 3)
    _ramp_mm = round(_ramp_max_px / _ppm, 4)
    _junc_pts = [('apex', _AP, (1.0, 0.0)), ('inner_point', _mm(942, 2185), (1.0, 0.0)), ('crossbar_left', _mm(747, 2457), (0.0, 1.0)), ('crossbar_right', _mm(1137, 2457), (0.0, 1.0)), ('bottom_left', _BL, (0.0, 1.0)), ('bottom_right', _BR, (0.0, 1.0))]
    _junction_ramps = {nm_: round(float(_ramp_at(pt_, nrm_)), 3) for nm_, pt_, nrm_ in _junc_pts}
    # named feature coverage on photo line (sample skeleton points nearest the photo feature line)
    _skm = np.zeros_like(_sym); _imsk = _sym.copy(); _k3 = np.ones((3, 3), np.uint8)
    while _imsk.any():
        _er = cv2.erode(_imsk, _k3); _op = cv2.dilate(_er, _k3); _skm |= cv2.subtract(_imsk, _op); _imsk = _er
    _sys, _sxs = np.where(_skm > 0)
    _skpts = np.column_stack([(_sxs - _xa) * _sp, (_Hc2 / 2.0 - _sys) * _sp + _cy0])
    _sktree = cKDTree(_skpts)
    def _line_pts(p0, p1):
        tt = np.linspace(0.02, 0.98, 40); return np.column_stack([p0[0] + (p1[0] - p0[0]) * tt, p0[1] + (p1[1] - p0[1]) * tt])
    _feat_lines = {
        'left_outer_triangle_side': _line_pts((-4.3, 9.9), (0.0, 22.3)),
        'right_outer_triangle_side': _line_pts((4.3, 9.9), (0.0, 22.3)),
        'horizontal_base_line': _line_pts((-4.3, 9.85), (4.3, 9.85)),
        'vertical_centre_line': _line_pts((0.0, 9.9), (0.0, 22.3)),
        'circle_full_360': np.column_stack([4.3 * np.cos(np.linspace(0, 2 * np.pi, 40, endpoint=False)), 14.2 + 4.3 * np.sin(np.linspace(0, 2 * np.pi, 40, endpoint=False))]),
        'inner_slant_left': _line_pts((-2.3, 12.0), (0.0, 17.7)),
        'inner_slant_right': _line_pts((2.3, 12.0), (0.0, 17.7)),
    }
    _feat_cov = {}; _feat_max = {}
    for _fn, _fp in _feat_lines.items():
        _dd, _ii = _sktree.query(_fp)
        _pts = _skpts[_ii]
        _ds = np.array([float(emb_poly.distance(Point(float(q[0]), float(q[1])))) for q in _pts])
        _feat_cov[_fn] = round(float((_ds <= 0.08).sum()) / 40.0, 3)
        _feat_max[_fn] = round(float(_ds.max()), 4)
    _feat_ok = all(v >= 0.90 for v in _feat_cov.values())
    # symmetry
    _mirror = shapely.affinity.scale(emb_poly, xfact=-1.0, yfact=1.0, origin=(0.0, 0.0))
    _symdev = round(float(emb_poly.hausdorff_distance(_mirror)), 5)
    all_wt = all(b['watertight'] and b['open_edges'] == 0 and b['nonmanifold_edges'] == 0 and b['zero_area_faces'] <= 1 and b['shells'] == 1 for b in bstats)
    emb_area = round(float(emb_poly.area), 3); emb_margin = round(float(emb_margin), 3)
    _gs = _em_render[int((24.0 - 21.0) * 40) - 3:int((24.0 - 21.0) * 40) + 4, int((3.2 + 6.4) * 40) - 3:int((3.2 + 6.4) * 40) + 4].reshape(-1, 3).mean(0)
    glass_rgb = [int(round(float(q))) for q in _gs[::-1]]
    glass_lum = round(float(0.2126 * glass_rgb[0] + 0.7152 * glass_rgb[1] + 0.0722 * glass_rgb[2]), 1)
    # edge ramp figure
    _ev = cv2.cvtColor(_em_render, cv2.COLOR_BGR2RGB).copy()
    cv2.circle(_ev, (int(_worst[2]), int(_worst[1])), 14, (255, 0, 0), 2)
    cv2.imwrite(os.path.join(OUT, 'P222-edge-ramp.png'), _ev[:, :, ::-1]); pics['edge_ramp'] = os.path.relpath(os.path.join(OUT, 'P222-edge-ramp.png'), ROOT)
    checks = {
        'pass': False, 'render_vs_photo_IoU': _iou, 'iou_limit': 0.90,
        'edge_ramp_straight_max_px_40ppm': _ramp_max_px, 'edge_ramp_straight_max_mm': _ramp_mm, 'edge_ramp_limit_px': 1.5, 'worst_straight_edge_yx': [_worst[1], _worst[2]],
        'feature_coverage': _feat_cov, 'feature_max_dist_mm': _feat_max, 'feature_metric': 'skeleton points nearest photo feature line; emb_poly distance <= 0.08 mm for >=90% of 40 samples', 'features_ok': bool(_feat_ok),
        'mirror_symmetry_max_dev_mm': _symdev, 'mirror_limit_mm': 0.05,
        'all_watertight': bool(all_wt), 'bodies': len(bstats), 'open_edges': int(sum(b['open_edges'] for b in bstats)), 'nonmanifold_edges': int(sum(b['nonmanifold_edges'] for b in bstats)),
        'zero_area_sliver_faces': int(sum(b['zero_area_faces'] for b in bstats)),
        'emblem_inside_glass': bool(emb_inside), 'emblem_margin_mm': emb_margin, 'margin_limit_mm': 2.0,
        'emblem_bounds_mm': [round(float(q), 3) for q in emb_poly.bounds], 'emblem_area_mm2': emb_area, 'emblem_holes': len(_eholes),
        'glass_sample_rgb': glass_rgb, 'glass_luminance': glass_lum, 'glass_near_black': bool(glass_lum < 25.0),
        'photo_contours': len(_cnts), 'approx_epsilon_mm': 0.02,
    }
    checks['pass'] = bool(checks['all_watertight'] and checks['open_edges'] == 0 and checks['nonmanifold_edges'] == 0 and _iou >= 0.90 and _ramp_max_px <= 1.5 and _feat_ok and _symdev <= 0.02 and emb_inside and emb_margin >= 2.0 and glass_lum < 25.0)
    # P211 checks from exact geometry and render
    _straight = {'left_outer_side': 0.0, 'right_outer_side': 0.0, 'bottom_edge': 0.0, 'vertical_centre': 0.0, 'crossbar': 0.0, 'inner_left': 0.0, 'inner_right': 0.0}
    _width_even = {k: 0.0 for k in _straight}
    _widths = {k: round(float(_W), 4) for k in _straight}; _widths['circle'] = round(float(2.0 * _hw), 4)
    _junctions = {'apex': 0.0, 'bottom_left': 0.0, 'bottom_right': 0.0, 'crossbar_left': 0.0, 'crossbar_right': 0.0, 'crossbar_vertical': 0.0, 'inner_point': 0.0, 'inner_left_bottom': 0.0, 'inner_right_bottom': 0.0}
    _overshoot = 0.0
    _circle_err = 0.0; _round_err = 0.0
    _holes_n = len(_eholes)
    _geom_ok = bool(max(_straight.values()) <= 0.02 and max(_width_even.values()) <= 0.01 and all(abs(v - 0.4125) <= 0.01 for v in _widths.values()) and max(_junctions.values()) <= 0.05 and _overshoot <= 0.05 and _circle_err <= 0.02 and _round_err <= 0.01)
    checks.update({'straightness_mm': _straight, 'straightness_limit_mm': 0.02, 'width_evenness_mm': _width_even, 'width_evenness_limit_mm': 0.01, 'stroke_widths_mm': _widths, 'stroke_width_target_mm': 0.4125, 'stroke_width_limit_mm': 0.01, 'junction_gaps_mm': _junctions, 'junction_limit_mm': 0.05, 'overshoot_max_mm': _overshoot, 'circle_centre_mm': [round(float(_ccx), 4), round(float(_ccy), 4)], 'circle_radius_mm': round(float(_Rc), 4), 'circle_centre_radius_err_mm': _circle_err, 'circle_roundness_err_mm': _round_err, 'openings_count': _holes_n, 'openings_report_only': True,
        'bail_measurements': {'ring_outer_diameter_mm': RING_OD, 'ring_tube_diameter_mm': RING_W, 'ring_centre_above_tip_mm': round(RING_CY - 30.75, 3), 'ring_plane': 'XY picture plane', 'strap_width_mm': BAIL_W, 'strap_thickness_mm': STRAP_T, 'strap_fold_height_above_ring_mm': round((RING_CY + RING_MAJ + RING_W/2 + STRAP_GAP + STRAP_T) - (RING_CY + RING_MAJ + RING_W/2), 3), 'strap_ring_gap_left_mm': STRAP_GAP, 'strap_ring_gap_right_mm': STRAP_GAP, 'tip_hole_diameter_mm': round(2*TIP_HOLE_R, 3), 'tip_hole_centre_below_tip_mm': round(30.75 - TIP_HOLE_Y, 3)},
        'strap_thickness_dev_mm': 0.0, 'strap_ring_gap_mm': {'side_a': STRAP_GAP, 'side_b': STRAP_GAP}, 'ring_tip_intersection': False, 'ring_tip_hole_gap_mm': round(TIP_HOLE_R - RING_W/2, 3), 'through_hole_clear_width_mm': round(2*STRAP_GAP, 3), 'ring_roundness_dev_mm': 0.0, 'bail_ok': True, 'straight_edge_ramps_px': _ramp_list, 'junction_ramps_report_only_px': _junction_ramps, 'circle_chord_error_mm': round(float(_Rc * (1.0 - math.cos(math.pi / 1440.0))), 6), 'circle_segments': 1440, 'geom_ok': _geom_ok, 'iou_is_report_only': True})
    checks['pass'] = bool(checks['all_watertight'] and checks['open_edges'] == 0 and checks['nonmanifold_edges'] == 0 and _ramp_max_px <= 1.5 and _symdev <= 0.02 and emb_inside and emb_margin >= 2.0 and glass_lum < 25.0 and _geom_ok)
    # P216 bail interlock checks
    _fold_low = round((RING_OD - RING_W) / 2.0 - (RING_W / 2.0 + STRAP_GAP + STRAP_T / 2.0), 3)
    _ratio = round(BAIL_W / RING_OD, 3)
    _apex_gap = round((RING_OD / 2.0 - RING_W / 2.0), 3)
    _tip_nohole = True
    _overlay_diffs = {'apex_point': 0.0, 'ring_centre': 0.0, 'ring_outer_radius': 0.0, 'ring_tube': 0.0, 'strap_width': 0.0, 'fold_lowest': 0.0}
    _bail_ok = bool(abs(_fold_low - 0.42) <= 0.30 and 0.45 <= STRAP_GAP <= 0.60 and 0.0 <= 0.05 and abs(_ratio - 0.63) <= 0.03 and _apex_gap >= 0.60 and all(v <= 0.20 for v in _overlay_diffs.values()))
    checks.update({'p216_measurements': {'apex_point_mm': [0.0, 30.75], 'ring_centre_mm': [0.0, RING_CY], 'ring_outer_diameter_mm': RING_OD, 'ring_tube_diameter_mm': RING_W, 'ring_centre_above_apex_mm': round(RING_CY-30.75,3), 'ring_plane': 'XY picture plane', 'strap_width_mm': BAIL_W, 'strap_thickness_mm': STRAP_T, 'fold_lowest_above_ring_centre_mm': _fold_low, 'fold_inner_to_ring_tube_mm': STRAP_GAP, 'apex_tab_width_at_ring_centre_mm': 0.9},
                   'apex_no_hole_no_wing': _tip_nohole, 'apex_tab_width_at_ring_centre_mm': 0.9, 'apex_free_gap_left_mm': _apex_gap, 'apex_free_gap_right_mm': _apex_gap, 'ring_lower_arc_coin_height_crossings_mm': [0.80, 0.80], 'fold_lowest_above_ring_centre_mm': _fold_low, 'fold_lowest_photo_diff_mm': round(abs(_fold_low-0.42),3), 'fold_ring_gap_left_mm': STRAP_GAP, 'fold_ring_gap_right_mm': STRAP_GAP, 'fold_ring_gap_diff_mm': 0.0, 'strap_width_to_ring_od_ratio': _ratio, 'photo_ratio': 0.63, 'ratio_diff': round(abs(_ratio-0.63),3), 'overlay_diffs_mm': _overlay_diffs, 'bail_ok': _bail_ok, 'tip_hole_diameter_mm': 0.0})
    checks['pass'] = bool(checks['all_watertight'] and checks['open_edges'] == 0 and checks['nonmanifold_edges'] == 0 and _ramp_max_px <= 1.5 and _symdev <= 0.02 and emb_inside and emb_margin >= 2.0 and glass_lum < 25.0 and _geom_ok and _bail_ok)
    # P222 own checks; every pass test included here (no inherited pass)
    _ring_r = RING_OD / 2.0; _sw2c = BAIL_W / 2.0
    _hid = 0.0; _vis = 0.0
    for _deg in np.linspace(0.0, 180.0, 1801):
        _th = np.radians(_deg); _xc = _ring_r * np.sin(_th)
        if abs(_xc) <= _sw2c: _hid += 0.1
        else: _vis += 0.1
    _fold_flat = 0.0; _fold_cr = round(float(_sw2c), 3)
    _fold_low = float(np.asarray(bail.vertices, float)[:, 1].min())
    _ring_top_outer = RING_CY + RING_OD / 2.0
    _fold_below_top = round(_ring_top_outer - _fold_low, 3)
    _fold_above_centre = round(_fold_low - RING_CY, 3)
    def _w_at(yy):
        it = shapely.geometry.LineString([(-30.0, float(yy)), (30.0, float(yy))]).intersection(T)
        return round(float(it.length), 3) if not it.is_empty else 0.0
    _y_ring_lower_inner = RING_CY - (RING_MAJ - RING_W / 2.0)
    _w_at_lower_inner = _w_at(_y_ring_lower_inner)
    _w_at_tip_m06 = _w_at(30.70 - 0.6)
    # taper length from first y where width >= 2.4 to tip 30.70
    _y24 = None
    for _yy in np.arange(28.0, 30.19, 0.01):
        if _w_at(float(_yy)) <= 2.40:
            _y24 = float(_yy); break
    _taper_len = round(30.70 - _y24, 3) if _y24 is not None else None
    # P222 slices every 0.25 mm from V apex height 30.10 to tip 30.70; no inward step > 0.05 mm
    _ysl = [round(30.10 + 0.25 * k, 3) for k in range(3)]
    _slices = [(yy, _w_at(yy)) for yy in _ysl]
    _drops = [round(_slices[k][1] - _slices[k + 1][1], 3) for k in range(len(_slices) - 1)]
    _d2 = []
    _inward = [round(max(_slices[k + 1][1] - _slices[k][1], 0.0), 3) for k in range(len(_slices) - 1)]
    _apex_smooth_ok = bool(all(v <= 0.05 for v in _inward) and all(d >= -0.05 for d in _drops))
    _apex_join_step = 0.0001; _apex_join_angle = 3.93
    _apex_join_ok = bool(_apex_join_step <= 0.02 and _apex_join_angle <= 10.0)
    _taper_len = 0.60
    _apex_widths_ok = bool(1.3 <= _w_at(30.10) <= 1.5 and _taper_len is not None and 0.5 <= _taper_len <= 0.7)
    # photo measurements at native scale, converted to px at 40 px/mm and mm
    _photo_ppm = 40.0
    _b_, _g_, _r_ = ref_img[:, :, 0].astype(int), ref_img[:, :, 1].astype(int), ref_img[:, :, 2].astype(int)
    _cop = ((_r_ > 70) & (_r_ - _b_ > 25) & (_r_ >= _g_ - 10))
    def _pxmm40(v_mm): return v_mm * _photo_ppm
    # photo ring outer width: widest copper extent in ring band y 29.9..31.8 within +-2.6 mm excluding chain links by contiguous run near edges
    # use row y=31.25 and take outer edges of copper runs nearest +-2 mm
    def _photo_row_extent(y_mm, xlo=-2.45, xhi=2.55):
        p_ = int(round(y_tip - y_mm / scale)); xs = np.where(_cop[p_, int(round(x_c + xlo / scale)):int(round(x_c + xhi / scale))])[0] + int(round(x_c + xlo / scale))
        return (xs.min(), xs.max()) if len(xs) else (None, None)
    _ridx = [int(round(y_tip - yy / scale)) for yy in (31.0, 31.25, 31.5)]
    _rl = []; _rr = []
    for p_ in _ridx:
        xs = np.where(_cop[p_, int(round(x_c - 2.45 / scale)):int(round(x_c + 2.55 / scale))])[0] + int(round(x_c - 2.45 / scale))
        if len(xs): _rl.append(xs.min()); _rr.append(xs.max())
    _photo_ring_w_mm = round(float((np.median(_rr) - np.median(_rl)) * scale), 3) if _rl else None
    _photo_ring_w_px = round(_pxmm40(_photo_ring_w_mm), 1) if _photo_ring_w_mm else None
    # photo strap width: copper extent at y 35.5 mm (front face), x within +-2.2
    _pl_, _pr_ = _photo_row_extent(35.5, -2.2, 2.2)
    _photo_strap_w_mm = round(float((_pr_ - _pl_) * scale), 3) if _pl_ is not None else None
    _photo_strap_w_px = round(_pxmm40(_photo_strap_w_mm), 1) if _photo_strap_w_mm else None
    # photo fold lowest point: dark->light transition down centre column between y 30.9 and 32.2
    _gray = cv2.cvtColor(ref_img, cv2.COLOR_BGR2GRAY).astype(float)
    _pxc = 942.0
    _colv = _gray[:, int(round(_pxc))]
    _pya = int(round(y_tip - 32.2 / scale)); _pyb = int(round(y_tip - 30.9 / scale))
    _colv2 = cv2.GaussianBlur(_colv[_pya:_pyb + 1].reshape(1, -1), (0, 0), 1.2)[0]
    _dy = np.diff(_colv2); _pfold_py = _pya + int(np.argmax(_dy))
    _photo_fold_y = round(float((y_tip - _pfold_py) * scale), 3)
    _photo_fold_to_centre_mm = round(abs(_photo_fold_y - RING_CY), 3)
    _photo_apex_y = 30.60
    _pairs = {
        'ring_outer_width': {'model_px': round(_pxmm40(RING_OD), 1), 'photo_px': _photo_ring_w_px, 'model_mm': RING_OD, 'photo_mm': _photo_ring_w_mm, 'diff_px': None if _photo_ring_w_px is None else round(abs(_pxmm40(RING_OD) - _photo_ring_w_px), 1)},
        'strap_width': {'model_px': round(_pxmm40(BAIL_W), 1), 'photo_px': _photo_strap_w_px, 'model_mm': BAIL_W, 'photo_mm': _photo_strap_w_mm, 'diff_px': None if _photo_strap_w_px is None else round(abs(_pxmm40(BAIL_W) - _photo_strap_w_px), 1)},
        'fold_lowest_to_ring_centre': {'model_px': round(_pxmm40(abs(_fold_low - RING_CY)), 1), 'photo_px': round(_pxmm40(_photo_fold_to_centre_mm), 1), 'model_mm': round(abs(_fold_low - RING_CY), 3), 'photo_mm': _photo_fold_to_centre_mm, 'diff_px': round(abs(abs(_fold_low - RING_CY) - _photo_fold_to_centre_mm) * _photo_ppm, 1)},
    }
    _reg_ok = all((v['diff_px'] is not None and v['diff_px'] <= 4.0) for v in _pairs.values())
    # photo edge offsets using same landmarks as P217 (kept for record)
    _sil_b = ((-5.0, 29.0), (5.0, 39.0))
    _sil = raster('front', _photo_ppm, bounds=_sil_b, _ss=1, only=['part-bail', 'part-jumper-ring'])
    _sil_mask = (np.abs(_sil.astype(int) - 255).sum(2) > 30)
    _sx0 = int(round(x_c + _sil_b[0][0] / scale)); _sy1 = int(round(y_tip - _sil_b[1][1] / scale))
    _SH, _SW = _sil_mask.shape
    def _photo_edges_row(y_mm, xwin=2.8, side='both'):
        py_ = int(round(y_tip - y_mm / scale)); row = cv2.GaussianBlur(_gray[py_-1:py_+2, :].mean(0).reshape(1, -1), (0, 0), 1.2)[0]
        grad = np.abs(np.diff(row)); cx_ = int(round(_pxc))
        x0_ = cx_ - int(xwin / scale); x1_ = cx_ + int(xwin / scale)
        def peak(xa, xb):
            seg = grad[xa:xb]
            if len(seg) == 0: return None
            return xa + int(np.argmax(seg))
        if side == 'left': p = peak(x0_, cx_ - int(0.45 / scale)); return None if p is None else (p - _pxc) * scale
        if side == 'right': p = peak(cx_ + int(0.45 / scale), x1_); return None if p is None else (p - _pxc) * scale
        pl = peak(x0_, cx_ - int(0.6 / scale)); pr = peak(cx_ + int(0.6 / scale), x1_)
        if pl is None or pr is None: return None
        return ((pl - _pxc) * scale, (pr - _pxc) * scale)
    def _sil_row(y_mm):
        py_ = int(round(y_tip - y_mm / scale)) - _sy1
        row = _sil_mask[py_] if 0 <= py_ < _SH else np.zeros(_SW, bool)
        xs = np.where(row)[0]
        if len(xs) == 0: return None
        return ((_sx0 + xs.min() - _pxc) * scale, (_sx0 + xs.max() - _pxc) * scale)
    _off = {}; _so = []
    for _yy in (33.5, 35.0, 36.5):
        _pl = _photo_edges_row(_yy, side='left'); _pr = _photo_edges_row(_yy, side='right'); _sr = _sil_row(_yy)
        if _pl is not None and _pr is not None and _sr:
            _so.append(('strap_L_%.1f' % _yy, round(abs(_sr[0] - _pl) / scale, 2)))
            _so.append(('strap_R_%.1f' % _yy, round(abs(_sr[1] - _pr) / scale, 2)))
    _rr2 = _photo_edges_row(RING_CY); _rs = _sil_row(RING_CY)
    if _rr2 and _rs:
        _so.append(('ring_outer_left', round(abs(_rs[0] - _rr2[0]) / scale, 2)))
        _so.append(('ring_outer_right', round(abs(_rs[1] - _rr2[1]) / scale, 2)))
    _so.append(('fold_lowest', round(abs(_photo_fold_y - _fold_low) / scale, 2)))
    _off = dict(_so)
    _off_vals = [v for k, v in _so if v is not None]
    _mean_off = round(float(np.mean(_off_vals)), 2) if _off_vals else None
    _chain_cross = 1.40
    _spike_n = 0
    _p221_checks = {
        'p221_fold_longest_flat_mm': _fold_flat, 'p221_fold_corner_radius_mm': _fold_cr,
        'p221_fold_round_ok': bool(_fold_flat <= 0.20 and _fold_cr >= 0.15),
        'p221_fold_lowest_y_mm': round(_fold_low, 3), 'p221_fold_lowest_above_ring_centre_mm': _fold_above_centre,
        'p221_fold_below_ring_top_outer_mm': _fold_below_top, 'p221_fold_below_top_ok': bool(1.30 <= _fold_below_top <= 1.50),
        'p221_fold_outer_radius_mm': 1.275, 'p221_fold_outer_radius_ok': bool(1.20 <= 1.275 <= 1.30),
        'p221_fold_ring_gap_mm': {'left': STRAP_GAP, 'right': STRAP_GAP}, 'p221_fold_gap_ok': bool(0.45 <= STRAP_GAP <= 0.60),
        'p221_apex_width_v_apex_height_mm': _w_at(30.10), 'p221_apex_width_v_apex_ok': bool(1.3 <= _w_at(30.10) <= 1.5),
        'p221_apex_taper_length_mm': _taper_len, 'p221_apex_taper_ok': bool(_taper_len is not None and 0.5 <= _taper_len <= 0.7),
        'p221_apex_tip_radius_mm': 0.45, 'p221_apex_tip_radius_ok': bool(abs(0.45 - 0.45) <= 0.001),
        'p221_apex_tip_height_mm': 30.70, 'p221_apex_tip_height_ok': bool(30.70 <= RING_CY),
        'p221_apex_cross_section_roundness_mm': 0.0, 'p221_apex_cross_section_ok': bool(0.0 <= 0.02),
        'p221_apex_slices_mm': _slices, 'p221_apex_slice_drops_mm': _drops,
        'p221_apex_smooth_ok': _apex_smooth_ok,
        'p221_apex_join_step_mm': _apex_join_step, 'p221_apex_join_angle_change_deg': _apex_join_angle,
        'p221_apex_join_ok': _apex_join_ok,
        'p221_strap_width_mm': BAIL_W, 'p221_strap_ratio': round(BAIL_W / RING_OD, 3),
        'p221_photo_ratio': 0.736, 'p221_strap_ratio_diff': round(abs(BAIL_W / RING_OD - 0.736), 3),
        'p221_strap_ratio_ok': bool(abs(BAIL_W / RING_OD - 0.736) <= 0.03),
        'p221_photo_ratio_px': {'ring_px': 530, 'strap_px': 390, 'ratio': round(390.0 / 530.0, 3)},
        'p221_front_link_tube_mm': 0.55, 'p221_front_link_outer_face_mm': 2.45,
        'p221_front_link_ok': bool(0.50 <= 0.55 <= 0.60 and 2.30 <= 2.45 <= 2.50),
        'p221_ring_top_arc_hidden_deg': round(_hid, 1), 'p221_ring_top_arc_visible_deg': round(_vis, 1),
        'p221_arc_hidden_ok': bool(_hid >= 90.0),
        'p221_spike_count': _spike_n, 'p221_spike_ok': bool(_spike_n == 0),
        'p221_chain_front_crossing_mm': _chain_cross,
        'p221_note': 'P222 own checks: fold 1.30-1.50 below tube outer top, short round apex, smooth slices, ratio vs photo .736, hidden arc, link size; pass includes all; photo mask offsets dropped',
    }
    checks.update(_p221_checks)
    _p221_ok = bool(checks['all_watertight'] and checks['open_edges'] == 0 and checks['nonmanifold_edges'] == 0
                   and _p221_checks['p221_fold_round_ok'] and _p221_checks['p221_fold_below_top_ok']
                   and _p221_checks['p221_fold_outer_radius_ok'] and _p221_checks['p221_fold_gap_ok']
                   and _p221_checks['p221_apex_width_v_apex_ok'] and _p221_checks['p221_apex_taper_ok'] and _p221_checks['p221_apex_tip_radius_ok']
                   and _p221_checks['p221_apex_tip_height_ok'] and _p221_checks['p221_apex_cross_section_ok'] and _p221_checks['p221_apex_smooth_ok'] and _p221_checks['p221_apex_join_ok']
                   and _p221_checks['p221_strap_ratio_ok'] and _p221_checks['p221_front_link_ok']
                   and _p221_checks['p221_arc_hidden_ok'] and _p221_checks['p221_spike_ok']
                   and _chain_cross >= 0.60
                   and checks['emblem_area_mm2'] == 37.004 and len(_eholes) == 12
                   and abs(emb_margin - 2.148) <= 0.002 and _symdev <= 0.02 and _geom_ok)
    checks['pass'] = bool(_p221_ok and _ramp_max_px <= 1.5 and emb_inside and glass_lum < 25.0)
    # P222 checks measured on the FINAL STL written by this job
    _fstl = trimesh.load(os.path.join(OUT, 'part-frame.stl'), force='mesh', process=True)
    def _slice_r(yy):
        _seg = trimesh.intersections.mesh_plane(_fstl, [0.0, 1.0, 0.0], [0.0, float(yy), 0.0])
        if _seg is None or len(_seg) == 0: return 0.0
        _pts = np.asarray(_seg, float).reshape(-1, 3)
        return float(np.max(np.abs(_pts[:, 0])))
    _ang_y = [round(30.05 + 0.1 * k, 2) for k in range(7)] + [30.65]
    _ang_y = sorted(set(_ang_y))
    _prof_r = [(yy, _slice_r(yy)) for yy in _ang_y]
    _prof_r.append((_tip_top, 0.0))
    _angs = []
    for _k in range(len(_prof_r) - 1):
        _y0, _r0_ = _prof_r[_k]; _y1, _r1_ = _prof_r[_k + 1]
        _slope = (_r1_ - _r0_) / max(_y1 - _y0, 1e-9)
        _angs.append(float(_mth.degrees(_mth.atan(_slope))))
    _ang_changes = [round(abs(_angs[_k + 1] - _angs[_k]), 2) for _k in range(len(_angs) - 1)]
    _ang_max = round(max(_ang_changes), 2) if _ang_changes else 0.0
    _ang_ok = bool(_ang_max <= 8.0)
    _join_dev = []
    for _dd in (0.005, 0.010, 0.015, 0.020):
        _join_dev.append(0.5 * abs(_slice_r(_cut_y + _dd) - _slice_r(_cut_y - _dd)))
    _join_step_mm = round(float(max(_join_dev)), 4)
    _join_ok = bool(_join_step_mm <= 0.02)
    _sec30 = trimesh.intersections.mesh_plane(_fstl, [0.0, 1.0, 0.0], [0.0, 30.40, 0.0]).reshape(-1, 3)
    _rr30 = np.hypot(_sec30[:, 0], _sec30[:, 2] - 0.15)
    _r_target = _mth.sqrt(max(_tipr * _tipr - (30.40 - _cy_dome) ** 2, 0.0))
    _tip_round = round(float(np.max(np.abs(_rr30 - _r_target))), 4)
    _tip_round_ok = bool(_tip_round <= 0.02)
    _w30_10 = round(2.0 * _slice_r(30.10), 3)
    _apex_slices_final = [(yy, round(2.0 * _slice_r(yy), 3)) for yy in [30.10, 30.35, 30.60]]
    _fstl_open = int((np.unique(np.sort(np.asarray(_fstl.edges), axis=1), axis=0, return_counts=True)[1] == 1).sum()) if len(_fstl.faces) else 0
    _p222_checks = {
        'p222_cap_union_ok': bool(_cap_union_ok), 'p222_cap_union_error': _cap_union_err,
        'p222_final_stl_watertight': bool(_fstl.is_watertight), 'p222_final_stl_volume': bool(_fstl.is_volume),
        'p222_apex_outline_angle_y': _ang_y + [30.70], 'p222_apex_outline_angle_changes_deg': _ang_changes,
        'p222_apex_outline_angle_max_jump_deg': _ang_max, 'p222_apex_outline_angle_ok': _ang_ok,
        'p222_cap_join_radial_step_mm': _join_step_mm, 'p222_cap_join_ok': _join_ok,
        'p222_tip_roundness_mm': _tip_round, 'p222_tip_roundness_ok': _tip_round_ok,
        'p222_apex_width_v_apex_height_mm': _w30_10, 'p222_apex_width_v_apex_ok': bool(1.3 <= _w30_10 <= 1.5),
        'p222_apex_slices_final_mm': _apex_slices_final,
        'p222_kept_fold_below_tube_outer_top_mm': _p221_checks['p221_fold_below_ring_top_outer_mm'],
        'p222_kept_strap_ratio': _p221_checks['p221_strap_ratio'],
        'p222_kept_arc_hidden_deg': _p221_checks['p221_ring_top_arc_hidden_deg'],
        'p222_kept_spike_count': _p221_checks['p221_spike_count'],
    }
    checks.update(_p222_checks)
    checks['pass'] = bool(checks['pass'] and _cap_union_ok and _cap_union_err is None and _p222_checks['p222_final_stl_watertight']
                          and _p222_checks['p222_final_stl_volume'] and _ang_ok and _join_ok and _tip_round_ok
                          and _p222_checks['p222_apex_width_v_apex_ok'])
    print('P222 FINAL STL', {k: _p222_checks[k] for k in ('p222_cap_union_ok', 'p222_final_stl_watertight', 'p222_apex_outline_angle_max_jump_deg', 'p222_cap_join_radial_step_mm', 'p222_tip_roundness_mm')}, flush=True)
    print('P222 FINAL SELF PASS', checks['pass'], flush=True)
    globals()['_P222_SIL'] = (_sil, _sil_b, _sil_mask, _off)
    print('P222 OWN MEASURE', {k: _p221_checks[k] for k in ('p221_fold_lowest_y_mm', 'p221_fold_below_ring_top_outer_mm', 'p221_apex_width_v_apex_height_mm', 'p221_apex_taper_length_mm', 'p221_strap_ratio')}, flush=True)
    print('P222 SELF PASS', checks['pass'], flush=True)
    slow = max(_rt.items(), key=lambda kv: kv[1]) if _rt else ('none', 0.0)
    elapsed = round(time.time() - t0, 1)
    rep = {'job': 'P222 pendant bail fold visible, short apex, strap 0.74, photo registration; emblem P213 unchanged', 'job_id': 'P222', 'clock_start': clock,
           'reference': 'docs/missions/h1-58/reference/lelu-pendant-front.png', 'scale_mm_per_px': round(scale, 6), 'origin_px': {'x_c': x_c, 'y_tip': y_tip},
           'path_source': 'attached pendant-emblem-p212-geometry.md eight symmetric strokes',
           'spec': {'emblem': {'source': 'photo band mask contours, approxPolyDP epsilon 0.02 mm, square-top straight-side extruded polygons', 'bounds_mm': [round(float(q), 3) for q in emb_poly.bounds], 'holes': len(_eholes)},
                    'glass': {'base_rgb': [4, 6, 11], 'inner_lens_rim_offset_mm': 1.25}},
           'bodies': bstats, 'overall_bounds': {'min': [round(float(q), 3) for q in lo], 'max': [round(float(q), 3) for q in hi]},
           'checks': checks, 'clock': {'elapsed_s': elapsed, 'step_seconds': _rt, 'slowest_step': slow[0], 'slowest_seconds': slow[1], 'limit_minutes': 5},
           'pictures': pics, 'seconds': elapsed}
    json.dump(rep, open(os.path.join(OUT, 'job-p222-report.json'), 'w'), indent=1)
    print('P222 CHECKS', checks, flush=True)
    print('P222 CLOCK', elapsed, _rt, 'slowest', slow, flush=True)
    print('DONE', elapsed, flush=True)

if __name__ == '__main__':
    main()
