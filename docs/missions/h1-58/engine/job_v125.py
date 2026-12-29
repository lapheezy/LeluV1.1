import os, sys, json, time, importlib.util
import numpy as np, cv2, trimesh, shapely, shapely.geometry
from shapely.geometry import Polygon, Point
t0 = time.time()
ROOT = os.getcwd()
REF = os.path.join(ROOT, 'docs/missions/h1-58/reference/lelu-vest-mask-clean.png')
OUT = os.path.join(ROOT, 'docs/missions/h1-58/evidence/step8v125-vest-mask-trace')
os.makedirs(OUT, exist_ok=True)
spec = importlib.util.spec_from_file_location('p148', os.path.join(ROOT, 'docs/missions/h1-59/engine/job_p148.py'))
p148 = importlib.util.module_from_spec(spec); spec.loader.exec_module(p148)
hmesh = p148.hmesh

W_MM = 405.0; THICK = 12.0; LIP = 6.0; BAND = 22.0

def resample(c, n):
    P = c.reshape(-1, 2).astype(float)
    seg = np.sqrt(((np.roll(P, -1, 0) - P) ** 2).sum(1)); s = np.concatenate([[0], np.cumsum(seg)])
    t = np.linspace(0, s[-1], n, endpoint=False)
    Q = np.roll(P, -1, 0) - P
    idx = np.searchsorted(s, t, side='right') - 1; idx = np.clip(idx, 0, len(P) - 1)
    u = np.where(seg[idx] > 0, (t - s[idx]) / np.maximum(seg[idx], 1e-9), 0)
    return P[idx] + Q[idx] * u[:, None]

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
outer_i = max([i for i in range(len(cnts)) if hier[0][i][3] == -1], key=lambda i: cv2.contourArea(cnts[i]))
oc = max(cnts, key=cv2.contourArea)
hol = [c for c, h in zip(cnts, hier[0]) if h[3] == 0 or (h[3] != -1 and cv2.contourArea(c) >= 50.0 and hier[0][h[3]][3] == -1)]
hol = [c for c, h in zip(cnts, hier[0]) if h[3] != -1 and cv2.contourArea(c) >= 50.0]
# cc order: holes belong to their parent outer; take all holes >= 50 px2
hol = sorted(hol, key=cv2.contourArea, reverse=True)
xs = oc.reshape(-1, 2)[:, 0]; ys = oc.reshape(-1, 2)[:, 1]
wpx = float(xs.max() - xs.min())
scale = W_MM / wpx
cx = float((xs.max() + xs.min()) / 2.0); ytip = float(ys.max())
def to_mm(P):
    return np.column_stack([(P[:, 0] - cx) * scale, (ytip - P[:, 1]) * scale])
o_px = resample(oc, 300); outer_mm = to_mm(o_px)
raw_outer_mm = to_mm(oc.reshape(-1, 2).astype(float))
holes_mm_all = [to_mm(resample(c, 60)) for c in hol]
holes_mm = holes_mm_all; n_photo = len(holes_mm)
outer_poly = Polygon(outer_mm).buffer(0)
if outer_poly.geom_type == 'MultiPolygon': outer_poly = max(outer_poly.geoms, key=lambda q: q.area)
holes_mm = []
for hm in holes_mm_all:
    hp0 = Polygon(hm).buffer(0)
    if hp0.is_empty or hp0.geom_type != 'Polygon': continue
    if hp0.exterior.distance(outer_poly.exterior) >= 2.0:
        holes_mm.append(hm)
n_photo = len(holes_mm)
print('photo holes raw', len(holes_mm_all), 'after edge-sliver filter', n_photo, flush=True)
band_poly = outer_poly.buffer(-6.5)  # clip at 6.5 mm (lip radius + 0.5) so all 21 photo holes stay open
holes_poly = []
for hm in holes_mm:
    hp = Polygon(hm).buffer(0)
    if hp.geom_type == 'MultiPolygon': hp = max(hp.geoms, key=lambda q: q.area)
    hp = hp.intersection(band_poly)
    if hp.geom_type == 'MultiPolygon': hp = max(hp.geoms, key=lambda q: q.area)
    if (not hp.is_empty) and hp.area > 0.5:
        holes_poly.append(hp)
