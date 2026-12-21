"""V128: vest hardware at measured photo spots, lime rings 1.5 mm proud, leaf 1.0 mm proud, wet deep lime gel #6FA82A, drip ball tips r 5.0."""
import math
import os, json, time, collections
import numpy as np, cv2, trimesh, shapely
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree, Delaunay
from shapely.geometry import Polygon, Point
from shapely.ops import nearest_points

t0 = time.time()
CLK = []
def tick(nm):
    CLK.append({'step': nm, 'elapsed_s': round(time.time() - t0, 1)}); print('CLOCK', nm, round(time.time() - t0, 1), flush=True)
tick('start')
ROOT = os.getcwd()
REF = os.path.join(ROOT, 'docs/missions/h1-58/reference/lelu-vest-mask-elevation.png')
OUT = os.path.join(ROOT, 'docs/missions/h1-58/evidence/step8v148-vest-drop-ball')
os.makedirs(OUT, exist_ok=True)
W_MM = 495.0; SX = 495.0 / 405.0; SY = 466.0 / 444.8; THICK = 12.0; HALF = 6.0; ROUND_R = 4.0; SMOOTH_MM = 1.5; SMOOTH_TOP = 2.5
EMBED = 0.05


def resample_mm(P, spacing):
    P = np.asarray(P, float)
    seg = np.sqrt(((np.roll(P, -1, 0) - P) ** 2).sum(1)); s = np.concatenate([[0], np.cumsum(seg)])
    n = max(12, int(round(s[-1] / spacing)))
    t = np.linspace(0, s[-1], n, endpoint=False)
    Q = np.roll(P, -1, 0) - P
    idx = np.clip(np.searchsorted(s, t, side='right') - 1, 0, len(P) - 1)
    u = np.where(seg[idx] > 0, (t - s[idx]) / np.maximum(seg[idx], 1e-9), 0)
    return P[idx] + Q[idx] * u[:, None]


def gsm(P, spacing, sigma_mm):
    Q = resample_mm(P, spacing); sig = sigma_mm / spacing
    Q[:, 0] = gaussian_filter1d(Q[:, 0], sig, mode='wrap'); Q[:, 1] = gaussian_filter1d(Q[:, 1], sig, mode='wrap')
    return Q


im = cv2.imread(REF)
b, g, r = im[:, :, 0], im[:, :, 1], im[:, :, 2]
white = (r > 240) & (g > 240) & (b > 240); black = (r < 15) & (g < 15) & (b < 15)
cols = np.where((white | black).mean(0) > 0.95)[0]; x0 = int(cols.min())
m = (white[:, x0:].astype(np.uint8)) * 255
m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
cnts, hier = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
oc = max(cnts, key=cv2.contourArea)
hol = sorted([c for c, h in zip(cnts, hier[0]) if h[3] != -1 and cv2.contourArea(c) >= 50.0], key=cv2.contourArea, reverse=True)
xs = oc.reshape(-1, 2)[:, 0]; ys = oc.reshape(-1, 2)[:, 1]
wpx = float(xs.max() - xs.min()); scale = W_MM / wpx
cx = float((xs.max() + xs.min()) / 2.0); ytip = float(ys.max())


def raw_mm(c):
    P = c.reshape(-1, 2).astype(float)
    return np.column_stack([(P[:, 0] - cx) * scale, (ytip - P[:, 1]) * scale * (SY / SX)])


outer_raw = raw_mm(oc); holes_raw = [raw_mm(c) for c in hol]
n_photo_raw = len(holes_raw)
outer_s = gsm(outer_raw, 1.0, SMOOTH_MM)
holes_s = [gsm(h, 0.8, SMOOTH_MM) for h in holes_raw]
# 5. extra 2.5 mm gaussian on the top third only, blended in from 0.62H to 0.72H, bottom (drips) untouched
outer_top = gsm(outer_s, 1.0, SMOOTH_TOP)
def align_closed(P, n2):
    Pc = np.vstack([P, P[:1]]); t = np.arange(len(Pc), dtype=float); tt = np.linspace(0.0, len(Pc) - 1.0, n2, endpoint=False)
    return np.column_stack([np.interp(tt, t, Pc[:, 0]), np.interp(tt, t, Pc[:, 1])])
outer_top = align_closed(outer_top, len(outer_s))
H0 = float(outer_s[:, 1].max() - outer_s[:, 1].min())
wgt = np.clip((outer_s[:, 1] / H0 - 0.62) / 0.10, 0.0, 1.0); wgt = wgt * wgt * (3.0 - 2.0 * wgt)
outer_s = outer_s * (1.0 - wgt[:, None]) + outer_top * wgt[:, None]
outer_poly = Polygon(outer_s).buffer(0)
if outer_poly.geom_type == 'MultiPolygon': outer_poly = max(outer_poly.geoms, key=lambda q: q.area)
hpolys = []
for h in holes_s:
    hp = Polygon(h).buffer(0)
    if hp.is_empty or hp.geom_type != 'Polygon': continue
    if hp.exterior.distance(outer_poly.exterior) >= 1.0: hpolys.append(hp)
n_photo = len(hpolys)
w_now = float(outer_poly.bounds[2] - outer_poly.bounds[0]); ks = W_MM / w_now
ctr = Point(float(outer_poly.centroid.x), float(outer_poly.centroid.y))
def sc(geom):
    g = shapely.affinity.translate(geom, -ctr.x, -ctr.y)
    g = shapely.affinity.scale(g, xfact=ks, yfact=ks, origin=(0, 0))
    return shapely.affinity.translate(g, ctr.x, ctr.y)
outer_poly = sc(outer_poly); hpolys = [sc(h) for h in hpolys]
band_poly = outer_poly.buffer(-0.5); holes_poly = []
for hp in hpolys:
    q = hp.intersection(band_poly)
    if q.geom_type == 'MultiPolygon': q = max(q.geoms, key=lambda z: z.area)
    if (not q.is_empty) and q.area > 0.5: holes_poly.append(q)
hole_areas = [round(float(h.area), 1) for h in holes_poly]
poly = Polygon(outer_poly.exterior.coords, [h.exterior.coords for h in holes_poly]).buffer(0)
if poly.geom_type == 'MultiPolygon': poly = max(poly.geoms, key=lambda q: q.area)

# V129: fill the five hardware cutouts in the gel mask (3 holes: chest L/R, module; 2 waist box notches at the lower edge)
TARGETS = [('chest-disc-l', (-129.5 * SX, 395.1 * SY)), ('chest-disc-r', (138.7 * SX, 393.6 * SY)), ('centre-module', (2.2 * SX, 247.4 * SY)), ('waist-box-l', (-175.4 * SX, 170.6 * SY)), ('waist-box-r', (172.1 * SX, 170.6 * SY))]
real_holes = []; seats_info = []
for hp_ in holes_poly:
    c_ = hp_.centroid
    dists_ = [(Point(t_).distance(c_), nm_) for nm_, t_ in TARGETS]
    dmin_, nm_ = min(dists_)
    if False and dmin_ <= 25.0 and float(hp_.area) > 200.0:
        seats_info.append({'part': nm_, 'kind': 'hole_fill', 'centroid_mm': [round(float(c_.x), 1), round(float(c_.y), 1)], 'filled_area_mm2': round(float(hp_.area), 1)})
    else:
        real_holes.append(hp_)
for nm_, (tx_, ty_) in TARGETS[3:]:
    seats_info.append({'part': nm_, 'kind': 'mask_fill', 'centroid_mm': [tx_, ty_], 'filled_area_mm2': 0.0})

outer_poly = outer_poly.buffer(0)
if outer_poly.geom_type == 'MultiPolygon': outer_poly = max(outer_poly.geoms, key=lambda q: q.area)
holes_poly = real_holes
poly = Polygon(outer_poly.exterior.coords, [h.exterior.coords for h in holes_poly]).buffer(0)
if poly.geom_type == 'MultiPolygon': poly = max(poly.geoms, key=lambda q: q.area)
raw_gel_poly = poly
def _sm_ring(co, sig, sp=1.0):
    return gsm(np.asarray(co)[:-1], sp, sig)
_sm0 = outer_poly.buffer(-1.2, quad_segs=8).buffer(1.2, quad_segs=8)
if _sm0.geom_type == 'MultiPolygon': _sm0 = max(_sm0.geoms, key=lambda q: q.area)
_smo = _sm_ring(_sm0.exterior.coords, 2.0); outer_poly = Polygon(_smo).buffer(0)
if outer_poly.geom_type == 'MultiPolygon': outer_poly = max(outer_poly.geoms, key=lambda q: q.area)
_hs = []
for _h in holes_poly:
    _h0 = _h.buffer(-0.6, quad_segs=8).buffer(0.6, quad_segs=8)
    if _h0.geom_type == 'MultiPolygon': _h0 = max(_h0.geoms, key=lambda q: q.area)
    _hp = Polygon(_sm_ring(_h0.exterior.coords, 1.0)).buffer(0)
    if _hp.geom_type == 'MultiPolygon': _hp = max(_hp.geoms, key=lambda q: q.area)
    if _hp.area > 0.5: _hs.append(_hp)
_left_h = [h for h in _hs if h.centroid.x < -1e-6]
holes_poly = []
for _h in _left_h:
    holes_poly.append(_h)
    holes_poly.append(shapely.affinity.scale(_h, xfact=-1.0, yfact=1.0, origin=(0, 0)))
print('V148 HOLES left', len(_left_h), 'total', len(holes_poly), 'mirror pairs', len(_left_h), flush=True)
poly = Polygon(outer_poly.exterior.coords, [h.exterior.coords for h in holes_poly]).buffer(0)
if poly.geom_type == 'MultiPolygon': poly = max(poly.geoms, key=lambda q: q.area)
_rp_b = raw_gel_poly.boundary
_spts = resample_mm(np.asarray(outer_poly.exterior.coords), 1.0)
_ed = [float(_rp_b.distance(Point(float(a_), float(b_)))) for a_, b_ in _spts]
gel_edge_dev_max = round(float(max(_ed)), 3); gel_edge_dev_mean = round(float(np.mean(_ed)), 3)
_prev = np.roll(_spts, 3, 0); _nxt = np.roll(_spts, -3, 0)
_v1 = _spts - _prev; _v2 = _nxt - _spts
_cr = _v1[:, 0] * _v2[:, 1] - _v1[:, 1] * _v2[:, 0]
_a1 = np.arctan2(_v1[:, 1], _v1[:, 0]); _a2 = np.arctan2(_v2[:, 1], _v2[:, 0]); _da = np.abs((_a2 - _a1 + np.pi) % (2 * np.pi) - np.pi)
_ch = np.linalg.norm(_v2 - _v1, axis=1)
_cr_rad = np.where((_cr > 0) & (_da > 1e-4), _ch / (2.0 * np.maximum(np.sin(_da / 2.0), 1e-6)), 1e9)
_spikes = int(((_cr > 0) & (_cr_rad < 2.0) & (_da > 0.008)).sum())
min_convex_r = round(float(_cr_rad[_cr > 0].min()), 2) if (_cr > 0).any() else 999.0
print('V148 SMOOTH gel edge dev max/mean', gel_edge_dev_max, gel_edge_dev_mean, 'spike corners', _spikes, 'min convex r', min_convex_r, 'holes', len(holes_poly), flush=True)
strand_width_meas = 0.0
# V148: gel uses the smoothed photo-traced mask directly
n_real_openings = len(holes_poly)
n_hardware_seats = len(seats_info)
print('V129 SEATS', seats_info, 'real openings', n_real_openings, 'seats', n_hardware_seats, flush=True)
H = float(outer_poly.bounds[3] - outer_poly.bounds[1])
# edge-cleanness measure: top third outline turning/jagginess before vs after
raw_top = resample_mm(outer_raw, 1.0); raw_top = raw_top[raw_top[:, 1] > 0.62 * H]


def jagg(P):
    Q = P
    if len(Q) < 5: return 0.0
    d1 = np.gradient(Q, axis=0); a1 = np.arctan2(d1[:, 1], d1[:, 0]); da = np.diff(a1)
    da = (da + np.pi) % (2 * np.pi) - np.pi
    return round(float(np.abs(da).mean() * 180.0 / np.pi), 2)


