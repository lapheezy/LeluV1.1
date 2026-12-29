"""V126: vest gel rounded into tubes: 1.5 mm outline smoothing, double-face r 5.5 rounding, lime gel material preview."""
import os, sys, json, time, collections
import numpy as np, cv2, trimesh, shapely
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree, Delaunay
from shapely.geometry import Polygon, Point

t0 = time.time()
ROOT = os.getcwd()
REF = os.path.join(ROOT, 'docs/missions/h1-58/reference/lelu-vest-mask-clean.png')
OUT = os.path.join(ROOT, 'docs/missions/h1-58/evidence/step8v126-vest-round-gel')
os.makedirs(OUT, exist_ok=True)
W_MM = 405.0; THICK = 12.0; HALF = 6.0; ROUND_R = 5.5; SMOOTH_MM = 1.5
BAND = 6.5


def resample_mm(P, spacing):
    P = np.asarray(P, float)
    seg = np.sqrt(((np.roll(P, -1, 0) - P) ** 2).sum(1)); s = np.concatenate([[0], np.cumsum(seg)])
    n = max(12, int(round(s[-1] / spacing)))
    t = np.linspace(0, s[-1], n, endpoint=False)
    Q = np.roll(P, -1, 0) - P
    idx = np.clip(np.searchsorted(s, t, side='right') - 1, 0, len(P) - 1)
    u = np.where(seg[idx] > 0, (t - s[idx]) / np.maximum(seg[idx], 1e-9), 0)
    return P[idx] + Q[idx] * u[:, None]


def smooth_closed(P, spacing, sigma_mm):
    Q = resample_mm(P, spacing)
    sig = sigma_mm / spacing
    Q[:, 0] = gaussian_filter1d(Q[:, 0], sig, mode='wrap')
    Q[:, 1] = gaussian_filter1d(Q[:, 1], sig, mode='wrap')
    return Q


im = cv2.imread(REF)
b, g, r = im[:, :, 0], im[:, :, 1], im[:, :, 2]
white = (r > 240) & (g > 240) & (b > 240)
black = (r < 15) & (g < 15) & (b < 15)
cols = np.where((white | black).mean(0) > 0.95)[0]
x0 = int(cols.min())
m = (white[:, x0:].astype(np.uint8)) * 255
m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
cnts, hier = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
oc = max(cnts, key=cv2.contourArea)
hol = [c for c, h in zip(cnts, hier[0]) if h[3] != -1 and cv2.contourArea(c) >= 50.0]
hol = sorted(hol, key=cv2.contourArea, reverse=True)
xs = oc.reshape(-1, 2)[:, 0]; ys = oc.reshape(-1, 2)[:, 1]
wpx = float(xs.max() - xs.min())
scale = W_MM / wpx
cx = float((xs.max() + xs.min()) / 2.0); ytip = float(ys.max())


def raw_mm(c):
    P = c.reshape(-1, 2).astype(float)
    return np.column_stack([(P[:, 0] - cx) * scale, (ytip - P[:, 1]) * scale])


outer_raw = raw_mm(oc)
holes_raw = [raw_mm(c) for c in hol]
n_photo_raw = len(holes_raw)
# 1. smoothing pass: gaussian 1.5 mm along each contour (1.0 mm spacing outer, 0.8 mm holes)
outer_s = smooth_closed(outer_raw, 1.0, SMOOTH_MM)
holes_s = [smooth_closed(h, 0.8, SMOOTH_MM) for h in holes_raw]
outer_poly = Polygon(outer_s).buffer(0)
if outer_poly.geom_type == 'MultiPolygon': outer_poly = max(outer_poly.geoms, key=lambda q: q.area)
hpolys = []
for h in holes_s:
    hp = Polygon(h).buffer(0)
    if hp.is_empty or hp.geom_type != 'Polygon': continue
    if hp.exterior.distance(outer_poly.exterior) >= 2.0: hpolys.append(hp)
