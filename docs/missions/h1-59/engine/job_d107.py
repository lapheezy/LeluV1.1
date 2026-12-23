#!/usr/bin/env python3
"""D107: front gel panel from layout-d107.json only. No mask, no net, no old panel."""
import os, json, time, hashlib
import numpy as np, cv2, trimesh, shapely
from shapely.geometry import Polygon, Point, box as sbox
from shapely.affinity import rotate as srotate, translate as strans, scale as sscale
from shapely.ops import unary_union
from scipy.interpolate import splprep, splev
from scipy.spatial import Delaunay

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
OUT = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d107-vest-layout2')
os.makedirs(OUT, exist_ok=True)
LAYOUT = os.path.join(OUT, 'layout-d107.json')
REF = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d64/ref/front-crop.png')
W = 405.0; TH = 12.0; RR = 6.0
BG = np.array([122, 122, 122], float)
GEL_BASE = np.array([142, 203, 18], float); GEL_DARK = np.array([47, 95, 6], float); HILITE = np.array([240, 255, 192], float)
HWCOL = np.array([26, 32, 28], float)


def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def ell(cx, cy, rx, ry, rot_deg=0.0, n=96):
    p = Polygon([(rx * np.cos(a), ry * np.sin(a)) for a in np.linspace(0, 2 * np.pi, n, endpoint=False)])
    if rot_deg:
        p = srotate(p, rot_deg, origin=(0, 0))
    return strans(p, cx, cy)


def rrect(cx, cy, w, h, r):
    return strans(sbox(-w / 2, -h / 2, w / 2, h / 2).buffer(r, quad_segs=10).buffer(-r + 0.01).buffer(-0.01), cx, cy)


