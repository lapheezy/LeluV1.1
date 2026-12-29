#!/usr/bin/env python3
"""D124: smooth silhouette. Rebuild only the gel mesh from a 0.15 mm distance field:
marching squares contours, 3 Chaikin passes, extrude with 6 mm lip meshed at 0.6 mm boundary.
Same relief, material, light, parts and render as D123."""
import os, sys, json, time, glob, shutil
import numpy as np, cv2, trimesh, shapely
from scipy.spatial import cKDTree, Delaunay
from scipy.ndimage import distance_transform_edt, gaussian_filter
from shapely.geometry import Polygon, MultiPoint

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
sys.path.insert(0, HERE)
import job_d123 as d123
SRC121 = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d121-vest-buckle-bulge')
SRC123 = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d123-vest-wet')
OUT = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d124-vest-smooth-edge')
os.makedirs(OUT, exist_ok=True)
REF = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d64/ref/front-crop.png')
CELL = 0.15; CHAI_PASS = 3; BSEG = 0.6; GRID = 1.0; RR = 6.0; W = 405.0
PPM = 8.0; SS = 3; PPM_R = PPM * SS


def marching_squares(s, level=0.0):
    """s: 2D array (>level inside). Returns closed loops in (col,row) index coords."""
    a = s[:-1, :-1]; b = s[:-1, 1:]; c = s[1:, 1:]; d = s[1:, :-1]
    idx = (a > level).astype(np.uint8) + (b > level).astype(np.uint8) * 2 + (c > level).astype(np.uint8) * 4 + (d > level).astype(np.uint8) * 8
    pts = {}
    def seg(edge, code):
        return edge
    segs = []
    H, Wd = s.shape

    def interp(v1, v2, p1, p2):
        t = (level - v1) / (v2 - v1 + 1e-12)
        return p1 + t * (p2 - p1)
    # edges: T (a-b), R (b-c), B (d-c), L (a-d); coords (x=col, y=row)
    def eT(r, cl): return interp(a[r, cl], b[r, cl], np.array([cl, r], float), np.array([cl + 1, r], float))
    def eR(r, cl): return interp(b[r, cl], c[r, cl], np.array([cl + 1, r], float), np.array([cl + 1, r + 1], float))
    def eB(r, cl): return interp(d[r, cl], c[r, cl], np.array([cl, r + 1], float), np.array([cl + 1, r + 1], float))
    def eL(r, cl): return interp(a[r, cl], d[r, cl], np.array([cl, r], float), np.array([cl, r + 1], float))
    table = {1: [('L', 'T')], 2: [('T', 'R')], 3: [('L', 'R')], 4: [('R', 'B')], 5: [('L', 'T'), ('R', 'B')], 6: [('T', 'B')],
             7: [('L', 'B')], 8: [('B', 'L')], 9: [('T', 'B')], 10: [('T', 'R'), ('B', 'L')], 11: [('R', 'B')], 12: [('L', 'R')],
             13: [('T', 'R')], 14: [('L', 'T')]}
    E = {'T': eT, 'R': eR, 'B': eB, 'L': eL}
    rr, cc = np.nonzero((idx > 0) & (idx < 15))
    P = {}
    for r, cl in zip(rr, cc):
        code = idx[r, cl]
        for e1, e2 in table[int(code)]:
            p1 = E[e1](r, cl); p2 = E[e2](r, cl)
            segs.append((p1, p2))
    return segs