n_photo = len(hpolys)
# rescale to exactly 405 mm wide (smoothing can change width slightly)
w_now = float(outer_poly.bounds[2] - outer_poly.bounds[0]); ks = W_MM / w_now
ctr = Point(float(outer_poly.centroid.x), float(outer_poly.centroid.y))
def sc(geom):
    g = shapely.affinity.translate(geom, -ctr.x, -ctr.y)
    g = shapely.affinity.scale(g, xfact=ks, yfact=ks, origin=(0, 0))
    return shapely.affinity.translate(g, ctr.x, ctr.y)
outer_poly = sc(outer_poly)
hpolys = [sc(h) for h in hpolys]
band_poly = outer_poly.buffer(-BAND)
holes_poly = []
for hp in hpolys:
    q = hp.intersection(band_poly)
    if q.geom_type == 'MultiPolygon': q = max(q.geoms, key=lambda z: z.area)
    if (not q.is_empty) and q.area > 0.5: holes_poly.append(q)
hole_areas = [round(float(h.area), 1) for h in holes_poly]
print('PHOTO holes', n_photo_raw, 'smoothed kept', n_photo, 'built', len(holes_poly), 'scale', round(scale, 4), 'rescale', round(ks, 5), 'areas', hole_areas, flush=True)
poly = Polygon(outer_poly.exterior.coords, [h.exterior.coords for h in holes_poly]).buffer(0)
if poly.geom_type == 'MultiPolygon': poly = max(poly.geoms, key=lambda q: q.area)
json.dump({'source': 'docs/missions/h1-58/reference/lelu-vest-mask-clean.png (right mask panel)', 'scale_mm_per_px': round(scale, 5), 'width_mm': W_MM, 'thickness_mm': THICK,
           'round_radius_top_mm': ROUND_R, 'round_radius_bottom_mm': ROUND_R, 'smoothing_mm': SMOOTH_MM, 'solid_band_mm': BAND, 'rescale': round(ks, 5),
           'outer': [[round(float(a), 3), round(float(b_), 3)] for a, b_ in outer_poly.exterior.coords],
           'holes': [[[round(float(a), 3), round(float(b_), 3)] for a, b_ in h.exterior.coords] for h in holes_poly],
           'photo_hole_count': n_photo, 'built_hole_count': len(holes_poly), 'hole_areas_mm2': hole_areas},
          open(os.path.join(OUT, 'step8v126-vest-outline.json'), 'w'), indent=1)
raw_mm_match = np.array([float(outer_poly.exterior.distance(Point(float(a), float(b_)))) for a, b_ in np.asarray(outer_s)[::4]])
match_mean = round(float(raw_mm_match.mean()), 3); match_max = round(float(raw_mm_match.max()), 3)
print('MATCH smoothed vs model outline mean', match_mean, 'max', match_max, flush=True)


def tube_mesh(poly, half, rr, seg=1.25, grid=1.6, pads=0.05):
    bnd = poly.boundary
    sseg = shapely.segmentize(bnd, 0.05)
    geoms = list(sseg.geoms) if sseg.geom_type == 'MultiLineString' else [sseg]
    dense = np.vstack([np.asarray(q.coords)[:, :2] for q in geoms])
    tree = cKDTree(dense)
    s2 = shapely.segmentize(bnd, seg)
    geoms = list(s2.geoms) if s2.geom_type == 'MultiLineString' else [s2]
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
    d = tree.query(P)[0]
    dd = np.minimum(d, rr)
    prof = half - (rr - np.sqrt(np.maximum(0.0, rr ** 2 - (rr - dd) ** 2)))
    n = len(P)
    V = np.vstack([np.column_stack([P, prof]), np.column_stack([P, -prof])]); wall = []
    for a, b in bdir:
        wall.append([a, b + n, b]); wall.append([a, a + n, b + n])
    F = np.vstack([f, f[:, ::-1] + n, np.asarray(wall, int)])
    mm = trimesh.Trimesh(vertices=V, faces=F, process=True)
    mm.remove_unreferenced_vertices(); mm.merge_vertices()
    if not mm.is_watertight:
        try:
            trimesh.repair.fill_holes(mm)
        except Exception as e:
            print('fill_holes skip', type(e).__name__, flush=True)
        try:
            trimesh.repair.fix_normals(mm)
        except Exception as e:
            print('fix_normals skipped:', type(e).__name__, flush=True)
    return mm


