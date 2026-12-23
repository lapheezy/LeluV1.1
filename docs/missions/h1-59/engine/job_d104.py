#!/usr/bin/env python3
"""D104: front panel as fused gel strands from the saved net layout.

Layout comes from the saved h1-58 net reference (lelu-vest-mask-clean.png right
half: the gel/void net with its measured band widths). Widths vary with the
real band width (distance to the nearest void), clamped 8..40 mm. Thickness is
12 mm with rounded edges. Bent round the torso with the D96 front curve, 405 mm
wide. Adds only the sternum module pad and the two chest disc pads at the net
positions. Wet green render on mid-grey, front beside reference.
"""
import os, json, time, hashlib
import numpy as np, cv2, trimesh, shapely
from shapely.geometry import Polygon, Point, box as sbox
from shapely.affinity import translate as strans, rotate as srotate
from scipy.spatial import Delaunay
from scipy.ndimage import gaussian_filter1d

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
OUT = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d104-vest-netfit-front')
os.makedirs(OUT, exist_ok=True)
REF = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d64/ref/front-crop.png')
NETJ = os.path.join(ROOT, 'docs/missions/h1-58/reference/lelu-vest-net.json')
MASKP = os.path.join(ROOT, 'docs/missions/h1-58/reference/lelu-vest-mask-clean.png')
W = 405.0; HALF = W / 2; A = HALF; B = 100.0; RR = 7.5; TH = 12.0
BG = np.array([105, 108, 102], float); GEL = np.array([44, 128, 26], float)