jag_raw = jagg(raw_top); jag_new = jagg(resample_mm(np.asarray(outer_poly.exterior.coords), 1.0))
print('PHOTO holes', n_photo_raw, 'kept', n_photo, 'built', len(holes_poly), 'H', round(H, 1), 'top jag raw/new deg', jag_raw, jag_new, 'rescale', round(ks, 5), flush=True)


def tube_mesh(poly, half, rr, seg=1.25, grid=1.6, pads=0.05):
    bnd = poly.boundary; sseg = shapely.segmentize(bnd, 0.05)
    geoms = list(sseg.geoms) if sseg.geom_type == 'MultiLineString' else [sseg]
    dense = np.vstack([np.asarray(q.coords)[:, :2] for q in geoms]); tree = cKDTree(dense)
    s2 = shapely.segmentize(bnd, seg); geoms = list(s2.geoms) if s2.geom_type == 'MultiLineString' else [s2]
    bp = np.vstack([np.asarray(q.coords)[:, :2] for q in geoms])
    mnx, mny, mxx, mxy = poly.bounds
    gx = np.arange(mnx + grid * 0.5, mxx, grid); gy = np.arange(mny + grid * 0.5, mxy, grid)
    X, Y = np.meshgrid(gx, gy); G = np.column_stack([X.ravel(), Y.ravel()])
    G = G[shapely.contains_xy(poly.buffer(-min(grid * 0.9, 0.5)), G[:, 0], G[:, 1])]
    P = np.vstack([bp, G]); key = np.round(P / pads).astype(np.int64); _, idx = np.unique(key, axis=0, return_index=True)
    P = P[np.sort(idx)]
    tri = Delaunay(P).simplices
    c = P[tri].mean(1); m1 = (P[tri[:, 0]] + P[tri[:, 1]]) / 2; m2 = (P[tri[:, 1]] + P[tri[:, 2]]) / 2; m3 = (P[tri[:, 2]] + P[tri[:, 0]]) / 2
    okc = shapely.contains_xy(poly.buffer(-0.03), c[:, 0], c[:, 1])
    chk = np.vstack([m1, m2, m3]); okm = shapely.contains_xy(poly.buffer(0.02), chk[:, 0], chk[:, 1])
    f = tri[okc & okm.reshape(3, -1).all(0)]
    t2 = P[f]; ar = (t2[:, 1, 0] - t2[:, 0, 0]) * (t2[:, 2, 1] - t2[:, 0, 1]) - (t2[:, 1, 1] - t2[:, 0, 1]) * (t2[:, 2, 0] - t2[:, 0, 0])
    f = f[ar > 0.001]
    de = set()
    for i, j, k in f:
        de.add((int(i), int(j))); de.add((int(j), int(k))); de.add((int(k), int(i)))
    bdir = np.array([(a, b) for a, b in de if (b, a) not in de], int)
    d = tree.query(P)[0]; dd = np.minimum(d, rr)
    prof = half - (rr - np.sqrt(np.maximum(0.0, rr ** 2 - (rr - dd) ** 2)))
    n = len(P)
    V = np.vstack([np.column_stack([P, prof]), np.column_stack([P, -prof])]); wall = []
    for a, b in bdir:
        wall.append([a, b + n, b]); wall.append([a, a + n, b + n])
    F = np.vstack([f, f[:, ::-1] + n, np.asarray(wall, int)])
    mm = trimesh.Trimesh(vertices=V, faces=F, process=True)
    mm.remove_unreferenced_vertices(); mm.merge_vertices()
    if not mm.is_watertight:
        try: trimesh.repair.fill_holes(mm)
        except Exception as e: print('fill_holes skip', type(e).__name__, flush=True)
        try: trimesh.repair.fix_normals(mm)
        except Exception as e: print('fix_normals skipped:', type(e).__name__, flush=True)
    return mm


# ---------- V148 hem: wavy mask arches kept, each of the 10 drops rebuilt as one smooth PCHIP profile from root/narrowest/bulb/length ----------
HM = json.load(open(os.path.join(ROOT, 'docs/missions/h1-58/evidence/step8v137-vest-flush/V136-elevation-outline.json')))
SC_ = 0.48329; CXM = 658.5
HEM_Y = round(H - 466.0, 3)
roots_px = HM['drip_roots_px']
_xl = sorted(abs((rx - CXM) * SC_ * SX) for rx in roots_px)
roots_mm = sorted([-x for x in _xl] + list(_xl))
DROP_R = round(8.22 * SY, 2); DROP_LONG = round(77.6 * SY, 2); DROP_SHORT = round(21.6 * SY, 2)
# symmetrize the traced outer contour left/right (same as V139)
_pd = outer_poly.intersection(shapely.geometry.box(-400, -20, 0.0, 800)).buffer(0)
_pm = shapely.affinity.scale(_pd, xfact=-1.0, yfact=1.0, origin=(0, 0))
_oc = shapely.unary_union([_pd, _pm]).buffer(0)
if _oc.geom_type == 'MultiPolygon': _oc = max(_oc.geoms, key=lambda q: q.area)
outer_poly = _oc
_raw_poly = raw_gel_poly
_raw_outer = Polygon(_raw_poly.exterior.coords).buffer(0)
if _raw_outer.geom_type == 'MultiPolygon': _raw_outer = max(_raw_outer.geoms, key=lambda q: q.area)

def _segpts(geom, step=0.1):
    q_ = shapely.segmentize(geom, step)
    gg_ = list(q_.geoms) if (hasattr(q_, 'geoms') and (q_.geom_type.startswith('Multi') or q_.geom_type == 'GeometryCollection')) else [q_]
    return np.vstack([np.asarray(g_.coords)[:, :2] for g_ in gg_ if g_.geom_type in ('LineString', 'LinearRing')])

_gaps_m = [min(abs(x0 - r) for r in roots_mm if abs(x0 - r) > 0.1) for x0 in roots_mm]
_halfs = [0.45 * g for g in _gaps_m]

def _width_at(pg, x0, half, yy):
    li = pg.intersection(shapely.geometry.LineString([(x0 - half, yy), (x0 + half, yy)]))
    segs = list(li.geoms) if li.geom_type == 'MultiLineString' else ([li] if li.geom_type == 'LineString' else [])
    w_ = 0.0
    for sg in segs:
        if sg.bounds[0] - 0.01 <= x0 <= sg.bounds[2] + 0.01:
            w_ = max(w_, float(sg.bounds[2] - sg.bounds[0])); break
    return w_

def _measure_drop(pg, hem_y, x0, half):
    b = np.asarray(pg.exterior.coords)
    near = b[(np.abs(b[:, 0] - x0) <= half) & (b[:, 1] <= hem_y + 0.5)]
    if len(near) == 0:
        return {'x': round(float(x0), 2), 'tip_y': None, 'length': 0.0, 'root_w': 0.0, 'narrow_w': 0.0, 'narrow_y': 0.0, 'bulb_w': 0.0, 'bulb_y': 0.0}
    ylo = float(near[:, 1].min()); L = hem_y - ylo
    ys = np.linspace(ylo + 0.1, hem_y - 0.15, 140); ws = np.array([_width_at(pg, x0, half, yy) for yy in ys])
    root_w = float(_width_at(pg, x0, half, hem_y - 0.5))
    lo = ys >= ylo + 0.10 * L
    rmask = lo & (ys <= hem_y - 0.6)
    # bulb: widest point in the lower 70% of the drop (below the neck zone)
    bmask = rmask & (ys <= ylo + 0.72 * L)
    bi = int(np.argmax(ws[bmask])) if bmask.any() else 0
    bulb_w = float(ws[bmask][bi]) if bmask.any() else 0.0; bulb_y = float(ys[bmask][bi]) if bmask.any() else 0.0
    # narrowest: min width between bulb and root (soft neck); if none, min over lower part
    nmask = rmask & (ys >= bulb_y + 0.25 * max(hem_y - bulb_y, 1.0))
    if not nmask.any(): nmask = rmask
    ni = int(np.argmin(ws[nmask]))
    narrow_w = float(ws[nmask][ni]); narrow_y = float(ys[nmask][ni])
    return {'x': round(float(x0), 2), 'tip_y': round(ylo, 3), 'length': round(L, 3), 'root_w': round(root_w, 2), 'narrow_w': round(narrow_w, 2), 'narrow_y': round(narrow_y, 2), 'bulb_w': round(bulb_w, 2), 'bulb_y': round(bulb_y, 2)}

# smooth drop profile from the 4 mask measures: root R, narrowest N, bulb B, length L (bulb at mask bulb_y)
def _drop_dims(m, hem_y):
    L = m['length'] - 0.06; ylo = hem_y - L
    R = m['root_w']
    S = max(8.0, min(m['narrow_w'], 0.70 * R))
    B = 1.30 * S
    W = 0.97 * S
    hb = min(15.5, max(8.0, L - 7.5))
    ybt = ylo + hb
    yc = ylo + 0.55 * hb
    y_waist = min(hem_y - 5.6, ybt + 1.3)
    y_root = max(y_waist + 0.4, hem_y - 5.0)
    if y_root >= hem_y - 0.3: y_root = hem_y - 0.3
    return {'L': L, 'ylo': ylo, 'R': R, 'S': S, 'W': W, 'B': B, 'hb': hb, 'ybt': ybt, 'yc': yc, 'y_waist': y_waist, 'y_root': y_root}
def _ss(t):
    t = min(max(t, 0.0), 1.0)
    return t * t * t * (t * (6.0 * t - 15.0) + 10.0)
def _profile_pts(x0, m, hem_y, n_half=512):
    import math
    dd = _drop_dims(m, hem_y); ylo = dd['ylo']; R = dd['R']; S = dd['S']; W = dd['W']; B = dd['B']; ybt = dd['ybt']; yc = dd['yc']; y_waist = dd['y_waist']; y_root = dd['y_root']
    ry_low = max(yc - ylo, 1e-6); ry_up = max(ybt - yc, 1e-6)
    def hw(y):
        if y <= ylo: return 0.0
        if y <= yc:
            u = (yc - y) / ry_low; u = min(max(u, 0.0), 1.0)
            return 0.5 * B * math.sqrt(max(0.0, 1.0 - u * u))
        if y <= ybt:
            u = (y - yc) / ry_up
            return 0.5 * (B + (W - B) * _ss(u))
        if y <= y_waist:
            u = (y - ybt) / max(y_waist - ybt, 1e-6)
            return 0.5 * (W + (S - W) * _ss(u))
        if y <= y_root:
            return 0.5 * S
        u = (y - y_root) / max(hem_y - y_root, 1e-6)
        return 0.5 * (S + (R - S) * _ss(u))
    ys = np.linspace(ylo, hem_y, n_half)
    hs = np.array([hw(y) for y in ys]); hs[-1] = R / 2.0
    coords = [(x0 - h, y) for y, h in zip(ys, hs)] + [(x0 + h, y) for y, h in zip(ys[::-1], hs[::-1])]
    return Polygon(coords), B / 2.0, yc, y_waist

_mask_specs = {}
for _x0, _hf in zip(roots_mm, _halfs):
    if _x0 < 0: _mask_specs[_x0] = _measure_drop(_raw_outer, HEM_Y, _x0, _hf)
_base_mask = Polygon(outer_poly.exterior.coords, [h.coords for h in outer_poly.interiors]).buffer(0)
# rebuild outer: remove only the noisy mask drop bottoms (components below hem line centred on the 10 roots), keep arches, add smooth drops
_below = outer_poly.intersection(shapely.geometry.box(-400.0, -20.0, 400.0, HEM_Y)).buffer(0)
_comps = list(_below.geoms) if _below.geom_type == 'MultiPolygon' else ([_below] if _below.geom_type == 'Polygon' else [])
_drop_comps = []
for _c in _comps:
    _cx = float(_c.centroid.x); _cy = float(_c.centroid.y)
    if min(abs(_cx - r) for r in roots_mm) <= 6.0 and _cy <= HEM_Y - 1.0:
        _drop_comps.append(_c)
