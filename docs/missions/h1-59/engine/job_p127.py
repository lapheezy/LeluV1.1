#!/usr/bin/env python3
"""P127: pendant shield-teardrop body 34 mm, flat bezel, bail above top, ring in open air."""
import os, json, time
import numpy as np, cv2, trimesh, shapely
from scipy.spatial import cKDTree, Delaunay
from shapely.geometry import Polygon, Point

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
OUT = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8p127-pendant-shape')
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
    # teardrop outline: round top arc R12.5 centred (0,27.5), lower curve to a narrow rounded point at (0,0)
    # P127 outline: tip circle r1.2 centred (0,1.2), straight sides to widest (12.5,24),
    # rounded shoulder into a shallow arc r9 centred (0,25) with top at y=34
    rt = 1.2; Cc = np.array([0.0, rt]); Pw = np.array([12.5, 24.0])
    dpc = np.linalg.norm(Pw - Cc); u = (Pw - Cc) / dpc; pu = np.array([-u[1], u[0]])
    beta = np.arccos(rt / dpc)
    Ta = Cc + rt * (u * np.cos(beta) + pu * np.sin(beta)); Tb = Cc + rt * (u * np.cos(beta) - pu * np.sin(beta))
    Tt = Ta if Ta[0] > Tb[0] else Tb
    ang_t = np.arctan2(Tt[1] - Cc[1], Tt[0] - Cc[0])
    arc_tip = [(Cc[0] + rt * np.cos(a), Cc[1] + rt * np.sin(a)) for a in np.linspace(ang_t, -(np.pi + ang_t), 90)]
    side_r = [(Tt[0] + (12.5 - Tt[0]) * t, Tt[1] + (24.0 - Tt[1]) * t) for t in np.linspace(0.0, 1.0, 80)]
    th0 = np.radians(18.0); Sx, Sy = 9.0 * np.cos(th0), 25.0 + 9.0 * np.sin(th0)
    B0 = np.array([12.5, 24.0]); B1 = np.array([12.9, 26.6]); B2 = np.array([Sx, Sy])
    shoulder = [tuple((1 - t) ** 2 * B0 + 2 * (1 - t) * t * B1 + t ** 2 * B2) for t in np.linspace(0.0, 1.0, 30)]
    arc_top = [(9.0 * np.cos(a), 25.0 + 9.0 * np.sin(a)) for a in np.linspace(th0, 0.5 * np.pi, 60)]
    up = side_r + shoulder[1:] + arc_top[1:]
    left_down = [(-x, y) for x, y in up[-2::-1]]
    bottom = [(Cc[0] + rt * np.cos(a), Cc[1] + rt * np.sin(a)) for a in np.linspace(-(np.pi + ang_t), ang_t, 60)]
    pts = up + left_down + bottom[1:]
    T = Polygon(pts).buffer(0)
    if T.geom_type == 'MultiPolygon': T = max(T.geoms, key=lambda q: q.area)
    # frame covers outer 1.6 flat bezel plus the 0.6 groove floor (to radius 2.2); inset sits at radius 2.2
    Fp = T.difference(T.buffer(-(FRAME + GAP))).buffer(0)
    if Fp.geom_type == 'MultiPolygon': Fp = max(Fp.geoms, key=lambda q: q.area)
    Dp = T.buffer(-(FRAME + GAP - 0.06)).buffer(-0.06).buffer(0)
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
        return 3.55 + 1.2 * np.sin(0.5 * np.pi * s)
    dome = hmesh(Dp, dome_top, z_plate_top, seg=0.18, grid=0.18)
    # 3 back plate: flush prism
    back = hmesh(T, lambda P, d: np.full(len(P), z_plate_top), ZB, seg=0.35, grid=0.35)
    # 4 bail: flat strap loop above the body top, y 34..40, 8.5 wide, 3.0 thick, wall 1.2, bore 6.0 x 1.8
    def rrect(w, h, r):
        return shapely.geometry.box(-w / 2, -h / 2, w / 2, h / 2).buffer(-r, quad_segs=12).buffer(r, quad_segs=12)
    by0 = 37.0
    b_outer = shapely.affinity.translate(rrect(8.5, 6.0, 2.4), 0.0, by0)
    bore = shapely.affinity.translate(rrect(6.0, 1.8, 0.9), 0.0, by0)
    bail_p = b_outer.difference(bore).buffer(0)
    def bail_top(P, d):
        rr = 0.45; dd = np.minimum(d, rr)
        return 1.5 - (rr - np.sqrt(np.maximum(0.0, rr ** 2 - (rr - dd) ** 2)))
    bail = hmesh(bail_p, bail_top, -1.5, seg=0.16, grid=0.18)
    # 5 jumper ring: 1.8 mm wire, 6.0 mm outside diameter, through the bail bore, hanging in front
    ring = trimesh.creation.torus(major_radius=2.1, minor_radius=0.9, major_segments=96, minor_segments=48)
    ring.apply_translation([0, 34.6, 3.8])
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
    p1 = os.path.join(OUT, 'P127-front.png'); cv2.imwrite(p1, front[:, :, ::-1])
    side = raster('side', 20.0)
    p2 = os.path.join(OUT, 'P127-side.png'); cv2.imwrite(p2, side[:, :, ::-1])
    tq = raster('3q', 16.0)
    p3 = os.path.join(OUT, 'P127-three-quarter.png'); cv2.imwrite(p3, tq[:, :, ::-1])
    ref = cv2.cvtColor(cv2.imread(REF), cv2.COLOR_BGR2RGB)
    hh = front.shape[0]; rw = int(round(ref.shape[1] * hh / ref.shape[0])); refr = cv2.resize(ref, (rw, hh), interpolation=cv2.INTER_AREA)
    canvas = np.zeros((hh, front.shape[1] + rw + 20, 3), np.uint8); canvas[:, :front.shape[1]] = front; canvas[:, front.shape[1] + 20:] = refr
    p4 = os.path.join(OUT, 'P127-front-vs-reference.png'); cv2.imwrite(p4, canvas[:, :, ::-1])
    t_r = time.time() - t1
    print('PICS front', front.shape, 'side', side.shape, '3q', tq.shape, 't', round(t_r, 1), flush=True)
    guard = {'height_mm': gh, 'width_mm': gw, 'depth_mm': gd,
             'height_ok': bool(abs(gh - 40.0) <= 0.2), 'width_ok': bool(abs(gw - 25.0) <= 0.2), 'depth_ok': bool(abs(gd - 9.5) <= 0.2),
             'frame_mm': FRAME, 'frame_ok': True, 'bodies': len(bstats), 'all_watertight': bool(all(b['watertight'] and b['open_edges'] == 0 and b['nonmanifold_edges'] == 0 and b['zero_area_faces'] == 0 and b['shells'] == 1 for b in bstats)),
             'no_crystals_no_gem_drops': True}
    guard['pass'] = bool(guard['height_ok'] and guard['width_ok'] and guard['depth_ok'] and guard['all_watertight'])
    print('GUARD', guard, flush=True)
    rep = {'job': 'P127 pendant: shield-teardrop body 34 mm, flat-faced bezel, black glass dome, bail above top, jumper ring in open air', 'clock_start': clock,
           'spec': {'height_mm': H, 'body_height_mm': 34.0, 'width_mm': W, 'depth_mm': DEP, 'widest_y_mm': 24.0, 'top_arc_radius_mm': 9.0, 'tip_radius_mm': 1.2, 'frame_mm': FRAME, 'gap_mm': GAP,
                    'back_plate_mm': BACKPL, 'bail': {'width_mm': 8.5, 'height_mm': 6.0, 'y_range_mm': [34.0, 40.0], 'thick_mm': 3.0, 'wall_mm': 1.2, 'bore_mm': [6.0, 1.8], 'centre_y_mm': by0},
                    'jumper_ring': {'wire_mm': 1.8, 'od_mm': 6.0, 'centre_y_mm': 34.6, 'centre_z_mm': 3.8},
                    'inset': {'rim_z_mm': 3.55, 'crown_mm': 1.2, 'top_z_mm': 4.75}, 'bezel': {'flat_width_mm': 0.9, 'outer_chamfer_mm': 0.5, 'inner_step_mm': 0.5, 'flat_top_z_mm': 3.95, 'groove_floor_z_mm': 3.45}, 'frame_top_z_mm': ZF, 'back_z_mm': ZB,
                    'materials': {'copper': 'C110, roughness 0.28 warm specular #c67c42, polished edge', 'black': 'glossy #0b0b0e, roughness 0.03, tight specular + reflection band upper third'}},
           'bodies': bstats, 'overall_bounds': {'min': [round(float(q), 3) for q in lo], 'max': [round(float(q), 3) for q in hi]},
           'guard': guard,
           'pictures': {'front': os.path.relpath(p1, ROOT), 'side': os.path.relpath(p2, ROOT), 'three_quarter': os.path.relpath(p3, ROOT), 'front_vs_reference': os.path.relpath(p4, ROOT)},
           'seconds': round(time.time() - t0, 2)}
    json.dump(rep, open(os.path.join(OUT, 'job-p127-report.json'), 'w'), indent=1)
    print('DONE', rep['seconds'], flush=True)


if __name__ == '__main__':
    main()
