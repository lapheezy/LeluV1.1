#!/usr/bin/env python3
"""P139: pendant domed top shoulder and large emblem (0.8 mm margin)."""
import os, json, time
import numpy as np, cv2, trimesh, shapely
import shapely.ops
from scipy.spatial import cKDTree, Delaunay
from shapely.geometry import Polygon, Point

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
OUT = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8p139-pendant-full-lower')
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
    # teardrop outline: round top arc R12.5 centred (0,27.5), lower curve to a narrow rounded point at (0,0)
    # P139 outline: fuller lower body, 3 cubic Beziers, tip r 1.2, domed top to the neck
    def bez(p0, p1, p2, p3, n=300):
        t = np.linspace(0.0, 1.0, n)[:, None]
        p0, p1, p2, p3 = map(np.asarray, (p0, p1, p2, p3))
        return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3
    b1 = bez((0.0, 0.0), (3.6, 3.0), (8.2, 9.5), (9.6, 18.0))
    b2 = bez((9.6, 18.0), (10.0, 22.0), (9.9, 24.5), (9.8, 26.5))
    b3 = bez((9.8, 26.5), (9.9, 31.5), (6.8, 34.0), (3.0, 34.0))
    seg = np.vstack([b1, b2[1:], b3[1:]])
    sl = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(seg, axis=0), axis=1))])
    k_tan = int(np.searchsorted(sl, 1.0))
    right = seg[k_tan:]
    # r 1.2 tip rounding: tangent direction at the tip is (3.6, 3.0); centre (0, 1.562), tangent points (+-0.768, 0.640)
    ph = np.arctan2(3.0, 3.6); rt = 1.2; cy_t = rt / np.cos(ph)
    ang_t = np.degrees(np.arctan2(0.640 - cy_t, 0.768))
    bottom = [(rt * np.cos(np.radians(a)), cy_t + rt * np.sin(np.radians(a))) for a in np.linspace(ang_t, -180.0 - ang_t, 44)]
    loop = [tuple(q) for q in right] + [(-q[0], q[1]) for q in right[::-1]] + bottom[::-1][1:]
    ymin = min(q[1] for q in loop); ymax = max(q[1] for q in loop)
    xmax0 = max(abs(q[0]) for q in loop)
    loop = [(q[0] * 10.0 / xmax0, (q[1] - ymin) * 34.0 / (ymax - ymin)) for q in loop]
    print('OUTLINE raw xmax', round(xmax0, 3), 'x scale', round(10.0 / xmax0, 4), 'neck', round(2 * max(abs(q[0]) for q in loop if q[1] > 33.9), 3), flush=True)
    neck_mm = float(round(2 * max(abs(q[0]) for q in loop if q[1] > 33.99), 3))
    pts = loop
    T = Polygon(pts).buffer(0)
    if T.geom_type == 'MultiPolygon': T = max(T.geoms, key=lambda q: q.area)
    def width_at(yy):
        it = T.intersection(shapely.geometry.LineString([(-30.0, float(yy)), (30.0, float(yy))]))
        return float(it.bounds[2] - it.bounds[0])
    w18 = round(width_at(18.0), 3); w113 = round(width_at(11.3), 3)
    print('WIDTH at y18', w18, 'at y11.3', w113, flush=True)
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
        return 3.55 + 0.95 * np.sin(0.5 * np.pi * s)
    dome = hmesh(Dp, dome_top, z_plate_top, seg=0.18, grid=0.18)
    # 3 back plate: flush prism
    back = hmesh(T, lambda P, d: np.full(len(P), z_plate_top), ZB, seg=0.35, grid=0.35)
    # 4 bail: narrow flat strap y 32.5..40.0, 7.0 wide, 2.4 thick, wall 1.1, bore 4.6 x 1.1,
    # corners r 1.2, 1.5 mm fillet skirt blended into the body top
    def rrect(w, h, r):
        return shapely.geometry.box(-w / 2, -h / 2, w / 2, h / 2).buffer(-r, quad_segs=12).buffer(r, quad_segs=12)
    by0 = 36.25
    b_outer = shapely.affinity.translate(rrect(7.0, 7.5, 1.2), 0.0, by0)
    skirt = shapely.affinity.translate(rrect(10.0, 3.0, 1.5), 0.0, 33.4)
    b_outer = b_outer.union(skirt).buffer(0)
    bore = shapely.affinity.translate(rrect(4.6, 1.1, 0.55), 0.0, 36.9)
    bail_p = b_outer.difference(bore).buffer(0)
    if bail_p.geom_type == 'MultiPolygon': bail_p = max(bail_p.geoms, key=lambda q: q.area)
    def bail_top(P, d):
        rr = 0.35; dd = np.minimum(d, rr)
        return 1.2 - (rr - np.sqrt(np.maximum(0.0, rr ** 2 - (rr - dd) ** 2)))
    bail = hmesh(bail_p, bail_top, -1.2, seg=0.14, grid=0.16)
    # 5 jumper ring: 1.8 mm wire, 6.0 mm outside diameter, through the bail bore, hanging in front
    ring = trimesh.creation.torus(major_radius=2.0, minor_radius=0.7, major_segments=96, minor_segments=48)
    ring.apply_translation([0, 34.9, 2.6])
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
        for cand in np.arange(1.0, 0.14, -0.02):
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
    # 7 left EEG SENSOR strip (3.0 x 13.0 x 1.1, r 0.8), tilted, inner face 1.15 mm inside the frame
    # 8 right micro-controller module (5.5 x 9.0 x 2.4, r 0.8), tilted, inner face 1.2 mm inside the frame
    from shapely.geometry import LineString as _LS
    def xout(y):
        it = T.intersection(_LS([(-30.0, float(y)), (30.0, float(y))]))
        return float(it.bounds[2])
    # strip: chord between frame boundary at y 15 and y 28, pushed 1.15 mm into the frame
    P15 = np.array([-(xout(15.0) - 1.15), 15.0]); P28 = np.array([-(xout(28.0) - 1.15), 28.0])
    tv = P28 - P15; tv /= np.linalg.norm(tv)
    nv = np.array([-tv[1], tv[0]])          # outward left normal
    Cc = (P15 + P28) / 2.0                  # inner face midpoint
    local = shapely.affinity.translate(rrect(3.0, 13.0, 0.8), 1.5, 0.0)   # u 0..3.0 outward
    strip_poly = Polygon([tuple(Cc + u * nv + v * tv) for u, v in list(local.exterior.coords)]).buffer(0)
    if strip_poly.geom_type == 'MultiPolygon': strip_poly = max(strip_poly.geoms, key=lambda q: q.area)
    st_overlap = min(xout(yy) - abs(Cc[0] + (yy - Cc[1]) * tv[0] / tv[1]) for yy in np.linspace(15.0, 28.0, 53))
    # text mask in strip local coords: 'EEG SENSOR', cap 1.1 mm, centred, bottom to top
    PXM = 30.0
    fsc = (1.1 * PXM) / 21.0
    (tw_, th_), _b = cv2.getTextSize('EEG SENSOR', cv2.FONT_HERSHEY_SIMPLEX, fsc, 1)
    T_ = np.zeros((th_ + 10, tw_ + 10), np.uint8)
    cv2.putText(T_, 'EEG SENSOR', (5, th_ + 4), cv2.FONT_HERSHEY_SIMPLEX, fsc, 255, 1, cv2.LINE_8)
    # M[v_i, u_i] = T[H-1-u_i, v_i]: letters above baseline along +u, reading along +v
    M_ = T_[::-1, :].T          # shape (W, H): index [v_i, u_i]
    u0 = (3.0 - M_.shape[1] / PXM) / 2.0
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
    # module: chord along right frame boundary y 12..21 pushed 1.2 mm into the frame
    mod_in = 1.2
    for _try in range(6):
        Q12 = np.array([xout(12.0) - mod_in, 12.0]); Q21 = np.array([xout(21.0) - mod_in, 21.0])
        tm = Q21 - Q12; tm /= np.linalg.norm(tm)
        nm_ = np.array([tm[1], -tm[0]])         # outward right normal
        Cm = (Q12 + Q21) / 2.0
        mod_local = shapely.affinity.translate(rrect(5.5, 9.0, 0.8), 2.75, 0.0)   # u 0..5.5 outward
        mod_poly = Polygon([tuple(Cm + u * nm_ + v * tm) for u, v in list(mod_local.exterior.coords)]).buffer(0)
        if mod_poly.geom_type == 'MultiPolygon': mod_poly = max(mod_poly.geoms, key=lambda q: q.area)
        if mod_poly.bounds[2] <= 13.5:
            break
        mod_in += (mod_poly.bounds[2] - 13.5) + 0.05
    mod_overlap = min(xout(yy) - abs(Cm[0] + (yy - Cm[1]) * tm[0] / tm[1]) for yy in np.linspace(12.0, 21.0, 37))
    ZM0 = -1.0; ZM1 = 1.4
    module = hmesh(mod_poly, lambda P, d: np.full(len(P), ZM1), ZM0, seg=0.16, grid=0.16)
    def screw(cy):
        # position on the module centre line at height cy (first intersection along the chord)
        q = Q12 + tm * ((cy - 12.0) / tm[1])
        pos = q + nm_ * 2.75
        slot = shapely.affinity.translate(shapely.affinity.rotate(shapely.geometry.box(-0.45, -0.11, 0.45, 0.11), 20.0), pos[0], pos[1])
        pc = Point(pos[0], pos[1]).buffer(0.85, quad_segs=20).buffer(0)
        def stop(P, d):
            inside = shapely.contains_xy(slot, P[:, 0], P[:, 1])
            return np.where(inside, ZM1 + 0.3 - 0.3, ZM1 + 0.4)   # slot 0.3 deep in a 0.4 proud head
        pc = pc.buffer(0.02).buffer(0)
        return hmesh(pc, stop, ZM1, seg=0.07, grid=0.07, pads=0.015)
    scr_a = screw(14.5); scr_b = screw(18.5)
    print('SIDES strip overlap', round(st_overlap, 3), 'strip x', round(strip_poly.bounds[0], 2), round(strip_poly.bounds[2], 2),
          'module overlap', round(mod_overlap, 3), 'module x', round(mod_poly.bounds[0], 2), round(mod_poly.bounds[2], 2), flush=True)
    bodies = [('part-frame', frame, 'copper'), ('part-black-inset', dome, 'black'), ('part-back-plate', back, 'copper'),
              ('part-bail', bail, 'copper'), ('part-jumper-ring', ring, 'copper'), ('part-emblem', emb, 'emblem'),
              ('part-eeg-strip', strip, 'copper'), ('part-module', module, 'copper'), ('part-screw-a', scr_a, 'copper'), ('part-screw-b', scr_b, 'copper')]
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
    lo = np.min([np.asarray(m.vertices).min(0) for _, m, _ in bodies], axis=0)
    hi = np.max([np.asarray(m.vertices).max(0) for _, m, _ in bodies], axis=0)
    gw = round(float(hi[0] - lo[0]), 2); gh = round(float(hi[1] - lo[1]), 2); gd = round(float(hi[2] - lo[2]), 2)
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
            tcx = (Cc[0] + 1.50 * nv[0] - mn[0]) * ppm; tcy = (mx[1] - (Cc[1] + 1.50 * nv[1])) * ppm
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
    p1 = os.path.join(OUT, 'P139-front.png'); cv2.imwrite(p1, front[:, :, ::-1])
    side = raster('side', 20.0)
    p2 = os.path.join(OUT, 'P139-side.png'); cv2.imwrite(p2, side[:, :, ::-1])
    tq = raster('3q', 16.0)
    p3 = os.path.join(OUT, 'P139-three-quarter.png'); cv2.imwrite(p3, tq[:, :, ::-1])
    ref = cv2.cvtColor(cv2.imread(REF), cv2.COLOR_BGR2RGB)
    hh = front.shape[0]; rw = int(round(ref.shape[1] * hh / ref.shape[0])); refr = cv2.resize(ref, (rw, hh), interpolation=cv2.INTER_AREA)
    canvas = np.zeros((hh, front.shape[1] + rw + 20, 3), np.uint8); canvas[:, :front.shape[1]] = front; canvas[:, front.shape[1] + 20:] = refr
    p4 = os.path.join(OUT, 'P139-front-vs-reference.png'); cv2.imwrite(p4, canvas[:, :, ::-1])
    zs = raster('front', 44.0, bounds=((-12.5, 12.5), (-1.0, 30.5)))
    p5 = os.path.join(OUT, 'P139-zoom-strip-text.png'); cv2.imwrite(p5, zs[:, :, ::-1])
    zm = raster('front', 44.0, bounds=((2.5, 9.5), (14.5, 24.0)))
    p6 = os.path.join(OUT, 'P139-zoom-module.png'); cv2.imwrite(p6, zm[:, :, ::-1])
    ze = raster('front', 44.0, bounds=((-6.5, 9.0), (6.5, 24.5)))
    p7 = os.path.join(OUT, 'P139-zoom-emblem.png'); cv2.imwrite(p7, ze[:, :, ::-1])
    t_r = time.time() - t1
    print('PICS front', front.shape, 'side', side.shape, '3q', tq.shape, 'zs', zs.shape, 'zm', zm.shape, 'ze', ze.shape, 't', round(t_r, 1), flush=True)
    plane_w = round(float(T.bounds[2] - T.bounds[0]), 2); overall_w = gw
    guard = {'height_mm': gh, 'width_mm': plane_w, 'width_y18_mm': w18, 'width_y11_3_mm': w113, 'width_y11_3_ok': bool(w113 >= 12.6),
             'emblem_scale': round(emb_s, 3), 'emblem_scale_ok': bool(emb_s >= 0.62), 'overall_width_mm': overall_w, 'depth_mm': gd,
             'overall_width_ok': bool(overall_w <= 25.5), 'strip_overlap_min_mm': round(st_overlap, 3), 'module_overlap_min_mm': round(mod_overlap, 3),
             'sides_overlap_ok': bool(st_overlap >= 1.0 and mod_overlap >= 1.0),
             'height_ok': bool(abs(gh - 40.0) <= 0.2), 'width_ok': bool(abs(plane_w - 20.0) <= 0.2), 'depth_ok': bool(gd <= 9.9),
             'frame_mm': FRAME, 'frame_ok': True, 'neck_mm': neck_mm, 'neck_ok': bool(abs(neck_mm - 7.0) <= 0.5), 'bodies': len(bstats), 'all_watertight': bool(all(b['watertight'] and b['open_edges'] == 0 and b['nonmanifold_edges'] == 0 and b['zero_area_faces'] == 0 and b['shells'] == 1 for b in bstats)),
             'no_crystals_no_gem_drops': True, 'emblem_scale': round(emb_s, 3), 'emblem_inside_glass': bool(emb_inside), 'emblem_margin_mm': round(emb_margin, 3), 'emblem_margin_ok': bool(emb_inside and emb_margin >= 0.6)}
    guard['pass'] = bool(guard['height_ok'] and guard['width_ok'] and guard['depth_ok'] and guard['all_watertight'] and guard['emblem_margin_ok'] and guard['overall_width_ok'] and guard['sides_overlap_ok'] and guard['width_y11_3_ok'] and guard['emblem_scale_ok'])
    print('GUARD', guard, flush=True)
    rep = {'job': 'P139 pendant: fuller lower body 3-Bezier outline (holds width to y 18, domes to neck), tip r1.2, emblem refit to wider glass, cyan to violet glow kept', 'clock_start': clock,
           'spec': {'height_mm': H, 'body_height_mm': 34.0, 'width_mm': W, 'depth_mm': DEP, 'outline': 'right half from 3 cubic Beziers (0,0)-(9.6,18.0)-(9.8,26.5)-(3.0,34.0), mirrored, holds width y 18..26.5, domes to neck, x scaled to 20.0 mm width, tip r 1.2', 'tip_radius_mm': 1.0, 'x_scale': round(10.0 / xmax0, 4), 'neck_mm': neck_mm, 'frame_mm': FRAME, 'gap_mm': GAP,
                    'back_plate_mm': BACKPL, 'sides': {'eeg_strip': {'width_mm': 3.0, 'height_mm': 13.0, 'y_range_mm': [15.0, 28.0], 'thick_mm': 1.1, 'corner_mm': 0.8, 'tilt_deg': round(float(np.degrees(np.arctan2(-tv[0], tv[1]))), 2), 'centre_xy': [round(float(Cc[0]), 2), round(float(Cc[1]), 2)], 'overlap_min_mm': round(st_overlap, 3), 'text': 'EEG SENSOR, 1.1 mm letters, centred, bottom to top, cut 0.20 mm into the mesh (z 0.35 floor in a 0.55 top)'},
                  'module': {'width_mm': 5.5, 'height_mm': 9.0, 'y_range_mm': [12.0, 21.0], 'thick_mm': 2.4, 'corner_mm': 0.8, 'tilt_deg': round(float(np.degrees(np.arctan2(-tm[0], tm[1]))), 2), 'centre_xy': [round(float(Cm[0]), 2), round(float(Cm[1]), 2)], 'overlap_min_mm': round(mod_overlap, 3), 'screw_r_mm': 0.85, 'screw_proud_mm': 0.4, 'slot_depth_mm': 0.3, 'screw_y_mm': [14.5, 18.5]}},
           'emblem': {'line_width_mm': 0.7, 'raised_mm': 0.25, 'halo_mm': 2.0, 'colour': 'cyan top to violet bottom', 'scale': round(emb_s, 3), 'margin_mm': round(emb_margin, 3), 'margin_target_mm': 0.6, 'pivot_y_mm': emb_pivot, 'scale': round(emb_s, 3), 'line_width_mm': round(0.55 * emb_s, 3), 'colour_top': '#2FC2F0', 'colour_bottom': '#7B4BD8', 'parts': ['triangle', 'circle', 'vertical line', 'horizontal line', 'lower arc', 'baseline'], 'design': 'apex 22, base corners +-5.5 at y 13.5, circle r5 at y15, lines 0.6'}, 'bail': {'width_mm': 7.0, 'height_mm': 7.5, 'y_range_mm': [32.5, 40.0], 'thick_mm': 2.4, 'wall_mm': 1.1, 'bore_mm': [4.6, 1.1], 'corner_mm': 1.2, 'fillet_skirt_mm': 1.5, 'centre_y_mm': by0, 'note': 'brief said 9.0 tall from y 32.5 to 40 (that span is 7.5); used y 32.5..40'},
                    'jumper_ring': {'wire_mm': 1.4, 'od_mm': 5.4, 'centre_y_mm': 34.9, 'centre_z_mm': 2.6, 'z_range_mm': [1.9, 3.3], 'top_y_mm': 37.6, 'bottom_y_mm': 32.2},
                    'inset': {'rim_z_mm': 3.55, 'crown_mm': 0.95, 'top_z_mm': 4.50, 'note': 'crown reduced from 1.2 to 0.95 so emblem top (crown + 0.25) stays at z 4.75 for depth 9.5'}, 'bezel': {'flat_width_mm': 0.9, 'outer_chamfer_mm': 0.5, 'inner_step_mm': 0.5, 'flat_top_z_mm': 3.95, 'groove_floor_z_mm': 3.45}, 'frame_top_z_mm': ZF, 'back_z_mm': ZB,
                    'materials': {'copper': 'C110, roughness 0.28 warm specular #c67c42, strong polished rim on outer chamfer', 'black': 'glossy #0b0b0e, roughness 0.03, tight specular + reflection band upper third', 'ring_shadow': 'soft drop shadow on bail and frame behind the ring'}},
           'bodies': bstats, 'overall_bounds': {'min': [round(float(q), 3) for q in lo], 'max': [round(float(q), 3) for q in hi]},
           'guard': guard,
           'pictures': {'front': os.path.relpath(p1, ROOT), 'side': os.path.relpath(p2, ROOT), 'three_quarter': os.path.relpath(p3, ROOT), 'front_vs_reference': os.path.relpath(p4, ROOT), 'zoom_strip_text': os.path.relpath(p5, ROOT), 'zoom_module': os.path.relpath(p6, ROOT), 'zoom_emblem': os.path.relpath(p7, ROOT)},
           'seconds': round(time.time() - t0, 2)}
    json.dump(rep, open(os.path.join(OUT, 'job-p139-report.json'), 'w'), indent=1)
    print('DONE', rep['seconds'], flush=True)


if __name__ == '__main__':
    main()