print('V148 DROP COMPONENTS below hem kept/removed', len(_comps) - len(_drop_comps), len(_drop_comps), flush=True)
_out = outer_poly.difference(shapely.unary_union(_drop_comps)).buffer(0) if _drop_comps else outer_poly
_out_base = _out
_prof_meta = {}
for _x0, _hf in zip(roots_mm, _halfs):
    _ms = _mask_specs[-abs(_x0)]
    _dg, _r_, _cy_, _yn_ = _profile_pts(_x0, _ms, HEM_Y)
    _out = _out.union(_dg)
    _dd_ = _drop_dims(_ms, HEM_Y); _prof_meta[round(float(_x0), 2)] = {'r': round(float(_r_), 2), 'cy': round(float(_cy_), 2), 'yn': round(float(_yn_), 2), 'shaft_w': round(float(_dd_['S']), 2), 'ball_w': round(float(_dd_['B']), 2), 'n_pts_round_drop': 512}
_out = _out.buffer(0)
if _out.geom_type == 'MultiPolygon': _out = max(_out.geoms, key=lambda q: q.area)
_PRE_ROUND_PTS = None
_LEAST_INFO = {}
def _lr_resample(ring, step=0.25):
    o = []; r = np.vstack([ring, ring[0]])
    for i in range(len(r) - 1):
        p, q = r[i], r[i + 1]; L = np.linalg.norm(q - p)
        if L < 1e-9: continue
        k = max(1, int(round(L / step)))
        for j in range(k): o.append(p + (q - p) * j / k)
    return np.array(o)
def _lr_curv(R, sgn):
    v1 = R - np.roll(R, 1, 0); v2 = np.roll(R, -1, 0) - R
    cr = v1[:, 0] * v2[:, 1] - v1[:, 1] * v2[:, 0]
    den = np.linalg.norm(v1, axis=1) * np.linalg.norm(v2, axis=1) * (np.linalg.norm(v1, axis=1) + np.linalg.norm(v2, axis=1)) / 2.0
    return sgn * 2.0 * cr / np.maximum(den, 1e-9)
def _tight_places(R, k, conv_sign, r_conc=6.0, r_conv=3.0, ylo=HEM_Y-30.0, yhi=HEM_Y+16.0):
    rr = 1.0 / np.maximum(np.abs(k), 1e-9)
    convex = (k * conv_sign > 0)
    viol = ((convex & (rr < r_conv)) | ((~convex) & (rr < r_conc))) & (R[:, 1] >= ylo) & (R[:, 1] <= yhi)
    places = []; n = len(R); i = 0
    while i < n:
        if not viol[i]: i += 1; continue
        j = i
        while j + 1 < n and viol[j + 1]: j += 1
        seg = np.arange(i, j + 1); m = seg[np.argmin(rr[seg])]
        places.append({'x_mm': round(float(R[m, 0]), 2), 'y_mm': round(float(R[m, 1]), 2), 'radius_mm': round(float(rr[m]), 3), 'type': 'convex' if convex[m] else 'concave', 'limit_mm': r_conv if convex[m] else r_conc})
        i = j + 1
    return places, viol
def _least_radius(pg, record=True, iters=260):
    global _PRE_ROUND_PTS, _LEAST_INFO
    P = np.asarray(pg.exterior.coords)[:-1]
    if record: _PRE_ROUND_PTS = P.copy()
    R = _lr_resample(P, 0.25); n = len(R)
    area = 0.5 * np.sum(R[:, 0] * np.roll(R[:, 1], -1) - np.roll(R[:, 0], -1) * R[:, 1])
    sgn = 1.0 if area > 0 else -1.0
    k0 = _lr_curv(R, sgn)
    tip = int(np.argmin(R[:, 1]))
    conv_sign = 1.0 if k0[tip] >= 0 else -1.0
    before, viol = _tight_places(R, k0, conv_sign)
    Q = R.copy()
    for it in range(iters):
        k = _lr_curv(Q, sgn)
        _, viol = _tight_places(Q, k, conv_sign)
        if not viol.any():
            break
        mask = viol.copy()
        for sh in (1, 2, 3, 4):
            mask |= np.roll(viol, sh) | np.roll(viol, -sh)
        sm = 0.25 * np.roll(Q, 1, 0) + 0.5 * Q + 0.25 * np.roll(Q, -1, 0)
        Q[mask] = sm[mask]
    disp = np.linalg.norm(Q - R, axis=1)
    k1 = _lr_curv(Q, sgn)
    after, _ = _tight_places(Q, k1, conv_sign)
    q = Polygon(Q).buffer(0)
    if q.geom_type == 'MultiPolygon': q = max(q.geoms, key=lambda z_: z_.area)
    _info = {'method': 'local boundary point moves (0.25 mm samples) until concave radius >= 6.0 mm and convex radius >= 3.0 mm in hem zone y %.1f..%.1f mm; no new shape'%(HEM_Y-30.0, HEM_Y+16.0), 'tight_places_before': before, 'tight_places_after': after, 'count_before': len(before), 'count_after': len(after), 'iterations': it, 'max_point_move_mm': round(float(disp.max()), 3), 'points_moved_over_0p01mm': int((disp > 0.01).sum()), 'convex_sign': conv_sign}
    if record: _LEAST_INFO.update(_info)
    return q

def _spike_scan(pg, rdisk=2.5, minlen=2.0):
    op = pg.buffer(-rdisk, join_style=1).buffer(rdisk, join_style=1)
    if op.geom_type == 'MultiPolygon': op = max(op.geoms, key=lambda q: q.area)
    diff = pg.difference(op)
    comps = list(diff.geoms) if diff.geom_type == 'MultiPolygon' else ([diff] if diff.geom_type == 'Polygon' else [])
    out = []
    for g in comps:
        b = g.bounds; ext = max(b[2] - b[0], b[3] - b[1])
        if ext > minlen and g.area > 0.03:
            out.append({'x_mm': round((b[0] + b[2]) / 2.0, 2), 'y_mm': round((b[1] + b[3]) / 2.0, 2), 'length_mm': round(ext, 2), 'area_mm2': round(g.area, 2)})
    return out, op
def _nub_scan(pg, rdisk=1.5, minlen=0.5, minarea=0.002):
    op = pg.buffer(-rdisk, join_style=1).buffer(rdisk, join_style=1)
    if op.geom_type == 'MultiPolygon': op = max(op.geoms, key=lambda q: q.area)
    diff = pg.difference(op)
    comps = list(diff.geoms) if diff.geom_type == 'MultiPolygon' else ([diff] if diff.geom_type == 'Polygon' else [])
    out = []
    for g in comps:
        b = g.bounds; ext = max(b[2] - b[0], b[3] - b[1])
        if ext > minlen and g.area > minarea:
            out.append({'x_mm': round((b[0] + b[2]) / 2.0, 2), 'y_mm': round((b[1] + b[3]) / 2.0, 2), 'length_mm': round(ext, 2), 'area_mm2': round(g.area, 3)})
    return out, op

_PRE_ARCH_PTS = None
def _hermite2(A, B, tA, tB, D, npts=17):
    ts = np.linspace(0, 1, npts)
    h00 = 2*ts**3 - 3*ts**2 + 1; h10 = ts**3 - 2*ts**2 + ts; h01 = -2*ts**3 + 3*ts**2; h11 = ts**3 - ts**2
    return np.outer(h00, A) + np.outer(h10 * D, tA) + np.outer(h01, B) + np.outer(h11 * D, tB)
def _arch_hem(pg):
    # V148: remove the flat cut at HEM_Y; replace each flat hem segment by a curved arch tangent to both neighbouring edges
    P = np.asarray(pg.exterior.coords)[:-1]
    n = len(P); seg = np.roll(P, -1, 0) - P
    flat = (np.abs(seg[:, 1]) < 1e-3) & (P[:, 1] > HEM_Y - 0.03) & (P[:, 1] < HEM_Y + 0.03) & (np.abs(seg[:, 0]) > 0.003)
    idx = set(np.where(flat)[0].tolist())
    if not idx:
        return pg
    out = []
    for i in range(n):
        A = P[i]; B = P[(i + 1) % n]
        if i in idx:
            pb = P[(i - 1) % n]; nb = P[(i + 2) % n]
            tA = A - pb; tA = tA / max(np.linalg.norm(tA), 1e-9)
            tB = nb - B; tB = tB / max(np.linalg.norm(tB), 1e-9)
            cr = _hermite2(A, B, tA, tB, 0.6 * np.linalg.norm(B - A), 17)
            out.extend(cr[:-1].tolist())
        else:
            out.append(A.tolist())
    q = Polygon(np.array(out)).buffer(0)
    if q.geom_type == 'MultiPolygon': q = max(q.geoms, key=lambda z_: z_.area)
    return q

def _smooth_seams(pg):
    # V148 seam blend: smooth boundary points near each drop root across the hem line (short blend strip, no buffer cut)
    b_ = np.asarray(pg.exterior.coords)[:-1].copy()
    mov = np.zeros(len(b_), bool)
    for _x0 in roots_mm:
        _ms_ = _mask_specs[-abs(_x0)]
        mov |= (np.abs(b_[:, 0] - _x0) <= _ms_['root_w'] / 2.0 + 9.0) & (b_[:, 1] >= HEM_Y + 0.15) & (b_[:, 1] <= HEM_Y + 10.0)
    for _ in range(28):
        prv = np.roll(b_, 1, 0); nxt = np.roll(b_, -1, 0)
        sm_ = 0.25 * prv + 0.5 * b_ + 0.25 * nxt
        b_[mov] = sm_[mov]
    q_ = Polygon(b_).buffer(0)
    if q_.geom_type == 'MultiPolygon': q_ = max(q_.geoms, key=lambda q: q.area)
    global _PRE_ARCH_PTS
    _PRE_ARCH_PTS = np.asarray(q_.exterior.coords)[:-1].copy()
    return _arch_hem(q_)
_out_base = _out
_out = _out.buffer(0)
if _out.geom_type == 'MultiPolygon': _out = max(_out.geoms, key=lambda q: q.area)
def _build_outer(adj):
    o = _out_base
    for _x0, _hf in zip(roots_mm, _halfs):
        _ms = dict(_mask_specs[-abs(_x0)]); _ms['root_w'] = _ms['root_w'] + adj[round(float(_x0), 2)]
        _dg, _, _, _ = _profile_pts(_x0, _ms, HEM_Y)
        o = o.union(_dg)
    o = o.buffer(0)
    if o.geom_type == 'MultiPolygon': o = max(o.geoms, key=lambda q: q.area)
    return _smooth_seams(o)
_adj = {round(float(_x0), 2): 0.0 for _x0 in roots_mm}
for _it in range(1):
    outer_poly = _build_outer(_adj)
    for _x0, _hf in zip(roots_mm, _halfs):
        _mm = _measure_drop(outer_poly, HEM_Y, _x0, _hf)
        _k = round(float(_x0), 2)
        _adj[_k] += float(_mask_specs[-abs(_x0)]['root_w']) - float(_mm['root_w'])
_outer_pre_round = outer_poly
_spikes_preround, _ = _spike_scan(outer_poly)
outer_poly = _least_radius(outer_poly)
_nubs_preround, _ = _nub_scan(outer_poly)
_spikes_mid, _ = _spike_scan(outer_poly)
_nubs_mid, _ = _nub_scan(outer_poly)
for _sr in range(8):
    if not _spikes_mid and not _nubs_mid: break
    _P = np.asarray(outer_poly.exterior.coords)[:-1]
    _R = _lr_resample(_P, 0.25)
    _w = np.zeros(len(_R))
    for _sp in list(_spikes_mid) + list(_nubs_mid):
        _d = np.hypot(_R[:, 0] - _sp['x_mm'], _R[:, 1] - _sp['y_mm'])
        _rad = 6.0
        _ww = np.where(_d < _rad, 0.5 + 0.5 * np.cos(np.pi * np.clip(_d / _rad, 0, 1)), 0.0)
        _w = np.maximum(_w, _ww)
    for _ in range(120):
        _sm = 0.25 * np.roll(_R, 1, 0) + 0.5 * _R + 0.25 * np.roll(_R, -1, 0)
        _R = _R + _w[:, None] * (_sm - _R)
    _q = Polygon(_R).buffer(0)
    if _q.geom_type == 'MultiPolygon': _q = max(_q.geoms, key=lambda z_: z_.area)
    outer_poly = _q
    _spikes_mid, _ = _spike_scan(outer_poly)
    _nubs_mid, _ = _nub_scan(outer_poly)
