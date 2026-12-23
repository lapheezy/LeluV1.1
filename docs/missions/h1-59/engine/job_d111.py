#!/usr/bin/env python3
"""D111: D110 Voronoi net with opened outline (no spikes/notch) and rounded junctions.

Outline C: mirrored mask outer contour, filled solid, 9 mm disc opening.
Holes: Voronoi cells of the same 32 mirrored centres clipped to C, shrunk 11 mm.
Gel = C - holes, then closing with a 12 mm disc (dilate 6, erode 6); if any hole
closes or is under 25 mm across, use a 9 mm disc instead. 0.25 mm raster,
3 mm SDF blur, 0.5 mm level set, 12 mm panel with 6 mm lips.
"""
import os, json, time, hashlib
import numpy as np, cv2, trimesh, shapely
from shapely.geometry import Polygon, Point, box as sbox
from shapely.ops import unary_union
from scipy.spatial import Delaunay, cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
OUT = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d111-vest-outline-round')
os.makedirs(OUT, exist_ok=True)
MASKP = os.path.join(ROOT, 'docs/missions/h1-58/reference/lelu-vest-mask-clean.png')
REF = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d64/ref/front-crop.png')
W = 405.0; TH = 12.0; RR = 6.0; SHRINK = 11.0; OPEN_MM = 9.0; CLOSE_MM = 12.0; CLOSE_ALT_MM = 9.0
BLUR_MM = 3.0; LEVEL_MM = 0.5; RES = 0.25; MIN_HOLE_MM = 25.0
BG = np.array([122, 122, 122], float)
GEL_BASE = np.array([142, 203, 18], float); GEL_DARK = np.array([40, 84, 5], float); HILITE = np.array([240, 255, 192], float)


def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def halfplane(a, b, big=2000.0):
    a = np.asarray(a, float); b = np.asarray(b, float)
    d = b - a; mid = 0.5 * (a + b); n = d / np.linalg.norm(d); t = np.array([-n[1], n[0]])
    p1 = mid + t * big; p2 = mid - t * big
    return Polygon([p1, p1 - n * big, p2 - n * big, p2]).buffer(0)


def raster_poly(poly, res, pad=8):
    mnx, mny, mxx, mxy = poly.bounds
    Wp = int(np.ceil((mxx - mnx) / res)) + 2 * pad; Hp = int(np.ceil((mxy - mny) / res)) + 2 * pad
    img = np.zeros((Hp, Wp), np.uint8)
    def to_px(p):
        pts = np.asarray(p.exterior.coords)
        return np.column_stack([(pts[:, 0] - mnx) / res + pad, (mxy - pts[:, 1]) / res + pad]).astype(np.int32)
    cv2.fillPoly(img, [to_px(poly)], 1)
    for r in poly.interiors:
        cv2.fillPoly(img, [to_px(Polygon(r))], 0)
    return img, (mnx, mny, mxx, mxy, pad)