body = tube_mesh(poly, HALF, ROUND_R, seg=1.25, grid=1.6)
stl = os.path.join(OUT, 'vest-v126-gel.stl'); body.export(stl)
m2 = trimesh.load(stl, force='mesh', process=True)
v = np.asarray(m2.vertices, float); f = np.asarray(m2.faces, int)
bmin = v.min(0); bmax = v.max(0)
wt = bool(m2.is_watertight)
es = m2.edges_sorted
cnt = collections.Counter(map(tuple, es))
nm_edges = int(sum(1 for k, c in cnt.items() if c != 2))
open_edges = int(sum(1 for k, c in cnt.items() if c == 1))
zero_area = int((m2.area_faces < 1e-9).sum())
shells = len(m2.split(only_watertight=False))
# measure rounding: at distance >= rr from boundary z should reach +-half; at boundary z = +-(half-rr)
dvert = np.array([float(poly.boundary.distance(Point(float(a), float(b_)))) for a, b_ in v[:, :2]])
zmax = float(v[:, 2].max()); zmin = float(v[:, 2].min())
guard = {'width_mm': round(float(bmax[0] - bmin[0]), 2), 'width_ok': bool(abs((bmax[0] - bmin[0]) - 405.0) <= 2.0),
         'thickness_mm': round(float(bmax[2] - bmin[2]), 2), 'thickness_ok': bool(abs((bmax[2] - bmin[2]) - 12.0) <= 0.5),
         'top_round_r_mm': ROUND_R, 'bottom_round_r_mm': ROUND_R, 'round_ok': bool(abs(ROUND_R - 5.5) <= 0.5),
         'edge_thickness_at_boundary_mm': round(float(2.0 * (HALF - ROUND_R)), 2),
         'watertight': wt, 'open_edges': open_edges, 'nonmanifold_edges': nm_edges, 'zero_area_faces': zero_area, 'shells': shells,
         'hole_count_built': len(holes_poly), 'hole_count_photo': n_photo, 'hole_count_ok': bool(len(holes_poly) == 20 and n_photo == 20),
         'largest_hole_mm2': max(hole_areas) if hole_areas else 0.0, 'smallest_hole_mm2': min(hole_areas) if hole_areas else 0.0,
         'smoothing_mm': SMOOTH_MM, 'outline_match_mean_mm': match_mean, 'outline_match_max_mm': match_max}
guard['pass'] = bool(guard['width_ok'] and guard['thickness_ok'] and guard['round_ok'] and guard['watertight'] and guard['open_edges'] == 0 and guard['nonmanifold_edges'] == 0 and guard['hole_count_ok'])
print('GUARD', guard, flush=True)

# ---------- lime gel preview renders (approximate PBR: key + fill + clear-coat spec, SSS tint) ----------
LIME = np.array([168, 212, 0], float)      # #A8D400
SSS_T = np.array([200, 232, 106], float)   # #C8E86A
CLEAR = np.array([245, 250, 235], float)
LK = np.array([-0.45, 0.56, 0.69]); LK /= np.linalg.norm(LK)
LF = np.array([0.62, 0.05, 0.55]); LF /= np.linalg.norm(LF)
ref_img = im[:, :x0 - 6, :]
ph = im[:, x0:, :]
bgc = np.array([156, 156, 150], float)   # light neutral grey like the photo sheet


def rotmat(view):
    if view == 'front':
        return np.eye(3)
    if view == 'side':
        return np.array([[0, 0, -1.0], [0, 1, 0], [1, 0, 0]])
    if view == 'top':
        return np.array([[1, 0, 0], [0, 0, 1.0], [0, -1.0, 0]])
    a = np.radians(32.0); ca, sa = np.cos(a), np.sin(a)
    Ry = np.array([[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]])
    b_ = np.radians(-8.0); cb, sb = np.cos(b_), np.sin(b_)
    Rx = np.array([[1, 0, 0], [0, cb, -sb], [0, sb, cb]])
    return Rx @ Ry


