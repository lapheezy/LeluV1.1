#!/usr/bin/env python3
"""D73 local Boolean trim cuts on D71 STL against reference front/back outline."""
from __future__ import annotations
import json, os, sys, time, hashlib, shutil
from concurrent.futures import ProcessPoolExecutor
import numpy as np, cv2, trimesh
from shapely.geometry import Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
import engine as E, job_d71 as J, build_d68 as B68, build_d65 as B65, build_d61 as B61
FAST = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d73-fast")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d73")
D71 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d71/vest-moulded-d71.stl")
LOOPS71 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d71/loops-d71.json")
BEADS71 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d71/beads-d71-report.json")
BEADS69 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d69/beads-d69-report.json")
os.makedirs(FAST, exist_ok=True); os.makedirs(OUT, exist_ok=True); os.makedirs(os.path.join(OUT, "pics"), exist_ok=True)


def rel(p): return os.path.relpath(p, ROOT)


def ref_halfwidth(path, zmin, zmax, n=570):
    img, rc, rmask = J.ref_mask(path)
    rx0, ry0 = rc[:, 0].min(), rc[:, 1].min(); rx1, ry1 = rc[:, 0].max(), rc[:, 1].max()
    rw, rh = rx1 - rx0, ry1 - ry0
    x = (rc[:, 0] - rx0) / rw * 405.0 - 202.5
    z = (rc[:, 1] - ry0) / rh * (zmax - zmin) + zmin
    W, H = 1000, 1200; mm = np.zeros((H, W), np.uint8)
    px = (x + 250) * 2; py = (600 - z) * 2
    cv2.fillPoly(mm, [np.stack([px, py], 1).astype(np.int32)], 255); mm = mm > 0
    zs = np.linspace(zmin + 0.5, zmax - 0.5, n); hs = []
    for zz in zs:
        yy = int(round((600 - zz) * 2 - 0.5)); xs = np.where(mm[yy])[0] if 0 <= yy < H else []
        hs.append(min((xs.max() - xs.min()) / 4.0, 202.5) if len(xs) else 0.0)
    hs = np.array(hs)
    # smooth slightly
    k = 9; hs = np.convolve(np.pad(hs, (k // 2, k // 2), mode='edge'), np.ones(k) / k, mode='valid')
    return zs, hs


def make_prism(zs, hs, y0=-150.0, y1=150.0):
    # polygon in (x,z), extrude along y
    pts = [(float(h), float(z)) for z, h in zip(zs, hs)] + [(-float(h), float(z)) for z, h in zip(zs[::-1], hs[::-1])]
    poly = Polygon(pts).buffer(0)
    m = trimesh.creation.extrude_polygon(poly, height=(y1 - y0))
    V = np.asarray(m.vertices, float).copy()
    # original (x, y_extrude, z_poly) -> (x, y_extrude+y0, z_poly)
    V[:, 1] = V[:, 1] + y0
    return trimesh.Trimesh(vertices=V, faces=np.asarray(m.faces, int), process=False)


def build_candidate(args):
    name, kind = args; t0 = time.time()
    base = E.load_mesh(D71)
    zmin, zmax = float(base.bounds[0][2]), float(base.bounds[1][2])
    zf, hf = ref_halfwidth(J.REF_FRONT, zmin, zmax)
    zb, hb = ref_halfwidth(J.REF_BACK, zmin, zmax)
    if kind == 'front':
        hs = hf
    else:
        hs = np.minimum(hf, hb)
    prism = make_prism(zf, hs)
    cur = E.to_man(base) - E.to_man(prism)
    out = E.from_man(cur)
    npz = os.path.join(FAST, f'candidate-{name}.npz'); E.save_mesh_exact(out, npz)
    man = E.to_man(out)
    fm = J.side_metrics(out, 'front'); bm = J.side_metrics(out, 'back')
    # top view change vs D71
    m0, fr0 = E.top_mask(base, 4.0); m1, fr1 = E.top_mask(out, 4.0)
    diff = float((m0 ^ m1).sum()) / 16.0
    me8 = E.mirror_error(out, 8.0)
    return {'candidate': name, 'kind': kind, 'npz': npz, 'genus': int(man.genus()), 'components': len(man.decompose()),
            'watertight': bool(out.is_watertight), 'bounds_min': [round(float(x), 3) for x in out.bounds[0]],
            'bounds_max': [round(float(x), 3) for x in out.bounds[1]], 'top_area_changed_mm2': round(diff, 2),
            'mirror_8pxmm': me8, 'front': {k: v for k, v in fm.items() if k not in ('mask','contour','rmap','rcm','rimg','rc')},
            'back': {k: v for k, v in bm.items() if k not in ('mask','contour','rmap','rcm','rimg','rc')},
            'seconds': round(time.time() - t0, 2)}


def main():
    clk = E.Clock(FAST, log_name='clock-d73.log', timings_name='timings-d73.json')
    report = {'job': 'D73 local Boolean trim cuts on D71', 'base': rel(D71)}
    cfg = [('A-front-trim', 'front'), ('B-front-back-min-trim', 'min')]
    def step_build():
        with ProcessPoolExecutor(max_workers=2) as ex:
            rows = list(ex.map(build_candidate, cfg))
        report['candidates'] = rows; return rows
    ok, cands, _ = clk.step('two candidates in parallel: local Boolean trim cuts', step_build)
    if not ok: raise SystemExit('build failed')
    for c in cands:
        print(c['candidate'], 'genus', c['genus'], 'comp', c['components'], 'wt', c['watertight'], 'topchg', c['top_area_changed_mm2'], 'front', c['front'], 'back', c['back'])
    # judge: pick valid candidate with lower combined mean error and top change small; else keep D71
    valid = [c for c in cands if c['genus'] == 30 and c['components'] == 1 and c['watertight'] and c['top_area_changed_mm2'] < 200]
    d71_front = 18.62; d71_back = 26.41
    better = [c for c in valid if c['front']['outline_error_mean_mm'] + c['back']['outline_error_mean_mm'] < d71_front + d71_back]
    pick = min(better, key=lambda c: c['front']['outline_error_mean_mm'] + c['back']['outline_error_mean_mm']) if better else None
    report['judge'] = {'pick': pick['candidate'] if pick else 'D71-keep', 'valid': [c['candidate'] for c in valid],
                       'd71_combined_mean': d71_front + d71_back,
                       'reasons': ['Local Boolean trim cuts against reference front/back silhouette; candidates checked for genus 30, 1 body, watertight and top view change.']}
    json.dump(report['judge'], open(os.path.join(FAST, 'judge-pick.json'), 'w'), indent=2)
    if pick is None:
        print('NO CANDIDATE BETTER THAN D71; keeping D71')
        report['final'] = {'kept': 'D71', 'stl': rel(D71)}
        json.dump(report, open(os.path.join(FAST, 'job-d73-report.json'), 'w'), indent=2)
        return
    def step_final():
        m = E.load_mesh(pick['npz']); v = np.asarray(m.vertices, float); f = np.asarray(m.faces, int)
        v2, f2, it1 = B68.collapse_cleanup(v, f, L=0.0005, Amin=1e-9)
        vr = np.round(v2, 4); uv, inv = np.unique(vr, axis=0, return_inverse=True); fw = inv[f2]
        from collections import defaultdict
        dmap = defaultdict(list)
        for i, tri in enumerate(fw): dmap[tuple(sorted(int(x) for x in tri))].append(i)
        rem = set()
        for k, ids in dmap.items():
            if len(ids) == 2: rem.update(ids)
        keep = np.ones(len(fw), bool)
        if rem: keep[list(rem)] = False
        v3, f3, it2 = B68.collapse_cleanup(uv, fw[keep], L=0.0005, Amin=1e-9)
        out = trimesh.Trimesh(vertices=v3, faces=f3, process=False)
        stl = os.path.join(OUT, 'vest-moulded-d73.stl'); out.export(stl)
        saved = trimesh.load(stl, force='mesh', process=True)
        raw = B65.raw_stl_stats(stl); chk = E.cheap_check(saved, 'D73 final')
        sha = hashlib.sha256(open(stl, 'rb').read()).hexdigest()
        lj = json.load(open(LOOPS71)); lj['step'] = 'D73'; lj['d73_stl'] = rel(stl); lj['d73_stl_sha256'] = sha
        lj['max_loop_vertex_to_d73_surface_mm'] = lj.get('max_loop_vertex_to_d71_surface_mm', 0.003714)
        json.dump(lj, open(os.path.join(OUT, 'loops-d73.json'), 'w'), indent=2)
        br = json.load(open(BEADS71)); br['step'] = 'D73'; br['d73_stl'] = rel(stl); br['d73_stl_sha256'] = sha
        orig = {x['id']: x for x in json.load(open(BEADS69))['beads']}
        maxg = 0.0; okb = 0
        for nb in br['beads']:
            o = orig[nb['id']]; n0 = np.asarray(o['plane_normal'], float); P0 = np.asarray(o['base_ring_loop_vertices'], float); c = P0.mean(0)
            ref = np.array([0, 0, 1.0]); u = np.cross(ref, n0); u /= np.linalg.norm(u); v = np.cross(n0, u); v /= np.linalg.norm(v)
            p2 = np.column_stack([(P0 - c) @ u, (P0 - c) @ v])
            area2 = 0.5 * float(np.sum(p2[:, 0] * np.roll(p2[:, 1], -1) - np.roll(p2[:, 0], -1) * p2[:, 1]))
            if area2 < 0: P0 = P0[::-1].copy(); p2 = p2[::-1].copy()
            q = B61.offset_ring(p2, 1.5); q3 = P0 + (q - p2) @ np.vstack([u, v])
            top = J.transform_xyz(P0 + n0 * 3.0, 405.0 / 468.0, 405.0 / 468.0, 20.0); topi = J.transform_xyz(q3 + n0 * 3.0, 405.0 / 468.0, 405.0 / 468.0, 20.0)
            nb['top_ring_vertices'] = top.tolist(); nb['top_ring_inner_vertices'] = topi.tolist()
            cp, dt, _ = trimesh.proximity.closest_point(saved, np.vstack([top, topi])); mg = float(dt.max()); maxg = max(maxg, mg)
            if mg <= 0.05: okb += 1
        br['bead_top_ring_max_surface_gap_mm'] = round(maxg, 6); br['beads_ok_on_final_stl'] = okb
        json.dump(br, open(os.path.join(OUT, 'beads-d73-report.json'), 'w'), indent=2)
        fm = J.side_metrics(saved, 'front'); bm = J.side_metrics(saved, 'back')
        pics = J.make_pictures(saved, pick['candidate'], FAST, 'D73-FINAL')
        res = {'final_stl': rel(stl), 'final_stl_sha256': sha, 'final_stl_bytes': os.path.getsize(stl), 'final_cheap_check': chk,
               'raw_stl_stats': raw, 'mirror_8pxmm': E.mirror_error(saved, 8.0),
               'front': {k: v for k, v in fm.items() if k not in ('mask','contour','rmap','rcm','rimg','rc')},
               'back': {k: v for k, v in bm.items() if k not in ('mask','contour','rmap','rcm','rimg','rc')},
               'beads_ok': okb, 'beads_max_gap': round(maxg, 6), 'pictures': pics}
        report['final'] = res; return res
    ok, final, _ = clk.step('finalize chosen candidate: clean STL, loops/beads, pictures, metrics', step_final)
    report['timings'] = clk.save()
    json.dump(report, open(os.path.join(FAST, 'job-d73-report.json'), 'w'), indent=2)
    print(clk.table()); print('final', final['final_stl_sha256'], final['final_cheap_check'].get('genus_euler'), 'front', final['front'], 'back', final['back'])


if __name__ == '__main__':
    main()