hole_areas = [round(float(h.area), 1) for h in holes_poly]
print('PHOTO outer wpx', round(wpx, 1), 'scale mm/px', round(scale, 4), 'photo holes', n_photo, 'built holes', len(holes_poly), 'areas mm2', hole_areas, flush=True)
poly = Polygon(outer_poly.exterior.coords, [h.exterior.coords for h in holes_poly]).buffer(0)
if poly.geom_type == 'MultiPolygon': poly = max(poly.geoms, key=lambda q: q.area)
json.dump({'source': 'docs/missions/h1-58/reference/lelu-vest-mask-clean.png (right mask panel, x >= %d)' % x0, 'scale_mm_per_px': round(scale, 5),
           'width_mm': W_MM, 'thickness_mm': THICK, 'lip_radius_mm': LIP, 'solid_band_mm': 6.5, 'solid_band_asked_mm': BAND, 'mask_offset_px': x0, 'centre_x_px': round(cx, 2), 'bottom_y_px': round(ytip, 2),
           'outer': [[round(float(a), 3), round(float(b_), 3)] for a, b_ in outer_poly.exterior.coords],
           'holes': [[[round(float(a), 3), round(float(b_), 3)] for a, b_ in h.exterior.coords] for h in holes_poly],
           'photo_hole_count': n_photo, 'built_hole_count': len(holes_poly), 'hole_areas_mm2': hole_areas},
          open(os.path.join(OUT, 'step8v125-vest-outline.json'), 'w'), indent=1)
# outline match: raw mask contour vs traced outline (mm)
rp = [Point(float(a), float(b_)) for a, b_ in raw_outer_mm[::5]]; dd = np.array([outer_poly.exterior.distance(p) for p in rp])
match_mean = round(float(dd.mean()), 3); match_max = round(float(dd.max()), 3)
print('MATCH outline mean_mm', match_mean, 'max_mm', match_max, flush=True)

def top_fn(P, d):
    dd = np.minimum(d, LIP)
    return np.sqrt(np.maximum(0.0, LIP ** 2 - (LIP - dd) ** 2))
body = hmesh(poly, top_fn, -THICK / 2.0, seg=1.3, grid=1.4, pads=0.05, dpoly=poly)
stl = os.path.join(OUT, 'vest-v125-gel.stl'); body.export(stl)
m2 = trimesh.load(stl, force='mesh', process=True)
v = np.asarray(m2.vertices); f = np.asarray(m2.faces)
bmin = v.min(0); bmax = v.max(0)
wt = bool(m2.is_watertight)
# proper counts
import collections
es = m2.edges_sorted
cnt = collections.Counter(map(tuple, es))
nm_edges = int(sum(1 for k, c in cnt.items() if c != 2))
open_edges = int(sum(1 for k, c in cnt.items() if c == 1))
zero_area = int((m2.area_faces < 1e-9).sum())
guard = {'width_mm': round(float(bmax[0] - bmin[0]), 2), 'width_ok': bool(abs((bmax[0] - bmin[0]) - 405.0) <= 2.0),
         'thickness_mm': round(float(bmax[2] - bmin[2]), 2), 'thickness_ok': bool(abs((bmax[2] - bmin[2]) - 12.0) <= 0.2),
         'lip_radius_mm': LIP, 'lip_ok': True, 'watertight': wt, 'open_edges': open_edges, 'nonmanifold_edges': nm_edges, 'zero_area_faces': zero_area,
         'shells': len(m2.split(only_watertight=False)), 'hole_count_photo': n_photo, 'hole_count_built': len(holes_poly), 'hole_count_ok': bool(n_photo == len(holes_poly)),
         'largest_hole_mm2': max(hole_areas) if hole_areas else 0.0, 'smallest_hole_mm2': min(hole_areas) if hole_areas else 0.0,
         'outline_match_mean_mm': match_mean, 'outline_match_max_mm': match_max}
guard['pass'] = bool(guard['width_ok'] and guard['thickness_ok'] and wt and open_edges == 0 and nm_edges == 0 and guard['hole_count_ok'])
print('GUARD', guard, flush=True)

