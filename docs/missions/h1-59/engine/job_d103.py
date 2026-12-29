#!/usr/bin/env python3
"""D103: wet gel look on the existing D96 / h1-58 gel vest geometry.

No new builder. Loads docs/missions/h1-59/evidence/step8d96-vest-looks/vest-gel-d96.stl
(the h1-58 mask outline built as one watertight 405 mm gel body with holes,
drips, shoulders and open back), keeps it as the STL, and renders it with a
wetter translucent green shader on a mid-grey background.
"""
import json, os, time, hashlib, shutil
import numpy as np, cv2, trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
OUT = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d103-vest-look-on-d94')
os.makedirs(OUT, exist_ok=True)
SRC = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d96-vest-looks/vest-gel-d96.stl')
REF = os.path.join(ROOT, 'docs/missions/h1-59/evidence/step8d64/ref/front-crop.png')
BG = np.array([105, 108, 102], float)
GEL = np.array([44, 128, 26], float)


def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def render(mesh, view='front', ppm=2.0):
    v = np.asarray(mesh.vertices, float).copy()
    f = np.asarray(mesh.faces, int)
    vn = np.asarray(mesh.vertex_normals, float).copy()
    if view == 'three_quarter':
        a = np.radians(34); c, s = np.cos(a), np.sin(a)
        x = v[:, 0] * c + v[:, 2] * s; z = -v[:, 0] * s + v[:, 2] * c
        v[:, 0] = x; v[:, 2] = z
        nx = vn[:, 0] * c + vn[:, 2] * s; nz = -vn[:, 0] * s + vn[:, 2] * c
        vn[:, 0] = nx; vn[:, 2] = nz
        L = np.array([-0.28, 0.38, 0.92]); Vv = np.array([0, 0, 1.0])
    elif view == 'top':
        L = np.array([0.18, 0.92, 0.42]); Vv = np.array([0, 1.0, 0])
    else:
        L = np.array([-0.28, 0.38, 0.92]); Vv = np.array([0, 0, 1.0])
    L = L / np.linalg.norm(L); Hv = L + Vv; Hv /= np.linalg.norm(Hv)
    ndl = np.clip(np.abs(vn @ L), 0, 1)
    ndv = np.clip(np.abs(vn @ Vv), 0, 1)
    ndh = np.clip(np.abs(vn @ Hv), 0, 1)
    body = GEL[None, :] * (0.30 + 0.78 * ndl)[:, None] * (0.70 + 0.30 * ndv)[:, None]
    # transmission: thick parts facing the light glow warmer green
    cc = body + np.array([46, 96, 14])[None, :] * (0.42 * ndl ** 1.4)[:, None]
    # wet specular: broad sheen + tight lip highlight
    cc = cc + np.array([250, 255, 190])[None, :] * (0.55 * ndh ** 26)[:, None]
    cc = cc + np.array([255, 255, 235])[None, :] * (0.42 * ndh ** 90)[:, None]
    # edge glow on grazing surfaces (hole lips, drip edges, silhouette)
    rim = (1.0 - ndv) ** 2.2
    cc = cc + np.array([135, 240, 55])[None, :] * (0.60 * rim)[:, None]
    cc = np.clip(cc, 0, 255)
    tri = v[f]; ct = cc[f]
    if view == 'top':
        p = tri[:, :, [0, 2]]; dep = tri[:, :, 1].mean(1)
    else:
        p = tri[:, :, [0, 1]]; dep = tri[:, :, 2].mean(1)
    order = np.argsort(dep); P = p[order]; C = ct[order]
    mn = P.reshape(-1, 2).min(0); mx = P.reshape(-1, 2).max(0)
    Wp = int(np.ceil((mx[0] - mn[0]) * ppm)) + 44; Hp = int(np.ceil((mx[1] - mn[1]) * ppm)) + 44
    px = (P[:, :, 0] - mn[0]) * ppm + 22; py = (mx[1] - P[:, :, 1]) * ppm + 22
    img = np.tile(BG, (Hp, Wp, 1))
    a = 0.90
    for i in range(len(P)):
        x0 = int(np.floor(px[i].min())); x1 = int(np.ceil(px[i].max()))
        y0 = int(np.floor(py[i].min())); y1 = int(np.ceil(py[i].max()))
        if x1 < x0 or y1 < y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        ax, ay = px[i, 0], py[i, 0]; bx, by = px[i, 1], py[i, 1]; cx, cy = px[i, 2], py[i, 2]
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-9: continue
        w0 = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / den
        w1 = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / den
        w2 = 1 - w0 - w1
        m = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
        if not m.any(): continue
        c = w0[:, :, None] * C[i, 0] + w1[:, :, None] * C[i, 1] + w2[:, :, None] * C[i, 2]
        sub = img[y0:y1 + 1, x0:x1 + 1]
        sub[m] = sub[m] * (1 - a) + c[m] * a
    return np.clip(img, 0, 255).astype(np.uint8)


