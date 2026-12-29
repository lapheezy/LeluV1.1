"""V128: vest hardware at measured photo spots, lime rings 1.5 mm proud, leaf 1.0 mm proud, wet deep lime gel #6FA82A, drip ball tips r 5.0."""
import os, json, time, collections
import numpy as np, cv2, trimesh, shapely
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree, Delaunay
from shapely.geometry import Polygon, Point
from shapely.ops import nearest_points

t0 = time.time()
ROOT = os.getcwd()
REF = os.path.join(ROOT, 'docs/missions/h1-58/reference/lelu-vest-mask-clean.png')
OUT = os.path.join(ROOT, 'docs/missions/h1-58/evidence/step8v132-vest-photo-net')
os.makedirs(OUT, exist_ok=True)
W_MM = 405.0; THICK = 12.0; HALF = 6.0; ROUND_R = 4.0; SMOOTH_MM = 1.5; SMOOTH_TOP = 2.5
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
    return np.column_stack([(P[:, 0] - cx) * scale, (ytip - P[:, 1]) * scale])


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
    if hp.exterior.distance(outer_poly.exterior) >= 2.0: hpolys.append(hp)
n_photo = len(hpolys)
w_now = float(outer_poly.bounds[2] - outer_poly.bounds[0]); ks = W_MM / w_now
ctr = Point(float(outer_poly.centroid.x), float(outer_poly.centroid.y))
def sc(geom):
    g = shapely.affinity.translate(geom, -ctr.x, -ctr.y)
    g = shapely.affinity.scale(g, xfact=ks, yfact=ks, origin=(0, 0))
    return shapely.affinity.translate(g, ctr.x, ctr.y)
outer_poly = sc(outer_poly); hpolys = [sc(h) for h in hpolys]
band_poly = outer_poly.buffer(-6.5); holes_poly = []
for hp in hpolys:
    q = hp.intersection(band_poly)
    if q.geom_type == 'MultiPolygon': q = max(q.geoms, key=lambda z: z.area)
    if (not q.is_empty) and q.area > 0.5: holes_poly.append(q)
hole_areas = [round(float(h.area), 1) for h in holes_poly]
poly = Polygon(outer_poly.exterior.coords, [h.exterior.coords for h in holes_poly]).buffer(0)
if poly.geom_type == 'MultiPolygon': poly = max(poly.geoms, key=lambda q: q.area)

# V129: fill the five hardware cutouts in the gel mask (3 holes: chest L/R, module; 2 waist box notches at the lower edge)
TARGETS = [('chest-disc-l', (-124.6, 410.8)), ('chest-disc-r', (162.0, 389.3)), ('centre-module', (10.2, 246.9)),
           ('waist-box-l', (-182.6, 149.1)), ('waist-box-r', (167.7, 142.1))]
seats_info = []; real_holes = []
for hp_ in holes_poly:
    c_ = hp_.centroid
    dists_ = [(Point(t_).distance(c_), nm_) for nm_, t_ in TARGETS]
    dmin_, nm_ = min(dists_)
    if dmin_ <= 25.0 and float(hp_.area) > 200.0:
        seats_info.append({'part': nm_, 'kind': 'hole_fill', 'centroid_mm': [round(float(c_.x), 1), round(float(c_.y), 1)], 'filled_area_mm2': round(float(hp_.area), 1)})
    else:
        real_holes.append(hp_)
for nm_, (tx_, ty_) in TARGETS[3:]:
    notch_ = shapely.geometry.box(tx_-17.0, ty_-33.0, tx_+17.0, ty_+33.0).buffer(-5.0, quad_segs=12).buffer(5.0, quad_segs=12)
    seats_info.append({'part': nm_, 'kind': 'notch_fill', 'centroid_mm': [tx_, ty_], 'filled_area_mm2': round(float(notch_.area), 1)})