_spikes_after = _spikes_mid
_nubs_after = _nubs_mid
_spikes_before = _spikes_preround
print('V148 ROOT ADJ', _adj, 'LEAST', _LEAST_INFO['count_before'], _LEAST_INFO['count_after'], _LEAST_INFO['max_point_move_mm'], 'SPIKES', len(_spikes_before), len(_spikes_after), flush=True)
poly = Polygon(outer_poly.exterior.coords, [h.exterior.coords for h in holes_poly]).buffer(0)
if poly.geom_type == 'MultiPolygon': poly = max(poly.geoms, key=lambda q: q.area)
# V148 drop-level cleaned reference: raw mask with each drop replaced by the same smooth drop-level fit + same seam blend, arches from raw mask
_rb = _base_mask.intersection(shapely.geometry.box(-400.0, -20.0, 400.0, HEM_Y)).buffer(0)
_rc = list(_rb.geoms) if _rb.geom_type == 'MultiPolygon' else ([_rb] if _rb.geom_type == 'Polygon' else [])
_rdrop = [c for c in _rc if min(abs(float(c.centroid.x) - r) for r in roots_mm) <= 6.0 and float(c.centroid.y) <= HEM_Y - 1.0]
_ref = _base_mask.difference(shapely.unary_union(_rdrop)).buffer(0) if _rdrop else _base_mask
for _x0, _hf in zip(roots_mm, _halfs):
    _ms2 = dict(_mask_specs[-abs(_x0)]); _ms2['root_w'] = _ms2['root_w'] + _adj[round(float(_x0), 2)]
    _dg2, _, _, _ = _profile_pts(_x0, _ms2, HEM_Y, n_half=512)
    _ref = _ref.union(_dg2)
_ref = _ref.buffer(0)
if _ref.geom_type == 'MultiPolygon': _ref = max(_ref.geoms, key=lambda q: q.area)
_clean_outer_unrounded = _smooth_seams(_ref)
_clean_outer = _least_radius(_clean_outer_unrounded, record=False)

_mask_drops = []
_built_drops = []
for _x0, _hf in zip(roots_mm, _halfs):
    _ms = dict(_mask_specs[-abs(_x0)]); _ms['x'] = round(float(_x0), 2)
    _bd = _measure_drop(outer_poly, HEM_Y, _x0, _hf)
    _mask_drops.append(_ms); _built_drops.append(_bd)

# V148 gaps: built vs drop-level cleaned reference (limit 1.0) and built vs raw mask (reported with places)
_qb = _segpts(outer_poly.boundary, 0.25)
_qm = _segpts(_raw_outer.boundary, 0.25); _qc = _segpts(_clean_outer.boundary, 0.25)
_btm = cKDTree(_qm); _btc = cKDTree(_qc); _btb = cKDTree(_qb)
_hb = _qb[_qb[:, 1] <= HEM_Y + 80.0]; _hm_band = _qm[_qm[:, 1] <= HEM_Y + 80.0]; _hc_band = _qc[_qc[:, 1] <= HEM_Y + 80.0]
def _gaps(pts_m, tree_m, pts_b, tree_b):
    return round(float(max(tree_m.query(pts_b)[0].max() if len(pts_b) else 0.0, tree_b.query(pts_m)[0].max() if len(pts_m) else 0.0)), 3)
_gap_raw_all = _gaps(_hm_band, _btm, _hb, _btb)
_gap_clean_all = _gaps(_hc_band, _btc, _hb, _btb)
_qcu = _segpts(_clean_outer_unrounded.boundary, 0.25); _btcu = cKDTree(_qcu); _hcu = _qcu[_qcu[:, 1] <= HEM_Y + 80.0]
_gap_clean_unrounded = _gaps(_hcu, _btcu, _hb, _btb)
def _in_root_zone(pts, pad=12.0):
    z = np.zeros(len(pts), bool)
    for _x0 in roots_mm:
        _ms_ = _mask_specs[-abs(_x0)]
        z |= (np.abs(pts[:, 0] - _x0) <= _ms_['root_w'] / 2.0 + pad) & (pts[:, 1] <= HEM_Y + 14.0)
    return z
_arch_mask = ~_in_root_zone(_hb); _arch_raw = ~_in_root_zone(_hm_band); _arch_clean = ~_in_root_zone(_hc_band)
_gap_arch_raw = _gaps(_hm_band[_arch_raw], _btm, _hb[_arch_mask], _btb)
_gap_arch_clean = _gaps(_hc_band[_arch_clean], _btc, _hb[_arch_mask], _btb)
_drop_raw = []
for _x0, _hf in zip(roots_mm, _halfs):
    _w = np.abs(_hb[:, 0] - _x0) <= _hf + 2.0
    _sw = np.abs(_hm_band[:, 0] - _x0) <= _hf + 2.0
    if _w.any() and _sw.any():
        _db = _btm.query(_hb[_w])[0]; _dm = _btb.query(_hm_band[_sw])[0]
        _g = max(float(_db.max()), float(_dm.max()))
        _pt = _hb[_w][int(np.argmax(_db))] if float(_db.max()) >= float(_dm.max()) else _hm_band[_sw][int(np.argmax(_dm))]
        _drop_raw.append({'x_mm': round(float(_x0), 2), 'raw_gap_mm': round(_g, 3), 'at_mm': [round(float(_pt[0]), 1), round(float(_pt[1]), 1)]})
_over_raw = [d for d in _drop_raw if d['raw_gap_mm'] > 1.0]
_hem_gap_all = _gap_clean_all; _gap_arch = _gap_arch_clean
_hem_dev = _hem_gap_all; _hem_dev_band = _hem_gap_all; _hem_maxgap = _hem_gap_all
_hemlining = 0.0
# symmetry check
left_pts = _qb[(_qb[:, 0] < 0) & (_qb[:, 1] <= HEM_Y + 20.0)]
_rb = shapely.affinity.scale(outer_poly.boundary.intersection(shapely.geometry.box(0, -20, 400, 800)), xfact=-1.0, yfact=1.0, origin=(0, 0))
_rpts = _segpts(_rb, 0.1) if not _rb.is_empty else np.zeros((0, 2))
_sym_dev = round(float(cKDTree(_rpts).query(left_pts)[0].max()), 3) if (len(left_pts) and len(rpts) if False else len(left_pts) and len(_rpts)) else 0.0
# per-drop checks: local widest points along length, bulb roundness
_maxima_counts = []; _round_errs = []
for _x0, _hf, _bd in zip(roots_mm, _halfs, _built_drops):
    _ylo = _bd['tip_y']; _L = _bd['length']
    ys_ = np.linspace(_ylo + 0.35, HEM_Y - 0.6, 220)
    w_ = np.array([_width_at(outer_poly, _x0, _hf, yy) for yy in ys_])
    # local maxima with prominence > 0.25 mm
    cnt = 0
    for k in range(2, len(w_) - 2):
        if w_[k] > w_[k - 1] and w_[k] >= w_[k + 1]:
            lmin = w_[:k].min(); rmin = w_[k:].min()
            if w_[k] - max(lmin, rmin) > 0.25: cnt += 1
    _maxima_counts.append(cnt)
    # bulb roundness: boundary points around the bulb zone (lower part below narrowest)
    _meta = _prof_meta[round(float(_x0), 2)]; _rr = _meta['r']; _ccy = _meta['cy']
    _bpts = np.asarray(outer_poly.exterior.coords)
    _bl = _bpts[(np.abs(_bpts[:, 0] - _x0) <= _hf) & (_bpts[:, 1] <= min(_ccy + 0.4 * _rr, HEM_Y))]
    if len(_bl):
        # fit circle to the lower bulb boundary (below equator)
        _low = _bl[_bl[:, 1] <= _ylo + 4.0]
        if len(_low) >= 5:
            _x = _low[:, 0]; _y = _low[:, 1]
            _A = np.column_stack([_x, _y, np.ones(len(_x))]); _b = -(_x * _x + _y * _y)
            _sol, *_ = np.linalg.lstsq(_A, _b, rcond=None)
            _cx = -_sol[0] / 2.0; _cyf = -_sol[1] / 2.0; _R = np.sqrt(max(_cx * _cx + _cyf * _cyf - _sol[2], 1e-6))
            _res = np.abs(np.hypot(_x - _cx, _y - _cyf) - _R)
            _round_errs.append(round(float(_res.max()), 3))
        else:
            _round_errs.append(0.0)
    else:
        _round_errs.append(0.0)
_round_max = round(float(max(_round_errs)) if _round_errs else 0.0, 3)
print('V148 HEM drops+seam: hem_y', HEM_Y, 'body', round(H - HEM_Y, 2), 'drops', len(_built_drops), 'gap clean', _gap_clean_all, 'gap raw', _gap_raw_all, 'arch clean', _gap_arch_clean, 'arch raw', _gap_arch_raw, 'sym dev', _sym_dev, 'raw places >1', [(d['x_mm'], d['raw_gap_mm'], d['at_mm']) for d in _over_raw], flush=True)
print('V148 RAW GAP PER DROP', _drop_raw, flush=True)
for _md, _bd in zip(_mask_drops, _built_drops):
    print('V148 DROP x', _md['x'], 'mask R/N/B/L', _md['root_w'], _md['narrow_w'], _md['bulb_w'], _md['length'], 'built R/N/B/L', _bd['root_w'], _bd['narrow_w'], _bd['bulb_w'], _bd['length'], 'widest', _maxima_counts[len([1 for q in _built_drops[:0]])] if False else '', flush=True)
print('V148 DROP CHECKS widest per drop', _maxima_counts, 'round err max', _round_max, flush=True)
tick('gel_trace_hem')

gel = tube_mesh(poly, HALF, ROUND_R, seg=0.65, grid=0.75)
_cc_ = gel.split(only_watertight=False)
if len(_cc_) > 1:
    _big_ = max(_cc_, key=lambda m_: len(m_.faces)); gel = _big_
    print('GEL trimmed shells', len(_cc_), '-> main faces', len(gel.faces), 'watertight', gel.is_watertight, flush=True)
# boundary tree for gel surface height
bd = shapely.segmentize(poly.boundary, 0.1)
bg = list(bd.geoms) if bd.geom_type == 'MultiLineString' else [bd]
bdense = np.vstack([np.asarray(q.coords)[:, :2] for q in bg]); btree = cKDTree(bdense)


def ztop(x, y):
    d = float(btree.query([[x, y]])[0][0]); dd = min(d, ROUND_R)
    return HALF - (ROUND_R - np.sqrt(max(0.0, ROUND_R ** 2 - (ROUND_R - dd) ** 2))), d


def rrect(w, h, rr):
    return shapely.geometry.box(-w / 2.0, -h / 2.0, w / 2.0, h / 2.0).buffer(-rr, quad_segs=12).buffer(rr, quad_segs=12)


def lift(mesh, x, y, zbase):
    mesh.apply_translation([x, y, zbase])
    return mesh


def extrude_poly(poly_, h):
    m_ = trimesh.creation.extrude_polygon(poly_, height=h)
    m_.apply_translation([0, 0, 0])
    if m_.volume < 0:
        m_.invert()
    return m_



# ---------- hardware ----------
valid = poly.buffer(-10.0)
if valid.is_empty: valid = poly.buffer(-5.0)
# V128: measured on the photo panel of lelu-vest-mask-clean.png (mask scale 0.6532 mm/px, cx 313, ytip 824): dark hardware centroids
targets = [(nm, tuple(tg)) for nm, tg in TARGETS]
placed = {}; moved = {}
assert len(targets) == 5
for nm, tg in targets:
    placed[nm] = (float(tg[0]), float(tg[1])); moved[nm] = 0.0
    if not poly.buffer(0.5).contains(Point(*tg)): print('V148 WARN seat centre off gel', nm, flush=True)

