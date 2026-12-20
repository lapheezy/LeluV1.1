#!/usr/bin/env python3
"""D123: wet surface on the D121 gel (noise + dimples), new Blinn-Phong shading, bevels, 8 px/mm with 3x supersampling."""
import os, json, time, glob, shutil
import numpy as np, cv2, trimesh
from scipy.spatial import cKDTree
from shapely.geometry import MultiPoint
import shapely

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
SRC = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d121-vest-buckle-bulge')
OUT = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d123-vest-wet')
os.makedirs(OUT, exist_ok=True)
REF = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d64/ref/front-crop.png')
PPM = 8.0; SS = 3; PPM_R = PPM * SS
BACK = np.array([30, 32, 35], np.uint8)
DARK = np.array([47, 106, 6], float)      # #2f6a06 thick gel
THIN = np.array([168, 217, 42], float)    # #a8d92a thin gel
SPEC = np.array([240, 255, 210], float); RIMC = np.array([190, 240, 150], float)
CHAR = np.array([28, 28, 30], float); RING = np.array([142, 203, 18], float)
LK = np.array([-0.50, 0.58, 0.64]); LK /= np.linalg.norm(LK)
LF = np.array([0.75, 0.05, 0.55]); LF /= np.linalg.norm(LF)
KEY_C = np.array([1.00, 0.98, 0.92]); FILL_C = np.array([0.60, 0.82, 0.80])
NOISE_AMP = 0.8; DIMPLE_DEPTH = 1.2; EDGE_FADE = 8.0
SH_STRENGTH = 0.15


def normals(v, f):
    n = np.zeros_like(v)
    tr = v[f]; fn = np.cross(tr[:, 1] - tr[:, 0], tr[:, 2] - tr[:, 0])
    for k in range(3):
        np.add.at(n, f[:, k], fn)
    ln = np.linalg.norm(n, axis=1, keepdims=True); ln[ln < 1e-12] = 1.0
    return n / ln


def shade_gel(v, f, shadow_poly, bnd_tree):
    n = normals(v, f); n = np.where(n[:, 2:3] < 0, -n, n)
    d = bnd_tree.query(v[:, :2])[0]
    thin = np.clip(1.0 - d / 14.0, 0.0, 1.0)
    alb = DARK[None, :] + (THIN - DARK)[None, :] * thin[:, None]
    vn = np.array([0, 0, 1.0]); hk = LK + vn; hk /= np.linalg.norm(hk); hf = LF + vn; hf /= np.linalg.norm(hf)
    ndlk = np.clip(n @ LK, 0, 1); ndlf = np.clip(n @ LF, 0, 1); ndv = np.clip(n @ vn, 0, 1)
    ndhk = np.clip(n @ hk, 0, 1); ndhf = np.clip(n @ hf, 0, 1)
    # contact shadows (3 mm soft edge)
    shk = np.ones(len(v))
    if shadow_poly is not None and not shadow_poly.is_empty:
        inside = shapely.contains_xy(shadow_poly, v[:, 0], v[:, 1])
        din = shapely.distance(shadow_poly.boundary, shapely.points(v[:, 0], v[:, 1]))
        edge = np.clip(din / 3.0, 0.0, 1.0)
        shk = np.where(inside, SH_STRENGTH + (1 - SH_STRENGTH) * edge, 1.0)
    col = alb * (0.06 + KEY_C[None, :] * (0.85 * ndlk * shk)[:, None] + FILL_C[None, :] * (0.25 * ndlf)[:, None])
    sheen = (0.25 * ndhk ** 12 + 0.90 * ndhk ** 90) * shk
    col = col + SPEC[None, :] * (sheen * (0.30 + 0.70 * ndlk))[:, None]
    col = col + SPEC[None, :] * (0.10 * ndhf ** 14 + 0.22 * ndhf ** 90)[:, None] * FILL_C[None, :]
    rim = 0.35 * (1 - ndv) ** 3.5 * (0.25 + 0.75 * ndlk * shk)
    col = col + RIMC[None, :] * rim[:, None]
    occ = 0.35 * np.clip(1.0 - d / 5.0, 0.0, 1.0)
    col = col * (1.0 - occ[:, None])
    return np.clip(col, 0, 255)


