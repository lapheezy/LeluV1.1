#!/usr/bin/env python3
"""D121: D120 net and parts plus waist buckle bulges to x=+-192, pads clipped to the new outline as Voronoi cells from the real hole centres.

Mask right half -> outline C and hole centres P, both mirrored about x=0.
Voronoi cells of P clipped to C, each shrunk 11 mm -> holes (bands ~22 mm).
Gel = C - holes. Gentle 3 mm SDF blur + 0.5 mm level set, 12 mm panel with
6 mm rounded lips, one watertight body.
"""
import os, json, time, hashlib
import numpy as np, cv2, trimesh, shapely
from shapely.geometry import Polygon, Point, box as sbox
from shapely.ops import unary_union, split
from scipy.spatial import Delaunay

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
OUT = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d121-vest-buckle-bulge')
os.makedirs(OUT, exist_ok=True)
MASKP = os.path.join(ROOT, 'docs/missions/h1-58/reference/lelu-vest-mask-clean.png')
REF = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d64/ref/front-crop.png')
W = 405.0; TH = 12.0; RR = 6.0; SHRINK = 11.0; BLUR_MM = 3.0; LEVEL_MM = 0.5
BG = np.array([122, 122, 122], float)
GEL_BASE = np.array([142, 203, 18], float); GEL_DARK = np.array([40, 84, 5], float); HILITE = np.array([240, 255, 192], float)


def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def halfplane(a, b, big=2000.0):
    """Region closer to a than to b."""
    a = np.asarray(a, float); b = np.asarray(b, float)
    d = b - a; mid = 0.5 * (a + b)
    n = d / np.linalg.norm(d)
    t = np.array([-n[1], n[0]])
    p1 = mid + t * big; p2 = mid - t * big
    poly = Polygon([p1, p1 - n * big, p2 - n * big, p2])
    return poly.buffer(0)


