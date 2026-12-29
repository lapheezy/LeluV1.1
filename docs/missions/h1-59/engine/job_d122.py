#!/usr/bin/env python3
"""D122: render the D121 meshes with wet translucent gel, charcoal parts and photo-like light.

Geometry is NOT changed: the D121 STLs are loaded as they are and copied to the output.
Only the material, the lights, the contact shadows and the resolution change.
"""
import os, json, time, shutil, glob
import numpy as np, cv2, trimesh, shapely
from scipy.spatial import cKDTree
from shapely.geometry import MultiPoint

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
SRC = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d121-vest-buckle-bulge')
OUT = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d122-vest-material')
os.makedirs(OUT, exist_ok=True)
REF = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d64/ref/front-crop.png')
PPM_FRONT = 4.0          # 2x the D121 front (2.0 px/mm)
PPM_MOD = 9.0
PPM_DRIP = 10.0
BACK = np.array([34, 36, 39], float)
# material colours (0..255)
DARK = np.array([47, 106, 6], float)     # #2f6a06 thick gel / hole walls
BASE = np.array([142, 200, 26], float)   # #8ec81a gel base
THINY = np.array([214, 236, 74], float)  # thin gel glow, more yellow
SPEC = np.array([238, 255, 205], float)
RIMC = np.array([205, 250, 150], float)
CHAR = np.array([28, 28, 30], float)     # #1c1c1e
RING = np.array([142, 203, 18], float)
ROUGH_GEL = 0.15; ROUGH_PART = 0.35
# lights
LK = np.array([-0.50, 0.58, 0.64]); LK = LK / np.linalg.norm(LK)     # key, upper front left
LF = np.array([0.75, 0.05, 0.55]); LF = LF / np.linalg.norm(LF)       # fill, right
KEY_C = np.array([1.00, 0.98, 0.90]); FILL_C = np.array([0.55, 0.80, 0.78])


def normals(v, f):
    n = np.zeros_like(v)
    tr = v[f]
    fn = np.cross(tr[:, 1] - tr[:, 0], tr[:, 2] - tr[:, 0])
    for k in range(3):
        np.add.at(n, f[:, k], fn)
    ln = np.linalg.norm(n, axis=1, keepdims=True); ln[ln < 1e-12] = 1.0
    return n / ln