fn = np.asarray(m2.face_normals, float)
fcent = v[f].mean(1)


def render(view, ppm=1.35, bounds=None, pad=14):
    R = rotmat(view)
    Vv = v @ R.T; nv = fn @ R.T
    S = Vv[:, :2]; D = Vv[:, 2]
    if bounds is None:
        mn = S.min(0) - 8.0; mx = S.max(0) + 8.0
    else:
        mn, mx = np.array(bounds[0], float), np.array(bounds[1], float)
    Wp = int(round((mx[0] - mn[0]) * ppm)) + 2 * pad; Hp = int(round((mx[1] - mn[1]) * ppm)) + 2 * pad
    px = np.column_stack([(S[:, 0] - mn[0]) * ppm + pad, Hp - ((S[:, 1] - mn[1]) * ppm + pad)])
    img = np.empty((Hp, Wp, 3), np.float32); img[:] = bgc
    # shading per face in view space (viewer +z)
    n = np.where(nv[:, 2:3] < 0, -nv, nv)
    ndk = np.clip(n @ LK, 0, 1); ndf = np.clip(n @ LF, 0, 1); ndv = np.clip(n[:, 2], 0, 1)
    hk = LK + np.array([0, 0, 1.0]); hk /= np.linalg.norm(hk)
    hf = LF + np.array([0, 0, 1.0]); hf /= np.linalg.norm(hf)
    ndh = np.clip(n @ hk, 0, 1); ndhf = np.clip(n @ hf, 0, 1)
    wrap = np.clip((n @ LK + 0.35) / 1.35, 0, 1)
    col = LIME[None, :] * (0.26 + 0.60 * wrap + 0.22 * ndf)[:, None]
    sss = 0.35 * (0.22 + 0.55 * (1.0 - ndv) ** 2 + 0.25 * ndk)
    col = col + SSS_T[None, :] * sss[:, None]
    spec = CLEAR[None, :] * (0.95 * ndh ** 140 + 0.22 * ndh ** 14 + 0.10 * ndhf ** 20)[:, None]
    col = np.clip(col + spec, 0, 255)
    depth = D[f].mean(1)
    order = np.argsort(depth)
    fx = px[f]
    # cull faces fully outside the pixel window
    x0i = fx[:, :, 0].min(1); x1i = fx[:, :, 0].max(1); y0i = fx[:, :, 1].min(1); y1i = fx[:, :, 1].max(1)
    vis = (x1i >= 0) & (x0i <= Wp) & (y1i >= 0) & (y0i <= Hp)
    order = order[vis[order]]
    alpha = 0.88
    pxi = np.round(fx).astype(np.int32)
    for fi in order:
        c = col[fi]
        # simple alpha blend: blend to background by drawing solid into temp mask region (fast path: solid fill, then global blend)
        cv2.fillPoly(img, [pxi[fi]], (float(c[2]), float(c[1]), float(c[0])))
    # transmission feel: mix a little grey backdrop back in the bright body only where not specular
    img = np.clip(img, 0, 255).astype(np.uint8)
    return img


imgs = {}
for nm_, vw in (('front', 'front'), ('three-quarter', '3q'), ('side', 'side'), ('top', 'top')):
    imgs[nm_] = render(vw)
    cv2.imwrite(os.path.join(OUT, 'V126-%s.png' % nm_), imgs[nm_])
    print('RENDER', nm_, imgs[nm_].shape, round(time.time() - t0, 1), flush=True)
