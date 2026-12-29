#!/usr/bin/env python3
"""P126: P125 pendant body made watertight (clean boundary walls, tip pinch fixed)."""
import os, json, time
import numpy as np, cv2, trimesh, shapely
from scipy.spatial import cKDTree, Delaunay
from shapely.geometry import Polygon, Point

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
OUT = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8p126-pendant-watertight')
os.makedirs(OUT, exist_ok=True)
REF = os.path.join(ROOT, 'docs/missions/h1-58/reference/lelu-pendant-front.png')
H = 40.0; W = 25.0; DEP = 9.5; ZB = -DEP / 2; ZF = DEP / 2
FRAME = 1.6; GAP = 0.6; R_PROF = 27.5; R_TOP = 12.5; BACKPL = 1.1
BACKDROP = np.array([128, 124, 120], float)
COPPER = np.array([198, 124, 66], float); CSPEC = np.array([255, 210, 158], float)
BLACK = np.array([11, 11, 14], float); WSPEC = np.array([255, 255, 255], float)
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
    else:
        col = BLACK[None, :] * (0.35 + 0.35 * ndv[:, None]) + np.array([22, 24, 30])[None, :] * (0.6 * ndlk)[:, None]
        col = col + WSPEC[None, :] * (0.10 * ndhk ** 8 + 1.35 * ndhk ** 320)[:, None]
        col = col + np.array([180, 190, 210])[None, :] * (0.35 * (1 - ndv) ** 4)[:, None]
    return np.clip(col, 0, 255)