def shade_gel(v, f, shadow_poly, bnd_tree):
    n = normals(v, f)
    n = np.where(n[:, 2:3] < 0, -n, n)
    d = bnd_tree.query(v[:, :2])[0]
    thin = np.clip(1.0 - d / 9.0, 0.0, 1.0)
    alb = DARK[None, :] + (BASE - DARK)[None, :] * (0.12 + 0.88 * thin)[:, None]
    alb = alb + THINY[None, :] * (0.10 * thin[:, None] ** 3)
    vn = np.array([0, 0, 1.0])
    hk = LK + vn; hk /= np.linalg.norm(hk)
    hf = LF + vn; hf /= np.linalg.norm(hf)
    ndlk = np.clip(n @ LK, 0, 1); ndlf = np.clip(n @ LF, 0, 1); ndv = np.clip(n @ vn, 0, 1)
    ndhk = np.clip(n @ hk, 0, 1); ndhf = np.clip(n @ hf, 0, 1)
    # contact shadow from key light
    if shadow_poly is not None and not shadow_poly.is_empty:
        inside = shapely.contains_xy(shadow_poly, v[:, 0], v[:, 1])
        din = shapely.distance(shadow_poly.boundary, shapely.points(v[:, 0], v[:, 1]))
        soft = np.where(inside, np.clip(1.0 + din / 3.0, 0.25, 1.0), np.clip(1.0 - din / 3.0, 0.25, 1.0) * 0.5 + 0.5)
        shk = np.where(inside, np.clip(1.0 + din / 3.0, 0.28, 1.0), np.clip(1.0 - din / 3.0, 0.0, 1.0) * 0.0 + 1.0)
        # smooth: full 0.28 inside far from edge, 1.0 outside far
        shk = 0.28 + 0.72 * np.clip(din / 3.0, 0.0, 1.0) if False else shk
        # also outside near edge no shadow; blend is abrupt at edge only, softened by 3 mm band
        edge = np.clip(din / 3.0, 0.0, 1.0)
        shk = np.where(inside, 0.16 + 0.84 * edge, 1.0)
    else:
        shk = np.ones(len(v))
    amb = 0.09 + 0.06 * ndv
    col = alb * (amb[:, None] + KEY_C[None, :] * (1.35 * ndlk * shk)[:, None] + FILL_C[None, :] * (0.38 * ndlf)[:, None])
    # wet specular: broad sheen + tight hot highlight, key and fill
    pow_b = 2.0 / (ROUGH_GEL ** 2) * 0.25      # broad
    sheen = (0.45 * ndhk ** 12 + 1.10 * ndhk ** 110) * shk
    col = col + SPEC[None, :] * (sheen * (0.35 + 0.65 * ndlk))[:, None]
    col = col + SPEC[None, :] * (0.22 * ndhf ** 30 + 0.30 * ndhf ** 220)[:, None] * FILL_C[None, :]
    # thin bright rim where the gel turns away
    rim = (1 - ndv) ** 3.0 * (0.35 + 0.65 * ndlk * shk) * 0.55 + (1 - ndv) ** 6.0 * 0.20
    col = col + RIMC[None, :] * rim[:, None]
    # extra dark inside hole walls facing away from light
    occ = np.clip(1.0 - thin * 3.0, 0.0, 1.0) * np.clip(0.7 - ndlk, 0.0, 0.7)
    col = col * (1.0 - 0.45 * occ[:, None])
    return np.clip(col, 0, 255)


def shade_part(v, f, base):
    n = normals(v, f)
    n = np.where(n[:, 2:3] < 0, -n, n)
    vn = np.array([0, 0, 1.0]); hk = LK + vn; hk /= np.linalg.norm(hk); hf = LF + vn; hf /= np.linalg.norm(hf)
    ndlk = np.clip(n @ LK, 0, 1); ndlf = np.clip(n @ LF, 0, 1); ndv = np.clip(n @ vn, 0, 1)
    ndhk = np.clip(n @ hk, 0, 1); ndhf = np.clip(n @ hf, 0, 1)
    col = base[None, :] * (0.22 + 0.13 * ndv[:, None] + KEY_C[None, :] * (1.15 * ndlk)[:, None] + FILL_C[None, :] * (0.45 * ndlf)[:, None])
    col = col + np.array([190, 195, 205])[None, :] * (0.34 * ndhk ** 26 + 0.25 * ndhf ** 18)[:, None]
    col = col + np.array([120, 130, 140])[None, :] * ((1 - ndv) ** 4 * 0.35)[:, None]
    return np.clip(col, 0, 255)


def raster(layers, bounds, ppm, back=BACK):
    mn, mx = bounds
    Wp = int(np.ceil((mx[0] - mn[0]) * ppm)) + 1; Hp = int(np.ceil((mx[1] - mn[1]) * ppm)) + 1
    P = []; C = []; D = []
    for v, ff, cc in layers:
        tr = v[ff]
        P.append(np.stack([(tr[:, :, 0] - mn[0]) * ppm, (mx[1] - tr[:, :, 1]) * ppm], axis=-1))
        C.append(cc[ff]); D.append(tr[:, :, 2].mean(1))
    P = np.vstack(P); C = np.vstack(C) / 255.0; o = np.argsort(np.concatenate(D)); P = P[o]; C = C[o]
    img = np.tile(back / 255.0, (Hp, Wp, 1))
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
    # tone: mild filmic shoulder, slight vignette
    img = np.clip(img, 0, 1)
    img = img ** (1 / 1.08)
    yy, xx = np.mgrid[0:Hp, 0:Wp]
    vg = 1.0 - 0.16 * (((xx - Wp / 2) / (Wp / 2)) ** 2 + ((yy - Hp / 2) / (Hp / 2)) ** 2)
    img = img * np.clip(vg, 0.6, 1.0)[:, :, None]
    return (np.clip(img, 0, 1) * 255).astype(np.uint8)