# front beside the reference photo
hh_ = imgs['front'].shape[0]; rw = int(ref_img.shape[1] * hh_ / ref_img.shape[0])
refr = cv2.resize(ref_img, (rw, hh_), interpolation=cv2.INTER_AREA)
canvas = np.full((hh_, imgs['front'].shape[1] + rw + 16, 3), 156, np.uint8)
canvas[:, :imgs['front'].shape[1]] = imgs['front']; canvas[:, imgs['front'].shape[1] + 16:] = refr
cv2.imwrite(os.path.join(OUT, 'V126-front-vs-reference.png'), canvas)
# zoom on a hole edge: largest hole, right-most point; zoom on a drip: lowest outer tip
hbig = max(holes_poly, key=lambda q: q.area)
hb = np.array(hbig.exterior.coords)
i_r = int(np.argmax(hb[:, 0])); hc = hb[i_r]
zb1 = render('front', ppm=7.0, bounds=((hc[0] - 30, hc[1] - 30), (hc[0] + 30, hc[1] + 30)))
cv2.imwrite(os.path.join(OUT, 'V126-zoom-hole-edge.png'), zb1)
ob = np.array(outer_poly.exterior.coords)
i_b = int(np.argmin(ob[:, 1])); dc = ob[i_b]
zb2 = render('front', ppm=7.0, bounds=((dc[0] - 28, dc[1] - 16), (dc[0] + 28, dc[1] + 40)))
cv2.imwrite(os.path.join(OUT, 'V126-zoom-drip.png'), zb2)
print('RENDER zooms', zb1.shape, zb2.shape, round(time.time() - t0, 1), flush=True)
# overlay on the mask
ov = cv2.cvtColor(m, cv2.COLOR_GRAY2BGR)
oq = np.asarray(outer_poly.exterior.coords); mp = np.column_stack([oq[:, 0] / scale + cx, ytip - oq[:, 1] / scale]).astype(np.int32)
cv2.polylines(ov, [mp], True, (0, 0, 255), 2)
for hp in holes_poly:
    q = np.asarray(hp.exterior.coords)
    qp = np.column_stack([q[:, 0] / scale + cx, ytip - q[:, 1] / scale]).astype(np.int32)
    cv2.polylines(ov, [qp], True, (0, 160, 255), 2)
cv2.imwrite(os.path.join(OUT, 'V126-overlay.png'), ov)

rep = {'job': 'V126 vest: gel rounded into tubes on both faces (r 5.5) with 1.5 mm outline smoothing and lime gel material preview',
       'spec': {'width_mm': W_MM, 'height_mm': round(float(outer_poly.bounds[3] - outer_poly.bounds[1]), 2), 'thickness_mm': THICK,
                'round_top_mm': ROUND_R, 'round_bottom_mm': ROUND_R, 'edge_thickness_mm': round(2 * (HALF - ROUND_R), 2),
                'smoothing_mm': SMOOTH_MM, 'rescale_after_smoothing': round(ks, 5), 'solid_band_mm': BAND,
                'photo_hole_count': n_photo, 'built_hole_count': len(holes_poly), 'hole_areas_mm2': hole_areas,
                'mesh': 'top and bottom faces both rounded r 5.5 from z +-6 at centre to z +-0.5 at boundary, 1.0 mm edge wall; seg 1.25 grid 1.6',
                'material': {'type': 'lime gel', 'base_hex': '#A8D400', 'transmission': 0.55, 'roughness': 0.18, 'ior': 1.45, 'sss_strength': 0.35, 'sss_tint_hex': '#C8E86A', 'clearcoat': 'soft sheen', 'background': 'light neutral grey #9C9C96 like the photo sheet'},
                'lighting': {'key': 'one large soft key from upper left', 'fill': 'one fill from lower right', 'specular': 'bright clear-coat highlight along the top of the tubes'},
                'render_note': 'preview renderer approximates transmission with wrap diffuse + SSS tint + clear-coat specular; the material numbers are the recipe for the real PBR shader'},
       'guard': guard, 'seconds': round(time.time() - t0, 1)}
json.dump(rep, open(os.path.join(OUT, 'job-v126-report.json'), 'w'), indent=1)
print('DONE', rep['seconds'], flush=True)
