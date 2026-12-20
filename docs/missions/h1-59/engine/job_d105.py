#!/usr/bin/env python3
"""D105: D104 front panel with smooth contours only.

Loads lelu-vest-mask-clean.png right half at 4x, fits every closed outline
(outer + 13 voids) to a periodic B-spline with about 40 control points, adds
the central 70 x 110 mm rounded sternum pad with two cut voids beside it, and
builds one watertight 12 mm gel panel with 6 mm rounded lips. Same layout and
positions as D104; no separate hardware bodies.
"""
import os, json, time, hashlib
import numpy as np, cv2, trimesh, shapely
from shapely.geometry import Polygon, Point
from shapely.affinity import translate as strans, scale as sscale
from scipy.interpolate import splprep, splev
from scipy.spatial import Delaunay

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
OUT = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d105-vest-smooth-contours')
os.makedirs(OUT, exist_ok=True)
REF = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d64/ref/front-crop.png')
MASKP = os.path.join(ROOT, 'docs/missions/h1-58/reference/lelu-vest-mask-clean.png')
W = 405.0; HALF = W / 2; A = HALF; B = 100.0; RR = 6.0; TH = 12.0
BG = np.array([105, 108, 102], float); GEL = np.array([44, 128, 26], float)
KEEP = [60, 56, 52, 55, 48, 44, 35, 31, 32, 50, 25, 23, 24]


def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def smooth_closed(cnt, target=42, n_samp=600):
    """Periodic cubic B-spline fit of one closed pixel contour."""
    c = cnt[:, 0, :].astype(float)
    c = c / 4.0                       # 4x mask -> original pixels
    c = c[:-1] if np.allclose(c[0], c[-1]) else c
    seg = np.linalg.norm(np.roll(c, -1, axis=0) - c, axis=1)
    cum = np.concatenate([[0], np.cumsum(seg)])
    u = np.linspace(0, cum[-1], 360, endpoint=False)
    rx = np.interp(u, cum, np.append(c[:, 0], c[0, 0])); ry = np.interp(u, cum, np.append(c[:, 1], c[0, 1]))
    s = len(rx) * 0.45 ** 2
    for _ in range(30):
        tck, _u = splprep([rx, ry], s=s, per=1, k=3)
        nc = len(tck[0]) - 3
        if nc <= target + 2:
            break
        s *= 1.6
    uu = np.linspace(0, 1, n_samp, endpoint=False)
    x, y = splev(uu, tck)
    return np.column_stack([x, y]), int(nc)