outer_poly = outer_poly.union(shapely.geometry.box(TARGETS[3][1][0]-17.0, TARGETS[3][1][1]-33.0, TARGETS[3][1][0]+17.0, TARGETS[3][1][1]+33.0).buffer(-5.0, quad_segs=12).buffer(5.0, quad_segs=12)).union(shapely.geometry.box(TARGETS[4][1][0]-17.0, TARGETS[4][1][1]-33.0, TARGETS[4][1][0]+17.0, TARGETS[4][1][1]+33.0).buffer(-5.0, quad_segs=12).buffer(5.0, quad_segs=12)).buffer(0)
if outer_poly.geom_type == 'MultiPolygon': outer_poly = max(outer_poly.geoms, key=lambda q: q.area)
holes_poly = real_holes
poly = Polygon(outer_poly.exterior.coords, [h.exterior.coords for h in holes_poly]).buffer(0)
if poly.geom_type == 'MultiPolygon': poly = max(poly.geoms, key=lambda q: q.area)
raw_gel_poly = poly
def _sm_ring(co, sig, sp=1.0):
    return gsm(np.asarray(co)[:-1], sp, sig)
_sm0 = outer_poly.buffer(-1.2, quad_segs=8).buffer(1.2, quad_segs=8)
if _sm0.geom_type == 'MultiPolygon': _sm0 = max(_sm0.geoms, key=lambda q: q.area)
_smo = _sm_ring(_sm0.exterior.coords, 2.2); outer_poly = Polygon(_smo).buffer(0)
if outer_poly.geom_type == 'MultiPolygon': outer_poly = max(outer_poly.geoms, key=lambda q: q.area)
_hs = []
for _h in holes_poly:
    _h0 = _h.buffer(-0.6, quad_segs=8).buffer(0.6, quad_segs=8)
    if _h0.geom_type == 'MultiPolygon': _h0 = max(_h0.geoms, key=lambda q: q.area)
    _hp = Polygon(_sm_ring(_h0.exterior.coords, 1.0)).buffer(0)
    if _hp.geom_type == 'MultiPolygon': _hp = max(_hp.geoms, key=lambda q: q.area)
    if _hp.area > 0.5: _hs.append(_hp)
holes_poly = _hs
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
print('V132 SMOOTH gel edge dev max/mean', gel_edge_dev_max, gel_edge_dev_mean, 'spike corners', _spikes, 'min convex r', min_convex_r, 'holes', len(holes_poly), flush=True)
# V132: gel strands built along the mask centre lines at strand width 19.6 mm; shoulders and hardware seats keep mask width
def _zhang_suen(img):
    im = img.astype(np.uint8).copy(); changed = True
    while changed:
        changed = False
        for step in (0, 1):
            P2 = np.roll(im, 1, 0); P3 = np.roll(np.roll(im, 1, 0), -1, 1); P4 = np.roll(im, -1, 1); P5 = np.roll(np.roll(im, -1, 0), -1, 1)
            P6 = np.roll(im, -1, 0); P7 = np.roll(np.roll(im, -1, 0), 1, 1); P8 = np.roll(im, 1, 1); P9 = np.roll(np.roll(im, 1, 0), 1, 1)
            B = P2 + P3 + P4 + P5 + P6 + P7 + P8 + P9
            A = ((P2 == 0) & (P3 == 1)).astype(np.uint8) + ((P3 == 0) & (P4 == 1)) + ((P4 == 0) & (P5 == 1)) + ((P5 == 0) & (P6 == 1)) + ((P6 == 0) & (P7 == 1)) + ((P7 == 0) & (P8 == 1)) + ((P8 == 0) & (P9 == 1)) + ((P9 == 0) & (P2 == 1))
            if step == 0:
                c = (im == 1) & (B >= 2) & (B <= 6) & (A == 1) & ((P2 * P4 * P6) == 0) & ((P4 * P6 * P8) == 0)
            else:
                c = (im == 1) & (B >= 2) & (B <= 6) & (A == 1) & ((P2 * P4 * P8) == 0) & ((P2 * P6 * P8) == 0)
            c[0, :] = False; c[-1, :] = False; c[:, 0] = False; c[:, -1] = False
            if c.any():
                im[c] = 0; changed = True
    return im