def shade_part(v, f, base):
    n = normals(v, f); n = np.where(n[:, 2:3] < 0, -n, n)
    vn = np.array([0, 0, 1.0]); hk = LK + vn; hk /= np.linalg.norm(hk); hf = LF + vn; hf /= np.linalg.norm(hf)
    ndlk = np.clip(n @ LK, 0, 1); ndlf = np.clip(n @ LF, 0, 1); ndv = np.clip(n @ vn, 0, 1)
    ndhk = np.clip(n @ hk, 0, 1); ndhf = np.clip(n @ hf, 0, 1)
    col = base[None, :] * (0.06 + 0.12 * ndv[:, None] + KEY_C[None, :] * (1.10 * ndlk)[:, None] + FILL_C[None, :] * (0.35 * ndlf)[:, None])
    col = col + np.array([195, 200, 210])[None, :] * (0.30 * ndhk ** 26 + 0.20 * ndhf ** 18)[:, None]
    col = col + np.array([120, 130, 140])[None, :] * (0.25 * (1 - ndv) ** 4)[:, None]
    return np.clip(col, 0, 255)


def raster(layers, bounds, ppm):
    mn, mx = bounds
    Wp = int(np.ceil((mx[0] - mn[0]) * ppm)) + 1; Hp = int(np.ceil((mx[1] - mn[1]) * ppm)) + 1
    P = []; C = []; D = []
    for v, ff, cc in layers:
        tr = v[ff]
        P.append(np.stack([(tr[:, :, 0] - mn[0]) * ppm, (mx[1] - tr[:, :, 1]) * ppm], axis=-1))
        C.append(cc[ff] / 255.0); D.append(tr[:, :, 2].mean(1))
    P = np.vstack(P); C = np.vstack(C); o = np.argsort(np.concatenate(D)); P = P[o]; C = C[o]
    img = np.empty((Hp, Wp, 3), np.uint8); img[:] = BACK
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
        sub[m] = (np.clip(c[m], 0, 1) * 255).astype(np.uint8)
    f32 = img.astype(np.float32) / 255.0
    f32 = f32 ** (1 / 1.05)
    return f32


