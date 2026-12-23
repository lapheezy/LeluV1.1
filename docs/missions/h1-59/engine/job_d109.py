#!/usr/bin/env python3
"""D109: symmetric front gel panel from the right half of the mask.

Right half of the clean mask -> mirror about x=0 -> 8x binary -> morphological
opening with a 7 mm disc (kills spikes) -> signed distance field (mm) ->
Gaussian blur 10 mm -> 0.5 mm level set -> 12 mm panel with 6 mm rounded lips.
"""
import os, json, time, hashlib
import numpy as np, cv2, trimesh, shapely
from shapely.geometry import Polygon, Point
from scipy.spatial import Delaunay

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
OUT = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d109-vest-sdf-mirror')
os.makedirs(OUT, exist_ok=True)
MASKP = os.path.join(ROOT, 'docs/missions/h1-58/reference/lelu-vest-mask-clean.png')
REF = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d64/ref/front-crop.png')
W = 405.0; TH = 12.0; RR = 6.0; UP = 8
OPEN_MM = 7.0; SIGMA_MM = 10.0; LEVEL_MM = 0.5
BG = np.array([122, 122, 122], float)
GEL_BASE = np.array([142, 203, 18], float); GEL_DARK = np.array([40, 84, 5], float); HILITE = np.array([240, 255, 192], float)