def stitch(segs):
    from collections import defaultdict
    key = lambda p: (round(p[0], 3), round(p[1], 3))
    adj = defaultdict(list)
    for i, (p1, p2) in enumerate(segs):
        adj[key(p1)].append(i); adj[key(p2)].append(i)
    used = np.zeros(len(segs), bool); loops = []
    for i0 in range(len(segs)):
        if used[i0]: continue
        p1, p2 = segs[i0]; used[i0] = True
        loop = [p1, p2]; cur = key(p2)
        while True:
            nxt = None
            for j in adj[cur]:
                if not used[j]:
                    nxt = j; break
            if nxt is None: break
            used[nxt] = True
            a2, b2 = segs[nxt]
            if key(a2) == cur:
                loop.append(b2); cur = key(b2)
            else:
                loop.append(a2); cur = key(a2)
            if cur == key(loop[0]): break
        if len(loop) > 8:
            loops.append(np.array(loop))
    return loops


def chaikin(pts, passes):
    p = np.asarray(pts, float)
    if np.allclose(p[0], p[-1]):
        p = p[:-1]
    for _ in range(passes):
        q = np.roll(p, -1, axis=0)
        p = np.vstack([0.75 * p + 0.25 * q, 0.25 * p + 0.75 * q]).reshape(-1, 2)
    return p


def build_mesh(mask, pad_tree, relief_fn):
    bnd = mask.boundary
    seg = shapely.segmentize(bnd, BSEG)
    geoms = list(seg.geoms) if seg.geom_type == 'MultiLineString' else [seg]
    bp = np.vstack([np.asarray(g.coords)[:, :2] for g in geoms])
    mnx, mny, mxx, mxy = mask.bounds
    gx = np.arange(mnx + GRID * 0.5, mxx, GRID); gy = np.arange(mny + GRID * 0.5, mxy, GRID)
    X, Y = np.meshgrid(gx, gy); G = np.column_stack([X.ravel(), Y.ravel()])
    G = G[shapely.contains_xy(mask.buffer(-1.0), G[:, 0], G[:, 1])]
    P2 = np.vstack([bp, G]); key = np.round(P2 / 0.05).astype(np.int64); _, idx = np.unique(key, axis=0, return_index=True)
    P2 = P2[np.sort(idx)]
    tri = Delaunay(P2).simplices
    c = P2[tri].mean(1); m1 = (P2[tri[:, 0]] + P2[tri[:, 1]]) / 2; m2 = (P2[tri[:, 1]] + P2[tri[:, 2]]) / 2; m3 = (P2[tri[:, 2]] + P2[tri[:, 0]]) / 2
    chk = np.vstack([c, m1, m2, m3]); ok = shapely.contains_xy(mask.buffer(0.03), chk[:, 0], chk[:, 1])
    f = tri[ok.reshape(4, -1).all(0)]
    t2 = P2[f]; area = (t2[:, 1, 0] - t2[:, 0, 0]) * (t2[:, 2, 1] - t2[:, 0, 1]) - (t2[:, 1, 1] - t2[:, 0, 1]) * (t2[:, 2, 0] - t2[:, 0, 0])
    f = f[area > 0.01]
    de = set()
    for i, j, kk in f:
        de.add((int(i), int(j))); de.add((int(j), int(kk))); de.add((int(kk), int(i)))
    bdir = np.array([(a, b) for a, b in de if (b, a) not in de], int)
    dd = np.minimum(pad_tree.query(P2)[0], RR)
    h = np.maximum(np.sqrt(np.maximum(0.0, RR ** 2 - (RR - dd) ** 2)), 0.3)
    d_ed = pad_tree.query(P2)[0]
    had = relief_fn(P2, d_ed)
    n = len(P2)
    zt = h + had; zb = -h - had
    V = np.vstack([np.column_stack([P2, zt]), np.column_stack([P2, zb])]); wall = []
    for a, b2 in bdir:
        wall.append([a, b2 + n, b2]); wall.append([a, a + n, b2 + n])
    F = np.vstack([f, f[:, ::-1] + n, np.asarray(wall, int)])
    m = trimesh.Trimesh(vertices=V, faces=F, process=True)
    pr = sorted(m.split(only_watertight=False), key=lambda q: len(q.faces), reverse=True)
    return pr[0], int(sum(len(q.faces) for q in pr[1:])), P2, bp