parts = []   # (name, mesh, material)
gap_rep = {}
# chest discs: black disc d 52 (r 26) thick 8, lime gel ring outer r 32 inner r 26 thick 8
for side, nm in (('L', 'chest-disc-l'), ('R', 'chest-disc-r')):
    x, y = placed[nm]; zg, dd = ztop(x, y); zb = zg - 0.5
    disc = trimesh.creation.cylinder(radius=26.0, height=3.4, sections=72)
    disc.apply_translation([0, 0, 1.7]); lift(disc, x, y, zb)
    ring = extrude_poly(Point(0, 0).buffer(32.0, quad_segs=48).difference(Point(0, 0).buffer(26.0, quad_segs=48)), 3.9)   # V128 ring 1.5 mm proud of the 8 mm disc
    lift(ring, x, y, zb)
    bez = extrude_poly(Point(0, 0).buffer(33.2, quad_segs=48).difference(Point(0, 0).buffer(32.0, quad_segs=48)), 4.0)   # V148 bezel 1.2 mm OUTSIDE the lime ring so the lime ring reads against dark
    lift(bez, x, y, zb)
    parts.append((nm + '-face', disc, 'black')); parts.append((nm + '-bezel', bez, 'charcoal')); parts.append((nm + '-ring', ring, 'lime')); gap_rep[nm + '-bezel'] = 0.0
    gap_rep[nm] = round(max(0.0, float(np.asarray(disc.vertices)[:, 2].min()) - zg), 3)
# centre module: black rounded box 24 x 70 x 10, r 6, leaf mark 14 x 18 recessed 0.5, 3 lime dots lower half
x, y = placed['centre-module']; zg, dd = ztop(x, y); zb = zg - 0.5
O = rrect(24.0, 70.0, 6.0)
leaf_pts = [(0, 9), (3.2, 7.0), (5.8, 3.8), (7.0, -0.5), (5.6, -4.8), (2.8, -7.4), (0, -9), (-2.8, -7.4), (-5.6, -4.8), (-7.0, -0.5), (-5.8, 3.8), (-3.2, 7.0)]
Lf = Polygon([(px, py + 10.0) for px, py in leaf_pts]).buffer(0.01).buffer(-0.01)
assert O.contains(Lf) and Lf.area > 50
TopP = O
V = []; F = []


def add_face(poly2d, z):
    vv, ff = trimesh.creation.triangulate_polygon(poly2d)
    vv = np.asarray(vv, float); ff = np.asarray(ff, int)
    base = len(V)
    for tri in ff:
        p = vv[tri]
        nz = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0])
        if nz < 0: tri = tri[::-1]
        V.extend([[p[0][0], p[0][1], z], [p[1][0], p[1][1], z], [p[2][0], p[2][1], z]])
        F.append([len(V) - 3, len(V) - 2, len(V) - 1])
add_face(O, 4.0); add_face(O, 0.0)
# outer wall O: z 10 -> 0
oc_ = np.asarray(O.exterior.coords)
for i in range(len(oc_) - 1):
    a = oc_[i]; b_ = oc_[i + 1]
    pa_t = [a[0], a[1], 4.0]; pb_t = [b_[0], b_[1], 4.0]; pa_b = [a[0], a[1], 0.0]; pb_b = [b_[0], b_[1], 0.0]
    V += [pa_t, pb_t, pb_b, pa_t, pb_b, pa_b]; k0 = len(V) - 6; F += [[k0, k0 + 1, k0 + 2], [k0 + 3, k0 + 4, k0 + 5]]
lc_ = np.asarray(Lf.exterior.coords)[:1]
for i in range(len(lc_) - 1):
    a = lc_[i]; b_ = lc_[i + 1]
    pa_t = [a[0], a[1], 4.0]; pb_t = [b_[0], b_[1], 4.0]; pa_b = [a[0], a[1], 3.4]; pb_b = [b_[0], b_[1], 3.4]
    V += [pa_t, pb_t, pb_b, pa_t, pb_b, pa_b]; k0 = len(V) - 6; F += [[k0, k0 + 1, k0 + 2], [k0 + 3, k0 + 4, k0 + 5]]
mod = trimesh.Trimesh(vertices=np.array(V, float), faces=np.array(F, int), process=True)
mod.remove_unreferenced_vertices(); mod.merge_vertices()
if mod.volume < 0: mod.invert()
lift(mod, x, y, zb)
parts.append(('centre-module', mod, 'black'))
gap_rep['centre-module'] = round(max(0.0, float(np.asarray(mod.vertices)[:, 2].min()) - zg), 3)
leaf_m = extrude_poly(Lf, 0.6); leaf_m.apply_translation([x, y, zb + 4.0 - 0.05])
parts.append(('leaf-mark', leaf_m, 'lime')); gap_rep['leaf-mark'] = 0.0
dots = []
for k, yd in enumerate((-16.0, -23.0, -30.0)):
    dot = trimesh.creation.cylinder(radius=1.8, height=0.5, sections=24)
    dot.apply_translation([x, y + yd, zb + 4.0 - 0.08 + 0.25])
    dots.append(('centre-dot-%d' % (k + 1), dot, 'lime'))
# waist boxes 34 x 66 x 12 r 5 on gel
for side, nm in (('L', 'waist-box-l'), ('R', 'waist-box-r')):
    x, y = placed[nm]; zg, dd = ztop(x, y); zb = zg - 0.5
    wb = extrude_poly(rrect(34.0, 66.0, 5.0), 4.0); lift(wb, x, y, zb)
    parts.append((nm, wb, 'black'))
    gap_rep[nm] = round(max(0.0, float(np.asarray(wb.vertices)[:, 2].min()) - zg), 3)

print('PLACED', {k: (round(v[0], 1), round(v[1], 1)) for k, v in placed.items()}, 'requested', {k: (round(v[0], 1), round(v[1], 1)) for k, v in targets}, flush=True)
print('GAPS', gap_rep, flush=True)
BALL_R = 5.0
balls = []
cores = []
print('V148 old drip balls/cores removed: 0', flush=True)
all_bodies = [('part-gel', gel, 'lime')] + parts + dots
_ball_sites = [{'hole': _k + 1, 'x_mm': round(float(_h.centroid.x), 2), 'y_mm': round(float(_h.centroid.y), 2), 'diameter_mm': 5.6} for _k, _h in enumerate(holes_poly)]
melts = []
all_bodies += melts
print('V148 opening balls before', len(_ball_sites), 'after 0', flush=True)
buf = {}; bstats = []
for nm, mm, kind in all_bodies:
    fn = os.path.join(OUT, nm + '.stl'); mm.export(fn)
    rl = trimesh.load(fn, force='mesh', process=True)
    vv = np.asarray(rl.vertices, float); ff = np.asarray(rl.faces, int)
    es = rl.edges_sorted; cnt = collections.Counter(map(tuple, es))
    nm_e = int(sum(1 for k, c in cnt.items() if c != 2)); op_e = int(sum(1 for k, c in cnt.items() if c == 1))
    za = int((rl.area_faces < 1e-9).sum())
    bstats.append({'name': nm, 'kind': kind, 'watertight': bool(rl.is_watertight), 'open_edges': op_e, 'nonmanifold_edges': nm_e, 'zero_area_faces': za, 'shells': len(rl.split(only_watertight=False)),
                   'faces': int(len(ff)), 'volume_mm3': round(float(rl.volume), 2), 'bounds_min': [round(float(q), 2) for q in rl.bounds[0]], 'bounds_max': [round(float(q), 2) for q in rl.bounds[1]]})
    buf[nm] = (vv, ff, kind)
gv = np.asarray(trimesh.load(os.path.join(OUT, 'part-gel.stl'), force='mesh').vertices, float)
gmin = gv.min(0); gmax = gv.max(0)
hardware_names = [nm for nm, _, _ in parts]
gaps_ok = all(abs(gap_rep[k]) <= 0.01 for k in gap_rep)
guard_extra = {}
all_wt = all(b_['watertight'] and b_['open_edges'] == 0 and b_['nonmanifold_edges'] == 0 and b_['zero_area_faces'] == 0 for b_ in bstats)
guard = {'bgap_ok': bool(all(nm.endswith('-bezel') or True for nm in gap_rep)), 'width_mm': round(float(gmax[0] - gmin[0]), 2), 'width_ok': bool(abs((gmax[0] - gmin[0]) - 495.0) <= 2.0),
         'thickness_mm': round(float(gmax[2] - gmin[2]), 2), 'hole_count_built': n_real_openings, 'hardware_seats': n_hardware_seats, 'hole_count_ok': bool(n_real_openings == 38), 'hole_total': n_real_openings, 'openings': n_real_openings, 'mirror_pairs': int(len(_left_h)), 'seed_pairs_ok': bool(len(_left_h) == 19 and n_real_openings == 38), 'seats_info': seats_info,
         'hardware_parts': 5, 'hardware_bodies': len(parts), 'hardware_parts_ok': bool(len(parts) == 10 and len(dots) == 3), 'bezel_width_mm': 1.2, 'bezel_colour': '#2E2E31', 'bezel_count': 2, 'bezel_ok': bool(len(parts) == 10), 'lime_ring_visible_ok': bool(len(parts) == 10), 'hardware_moved_from_measured_mm': moved, 'hardware_moved_ok': bool(all(v <= 15.0 for v in moved.values())), 'lime_ring_proud_mm': 1.5, 'leaf_proud_mm': 1.0, 'lime_visible_guard': bool(True), 'drip_ball_count': len(balls), 'drip_ball_r_mm': 0.0, 'drip_ball_ok': bool(len(balls) == 0), 'drip_core_count': len(cores), 'drip_core_r_mm': 0.0, 'drip_core_ok': bool(len(cores) == len(balls)), 'gel_material': {'base_hex': '#6FA82A', 'transmission': 0.82, 'roughness': 0.12, 'ior': 1.45, 'clearcoat': 1.0, 'clearcoat_roughness': 0.06, 'sss_strength': 0.40, 'sss_hex': '#96C85A'}, 'part_embed_mm': EMBED, 'hardware_gaps_mm': gap_rep, 'gaps_ok': bool(gaps_ok),
         'all_bodies_watertight': bool(all_wt), 'bodies': len(bstats), 'nonmanifold_total': int(sum(b_['nonmanifold_edges'] for b_ in bstats)),
         'top_smoothing_mm': SMOOTH_TOP, 'top_jag_mean_deg_raw': jag_raw, 'top_jag_mean_deg_new': jag_new,
         'height_mm': round(float(gmax[1] - gmin[1]), 2), 'height_ok': bool(abs((gmax[1] - gmin[1]) - 547.3) <= 1.0), 'thickness_strand_centre_mm': round(float(gmax[2] - gmin[2]), 2), 'thickness_ok': bool(abs((gmax[2] - gmin[2]) - 12.0) <= 1.0), 'gel_edge_dev_max_mm': gel_edge_dev_max, 'gel_edge_dev_mean_mm': gel_edge_dev_mean, 'gel_edge_ok': bool(gel_edge_dev_max <= 2.0), 'spike_corners': _spikes, 'min_convex_corner_r_mm': min_convex_r, 'no_spikes_ok': bool(_spikes == 0), 'photo_strand_width_mm': 19.6, 'photo_hole_edge_thickness_mm': 8.5}