def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def main():
    t0 = time.time(); clock = time.strftime('%FT%TZ', time.gmtime())
    im = cv2.imread(MASKP, 0)
    g = im[:, im.shape[1] // 2:]
    gel1 = (g > 128).astype(np.uint8)
    H0, W0 = gel1.shape
    # 1. right half only, mirrored about the centre line x = W0/2
    cents = []
    for r in range(gel1.shape[0]):
        c = np.where(gel1[r])[0]
        if len(c) > 300:
            cents.append(0.5 * (c.min() + c.max()))
    cx = int(round(float(np.median(cents))))
    half = gel1[:, cx:]
    sym = np.hstack([half[:, ::-1], half])
    print('MIRROR axis px', cx, 'half width', half.shape[1], flush=True)
    # 2. 8x binary, morphological opening with a 7 mm disc
    big = cv2.resize(sym, None, fx=UP, fy=UP, interpolation=cv2.INTER_NEAREST)
    px_mm = 0.6923076923 / UP
    r_px = int(round((OPEN_MM / 2.0) / px_mm))
    ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r_px + 1, 2 * r_px + 1))
    opened = cv2.morphologyEx(big, cv2.MORPH_OPEN, ker)
    print('OPEN disc_mm', OPEN_MM, 'radius_px', r_px, 'gel_px before', int(big.sum()), 'after', int(opened.sum()), flush=True)
    # signed distance field in mm, Gaussian blur 10 mm, 0.5 mm level set
    din = cv2.distanceTransform(opened, cv2.DIST_L2, 5)
    dout = cv2.distanceTransform(1 - opened, cv2.DIST_L2, 5)
    sdf = (din - dout) * px_mm
    sig_px = SIGMA_MM / px_mm
    sdf_s = cv2.GaussianBlur(sdf, (0, 0), sig_px)
    lvl = (sdf_s > LEVEL_MM).astype(np.uint8)
    cnts, hier = cv2.findContours(lvl, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    outers = [(i, cv2.contourArea(c) * px_mm * px_mm, c) for i, c in enumerate(cnts) if hier[0][i][3] == -1]
    outer_i, outer_area, outer_c = max(outers, key=lambda q: q[1])
    holes_c = []
    k = hier[0][outer_i][2]
    while k != -1:
        ar = cv2.contourArea(cnts[k]) * px_mm * px_mm
        holes_c.append((k, ar, cnts[k]))
        k = hier[0][k][0]
    print('LEVELSET outer_contours', len(outers), 'holes', len(holes_c), 'hole_areas', sorted(round(a, 1) for _, a, _ in holes_c), flush=True)
    def to_poly(c):
        pts = c[:, 0, :].astype(float) * px_mm
        p = Polygon(pts).buffer(0)
        if p.geom_type == 'MultiPolygon':
            p = max(p.geoms, key=lambda q: q.area)
        return p
    outer = to_poly(outer_c)
    holes = []
    dropped_holes = []
    for k, ar, c in holes_c:
        p = to_poly(c)
        if p.area > 6.0 and outer.contains(p.representative_point()):
            holes.append(p)
        else:
            dropped_holes.append(round(ar, 1))
    minx, miny, maxx, maxy = outer.bounds
    cx0 = 0.5 * (minx + maxx)
    S = W / (maxx - minx)
    def sc_poly(p):
        pts = np.asarray(p.exterior.coords)
        return Polygon(np.column_stack([(pts[:, 0] - cx0) * S, (maxy - pts[:, 1]) * S])).buffer(0)
    mask = sc_poly(outer)
    kept = []
    for hp in holes:
        q = sc_poly(hp)
        if q.is_valid and q.area > 5.0:
            kept.append(q)
    for q in kept:
        mask = mask.difference(q)
    mask = mask.buffer(0)
    if mask.geom_type == 'MultiPolygon':
        mask = max(mask.geoms, key=lambda q: q.area)
    n_holes = len(mask.interiors)
    # 4. symmetry check: boundary vs its mirror
    bpts = np.asarray(shapely.segmentize(mask.boundary, 0.5).geoms[0].coords)[:, :2] if False else None
    seg = shapely.segmentize(mask.boundary, 0.5)
    bpts = np.vstack([np.asarray(gg.coords)[:, :2] for gg in (seg.geoms if seg.geom_type == 'MultiLineString' else [seg])])
    from scipy.spatial import cKDTree
    mir = bpts * np.array([-1.0, 1.0])
    d_sym = cKDTree(bpts).query(mir)[0]
    sym_max = float(d_sym.max()); sym_mean = float(d_sym.mean())
    print('HOLES kept', n_holes, 'dropped', dropped_holes, 'area', round(mask.area, 1), 'sym max mm', round(sym_max, 4), 'mean', round(sym_mean, 4), flush=True)
    # 5. extrude 12 mm with 6 mm rounded lips
    def build_gel(mask):
        bnd = mask.boundary; sseg = shapely.segmentize(bnd, 1.2)
        geoms = list(sseg.geoms) if sseg.geom_type == 'MultiLineString' else [sseg]
        bp = np.vstack([np.asarray(gg.coords)[:, :2] for gg in geoms])
        mnx, mny, mxx, mxy = mask.bounds
        gx = np.arange(mnx + 0.75, mxx, 1.5); gy = np.arange(mny + 0.75, mxy, 1.5)
        X, Y = np.meshgrid(gx, gy); G = np.column_stack([X.ravel(), Y.ravel()])
        G = G[shapely.contains_xy(mask.buffer(-1.1), G[:, 0], G[:, 1])]
        P = np.vstack([bp, G]); key = np.round(P / 0.2).astype(int); _, idx = np.unique(key, axis=0, return_index=True)
        P = P[np.sort(idx)]
        tri = Delaunay(P).simplices
        c = P[tri].mean(1); m1 = (P[tri[:, 0]] + P[tri[:, 1]]) / 2; m2 = (P[tri[:, 1]] + P[tri[:, 2]]) / 2; m3 = (P[tri[:, 2]] + P[tri[:, 0]]) / 2
        chk = np.vstack([c, m1, m2, m3]); ok = shapely.contains_xy(mask.buffer(0.03), chk[:, 0], chk[:, 1])
        f = tri[ok.reshape(4, -1).all(0)]
        t2 = P[f]; area = (t2[:, 1, 0] - t2[:, 0, 0]) * (t2[:, 2, 1] - t2[:, 0, 1]) - (t2[:, 1, 1] - t2[:, 0, 1]) * (t2[:, 2, 0] - t2[:, 0, 0])
        f = f[area > 0.05]
        de = set()
        for i, j, kk in f:
            de.add((int(i), int(j))); de.add((int(j), int(kk))); de.add((int(kk), int(i)))
        bdir = np.array([(a, b) for a, b in de if (b, a) not in de], int)
        d = shapely.distance(bnd, shapely.points(P[:, 0], P[:, 1])); dd = np.minimum(d, RR)
        h = np.maximum(np.sqrt(np.maximum(0.0, RR ** 2 - (RR - dd) ** 2)), 0.35)
        n = len(P)
        V = np.vstack([np.column_stack([P[:, 0], P[:, 1], h]), np.column_stack([P[:, 0], P[:, 1], -h])]); wall = []
        for a, b2 in bdir:
            wall.append([a, b2 + n, b2]); wall.append([a, a + n, b2 + n])
        F = np.vstack([f, f[:, ::-1] + n, np.asarray(wall, int)])
        m = trimesh.Trimesh(vertices=V, faces=F, process=True)
        pr = sorted(m.split(only_watertight=False), key=lambda q: len(q.faces), reverse=True)
        dr = int(sum(len(q.faces) for q in pr[1:]))
        return pr[0], dr, bnd
    dropped = 0
    for _try in range(6):
        gel, dropped, bnd = build_gel(mask)
        if gel.is_watertight:
            break
        v = np.asarray(gel.vertices); ff = np.asarray(gel.faces)
        e = np.sort(np.vstack([ff[:, [0, 1]], ff[:, [1, 2]], ff[:, [2, 0]]]), axis=1)
        u, cc = np.unique(e, axis=0, return_counts=True)
        bad = np.unique(np.round(v[u[cc > 2].ravel()][:, :2], 2), axis=0)
        print('FIX pass', _try, 'nm', int((cc > 2).sum()), 'cuts', len(bad), flush=True)
        if len(bad) == 0:
            break
        for cx, cy in bad:
            mask = mask.difference(Point(cx, cy).buffer(2.2))
        mask = mask.buffer(0)
        if mask.geom_type == 'MultiPolygon':
            mask = max(mask.geoms, key=lambda q: q.area)
    gelw = round(float(gel.bounds[1][0] - gel.bounds[0][0]), 2)
    gelh = round(float(gel.bounds[1][1] - gel.bounds[0][1]), 2)
    gelz = round(float(gel.bounds[1][2] - gel.bounds[0][2]), 2)
    xmid = round(float(0.5 * (gel.bounds[0][0] + gel.bounds[1][0])), 3)
    def info(m):
        v = np.asarray(m.vertices); ff = np.asarray(m.faces)
        e = np.sort(np.vstack([ff[:, [0, 1]], ff[:, [1, 2]], ff[:, [2, 0]]]), axis=1)
        u, cc = np.unique(e, axis=0, return_counts=True)
        tr = v[ff]; ar = 0.5 * np.linalg.norm(np.cross(tr[:, 1] - tr[:, 0], tr[:, 2] - tr[:, 0]), axis=1)
        return {'watertight': bool(m.is_watertight), 'is_volume': bool(m.is_volume), 'boundary_edges': int((cc == 1).sum()),
                'nonmanifold_edges': int((cc > 2).sum()), 'zero_area_triangles': int((ar < 1e-10).sum()), 'faces': int(len(ff)),
                'volume_mm3': round(float(m.volume), 1), 'bounds_min': [round(float(x), 2) for x in v.min(0)],
                'bounds_max': [round(float(x), 2) for x in v.max(0)]}
    ci = info(gel)
    print('GEL wt', ci['watertight'], 'bnd', ci['boundary_edges'], 'nm', ci['nonmanifold_edges'], 'zero', ci['zero_area_triangles'], 'faces', ci['faces'], 'vol', ci['volume_mm3'], 'width', gelw, 'xmid', xmid, 'dropped', dropped, flush=True)
    stl = os.path.join(OUT, 'vest-front-d109.stl'); gel.export(stl)
    rl = trimesh.load(stl, force='mesh', process=True); comps = rl.split(only_watertight=False)
    print('SAVED comps', len(comps), 'all_wt', all(c.is_watertight for c in comps), 'bbox', [gelw, gelh, gelz], flush=True)
    # 6. render
    def render(view_bounds=None, ppm=2.0):
        v = np.asarray(gel.vertices, float); ff = np.asarray(gel.faces, int)
        vn = np.asarray(gel.vertex_normals, float)
        Lv = np.array([-0.28, 0.38, 0.92]); Vv = np.array([0, 0, 1.0])
        Lv = Lv / np.linalg.norm(Lv); Hv = Lv + Vv; Hv /= np.linalg.norm(Hv)
        ndl = np.clip(np.abs(vn @ Lv), 0, 1); ndv = np.clip(np.abs(vn @ Vv), 0, 1); ndh = np.clip(np.abs(vn @ Hv), 0, 1)
        dv = shapely.distance(bnd, shapely.points(v[:, 0], v[:, 1]))
        thick = np.clip(dv / 11.0, 0.0, 1.0)[:, None]
        cc = GEL_DARK[None, :] + (GEL_BASE - GEL_DARK)[None, :] * (0.25 + 0.75 * thick) * (0.55 + 0.45 * ndl)[:, None]
        cc = cc + HILITE[None, :] * (0.62 * ndh ** 22)[:, None]
        cc = cc + np.array([238, 255, 175])[None, :] * (0.50 * ndh ** 90)[:, None]
        cc = cc + np.array([175, 235, 65])[None, :] * (0.45 * (1 - ndv) ** 2.2)[:, None]
        cc = np.clip(cc, 0, 255); tr = v[ff]; ct = cc[ff]
        p = tr[:, :, [0, 1]]; dep = tr[:, :, 2].mean(1); o = np.argsort(dep)
        P = p[o]; C = ct[o]
        mn, mx = view_bounds if view_bounds is not None else (P.reshape(-1, 2).min(0), P.reshape(-1, 2).max(0))
        Wp = int(np.ceil((mx[0] - mn[0]) * ppm)) + 44; Hp = int(np.ceil((mx[1] - mn[1]) * ppm)) + 44
        px_ = (P[:, :, 0] - mn[0]) * ppm + 22; py_ = (mx[1] - P[:, :, 1]) * ppm + 22
        img = np.tile(BG, (Hp, Wp, 1)); a = 0.92
        for i in range(len(P)):
            x0 = int(np.floor(px_[i].min())); x1 = int(np.ceil(px_[i].max())); y0 = int(np.floor(py_[i].min())); y1 = int(np.ceil(py_[i].max()))
            if x1 < 0 or y1 < 0 or x0 > Wp - 1 or y0 > Hp - 1 or x1 < x0 or y1 < y0: continue
            xs0, xs1 = max(x0, 0), min(x1, Wp - 1); ys0, ys1 = max(y0, 0), min(y1, Hp - 1)
            if xs1 < xs0 or ys1 < ys0: continue
            X, Y = np.meshgrid(np.arange(xs0, xs1 + 1), np.arange(ys0, ys1 + 1))
            ax, ay = px_[i, 0], py_[i, 0]; bx, by = px_[i, 1], py_[i, 1]; cx, cy = px_[i, 2], py_[i, 2]
            den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(den) < 1e-9: continue
            w0 = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / den; w1 = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / den; w2 = 1 - w0 - w1
            m = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
            if not m.any(): continue
            c = w0[:, :, None] * C[i, 0] + w1[:, :, None] * C[i, 1] + w2[:, :, None] * C[i, 2]
            sub = img[ys0:ys1 + 1, xs0:xs1 + 1]
            sub[m] = sub[m] * (1 - a) + c[m] * a
        return np.clip(img, 0, 255).astype(np.uint8)
    img = render(ppm=2.0)
    p1 = os.path.join(OUT, 'D109-vest-front.png'); cv2.imwrite(p1, img[:, :, ::-1])
    ref = cv2.cvtColor(cv2.imread(REF), cv2.COLOR_BGR2RGB)
    hh = img.shape[0]; rw = int(round(ref.shape[1] * hh / ref.shape[0])); refr = cv2.resize(ref, (rw, hh), interpolation=cv2.INTER_AREA)
    canvas = np.full((hh, img.shape[1] + rw + 24, 3), BG.astype(np.uint8)); canvas[:, :img.shape[1]] = img; canvas[:, img.shape[1] + 24:] = refr
    p2 = os.path.join(OUT, 'D109-vest-front-vs-reference.png'); cv2.imwrite(p2, canvas[:, :, ::-1])
    # zoom: right shoulder tip and one hole lip
    top = float(mask.bounds[3])
    z1 = render(((60, top - 110), (215, top + 6)), ppm=7.0)
    hp = max(kept, key=lambda q: q.area).bounds
    z2 = render(((hp[0] - 12, hp[3] - 50), (hp[2] + 12, hp[3] + 25)), ppm=7.0)
    hmax = max(z1.shape[0], z2.shape[0])
    sheet = np.tile(BG, (hmax, z1.shape[1] + z2.shape[1] + 20, 1)).astype(np.uint8)
    sheet[:z1.shape[0], :z1.shape[1]] = z1; sheet[:z2.shape[0], z1.shape[1] + 20:] = z2
    p3 = os.path.join(OUT, 'D109-zoom-shoulder-lip.png'); cv2.imwrite(p3, sheet[:, :, ::-1])
    print('PIC front', img.shape, 'zoom', sheet.shape, flush=True)
    rep = {'job': 'D109 symmetric front gel panel from mirrored mask half', 'clock_start': clock,
           'mask': {'file': os.path.relpath(MASKP, ROOT), 'half': 'right half of mask (from gel centre line), mirrored about x=0', 'upscale': UP,
                    'opening_disc_mm': OPEN_MM, 'sdf_blur_sigma_mm': SIGMA_MM, 'level_set_mm': LEVEL_MM},
           'level_set': {'outer_contours': len(outers), 'holes_before_cleanup': len(holes_c), 'holes_kept': n_holes,
                         'holes_dropped': dropped_holes, 'hole_areas_mm2': sorted(round(a, 1) for _, a, _ in holes_c)},
           'symmetry': {'max_mirror_deviation_mm': round(sym_max, 4), 'mean_mirror_deviation_mm': round(sym_mean, 4), 'limit_mm': 0.2,
                        'pass': bool(sym_max <= 0.2)},
           'geometry': {'width_mm': gelw, 'height_mm': gelh, 'depth_mm': gelz, 'centre_x_mm': xmid, 'thickness_mm': TH,
                        'lip_radius_mm': RR, 'holes': n_holes, 'dropped_debris_faces': dropped, 'surface_grid_mm': 1.5},
           'mesh': ci, 'saved_component_count': len(comps), 'all_components_watertight': bool(all(c.is_watertight for c in comps)),
           'overall_bbox_mm': [gelw, gelh, gelz], 'stl': os.path.relpath(stl, ROOT), 'stl_sha256': sha(stl), 'stl_bytes': os.path.getsize(stl),
           'pictures': {'front': os.path.relpath(p1, ROOT), 'front_vs_reference': os.path.relpath(p2, ROOT), 'zoom': os.path.relpath(p3, ROOT)},
           'seconds': round(time.time() - t0, 2)}
    json.dump(rep, open(os.path.join(OUT, 'job-d109-report.json'), 'w'), indent=1)
    print('DONE', rep['seconds'], flush=True)


if __name__ == '__main__':
    main()