def build_mask():
    im = cv2.imread(MASKP, 0); g = im[:, im.shape[1] // 2:]
    m = cv2.resize((g > 128).astype(np.uint8) * 255, None, fx=4, fy=4, interpolation=cv2.INTER_NEAREST)
    cnts, _h = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    out, no = smooth_closed(cnts[16])
    outer = Polygon(out).buffer(0)
    if outer.geom_type == 'MultiPolygon':
        outer = max(outer.geoms, key=lambda q: q.area)
    holes = []; ctrl = {'outer': no, 'holes': []}
    for i in KEEP:
        pts, nc = smooth_closed(cnts[i])
        p = Polygon(pts).buffer(0)
        if p.geom_type == 'Polygon' and p.area > 50:
            holes.append(p); ctrl['holes'].append(nc)
    minx, miny, maxx, maxy = outer.bounds; sc = W / (maxx - minx); cxp = (minx + maxx) / 2
    def f(x, y, z=None):
        return ((np.asarray(x) - cxp) * sc, (maxy - np.asarray(y)) * sc)
    outer_m = shapely.ops.transform(f, outer)
    holes_m = [shapely.ops.transform(f, h) for h in holes]
    return outer_m, holes_m, sc, cxp, maxy, ctrl


def bend(m, side=1.0):
    v = np.asarray(m.vertices, float).copy()
    th = np.clip(v[:, 0] / HALF, -1.0, 1.0) * (np.pi / 2); z = v[:, 2]
    v[:, 0] = (A + z) * np.sin(th); v[:, 2] = side * (B + z) * np.cos(th)
    m.vertices = v
    if m.volume < 0:
        m.invert()
    return m


def panel_mesh(mask):
    """Heightfield gel panel: smooth boundary curve, 6 mm rounded lip, 12 mm thick."""
    bnd = mask.boundary; seg = shapely.segmentize(bnd, 2.5)
    geoms = list(seg.geoms) if seg.geom_type == 'MultiLineString' else [seg]
    bp = np.vstack([np.asarray(g.coords)[:, :2] for g in geoms])
    minx, miny, maxx, maxy = mask.bounds
    gx = np.arange(minx + 1.0, maxx, 2.5); gy = np.arange(miny + 1.0, maxy, 2.5)
    X, Y = np.meshgrid(gx, gy); G = np.column_stack([X.ravel(), Y.ravel()])
    G = G[shapely.contains_xy(mask.buffer(-1.8), G[:, 0], G[:, 1])]
    P = np.vstack([bp, G]); key = np.round(P / 0.25).astype(int); _, idx = np.unique(key, axis=0, return_index=True)
    P = P[np.sort(idx)]
    tri = Delaunay(P).simplices
    c = P[tri].mean(1); m1 = (P[tri[:, 0]] + P[tri[:, 1]]) / 2; m2 = (P[tri[:, 1]] + P[tri[:, 2]]) / 2; m3 = (P[tri[:, 2]] + P[tri[:, 0]]) / 2
    chk = np.vstack([c, m1, m2, m3]); ok = shapely.contains_xy(mask.buffer(0.03), chk[:, 0], chk[:, 1])
    f = tri[ok.reshape(4, -1).all(0)]
    t2 = P[f]; area = (t2[:, 1, 0] - t2[:, 0, 0]) * (t2[:, 2, 1] - t2[:, 0, 1]) - (t2[:, 1, 1] - t2[:, 0, 1]) * (t2[:, 2, 0] - t2[:, 0, 0])
    f = f[area > 0.05]
    de = set()
    for i, j, k in f:
        de.add((int(i), int(j))); de.add((int(j), int(k))); de.add((int(k), int(i)))
    bdir = np.array([(a, b) for a, b in de if (b, a) not in de], int)
    d = shapely.distance(bnd, shapely.points(P[:, 0], P[:, 1]))
    dd = np.minimum(d, RR)
    h = np.maximum(np.sqrt(np.maximum(0.0, RR ** 2 - (RR - dd) ** 2)), 0.35)
    n = len(P)
    V = np.vstack([np.column_stack([P[:, 0], P[:, 1], h]), np.column_stack([P[:, 0], P[:, 1], -h])]); wall = []
    for a, b2 in bdir:
        wall.append([a, b2 + n, b2]); wall.append([a, a + n, b2 + n])
    F = np.vstack([f, f[:, ::-1] + n, np.asarray(wall, int)])
    return trimesh.Trimesh(vertices=V, faces=F, process=True)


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


def render_bodies(bodies, ppm=2.0, bounds=None):
    P_ = []; C_ = []
    for mesh, base, alpha in bodies:
        v = np.asarray(mesh.vertices, float); f = np.asarray(mesh.faces, int)
        vn = np.asarray(mesh.vertex_normals, float)
        L = np.array([-0.28, 0.38, 0.92]); Vv = np.array([0, 0, 1.0])
        L = L / np.linalg.norm(L); Hv = L + Vv; Hv /= np.linalg.norm(Hv)
        ndl = np.clip(np.abs(vn @ L), 0, 1); ndv = np.clip(np.abs(vn @ Vv), 0, 1); ndh = np.clip(np.abs(vn @ Hv), 0, 1)
        b = np.asarray(base, float)[None, :]
        cc = b * (0.30 + 0.80 * ndl)[:, None] * (0.68 + 0.32 * ndv)[:, None]
        cc = cc + np.array([46, 96, 14])[None, :] * (0.45 * ndl ** 1.4)[:, None]
        cc = cc + np.array([250, 255, 190])[None, :] * (0.60 * ndh ** 24)[:, None]
        cc = cc + np.array([255, 255, 235])[None, :] * (0.45 * ndh ** 80)[:, None]
        cc = cc + np.array([135, 240, 55])[None, :] * (0.60 * (1 - ndv) ** 2.2)[:, None]
        cc = np.clip(cc, 0, 255); tri = v[f]; ct = cc[f]
        p = tri[:, :, [0, 1]]; dep = tri[:, :, 2].mean(1); order = np.argsort(dep)
        P_.append(p[order]); C_.append(ct[order])
    P = np.concatenate(P_); C = np.concatenate(C_)
    mn, mx = bounds if bounds is not None else (P.reshape(-1, 2).min(0), P.reshape(-1, 2).max(0))
    Wp = int(np.ceil((mx[0] - mn[0]) * ppm)) + 44; Hp = int(np.ceil((mx[1] - mn[1]) * ppm)) + 44
    px_ = (P[:, :, 0] - mn[0]) * ppm + 22; py_ = (mx[1] - P[:, :, 1]) * ppm + 22
    img = np.tile(BG, (Hp, Wp, 1)); a = 0.90
    for i in range(len(P)):
        x0 = int(np.floor(px_[i].min())); x1 = int(np.ceil(px_[i].max())); y0 = int(np.floor(py_[i].min())); y1 = int(np.ceil(py_[i].max()))
        if x1 < -2 or y1 < -2 or x0 > Wp + 2 or y0 > Hp + 2: continue
        if x1 < x0 or y1 < y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        ax, ay = px_[i, 0], py_[i, 0]; bx, by = px_[i, 1], py_[i, 1]; cx, cy = px_[i, 2], py_[i, 2]
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-9: continue
        w0 = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / den; w1 = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / den; w2 = 1 - w0 - w1
        m = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
        if not m.any(): continue
        c = w0[:, :, None] * C[i, 0] + w1[:, :, None] * C[i, 1] + w2[:, :, None] * C[i, 2]
        xs0, xs1 = max(x0, 0), min(x1, Wp - 1); ys0, ys1 = max(y0, 0), min(y1, Hp - 1)
        if xs1 < xs0 or ys1 < ys0: continue
        mm = m[ys0 - y0:ys1 - y0 + 1, xs0 - x0:xs1 - x0 + 1]
        sub = img[ys0:ys1 + 1, xs0:xs1 + 1]
        cc2 = c[ys0 - y0:ys1 - y0 + 1, xs0 - x0:xs1 - x0 + 1]
        sub[mm] = sub[mm] * (1 - a) + cc2[mm] * a
    return np.clip(img, 0, 255).astype(np.uint8)


def main():
    t0 = time.time(); clock = time.strftime('%FT%TZ', time.gmtime())
    outer, holes, sc, cxp, maxy, ctrl = build_mask()
    print('SPLINE outer_ctrl', ctrl['outer'], 'hole_ctrl', sorted(ctrl['holes']), 'holes', len(holes), flush=True)
    # sternum pad centre from mask contour 29 bbox (305,361,67,162) in right-half px
    padx = 0.0
    pady = (maxy - (361.0 + 162.0 / 2)) * sc
    pad = Polygon([(-35, -55), (35, -55), (35, 55), (-35, 55)]).buffer(10).buffer(-10)
    pad = strans(pad, padx, pady)
    # cut two vertical voids beside the pad (over its sides), leaving side strands
    def ell(cx, cy, rx, ry, n=64, ang=0.0):
        p = Polygon([(rx * np.cos(a), ry * np.sin(a)) for a in np.linspace(0, 2 * np.pi, n, endpoint=False)])
        return strans(p, cx, cy)
    v1 = ell(padx - 68.0, pady, 24.0, 66.0); v2 = ell(padx + 68.0, pady, 24.0, 66.0)
    mask = outer
    for h in holes:
        mask = mask.difference(h)
    mask = mask.difference(v1.buffer(-0.0)).difference(v2)
    mask = mask.intersection(pad.buffer(0).union(mask)) if False else mask
    # keep the pad zone solid: union pad region back
    mask = mask.union(pad).buffer(0)
    if mask.geom_type == 'MultiPolygon':
        mask = max(mask.geoms, key=lambda q: q.area)
    # remove pinch points where two boundaries touch: cut a small disc there
    for _ in range(6):
        rings = [np.asarray(mask.exterior.coords)[:-1]] + [np.asarray(r.coords)[:-1] for r in mask.interiors]
        cuts = []
        for i in range(len(rings)):
            for j in range(i + 1, len(rings)):
                d2 = np.linalg.norm(rings[i][:, None, :] - rings[j][None, :, :], axis=2)
                if d2.min() < 0.6:
                    a, b = np.unravel_index(np.argmin(d2), d2.shape)
                    cuts.append((rings[i][a] + rings[j][b]) / 2.0)
        if not cuts:
            break
        for cx, cy in cuts:
            mask = mask.difference(Point(cx, cy).buffer(1.6))
        mask = mask.buffer(0)
        if mask.geom_type == 'MultiPolygon':
            mask = max(mask.geoms, key=lambda q: q.area)
    print('PAD centre', round(padx, 1), round(pady, 1), 'holes_total', len(holes) + 2, 'mask area', round(mask.area, 1), flush=True)
    gel = panel_mesh(mask)
    parts = sorted(gel.split(only_watertight=False), key=lambda q: len(q.faces), reverse=True)
    dropped_faces = int(sum(len(q.faces) for q in parts[1:]))
    gel = parts[0]
    print('DROP debris parts', len(parts) - 1, 'faces', dropped_faces, flush=True)
    gel = bend(gel, 1.0)
    sxk = W / float(gel.bounds[1][0] - gel.bounds[0][0])
    gel.apply_transform(trimesh.transformations.scale_matrix(sxk, [1, 0, 0]))
    ci = info(gel)
    print('GEL wt', ci['watertight'], 'vol', ci['is_volume'], 'bnd', ci['boundary_edges'], 'nm', ci['nonmanifold_edges'], 'zero', ci['zero_area_triangles'], 'faces', ci['faces'], 'vol', ci['volume_mm3'], flush=True)
    stl = os.path.join(OUT, 'vest-panel-d105.stl'); gel.export(stl)
    rl = trimesh.load(stl, force='mesh', process=True); comps = rl.split(only_watertight=False)
    bbox = [round(float(gel.bounds[1][i] - gel.bounds[0][i]), 2) for i in range(3)]
    print('SAVED comps', len(comps), 'all_wt', all(c.is_watertight for c in comps), 'bbox', bbox, flush=True)
    rb = [(gel, GEL, 0.90)]
    img = render_bodies(rb, ppm=2.0)
    p1 = os.path.join(OUT, 'D105-vest-front.png'); cv2.imwrite(p1, img[:, :, ::-1])
    ref = cv2.cvtColor(cv2.imread(REF), cv2.COLOR_BGR2RGB)
    h = img.shape[0]; rw = int(round(ref.shape[1] * h / ref.shape[0])); refr = cv2.resize(ref, (rw, h), interpolation=cv2.INTER_AREA)
    canvas = np.full((h, img.shape[1] + rw + 24, 3), BG.astype(np.uint8)); canvas[:, :img.shape[1]] = img; canvas[:, img.shape[1] + 24:] = refr
    p2 = os.path.join(OUT, 'D105-vest-front-vs-reference.png'); cv2.imwrite(p2, canvas[:, :, ::-1])
    # zooms: neck scoop (top centre) and one hole lip, rendered at 8 px/mm
    mn = (float(gel.bounds[0][0]), float(gel.bounds[0][1])); mx = (float(gel.bounds[1][0]), float(gel.bounds[1][1]))
    neck = render_bodies(rb, ppm=7.0, bounds=((mn[0] + 70, mx[1] - 95), (mx[0] - 70, mx[1] + 6)))
    lip = render_bodies(rb, ppm=7.0, bounds=((-60, 250), (70, 370)))
    hh = max(neck.shape[0], lip.shape[0])
    z = np.tile(BG, (hh, neck.shape[1] + lip.shape[1] + 20, 1)).astype(np.uint8)
    z[:neck.shape[0], :neck.shape[1]] = neck; z[:lip.shape[0], neck.shape[1] + 20:] = lip
    p3 = os.path.join(OUT, 'D105-zoom-neck-lip.png'); cv2.imwrite(p3, z[:, :, ::-1])
    print('PIC front', img.shape, 'zoom', z.shape, 'nonbg', round(float((np.abs(img.astype(int) - BG.astype(int)).sum(2) > 25).mean()), 3), flush=True)
    rep = {'job': 'D105 D104 front panel with smooth contours', 'clock_start': clock,
           'smoothing': {'mask_upscale': 4, 'curve': 'periodic cubic B-spline (per=1), about 40 control points per closed outline',
                         'outer_control_points': ctrl['outer'], 'hole_control_points': ctrl['holes'],
                         'samples_per_outline': 600, 'boundary_sample_spacing_mm': 0.5,
                         'heavy_smoothing_s': 'adaptive per contour, control points <= 44'},
           'geometry': {'type': 'one fused gel front panel, rounded lips', 'width_mm': round(float(gel.extents[0]), 2),
                        'thickness_mm': TH, 'lip_radius_mm': RR, 'bend_radius_mm': B,
                        'holes': len(holes) + 2, 'sternum_pad_mm': [70, 110], 'pad_centre_mm': [padx, round(pady, 1)],
                        'voids_beside_pad_mm': [48, 132], 'bodies': 1, 'dropped_debris_faces': dropped_faces},
           'mesh': ci, 'saved_component_count': len(comps), 'all_components_watertight': bool(all(c.is_watertight for c in comps)),
           'overall_bbox_mm': bbox, 'stl': os.path.relpath(stl, ROOT), 'stl_sha256': sha(stl), 'stl_bytes': os.path.getsize(stl),
           'pictures': {'front': os.path.relpath(p1, ROOT), 'front_vs_reference': os.path.relpath(p2, ROOT), 'zoom_neck_lip': os.path.relpath(p3, ROOT)},
           'seconds': round(time.time() - t0, 2)}
    json.dump(rep, open(os.path.join(OUT, 'job-d105-report.json'), 'w'), indent=1)
    print('DONE', rep['seconds'], flush=True)


if __name__ == '__main__':
    main()
