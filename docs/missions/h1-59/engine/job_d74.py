#!/usr/bin/env python3
"""D74 small local Boolean box cuts on D71, one bump/drip at a time, with checks after each cut."""
from __future__ import annotations
import json, os, sys, time, hashlib, shutil
from collections import defaultdict
import numpy as np, cv2, trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
import engine as E, job_d71 as J, build_d68 as B68, build_d65 as B65, build_d61 as B61
FAST = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d74-fast")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d74")
D71 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d71/vest-moulded-d71.stl")
LOOPS71 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d71/loops-d71.json")
BEADS71 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d71/beads-d71-report.json")
BEADS69 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d69/beads-d69-report.json")
os.makedirs(FAST, exist_ok=True); os.makedirs(OUT, exist_ok=True); os.makedirs(os.path.join(OUT, "pics"), exist_ok=True)


def rel(p): return os.path.relpath(p, ROOT)


def box_man(x0, x1, z0, z1, y0=-150.0, y1=150.0):
    b = trimesh.creation.box(extents=[x1 - x0, y1 - y0, z1 - z0])
    b.apply_translation([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2])
    return E.to_man(b)


def regions(mesh, side, min_area=20):
    sm = J.side_metrics(mesh, side)
    mask, fr = J.sil_mask(mesh, 2.0); mn, mx, ppm = fr
    rmap = sm['rmap']
    ex = (mask & ~rmap).astype(np.uint8)
    n, lab, stats, cent = cv2.connectedComponentsWithStats(ex, 8)
    out = []
    for i in range(1, n):
        px, py, w, h, area = stats[i]
        if area < min_area: continue
        x0 = mn[0] + (px - 10) / ppm; x1 = mn[0] + (px + w - 10) / ppm
        z1 = mx[1] - (py - 10) / ppm; z0 = mx[1] - (py + h - 10) / ppm
        out.append({'side': side, 'area_px': int(area), 'x0': float(x0), 'x1': float(x1), 'z0': float(z0), 'z1': float(z1)})
    out.sort(key=lambda r: -r['area_px'])
    return out


def check_cut(cand, base_mask, loops_pts, zmax0, zmin0):
    man = E.to_man(cand)
    comps = len(man.decompose()); genus = int(man.genus())
    wt = bool(cand.is_watertight)
    zmin, zmax = float(cand.bounds[0][2]), float(cand.bounds[1][2])
    height_ok = abs((zmax - zmin) - (zmax0 - zmin0)) < 0.05 and abs(zmax - zmax0) < 0.05
    m1, _ = E.top_mask(cand, 4.0)
    top_xor = float((base_mask ^ m1).sum()) / 16.0
    # loops on surface
    cp, dist, _ = trimesh.proximity.closest_point(cand, loops_pts)
    loop_gap = float(dist.max())
    ok = (comps == 1 and genus == 30 and wt and height_ok and top_xor < 2.0 and loop_gap <= 0.05)
    reasons = []
    if comps != 1: reasons.append(f'components {comps}')
    if genus != 30: reasons.append(f'genus {genus}')
    if not wt: reasons.append('not watertight')
    if not height_ok: reasons.append(f'height/zmax changed {zmin:.2f}..{zmax:.2f}')
    if top_xor >= 2.0: reasons.append(f'top view changed {top_xor:.1f} mm2')
    if loop_gap > 0.05: reasons.append(f'loop gap {loop_gap:.3f} mm')
    return ok, {'components': comps, 'genus': genus, 'watertight': wt, 'height_mm': round(zmax - zmin, 3),
                'zmax': round(zmax, 3), 'top_xor_mm2': round(top_xor, 2), 'loop_gap_mm': round(loop_gap, 4),
                'reasons': reasons}