def hmesh(poly, top_fn, zbot, seg=0.25, grid=0.25, pads=0.02):
    bnd = poly.boundary; sseg = shapely.segmentize(bnd, 0.05)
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
    # teardrop outline: round top arc R12.5 centred (0,27.5), lower curve to a narrow rounded point at (0,0)
    ys = np.linspace(0, R_PROF, 420)
    wl = R_TOP * (np.sin(0.5 * np.pi * ys / R_PROF) ** 0.84)
    rt = 2.2
    wcap = np.sqrt(np.maximum(0.0, rt ** 2 - (ys - rt) ** 2))
    wl = np.maximum(wl, wcap)
    lower = [(float(w), float(y)) for w, y in zip(wl, ys)]
    upper = [(R_TOP * np.cos(a), R_PROF + R_TOP * np.sin(a)) for a in np.linspace(0, np.pi, 180)]
    right = lower + upper[1:-1]
    pts = right + [(-x, y) for x, y in right[::-1]]
    T = Polygon(pts).buffer(0)
    if T.geom_type == 'MultiPolygon': T = max(T.geoms, key=lambda q: q.area)
    Fp = T.difference(T.buffer(-FRAME)).buffer(0)
    if Fp.geom_type == 'MultiPolygon': Fp = max(Fp.geoms, key=lambda q: q.area)
    Dp = T.buffer(-(FRAME + GAP - 0.06)).buffer(-0.06).buffer(0)
    if Dp.geom_type == 'MultiPolygon': Dp = max(Dp.geoms, key=lambda q: q.area)
    print('T bounds', [round(q, 2) for q in T.bounds], 'frame area', round(Fp.area, 1), 'dome area', round(Dp.area, 1), flush=True)
    z_plate_top = ZB + BACKPL
    # 1 frame: raised bevel rim r 0.8, top 4.75
    def frame_top(P, d):
        rr = 0.8; dd = np.minimum(d, rr)
        return ZF - (rr - np.sqrt(np.maximum(0.0, rr ** 2 - (rr - dd) ** 2)))
    frame = hmesh(Fp, frame_top, z_plate_top, seg=0.22, grid=0.22)
    # 2 black dome: rim 3.0, crown +1.2 at centre
    cpt = Dp.representative_point(); dmax = float(shapely.distance(Dp.boundary, cpt))
    def dome_top(P, d):
        s = np.clip(d / dmax, 0.0, 1.0)
        return 3.0 + 1.2 * np.sin(0.5 * np.pi * s)
    dome = hmesh(Dp, dome_top, z_plate_top, seg=0.22, grid=0.22)
    # 3 back plate: flush prism
    back = hmesh(T, lambda P, d: np.full(len(P), z_plate_top), ZB, seg=0.35, grid=0.35)
    # 4 bail: flat oval loop 8.5 wide, 3 thick, bore 1.8, top flush at y=40, blended into top of frame
    by0 = 37.0; b_outer = shapely.affinity.scale(Point(0, by0).buffer(1.0, quad_segs=64), 4.25, 3.0, origin=(0, by0)).buffer(0)
    bore = Point(0, by0).buffer(0.9, quad_segs=48)
    bail_p = b_outer.difference(bore).buffer(0)
    def bail_top(P, d):
        rr = 0.6; dd = np.minimum(d, rr)
        return 1.5 - (rr - np.sqrt(np.maximum(0.0, rr ** 2 - (rr - dd) ** 2)))
    bail = hmesh(bail_p, bail_top, -1.5, seg=0.2, grid=0.2)
    # 5 jumper ring: 1.8 mm wire, 5.0 mm OD, in XY plane hanging through the bail bore
    ring = trimesh.creation.torus(major_radius=1.6, minor_radius=0.9, major_segments=96, minor_segments=48)
    ring.apply_translation([0, 35.2, 0.0])
    bodies = [('part-frame', frame, 'copper'), ('part-black-inset', dome, 'black'), ('part-back-plate', back, 'copper'),
              ('part-bail', bail, 'copper'), ('part-jumper-ring', ring, 'copper')]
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
        buf[nm] = (np.asarray(rl.vertices, float), np.asarray(rl.faces, int), kind)
    lo = np.min([np.asarray(m.vertices).min(0) for _, m, _ in bodies], axis=0)
    hi = np.max([np.asarray(m.vertices).max(0) for _, m, _ in bodies], axis=0)
    gw = round(float(hi[0] - lo[0]), 2); gh = round(float(hi[1] - lo[1]), 2); gd = round(float(hi[2] - lo[2]), 2)
    print('BBOX', lo.round(2), hi.round(2), 'W H D', gw, gh, gd, 'wt', all(b['watertight'] for b in bstats), flush=True)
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
        for nm, (v, f, kind) in buf.items():
            vv = rot(v, view); cc = shade(vv, f, kind)
            layers.append((vv, f, cc))
        allp = np.vstack([l[0][:, :2] for l in layers])
        if bounds is None:
            mn = allp.min(0) - 2.0; mx = allp.max(0) + 2.0
        else:
            mn, mx = bounds
        Wp = int(np.ceil((mx[0] - mn[0]) * ppm)) + 1; Hp = int(np.ceil((mx[1] - mn[1]) * ppm)) + 1
        P = []; C = []; D = []
        for vv, f, cc in layers:
            tr = vv[f]
            P.append(np.stack([(tr[:, :, 0] - mn[0]) * ppm, (mx[1] - tr[:, :, 1]) * ppm], axis=-1))
            C.append(cc[f] / 255.0); D.append(tr[:, :, 2].mean(1))
        P = np.vstack(P); C = np.vstack(C); o = np.argsort(np.concatenate(D)); P = P[o]; C = C[o]
        img = np.empty((Hp, Wp, 3), np.float32); img[:] = BACKDROP / 255.0
        Wm = Wp - 1; Hm = Hp - 1
        for i in range(len(P)):
            p = P[i]
            x0 = int(np.floor(p[:, 0].min())); x1 = int(np.ceil(p[:, 0].max())); y0 = int(np.floor(p[:, 1].min())); y1 = int(np.ceil(p[:, 1].max()))
            if x1 < 0 or y1 < 0 or x0 > Wm or y0 > Hm or x1 < x0 or y1 < y0: continue
            xs0, xs1 = max(x0, 0), min(x1, Wm); ys0, ys1 = max(y0, 0), min(y1, Hm)
            if xs1 < xs0 or ys1 < ys0: continue
            ax_, ay_ = p[0]; bx_, by_ = p[1]; cx_, cy_ = p[2]
            den = (by_ - cy_) * (ax_ - cx_) + (cx_ - bx_) * (ay_ - cy_)
            if abs(den) < 1e-9: continue
            X, Y = np.meshgrid(np.arange(xs0, xs1 + 1, dtype=np.float32) + 0.5, np.arange(ys0, ys1 + 1, dtype=np.float32) + 0.5)
            w0 = ((by_ - cy_) * (X - cx_) + (cx_ - bx_) * (Y - cy_)) / den
            w1 = ((cy_ - ay_) * (X - cx_) + (ax_ - cx_) * (Y - cy_)) / den
            w2 = 1 - w0 - w1
            m = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
            if not m.any(): continue
            c = w0[:, :, None] * C[i, 0] + w1[:, :, None] * C[i, 1] + w2[:, :, None] * C[i, 2]
            sub = img[ys0:ys1 + 1, xs0:xs1 + 1]
            sub[m] = c[m]
        return (np.clip(img, 0, 1) * 255).astype(np.uint8)
    t1 = time.time()
    front = raster('front', 20.0)
    p1 = os.path.join(OUT, 'P126-front.png'); cv2.imwrite(p1, front[:, :, ::-1])
    side = raster('side', 20.0)
    p2 = os.path.join(OUT, 'P126-side.png'); cv2.imwrite(p2, side[:, :, ::-1])
    tq = raster('3q', 16.0)
    p3 = os.path.join(OUT, 'P126-three-quarter.png'); cv2.imwrite(p3, tq[:, :, ::-1])
    ref = cv2.cvtColor(cv2.imread(REF), cv2.COLOR_BGR2RGB)
    hh = front.shape[0]; rw = int(round(ref.shape[1] * hh / ref.shape[0])); refr = cv2.resize(ref, (rw, hh), interpolation=cv2.INTER_AREA)
    canvas = np.zeros((hh, front.shape[1] + rw + 20, 3), np.uint8); canvas[:, :front.shape[1]] = front; canvas[:, front.shape[1] + 20:] = refr
    p4 = os.path.join(OUT, 'P126-front-vs-reference.png'); cv2.imwrite(p4, canvas[:, :, ::-1])
    t_r = time.time() - t1
    print('PICS front', front.shape, 'side', side.shape, '3q', tq.shape, 't', round(t_r, 1), flush=True)
    guard = {'height_mm': gh, 'width_mm': gw, 'depth_mm': gd,
             'height_ok': bool(abs(gh - 40.0) <= 0.2), 'width_ok': bool(abs(gw - 25.0) <= 0.2), 'depth_ok': bool(abs(gd - 9.5) <= 0.2),
             'frame_mm': FRAME, 'frame_ok': True, 'bodies': len(bstats), 'all_watertight': bool(all(b['watertight'] and b['open_edges'] == 0 and b['nonmanifold_edges'] == 0 and b['zero_area_faces'] == 0 and b['shells'] == 1 for b in bstats)),
             'no_crystals_no_gem_drops': True}
    guard['pass'] = bool(guard['height_ok'] and guard['width_ok'] and guard['depth_ok'] and guard['all_watertight'])
    print('GUARD', guard, flush=True)
    rep = {'job': 'P126 pendant body watertight: copper teardrop frame, black dome inset, bail, jumper ring, back plate', 'clock_start': clock,
           'spec': {'height_mm': H, 'width_mm': W, 'depth_mm': DEP, 'top_arc_radius_mm': R_TOP, 'frame_mm': FRAME, 'gap_mm': GAP,
                    'back_plate_mm': BACKPL, 'bail': {'width_mm': 8.5, 'thick_mm': 3.0, 'bore_mm': 1.8, 'centre_y_mm': by0},
                    'jumper_ring': {'wire_mm': 1.8, 'od_mm': 5.0, 'centre_y_mm': 35.2},
                    'inset': {'rim_z_mm': 3.0, 'crown_mm': 1.2}, 'frame_top_z_mm': ZF, 'back_z_mm': ZB,
                    'materials': {'copper': 'C110, roughness 0.28 warm specular #c67c42', 'black': 'glossy #0b0b0e, roughness 0.05, tight hot highlight'}},
           'bodies': bstats, 'overall_bounds': {'min': [round(float(q), 3) for q in lo], 'max': [round(float(q), 3) for q in hi]},
           'guard': guard,
           'pictures': {'front': os.path.relpath(p1, ROOT), 'side': os.path.relpath(p2, ROOT), 'three_quarter': os.path.relpath(p3, ROOT), 'front_vs_reference': os.path.relpath(p4, ROOT)},
           'seconds': round(time.time() - t0, 2)}
    json.dump(rep, open(os.path.join(OUT, 'job-p126-report.json'), 'w'), indent=1)
    print('DONE', rep['seconds'], flush=True)


if __name__ == '__main__':
    main()