def main():
    t0 = time.time(); clock = time.strftime('%FT%TZ', time.gmtime())
    im = cv2.imread(MASKP, 0)
    g = im[:, im.shape[1] // 2:]
    gel1 = (g > 128).astype(np.uint8)
    H0, W0 = gel1.shape
    # mirror axis: median row centre of the gel
    cents = []
    for r in range(H0):
        c = np.where(gel1[r])[0]
        if len(c) > 300:
            cents.append(0.5 * (c.min() + c.max()))
    ax = float(np.median(cents))
    # outer outline of full mask (filled) and hole contours
    cnts, hier = cv2.findContours(gel1 * 255, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    outers = [(i, cv2.contourArea(c), c) for i, c in enumerate(cnts) if hier[0][i][3] == -1]
    oi, oa, oc = max(outers, key=lambda q: q[1])
    outer_px = Polygon(oc[:, 0, :].astype(float)).buffer(0)
    if outer_px.geom_type == 'MultiPolygon':
        outer_px = max(outer_px.geoms, key=lambda q: q.area)
    holes_px = []
    k = hier[0][oi][2]
    while k != -1:
        ar = cv2.contourArea(cnts[k])
        if ar > 20:
            c = cnts[k][:, 0, :].astype(float)
            holes_px.append((k, ar, c))
        k = hier[0][k][0]
    # right half only: clip outline to x >= ax, mirror about ax; hole centres with x > ax, mirrored
    right = outer_px.intersection(sbox(ax, -10, W0 + 10, H0 + 10))
    def mir_x(poly, axis):
        pts = np.asarray(poly.exterior.coords)
        return Polygon(np.column_stack([2 * axis - pts[:, 0], pts[:, 1]])).buffer(0)
    C_px = unary_union([right, mir_x(right, ax)]).buffer(0)
    if C_px.geom_type == 'MultiPolygon':
        C_px = max(C_px.geoms, key=lambda q: q.area)
    centres_px = []
    for k, ar, c in holes_px:
        cx, cy = c[:, 0].mean(), c[:, 1].mean()
        if cx > ax + 2:
            centres_px.append((cx, cy))
    P_px = []
    for cx, cy in centres_px:
        P_px.append((cx, cy)); P_px.append((2 * ax - cx, cy))
    # mm frame: centre x=0, y up, scale so widest point is 405.0 mm
    minx, miny, maxx, maxy = C_px.bounds
    S = W / (maxx - minx)
    def to_mm(x, y):
        return ((np.asarray(x) - ax) * S, (maxy - np.asarray(y)) * S)
    def poly_mm(p):
        pts = np.asarray(p.exterior.coords)
        return Polygon(np.column_stack(to_mm(pts[:, 0], pts[:, 1]))).buffer(0)
    C = poly_mm(C_px)
    P = [tuple(to_mm(cx, cy)) for cx, cy in P_px]
    print('CENTRES right', len(centres_px), 'mirrored total', len(P), 'C area', round(C.area, 1), 'bounds', [round(v, 1) for v in C.bounds], flush=True)
    # D115 ONLY CHANGE: outline above 0.62 H from the hand-set right-half curve (H frame), mirrored
    from shapely.geometry import LineString
    HB = C.bounds[1]; hmax = C.bounds[3]; H = hmax - HB
    YS = 0.62 * H
    shf = [(0.00,0.856),(44,0.872),(85,0.888),(118,0.910),(144,0.928),(170,0.936),(195,0.928),(213,0.900)]
    SH = [(x, HB + f * H) for x, f in shf]
    lower = C.intersection(sbox(-400, -400, 400, YS))
    sec = C.intersection(LineString([(-400, YS), (400, YS)]))
    xm = float(max(sec.bounds[2], -sec.bounds[0]))
    # smooth blend from last curve point (213, 0.840H) to the mask armhole edge at 0.62H
    p0 = np.array([213.0, SH[-1][1]]); p2 = np.array([xm, YS]); p1 = np.array([214.0, 0.5 * (SH[-1][1] + YS) + 22.0]); p3 = np.array([xm + 3.0, YS + 0.35 * (SH[-1][1] - YS)])
    arm = []
    for t in np.linspace(0, 1, 16)[1:]:
        q = (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p3 + t ** 3 * p2
        arm.append(tuple(q))
    rh = [tuple(q) for q in SH] + arm
    full = rh + [(-x, y) for x, y in rh[::-1]]
    upper = Polygon(full).buffer(0)
    C_new = unary_union([lower, upper]).buffer(0)
    if C_new.geom_type == 'MultiPolygon':
        C_new = max(C_new.geoms, key=lambda q: q.area)
    print('H', round(H, 1), 'split_y', round(YS, 1), 'curve', [(round(a, 1), round(b, 1)) for a, b in SH], 'mask x at split', round(xm, 1), flush=True)
    print('OUTLINE before', [round(v, 1) for v in C.bounds], 'after', [round(v, 1) for v in C_new.bounds], flush=True)
    C = C_new
    # 2-3. Voronoi cells clipped to C, each shrunk 11 mm
    cells = []
    for i, p in enumerate(P):
        cell = C
        for j, q in enumerate(P):
            if i == j:
                continue
            cell = cell.intersection(halfplane(p, q))
            if cell.is_empty:
                break
        cells.append(cell)
    holes = []; dropped = []
    for i, cell in enumerate(cells):
        if cell.is_empty:
            dropped.append({'index': i, 'centre': [round(P[i][0], 1), round(P[i][1], 1)], 'reason': 'empty cell'})
            continue
        sh = cell.buffer(-SHRINK, join_style=1, quad_segs=8)
        if sh.is_empty or sh.area < 5.0:
            dropped.append({'index': i, 'centre': [round(P[i][0], 1), round(P[i][1], 1)], 'reason': 'cell vanished after 11 mm shrink', 'cell_area': round(cell.area, 1)})
            continue
        if sh.geom_type == 'MultiPolygon':
            sh = max(sh.geoms, key=lambda q: q.area)
        holes.append(sh)
    print('VORONOI cells', len(cells), 'holes kept', len(holes), 'dropped', len(dropped), flush=True)
    gel = C
    for h in holes:
        gel = gel.difference(h)
    gel = gel.buffer(0)
    if gel.geom_type == 'MultiPolygon':
        gel = max(gel.geoms, key=lambda q: q.area)
    # D121: waist buckle bulges fused into the body (half-oval to x=+-192 at 0.36H, 84 mm tall, 60 mm blend)
    from shapely.geometry import LineString as _LS
    Xin_b = (C.bounds[2] - C.bounds[0]) / W
    yB_b = float(gel.bounds[1]) + 0.36 * 519.5
    XT = 192.0 * Xin_b          # pre-rescale x for final 192 mm
    HWH = 42.0; BLEND = 60.0
    def xout(y):
        sec = C.intersection(_LS([(0, y), (400, y)]))
        return float(sec.bounds[2]) if not sec.is_empty else 150.0
    ys = np.linspace(yB_b - HWH - BLEND, yB_b + HWH + BLEND, 121)
    right_edge = []
    for y in ys:
        if yB_b - HWH <= y <= yB_b + HWH:
            xr = XT
        elif y > yB_b + HWH:
            t = min((y - (yB_b + HWH)) / BLEND, 1.0); s_ = t * t * (3 - 2 * t)
            xr = XT + (xout(y) - XT) * s_
        else:
            t = min(((yB_b - HWH) - y) / BLEND, 1.0); s_ = t * t * (3 - 2 * t)
            xr = XT + (xout(y) - XT) * s_
        right_edge.append((max(xr, xout(y) - 1.0), y))
    left_edge = [(xout(y) - 8.0, y) for y in ys]
    bR = Polygon(left_edge + right_edge[::-1]).buffer(0)
    bR = bR.buffer(-8.0, quad_segs=8).buffer(8.0, quad_segs=8)
    bR = bR.buffer(0)
    bL = shapely.affinity.scale(bR, xfact=-1.0, yfact=1.0, origin=(0, 0))
    bulge_union = unary_union([bR, bL]).buffer(0)
    print('BULGE pre bounds R', [round(v, 1) for v in bR.bounds], 'target x', round(XT, 1), flush=True)
    C = unary_union([C, bulge_union]).buffer(0)
    if C.geom_type == 'MultiPolygon':
        C = max(C.geoms, key=lambda q: q.area)
    gel = unary_union([gel, bulge_union]).buffer(0)
    # D118: five gel pads fused into the gel, filling holes under the parts
    Hw = 519.5; yb = float(gel.bounds[1]); ztop = 6.0
    def rrect(w, h, r):
        return sbox(-w / 2, -h / 2, w / 2, h / 2).buffer(-r, quad_segs=8).buffer(r, quad_segs=8)
    holes_union = unary_union(holes) if holes else Polygon()
    PADSPEC = []
    Xin = (C.bounds[2] - C.bounds[0]) / W  # pads are in the pre-rescale frame; convert final-frame x back
    def mkpad(name, poly0, cx, cy, foot, base_w, base_h, kind):
        cx = cx * Xin
        ft = shapely.affinity.translate(foot, cx, cy)
        ov = ft.intersection(holes_union).area
        enlarged = False
        if name.startswith('buckle'):
            enlarged = True
            poly0 = unary_union([rrect(base_w + 6.0, base_h + 6.0, 10.0), sbox(-(base_w + 6.0) / 2, -base_h / 2 - 6.0 - 20.0, (base_w + 6.0) / 2, -base_h / 2 + 2.0)]).buffer(0)
        elif ov > 0.05:
            enlarged = True
            poly0 = rrect(base_w + 6.0, base_h + 6.0, 10.0) if kind == 'rect' else Point(0, 0).buffer(37.0 + 3.0, quad_segs=32)
        poly = shapely.affinity.translate(poly0, cx, cy)
        poly = poly.buffer(-20.0, quad_segs=8).buffer(20.0, quad_segs=8)
        poly = poly.intersection(C).buffer(0)
        if poly.geom_type == 'MultiPolygon':
            poly = max(poly.geoms, key=lambda q: q.area)
        PADSPEC.append({'name': name, 'centre': [round(cx, 1), round(cy, 1)], 'base_size': [base_w, base_h], 'enlarged_by_6mm': enlarged,
                        'hole_overlap_before': round(float(ov), 1), 'bounds_mm': [round(v, 1) for v in poly.bounds]})
        return poly
    yM = yb + 0.60 * Hw; yD = yb + 0.80 * Hw; yB = yb + 0.36 * Hw
    pad_polys = []
    pad_polys.append(mkpad('centre', rrect(64.0, 140.0, 10.0), 0.0, yM, rrect(44.0, 112.0, 12.0), 64.0, 140.0, 'rect'))
    for side, sx in [('R', 120.0), ('L', -120.0)]:
        pad_polys.append(mkpad('disc_' + side, Point(0, 0).buffer(37.0, quad_segs=32), sx, yD, Point(0, 0).buffer(30.0, quad_segs=32), 74.0, 74.0, 'disc'))
    foot_b = unary_union([rrect(34.0, 66.0, 8.0), sbox(-7.0, -53.0, 7.0, -31.0)]).buffer(0)
    for side, sx in [('R', 168.0), ('L', -168.0)]:
        pad_polys.append(mkpad('buckle_' + side, rrect(52.0, 84.0, 10.0), sx, yB, foot_b, 52.0, 84.0, 'rect'))
    pad_union = unary_union(pad_polys).buffer(0)
    PAD_OUTSIDE = float(pad_union.difference(C).area)
    print('PAD outside outline mm2', round(PAD_OUTSIDE, 4), flush=True)
    gel = unary_union([gel, pad_union]).buffer(0)
    if gel.geom_type == 'MultiPolygon':
        gel = max(gel.geoms, key=lambda q: q.area)
    print('PADS', [(p['name'], p['centre'], 'enlarged' if p['enlarged_by_6mm'] else 'base', p['hole_overlap_before']) for p in PADSPEC], flush=True)

    # 5. gentle smoothing: rasterize gel at 0.5 mm/px, SDF, 3 mm blur, 0.5 mm level set
    RES = 0.5
    gminx, gminy, gmaxx, gmaxy = gel.bounds
    Wp = int(np.ceil((gmaxx - gminx) / RES)) + 8; Hp = int(np.ceil((gmaxy - gminy) / RES)) + 8
    img = np.zeros((Hp, Wp), np.uint8)
    def to_px(poly):
        pts = np.asarray(poly.exterior.coords)
        return np.column_stack([(pts[:, 0] - gminx) / RES + 4, (gmaxy - pts[:, 1]) / RES + 4]).astype(np.int32)
    cv2.fillPoly(img, [to_px(gel)], 1)
    for r in gel.interiors:
        cv2.fillPoly(img, [to_px(Polygon(r))], 0)
    din = cv2.distanceTransform(img, cv2.DIST_L2, 5); dout = cv2.distanceTransform(1 - img, cv2.DIST_L2, 5)
    sdf = (din - dout) * RES
    sdf_s = cv2.GaussianBlur(sdf, (0, 0), BLUR_MM / RES)
    lvl = (sdf_s > LEVEL_MM).astype(np.uint8)
    cnts2, hier2 = cv2.findContours(lvl, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    out2 = [(i, cv2.contourArea(c), c) for i, c in enumerate(cnts2) if hier2[0][i][3] == -1]
    oi2, oa2, oc2 = max(out2, key=lambda q: q[1])
    def px_to_mm(c):
        pts = c[:, 0, :].astype(float)
        return Polygon(np.column_stack([(pts[:, 0] - 4) * RES + gminx, gmaxy - (pts[:, 1] - 4) * RES])).buffer(0)
    C2 = px_to_mm(oc2)
    if C2.geom_type == 'MultiPolygon':
        C2 = max(C2.geoms, key=lambda q: q.area)
    holes2 = []
    k = hier2[0][oi2][2]
    while k != -1:
        ar = cv2.contourArea(cnts2[k]) * RES * RES
        if ar > 5.0:
            q = px_to_mm(cnts2[k])
            if q.geom_type == 'Polygon' and C2.contains(q.representative_point()):
                holes2.append(q)
        k = hier2[0][k][0]
    mask = C2
    for q in holes2:
        mask = mask.difference(q)
    mask = mask.buffer(0)
    if mask.geom_type == 'MultiPolygon':
        mask = max(mask.geoms, key=lambda q: q.area)
    # rescale to exactly 405.0 mm and centre on x=0
    mb = mask.bounds
    S2 = W / (mb[2] - mb[0]); cx2 = 0.5 * (mb[0] + mb[2])
    def fix(poly):
        pts = np.asarray(poly.exterior.coords)
        ext = np.column_stack([(pts[:, 0] - cx2) * S2, pts[:, 1]])
        ints = []
        for r in poly.interiors:
            rp = np.asarray(r.coords)
            ints.append(np.column_stack([(rp[:, 0] - cx2) * S2, rp[:, 1]]))
        return Polygon(ext, ints).buffer(0)
    mask = fix(mask)
    if mask.geom_type == 'MultiPolygon':
        mask = max(mask.geoms, key=lambda q: q.area)
    # enforce exact mirror symmetry: intersect with its own mirror image
    def mirror_poly(poly):
        pts = np.asarray(poly.exterior.coords)
        ext = np.column_stack([-pts[:, 0], pts[:, 1]])
        ints = [np.column_stack([-np.asarray(r.coords)[:, 0], np.asarray(r.coords)[:, 1]]) for r in poly.interiors]
        return Polygon(ext, ints).buffer(0)
    mask = mask.intersection(mirror_poly(mask)).buffer(0)
    if mask.geom_type == 'MultiPolygon':
        mask = max(mask.geoms, key=lambda q: q.area)
    mb2 = mask.bounds
    S3 = W / (mb2[2] - mb2[0]); cx3 = 0.5 * (mb2[0] + mb2[2])
    def fix2(poly):
        pts = np.asarray(poly.exterior.coords)
        ext = np.column_stack([(pts[:, 0] - cx3) * S3, pts[:, 1]])
        ints = [np.column_stack([(np.asarray(r.coords)[:, 0] - cx3) * S3, np.asarray(r.coords)[:, 1]]) for r in poly.interiors]
        return Polygon(ext, ints).buffer(0)
    mask = fix2(mask)
    if mask.geom_type == 'MultiPolygon':
        mask = max(mask.geoms, key=lambda q: q.area)
    n_holes = len(mask.interiors)
    def inw(poly, res=0.25):
        mnx, mny, mxx, mxy = poly.bounds
        Wq = int(np.ceil((mxx - mnx) / res)) + 16; Hq = int(np.ceil((mxy - mny) / res)) + 16
        imq = np.zeros((Hq, Wq), np.uint8)
        def tp(p):
            pts = np.asarray(p.exterior.coords)
            return np.column_stack([(pts[:, 0] - mnx) / res + 8, (mxy - pts[:, 1]) / res + 8]).astype(np.int32)
        cv2.fillPoly(imq, [tp(poly)], 1)
        return float(cv2.distanceTransform(imq, cv2.DIST_L2, 5).max()) * 2.0 * res
    ring_polys = [Polygon(r) for r in mask.interiors]
    widths = [round(inw(rp), 1) for rp in ring_polys]
    holes_open = int(sum(1 for w in widths if w >= 25.0))
    print('HOLES after pads: raw', n_holes, 'open >=25mm', holes_open, 'widths', sorted(widths), flush=True)
    print('SMOOTH level set outer', len(out2), 'holes', len(holes2), 'kept in mask', n_holes, 'area', round(mask.area, 1), flush=True)
    # symmetry check
    seg = shapely.segmentize(mask.boundary, 0.5)
    bpts = np.vstack([np.asarray(gg.coords)[:, :2] for gg in (seg.geoms if seg.geom_type == 'MultiLineString' else [seg])])
    from scipy.spatial import cKDTree
    d_sym = cKDTree(bpts).query(bpts * np.array([-1.0, 1.0]))[0]
    sym_max = float(d_sym.max())
    print('SYMMETRY max mm', round(sym_max, 4), flush=True)
    # 6. extrude 12 mm with 6 mm rounded lips
    def build_gel(mask):
        bnd = mask.boundary; sseg = shapely.segmentize(bnd, 1.2)
        geoms = list(sseg.geoms) if sseg.geom_type == 'MultiLineString' else [sseg]
        bp = np.vstack([np.asarray(gg.coords)[:, :2] for gg in geoms])
        mnx, mny, mxx, mxy = mask.bounds
        gx = np.arange(mnx + 0.75, mxx, 1.5); gy = np.arange(mny + 0.75, mxy, 1.5)
        X, Y = np.meshgrid(gx, gy); G = np.column_stack([X.ravel(), Y.ravel()])
        G = G[shapely.contains_xy(mask.buffer(-1.1), G[:, 0], G[:, 1])]
        P2 = np.vstack([bp, G]); key = np.round(P2 / 0.2).astype(int); _, idx = np.unique(key, axis=0, return_index=True)
        P2 = P2[np.sort(idx)]
        tri = Delaunay(P2).simplices
        c = P2[tri].mean(1); m1 = (P2[tri[:, 0]] + P2[tri[:, 1]]) / 2; m2 = (P2[tri[:, 1]] + P2[tri[:, 2]]) / 2; m3 = (P2[tri[:, 2]] + P2[tri[:, 0]]) / 2
        chk = np.vstack([c, m1, m2, m3]); ok = shapely.contains_xy(mask.buffer(0.03), chk[:, 0], chk[:, 1])
        f = tri[ok.reshape(4, -1).all(0)]
        t2 = P2[f]; area = (t2[:, 1, 0] - t2[:, 0, 0]) * (t2[:, 2, 1] - t2[:, 0, 1]) - (t2[:, 1, 1] - t2[:, 0, 1]) * (t2[:, 2, 0] - t2[:, 0, 0])
        f = f[area > 0.05]
        de = set()
        for i, j, kk in f:
            de.add((int(i), int(j))); de.add((int(j), int(kk))); de.add((int(kk), int(i)))
        bdir = np.array([(a, b) for a, b in de if (b, a) not in de], int)
        d = shapely.distance(bnd, shapely.points(P2[:, 0], P2[:, 1])); dd = np.minimum(d, RR)
        h = np.maximum(np.sqrt(np.maximum(0.0, RR ** 2 - (RR - dd) ** 2)), 0.35)
        dpp = shapely.distance(pad_union.boundary, shapely.points(P2[:, 0], P2[:, 1]))
        inpad = shapely.contains_xy(pad_union, P2[:, 0], P2[:, 1])
        tt = np.clip(dpp / 25.0, 0.0, 1.0); ss = tt * tt * (3.0 - 2.0 * tt)
        h = h + 2.0 * ss * inpad
        n = len(P2)
        V = np.vstack([np.column_stack([P2[:, 0], P2[:, 1], h]), np.column_stack([P2[:, 0], P2[:, 1], -h])]); wall = []
        for a, b2 in bdir:
            wall.append([a, b2 + n, b2]); wall.append([a, a + n, b2 + n])
        F = np.vstack([f, f[:, ::-1] + n, np.asarray(wall, int)])
        m = trimesh.Trimesh(vertices=V, faces=F, process=True)
        pr = sorted(m.split(only_watertight=False), key=lambda q: len(q.faces), reverse=True)
        dr = int(sum(len(q.faces) for q in pr[1:]))
        return pr[0], dr, bnd
    dropped_f = 0
    for _try in range(6):
        gel3, dropped_f, bnd = build_gel(mask)
        if gel3.is_watertight:
            break
        v = np.asarray(gel3.vertices); ff = np.asarray(gel3.faces)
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
    gelw = round(float(gel3.bounds[1][0] - gel3.bounds[0][0]), 2)
    gelh = round(float(gel3.bounds[1][1] - gel3.bounds[0][1]), 2)
    gelz = round(float(gel3.bounds[1][2] - gel3.bounds[0][2]), 2)
    xmid = round(float(0.5 * (gel3.bounds[0][0] + gel3.bounds[1][0])), 3)
    def info(m):
        v = np.asarray(m.vertices); ff = np.asarray(m.faces)
        e = np.sort(np.vstack([ff[:, [0, 1]], ff[:, [1, 2]], ff[:, [2, 0]]]), axis=1)
        u, cc = np.unique(e, axis=0, return_counts=True)
        tr = v[ff]; ar = 0.5 * np.linalg.norm(np.cross(tr[:, 1] - tr[:, 0], tr[:, 2] - tr[:, 0]), axis=1)
        return {'watertight': bool(m.is_watertight), 'is_volume': bool(m.is_volume), 'boundary_edges': int((cc == 1).sum()),
                'nonmanifold_edges': int((cc > 2).sum()), 'zero_area_triangles': int((ar < 1e-10).sum()), 'faces': int(len(ff)),
                'volume_mm3': round(float(m.volume), 1), 'bounds_min': [round(float(x), 2) for x in v.min(0)],
                'bounds_max': [round(float(x), 2) for x in v.max(0)]}
    ci = info(gel3)
    print('GEL wt', ci['watertight'], 'bnd', ci['boundary_edges'], 'nm', ci['nonmanifold_edges'], 'zero', ci['zero_area_triangles'], 'faces', ci['faces'], 'vol', ci['volume_mm3'], 'width', gelw, 'xmid', xmid, 'dropped_faces', dropped_f, flush=True)
    stl = os.path.join(OUT, 'vest-front-d121.stl'); gel3.export(stl)
    rl = trimesh.load(stl, force='mesh', process=True); comps = rl.split(only_watertight=False)
    print('SAVED comps', len(comps), 'all_wt', all(c.is_watertight for c in comps), 'bbox', [gelw, gelh, gelz], flush=True)
    # 7. hardware parts (D117): separate closed bodies sitting on the gel
    import trimesh.creation as tc
    Hw = 519.5; yb = float(mask.bounds[1]); ztop = 6.0
    def rrect(w, h, r):
        return sbox(-w / 2, -h / 2, w / 2, h / 2).buffer(-r, quad_segs=8).buffer(r, quad_segs=8)
    def move(poly, cx, cy):
        return shapely.affinity.translate(poly, cx, cy)
    def extrude(poly, cz, depth):
        m = tc.extrude_polygon(poly, depth)
        m.apply_translation([0, 0, cz]); m.fix_normals()
        return m
    def move(poly, cx, cy):
        return shapely.affinity.translate(poly, cx, cy)
    def extrude(poly, cz, depth):
        m = tc.extrude_polygon(poly, depth)
        m.apply_translation([0, 0, cz]); m.fix_normals()
        return m
    def place(poly0, x0, y0, label):
        q = move(poly0, x0, y0)
        ov = q.difference(mask).area
        return q, {'label': label, 'asked_xy': [round(x0, 1), round(y0, 1)], 'xy': [round(x0, 1), round(y0, 1)], 'moved_mm': 0.0, 'fits': bool(ov < 0.05), 'overlap_mm2': round(float(ov), 3)}
    parts = []; placement = []
    def add(name, poly, cz, depth, kind):
        parts.append({'name': name, 'mesh': extrude(poly, cz, depth), 'kind': kind, 'foot': poly})
    # 1 sternum module at exact centre
    mod0 = rrect(44.0, 112.0, 12.0)
    q, pl = place(mod0, 0.0, yb + 0.60 * Hw, 'sternum_module'); placement.append(pl)
    M = pl['xy']; add('part-sternum-module', q, ztop, 10.0, 'black')
    # studs at 0.56H, 0.52H, 0.48H and leaf at 0.63H
    for k, f in enumerate([0.56, 0.52, 0.48]):
        sy = yb + f * Hw
        on_face = abs(sy - M[1]) <= 56.0 - 5.0
        cz = ztop + 10.0 if on_face else ztop
        stud = Point(0, sy).buffer(4.0, quad_segs=16)
        add('part-stud-%d' % (k + 1), stud, cz, 4.0, 'black')
        placement.append({'label': 'stud_%d' % (k + 1), 'asked_xy': [0.0, round(sy, 1)], 'xy': [0.0, round(sy, 1)], 'moved_mm': 0.0,
                          'fits': bool(stud.difference(mask).area < 0.05), 'overlap_mm2': round(float(stud.difference(mask).area), 3),
                          'note': 'on module face' if on_face else 'on gel pad (0.48H is below the module bottom edge)'})
    lf = yb + 0.63 * Hw
    leaf = shapely.affinity.scale(Point(0, lf).buffer(1.0, quad_segs=16), 9.0, 4.0, origin=(0.0, lf))
    add('part-leaf-mark', leaf, ztop + 10.0, 1.5, 'black')
    placement.append({'label': 'leaf_mark', 'asked_xy': [0.0, round(lf, 1)], 'xy': [0.0, round(lf, 1)], 'moved_mm': 0.0, 'fits': bool(leaf.difference(mask).area < 0.05), 'overlap_mm2': round(float(leaf.difference(mask).area), 3)})
    # 2 chest discs + lime rings at exact centres
    for side, sx in [('R', 120.0), ('L', -120.0)]:
        disc0 = Point(0, 0).buffer(26.0, quad_segs=32)
        q, pl = place(disc0, sx, yb + 0.80 * Hw, 'disc_' + side); placement.append(pl)
        D = pl['xy']; add('part-disc-' + side, move(disc0, D[0], D[1]), ztop, 9.0, 'black')
        ring = Point(D[0], D[1]).buffer(32.0, quad_segs=48).difference(Point(D[0], D[1]).buffer(26.0, quad_segs=48))
        add('part-ring-' + side, ring, ztop + 9.0, 3.0, 'lime')
    # 3 waist buckles with tongue pointing down at exact centres
    for side, sx in [('R', 168.0), ('L', -168.0)]:
        b0 = unary_union([rrect(34.0, 66.0, 8.0), sbox(-7.0, -53.0, 7.0, -31.0)]).buffer(0)
        q, pl = place(b0, sx, yb + 0.36 * Hw, 'buckle_' + side)
        pl['buckle_width_mm'] = 34.0; pl['shrunk_mm'] = 0.0
        placement.append(pl)
        add('part-buckle-' + side, q, ztop, 12.0, 'black')

    part_rep = []
    for pt in parts:
        fn = os.path.join(OUT, pt['name'] + '.stl'); pt['mesh'].export(fn)
        rl2 = trimesh.load(fn, force='mesh', process=True)
        part_rep.append({'name': pt['name'], 'kind': pt['kind'], 'file': os.path.relpath(fn, ROOT), 'watertight': bool(rl2.is_watertight), 'overlap_with_holes_mm2': round(float(pt['foot'].difference(mask).area), 3),
                         'volume_mm3': round(float(rl2.volume), 1), 'bounds_min': [round(float(x), 2) for x in rl2.vertices.min(0)],
                         'bounds_max': [round(float(x), 2) for x in rl2.vertices.max(0)], 'sha256': sha(fn)})
    main_parts = [p for p in part_rep if not p['name'].startswith('part-ring') and not p['name'].startswith('part-stud') and p['name'] != 'part-leaf-mark']
    print('HARDWARE main bodies', len(main_parts), 'all parts', len(part_rep), 'wt', all(p['watertight'] for p in part_rep), flush=True)
    for pl in placement:
        print('PLACE', pl['label'], 'asked', pl['asked_xy'], 'at', pl['xy'], 'moved', pl['moved_mm'], 'fits', pl['fits'], 'overlap', pl.get('overlap_mm2'), flush=True)
    # 8. render gel plus parts
    def make_layer(m, kind):
        v = np.asarray(m.vertices, float); ff = np.asarray(m.faces, int); vn = np.asarray(m.vertex_normals, float)
        Lv = np.array([-0.28, 0.38, 0.92]); Vv = np.array([0, 0, 1.0]); Lv = Lv / np.linalg.norm(Lv); Hv = Lv + Vv; Hv /= np.linalg.norm(Hv)
        ndl = np.clip(np.abs(vn @ Lv), 0, 1); ndv = np.clip(np.abs(vn @ Vv), 0, 1); ndh = np.clip(np.abs(vn @ Hv), 0, 1)
        if kind == 'gel':
            dv = shapely.distance(bnd, shapely.points(v[:, 0], v[:, 1])); thick = np.clip(dv / 11.0, 0.0, 1.0)[:, None]
            cc = GEL_DARK[None, :] + (GEL_BASE - GEL_DARK)[None, :] * (0.25 + 0.75 * thick) * (0.55 + 0.45 * ndl)[:, None]
            cc = cc + HILITE[None, :] * (0.62 * ndh ** 22)[:, None] + np.array([238, 255, 175])[None, :] * (0.50 * ndh ** 90)[:, None] + np.array([175, 235, 65])[None, :] * (0.45 * (1 - ndv) ** 2.2)[:, None]
        elif kind == 'lime':
            cc = GEL_DARK[None, :] + (GEL_BASE - GEL_DARK)[None, :] * (0.55 + 0.45 * ndl)[:, None]
            cc = cc + HILITE[None, :] * (0.60 * ndh ** 20)[:, None] + np.array([225, 250, 150])[None, :] * (0.45 * ndh ** 70)[:, None]
        else:
            base = np.array([36, 36, 40], float)
            cc = base[None, :] * (0.42 + 0.70 * ndl[:, None]) + np.array([150, 150, 160])[None, :] * (0.40 * ndh[:, None] ** 34) + np.array([90, 90, 100])[None, :] * (0.30 * ndh[:, None] ** 90)
        return v, ff, np.clip(cc, 0, 255)
    def render(view_bounds=None, ppm=2.0):
        layers = [make_layer(gel3, 'gel')] + [make_layer(pt['mesh'], pt['kind']) for pt in parts]
        allP = []; allC = []; allD = []
        for v, ff, cc in layers:
            tr = v[ff]; allP.append(tr[:, :, [0, 1]]); allC.append(cc[ff]); allD.append(tr[:, :, 2].mean(1))
        P3 = np.vstack(allP); C3 = np.vstack(allC); o = np.argsort(np.concatenate(allD)); P3 = P3[o]; C3 = C3[o]
        mn, mx = view_bounds if view_bounds is not None else (P3.reshape(-1, 2).min(0), P3.reshape(-1, 2).max(0))
        Wp2 = int(np.ceil((mx[0] - mn[0]) * ppm)) + 44; Hp2 = int(np.ceil((mx[1] - mn[1]) * ppm)) + 44
        px_ = (P3[:, :, 0] - mn[0]) * ppm + 22; py_ = (mx[1] - P3[:, :, 1]) * ppm + 22
        img2 = np.tile(BG, (Hp2, Wp2, 1)); a = 0.95
        for i in range(len(P3)):
            x0 = int(np.floor(px_[i].min())); x1 = int(np.ceil(px_[i].max())); y0 = int(np.floor(py_[i].min())); y1 = int(np.ceil(py_[i].max()))
            if x1 < -1 or y1 < -1 or x0 > Wp2 or y0 > Hp2 or x1 < x0 or y1 < y0: continue
            xs0, xs1 = max(x0, 0), min(x1, Wp2 - 1); ys0, ys1 = max(y0, 0), min(y1, Hp2 - 1)
            if xs1 < xs0 or ys1 < ys0: continue
            X, Y = np.meshgrid(np.arange(xs0, xs1 + 1), np.arange(ys0, ys1 + 1))
            ax_, ay_ = px_[i, 0], py_[i, 0]; bx_, by_ = px_[i, 1], py_[i, 1]; cx_, cy_ = px_[i, 2], py_[i, 2]
            den = (by_ - cy_) * (ax_ - cx_) + (cx_ - bx_) * (ay_ - cy_)
            if abs(den) < 1e-9: continue
            w0 = ((by_ - cy_) * (X - cx_) + (cx_ - bx_) * (Y - cy_)) / den; w1 = ((cy_ - ay_) * (X - cx_) + (ax_ - cx_) * (Y - cy_)) / den; w2 = 1 - w0 - w1
            m = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
            if not m.any(): continue
            c = w0[:, :, None] * C3[i, 0] + w1[:, :, None] * C3[i, 1] + w2[:, :, None] * C3[i, 2]
            sub = img2[ys0:ys1 + 1, xs0:xs1 + 1]
            sub[m] = sub[m] * (1 - a) + c[m] * a
        return np.clip(img2, 0, 255).astype(np.uint8)
    img = render(ppm=2.0)
    p1 = os.path.join(OUT, 'D121-vest-front.png'); cv2.imwrite(p1, img[:, :, ::-1])
    ref = cv2.cvtColor(cv2.imread(REF), cv2.COLOR_BGR2RGB)
    hh = img.shape[0]; rw = int(round(ref.shape[1] * hh / ref.shape[0])); refr = cv2.resize(ref, (rw, hh), interpolation=cv2.INTER_AREA)
    canvas = np.full((hh, img.shape[1] + rw + 24, 3), BG.astype(np.uint8)); canvas[:, :img.shape[1]] = img; canvas[:, img.shape[1] + 24:] = refr
    p2 = os.path.join(OUT, 'D121-vest-front-vs-reference.png'); cv2.imwrite(p2, canvas[:, :, ::-1])
    # zoom on the sternum module and the right chest disc
    my = M[1]
    z = render(((max(-40.0, M[0] - 55.0), my - 75.0), (min(175.0, M[0] + 150.0), my + 75.0)), ppm=5.0)
    p3 = os.path.join(OUT, 'D121-zoom-module.png'); cv2.imwrite(p3, z[:, :, ::-1])
    by = float(mask.bounds[1]) + 0.36 * Hw
    z2 = render(((125.0, by - 95.0), (210.0, by + 95.0)), ppm=6.0)
    p4 = os.path.join(OUT, 'D121-zoom-buckle.png'); cv2.imwrite(p4, z2[:, :, ::-1])
    print('PIC front', img.shape, 'zoom', z.shape, z2.shape, flush=True)
    max_ov = max([p.get('overlap_mm2', 0.0) for p in placement] + [p['overlap_with_holes_mm2'] for p in part_rep])
    Cfin = shapely.affinity.scale(shapely.affinity.translate(C, xoff=-0.5 * (C.bounds[0] + C.bounds[2])), xfact=405.0 / (C.bounds[2] - C.bounds[0]), yfact=1.0, origin=(0, 0))
    GEL_OUT_RAW = round(float(mask.difference(Cfin).area), 3)
    GEL_OUT = round(float(mask.difference(Cfin.buffer(1.5)).area), 4)  # allowance 1.5 mm for the 3 mm SDF blur
    print('GEL outside new outline: raw', GEL_OUT_RAW, 'beyond 0.6 mm blur allowance', GEL_OUT, flush=True)
    guard = {'width_mm': gelw, 'width_ok': bool(abs(gelw - 405.0) <= 0.1), 'gel_outside_new_outline_mm2': GEL_OUT, 'gel_outside_raw_mm2': GEL_OUT_RAW, 'blur_allowance_mm': 1.5, 'gel_outside_ok': bool(GEL_OUT < 1.0),
             'height_mm': gelh, 'height_ok': bool(abs(gelh - 519.5) <= 1.0),
             'symmetry_max_mm': round(sym_max, 4), 'symmetry_ok': bool(sym_max <= 0.2),
             'main_bodies': len(main_parts), 'detail_bodies': len(part_rep) - len(main_parts), 'all_parts': len(part_rep),
             'bodies_ok': bool(len(main_parts) == 5 and len(part_rep) == 11 and all(p['watertight'] for p in part_rep)),
             'max_overhang_mm2': round(float(max_ov), 3), 'zero_overhang_ok': bool(max_ov < 0.05),
             'holes_raw': n_holes, 'holes_open_ge_25mm': holes_open, 'holes_open_ok': bool(holes_open >= 16),
             'pad_outside_outline_mm2': round(PAD_OUTSIDE, 4), 'pads_inside_outline_ok': bool(PAD_OUTSIDE < 0.01),
             'gel_one_watertight_body': bool(len(comps) == 1 and all(c.is_watertight for c in comps) and ci['watertight']), 'gel_ok': bool(len(comps) == 1 and all(c.is_watertight for c in comps) and ci['watertight'])}
    guard['pass'] = bool(guard['width_ok'] and guard['height_ok'] and guard['symmetry_ok'] and guard['bodies_ok'] and guard['zero_overhang_ok'] and guard['holes_open_ok'] and guard['gel_ok'] and guard['pads_inside_outline_ok'] and guard['gel_outside_ok'])
    print('GUARD', guard, flush=True)
    rep = {'job': 'D121 D120 gel net plus waist buckle bulges to x=+-192, pads clipped to new outline', 'clock_start': clock,
           'mask': {'file': os.path.relpath(MASKP, ROOT), 'mirror_axis_px': round(ax, 1), 'right_half_centres': len(centres_px)},
           'voronoi': {'centres_total': len(P), 'centres_mm': [[round(x, 1), round(y, 1)] for x, y in P],
                       'shrink_mm': SHRINK, 'band_mm_expected': 2 * SHRINK, 'cells': len(cells),
                       'holes_kept': len(holes), 'holes_dropped': dropped},
           'shoulder_change': {'H_mm': round(H, 1), 'y_split_mm': round(YS, 1), 'curve_fraction_H': shf, 'curve_mm': [[round(a, 1), round(b, 1)] for a, b in SH], 'armhole_to_mask_x_at_split_mm': round(xm, 1)},
           'smoothing': {'sdf_blur_mm': BLUR_MM, 'level_set_mm': LEVEL_MM, 'opening': 'none', 'raster_mm': RES},
           'symmetry': {'max_mirror_deviation_mm': round(sym_max, 4), 'limit_mm': 0.2, 'pass': bool(sym_max <= 0.2)},
           'geometry': {'width_mm': gelw, 'height_mm': gelh, 'depth_mm': gelz, 'centre_x_mm': xmid, 'thickness_mm': TH,
                        'lip_radius_mm': RR, 'holes_in_final_mask': n_holes, 'dropped_debris_faces': dropped_f, 'surface_grid_mm': 1.5},
           'mesh': ci, 'saved_component_count': len(comps), 'all_components_watertight': bool(all(c.is_watertight for c in comps)),
           'overall_bbox_mm': [gelw, gelh, gelz], 'stl': os.path.relpath(stl, ROOT), 'stl_sha256': sha(stl), 'stl_bytes': os.path.getsize(stl),
           'hardware': {'H_frame_mm': Hw, 'gel_y_base_mm': round(yb, 2), 'gel_top_z_mm': ztop, 'main_bodies': len(main_parts), 'parts': part_rep,
                        'placement': placement},
           'pictures': {'front': os.path.relpath(p1, ROOT), 'front_vs_reference': os.path.relpath(p2, ROOT), 'zoom_module': os.path.relpath(p3, ROOT), 'zoom_buckle': os.path.relpath(p4, ROOT)},
           'guard': guard, 'seconds': round(time.time() - t0, 2)}
    rep['bulge'] = {'target_x_mm': 192.0, 'height_mm': 84.0, 'blend_mm': 60.0, 'edge_round_mm': 8.0, 'pre_bounds_R_mm': [round(float(v), 1) for v in bR.bounds], 'y_centre_final_mm': round(yB_b, 1), 'gel_outside_new_outline_mm2': GEL_OUT}
    rep['pads'] = PADSPEC; rep['holes_open_ge_25mm'] = holes_open; rep['hole_widths_mm'] = widths
    json.dump(rep, open(os.path.join(OUT, 'job-d121-report.json'), 'w'), indent=1)
    print('DONE', rep['seconds'], flush=True)


if __name__ == '__main__':
    main()