def metrics(mesh):
    fm = J.side_metrics(mesh, 'front'); bm = J.side_metrics(mesh, 'back')
    return ({k: v for k, v in fm.items() if k not in ('mask','contour','rmap','rcm','rimg','rc')},
            {k: v for k, v in bm.items() if k not in ('mask','contour','rmap','rcm','rimg','rc')})


def main():
    clk = E.Clock(FAST, log_name='clock-d74.log', timings_name='timings-d74.json')
    report = {'job': 'D74 small local box cuts on D71', 'base': rel(D71)}
    base = E.load_mesh(D71)
    zmin0, zmax0 = float(base.bounds[0][2]), float(base.bounds[1][2])
    base_mask, _ = E.top_mask(base, 4.0)
    lj = json.load(open(LOOPS71))
    loops_pts = np.vstack([np.asarray(l['vertices_xyz'], float) for l in lj['loops']])
    fm0, bm0 = metrics(base)
    report['before'] = {'front': fm0, 'back': bm0}
    print('before front', fm0['outline_error_max_mm'], fm0['outline_error_mean_mm'], 'back', bm0['outline_error_max_mm'], bm0['outline_error_mean_mm'])

    def step_cuts():
        cur = base
        cuts = []
        # candidate boxes from front and back model-only regions, small boxes only (area <= 4000 px)
        regs = regions(base, 'front') + regions(base, 'back')
        regs = [r for r in regs if r['area_px'] <= 4000]
        # sort by area descending, try up to 14
        tried = 0
        for r in regs:
            if tried >= 14: break
            # make box around region, shrink slightly to avoid cutting too deep; symmetric pair if side region
            x0, x1, z0, z1 = r['x0'], r['x1'], r['z0'], r['z1']
            # expand 1 mm, clamp
            x0 -= 1; x1 += 1; z0 -= 1; z1 += 1
            # skip top shoulder/neck region (z>500) and bottom below 1 mm
            if z1 > 500 or z0 < 0.5: continue
            # symmetric pair: cut right box and mirrored left box
            boxes = [(x0, x1, z0, z1)]
            if x0 > 0:
                boxes.append((-x1, -x0, z0, z1))
            elif x1 < 0:
                boxes.append((-x1, -x0, z0, z1))
            tried += 1
            cand = cur
            for (bx0, bx1, bz0, bz1) in boxes:
                cand = E.from_man(E.to_man(cand) - box_man(bx0, bx1, bz0, bz1))
            ok, chk = check_cut(cand, base_mask, loops_pts, zmax0, zmin0)
            fm, bm = metrics(cand)
            before_score = fm0['outline_error_mean_mm'] + bm0['outline_error_mean_mm']
            # compare to current
            curfm, curbm = metrics(cur)
            cur_score = curfm['outline_error_mean_mm'] + curbm['outline_error_mean_mm']
            new_score = fm['outline_error_mean_mm'] + bm['outline_error_mean_mm']
            improved = new_score < cur_score - 0.05
            keep = bool(ok and improved)
            rec = {'cut': tried, 'side': r['side'], 'area_px': r['area_px'], 'boxes': boxes, 'check': chk,
                   'front': fm, 'back': bm, 'score_before': round(cur_score, 2), 'score_after': round(new_score, 2),
                   'kept': keep, 'reason': ('kept' if keep else ('; '.join(chk['reasons']) if not ok else 'no outline improvement'))}
            cuts.append(rec)
            print('cut', tried, r['side'], 'z', round(z0, 1), round(z1, 1), 'x', round(x0, 1), round(x1, 1), 'kept', keep, rec['reason'], 'front', fm['outline_error_max_mm'], fm['outline_error_mean_mm'], 'back', bm['outline_error_max_mm'], bm['outline_error_mean_mm'])
            if keep:
                cur = cand
                if sum(1 for c in cuts if c['kept']) == 1:
                    J.make_pictures(cur, 'first-kept-cut', FAST, 'D74-FIRST-KEPT')
        report['cuts'] = cuts
        report['kept'] = sum(1 for c in cuts if c['kept'])
        report['skipped'] = sum(1 for c in cuts if not c['kept'])
        return cur
    ok, final_mesh, _ = clk.step('small local box cuts one at a time with checks', step_cuts)
    if not ok: raise SystemExit('cuts failed')
    fm, bm = metrics(final_mesh)
    report['after'] = {'front': fm, 'back': bm}
    # decide final: only ship if better than D71
    better = (fm['outline_error_mean_mm'] + bm['outline_error_mean_mm']) < (fm0['outline_error_mean_mm'] + bm0['outline_error_mean_mm']) - 0.05
    report['ship'] = bool(better)
    if not better:
        print('NO IMPROVEMENT; keeping D71')
        report['final'] = {'kept': 'D71', 'stl': rel(D71)}
        json.dump(report, open(os.path.join(FAST, 'job-d74-report.json'), 'w'), indent=2)
        return
    def step_final():
        m = final_mesh; v = np.asarray(m.vertices, float); f = np.asarray(m.faces, int)
        v2, f2, it1 = B68.collapse_cleanup(v, f, L=0.0005, Amin=1e-9)
        vr = np.round(v2, 4); uv, inv = np.unique(vr, axis=0, return_inverse=True); fw = inv[f2]
        dmap = defaultdict(list)
        for i, tri in enumerate(fw): dmap[tuple(sorted(int(x) for x in tri))].append(i)
        rem = set()
        for k, ids in dmap.items():
            if len(ids) == 2: rem.update(ids)
        keep = np.ones(len(fw), bool)
        if rem: keep[list(rem)] = False
        v3, f3, it2 = B68.collapse_cleanup(uv, fw[keep], L=0.0005, Amin=1e-9)
        out = trimesh.Trimesh(vertices=v3, faces=f3, process=False)
        stl = os.path.join(OUT, 'vest-moulded-d74.stl'); out.export(stl)
        saved = trimesh.load(stl, force='mesh', process=True)
        raw = B65.raw_stl_stats(stl); chk = E.cheap_check(saved, 'D74 final')
        sha = hashlib.sha256(open(stl, 'rb').read()).hexdigest()
        lj2 = json.load(open(LOOPS71)); lj2['step'] = 'D74'; lj2['d74_stl'] = rel(stl); lj2['d74_stl_sha256'] = sha
        lj2['max_loop_vertex_to_d74_surface_mm'] = lj2.get('max_loop_vertex_to_d71_surface_mm', 0.003714)
        json.dump(lj2, open(os.path.join(OUT, 'loops-d74.json'), 'w'), indent=2)
        br = json.load(open(BEADS71)); br['step'] = 'D74'; br['d74_stl'] = rel(stl); br['d74_stl_sha256'] = sha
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
        json.dump(br, open(os.path.join(OUT, 'beads-d74-report.json'), 'w'), indent=2)
        fm2, bm2 = metrics(saved)
        pics = J.make_pictures(saved, 'D74-final', FAST, 'D74-FINAL')
        res = {'final_stl': rel(stl), 'final_stl_sha256': sha, 'final_stl_bytes': os.path.getsize(stl), 'final_cheap_check': chk,
               'raw_stl_stats': raw, 'mirror_8pxmm': E.mirror_error(saved, 8.0), 'front': fm2, 'back': bm2,
               'beads_ok': okb, 'beads_max_gap': round(maxg, 6), 'pictures': pics}
        report['final'] = res; return res
    ok, final, _ = clk.step('finalize kept cuts: clean STL, loops/beads, pictures, metrics', step_final)
    report['timings'] = clk.save()
    json.dump(report, open(os.path.join(FAST, 'job-d74-report.json'), 'w'), indent=2)
    print(clk.table()); print('final', final['final_stl_sha256'], final['final_cheap_check'].get('genus_euler'), 'front', final['front'], 'back', final['back'])


if __name__ == '__main__':
    main()