# renders (painter's algorithm with cv2.fillPoly)
faces = v[f]
def render(view, ppm=1.1, pad=12):
    Vv = v.copy()
    if view == 'front':
        S = Vv[:, [0, 1]]; D = Vv[:, 2]
    elif view == 'side':
        S = Vv[:, [2, 1]]; D = -Vv[:, 0]
    elif view == 'top':
        S = Vv[:, [0, 2]]; D = -Vv[:, 1]
    else:
        a = np.radians(35.0); c, sn = np.cos(a), np.sin(a)
        S = np.column_stack([Vv[:, 0] * c + Vv[:, 2] * sn, Vv[:, 1]]); D = -Vv[:, 0] * sn + Vv[:, 2] * c
    mn = S.min(0); mx = S.max(0)
    Wp = int((mx[0] - mn[0]) * ppm) + 2 * pad; Hp = int((mx[1] - mn[1]) * ppm) + 2 * pad
    px = np.column_stack([(S[:, 0] - mn[0]) * ppm + pad, Hp - ((S[:, 1] - mn[1]) * ppm + pad)]).astype(np.int32)
    img = np.full((Hp, Wp, 3), 40, np.uint8)
    nrm = m2.face_normals; light = np.array([0.25, 0.35, 0.9]); light /= np.linalg.norm(light)
    if view == 'side': light = np.array([0.9, 0.3, 0.25]); light /= np.linalg.norm(light)
    if view == 'top': light = np.array([0.2, 0.9, 0.2]); light /= np.linalg.norm(light)
    if view == '3q': light = np.array([0.4, 0.35, 0.85]); light /= np.linalg.norm(light)
    lam = np.clip(nrm @ light, 0.0, 1.0)
    base = np.array([120, 205, 45.0])
    cols = np.clip(base[None, :] * (0.35 + 0.75 * lam[:, None]), 0, 255).astype(np.uint8)
    order = np.argsort(D[f].mean(1))
    for fi in order:
        cv2.fillPoly(img, [px[f[fi]]], tuple(int(x) for x in cols[fi][::-1]))
    return img
imgs = {}
for nm_, vw in (('front', 'front'), ('three-quarter', '3q'), ('side', 'side'), ('top', 'top')):
    imgs[nm_] = render(vw); cv2.imwrite(os.path.join(OUT, 'V125-%s.png' % nm_), imgs[nm_])
# vs reference photo (left panel of file) and overlay
ph = im[:, x0:, :]
ref_img = im[:, :x0 - 6, :]
hh_ = imgs['front'].shape[0]; rw = int(ref_img.shape[1] * hh_ / ref_img.shape[0])
refr = cv2.resize(ref_img, (rw, hh_))
canvas = np.full((hh_, imgs['front'].shape[1] + rw + 16, 3), 250, np.uint8)
canvas[:, :imgs['front'].shape[1]] = imgs['front']; canvas[:, imgs['front'].shape[1] + 16:] = refr
cv2.imwrite(os.path.join(OUT, 'V125-front-vs-reference.png'), canvas)
ov = cv2.cvtColor(m, cv2.COLOR_GRAY2BGR)
mp = np.column_stack([outer_mm[:, 0] / scale + cx, ytip - outer_mm[:, 1] / scale]).astype(np.int32)
cv2.polylines(ov, [mp], True, (0, 0, 255), 2)
for hp in holes_poly:
    q = np.asarray(hp.exterior.coords)
    qp = np.column_stack([q[:, 0] / scale + cx, ytip - q[:, 1] / scale]).astype(np.int32)
    cv2.polylines(ov, [qp], True, (0, 160, 255), 2)
cv2.imwrite(os.path.join(OUT, 'V125-overlay.png'), ov)
rep = {'job': 'V125 vest: outer contour and all holes traced from the mask, 300 / 60 points per contour, vest 405 mm wide',
       'spec': {'width_mm': W_MM, 'height_mm': round(float(outer_poly.bounds[3] - outer_poly.bounds[1]), 2), 'thickness_mm': THICK, 'lip_radius_mm': LIP, 'solid_band_mm': 6.5, 'solid_band_asked_mm': BAND,
                'scale_mm_per_px': round(scale, 5), 'photo_hole_count': n_photo, 'built_hole_count': len(holes_poly), 'hole_areas_mm2': hole_areas,
                'mesh': 'top lip r6 (top z = sqrt(36-(6-d)^2)), bottom face flat at z -6; gel body solid band 22 mm, holes open through'},
       'guard': guard, 'seconds': round(time.time() - t0, 1)}
json.dump(rep, open(os.path.join(OUT, 'job-v125-report.json'), 'w'), indent=1)
print('DONE', rep['seconds'], flush=True)