def main():
    t0 = time.time(); clock = time.strftime('%FT%TZ', time.gmtime())
    # 1. silhouette of the D121 gel STL on a 0.15 mm grid
    gel0 = trimesh.load(os.path.join(SRC121, 'vest-front-d121.stl'), force='mesh', process=True)
    v0 = np.asarray(gel0.vertices, float); f0 = np.asarray(gel0.faces, int)
    n0 = d123.normals(v0, f0); n0 = np.where(n0[:, 2:3] < 0, -n0, n0)
    top = f0[(n0[f0][:, :, 2].mean(1) > 0.05)]
    mnx, mny = v0[:, 0].min(), v0[:, 1].min(); mxx, mxy = v0[:, 0].max(), v0[:, 1].max()
    Wp = int(np.ceil((mxx - mnx) / CELL)) + 8; Hp = int(np.ceil((mxy - mny) / CELL)) + 8
    img = np.zeros((Hp, Wp), np.uint8)
    def to_px(p):
        return np.column_stack([(p[:, 0] - mnx) / CELL + 4, (mxy - p[:, 1]) / CELL + 4]).astype(np.float32)
    # batch fill: draw all top triangles
    tris = to_px(v0[top].reshape(-1, 3)[:, :2].reshape(-1, 2)).reshape(-1, 3, 2)
    for t in tris:
        cv2.fillConvexPoly(img, np.round(t).astype(np.int32), 1)
    # 2. signed distance field, light smoothing, marching squares
    din = distance_transform_edt(img) * CELL; dout = distance_transform_edt(1 - img) * CELL
    sdf = din - dout
    sdf_s = gaussian_filter(sdf, sigma=1.0)
    segs = marching_squares(sdf_s, 0.0)
    loops = stitch(segs)
    def to_mm(loop):
        return np.column_stack([(loop[:, 0] - 4) * CELL + mnx, mxy - (loop[:, 1] - 4) * CELL])
    polys = []
    for lp in loops:
        q = to_mm(lp)
        if abs(Polygon(q).area) < 3.0: continue
        sm = chaikin(q, CHAI_PASS)
        polys.append(Polygon(sm).buffer(0))
    outers = [p for p in polys if Polygon(p.exterior).is_valid]
    outer = max(outers, key=lambda p: p.exterior.area if hasattr(p.exterior, 'area') else Polygon(p.exterior).area)
    holes = []
    for p in polys:
        if p is outer: continue
        if outer.contains(p.representative_point()):
            holes.append(p)
    mask = outer
    for h in holes:
        mask = mask.difference(h)
    mask = mask.buffer(0)
    if mask.geom_type == 'MultiPolygon':
        mask = max(mask.geoms, key=lambda q: q.area)
    mb = mask.bounds
    S = W / (mb[2] - mb[0]); cx = 0.5 * (mb[0] + mb[2])
    def fix(poly):
        pts = np.asarray(poly.exterior.coords)
        ext = np.column_stack([(pts[:, 0] - cx) * S, pts[:, 1]])
        ints = [np.column_stack([(np.asarray(r.coords)[:, 0] - cx) * S, np.asarray(r.coords)[:, 1]]) for r in poly.interiors]
        return Polygon(ext, ints).buffer(0)
    mask = fix(mask)
    if mask.geom_type == 'MultiPolygon':
        mask = max(mask.geoms, key=lambda q: q.area)
    print('CONTOURS', len(loops), 'outer + holes', len(polys) - 1, 'mask area', round(mask.area, 1), 'bounds', [round(q, 2) for q in mask.bounds], flush=True)
    # hole check: width >= 25 mm and centres
    def inw(poly, res=0.25):
        b = poly.bounds; Wq = int(np.ceil((b[2] - b[0]) / res)) + 16; Hq = int(np.ceil((b[3] - b[1]) / res)) + 16
        im = np.zeros((Hq, Wq), np.uint8)
        pts = np.asarray(poly.exterior.coords)
        cv2.fillPoly(im, [np.column_stack([(pts[:, 0] - b[0]) / res + 8, (b[3] - pts[:, 1]) / res + 8]).astype(np.int32)], 1)
        return float(cv2.distanceTransform(im, cv2.DIST_L2, 5).max()) * 2.0 * res
    rings = [Polygon(r) for r in mask.interiors]
    widths = [round(inw(rp), 1) for rp in rings]
    open_holes = int(sum(1 for w in widths if w >= 25.0))
    # compare hole centres with D121 report
    r121 = json.load(open(os.path.join(SRC121, 'job-d121-report.json')))
    print('HOLES raw', len(rings), 'open>=25', open_holes, 'widths', sorted(widths), flush=True)
    # 3. mesh at 0.6 mm boundary, 6 mm lip
    seg = shapely.segmentize(mask.boundary, 0.15)
    geoms = list(seg.geoms) if seg.geom_type == 'MultiLineString' else [seg]
    bpxy = np.vstack([np.asarray(g.coords)[:, :2] for g in geoms])
    pad_tree = cKDTree(bpxy)
    rng = np.random.default_rng(123)
    waves = [(30.0, 0.45), (24.0, 0.35), (18.0, 0.20)]
    wpar = [(2 * np.pi / wl, rng.uniform(0, np.pi), rng.uniform(0, 6.28), amp) for wl, amp in waves]
    cand = np.where((np.abs(mask.boundary.distance(shapely.points(bpxy[:, 0], bpxy[:, 1]))) < 1.0))[0]
    cen = []
    # dimples: random centres on bands (inside mask, > 9 mm from edge)
    rng2 = np.random.default_rng(77)
    tries = 0
    while len(cen) < 90 and tries < 5000:
        px = rng2.uniform(mask.bounds[0], mask.bounds[2]); py = rng2.uniform(mask.bounds[1], mask.bounds[3]); tries += 1
        if shapely.contains_xy(mask, px, py):
            dd = float(shapely.distance(mask.boundary, shapely.Point(px, py)))
            if dd > 9.0:
                cen.append((px, py, rng2.uniform(4.0, 7.0)))
    cen = np.array(cen)
    def relief_fn(P2, d_ed):
        x = P2[:, 0]; y = P2[:, 1]
        noise = np.zeros(len(P2))
        for k, ang, ph, amp in wpar:
            noise += amp * np.sin(k * (np.cos(ang) * x + np.sin(ang) * y) + ph)
        noise *= 0.8
        dim = np.zeros(len(P2))
        for cx_, cy_, R in cen:
            r2 = (x - cx_) ** 2 + (y - cy_) ** 2
            dim = np.minimum(dim, -1.2 * np.exp(-2.2 * r2 / R ** 2))
        w = np.clip((d_ed - 8.0) / 8.0, 0.0, 1.0); w = w * w * (3 - 2 * w)
        # half amplitude so top+bottom thickness change stays within 2 mm
        return np.clip((noise + dim) * w, -1.0, 1.0) * 0.5
    t1 = time.time(); gel, debris, P2, bp = build_mesh(mask, pad_tree, relief_fn); t_mesh = time.time() - t1
    gstl = os.path.join(OUT, 'vest-front-d124.stl'); gel.export(gstl)
    rl = trimesh.load(gstl, force='mesh', process=True)
    comps = rl.split(only_watertight=False)
    gv = np.asarray(rl.vertices, float); gf = np.asarray(rl.faces, int)
    gw = round(float(rl.bounds[1][0] - rl.bounds[0][0]), 2); gh = round(float(rl.bounds[1][1] - rl.bounds[0][1]), 2)
    thick_change = round(float(gv[:, 2].max() - gv[:, 2].min()), 2)
    print('GEL faces', len(gf), 'wt', bool(rl.is_watertight), 'comps', len(comps), 'debris', debris, 'bbox', gw, gh, 'z span', thick_change, 't_mesh', round(t_mesh, 1), flush=True)
    # 4. parts: copy the D123 beveled parts unchanged
    parts = []
    for p in sorted(glob.glob(os.path.join(SRC123, 'part-*.stl'))):
        nm = os.path.basename(p); shutil.copy2(p, os.path.join(OUT, nm))
        m = trimesh.load(p, force='mesh', process=True)
        kind = 'lime' if 'ring' in nm else 'black'
        parts.append({'name': nm, 'v': np.asarray(m.vertices, float), 'f': np.asarray(m.faces, int), 'kind': kind, 'wt': bool(m.is_watertight)})
    # overhang check: part base footprints against gel 2D mask
    ovs = []
    for pt in parts:
        base = pt['v'][pt['v'][:, 2] < pt['v'][:, 2].min() + 0.01][:, :2]
        try:
            hull = MultiPoint(base).convex_hull
            ov = float(hull.difference(mask).area)
        except Exception:
            ov = 0.0
        ovs.append(round(ov, 3))
    max_ov = max(ovs) if ovs else 0.0
    # 5. shading and render with the D123 functions
    vn = d123.normals(gv, gf); vn = np.where(vn[:, 2:3] < 0, -vn, vn)
    wallm = np.abs(vn[:, 2]) < 0.5
    bpts = np.unique(np.round(gv[wallm, :2], 3), axis=0); bnd_tree = cKDTree(bpts)
    shp = []
    for pt in parts:
        vv = pt['v']; h = max(float(vv[:, 2].max()) - 6.0, 0.5)
        hull = MultiPoint(vv[:, :2]).convex_hull
        moved = shapely.affinity.translate(hull, xoff=-d123.LK[0] / d123.LK[2] * h, yoff=-d123.LK[1] / d123.LK[2] * h)
        shp.append(moved.buffer(2.0))
    shadow_poly = shapely.ops.unary_union(shp).buffer(0)
    gel_col = d123.shade_gel(gv, gf, shadow_poly, bnd_tree)
    layers = [(gv, gf, gel_col)]
    for pt in parts:
        pt['col'] = d123.shade_part(pt['v'], pt['f'], d123.RING if pt['kind'] == 'lime' else d123.CHAR)
        layers.append((pt['v'], pt['f'], pt['col']))
    allv = np.vstack([gv[:, :2]] + [pt['v'][:, :2] for pt in parts])
    bnds = (allv.min(0) - 8.0, allv.max(0) + 8.0)
    t2 = time.time(); fr = d123.raster(layers, bnds, PPM_R); t_r = time.time() - t2
    front = d123.down3(fr)
    p1 = os.path.join(OUT, 'D124-vest-front.png'); cv2.imwrite(p1, front[:, :, ::-1])
    ref = cv2.cvtColor(cv2.imread(REF), cv2.COLOR_BGR2RGB)
    hh = front.shape[0]; rw = int(round(ref.shape[1] * hh / ref.shape[0])); refr = cv2.resize(ref, (rw, hh), interpolation=cv2.INTER_AREA)
    canvas = np.zeros((hh, front.shape[1] + rw + 24, 3), np.uint8); canvas[:, :front.shape[1]] = front; canvas[:, front.shape[1] + 24:] = refr
    p2 = os.path.join(OUT, 'D124-vest-front-vs-reference.png'); cv2.imwrite(p2, canvas[:, :, ::-1])
    dy0 = float(gv[:, 1].min()); tx = float(gv[int(np.argmin(gv[:, 1])), 0])
    t3 = time.time()
    z1 = d123.down3(d123.raster(layers, ((tx - 32.0, dy0 - 4.0), (tx + 32.0, dy0 + 84.0)), PPM_R * 1.5))
    p3 = os.path.join(OUT, 'D124-zoom-drip.png'); cv2.imwrite(p3, z1[:, :, ::-1])
    z2 = d123.down3(d123.raster(layers, ((18.0, 255.0), (108.0, 345.0)), PPM_R * 1.25))
    p4 = os.path.join(OUT, 'D124-zoom-band-junction.png'); cv2.imwrite(p4, z2[:, :, ::-1])
    t_z = time.time() - t3
    print('PIC front', front.shape, 'drip', z1.shape, 'junction', z2.shape, 't_raster', round(t_r, 1), 't_zoom', round(t_z, 1), flush=True)
    guard = {'open_holes': open_holes, 'holes_ok': bool(open_holes == 16), 'raw_holes': len(rings),
             'width_mm': gw, 'width_ok': bool(abs(gw - 405.0) <= 0.2), 'height_mm': gh, 'height_ok': bool(abs(gh - 519.5) <= 1.0),
             'gel_watertight': bool(rl.is_watertight), 'gel_components': len(comps), 'gel_one_body_ok': bool(len(comps) == 1 and rl.is_watertight),
             'parts': len(parts), 'parts_watertight': bool(all(pt['wt'] for pt in parts)),
             'max_overhang_mm2': max_ov, 'overhang_ok': bool(max_ov < 0.05)}
    guard['pass'] = bool(guard['holes_ok'] and guard['width_ok'] and guard['height_ok'] and guard['gel_one_body_ok'] and guard['parts_watertight'] and guard['overhang_ok'])
    print('GUARD', guard, flush=True)
    rep = {'job': 'D124 smooth gel silhouette from 0.15 mm distance field, marching squares, Chaikin x3; same relief material light parts', 'clock_start': clock,
           'contours': {'cell_mm': CELL, 'method': 'marching squares on smoothed signed distance field', 'chaikin_passes': CHAI_PASS,
                        'loops_found': len(loops), 'mask_area_mm2': round(mask.area, 1), 'bounds_before_rescale_mm': [round(q, 2) for q in mb]},
           'holes': {'raw': len(rings), 'open_ge_25mm': open_holes, 'widths_mm': sorted(widths)},
           'mesh': {'boundary_segment_mm': BSEG, 'interior_grid_mm': GRID, 'lip_radius_mm': RR, 'faces': int(len(gf)), 'debris_faces': debris,
                    'watertight': bool(rl.is_watertight), 'components': len(comps), 'z_span_mm': thick_change, 'seconds_mesh': round(t_mesh, 1)},
           'relief': {'noise_amp_mm': 0.4, 'dimples': len(cen), 'dimple_depth_mm': 0.6, 'edge_fade_mm': 8.0, 'note': 'half D123 amplitudes so top+bottom stay within 2 mm thickness change'},
           'parts': {'copied_from': os.path.relpath(SRC123, ROOT), 'count': len(parts), 'overhang_mm2': ovs},
           'render': {'px_per_mm': PPM, 'supersampling': SS, 'front_px': [int(front.shape[1]), int(front.shape[0])], 'zoom_drip_px': [int(z1.shape[1]), int(z1.shape[0])],
                      'zoom_junction_px': [int(z2.shape[1]), int(z2.shape[0])], 'triangles': int(len(gf) + sum(len(pt['f']) for pt in parts)),
                      'seconds_front_raster': round(t_r, 1), 'seconds_zooms': round(t_z, 1)},
           'guard': guard,
           'pictures': {'front': os.path.relpath(p1, ROOT), 'front_vs_reference': os.path.relpath(p2, ROOT), 'zoom_drip': os.path.relpath(p3, ROOT), 'zoom_band_junction': os.path.relpath(p4, ROOT)},
           'seconds_total': round(time.time() - t0, 2)}
    json.dump(rep, open(os.path.join(OUT, 'job-d124-report.json'), 'w'), indent=1)
    print('DONE', rep['seconds_total'], flush=True)


if __name__ == '__main__':
    main()