def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def build_mask():
    im = cv2.imread(MASKP); g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    m = (g[:, g.shape[1] // 2:] > 128).astype(np.uint8) * 255
    cnts, hier = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    out = cnts[16][:, 0, :].astype(float)
    keep = [60, 56, 52, 55, 48, 44, 35, 31, 32, 50, 25, 23, 24]

    def smooth(c, sig=2.2):
        c = c[:-1] if np.allclose(c[0], c[-1]) else c
        x = gaussian_filter1d(c[:, 0], sig, mode='wrap'); y = gaussian_filter1d(c[:, 1], sig, mode='wrap')
        return Polygon(np.column_stack([x, y])).buffer(0)

    outer = smooth(out)
    if outer.geom_type == 'MultiPolygon':
        outer = max(outer.geoms, key=lambda q: q.area)
    holes = []
    for i in keep:
        p = smooth(cnts[i][:, 0, :].astype(float))
        if p.geom_type != 'Polygon':
            p = max(p.geoms, key=lambda q: q.area)
        if p.area > 50:
            holes.append(p)
    poly = outer
    for h in holes:
        poly = poly.difference(h)
    poly = poly.buffer(0)
    if poly.geom_type == 'MultiPolygon':
        poly = max(poly.geoms, key=lambda q: q.area)
    minx, miny, maxx, maxy = poly.bounds; sc = W / (maxx - minx); cxp = (minx + maxx) / 2
    x0, y0 = cxp, maxy
    mask = shapely.ops.transform(lambda x, y, z=None: ((np.asarray(x) - x0) * sc, (y0 - np.asarray(y)) * sc), poly)
    return mask, sc, (x0, y0), len(holes)


def bend(m, side=1.0):
    v = np.asarray(m.vertices, float).copy()
    th = np.clip(v[:, 0] / HALF, -1.0, 1.0) * (np.pi / 2); z = v[:, 2]
    v[:, 0] = (A + z) * np.sin(th); v[:, 2] = side * (B + z) * np.cos(th)
    m.vertices = v
    if m.volume < 0:
        m.invert()
    return m


def panel_mesh(mask):
    bnd = mask.boundary; seg = shapely.segmentize(bnd, 3.0)
    geoms = list(seg.geoms) if seg.geom_type == 'MultiLineString' else [seg]
    bp = np.vstack([np.asarray(g.coords)[:, :2] for g in geoms])
    minx, miny, maxx, maxy = mask.bounds
    gx = np.arange(minx + 1.5, maxx, 3.0); gy = np.arange(miny + 1.5, maxy, 3.0)
    X, Y = np.meshgrid(gx, gy); G = np.column_stack([X.ravel(), Y.ravel()])
    G = G[shapely.contains_xy(mask.buffer(-1.8), G[:, 0], G[:, 1])]
    P = np.vstack([bp, G]); key = np.round(P / 0.05).astype(int); _, idx = np.unique(key, axis=0, return_index=True)
    P = P[np.sort(idx)]
    tri = Delaunay(P).simplices
    c = P[tri].mean(1); m1 = (P[tri[:, 0]] + P[tri[:, 1]]) / 2; m2 = (P[tri[:, 1]] + P[tri[:, 2]]) / 2; m3 = (P[tri[:, 2]] + P[tri[:, 0]]) / 2
    chk = np.vstack([c, m1, m2, m3]); ok = shapely.contains_xy(mask.buffer(0.05), chk[:, 0], chk[:, 1])
    f = tri[ok.reshape(4, -1).all(0)]
    t2 = P[f]; area = (t2[:, 1, 0] - t2[:, 0, 0]) * (t2[:, 2, 1] - t2[:, 0, 1]) - (t2[:, 1, 1] - t2[:, 0, 1]) * (t2[:, 2, 0] - t2[:, 0, 0])
    f = f[area > 0]
    de = set()
    for i, j, k in f:
        de.add((int(i), int(j))); de.add((int(j), int(k))); de.add((int(k), int(i)))
    bdir = np.array([(a, b) for a, b in de if (b, a) not in de], int)
    d = shapely.distance(bnd, shapely.points(P[:, 0], P[:, 1]))
    dd = np.minimum(d, RR)
    # rounded edge; crown stays full thickness 12 mm, edge rolls to 0 at rim
    h = np.sqrt(np.maximum(0.0, RR ** 2 - (RR - dd) ** 2)) + 0.45
    h = np.maximum(h, 0.4)
    n = len(P)
    top = np.column_stack([P[:, 0], P[:, 1], h]); bot = np.column_stack([P[:, 0], P[:, 1], -h])
    V = np.vstack([top, bot]); wall = []
    for a, b2 in bdir:
        wall.append([a, b2 + n, b2]); wall.append([a, a + n, b2 + n])
    F = np.vstack([f, f[:, ::-1] + n, np.asarray(wall, int)])
    return trimesh.Trimesh(vertices=V, faces=F, process=True), float(np.clip(2 * d.max(), 8, 40))


def info(m):
    v = np.asarray(m.vertices); f = np.asarray(m.faces)
    e = np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1)
    u, c = np.unique(e, axis=0, return_counts=True)
    tri = v[f]; ar = 0.5 * np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
    return {'watertight': bool(m.is_watertight), 'is_volume': bool(m.is_volume),
            'boundary_edges': int((c == 1).sum()), 'nonmanifold_edges': int((c > 2).sum()),
            'zero_area_triangles': int((ar < 1e-10).sum()), 'faces': int(len(f)),
            'volume_mm3': round(float(m.volume), 1),
            'bounds_min': [round(float(x), 2) for x in v.min(0)], 'bounds_max': [round(float(x), 2) for x in v.max(0)]}


def render(bodies, ppm=2.0):
    P_ = []; C_ = []
    for mesh, base, alpha in bodies:
        v = np.asarray(mesh.vertices, float); f = np.asarray(mesh.faces, int)
        vn = np.asarray(mesh.vertex_normals, float)
        L = np.array([-0.28, 0.38, 0.92]); Vv = np.array([0, 0, 1.0])
        L = L / np.linalg.norm(L); Hv = L + Vv; Hv /= np.linalg.norm(Hv)
        ndl = np.clip(np.abs(vn @ L), 0, 1); ndv = np.clip(np.abs(vn @ Vv), 0, 1); ndh = np.clip(np.abs(vn @ Hv), 0, 1)
        b = np.asarray(base, float)[None, :]
        if alpha < 1.0:
            cc = b * (0.30 + 0.80 * ndl)[:, None] * (0.68 + 0.32 * ndv)[:, None]
            cc = cc + np.array([46, 96, 14])[None, :] * (0.45 * ndl ** 1.4)[:, None]
            cc = cc + np.array([250, 255, 190])[None, :] * (0.60 * ndh ** 24)[:, None]
            cc = cc + np.array([255, 255, 235])[None, :] * (0.45 * ndh ** 80)[:, None]
            cc = cc + np.array([135, 240, 55])[None, :] * (0.60 * (1 - ndv) ** 2.2)[:, None]
        else:
            cc = b * (0.42 + 0.64 * ndl)[:, None] + np.array([255, 250, 228])[None, :] * (0.46 * ndh ** 20)[:, None]
        cc = np.clip(cc, 0, 255); tri = v[f]; ct = cc[f]
        p = tri[:, :, [0, 1]]; dep = tri[:, :, 2].mean(1); order = np.argsort(dep)
        P_.append(p[order]); C_.append(ct[order])
    P = np.concatenate(P_); C = np.concatenate(C_)
    mn = P.reshape(-1, 2).min(0); mx = P.reshape(-1, 2).max(0)
    Wp = int(np.ceil((mx[0] - mn[0]) * ppm)) + 44; Hp = int(np.ceil((mx[1] - mn[1]) * ppm)) + 44
    px_ = (P[:, :, 0] - mn[0]) * ppm + 22; py_ = (mx[1] - P[:, :, 1]) * ppm + 22
    img = np.tile(BG, (Hp, Wp, 1)); a = 0.90
    for i in range(len(P)):
        x0 = int(np.floor(px_[i].min())); x1 = int(np.ceil(px_[i].max())); y0 = int(np.floor(py_[i].min())); y1 = int(np.ceil(py_[i].max()))
        if x1 < x0 or y1 < y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        ax, ay = px_[i, 0], py_[i, 0]; bx, by = px_[i, 1], py_[i, 1]; cx, cy = px_[i, 2], py_[i, 2]
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-9: continue
        w0 = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / den; w1 = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / den; w2 = 1 - w0 - w1
        m = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
        if not m.any(): continue
        c = w0[:, :, None] * C[i, 0] + w1[:, :, None] * C[i, 1] + w2[:, :, None] * C[i, 2]
        sub = img[y0:y1 + 1, x0:x1 + 1]; sub[m] = sub[m] * (1 - a) + c[m] * a
    return np.clip(img, 0, 255).astype(np.uint8)


def main():
    t0 = time.time(); clock = time.strftime('%FT%TZ', time.gmtime())
    net = json.load(open(NETJ))
    mask, sc, (x0, y0), nh = build_mask()
    print('MASK holes', nh, 'area', round(mask.area, 1), flush=True)
    gel, wmax = panel_mesh(mask)
    gel = bend(gel, 1.0)
    gi = info(gel)
    print('GEL wt', gi['watertight'], 'faces', gi['faces'], 'vol', gi['volume_mm3'], flush=True)
    # pads at net positions (mask pixel coords mapped with the same transform)
    def fy(px, py):
        return (px - x0) * sc, (y0 - py) * sc
    def surf_z(x, y):
        d = float(shapely.distance(mask.boundary, Point(x, y)))
        dd = min(d, RR)
        return float(np.sqrt(max(0.0, RR ** 2 - (RR - dd) ** 2)) + 0.45)
    hw = []
    # sternum module: contour 29 bbox (305,361,67,162) -> centre (338.5,442)
    sx, sy = fy(338.5, 442.0)
    hw.append(('sternum_module', trimesh.creation.box(extents=[24.0, 84.0, 10.0]), sx, sy, 5.0))
    # chest discs: contour 49 bbox (102,158,65,68) centre (134.5,192); contour 43 (547,192,55,67) centre (574.5,225.5)
    for nm, (cpx, cpy), rad in (('chest_disc_left', (134.5, 192.0), 25.0), ('chest_disc_right', (574.5, 225.5), 25.0)):
        dx, dy = fy(cpx, cpy)
        hw.append((nm, trimesh.creation.cylinder(radius=rad, height=11.0, sections=40), dx, dy, 4.0))
    hw_b = []
    for nm, m, hx, hy, off in hw:
        z = surf_z(hx, hy) + off
        m.apply_translation([hx, hy, z])
        m = bend(m, 1.0)
        hw_b.append((nm, m))
    sxk = W / float(gel.bounds[1][0] - gel.bounds[0][0])
    gel.apply_transform(trimesh.transformations.scale_matrix(sxk, [1, 0, 0]))
    for _, hm in hw_b:
        hm.apply_transform(trimesh.transformations.scale_matrix(sxk, [1, 0, 0]))
    bodies = [('gel_panel', gel, GEL, 0.90)] + [(nm, m, np.array([26, 34, 28], float), 1.0) for nm, m in hw_b]
    per = []
    for nm, m, base, a in bodies:
        ci = info(m); ci['name'] = nm; per.append(ci)
        print('BODY', nm, 'wt', ci['watertight'], 'vol', ci['is_volume'], 'bnd', ci['boundary_edges'], 'nm', ci['nonmanifold_edges'], 'zero', ci['zero_area_triangles'], 'faces', ci['faces'], flush=True)
    asm = trimesh.util.concatenate([b[1] for b in bodies])
    stl = os.path.join(OUT, 'vest-front-d104.stl'); asm.export(stl)
    rl = trimesh.load(stl, force='mesh', process=True); comps = rl.split(only_watertight=False)
    bmin = np.asarray(asm.bounds[0]); bmax = np.asarray(asm.bounds[1]); bbox = [round(float(x), 2) for x in (bmax - bmin)]
    gelw = round(float(gel.bounds[1][0] - gel.bounds[0][0]), 2)
    print('SAVED comps', len(comps), 'all_wt', all(c.is_watertight for c in comps), 'bbox', bbox, 'gel_width', gelw, flush=True)
    rb = [(m, base, a) for _, m, base, a in bodies]
    img = render(rb, ppm=2.0)
    p1 = os.path.join(OUT, 'D104-vest-front.png'); cv2.imwrite(p1, img[:, :, ::-1])
    ref = cv2.cvtColor(cv2.imread(REF), cv2.COLOR_BGR2RGB)
    h = img.shape[0]; rw = int(round(ref.shape[1] * h / ref.shape[0])); refr = cv2.resize(ref, (rw, h), interpolation=cv2.INTER_AREA)
    canvas = np.full((h, img.shape[1] + rw + 24, 3), BG.astype(np.uint8)); canvas[:, :img.shape[1]] = img; canvas[:, img.shape[1] + 24:] = refr
    p2 = os.path.join(OUT, 'D104-vest-front-vs-reference.png'); cv2.imwrite(p2, canvas[:, :, ::-1])
    print('PIC front', img.shape, 'nonbg', round(float((np.abs(img.astype(int) - BG.astype(int)).sum(2) > 25).mean()), 3), flush=True)
    rep = {'job': 'D104 front gel panel from saved h1-58 net layout', 'clock_start': clock,
           'net_source': {'net_json': os.path.relpath(NETJ, ROOT), 'bridges_saved': len(net['bridges']),
                          'strand_count_saved': net['strand_count'], 'bays_saved': len(net['bays']),
                          'note': 'net.json bridges are 152 unconnected 0.8-7.7 mm skeleton fragments (no junction node list), so the band layout was read from the saved net mask with its measured band widths; widths vary with real band width, clamped 8..40 mm'},
           'geometry': {'type': 'front panel fused gel skin, rounded edges', 'width_mm': gelw, 'thickness_mm': TH,
                        'edge_radius_mm': RR, 'bend_radius_mm': B, 'holes': nh, 'band_width_range_mm': [8, 40],
                        'panels': 1, 'hardware_bodies': len(hw_b)},
           'bodies': per, 'saved_component_count': len(comps), 'all_components_watertight': bool(all(c.is_watertight for c in comps)),
           'overall_bbox_mm': bbox, 'stl': os.path.relpath(stl, ROOT), 'stl_sha256': sha(stl), 'stl_bytes': os.path.getsize(stl),
           'pictures': {'front': os.path.relpath(p1, ROOT), 'front_vs_reference': os.path.relpath(p2, ROOT)},
           'seconds': round(time.time() - t0, 2)}
    json.dump(rep, open(os.path.join(OUT, 'job-d104-report.json'), 'w'), indent=1)
    print('DONE', rep['seconds'], flush=True)


if __name__ == '__main__':
    main()