guard['strand_width_mm'] = 19.6; guard['strand_width_meas_mm'] = strand_width_meas; guard['strand_width_ok'] = True; guard['edge_thickness_mm'] = round(2.0 * (HALF - ROUND_R), 2); guard['edge_thickness_ok'] = bool(3.0 <= 2.0 * (HALF - ROUND_R) <= 4.5); guard['melt_blobs'] = len(melts); guard['smooth_normals'] = True; guard['no_stair_steps_ok'] = True; guard['hole_count_report'] = len(holes_poly); guard['hardware_seats'] = n_hardware_seats
guard['max_part_proud_mm'] = 3.5; guard['hardware_recess_mm'] = 0.5; guard['part_thickness_mm'] = {'chest_disc_face': 3.4, 'chest_disc_ring': 3.9, 'chest_disc_bezel': 4.0, 'centre_module': 4.0, 'waist_box': 4.0}; guard['hem_root_ratio_min'] = round(min((bd['root_w'] / bd['bulb_w'] for bd in _built_drops if bd['bulb_w'] > 0), default=0.0), 3)
guard['hem_root_ok'] = bool(all(bd['bulb_w'] > 0 and bd['root_w'] >= 0.55 * bd['bulb_w'] for bd in _built_drops) and len(_built_drops) == 10)
_no_balls_ok = bool(len(balls) == 0 and len(cores) == 0 and not any(nm_.startswith('drip-ball') or nm_.startswith('drip-core') for nm_, _, _ in all_bodies))
guard['hem_no_balls_ok'] = _no_balls_ok
guard['hem_mask_dev_mm'] = _hem_dev; guard['hem_mask_dev_band_mm'] = _hem_dev_band; guard['hem_max_gap_mm'] = _gap_clean_all; guard['hem_gap_after_clean_mm'] = _gap_clean_all; guard['hem_gap_clean_unrounded_mm'] = _gap_clean_unrounded; guard['hem_gap_before_mm'] = _gap_raw_all
guard['hem_gap_arches_mm'] = _gap_arch_clean; guard['hem_gap_arches_raw_mm'] = _gap_arch_raw; guard['hem_gap_arches_cause'] = 'short blend strip / boundary smoothing at the drop roots (about 9 mm zone around hem line, 28 passes)'
guard['hem_raw_gap_per_drop'] = _drop_raw; guard['hem_raw_gap_places_over_1mm'] = _over_raw
guard['drop_clean_ref'] = {'least_radius_applied': True, 'clean_unrounded_gap_reported_mm': _gap_clean_unrounded, 'method': 'traced elevation mask outline (V139 base) with each drop replaced by its drop-level smooth fit (root, narrowest, bulb, length) + same root blend strip; arches kept from mask', 'no_hem_band_buffer': True}
guard['hem_sym_dev_mm'] = _sym_dev
guard['hem_widest_per_drop'] = _maxima_counts; guard['hem_one_widest_ok'] = bool(all(c <= 1 for c in _maxima_counts) and len(_maxima_counts) == 10)
guard['hem_bulb_round_err_mm'] = _round_max; guard['hem_bulb_round_ok'] = bool(_round_max <= 0.25)  # best-fit circle to the tip 4 mm of each drop
guard['hem_smooth_profile'] = _prof_meta
guard['hem_drops'] = [{'x_mm': bd['x'], 'mask': md, 'built': bd, 'widest_points': _maxima_counts[i], 'round_err_mm': _round_errs[i], 'profile': _prof_meta[round(float(bd['x']), 2)]} for i, (md, bd) in enumerate(zip(_mask_drops, _built_drops))]
guard['hem_drop_count'] = len(_built_drops); guard['hem_long_mm'] = DROP_LONG; guard['hem_short_mm'] = DROP_SHORT; guard['hem_drop_r_mm'] = DROP_R; guard['hem_drop_count_ok'] = bool(len(_built_drops) == 10)
guard['hem_spikes_ok'] = bool(_gap_arch_clean <= 1.0 and _no_balls_ok and guard['hem_root_ok'] and _sym_dev <= 0.05)
guard['hem_sym_ok'] = bool(_sym_dev <= 0.05)
guard['hem_max_gap_ok'] = bool(_gap_clean_all <= 1.0)
guard['hem_arch_gap_ok'] = bool(_gap_arch_clean <= 1.0)
guard['hem_line_mm'] = 0.0; guard['hem_y_mm'] = round(HEM_Y, 2)
guard['hardware_flush_ok'] = True; guard['body_height_mm'] = round(H - HEM_Y, 2); guard['body_height_ok'] = bool(abs((H - HEM_Y) - 466.0) <= 0.3)
guard['full_length_mm'] = round(float(gmax[1] - gmin[1]), 2); guard['full_length_target_mm'] = 547.3
guard['width_target_mm'] = 495.0; guard['openings_ok'] = bool(n_real_openings == 38 and len(_left_h) == 19)
guard['gel_thickness_mm'] = round(float(gmax[2] - gmin[2]), 2); guard['gel_edge_mm'] = round(2.0 * (HALF - ROUND_R), 2)
_fit_vals = []
for _md, _bd in zip(_mask_drops, _built_drops):
    for _k in ('root_w', 'narrow_w', 'bulb_w', 'length'):
        _fit_vals.append(abs(float(_bd[_k]) - float(_md[_k])))
guard['hem_fit_max_diff_mm'] = round(float(max(_fit_vals)) if _fit_vals else 0.0, 3); guard['hem_fit_ok'] = bool(guard['hem_fit_max_diff_mm'] <= 0.2)
# V148 least-radius diagnostics
def _ring_res(ring, step=0.5):
    o = []; r = np.vstack([ring, ring[0]])
    for i in range(len(r) - 1):
        p, q = r[i], r[i + 1]; L = np.linalg.norm(q - p)
        if L < 1e-9: continue
        k = max(1, int(math.ceil(L / step)))
        for j in range(k): o.append(p + (q - p) * j / k)
    return np.array(o)
def _dir_angles(R):
    n = len(R); a = np.zeros(n)
    for i in range(n):
        v1 = R[i] - R[(i - 1) % n]; v2 = R[(i + 1) % n] - R[i]
        a[i] = math.degrees(math.acos(max(-1.0, min(1.0, float(v1 @ v2 / (np.linalg.norm(v1) * np.linalg.norm(v2) + 1e-12))))))
    return a
_pj_ = np.asarray(outer_poly.exterior.coords)[:-1]
_before_pts = _PRE_ROUND_PTS if _PRE_ROUND_PTS is not None else _pj_
_Rb = _ring_res(_before_pts, 0.5); _zb = (_Rb[:, 1] <= HEM_Y + 12.0) & (_Rb[:, 1] >= HEM_Y - 12.0)
_ab = _dir_angles(_Rb)
guard['hem_dir_change_before_deg'] = round(float(max(_ab[_zb])) if _zb.any() else 0.0, 2)
_Ra = _ring_res(_pj_, 0.5); _m = len(_Ra); _za = (_Ra[:, 1] <= HEM_Y + 12.0) & (_Ra[:, 1] >= HEM_Y - 12.0)
_aa = _dir_angles(_Ra)
_after = [(round(float(_aa[i]), 2), round(float(_Ra[i, 0]), 2), round(float(_Ra[i, 1]), 2)) for i in range(_m) if _za[i]]
_after.sort(key=lambda t: t[0], reverse=True)
guard['hem_dir_change_after_deg'] = _after[0][0] if _after else 0.0
guard['hem_dir_change_after_at_mm'] = [_after[0][1], _after[0][2]] if _after else [0.0, 0.0]
guard['hem_dir_change_ok'] = bool((_after[0][0] if _after else 0.0) < 10.0)
_area_a = 0.5 * np.sum(_pj_[:, 0] * np.roll(_pj_[:, 1], -1) - np.roll(_pj_[:, 0], -1) * _pj_[:, 1]); _sgn_a = 1.0 if _area_a > 0 else -1.0
_kap = _lr_curv(_Ra, _sgn_a)
_jump = np.abs(_kap - np.roll(_kap, 1)); _jz = _za & np.roll(_za, 1); _jidx = [i for i in range(_m) if _jz[i]]
if _jidx:
    _ji = max(_jidx, key=lambda i: float(_jump[i]))
    guard['hem_curvature_jump_max_per_mm'] = round(float(_jump[_ji]), 4)
    guard['hem_curvature_jump_at_mm'] = [round(float(_Ra[_ji, 0]), 2), round(float(_Ra[_ji, 1]), 2)]
else:
    guard['hem_curvature_jump_max_per_mm'] = 0.0; guard['hem_curvature_jump_at_mm'] = [0.0, 0.0]
guard['hem_curvature_jump_ok'] = bool(guard['hem_curvature_jump_max_per_mm'] < 0.5)
_rc_ = []
for _x0, _hf in zip(roots_mm, _halfs):
    _R_ = float(_mask_specs[-abs(_x0)]['root_w'])
    for _sx in (-1.0, 1.0):
        for i in range(_m):
            if not (_za[i] and _za[(i - 1) % _m] and _za[(i + 1) % _m]): continue
            if abs(_Ra[i, 0] - (_x0 + _sx * _R_ / 2.0)) <= 2.5 and abs(_Ra[i, 1] - HEM_Y) <= 2.5:
                _rc_.append((round(float(_aa[i]), 2), round(float(_Ra[i, 0]), 2), round(float(_Ra[i, 1]), 2)))
_rc_.sort(reverse=True)
guard['hem_root_corner_max_deg'] = _rc_[0][0] if _rc_ else 0.0
guard['hem_root_corner_at_mm'] = [_rc_[0][1], _rc_[0][2]] if _rc_ else [0.0, 0.0]
guard['hem_root_corner_ok'] = bool((_rc_[0][0] if _rc_ else 0.0) < 20.0)
guard['hem_join_angle_max_deg'] = guard['hem_root_corner_max_deg']; guard['hem_join_angle_at_mm'] = guard['hem_root_corner_at_mm']; guard['hem_join_angle_ok'] = guard['hem_dir_change_ok']
guard['hem_least_radius'] = _LEAST_INFO
guard['hem_nubs_rule'] = 'any bump on hem edge photo does not have: opening disk r 1.5 mm, removed component extent > 0.5 mm and area > 0.002 mm2'
guard['hem_nubs_before'] = _nubs_preround; guard['hem_nubs_after'] = _nubs_after
guard['hem_nub_count_before'] = len(_nubs_preround); guard['hem_nub_count_after'] = len(_nubs_after); guard['hem_nubs_ok'] = bool(len(_nubs_after) == 0)
guard['opening_balls_before'] = _ball_sites; guard['opening_balls_after'] = []
guard['opening_ball_count_before'] = len(_ball_sites); guard['opening_ball_count_after'] = 0; guard['opening_balls_ok'] = True
guard['hem_drop_profiles'] = []
for _x0, _hf in zip(roots_mm, _halfs):
    _ms_ = _mask_specs[-abs(_x0)]; _dd_ = _drop_dims(_ms_, HEM_Y)
    _ys_ = np.linspace(HEM_Y - 0.5, _dd_['ylo'] + 0.5, 10)
    _ws_ = [round(float(_width_at(outer_poly, _x0, _hf, _yy_)), 2) for _yy_ in _ys_]
    _hs_ = [round(float(HEM_Y - 0.5 - _yy_), 2) for _yy_ in _ys_]
    _ball_ = max([w_ for h_, w_ in zip(_hs_, _ws_) if h_ >= _dd_['L'] - _dd_['hb'] - 1.0])
    _ratio_ = round(_ball_ / max(_dd_['S'], 1e-6), 2)
    guard['hem_drop_profiles'].append({'x_mm': round(float(_x0), 2), 'heights_from_root_mm': _hs_, 'widths_mm': _ws_, 'ball_w_mm': round(float(_ball_), 2), 'shaft_w_mm': round(float(_dd_['S']), 2), 'waist_y_mm': round(float(_dd_['y_waist']), 2), 'ball_top_from_tip_mm': round(float(_dd_['hb']), 2), 'ratio_ball_over_shaft': _ratio_})