def info(m):
    v = np.asarray(m.vertices); f = np.asarray(m.faces)
    e = np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1)
    u, c = np.unique(e, axis=0, return_counts=True)
    tri = v[f]
    ar = 0.5 * np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
    return {'watertight': bool(m.is_watertight), 'is_volume': bool(m.is_volume),
            'boundary_edges': int((c == 1).sum()), 'nonmanifold_edges': int((c > 2).sum()),
            'zero_area_triangles': int((ar < 1e-10).sum()), 'faces': int(len(f)),
            'volume_mm3': round(float(m.volume), 1),
            'bounds_min': [round(float(x), 2) for x in v.min(0)],
            'bounds_max': [round(float(x), 2) for x in v.max(0)]}


def main():
    t0 = time.time(); clock = time.strftime('%FT%TZ', time.gmtime())
    mesh = trimesh.load(SRC, force='mesh', process=True)
    if not mesh.is_watertight:
        raise SystemExit('source D85 mesh is not watertight')
    ci = info(mesh)
    bbox = [round(float(mesh.bounds[1][i] - mesh.bounds[0][i]), 2) for i in range(3)]
    print('SRC', os.path.basename(SRC), 'faces', ci['faces'], 'wt', ci['watertight'], 'vol', ci['volume_mm3'], 'bbox', bbox, flush=True)
    stl = os.path.join(OUT, 'vest-gel-d103.stl')
    shutil.copyfile(SRC, stl)
    chk = trimesh.load(stl, force='mesh', process=True)
    comps = chk.split(only_watertight=False)
    print('SAVED comps', len(comps), 'all_wt', all(c.is_watertight for c in comps), flush=True)
    imgs = {}
    for name, view in [('front', 'front'), ('three-quarter', 'three_quarter'), ('top', 'top')]:
        img = render(mesh, view=view, ppm=2.0)
        p = os.path.join(OUT, f'D103-vest-{name}.png'); cv2.imwrite(p, img[:, :, ::-1]); imgs[name] = (p, img)
        nonbg = float((np.abs(img.astype(int) - BG.astype(int)).sum(2) > 25).mean())
        print('PIC', name, img.shape, 'nonbg', round(nonbg, 3),
              'meanRGB', [round(float(x), 1) for x in img.reshape(-1, 3).mean(0)], flush=True)
    fi = imgs['front'][1]; ref = cv2.cvtColor(cv2.imread(REF), cv2.COLOR_BGR2RGB)
    h = fi.shape[0]; rw = int(round(ref.shape[1] * h / ref.shape[0]))
    refr = cv2.resize(ref, (rw, h), interpolation=cv2.INTER_AREA)
    canvas = np.full((h, fi.shape[1] + rw + 24, 3), BG.astype(np.uint8))
    canvas[:, :fi.shape[1]] = fi; canvas[:, fi.shape[1] + 24:] = refr
    p = os.path.join(OUT, 'D103-vest-front-vs-reference.png'); cv2.imwrite(p, canvas[:, :, ::-1])
    imgs['front_vs_reference'] = (p, canvas)
    rep = {'job': 'D103 wet gel look on existing D96 / h1-58 gel vest geometry',
           'clock_start': clock,
           'source_geometry': {'file': os.path.relpath(SRC, ROOT), 'sha256': sha(SRC),
                               'origin': 'h1-58 web vest outline geometry as built in D97 (step8d96-vest-looks/vest-gel-d96.stl); D85 moulded STL renders as torn shards',
                               'note': 'D94 commit 567ddb20 contains only the pendant job; no step8d94-vest directory exists. The vest geometry from h1-58/D85 is reused unchanged.'},
           'changes_on_top_of_source': ['wet translucent green shader: deep green base, transmission glow, broad sheen + tight lip specular, grazing edge glow',
                                        'mid-grey background [105,108,102], gel alpha 0.90',
                                        'fresh front / three-quarter / top / front-vs-reference renders at ppm 2.0'],
           'kept_from_source': ['outer outline, deep scoop neck, shoulders, armholes, open sides/back',
                                'hole layout, bands, drip positions and lengths, hardware part geometry'],
           'geometry': ci, 'overall_bbox_mm': bbox, 'saved_component_count': len(comps),
           'all_components_watertight': bool(all(c.is_watertight for c in comps)),
           'stl': os.path.relpath(stl, ROOT), 'stl_sha256': sha(stl), 'stl_bytes': os.path.getsize(stl),
           'pictures': {k: os.path.relpath(v[0], ROOT) for k, v in imgs.items()},
           'seconds': round(time.time() - t0, 2)}
    json.dump(rep, open(os.path.join(OUT, 'job-d103-report.json'), 'w'), indent=1)
    print('DONE', rep['seconds'], flush=True)


if __name__ == '__main__':
    main()