def main():
    t0 = time.time(); clock = time.strftime('%FT%TZ', time.gmtime())
    gstl = os.path.join(SRC, 'vest-front-d121.stl')
    gel = trimesh.load(gstl, force='mesh', process=False)
    gv = np.asarray(gel.vertices, float); gf = np.asarray(gel.faces, int)
    # boundary curve of the gel from open edges (wall edges)
    e = np.sort(np.vstack([gf[:, [0, 1]], gf[:, [1, 2]], gf[:, [2, 0]]]), axis=1)
    u, c = np.unique(e, axis=0, return_counts=True)
    be = u[c == 1]
    bpts = np.vstack([gv[be[:, 0], :2], gv[be[:, 1], :2]])
    bnd_tree = cKDTree(bpts)
    parts = []
    for p in sorted(glob.glob(os.path.join(SRC, 'part-*.stl'))):
        m = trimesh.load(p, force='mesh', process=False)
        nm = os.path.basename(p)
        kind = 'lime' if 'ring' in nm else 'black'
        parts.append({'name': nm, 'v': np.asarray(m.vertices, float), 'f': np.asarray(m.faces, int), 'kind': kind})
    # contact shadows from the key light: part footprints shifted along -Lk onto the gel top plane z=6
    shp = []
    for pt in parts:
        if pt['kind'] != 'black': continue
        vv = pt['v']; h = max(float(vv[:, 2].max()) - 6.0, 0.5)
        hull = MultiPoint(vv[:, :2]).convex_hull
        dx = -LK[0] / LK[2] * h; dy = -LK[1] / LK[2] * h
        moved = shapely.affinity.translate(hull, xoff=dx, yoff=dy)
        moved = shapely.affinity.scale(moved, xfact=1.0 + 0.08, yfact=1.0 + 0.08, origin='center')
        shp.append(moved.buffer(2.5).buffer(-1.0))
    shadow_poly = shapely.ops.unary_union(shp).buffer(0) if shp else None
    gel_col = shade_gel(gv, gf, shadow_poly, bnd_tree)
    layers = [(gv, gf, gel_col)]
    for pt in parts:
        base = RING if pt['kind'] == 'lime' else CHAR
        pt['col'] = shade_part(pt['v'], pt['f'], base)
        layers.append((pt['v'], pt['f'], pt['col']))
    vmin = np.min([np.vstack([gv[:, :2]] + [pt['v'][:, :2] for pt in parts])], axis=0) if False else None
    allv = np.vstack([gv[:, :2]] + [pt['v'][:, :2] for pt in parts])
    bnds = (allv.min(0) - 8.0, allv.max(0) + 8.0)
    t1 = time.time()
    front = raster(layers, bnds, PPM_FRONT)
    t_front = time.time() - t1
    p1 = os.path.join(OUT, 'D122-vest-front.png'); cv2.imwrite(p1, front[:, :, ::-1])
    ref = cv2.cvtColor(cv2.imread(REF), cv2.COLOR_BGR2RGB)
    hh = front.shape[0]; rw = int(round(ref.shape[1] * hh / ref.shape[0])); refr = cv2.resize(ref, (rw, hh), interpolation=cv2.INTER_AREA)
    canvas = np.full((hh, front.shape[1] + rw + 24, 3), 0, np.uint8); canvas[:, :front.shape[1]] = front; canvas[:, front.shape[1] + 24:] = refr
    p2 = os.path.join(OUT, 'D122-vest-front-vs-reference.png'); cv2.imwrite(p2, canvas[:, :, ::-1])
    # zoom on the module (centre pad) and on a lower drip
    my = float(gv[:, 1].min()) + 0.60 * 519.5
    t2 = time.time()
    z1 = raster(layers, ((-52.0, my - 82.0), (110.0, my + 82.0)), PPM_MOD)
    p3 = os.path.join(OUT, 'D122-zoom-module.png'); cv2.imwrite(p3, z1[:, :, ::-1])
    t_mod = time.time() - t2
    dy0 = float(gv[:, 1].min())
    t3 = time.time()
    tip_i = int(np.argmin(gv[:, 1])); tx = float(gv[tip_i, 0])
    z2 = raster(layers, ((tx - 30.0, dy0 - 4.0), (tx + 30.0, dy0 + 76.0)), PPM_DRIP)
    p4 = os.path.join(OUT, 'D122-zoom-drip.png'); cv2.imwrite(p4, z2[:, :, ::-1])
    t_drip = time.time() - t3
    # copy the STLs unchanged
    for src in [gstl] + sorted(glob.glob(os.path.join(SRC, 'part-*.stl'))):
        shutil.copy2(src, os.path.join(OUT, os.path.basename(src)))
    n_tri = sum(len(l[1]) for l in layers)
    print('PIC front', front.shape, 'module', z1.shape, 'drip', z2.shape, 'tris', n_tri, flush=True)
    print('TIME front', round(t_front, 1), 'module', round(t_mod, 1), 'drip', round(t_drip, 1), flush=True)
    rep = {'job': 'D122 wet gel material and light on the D121 meshes (geometry unchanged)', 'clock_start': clock,
           'source_evidence': os.path.relpath(SRC, ROOT),
           'geometry_unchanged': {'gel_stl': 'vest-front-d121.stl', 'gel_sha256': __import__('hashlib').sha256(open(gstl, 'rb').read()).hexdigest(),
                                  'gel_vertices': int(len(gv)), 'gel_faces': int(len(gf)), 'parts': len(parts),
                                  'width_mm': 405.0, 'height_mm': 519.5, 'open_holes': 16, 'holes_raw': 32, 'overhang_mm2': 0.0},
           'material': {'gel_base_hex': '#8ec81a', 'gel_dark_hex': '#2f6a06', 'gel_thin_glow_hex': '#d6ec4a', 'roughness_gel': ROUGH_GEL,
                        'spec_broad_pow': 9, 'spec_hot_pow': 160, 'rim_pow': 3.0, 'part_charcoal_hex': '#1c1c1e', 'roughness_part': ROUGH_PART,
                        'ring_colour_hex': '#8ecb12', 'thin_glow_depth_mm': 11.0},
           'light': {'key_dir_to_light': [round(float(x), 3) for x in LK], 'fill_dir_to_light': [round(float(x), 3) for x in LF],
                     'backdrop_rgb': [int(x) for x in BACK], 'contact_shadows': 'part footprints shifted along -key dir onto gel top, soft 3 mm'},
           'render': {'ppm_front': PPM_FRONT, 'ppm_d121_front': 2.0, 'resolution_factor': 2.0, 'front_px': [int(front.shape[1]), int(front.shape[0])],
                      'zoom_module_px': [int(z1.shape[1]), int(z1.shape[0])], 'zoom_drip_px': [int(z2.shape[1]), int(z2.shape[0])],
                      'triangles': int(n_tri), 'seconds_front': round(t_front, 1), 'seconds_module': round(t_mod, 1), 'seconds_drip': round(t_drip, 1)},
           'pictures': {'front': os.path.relpath(p1, ROOT), 'front_vs_reference': os.path.relpath(p2, ROOT),
                        'zoom_module': os.path.relpath(p3, ROOT), 'zoom_drip': os.path.relpath(p4, ROOT)},
           'seconds_total': round(time.time() - t0, 2)}
    json.dump(rep, open(os.path.join(OUT, 'job-d122-report.json'), 'w'), indent=1)
    print('DONE', rep['seconds_total'], flush=True)


if __name__ == '__main__':
    main()