def main():
    t0 = time.time(); clock = time.strftime('%FT%TZ', time.gmtime())
    L = json.load(open(LAYOUT))
    # 2. outline: right half mirrored, smooth periodic spline
    rh = np.array(L['outer_outline_right_half'], float)
    full = np.vstack([rh, np.column_stack([-rh[::-1, 0], rh[::-1, 1]])[1:-1]])
    seg = np.linalg.norm(np.roll(full, -1, axis=0) - full, axis=1)
    cum = np.concatenate([[0], np.cumsum(seg)])
    u = np.linspace(0, cum[-1], 2000, endpoint=False)
    fx = np.interp(u, cum, np.append(full[:, 0], full[0, 0])); fy = np.interp(u, cum, np.append(full[:, 1], full[0, 1]))
    tck, _ = splprep([fx, fy], s=len(u) * 0.30 ** 2, per=1, k=3)
    ox, oy = splev(np.linspace(0, 1, 3000, endpoint=False), tck)
    outer = Polygon(np.column_stack([ox, oy])).buffer(0)
    if outer.geom_type == 'MultiPolygon':
        outer = max(outer.geoms, key=lambda q: q.area)
    # 4. drips: smooth taper to bulbous tip from the hem
    def hem_y(x):
        sel = rh[:, 1] < 130
        xs = np.abs(rh[sel, 0]); ys = rh[sel, 1]; o = np.argsort(xs)
        return float(np.interp(abs(x), xs[o], ys[o]))
    drips = []
    for d in L['drips_right_half']:
        for sg in (1, -1):
            x = sg * d['x']; rw = d['root_w']; ln = d['length']; R = 0.60 * rw
            yh = hem_y(x) + 6.0; ybot = yh - ln - 6.0; yc = ybot + R
            taper = Polygon([(x - rw / 2, yh), (x + rw / 2, yh), (x + 0.85 * R, yc), (x - 0.85 * R, yc)])
            bulb = Point(x, yc).buffer(R, quad_segs=16)
            drips.append(unary_union([taper, bulb]).buffer(0.01).buffer(-0.01))
    gel2d = unary_union([outer] + drips).buffer(0)
    # 3. holes exactly as given, mirrored, no shrink, no move
    holes = []
    for h in L['holes_right_half']:
        for sg in (1, -1):
            holes.append(ell(sg * h['x'], h['y'], h['rx'], h['ry'], sg * h['rot']))
    mask = gel2d
    for hp in holes:
        mask = mask.difference(hp)
    # sternum centre strip stays solid (it is between the mirrored inner holes)
    mask = mask.buffer(0)
    if mask.geom_type == 'MultiPolygon':
        mask = max(mask.geoms, key=lambda q: q.area)
    # remove pinch points where boundaries touch
    for _ in range(8):
        rings = [np.asarray(mask.exterior.coords)[:-1]] + [np.asarray(rr.coords)[:-1] for rr in mask.interiors]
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
            mask = mask.difference(Point(cx, cy).buffer(1.2))
        mask = mask.buffer(0)
        if mask.geom_type == 'MultiPolygon':
            mask = max(mask.geoms, key=lambda q: q.area)
    SX = W / float(mask.bounds[2] - mask.bounds[0])
    print('HOLES', len(holes), 'interiors', len(mask.interiors), 'SX', round(SX, 5), flush=True)
    # 5. fine heightfield panel: 1.5 mm grid, 1.2 mm boundary spacing, 6 mm lip radius
    def build_gel(mask):
        bnd = mask.boundary; sseg = shapely.segmentize(bnd, 1.2)
        geoms = list(sseg.geoms) if sseg.geom_type == 'MultiLineString' else [sseg]
        bp = np.vstack([np.asarray(g.coords)[:, :2] for g in geoms])
        minx, miny, maxx, maxy = mask.bounds
        gx = np.arange(minx + 0.75, maxx, 1.5); gy = np.arange(miny + 0.75, maxy, 1.5)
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
        print('FIX pass', _try, 'nm edges', int((cc > 2).sum()), 'cuts', len(bad), flush=True)
        if len(bad) == 0:
            break
        for cx, cy in bad:
            mask = mask.difference(Point(cx, cy).buffer(2.2))
        mask = mask.buffer(0)
        if mask.geom_type == 'MultiPolygon':
            mask = max(mask.geoms, key=lambda q: q.area)
    gel.apply_transform(trimesh.transformations.scale_matrix(SX, [1, 0, 0]))
    print('GEL faces', len(gel.faces), 'wt', gel.is_watertight, 'dropped', dropped, flush=True)
    # 4. rounded hardware at given positions
    H = L['hardware']; hw = []
    sm = H['sternum_module']
    hw.append(('sternum_module', trimesh.creation.extrude_polygon(rrect(0, 0, sm['w'] * SX, sm['h'], 8.0), height=9.0), sm['x'] * SX, sm['y'], 3.5))
    for cd in H['chest_discs']:
        for sg in (1, -1):
            hw.append((f'chest_disc_{"R" if sg > 0 else "L"}', trimesh.creation.cylinder(radius=cd['r'] * SX, height=9.0, sections=64), sg * cd['x'] * SX, cd['y'], 3.0))
    for wb in H['waist_buckles']:
        for sg in (1, -1):
            hw.append((f'waist_buckle_{"R" if sg > 0 else "L"}', trimesh.creation.extrude_polygon(rrect(0, 0, wb['w'] * SX, wb['h'], 6.0), height=10.0), sg * wb['x'] * SX, wb['y'], 4.0))
    def surf_z(x, y):
        if not shapely.contains_xy(mask, x, y):
            return RR
        dd2 = min(float(shapely.distance(bnd, Point(x, y))), RR)
        return float(np.sqrt(max(0.0, RR ** 2 - (RR - dd2) ** 2)))
    hw_b = []
    for nm, m, x, y, off in hw:
        z0 = surf_z(x, y) + off - (m.bounds[0][2] + m.bounds[1][2]) / 2.0
        m.apply_translation([x, y, z0])
        hw_b.append((nm, m))
    bodies = [('gel_panel', gel, GEL_BASE, 0.92, True)] + [(nm, m, HWCOL, 1.0, False) for nm, m in hw_b]
    def info(m):
        v = np.asarray(m.vertices); ff = np.asarray(m.faces)
        e = np.sort(np.vstack([ff[:, [0, 1]], ff[:, [1, 2]], ff[:, [2, 0]]]), axis=1)
        u, cc = np.unique(e, axis=0, return_counts=True)
        tr = v[ff]; ar = 0.5 * np.linalg.norm(np.cross(tr[:, 1] - tr[:, 0], tr[:, 2] - tr[:, 0]), axis=1)
        return {'watertight': bool(m.is_watertight), 'is_volume': bool(m.is_volume), 'boundary_edges': int((cc == 1).sum()),
                'nonmanifold_edges': int((cc > 2).sum()), 'zero_area_triangles': int((ar < 1e-10).sum()), 'faces': int(len(ff)),
                'volume_mm3': round(float(m.volume), 1), 'bounds_min': [round(float(x), 2) for x in v.min(0)],
                'bounds_max': [round(float(x), 2) for x in v.max(0)]}
    per = []
    for nm, m, base, a, isgel in bodies:
        ci = info(m); ci['name'] = nm; per.append(ci)
        print('BODY', nm, 'wt', ci['watertight'], 'vol', ci['is_volume'], 'bnd', ci['boundary_edges'], 'nm', ci['nonmanifold_edges'], 'zero', ci['zero_area_triangles'], 'faces', ci['faces'], flush=True)
    asm = trimesh.util.concatenate([b[1] for b in bodies])
    stl = os.path.join(OUT, 'vest-front-d107.stl'); asm.export(stl)
    rl = trimesh.load(stl, force='mesh', process=True); comps = rl.split(only_watertight=False)
    bbox = [round(float(asm.bounds[1][i] - asm.bounds[0][i]), 2) for i in range(3)]
    gelw = round(float(gel.bounds[1][0] - gel.bounds[0][0]), 2)
    print('SAVED comps', len(comps), 'all_wt', all(c.is_watertight for c in comps), 'bbox', bbox, 'gel_width', gelw, flush=True)
    def render(view_bounds=None, ppm=2.0):
        P_ = []; C_ = []
        Lv = np.array([-0.28, 0.38, 0.92]); Vv = np.array([0, 0, 1.0])
        Lv = Lv / np.linalg.norm(Lv); Hv = Lv + Vv; Hv /= np.linalg.norm(Hv)
        for nm, mesh, base, alpha, isgel in bodies:
            v = np.asarray(mesh.vertices, float); ff = np.asarray(mesh.faces, int)
            vn = np.asarray(mesh.vertex_normals, float)
            ndl = np.clip(np.abs(vn @ Lv), 0, 1); ndv = np.clip(np.abs(vn @ Vv), 0, 1); ndh = np.clip(np.abs(vn @ Hv), 0, 1)
            if isgel:
                cc = GEL_DARK[None, :] + (GEL_BASE - GEL_DARK)[None, :] * (0.10 + 0.95 * ndl)[:, None] * (0.55 + 0.45 * ndv)[:, None]
                cc = cc + HILITE[None, :] * (0.60 * ndh ** 22)[:, None]
                cc = cc + np.array([235, 255, 170])[None, :] * (0.45 * ndh ** 90)[:, None]
                cc = cc + np.array([180, 235, 70])[None, :] * (0.55 * (1 - ndv) ** 2.2)[:, None]
            else:
                cc = base[None, :] * (0.45 + 0.7 * ndl)[:, None] + HILITE[None, :] * (0.30 * ndh ** 24)[:, None]
            cc = np.clip(cc, 0, 255); tr = v[ff]; ct = cc[ff]
            p = tr[:, :, [0, 1]]; dep = tr[:, :, 2].mean(1); o = np.argsort(dep)
            P_.append(p[o]); C_.append(ct[o])
        P = np.concatenate(P_); C = np.concatenate(C_)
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
    p1 = os.path.join(OUT, 'D107-vest-front.png'); cv2.imwrite(p1, img[:, :, ::-1])
    ref = cv2.cvtColor(cv2.imread(REF), cv2.COLOR_BGR2RGB)
    hh = img.shape[0]; rw = int(round(ref.shape[1] * hh / ref.shape[0])); refr = cv2.resize(ref, (rw, hh), interpolation=cv2.INTER_AREA)
    canvas = np.full((hh, img.shape[1] + rw + 24, 3), BG.astype(np.uint8)); canvas[:, :img.shape[1]] = img; canvas[:, img.shape[1] + 24:] = refr
    p2 = os.path.join(OUT, 'D107-vest-front-vs-reference.png'); cv2.imwrite(p2, canvas[:, :, ::-1])
    # zoom: neck scoop + one hole lip at 7 px/mm
    z1 = render(((0, 250), (130, 430)), ppm=7.0)
    z2 = render(((20, 200), (120, 300)), ppm=7.0)
    hmax = max(z1.shape[0], z2.shape[0])
    sheet = np.tile(BG, (hmax, z1.shape[1] + z2.shape[1] + 20, 1)).astype(np.uint8)
    sheet[:z1.shape[0], :z1.shape[1]] = z1; sheet[:z2.shape[0], z1.shape[1] + 20:] = z2
    p3 = os.path.join(OUT, 'D107-zoom-neck-lip.png'); cv2.imwrite(p3, sheet[:, :, ::-1])
    print('PIC front', img.shape, 'zoom', sheet.shape, flush=True)
    rep = {'job': 'D107 front gel panel from fixed layout', 'clock_start': clock,
           'layout': {'file': os.path.relpath(LAYOUT, ROOT), 'sha256': sha(LAYOUT), 'width_mm': L['width_mm'], 'height_mm': L['height_mm']},
           'geometry': {'width_mm': gelw, 'thickness_mm': TH, 'lip_radius_mm': RR, 'holes': len(holes),
                        'holes_shrunk': 0, 'holes_moved': 0, 'drips': len(drips), 'hardware_bodies': len(hw_b),
                        'dropped_debris_faces': dropped, 'surface_grid_mm': 1.5, 'x_scale_for_405': round(SX, 5)},
           'bodies': per, 'saved_component_count': len(comps), 'all_components_watertight': bool(all(c.is_watertight for c in comps)),
           'overall_bbox_mm': bbox, 'stl': os.path.relpath(stl, ROOT), 'stl_sha256': sha(stl), 'stl_bytes': os.path.getsize(stl),
           'pictures': {'front': os.path.relpath(p1, ROOT), 'front_vs_reference': os.path.relpath(p2, ROOT), 'zoom': os.path.relpath(p3, ROOT)},
           'seconds': round(time.time() - t0, 2)}
    json.dump(rep, open(os.path.join(OUT, 'job-d107-report.json'), 'w'), indent=1)
    print('DONE', rep['seconds'], flush=True)


if __name__ == '__main__':
    main()