def down3(f32):
    h, w = f32.shape[:2]
    h3 = (h // SS) * SS; w3 = (w // SS) * SS
    img = (np.clip(f32[:h3, :w3], 0, 1) * 255).astype(np.uint8)
    return cv2.resize(img, (w3 // SS, h3 // SS), interpolation=cv2.INTER_AREA)


def bevel(v, f, t=1.5):
    n = normals(v, f)
    # per-vertex min |nz| over adjacent faces
    tr = v[f]; fn = np.cross(tr[:, 1] - tr[:, 0], tr[:, 2] - tr[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    mnz = np.ones(len(v))
    for k in range(3):
        np.minimum.at(mnz, f[:, k], np.abs(fn[:, 2]))
    zmax = v[:, 2].max()
    rim = (v[:, 2] > zmax - 1e-4) & (mnz < 0.5)
    v2 = v.copy()
    v2[rim] -= n[rim] * (t * (np.sqrt(2) - 1) * (np.sqrt(2)))  # 90 deg edge: move along bisector so chamfer leg = t
    return v2, int(rim.sum())


def main():
    t0 = time.time(); clock = time.strftime('%FT%TZ', time.gmtime())
    rng = np.random.default_rng(123)
    gel = trimesh.load(os.path.join(SRC, 'vest-front-d121.stl'), force='mesh', process=True)
    gv = np.asarray(gel.vertices, float); gf = np.asarray(gel.faces, int)
    n = normals(gv, gf); n = np.where(n[:, 2:3] < 0, -n, n)
    wall = np.abs(n[:, 2]) < 0.5
    bpts = np.unique(np.round(gv[wall, :2], 3), axis=0); bnd_tree = cKDTree(bpts)
    print('WALL boundary pts', len(bpts), flush=True)
    d = bnd_tree.query(gv[:, :2])[0]
    # 1. relief: smooth noise 0.8 mm, wavelengths 18..30 mm
    x = gv[:, 0]; y = gv[:, 1]
    noise = np.zeros(len(gv))
    for wl, amp in [(30.0, 0.45), (24.0, 0.35), (18.0, 0.20)]:
        ang = rng.uniform(0, np.pi); k = 2 * np.pi / wl
        noise += amp * np.sin(k * (np.cos(ang) * x + np.sin(ang) * y) + rng.uniform(0, 6.28))
    noise *= NOISE_AMP
    # dimples: random on bands (d > 16 mm), radius 4..7 mm, depth 1.2 mm
    cand = np.where((d > 9.0) & (np.abs(n[:, 2]) > 0.5))[0]
    nd_ = int(min(90, len(cand)))
    cen = gv[rng.choice(cand, size=nd_, replace=False), :2] if nd_ > 0 else np.zeros((0, 2))
    dim = np.zeros(len(gv))
    for cx, cy in cen:
        R = rng.uniform(4.0, 7.0)
        r2 = (x - cx) ** 2 + (y - cy) ** 2
        dim = np.minimum(dim, -DIMPLE_DEPTH * np.exp(-2.2 * r2 / R ** 2))
    w = np.clip((d - EDGE_FADE) / 8.0, 0.0, 1.0); w = w * w * (3 - 2 * w)
    disp = np.clip((noise + dim) * w, -2.0, 2.0) * (np.abs(n[:, 2]) > 0.35)
    gv2 = gv + n * disp[:, None]
    thickness_change = float(np.abs(disp).max())
    gel2 = trimesh.Trimesh(vertices=gv2, faces=gf, process=False)
    gel2.export(os.path.join(OUT, 'vest-front-d123.stl'))
    rl = trimesh.load(os.path.join(OUT, 'vest-front-d123.stl'), force='mesh', process=True)
    comps = rl.split(only_watertight=False)
    gw = round(float(gv2[:, 0].max() - gv2[:, 0].min()), 2); gh = round(float(gv2[:, 1].max() - gv2[:, 1].min()), 2)
    print('GEL disp max', round(thickness_change, 3), 'wt', bool(rl.is_watertight), 'comps', len(comps), 'bbox', gw, gh, flush=True)
    # 2. parts: bevel 1.5 mm, raise studs +2, leaf +1
    parts = []
    for p in sorted(glob.glob(os.path.join(SRC, 'part-*.stl'))):
        m = trimesh.load(p, force='mesh', process=True)
        v = np.asarray(m.vertices, float); f = np.asarray(m.faces, int)
        nm = os.path.basename(p)
        v2, nrim = bevel(v, f, 1.5)
        if 'stud' in nm:
            v2 = v2 + np.array([0, 0, 2.0])
        elif 'leaf' in nm:
            v2 = v2 + np.array([0, 0, 1.0])
        mm = trimesh.Trimesh(vertices=v2, faces=f, process=False)
        out = os.path.join(OUT, nm.replace('part-', 'part-'))
        mm.export(out)
        rl2 = trimesh.load(out, force='mesh', process=True)
        kind = 'lime' if 'ring' in nm else 'black'
        parts.append({'name': nm, 'v': v2, 'f': f, 'kind': kind, 'wt': bool(rl2.is_watertight), 'rim_verts': nrim})
    # contact shadows: all parts shifted along -key onto gel top z=6
    shp = []
    for pt in parts:
        vv = pt['v']; h = max(float(vv[:, 2].max()) - 6.0, 0.5)
        hull = MultiPoint(vv[:, :2]).convex_hull
        moved = shapely.affinity.translate(hull, xoff=-LK[0] / LK[2] * h, yoff=-LK[1] / LK[2] * h)
        shp.append(moved.buffer(2.0))
    shadow_poly = shapely.ops.unary_union(shp).buffer(0)
    gel_col = shade_gel(gv2, gf, shadow_poly, bnd_tree)
    layers = [(gv2, gf, gel_col)]
    for pt in parts:
        pt['col'] = shade_part(pt['v'], pt['f'], RING if pt['kind'] == 'lime' else CHAR)
        layers.append((pt['v'], pt['f'], pt['col']))
    allv = np.vstack([gv2[:, :2]] + [pt['v'][:, :2] for pt in parts])
    bnds = (allv.min(0) - 8.0, allv.max(0) + 8.0)
    t1 = time.time(); fr = raster(layers, bnds, PPM_R); t_r = time.time() - t1
    front = down3(fr)
    p1 = os.path.join(OUT, 'D123-vest-front.png'); cv2.imwrite(p1, front[:, :, ::-1])
    ref = cv2.cvtColor(cv2.imread(REF), cv2.COLOR_BGR2RGB)
    hh = front.shape[0]; rw = int(round(ref.shape[1] * hh / ref.shape[0])); refr = cv2.resize(ref, (rw, hh), interpolation=cv2.INTER_AREA)
    canvas = np.zeros((hh, front.shape[1] + rw + 24, 3), np.uint8); canvas[:, :front.shape[1]] = front; canvas[:, front.shape[1] + 24:] = refr
    p2 = os.path.join(OUT, 'D123-vest-front-vs-reference.png'); cv2.imwrite(p2, canvas[:, :, ::-1])
    # zooms: drip and band junction (centre band junction near (55, 300))
    dy0 = float(gv2[:, 1].min()); tx = float(gv2[int(np.argmin(gv2[:, 1])), 0])
    t2 = time.time()
    z1 = down3(raster(layers, ((tx - 32.0, dy0 - 4.0), (tx + 32.0, dy0 + 84.0)), PPM_R * 1.5))
    p3 = os.path.join(OUT, 'D123-zoom-drip.png'); cv2.imwrite(p3, z1[:, :, ::-1])
    z2 = down3(raster(layers, ((18.0, 255.0), (108.0, 345.0)), PPM_R * 1.25))
    p4 = os.path.join(OUT, 'D123-zoom-band-junction.png'); cv2.imwrite(p4, z2[:, :, ::-1])
    t_z = time.time() - t2
    print('PIC front', front.shape, 'drip', z1.shape, 'junction', z2.shape, 't_raster', round(t_r, 1), 't_zoom', round(t_z, 1), flush=True)
    n3 = (len(gf),) + tuple(len(pt['f']) for pt in parts)
    guard = {'width_mm': gw, 'width_ok': bool(abs(gw - 405.0) <= 0.2), 'height_mm': gh, 'height_ok': bool(abs(gh - 519.5) <= 1.0),
             'gel_watertight': bool(rl.is_watertight), 'gel_components': len(comps), 'gel_one_body_ok': bool(len(comps) == 1 and rl.is_watertight),
             'parts': len(parts), 'parts_watertight': bool(all(pt['wt'] for pt in parts)), 'parts_ok': bool(len(parts) == 11 and all(pt['wt'] for pt in parts)),
             'open_holes_inherited': 16, 'overhang_mm2_inherited': 0.0,
             'max_thickness_change_mm': round(thickness_change, 3), 'thickness_limit_mm': 2.0, 'thickness_ok': bool(thickness_change <= 2.0)}
    guard['pass'] = bool(guard['width_ok'] and guard['height_ok'] and guard['gel_one_body_ok'] and guard['parts_ok'] and guard['thickness_ok'])
    print('GUARD', guard, flush=True)
    rep = {'job': 'D123 wet surface relief, Blinn-Phong shading, part bevels, 8 px/mm with 3x supersampling', 'clock_start': clock,
           'source_evidence': os.path.relpath(SRC, ROOT),
           'relief': {'noise_amp_mm': NOISE_AMP, 'wavelengths_mm': [30.0, 24.0, 18.0], 'dimple_depth_mm': DIMPLE_DEPTH, 'dimple_radius_mm': [4.0, 7.0],
                      'dimples': int(nd_), 'edge_fade_mm': EDGE_FADE, 'max_thickness_change_mm': round(thickness_change, 3)},
           'shading': {'model': 'Blinn-Phong', 'sheen_shininess': 12, 'sheen_strength': 0.25, 'hot_shininess': 90, 'hot_strength': 0.9,
                       'ambient': 0.06, 'key': 0.85, 'fill': 0.25, 'rim': 0.35, 'key_dir_to_light': [round(float(q), 3) for q in LK],
                       'fill_dir_to_light': [round(float(q), 3) for q in LF], 'thick_hex': '#2f6a06', 'thin_hex': '#a8d92a',
                       'occlusion': 0.35, 'occlusion_depth_mm': 5.0, 'shadow_strength': SH_STRENGTH, 'shadow_soft_edge_mm': 3.0},
           'parts_change': {'bevel_mm': 1.5, 'stud_raise_mm': 2.0, 'leaf_raise_mm': 1.0, 'charcoal_hex': '#1c1c1e', 'roughness': 0.35},
           'render': {'px_per_mm': PPM, 'supersampling': SS, 'raster_px_per_mm': PPM_R, 'front_px': [int(front.shape[1]), int(front.shape[0])],
                      'zoom_drip_px': [int(z1.shape[1]), int(z1.shape[0])], 'zoom_junction_px': [int(z2.shape[1]), int(z2.shape[0])],
                      'triangles': int(sum(n3)), 'seconds_front_raster': round(t_r, 1), 'seconds_zooms': round(t_z, 1)},
           'guard': guard,
           'pictures': {'front': os.path.relpath(p1, ROOT), 'front_vs_reference': os.path.relpath(p2, ROOT),
                        'zoom_drip': os.path.relpath(p3, ROOT), 'zoom_band_junction': os.path.relpath(p4, ROOT)},
           'seconds_total': round(time.time() - t0, 2)}
    json.dump(rep, open(os.path.join(OUT, 'job-d123-report.json'), 'w'), indent=1)
    print('DONE', rep['seconds_total'], flush=True)


if __name__ == '__main__':
    main()