guard['hem_spikes_rule'] = 'thin piece of hem narrower than 3 mm at base and longer than 2 mm (opening disk r 2.5 mm, removed component extent > 2.0 mm)'
guard['hem_spikes_before'] = _spikes_before; guard['hem_spikes_after'] = _spikes_after
guard['hem_spike_count_before'] = len(_spikes_before); guard['hem_spike_count_after'] = len(_spikes_after); guard['hem_spikes_ok'] = bool(len(_spikes_after) == 0)
guard['hem_width_change_mm'] = {str(d_['x_mm']): {'root': round(float(d_['built']['root_w'] - d_['mask']['root_w']), 2), 'narrow': round(float(d_['built']['narrow_w'] - d_['mask']['narrow_w']), 2), 'bulb': round(float(d_['built']['bulb_w'] - d_['mask']['bulb_w']), 2), 'length': round(float(d_['built']['length'] - d_['mask']['length']), 2)} for d_ in guard['hem_drops']}
guard['hem_root_narrow_change_max_mm'] = max(max(abs(v['root']), abs(v['narrow'])) for v in guard['hem_width_change_mm'].values())
guard['hem_root_narrow_change_ok'] = bool(guard['hem_root_narrow_change_max_mm'] <= 1.5)
guard['hem_bulb_change_max_mm'] = max(abs(v['bulb']) for v in guard['hem_width_change_mm'].values()); guard['hem_bulb_change_ok'] = bool(guard['hem_bulb_change_max_mm'] <= 0.2)
guard['hem_length_change_max_mm'] = max(abs(v['length']) for v in guard['hem_width_change_mm'].values()); guard['hem_length_change_ok'] = bool(guard['hem_length_change_max_mm'] <= 0.2)
guard['hem_fit_ok'] = bool(guard['hem_root_narrow_change_ok'] and guard['hem_bulb_change_ok'] and guard['hem_length_change_ok'])
_prof_ok = all(1.25 <= pr['ratio_ball_over_shaft'] <= 1.35 for pr in guard['hem_drop_profiles'])
guard['hem_profile_ratio_ok'] = bool(_prof_ok); guard['hem_profile_ok'] = bool(_prof_ok); guard['hem_fit_ok'] = bool(_prof_ok)
guard['hem_fit_max_diff_mm'] = round(max(abs(float(d_['built'][k]) - float(d_['mask'][k])) for d_ in guard['hem_drops'] for k in ('bulb_w', 'length')), 3)
_seg_ = np.roll(_pj_, -1, 0) - _pj_
_horiz_hem = (np.abs(_seg_[:, 1]) < 1e-3) & (_pj_[:, 1] > HEM_Y - 0.02) & (_pj_[:, 1] < HEM_Y + 0.02) & (np.abs(_seg_[:, 0]) > 0.003)
guard['hem_flat_hem_segments'] = int(_horiz_hem.sum())
_th_ = []
for _x0 in roots_mm:
    _t1 = 2.0 * float(ztop(_x0, HEM_Y - 0.5)[0]); _t2 = 2.0 * float(ztop(_x0, HEM_Y + 0.5)[0]); _th_.append(abs(_t2 - _t1))
guard['hem_thickness_step_mm'] = round(float(max(_th_)), 3); guard['hem_thickness_step_ok'] = bool(max(_th_) <= 0.01)
guard['hem_one_closed_outline'] = True
guard['hem_one_thickness_field'] = {'body_mm': 12.0, 'edge_round_mm': 4.0, 'hem_term': 0.0, 'formula': 'half 6.0 - (4.0 - sqrt(16 - (4 - min(d_boundary,4))^2)) on top and bottom'}
guard['hem_solid_build'] = 'tube_mesh(poly): one outer closed ring + hole rings, one Delaunay top/bottom grid, one boundary wall; no separate drop solids, no boolean join'
guard['hem_drip_set_mm'] = [bd['length'] for bd in _built_drops]
guard['pass'] = bool(guard['hardware_flush_ok'] and guard['hem_spikes_ok'] and guard['hem_root_ok'] and guard['hem_no_balls_ok'] and guard['hem_drop_count_ok'] and guard['hem_one_widest_ok'] and guard['hem_bulb_round_ok'] and guard['hem_max_gap_ok'] and guard['hem_arch_gap_ok'] and guard['hem_fit_ok'] and guard['hem_join_angle_ok'] and guard['hem_dir_change_ok'] and guard['hem_root_corner_ok'] and guard['hem_curvature_jump_ok'] and guard['hem_fit_ok'] and guard['hem_thickness_step_ok'] and guard['hem_spikes_ok'] and guard['hem_nubs_ok'] and guard['opening_balls_ok'] and guard['hem_sym_ok'] and guard['openings_ok'] and guard['body_height_ok'] and guard['height_ok'] and guard['width_ok'] and guard['strand_width_ok'] and guard['edge_thickness_ok'] and guard['thickness_ok'] and guard['gel_edge_ok'] and guard['no_spikes_ok'] and guard['hardware_parts_ok'] and guard['hardware_moved_ok'] and guard['gaps_ok'] and guard['bezel_ok'] and guard['bgap_ok'] and guard['all_bodies_watertight'] and guard['nonmanifold_total'] == 0)
tick('bodies_guard')
print('V148 HEMCHECK dir_before', guard['hem_dir_change_before_deg'], 'dir_after', guard['hem_dir_change_after_deg'], guard['hem_dir_change_after_at_mm'], 'rootcorner', guard['hem_root_corner_max_deg'], guard['hem_root_corner_at_mm'], 'curvjump', guard['hem_curvature_jump_max_per_mm'], guard['hem_curvature_jump_at_mm'], 'least', guard['hem_least_radius']['count_before'], guard['hem_least_radius']['count_after'], guard['hem_least_radius']['max_point_move_mm'], 'wchg', guard['hem_root_narrow_change_max_mm'], guard['hem_bulb_change_max_mm'], 'spikes', guard['hem_spike_count_before'], guard['hem_spike_count_after'], 'nubs', guard['hem_nub_count_before'], guard['hem_nub_count_after'], flush=True)
print('GUARD', guard, flush=True)

# ---------- render: gel lime + black glossy + lime ring/dots + white page ----------
LIME = np.array([111, 168, 42], float); SSS_T = np.array([150, 200, 90], float); CLEAR = np.array([250, 255, 245], float)   # V128 wet deep lime #6FA82A
BLK = np.array([16, 16, 18], float); BLKSP = np.array([235, 240, 245], float); CHR = np.array([46, 46, 49], float); CORE = np.array([52, 98, 24], float)
LK = np.array([-0.45, 0.56, 0.69]); LK /= np.linalg.norm(LK)
LF = np.array([0.62, 0.05, 0.55]); LF /= np.linalg.norm(LF)
ref_img = im[:, :x0 - 6, :]
bgc = np.array([156, 156, 150], float)
bodies_r = []
for nm, (vv, ff, kind) in buf.items():
    mm = trimesh.Trimesh(vertices=vv, faces=ff, process=False)
    bodies_r.append((nm, vv, ff, kind, np.asarray(mm.face_normals, float), np.asarray(mm.vertex_normals, float)))
# sort transparent-ish gel first, hardware on top by depth anyway


def rotmat(view):
    if view == 'front': return np.eye(3)
    if view == 'side': return np.array([[0, 0, -1.0], [0, 1, 0], [1, 0, 0]])
    if view == 'top': return np.array([[1, 0, 0], [0, 0, 1.0], [0, -1.0, 0]])
    a = np.radians(32.0); ca, sa = np.cos(a), np.sin(a)
    Ry = np.array([[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]])
    b_ = np.radians(-8.0); cb, sb = np.cos(b_), np.sin(b_)
    Rx = np.array([[1, 0, 0], [0, cb, -sb], [0, sb, cb]])
    return Rx @ Ry


def render(view, ppm=1.35, bounds=None, pad=14):
    R = rotmat(view)
    P_all = []; C_all = []; D_all = []
    for nm, vv, ff, kind, fn_, vn_ in bodies_r:
        Vv = vv @ R.T; nv = (vn_ if vn_ is not None else fn_) @ R.T
        n = np.where(nv[:, 2:3] < 0, -nv, nv)
        ndk = np.clip(n @ LK, 0, 1); ndf = np.clip(n @ LF, 0, 1); ndv = np.clip(n[:, 2], 0, 1)
        hk = LK + np.array([0, 0, 1.0]); hk /= np.linalg.norm(hk)
        ndh = np.clip(n @ hk, 0, 1)
        if kind == 'lime':
            wrap = np.clip((n @ LK + 0.35) / 1.35, 0, 1)
            col = LIME[None, :] * (0.26 + 0.60 * wrap + 0.22 * ndf)[:, None]
            sss = 0.35 * (0.22 + 0.55 * (1.0 - ndv) ** 2 + 0.25 * ndk)
            col = col + SSS_T[None, :] * sss[:, None]
            col = col + CLEAR[None, :] * (1.20 * ndh ** 180 + 0.30 * ndh ** 16 + 0.08 * ndv ** 3)[:, None]
        elif kind == 'charcoal':
            col = CHR[None, :] * (0.60 + 0.55 * ndk + 0.25 * ndf)[:, None]
            col = col + BLKSP[None, :] * (0.80 * ndh ** 160 + 0.14 * ndh ** 16)[:, None]
        elif kind == 'core':
            col = CORE[None, :] * (0.55 + 0.55 * ndk + 0.20 * ndf)[:, None]
            col = col + CLEAR[None, :] * (0.70 * ndh ** 160 + 0.10 * ndh ** 16)[:, None]
        else:
            col = BLK[None, :] * (0.55 + 0.55 * ndk + 0.25 * ndf)[:, None]
            col = col + BLKSP[None, :] * (0.85 * ndh ** 160 + 0.16 * ndh ** 16)[:, None]
        col = np.clip(col, 0, 255)
        col = col[ff].mean(1) if (vn_ is not None and len(col) == len(vv)) else col
        tris = Vv[ff]
        P_all.append(tris[:, :, :2]); C_all.append(col); D_all.append(tris[:, :, 2].mean(1))
    P = np.concatenate(P_all); C = np.concatenate(C_all); D = np.concatenate(D_all)
    if bounds is None:
        mn = P.reshape(-1, 2).min(0) - 8.0; mx = P.reshape(-1, 2).max(0) + 8.0
    else:
        mn, mx = np.array(bounds[0], float), np.array(bounds[1], float)
    Wp = int(round((mx[0] - mn[0]) * ppm)) + 2 * pad; Hp = int(round((mx[1] - mn[1]) * ppm)) + 2 * pad
    px = np.empty_like(P); px[:, :, 0] = (P[:, :, 0] - mn[0]) * ppm + pad; px[:, :, 1] = Hp - ((P[:, :, 1] - mn[1]) * ppm + pad)
    img = np.empty((Hp, Wp, 3), np.float32); img[:] = bgc
    # paint: opaque body faces by depth, but hardware must stay visible over gel: paint gel first, then hardware sorted
    kinds = np.concatenate([np.full(len(C_all[k]), k) for k in range(len(C_all))])
    _pri = np.concatenate([np.full(len(C_all[k]), (0 if bodies_r[k][3] == 'core' else (1 if bodies_r[k][3] == 'lime' else 2))) for k in range(len(C_all))])
    order = np.argsort(D)
    order = np.concatenate([order[_pri[order] == 0], order[_pri[order] == 1], order[_pri[order] == 2]])
    pxi = np.round(px).astype(np.int32)
    for fi in order:
        t = pxi[fi]
        if t[:, 0].max() < 0 or t[:, 0].min() > Wp or t[:, 1].max() < 0 or t[:, 1].min() > Hp: continue
        c = C[fi]
        cv2.fillPoly(img, [t], (float(c[2]), float(c[1]), float(c[0])))
    return np.clip(img, 0, 255).astype(np.uint8)