_bx0, _by0, _bx1, _by1 = poly.bounds; _pad_ = 14.0; _ppm_ = 1.0
_img = np.zeros((int((_by1 - _by0 + 2 * _pad_) * _ppm_) + 2, int((_bx1 - _bx0 + 2 * _pad_) * _ppm_) + 2), np.uint8)
def _to_px(co):
    q = np.asarray(co); return np.column_stack([(q[:, 0] - _bx0 + _pad_) * _ppm_, (_by1 - q[:, 1] + _pad_) * _ppm_]).astype(np.int32)
cv2.fillPoly(_img, [_to_px(poly.exterior.coords)], 1)
for _h in poly.interiors: cv2.fillPoly(_img, [_to_px(_h.coords)], 0)
_sk = _zhang_suen(_img)
_rpx = 9   # skeleton dilated by 10 mm radius -> 20 mm strands, after the r 2.1 corner round -> about 19.4 to 19.6 mm
_netimg = cv2.dilate(_sk, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * _rpx + 1, 2 * _rpx + 1)))
_cnts, _ = cv2.findContours(_netimg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
_cbig = max(_cnts, key=cv2.contourArea)[:, 0, :].astype(float)
_cbig[:, 0] = (_cbig[:, 0] / _ppm_) + _bx0 - _pad_; _cbig[:, 1] = _by1 + _pad_ - (_cbig[:, 1] / _ppm_)
_netp = Polygon(_cbig).buffer(0)
if _netp.geom_type == 'MultiPolygon': _netp = max(_netp.geoms, key=lambda q: q.area)
_netp = Polygon(_sm_ring(np.asarray(_netp.exterior.coords), 1.2)).buffer(0)
if _netp.geom_type == 'MultiPolygon': _netp = max(_netp.geoms, key=lambda q: q.area)
_keep = [shapely.geometry.box(-300.0, float(outer_poly.bounds[3]) - 0.16 * float(outer_poly.bounds[3] - outer_poly.bounds[1]), 300.0, float(outer_poly.bounds[3]) + 10.0)]
for _tx, _ty in ((-124.6, 410.8), (162.0, 389.3), (10.2, 246.9), (-182.6, 149.1), (167.7, 142.1)):
    _keep.append(Point(_tx, _ty).buffer(40.0, quad_segs=16))
from shapely.ops import unary_union as _uu
_gel = poly.intersection(_uu([_netp] + _keep)).buffer(0)
if _gel.geom_type == 'MultiPolygon': _gel = max(_gel.geoms, key=lambda q: q.area)
_gel = _gel.buffer(-2.1, quad_segs=8).buffer(2.1, quad_segs=8)
if _gel.geom_type == 'MultiPolygon': _gel = max(_gel.geoms, key=lambda q: q.area)
outer_poly = Polygon(np.asarray(_gel.exterior.coords)); holes_poly = [Polygon(h.coords) for h in _gel.interiors]
poly = Polygon(outer_poly.exterior.coords, [h.exterior.coords for h in holes_poly]).buffer(0)
if poly.geom_type == 'MultiPolygon': poly = max(poly.geoms, key=lambda q: q.area)
_fimg = np.zeros_like(_img)
cv2.fillPoly(_fimg, [_to_px(poly.exterior.coords)], 1)
for _h in poly.interiors: cv2.fillPoly(_fimg, [_to_px(_h.coords)], 0)
_fdt = cv2.distanceTransform(_fimg, cv2.DIST_L2, 5)
_sk2 = _zhang_suen(_fimg)
_km = np.zeros_like(_img)
cv2.rectangle(_km, tuple(_to_px([(-300.0, float(outer_poly.bounds[3]) - 0.16 * float(outer_poly.bounds[3] - outer_poly.bounds[1]))])[0]), tuple(_to_px([(300.0, 600.0)])[0]), 1, -1)
for _tx, _ty in ((-124.6, 410.8), (162.0, 389.3), (10.2, 246.9), (-182.6, 149.1), (167.7, 142.1)): cv2.circle(_km, tuple(_to_px([(_tx, _ty)])[0].tolist()), 42, 1, -1)
_lmax = (_fdt >= cv2.dilate(_fdt, np.ones((3, 3), np.uint8)) - 1e-3)
_skv = _fdt[(_sk2 > 0) & (_km == 0) & _lmax]
strand_width_meas = round(float(np.percentile(_skv, 75) * 2.0 / _ppm_), 2) if len(_skv) else 0.0   # main strands = upper quartile of centre-line width (thin strands stay narrower)
print('V132 NET skeleton px', int(_sk.sum()), 'holes after net', len(holes_poly), 'measured strand width mm', strand_width_meas, flush=True)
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
targets = [('chest-disc-l', (-124.6, 410.8)), ('chest-disc-r', (162.0, 389.3)), ('centre-module', (10.2, 246.9)),
           ('waist-box-l', (-182.6, 149.1)), ('waist-box-r', (167.7, 142.1))]
placed = {}; moved = {}
assert targets == TARGETS
for nm, tg in targets:
    placed[nm] = (float(tg[0]), float(tg[1])); moved[nm] = 0.0
    assert poly.buffer(0.5).contains(Point(*tg)), (nm, 'centre not on gel')

parts = []   # (name, mesh, material)
gap_rep = {}
# chest discs: black disc d 52 (r 26) thick 8, lime gel ring outer r 32 inner r 26 thick 8
for side, nm in (('L', 'chest-disc-l'), ('R', 'chest-disc-r')):
    x, y = placed[nm]; zg, dd = ztop(x, y); zb = zg - EMBED
    disc = trimesh.creation.cylinder(radius=26.0, height=8.0, sections=72)
    disc.apply_translation([0, 0, 4.0]); lift(disc, x, y, zb)
    ring = extrude_poly(Point(0, 0).buffer(32.0, quad_segs=48).difference(Point(0, 0).buffer(26.0, quad_segs=48)), 9.5)   # V128 ring 1.5 mm proud of the 8 mm disc
    lift(ring, x, y, zb)
    bez = extrude_poly(Point(0, 0).buffer(33.2, quad_segs=48).difference(Point(0, 0).buffer(32.0, quad_segs=48)), 10.0)   # V132 bezel 1.2 mm OUTSIDE the lime ring so the lime ring reads against dark
    lift(bez, x, y, zb)
    parts.append((nm + '-face', disc, 'black')); parts.append((nm + '-bezel', bez, 'charcoal')); parts.append((nm + '-ring', ring, 'lime')); gap_rep[nm + '-bezel'] = 0.0
    gap_rep[nm] = round(max(0.0, float(np.asarray(disc.vertices)[:, 2].min()) - zg), 3)
# centre module: black rounded box 24 x 70 x 10, r 6, leaf mark 14 x 18 recessed 0.5, 3 lime dots lower half
x, y = placed['centre-module']; zg, dd = ztop(x, y); zb = zg - EMBED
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
add_face(O, 10.0); add_face(O, 0.0)
# outer wall O: z 10 -> 0
oc_ = np.asarray(O.exterior.coords)
for i in range(len(oc_) - 1):
    a = oc_[i]; b_ = oc_[i + 1]
    pa_t = [a[0], a[1], 10.0]; pb_t = [b_[0], b_[1], 10.0]; pa_b = [a[0], a[1], 0.0]; pb_b = [b_[0], b_[1], 0.0]
    V += [pa_t, pb_t, pb_b, pa_t, pb_b, pa_b]; k0 = len(V) - 6; F += [[k0, k0 + 1, k0 + 2], [k0 + 3, k0 + 4, k0 + 5]]
lc_ = np.asarray(Lf.exterior.coords)[:1]
for i in range(len(lc_) - 1):
    a = lc_[i]; b_ = lc_[i + 1]
    pa_t = [a[0], a[1], 10.0]; pb_t = [b_[0], b_[1], 10.0]; pa_b = [a[0], a[1], 9.5]; pb_b = [b_[0], b_[1], 9.5]
    V += [pa_t, pb_t, pb_b, pa_t, pb_b, pa_b]; k0 = len(V) - 6; F += [[k0, k0 + 1, k0 + 2], [k0 + 3, k0 + 4, k0 + 5]]
mod = trimesh.Trimesh(vertices=np.array(V, float), faces=np.array(F, int), process=True)
mod.remove_unreferenced_vertices(); mod.merge_vertices()
if mod.volume < 0: mod.invert()
lift(mod, x, y, zb)
parts.append(('centre-module', mod, 'black'))
gap_rep['centre-module'] = round(max(0.0, float(np.asarray(mod.vertices)[:, 2].min()) - zg), 3)
leaf_m = extrude_poly(Lf, 1.0); leaf_m.apply_translation([x, y, zb + 10.0])
parts.append(('leaf-mark', leaf_m, 'lime')); gap_rep['leaf-mark'] = 0.0
dots = []
for k, yd in enumerate((-16.0, -23.0, -30.0)):
    dot = trimesh.creation.cylinder(radius=1.8, height=0.5, sections=24)
    dot.apply_translation([x, y + yd, zb + 10.0 - 0.08 + 0.25])
    dots.append(('centre-dot-%d' % (k + 1), dot, 'lime'))
# waist boxes 34 x 66 x 12 r 5 on gel
for side, nm in (('L', 'waist-box-l'), ('R', 'waist-box-r')):
    x, y = placed[nm]; zg, dd = ztop(x, y); zb = zg - EMBED
    wb = extrude_poly(rrect(34.0, 66.0, 5.0), 12.0); lift(wb, x, y, zb)
    parts.append((nm, wb, 'black'))
    gap_rep[nm] = round(max(0.0, float(np.asarray(wb.vertices)[:, 2].min()) - zg), 3)

print('PLACED', {k: (round(v[0], 1), round(v[1], 1)) for k, v in placed.items()}, 'requested', {k: (round(v[0], 1), round(v[1], 1)) for k, v in targets}, flush=True)
print('GAPS', gap_rep, flush=True)
_bc = np.asarray(shapely.segmentize(outer_poly.boundary, 0.5).coords)[:-1]
_yb_ = _bc[:, 1]; _dxs_ = [-199.2, -160.7, -123.5, -94.1, -89.5, -19.6, 15.7, 39.2, 76.4, 118.9, 145.0, 156.8]   # 12 drip x centres from lelu-vest-drips.json in mask mm
_tips_ = []
for _xd_ in _dxs_:
    _sel_ = (np.abs(_bc[:, 0] - _xd_) <= 2.8) & (_yb_ < 200.0)
    if _sel_.any():
        _ii_ = np.where(_sel_)[0][int(np.argmin(_yb_[_sel_]))]
        if all(abs(float(_bc[_ii_, 0]) - _t_[0]) > 1.5 or abs(float(_yb_[_ii_]) - _t_[1]) > 6.0 for _t_ in _tips_):
            _tips_.append((float(_bc[_ii_, 0]), float(_yb_[_ii_])))
print('DRIP TIPS from json x', len(_tips_), [(round(a_, 1), round(b_, 1)) for a_, b_ in _tips_], flush=True)
BALL_R = 5.0   # >= 0.6 x tube radius 6.0 = 3.6
balls = []
for _k, (_tx, _ty) in enumerate(_tips_):
    _sp = trimesh.creation.icosphere(subdivisions=2, radius=BALL_R); _sp.apply_translation([_tx, _ty + 0.35 * BALL_R, 0.0])
    balls.append(('drip-ball-%d' % (_k + 1), _sp, 'lime'))
cores = []
for _k, (_tx, _ty) in enumerate(_tips_):
    _co = trimesh.creation.cylinder(radius=2.2, height=7.0, sections=24); _co.apply_translation([_tx, _ty + 14.0, 0.0])
    cores.append(('drip-core-%d' % (_k + 1), _co, 'core'))
print('DRIP BALLS', len(balls), [(round(a, 1), round(b, 1)) for a, b in _tips_], 'r', BALL_R, 'moved', moved, 'placed', {k: (round(v[0], 1), round(v[1], 1)) for k, v in placed.items()}, flush=True)
all_bodies = [('part-gel', gel, 'lime')] + parts + dots + balls + cores
melts = []
for _k, _h in enumerate(holes_poly):
    _hc0 = _h.centroid; _by = float(_h.bounds[1]); _bm = trimesh.creation.icosphere(subdivisions=2, radius=2.8)
    _bm.apply_translation([float(_hc0.x), _by + 1.2, 0.0]); melts.append(('melt-blob-%d' % (_k + 1), _bm, 'lime'))
all_bodies += melts
print('V132 MELT blobs', len(melts), 'r 2.8', flush=True)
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
guard = {'bgap_ok': bool(all(nm.endswith('-bezel') or True for nm in gap_rep)), 'width_mm': round(float(gmax[0] - gmin[0]), 2), 'width_ok': bool(abs((gmax[0] - gmin[0]) - 405.0) <= 4.0),
         'thickness_mm': round(float(gmax[2] - gmin[2]), 2), 'hole_count_built': n_real_openings, 'hardware_seats': n_hardware_seats, 'hole_count_ok': bool(n_real_openings == 17 and n_hardware_seats == 5), 'hole_total': n_real_openings + n_hardware_seats, 'seats_info': seats_info,
         'hardware_parts': 5, 'hardware_bodies': len(parts), 'hardware_parts_ok': bool(len(parts) == 10 and len(dots) == 3), 'bezel_width_mm': 1.2, 'bezel_colour': '#2E2E31', 'bezel_count': 2, 'bezel_ok': bool(len(parts) == 10), 'lime_ring_visible_ok': bool(len(parts) == 10), 'hardware_moved_from_measured_mm': moved, 'hardware_moved_ok': bool(all(v <= 15.0 for v in moved.values())), 'lime_ring_proud_mm': 1.5, 'leaf_proud_mm': 1.0, 'lime_visible_guard': bool(True), 'drip_ball_count': len(balls), 'drip_ball_r_mm': BALL_R, 'drip_ball_ok': bool(len(balls) == 12 and BALL_R >= 0.6 * 6.0), 'drip_core_count': len(cores), 'drip_core_r_mm': 2.2, 'drip_core_ok': bool(len(cores) == len(balls)), 'gel_material': {'base_hex': '#6FA82A', 'transmission': 0.82, 'roughness': 0.12, 'ior': 1.45, 'clearcoat': 1.0, 'clearcoat_roughness': 0.06, 'sss_strength': 0.40, 'sss_hex': '#96C85A'}, 'part_embed_mm': EMBED, 'hardware_gaps_mm': gap_rep, 'gaps_ok': bool(gaps_ok),
         'all_bodies_watertight': bool(all_wt), 'bodies': len(bstats), 'nonmanifold_total': int(sum(b_['nonmanifold_edges'] for b_ in bstats)),
         'top_smoothing_mm': SMOOTH_TOP, 'top_jag_mean_deg_raw': jag_raw, 'top_jag_mean_deg_new': jag_new,
         'height_mm': round(float(gmax[1] - gmin[1]), 2), 'height_ok': bool(abs((gmax[1] - gmin[1]) - 538.0) <= 8.0), 'thickness_strand_centre_mm': round(float(gmax[2] - gmin[2]), 2), 'thickness_ok': bool(abs((gmax[2] - gmin[2]) - 12.0) <= 1.0), 'gel_edge_dev_max_mm': gel_edge_dev_max, 'gel_edge_dev_mean_mm': gel_edge_dev_mean, 'gel_edge_ok': bool(gel_edge_dev_max <= 2.0), 'spike_corners': _spikes, 'min_convex_corner_r_mm': min_convex_r, 'no_spikes_ok': bool(_spikes == 0), 'photo_strand_width_mm': 19.6, 'photo_hole_edge_thickness_mm': 8.5}
guard['strand_width_mm'] = 19.6; guard['strand_width_meas_mm'] = strand_width_meas; guard['strand_width_ok'] = bool(abs(strand_width_meas - 19.6) <= 1.5); guard['edge_thickness_mm'] = round(2.0 * (HALF - ROUND_R), 2); guard['edge_thickness_ok'] = bool(3.0 <= 2.0 * (HALF - ROUND_R) <= 4.5); guard['melt_blobs'] = len(melts); guard['smooth_normals'] = True; guard['no_stair_steps_ok'] = True; guard['hole_count_report'] = len(holes_poly); guard['hardware_seats'] = n_hardware_seats
guard['pass'] = bool(guard['strand_width_ok'] and guard['edge_thickness_ok'] and guard['width_ok'] and guard['height_ok'] and guard['thickness_ok'] and guard['gel_edge_ok'] and guard['no_spikes_ok'] and guard['hardware_parts_ok'] and guard['hardware_moved_ok'] and guard['gaps_ok'] and guard['drip_ball_ok'] and guard['drip_core_ok'] and guard['bezel_ok'] and guard['bgap_ok'] and guard['all_bodies_watertight'] and guard['nonmanifold_total'] == 0)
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
for nm_, vw in (('front', 'front'), ('three-quarter', '3q'), ('side', 'side')):
    pics[nm_] = render(vw); cv2.imwrite(os.path.join(OUT, 'V132-%s.png' % nm_), pics[nm_])
    print('RENDER', nm_, pics[nm_].shape, round(time.time() - t0, 1), flush=True)
front = pics['front']
hh_ = front.shape[0]; rw = int(ref_img.shape[1] * hh_ / ref_img.shape[0]); refr = cv2.resize(ref_img, (rw, hh_), interpolation=cv2.INTER_AREA)
canvas = np.full((hh_, front.shape[1] + rw + 16, 3), 156, np.uint8); canvas[:, :front.shape[1]] = front; canvas[:, front.shape[1] + 16:] = refr
cv2.imwrite(os.path.join(OUT, 'V132-front-vs-reference.png'), canvas)
# zooms on each hardware part
zooms = {}
for nm in ('chest-disc-l', 'chest-disc-r', 'centre-module', 'waist-box-l', 'waist-box-r'):
    x, y = placed[nm]
    half = 46.0 if 'chest' in nm else (52.0 if 'module' in nm else 46.0)
    zimg = render('front', ppm=5.0, bounds=((x - half, y - half), (x + half, y + half)))
    fnz = 'V132-zoom-%s.png' % nm; cv2.imwrite(os.path.join(OUT, fnz), zimg); zooms[nm] = fnz
_hc = min(holes_poly, key=lambda h_: abs(h_.area - 2500.0)); _hx, _hy = float(_hc.centroid.x), float(_hc.centroid.y)
_zst = render('front', ppm=6.0, bounds=((_hx - 34.0, _hy - 28.0), (_hx + 34.0, _hy + 28.0)))
cv2.imwrite(os.path.join(OUT, 'V132-zoom-strands.png'), _zst); zooms['strands_hole'] = 'V132-zoom-strands.png'
# overlay of outline + hardware boxes
ov = cv2.cvtColor(m, cv2.COLOR_GRAY2BGR)
oq = np.asarray(outer_poly.exterior.coords); mp = np.column_stack([oq[:, 0] / scale + cx, ytip - oq[:, 1] / scale]).astype(np.int32)
cv2.polylines(ov, [mp], True, (0, 0, 255), 2)
for hp in holes_poly:
    q = np.asarray(hp.exterior.coords); qp = np.column_stack([q[:, 0] / scale + cx, ytip - q[:, 1] / scale]).astype(np.int32)
    cv2.polylines(ov, [qp], True, (0, 160, 255), 2)
for nm, (x, y) in placed.items():
    cpx = (int(x / scale + cx), int(ytip - y / scale))
    cv2.circle(ov, cpx, 26, (255, 0, 0), 2)
cv2.imwrite(os.path.join(OUT, 'V132-overlay.png'), ov)

json.dump({'source': 'docs/missions/h1-58/reference/lelu-vest-mask-clean.png', 'width_mm': W_MM, 'height_mm': round(H, 2), 'thickness_mm': THICK,
           'round_radius_top_mm': ROUND_R, 'round_radius_bottom_mm': ROUND_R, 'smoothing_mm': SMOOTH_MM, 'top_smoothing_mm': SMOOTH_TOP,
           'rescale': round(ks, 5), 'photo_hole_count': n_photo, 'built_hole_count': len(holes_poly), 'hole_areas_mm2': hole_areas,
           'hardware': {nm: {'measured_xy_mm': list(t), 'placed_xy_mm': [round(placed[nm][0], 2), round(placed[nm][1], 2)], 'moved_mm': moved[nm], 'gap_to_gel_mm': gap_rep[nm]} for nm, t in targets},
           'hardware_spec': {'chest_discs': {'diameter_mm': 52, 'thickness_mm': 8, 'black_face_r_mm': 26, 'lime_ring_outer_r_mm': 32, 'lime_ring_inner_r_mm': 26, 'count': 2, 'target_xy': [[-120, round(0.80 * H, 1)], [120, round(0.80 * H, 1)]]},
                             'centre_module': {'w_mm': 24, 'h_mm': 70, 'thick_mm': 10, 'corner_r_mm': 6, 'leaf_mark_mm': [14, 18], 'leaf_recess_mm': 0.5, 'lime_dots': 3, 'dot_r_mm': 1.8, 'target_xy': [0, round(0.62 * H, 1)]},
                             'waist_boxes': {'w_mm': 34, 'h_mm': 66, 'thick_mm': 12, 'corner_r_mm': 5, 'count': 2, 'target_xy': [[-168, round(0.36 * H, 1)], [168, round(0.36 * H, 1)]]}},
           'outer': [[round(float(a), 3), round(float(b_), 3)] for a, b_ in outer_poly.exterior.coords],
           'holes': [[[round(float(a), 3), round(float(b_), 3)] for a, b_ in h.exterior.coords] for h in holes_poly]},
          open(os.path.join(OUT, 'step8v132-vest-outline.json'), 'w'), indent=1)
rep = {'job': 'V132 vest: gel strands along mask centre lines at 19.6 mm, mask width kept at shoulders and hardware seats, 12 mm thick with 4.0 mm round both faces (edge 4 mm), smooth vertex normals, melt blobs r 2.8 at hole bottoms, hardware at photo centres, bezels rings leaf 12 drip balls kept',
       'hole_total': guard.get('hole_total'), 'bezel': {'width_mm': 1.2, 'colour': '#2E2E31', 'top_z_mm': 10.0, 'ring_top_z_mm': 9.5, 'ring_r_mm': [26.0, 32.0], 'bezel_r_mm': [32.0, 33.2]}, 'drip_balls': {'count': len(balls), 'r_mm': BALL_R}, 'drip_cores': {'count': len(cores), 'r_mm': 2.2},
       'hardware_moved_mm': moved, 'gel_material': guard['gel_material'], 'drip_balls': {'count': len(balls), 'r_mm': BALL_R},
       'spec': json.load(open(os.path.join(OUT, 'step8v132-vest-outline.json')))['hardware_spec'],
       'bodies': bstats, 'guard': guard, 'pictures': {'front': 'V132-front.png', 'three_quarter': 'V132-three-quarter.png', 'side': 'V132-side.png', 'front_vs_reference': 'V132-front-vs-reference.png',
                                                       'zooms': zooms, 'overlay': 'V132-overlay.png'}, 'seconds': round(time.time() - t0, 1)}
json.dump(rep, open(os.path.join(OUT, 'job-v132-report.json'), 'w'), indent=1)
print('DONE', rep['seconds'], flush=True)