def contours_to_polys(img, frame, res, min_area=5.0):
    mnx, mny, mxx, mxy, pad = frame
    cnts, hier = cv2.findContours(img, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    outers = [(i, cv2.contourArea(c), c) for i, c in enumerate(cnts) if hier[0][i][3] == -1]
    if not outers:
        return None, []
    oi, oa, oc = max(outers, key=lambda q: q[1])
    def to_mm(c):
        pts = c[:, 0, :].astype(float)
        return Polygon(np.column_stack([(pts[:, 0] - pad) * res + mnx, mxy - (pts[:, 1] - pad) * res])).buffer(0)
    outer = to_mm(oc)
    if outer.geom_type == 'MultiPolygon':
        outer = max(outer.geoms, key=lambda q: q.area)
    holes = []
    k = hier[0][oi][2]
    while k != -1:
        if cv2.contourArea(cnts[k]) * res * res > min_area:
            q = to_mm(cnts[k])
            if q.geom_type == 'Polygon' and outer.contains(q.representative_point()):
                holes.append(q)
        k = hier[0][k][0]
    return outer, holes


def main():
    t0 = time.time(); clock = time.strftime('%FT%TZ', time.gmtime())
    im = cv2.imread(MASKP, 0)
    g = im[:, im.shape[1] // 2:]
    gel1 = (g > 128).astype(np.uint8)
    H0, W0 = gel1.shape
    cents = []
    for r in range(H0):
        c = np.where(gel1[r])[0]
        if len(c) > 300:
            cents.append(0.5 * (c.min() + c.max()))
    ax = float(np.median(cents))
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
            holes_px.append((c[:, 0].mean(), c[:, 1].mean()))
        k = hier[0][k][0]
    right = outer_px.intersection(sbox(ax, -10, W0 + 10, H0 + 10))
    def mir_x(poly, axis):
        pts = np.asarray(poly.exterior.coords)
        return Polygon(np.column_stack([2 * axis - pts[:, 0], pts[:, 1]])).buffer(0)
    C_px = unary_union([right, mir_x(right, ax)]).buffer(0)
    if C_px.geom_type == 'MultiPolygon':
        C_px = max(C_px.geoms, key=lambda q: q.area)
    centres_px = [(cx, cy) for cx, cy in holes_px if cx > ax + 2]
    P_px = []
    for cx, cy in centres_px:
        P_px.append((cx, cy)); P_px.append((2 * ax - cx, cy))
    minx, miny, maxx, maxy = C_px.bounds
    S = W / (maxx - minx)
    def to_mm(x, y):
        return ((np.asarray(x) - ax) * S, (maxy - np.asarray(y)) * S)
    def poly_mm(p):
        pts = np.asarray(p.exterior.coords)
        return Polygon(np.column_stack(to_mm(pts[:, 0], pts[:, 1]))).buffer(0)
    C0 = poly_mm(C_px)
    P = [tuple(to_mm(cx, cy)) for cx, cy in P_px]
    # 1. outline only: fill solid, 9 mm disc opening, then light SDF smoothing of the contour
    imgC, frC = raster_poly(C0, RES)
    r_open = int(round((OPEN_MM / 2.0) / RES))
    ker_open = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r_open + 1, 2 * r_open + 1))
    imgO = cv2.morphologyEx(imgC, cv2.MORPH_OPEN, ker_open)
    # smooth the opened contour with a 2 mm SDF blur + 0.5 mm level set (no spikes left)
    din = cv2.distanceTransform(imgO, cv2.DIST_L2, 5); dout = cv2.distanceTransform(1 - imgO, cv2.DIST_L2, 5)
    sdfO = cv2.GaussianBlur((din - dout) * RES, (0, 0), 2.0 / RES)
    imgO2 = (sdfO > LEVEL_MM).astype(np.uint8)
    C, _ = contours_to_polys(imgO2, frC, RES)
    print('OUTLINE opening', OPEN_MM, 'mm: area before', round(C0.area, 1), 'after', round(C.area, 1), 'bounds', [round(v, 1) for v in C.bounds], flush=True)
    # 2. Voronoi cells clipped to C, shrunk 11 mm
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
            dropped.append({'index': i, 'centre': [round(P[i][0], 1), round(P[i][1], 1)], 'reason': 'empty cell'}); continue
        sh = cell.buffer(-SHRINK, join_style=1, quad_segs=8)
        if sh.is_empty or sh.area < 5.0:
            dropped.append({'index': i, 'centre': [round(P[i][0], 1), round(P[i][1], 1)], 'reason': 'cell vanished after 11 mm shrink'}); continue
        if sh.geom_type == 'MultiPolygon':
            sh = max(sh.geoms, key=lambda q: q.area)
        holes.append(sh)
    print('VORONOI centres', len(P), 'holes before closing', len(holes), 'dropped', len(dropped), flush=True)
    gel = C
    for h in holes:
        gel = gel.difference(h)
    gel = gel.buffer(0)
    if gel.geom_type == 'MultiPolygon':
        gel = max(gel.geoms, key=lambda q: q.area)
    # 3. closing on the finished gel: try 12 mm disc, fall back to 9 mm if a hole closes or is under 25 mm
    imgG, frG = raster_poly(gel, RES)
    def hole_widths(img):
        inv = (1 - img).astype(np.uint8)
        n, lab, stats, _ = cv2.connectedComponentsWithStats(inv, 8)
        out = []
        for i in range(1, n):
            x, y, w, h, area = stats[i]
            if x == 0 or y == 0 or x + w >= img.shape[1] or y + h >= img.shape[0]:
                continue
            if area * RES * RES < 5.0:
                continue
            sub = (lab[y:y + h, x:x + w] == i).astype(np.uint8)
            dt = cv2.distanceTransform(sub, cv2.DIST_L2, 5)
            out.append((round(float(dt.max()) * 2 * RES, 1), round(float(area * RES * RES), 1)))
        return out
    chosen = None
    for disc in (CLOSE_MM, CLOSE_ALT_MM):
        r = int(round((disc / 2.0) / RES))
        ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
        imgC2 = cv2.morphologyEx(imgG, cv2.MORPH_CLOSE, ker)
        hw = hole_widths(imgC2)
        ok = len(hw) == len(holes) and all(w >= MIN_HOLE_MM for w, a in hw)
        print('CLOSING disc', disc, 'mm: holes', len(hw), 'min width', min([w for w, a in hw], default=0), 'ok', ok, flush=True)
        if ok:
            chosen = (disc, imgC2, hw); break
        chosen = (disc, imgC2, hw)
    close_disc, imgCl, hw = chosen
    # 4. gentle SDF smoothing 3 mm + 0.5 mm level set
    din = cv2.distanceTransform(imgCl, cv2.DIST_L2, 5); dout = cv2.distanceTransform(1 - imgCl, cv2.DIST_L2, 5)
    sdf = cv2.GaussianBlur((din - dout) * RES, (0, 0), BLUR_MM / RES)
    lvl = (sdf > LEVEL_MM).astype(np.uint8)
    C2, holes2 = contours_to_polys(lvl, frG, RES)
    mask = C2
    for q in holes2:
        mask = mask.difference(q)
    mask = mask.buffer(0)
    if mask.geom_type == 'MultiPolygon':
        mask = max(mask.geoms, key=lambda q: q.area)
    # exact symmetry + rescale to 405.0 mm centred on x=0
    def mirror_poly(poly):
        pts = np.asarray(poly.exterior.coords)
        ext = np.column_stack([-pts[:, 0], pts[:, 1]])
        ints = [np.column_stack([-np.asarray(r.coords)[:, 0], np.asarray(r.coords)[:, 1]]) for r in poly.interiors]
        return Polygon(ext, ints).buffer(0)
    mask = mask.intersection(mirror_poly(mask)).buffer(0)
    if mask.geom_type == 'MultiPolygon':
        mask = max(mask.geoms, key=lambda q: q.area)
    mb = mask.bounds; S3 = W / (mb[2] - mb[0]); cx3 = 0.5 * (mb[0] + mb[2])
    def fix2(poly):
        pts = np.asarray(poly.exterior.coords)
        ext = np.column_stack([(pts[:, 0] - cx3) * S3, pts[:, 1]])
        ints = [np.column_stack([(np.asarray(r.coords)[:, 0] - cx3) * S3, np.asarray(r.coords)[:, 1]]) for r in poly.interiors]
        return Polygon(ext, ints).buffer(0)
    mask = fix2(mask)
    if mask.geom_type == 'MultiPolygon':
        mask = max(mask.geoms, key=lambda q: q.area)
    n_holes = len(mask.interiors)
    seg = shapely.segmentize(mask.boundary, 0.5)
    bpts = np.vstack([np.asarray(gg.coords)[:, :2] for gg in (seg.geoms if seg.geom_type == 'MultiLineString' else [seg])])
    sym_max = float(cKDTree(bpts).query(bpts * np.array([-1.0, 1.0]))[0].max())
    print('FINAL holes', n_holes, 'area', round(mask.area, 1), 'sym max mm', round(sym_max, 4), flush=True)
    # 5. extrude 12 mm with 6 mm rounded lips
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
    print('GEL wt', ci['watertight'], 'bnd', ci['boundary_edges'], 'nm', ci['nonmanifold_edges'], 'zero', ci['zero_area_triangles'], 'faces', ci['faces'], 'vol', ci['volume_mm3'], 'width', gelw, 'xmid', xmid, flush=True)
    stl = os.path.join(OUT, 'vest-front-d111.stl'); gel3.export(stl)
    rl = trimesh.load(stl, force='mesh', process=True); comps = rl.split(only_watertight=False)
    print('SAVED comps', len(comps), 'all_wt', all(c.is_watertight for c in comps), 'bbox', [gelw, gelh, gelz], flush=True)
    # 6. render
    def render(view_bounds=None, ppm=2.0):
        v = np.asarray(gel3.vertices, float); ff = np.asarray(gel3.faces, int)
        vn = np.asarray(gel3.vertex_normals, float)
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
        P3 = p[o]; C3 = ct[o]
        mn, mx = view_bounds if view_bounds is not None else (P3.reshape(-1, 2).min(0), P3.reshape(-1, 2).max(0))
        Wp2 = int(np.ceil((mx[0] - mn[0]) * ppm)) + 44; Hp2 = int(np.ceil((mx[1] - mn[1]) * ppm)) + 44
        px_ = (P3[:, :, 0] - mn[0]) * ppm + 22; py_ = (mx[1] - P3[:, :, 1]) * ppm + 22
        img2 = np.tile(BG, (Hp2, Wp2, 1)); a = 0.92
        for i in range(len(P3)):
            x0 = int(np.floor(px_[i].min())); x1 = int(np.ceil(px_[i].max())); y0 = int(np.floor(py_[i].min())); y1 = int(np.ceil(py_[i].max()))
            if x1 < 0 or y1 < 0 or x0 > Wp2 - 1 or y0 > Hp2 - 1 or x1 < x0 or y1 < y0: continue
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
    p1 = os.path.join(OUT, 'D111-vest-front.png'); cv2.imwrite(p1, img[:, :, ::-1])
    ref = cv2.cvtColor(cv2.imread(REF), cv2.COLOR_BGR2RGB)
    hh = img.shape[0]; rw = int(round(ref.shape[1] * hh / ref.shape[0])); refr = cv2.resize(ref, (rw, hh), interpolation=cv2.INTER_AREA)
    canvas = np.full((hh, img.shape[1] + rw + 24, 3), BG.astype(np.uint8)); canvas[:, :img.shape[1]] = img; canvas[:, img.shape[1] + 24:] = refr
    p2 = os.path.join(OUT, 'D111-vest-front-vs-reference.png'); cv2.imwrite(p2, canvas[:, :, ::-1])
    # zoom on a junction (Voronoi vertex inside mask near centre) and on a shoulder strap
    jx, jy = 0.0, 0.5 * (mask.bounds[1] + mask.bounds[3]); best = None
    for i in range(len(P)):
        for j in range(i + 1, len(P)):
            for k in range(j + 1, len(P)):
                a, b, c = np.array(P[i]), np.array(P[j]), np.array(P[k])
                dd = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]))
                if abs(dd) < 1e-9:
                    continue
                ux = ((a @ a) * (b[1] - c[1]) + (b @ b) * (c[1] - a[1]) + (c @ c) * (a[1] - b[1])) / dd
                uy = ((a @ a) * (c[0] - b[0]) + (b @ b) * (a[0] - c[0]) + (c @ c) * (b[0] - a[0])) / dd
                if mask.contains(Point(ux, uy)):
                    score = abs(ux) + abs(uy - jy) * 0.5
                    if best is None or score < best[0]:
                        best = (score, ux, uy)
    if best is not None:
        jx, jy = best[1], best[2]
    z1 = render(((jx - 55, jy - 45), (jx + 55, jy + 45)), ppm=7.0)
    top = float(mask.bounds[3])
    z2 = render(((60, top - 110), (215, top + 6)), ppm=7.0)
    hmax = max(z1.shape[0], z2.shape[0])
    sheet = np.tile(BG, (hmax, z1.shape[1] + z2.shape[1] + 20, 1)).astype(np.uint8)
    sheet[:z1.shape[0], :z1.shape[1]] = z1; sheet[:z2.shape[0], z1.shape[1] + 20:] = z2
    p3 = os.path.join(OUT, 'D111-zoom-junction-strap.png'); cv2.imwrite(p3, sheet[:, :, ::-1])
    print('PIC front', img.shape, 'zoom', sheet.shape, 'junction', round(jx, 1), round(jy, 1), flush=True)
    rep = {'job': 'D111 Voronoi net with opened outline and rounded junctions', 'clock_start': clock,
           'mask': {'file': os.path.relpath(MASKP, ROOT), 'mirror_axis_px': round(ax, 1), 'right_half_centres': len(centres_px)},
           'outline': {'opening_disc_mm': OPEN_MM, 'area_before_mm2': round(C0.area, 1), 'area_after_mm2': round(C.area, 1),
                       'contour_smooth_blur_mm': 2.0},
           'voronoi': {'centres_total': len(P), 'centres_mm': [[round(x, 1), round(y, 1)] for x, y in P],
                       'shrink_mm': SHRINK, 'band_mm_expected': 2 * SHRINK, 'cells': len(cells),
                       'holes_before_closing': len(holes), 'holes_dropped_before_closing': dropped},
           'closing': {'disc_mm': close_disc, 'disc_fallback_mm': CLOSE_ALT_MM, 'holes_after_closing': len(hw),
                       'hole_widths_mm': [w for w, a in hw], 'min_hole_width_mm': min([w for w, a in hw], default=0),
                       'min_required_mm': MIN_HOLE_MM, 'any_hole_closed': bool(len(hw) < len(holes))},
           'smoothing': {'sdf_blur_mm': BLUR_MM, 'level_set_mm': LEVEL_MM, 'raster_mm': RES, 'opening_on_gel': 'none'},
           'symmetry': {'max_mirror_deviation_mm': round(sym_max, 4), 'limit_mm': 0.2, 'pass': bool(sym_max <= 0.2)},
           'geometry': {'width_mm': gelw, 'height_mm': gelh, 'depth_mm': gelz, 'centre_x_mm': xmid, 'thickness_mm': TH,
                        'lip_radius_mm': RR, 'holes_in_final_mask': n_holes, 'dropped_debris_faces': dropped_f, 'surface_grid_mm': 1.5},
           'mesh': ci, 'saved_component_count': len(comps), 'all_components_watertight': bool(all(c.is_watertight for c in comps)),
           'overall_bbox_mm': [gelw, gelh, gelz], 'stl': os.path.relpath(stl, ROOT), 'stl_sha256': sha(stl), 'stl_bytes': os.path.getsize(stl),
           'pictures': {'front': os.path.relpath(p1, ROOT), 'front_vs_reference': os.path.relpath(p2, ROOT), 'zoom': os.path.relpath(p3, ROOT)},
           'seconds': round(time.time() - t0, 2)}
    json.dump(rep, open(os.path.join(OUT, 'job-d111-report.json'), 'w'), indent=1)
    print('DONE', rep['seconds'], flush=True)


if __name__ == '__main__':
    main()