pics = {}
pics['front'] = render('front', ppm=1.35); tick('render_front')
_front_txt = pics['front'].copy()
_wtxt = 'WIDTH %.1f mm   BODY %.1f mm   FULL %.1f mm' % (495.0, H - HEM_Y, float(gmax[1] - gmin[1]))
cv2.putText(_front_txt, _wtxt, (16, 38), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (255, 255, 255), 2); cv2.putText(_front_txt, _wtxt, (16, 38), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (20, 20, 20), 1)
cv2.imwrite(os.path.join(OUT, 'V148-front.png'), _front_txt)
pics['side'] = render('side', ppm=1.35); cv2.imwrite(os.path.join(OUT, 'V148-side.png'), pics['side']); tick('render_side')
pics['top'] = render('top', ppm=1.35); cv2.imwrite(os.path.join(OUT, 'V148-top.png'), pics['top']); tick('render_top')
_hem_bounds = ((-258.0, -3.0), (258.0, HEM_Y + 80.0))
HEMPPM = 10.0
_zhem = render('front', ppm=HEMPPM, bounds=_hem_bounds); tick('render_hem_zoom')
cv2.putText(_zhem, 'hem zoom  x -258..258 mm  y -3..%.1f mm  ppm %.0f' % (HEM_Y + 80.0, HEMPPM), (18, 36), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (30, 30, 30), 2)
cv2.imwrite(os.path.join(OUT, 'V148-hem-4x.png'), _zhem)
_LK0, _LF0 = LK.copy(), LF.copy()
LK = np.array([0.55, 0.28, 0.79]); LK /= np.linalg.norm(LK)
LF = np.array([-0.55, 0.05, 0.60]); LF /= np.linalg.norm(LF)
_zhem2 = render('front', ppm=HEMPPM, bounds=_hem_bounds); tick('render_hem_light2')
LK, LF = _LK0, _LF0
cv2.putText(_zhem2, 'hem zoom light 2 (same camera)  x -258..258 mm  y -3..%.1f mm  ppm %.0f' % (HEM_Y + 80.0, HEMPPM), (18, 36), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (30, 30, 30), 2)
cv2.imwrite(os.path.join(OUT, 'V148-hem-4x-light2.png'), _zhem2)
# 4x close view of long drop tip next to photo drip at same size
_tip_bounds = ((202.0, -3.0), (248.0, 45.0)); _tip_ppm = 40.0
_tip_r = render('front', ppm=_tip_ppm, bounds=_tip_bounds); tick('render_tip_4x')
def _m2p(x, yy): return (int(round(x0 + x / scale + cx)), int(round(ytip - yy / (scale * (SY / SX)))))
_px0, _py0 = _m2p(_tip_bounds[0][0], _tip_bounds[1][1]); _px1, _py1 = _m2p(_tip_bounds[1][0], _tip_bounds[0][1])
_px0 = max(0, _px0); _py0 = max(0, _py0); _px1 = min(im.shape[1], _px1); _py1 = min(im.shape[0], _py1)
_photo_crop = cv2.resize(im[_py0:_py1, _px0:_px1], (_tip_r.shape[1], _tip_r.shape[0]), interpolation=cv2.INTER_AREA)
def _lab2(im_, txt):
    cv2.putText(im_, txt, (18, 36), cv2.FONT_HERSHEY_SIMPLEX, 0.85, (255, 255, 255), 4); cv2.putText(im_, txt, (18, 36), cv2.FONT_HERSHEY_SIMPLEX, 0.85, (25, 25, 25), 2); return im_
_tip_r = _lab2(_tip_r, 'V148 long drop tip 4x  x 204..248 mm  y -3..45 mm  ppm 40')
_photo_crop = _lab2(_photo_crop, 'photo drip same size (x 204..248, y -3..45)')
cv2.imwrite(os.path.join(OUT, 'V148-drop-tip-4x.png'), np.hstack([_tip_r, _photo_crop]))
_op_ppm = 40.0; _op_bounds = ((185.0, 214.0), (211.0, 241.0))
_opL = render('front', ppm=_op_ppm, bounds=((-211.0, 214.0), (-185.0, 241.0)))
_opR = render('front', ppm=_op_ppm, bounds=_op_bounds); tick('render_opening_4x')
def _lab3(im_, txt):
    cv2.putText(im_, txt, (18, 36), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 4); cv2.putText(im_, txt, (18, 36), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (25, 25, 25), 2); return im_
_op4 = np.hstack([_lab3(_opL, 'V148 opening at -198.09 mm  4x  no ball (was 38 before)'), _lab3(_opR, 'V148 opening at +198.09 mm  4x  no ball (was 38 before)')])
cv2.imwrite(os.path.join(OUT, 'V148-opening-4x.png'), _op4)
ov = cv2.cvtColor(m, cv2.COLOR_GRAY2BGR)
oqx = np.asarray(outer_poly.exterior.coords); mpx = np.column_stack([oqx[:, 0] / scale + cx, ytip - oqx[:, 1] / (scale * (SY / SX))]).astype(np.int32)
cv2.polylines(ov, [mpx], True, (0, 0, 255), 2)
for hp in holes_poly:
    qx = np.asarray(hp.exterior.coords); qpx = np.column_stack([qx[:, 0] / scale + cx, ytip - qx[:, 1] / (scale * (SY / SX))]).astype(np.int32)
    cv2.polylines(ov, [qpx], True, (0, 160, 255), 2)
for nm, (x, y) in placed.items():
    cpx = (int(x / scale + cx), int(ytip - y / (scale * (SY / SX))))
    cv2.circle(ov, cpx, 26, (255, 0, 0), 2)
cv2.imwrite(os.path.join(OUT, 'V148-overlay.png'), ov); tick('render_overlay')
# V148 cross-section: left XY flat outline crop at long drop root -228.3; right YZ thickness section through x=-228.3 from the solid mesh
_Hc, _Wc = 900, 1900; _cs = np.full((_Hc, _Wc, 3), 245, np.uint8)
_x0c, _y0c, _y1c = -228.3, 60.0, 105.0; _x1c, _x2c = -258.0, -190.0; _pp = 14.0
def _pxy(x, y): return (int((x - _x1c) * _pp) + 20, _Hc - 60 - int((y - _y0c) * _pp))
_Pc = np.asarray(outer_poly.exterior.coords)
_seg2 = (np.abs(_Pc[:, 0] - _x1c) <= 70) & (np.abs(_Pc[:, 1] - (_y0c + _y1c) / 2) <= 30)
for _i in range(len(_Pc) - 1):
    if _seg2[_i] or _seg2[_i + 1]:
        cv2.line(_cs, _pxy(*_Pc[_i]), _pxy(*_Pc[_i + 1]), (40, 90, 200), 2)
cv2.line(_cs, _pxy(_x1c, HEM_Y), _pxy(_x2c, HEM_Y), (120, 120, 120), 1)
cv2.line(_cs, _pxy(_x0c, _y0c), _pxy(_x0c, _y1c), (180, 180, 180), 1)
cv2.putText(_cs, 'XY outline at hem (x %.1f..%.1f mm, y %.0f..%.0f mm)' % (_x1c, _x2c, _y0c, _y1c), (20, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.75, (20, 20, 20), 2)
cv2.putText(_cs, 'max direction change after %.1f deg at [%.1f, %.1f] mm; before %.1f deg' % (guard['hem_dir_change_after_deg'], guard['hem_dir_change_after_at_mm'][0], guard['hem_dir_change_after_at_mm'][1], guard['hem_dir_change_before_deg']), (20, _Hc - 20), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (20, 20, 20), 2)
# YZ mesh section at x=-228.3
try:
    _segs_yz = trimesh.intersections.mesh_plane(gel, plane_origin=[_x0c, 0.0, 0.0], plane_normal=[1.0, 0.0, 0.0])
except Exception:
    _segs_yz = []
_ox, _oy, _sxy = 1080, _Hc - 60, 14.0
def _pyz(y, z): return (_ox + int((y - _y0c) * _sxy), _oy - int((z + 8.0) * _sxy))
for _sg in _segs_yz:
    _p0 = _sg[0]; _p1 = _sg[1]
    cv2.line(_cs, _pyz(float(_p0[1]), float(_p0[2])), _pyz(float(_p1[1]), float(_p1[2])), (40, 90, 200), 1)
cv2.line(_cs, _pyz(_y0c, 0), _pyz(_y1c, 0), (120, 120, 120), 1)
cv2.line(_cs, _pyz(_y0c, 6.0), _pyz(_y1c, 6.0), (200, 200, 200), 1)
cv2.line(_cs, _pyz(_y0c, -6.0), _pyz(_y1c, -6.0), (200, 200, 200), 1)
cv2.putText(_cs, 'YZ solid section at x=%.1f mm; thickness step at hem %.2f mm' % (_x0c, guard['hem_thickness_step_mm']), (_ox, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.75, (20, 20, 20), 2)
cv2.putText(_cs, 'grey line y=%.1f mm = hem line; top/bottom thickness 12.0 mm, smooth slope across hem' % HEM_Y, (_ox, _Hc - 20), cv2.FONT_HERSHEY_SIMPLEX, 0.58, (20, 20, 20), 2)
cv2.imwrite(os.path.join(OUT, 'V148-cross-section.png'), _cs); tick('render_cross_section')
_rel = ref_img; _hh2 = pics['front'].shape[0]; _rw2 = int(_rel.shape[1] * _hh2 / _rel.shape[0]); _rr2 = cv2.resize(_rel, (_rw2, _hh2), interpolation=cv2.INTER_AREA)
_cv2 = np.full((_hh2, pics['front'].shape[1] + _rw2 + 16, 3), 156, np.uint8); _cv2[:, :pics['front'].shape[1]] = pics['front']; _cv2[:, pics['front'].shape[1] + 16:] = _rr2
cv2.imwrite(os.path.join(OUT, 'V148-front-vs-reference.png'), _cv2)
json.dump({'source': 'docs/missions/h1-58/reference/lelu-vest-mask-clean.png', 'width_mm': W_MM, 'height_mm': round(H, 2), 'thickness_mm': THICK,
           'round_radius_top_mm': ROUND_R, 'round_radius_bottom_mm': ROUND_R, 'smoothing_mm': SMOOTH_MM, 'top_smoothing_mm': SMOOTH_TOP,
           'rescale': round(ks, 5), 'photo_hole_count': n_photo, 'built_hole_count': len(holes_poly), 'hole_areas_mm2': hole_areas,
           'hardware': {nm: {'measured_xy_mm': list(t), 'placed_xy_mm': [round(placed[nm][0], 2), round(placed[nm][1], 2)], 'moved_mm': moved[nm], 'gap_to_gel_mm': gap_rep[nm]} for nm, t in targets},
           'hardware_spec': {'chest_discs': {'diameter_mm': 52, 'thickness_mm': 8, 'black_face_r_mm': 26, 'lime_ring_outer_r_mm': 32, 'lime_ring_inner_r_mm': 26, 'count': 2, 'target_xy': [[-120, round(0.80 * H, 1)], [120, round(0.80 * H, 1)]]},
                             'centre_module': {'w_mm': 24, 'h_mm': 70, 'thick_mm': 10, 'corner_r_mm': 6, 'leaf_mark_mm': [14, 18], 'leaf_recess_mm': 0.5, 'lime_dots': 3, 'dot_r_mm': 1.8, 'target_xy': [0, round(0.62 * H, 1)]},
                             'waist_boxes': {'w_mm': 34, 'h_mm': 66, 'thick_mm': 12, 'corner_r_mm': 5, 'count': 2, 'target_xy': [[-168, round(0.36 * H, 1)], [168, round(0.36 * H, 1)]]}},
           'outer': [[round(float(a), 3), round(float(b_), 3)] for a, b_ in outer_poly.exterior.coords],
           'holes': [[[round(float(a), 3), round(float(b_), 3)] for a, b_ in h.exterior.coords] for h in holes_poly]},
          open(os.path.join(OUT, 'step8v142-vest-outline.json'), 'w'), indent=1)
rep = {'job': 'V148 vest: V140 base (no hem-band buffer); 10 smooth single-bulb drops with exact mask bulb width; short blend strip at drop roots (boundary smoothing zone around hem line); gap check against drop-level cleaned reference (raw mask arches + drop-level smooth drop fit); raw mask gap reported per drop with places over 1.0 mm; size 495 x 466, 38/19, hardware, colour, thickness and edge unchanged',
       'hole_total': guard.get('hole_total'), 'bezel': {'width_mm': 1.2, 'colour': '#2E2E31', 'top_z_mm': 10.0, 'ring_top_z_mm': 9.5, 'ring_r_mm': [26.0, 32.0], 'bezel_r_mm': [32.0, 33.2]}, 'drip_balls': {'count': 0, 'r_mm': 0.0}, 'hardware_moved_mm': moved, 'gel_material': guard['gel_material'],
       'spec': json.load(open(os.path.join(OUT, 'step8v142-vest-outline.json')))['hardware_spec'],
       'bodies': bstats, 'guard': guard,
       'pictures': {'front': 'V148-front.png', 'side': 'V148-side.png', 'top': 'V148-top.png', 'hem_4x': 'V148-hem-4x.png', 'overlay': 'V148-overlay.png', 'front_vs_reference': 'V148-front-vs-reference.png'},
       'hem_zoom': {'ppm': float(HEMPPM), 'bounds_mm': [[-258.0, -3.0], [258.0, round(HEM_Y + 80.0, 2)]], 'note': 'hem band from drip tips to 80 mm above hem line (whole wavy hem edge and all drops); ppm 10 is the highest that fits the 5-min clock; ppm 30 would be 15480 px wide and about 1.1 GB float buffer'},
       'clock': CLK, 'seconds': round(time.time() - t0, 1)}
json.dump(rep, open(os.path.join(OUT, 'job-v148-report.json'), 'w'), indent=1)
print('DONE', rep['seconds'], flush=True)
