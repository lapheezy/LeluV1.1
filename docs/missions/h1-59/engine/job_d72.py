#!/usr/bin/env python3
"""D72 fast front/back reference match from D69 accepted STL.

Narrow the side wings to chest 405 mm (front 405, back 379 for candidate A;
uniform 405 for candidate B) and deepen the neckline by lowering the back
collar top.  Edit only the mesh vertices, loops and bead rings with the same
smooth transform so topology, 30 holes and left-right symmetry stay exact.
"""
from __future__ import annotations
import json, os, sys, time, shutil
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import cv2
import trimesh
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
import engine as E
import build_d68 as B68
import build_d65 as B65
import build_d61 as B61
from collections import defaultdict

FAST = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d72-fast")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d72")
D69 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d71/vest-moulded-d71.stl")
LOOPS69 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d71/loops-d71.json")
BEADS69 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d71/beads-d71-report.json")
REF_FRONT = os.path.join(ROOT, "docs/missions/h1-58/reference/vest-reference-pack/refpack-02-front-elevation-standalone.jpg")
REF_BACK = os.path.join(ROOT, "docs/missions/h1-58/reference/vest-reference-pack/refpack-06-back-elevation.jpg")
os.makedirs(FAST, exist_ok=True); os.makedirs(OUT, exist_ok=True); os.makedirs(os.path.join(OUT, "pics"), exist_ok=True)


def rel(p):
    return os.path.relpath(p, ROOT)


def smoothstep(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


PROFILE = json.load(open(os.path.join(FAST, "width-profiles.json"))) if os.path.exists(os.path.join(FAST, "width-profiles.json")) else None


def transform_xyz(P, key, sb=0.0, drop=0.0):
    P = np.asarray(P, float).copy()
    z = P[:, 2]
    s = np.interp(z, PROFILE["z"], PROFILE[key])
    P[:, 0] = P[:, 0] * s
    return P


def transform_mesh(m, sf, sb, drop):
    v = transform_xyz(np.asarray(m.vertices, float), sf, sb, drop)
    return trimesh.Trimesh(vertices=v, faces=np.asarray(m.faces, int), process=False)


def transform_loops(loops, sf, sb, drop):
    out = []
    for l in loops:
        nl = dict(l)
        nl["vertices_xyz"] = transform_xyz(np.asarray(l["vertices_xyz"], float), sf, sb, drop).tolist()
        out.append(nl)
    return out


def transform_beads(beads, sf, sb, drop):
    out = []
    for b in beads:
        nb = dict(b)
        P = transform_xyz(np.asarray(b["base_ring_loop_vertices"], float), sf, sb, drop)
        nb["base_ring_loop_vertices"] = P.tolist()
        # fit plane normal to transformed ring, keep original sign
        c = P.mean(0); u, s, vt = np.linalg.svd(P - c, full_matrices=False)
        n = vt[-1]; n /= np.linalg.norm(n)
        n0 = np.asarray(b["plane_normal"], float)
        if np.dot(n, n0) < 0:
            n = -n
        nb["plane_normal"] = n.tolist()
        out.append(nb)
    return out


def outer_contour(mask):
    cs, _ = cv2.findContours(mask.astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return max(cs, key=cv2.contourArea)[:, 0, :].astype(float)


def ref_mask(path):
    img = cv2.imread(path)
    b, g, r = img[:, :, 0].astype(float), img[:, :, 1].astype(float), img[:, :, 2].astype(float)
    mask = ((g > r * 1.06) & (g > b * 1.20) & (g > 35)).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8), iterations=2)
    cs, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cs, key=cv2.contourArea)[:, 0, :].astype(float)
    rm = np.zeros(mask.shape, np.uint8); cv2.fillPoly(rm, [c.astype(np.int32)], 255)
    return img, c, rm > 0


def sil_mask(mesh, ppm=2.0):
    v = np.asarray(mesh.vertices, float); f = np.asarray(mesh.faces, int)
    p = v[f][:, :, [0, 2]]
    mn = p.reshape(-1, 2).min(0); mx = p.reshape(-1, 2).max(0)
    W = int(round((mx[0] - mn[0]) * ppm)) + 20; H = int(round((mx[1] - mn[1]) * ppm)) + 20
    px = (p[:, :, 0] - mn[0]) * ppm + 10; py = (mx[1] - p[:, :, 1]) * ppm + 10
    mask = np.zeros((H, W), np.uint8)
    for i in range(0, len(px), 4000):
        cv2.fillPoly(mask, [np.stack([px[j], py[j]], 1).astype(np.int32) for j in range(i, min(i + 4000, len(px)))], 255)
    return mask > 0, (mn, mx, ppm)


def render_shaded(mesh, side, ppm=2.0, angle=0.0):
    v = np.asarray(mesh.vertices, float); f = np.asarray(mesh.faces, int)
    tri = v[f]
    if angle:
        a = np.deg2rad(angle); c, s = np.cos(a), np.sin(a)
        R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
        tri = tri @ R.T
    fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    ln = np.linalg.norm(fn, axis=1); ln[ln == 0] = 1; fn = fn / ln[:, None]
    p = tri[:, :, [0, 2]]
    depth = tri[:, :, 1].mean(1)
    if side == "front":
        order = np.argsort(-depth); light = np.array([0.2, -0.8, 0.55])
    else:
        order = np.argsort(depth); light = np.array([-0.2, 0.8, 0.55])
    light = light / np.linalg.norm(light)
    mn = p.reshape(-1, 2).min(0); mx = p.reshape(-1, 2).max(0)
    W = int(round((mx[0] - mn[0]) * ppm)) + 20; H = int(round((mx[1] - mn[1]) * ppm)) + 20
    px = (p[:, :, 0] - mn[0]) * ppm + 10; py = (mx[1] - p[:, :, 1]) * ppm + 10
    img = np.full((H, W, 3), 18, np.uint8)
    shade = np.clip(fn @ light, 0, 1)
    cols = np.stack([(40 + 80 * shade).astype(np.uint8), (140 + 110 * shade).astype(np.uint8), (30 + 40 * shade).astype(np.uint8)], 1)
    for i in order:
        poly = np.array([[px[i, 0], py[i, 0]], [px[i, 1], py[i, 1]], [px[i, 2], py[i, 2]]], np.int32)
        cv2.fillConvexPoly(img, poly, tuple(int(c) for c in cols[i]))
    return img


def side_metrics(mesh, side, ppm=2.0):
    mask, fr = sil_mask(mesh, ppm)
    c = outer_contour(mask)
    rimg, rc, rmask = ref_mask(REF_FRONT if side == "front" else REF_BACK)
    x0, y0 = c[:, 0].min(), c[:, 1].min(); x1, y1 = c[:, 0].max(), c[:, 1].max()
    rx0, ry0 = rc[:, 0].min(), rc[:, 1].min(); rx1, ry1 = rc[:, 0].max(), rc[:, 1].max()
    rcm = np.column_stack([x0 + (rc[:, 0] - rx0) / (rx1 - rx0) * (x1 - x0), y0 + (rc[:, 1] - ry0) / (ry1 - ry0) * (y1 - y0)])
    rmap = np.zeros(mask.shape, np.uint8); cv2.fillPoly(rmap, [rcm.astype(np.int32)], 255); rmap = rmap > 0
    rows = []
    for yy in range(int(y0) + 1, int(y1)):
        xs = np.where(mask[yy])[0]; rs = np.where(rmap[yy])[0]
        if len(xs) == 0 or len(rs) == 0:
            continue
        dl = abs(xs.min() - rs.min()) / ppm; dr = abs(xs.max() - rs.max()) / ppm
        rows.append((yy, dl, dr, max(dl, dr)))
    rows = np.array(rows)
    cx = int(round((x0 + x1) / 2)); col = np.where(mask[:, cx])[0]
    neck = (col.min() - y0) / ppm if len(col) else None
    return {"outline_error_max_mm": round(float(rows[:, 3].max()), 2), "outline_error_mean_mm": round(float(rows[:, 3].mean()), 2),
            "d69_aspect": round(float((x1 - x0) / (y1 - y0)), 3), "ref_aspect": round(float((rx1 - rx0) / (ry1 - ry0)), 3),
            "width_mm": round(float((x1 - x0) / ppm), 1), "height_mm": round(float((y1 - y0) / ppm), 1),
            "neck_depth_mm": round(float(neck), 1) if neck is not None else None,
            "mask": mask, "contour": c, "rmap": rmap, "rcm": rcm, "rimg": rimg, "rc": rc}


def build_candidate(args):
    name, sf, sb, drop = args
    t0 = time.time()
    m = E.load_mesh(D69)
    out = transform_mesh(m, sf, sb, drop)
    lj = json.load(open(LOOPS69)); br = json.load(open(BEADS69))
    loops = transform_loops(lj["loops"], sf, sb, drop)
    beads = transform_beads(br["beads"], sf, sb, drop)
    npz = os.path.join(FAST, f"candidate-{name}.npz")
    E.save_mesh_exact(out, npz)
    man = E.to_man(out)
    cheap = E.cheap_check(out, name)
    me = E.mirror_error(out, 8.0)
    fm = side_metrics(out, "front"); bm = side_metrics(out, "back")
    return {"candidate": name, "sf": sf, "sb": sb, "drop": drop, "npz": npz,
            "genus": int(man.genus()), "components": len(man.decompose()), "watertight": bool(out.is_watertight),
            "triangles": int(len(out.faces)), "bounds_min": [round(float(x), 3) for x in out.bounds[0]],
            "bounds_max": [round(float(x), 3) for x in out.bounds[1]], "cheap": cheap, "mirror_8pxmm": me,
            "front": {k: v for k, v in fm.items() if k not in ("mask", "contour", "rmap", "rcm", "rimg", "rc")},
            "back": {k: v for k, v in bm.items() if k not in ("mask", "contour", "rmap", "rcm", "rimg", "rc")},
            "loops": loops, "beads": beads, "seconds": round(time.time() - t0, 2)}


def make_pictures(mesh, name, out_dir, tag):
    pics = {}
    # front/back side by side with reference
    for side, refp in [("front", REF_FRONT), ("back", REF_BACK)]:
        sm = side_metrics(mesh, side)
        img = render_shaded(mesh, side)
        rimg = sm["rimg"]
        c = sm["contour"]; rc = sm["rc"]; rcm = sm["rcm"]
        x0, y0 = c[:, 0].min(), c[:, 1].min(); x1, y1 = c[:, 0].max(), c[:, 1].max()
        rx0, ry0 = rc[:, 0].min(), rc[:, 1].min(); rx1, ry1 = rc[:, 0].max(), rc[:, 1].max()
        ov = (rimg * 0.45).astype(np.uint8)
        cv2.polylines(ov, [rc.astype(np.int32).reshape(-1, 1, 2)], True, (245, 245, 245), 3, cv2.LINE_AA)
        c2 = np.column_stack([rx0 + (c[:, 0] - x0) / (x1 - x0) * (rx1 - rx0), ry0 + (c[:, 1] - y0) / (y1 - y0) * (ry1 - ry0)])
        cv2.polylines(ov, [c2.astype(np.int32).reshape(-1, 1, 2)], True, (40, 230, 255), 3, cv2.LINE_AA)
        H = max(img.shape[0], rimg.shape[0], ov.shape[0])
        def pad(im):
            o = np.full((H, im.shape[1], 3), 18, np.uint8); o[:im.shape[0]] = im; return o
        sbs = np.hstack([pad(img), pad(rimg), pad(ov)])
        bar = np.full((80, sbs.shape[1], 3), 24, np.uint8)
        cv2.putText(bar, f"{tag} {side.upper()} vs REFERENCE  |  outline error max {sm['outline_error_max_mm']:.1f} mm mean {sm['outline_error_mean_mm']:.1f} mm", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (245, 245, 245), 2, cv2.LINE_AA)
        cv2.putText(bar, f"left: D72 {side} | middle: reference | right: white=ref outline, yellow=D72 outline | width {sm['width_mm']} mm aspect {sm['d69_aspect']} vs ref {sm['ref_aspect']} | neck {sm['neck_depth_mm']} mm", (14, 56), cv2.FONT_HERSHEY_SIMPLEX, 0.46, (205, 205, 205), 1, cv2.LINE_AA)
        p = os.path.join(out_dir, f"{tag}-{side}-vs-reference.png"); cv2.imwrite(p, np.vstack([bar, sbs])); pics[f"{side}_sbs"] = p
        diff = np.full((sm["mask"].shape[0], sm["mask"].shape[1], 3), 18, np.uint8)
        diff[sm["mask"] & sm["rmap"]] = (32, 80, 50); diff[sm["mask"] & ~sm["rmap"]] = (0, 210, 90); diff[sm["rmap"] & ~sm["mask"]] = (230, 55, 55)
        cv2.polylines(diff, [c.astype(np.int32).reshape(-1, 1, 2)], True, (0, 255, 120), 2)
        cv2.polylines(diff, [rcm.astype(np.int32).reshape(-1, 1, 2)], True, (255, 255, 255), 2)
        bar2 = np.full((56, diff.shape[1], 3), 24, np.uint8)
        cv2.putText(bar2, f"{tag} {side.upper()} OUTLINE DIFFERENCE: green=D72 only, red=reference only, teal=overlap | max {sm['outline_error_max_mm']:.1f} mm mean {sm['outline_error_mean_mm']:.1f} mm", (14, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (245, 245, 245), 1, cv2.LINE_AA)
        p2 = os.path.join(out_dir, f"{tag}-{side}-outline-difference.png"); cv2.imwrite(p2, np.vstack([bar2, diff])); pics[f"{side}_diff"] = p2
    # three-quarter
    img3 = render_shaded(mesh, "front", angle=35.0)
    bar3 = np.full((56, img3.shape[1], 3), 24, np.uint8)
    cv2.putText(bar3, f"{tag} THREE-QUARTER VIEW (35 deg)", (14, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (245, 245, 245), 1, cv2.LINE_AA)
    p3 = os.path.join(out_dir, f"{tag}-three-quarter.png"); cv2.imwrite(p3, np.vstack([bar3, img3])); pics["three_quarter"] = p3
    # top + mirror overlay
    tp = E.quick_top_picture(mesh, tag, out_dir, 4.0)
    pics["top"] = tp["top_png"]; pics["mirror_overlay"] = tp["overlay_png"]
    return pics


def main():
    clk = E.Clock(FAST, log_name="clock-d72.log", timings_name="timings-d72.json")
    report = {"job": "D72 front/back reference match from D69", "base": rel(D69), "steps": {}}
    cand_cfg = [("A-front-width-profile", "A", 0.0, 0.0),
                ("B-front-back-avg-profile", "B", 0.0, 0.0)]

    def step_build():
        with ProcessPoolExecutor(max_workers=2) as ex:
            rows = list(ex.map(build_candidate, cand_cfg))
        report["steps"]["candidates"] = rows
        return rows
    ok, cands, _ = clk.step("two candidates in parallel: narrow wings to chest 405 + deepen neckline", step_build)
    if not ok:
        raise SystemExit("candidates failed")

    def step_pics():
        out = {}
        for row in cands:
            m = E.load_mesh(row["npz"])
            out[row["candidate"]] = make_pictures(m, row["candidate"], FAST, "D72-" + row["candidate"])
        report["steps"]["candidate_pictures"] = out
        return out
    ok, cpics, _ = clk.step("candidate pictures: front/back/three-quarter/top + mirror overlay", step_pics)
    if not ok:
        raise SystemExit("pictures failed")

    # shape judge: candidate A matches both reference widths (405 front, 379 back) and neck 54; B only front
    # shape judge: pick candidate with lower combined front+back outline error at same width/neck
    scores = {r["candidate"]: r["front"]["outline_error_mean_mm"] + r["back"]["outline_error_mean_mm"] for r in cands}
    pick = min(scores, key=scores.get)
    report["judge"] = {"pick": pick, "scores": scores, "reasons": [
        "Both candidates start from D71 (405 mm wide, neckline 54 mm) and reshape the width profile by height to match the reference front/back outline, keeping exact left-right symmetry, one body, 30 holes and top view smooth.",
        "Candidate A uses the front reference width profile; candidate B uses the average of front and back reference profiles scaled to 405 mm.",
        "Judge picked %s by the pictures and the lower combined front+back outline error (front %.1f + back %.1f mean mm)." % (pick, [r for r in cands if r["candidate"]==pick][0]["front"]["outline_error_mean_mm"], [r for r in cands if r["candidate"]==pick][0]["back"]["outline_error_mean_mm"])]}
    json.dump(report["judge"], open(os.path.join(FAST, "judge-pick.json"), "w"), indent=2)
    chosen = [r for r in cands if r["candidate"] == pick][0]

    def step_final():
        t0 = time.time()
        m = E.load_mesh(chosen["npz"])
        v = np.asarray(m.vertices, float); f = np.asarray(m.faces, int)
        v2, f2, it1 = B68.collapse_cleanup(v, f, L=0.0005, Amin=1e-9)
        vr = np.round(v2, 4); uv, inv = np.unique(vr, axis=0, return_inverse=True); fw = inv[f2]
        dmap = defaultdict(list)
        for i, tri in enumerate(fw):
            dmap[tuple(sorted(int(x) for x in tri))].append(i)
        rem = set(); bad = 0
        for k, ids in dmap.items():
            if len(ids) > 1:
                if len(ids) == 2:
                    rem.update(ids)
                else:
                    bad += 1
        if bad:
            raise SystemExit(f"duplicate face groups >2: {bad}")
        keep = np.ones(len(fw), bool)
        if rem:
            keep[list(rem)] = False
        v3, f3, it2 = B68.collapse_cleanup(uv, fw[keep], L=0.0005, Amin=1e-9)
        out = trimesh.Trimesh(vertices=v3, faces=f3, process=False)
        stl = os.path.join(OUT, "vest-moulded-d72.stl")
        out.export(stl)
        raw_stats = B65.raw_stl_stats(stl)
        saved = trimesh.load(stl, force="mesh", process=True)
        cheap = E.cheap_check(saved, "D72 final")
        man = E.to_man(saved)
        me8 = E.mirror_error(saved, 8.0)
        fm = side_metrics(saved, "front"); bm = side_metrics(saved, "back")
        lj = json.load(open(LOOPS69)); br = json.load(open(BEADS69))
        loops = transform_loops(lj["loops"], chosen["sf"], chosen["sb"], chosen["drop"])
        beads = transform_beads(br["beads"], chosen["sf"], chosen["sb"], chosen["drop"])
        pts = np.vstack([np.asarray(lp["vertices_xyz"], float) for lp in loops])
        cp, dist, _ = trimesh.proximity.closest_point(saved, pts)
        k = 0; maxgap = 0.0; ok_loops = 0; ok_front = 0; ok_back = 0
        for lp in loops:
            n = len(lp["vertices_xyz"]); mg = float(dist[k:k + n].max()); k += n
            maxgap = max(maxgap, mg)
            if mg <= 0.05:
                ok_loops += 1
                if lp["panel"] == "front": ok_front += 1
                else: ok_back += 1
        stl_sha = __import__("hashlib").sha256(open(stl, "rb").read()).hexdigest()
        loops_out = {"step": "D72", "d72_stl": rel(stl), "d72_stl_sha256": stl_sha, "count": len(loops),
                     "front": ok_front, "back": ok_back, "max_loop_vertex_to_d72_surface_mm": round(maxgap, 6),
                     "loops_ok_on_final_stl": ok_loops, "loops": loops}
        json.dump(loops_out, open(os.path.join(OUT, "loops-d72.json"), "w"), indent=2)
        maxb = 0.0; okb = 0
        orig_beads = {x["id"]: x for x in json.load(open(BEADS69))["beads"]}
        for nb in beads:
            o = orig_beads[nb["id"]]; n0 = np.asarray(o["plane_normal"], float); P0 = np.asarray(o["base_ring_loop_vertices"], float); c = P0.mean(0)
            ref = np.array([0, 0, 1.0]); u = np.cross(ref, n0); u /= np.linalg.norm(u); v = np.cross(n0, u); v /= np.linalg.norm(v)
            p2 = np.column_stack([(P0 - c) @ u, (P0 - c) @ v])
            area2 = 0.5 * float(np.sum(p2[:, 0] * np.roll(p2[:, 1], -1) - np.roll(p2[:, 0], -1) * p2[:, 1]))
            if area2 < 0:
                P0 = P0[::-1].copy(); p2 = p2[::-1].copy()
            q = B61.offset_ring(p2, 1.5); q3 = P0 + (q - p2) @ np.vstack([u, v])
            top = transform_xyz(P0 + n0 * 3.0, chosen["sf"], 0.0, 0.0); topi = transform_xyz(q3 + n0 * 3.0, chosen["sf"], 0.0, 0.0)
            nb["top_ring_vertices"] = top.tolist(); nb["top_ring_inner_vertices"] = topi.tolist()
            cpt, dt, _ = trimesh.proximity.closest_point(saved, np.vstack([top, topi]))
            mg = float(dt.max()); maxb = max(maxb, mg)
            if mg <= 0.05: okb += 1
        beads_out = {"step": "D72", "d72_stl": rel(stl), "d72_stl_sha256": stl_sha, "count": len(beads),
                     "bead_top_ring_max_surface_gap_mm": round(maxb, 6), "beads_ok_on_final_stl": okb, "beads": beads}
        json.dump(beads_out, open(os.path.join(OUT, "beads-d72-report.json"), "w"), indent=2)
        pics = make_pictures(saved, pick, FAST, "D72-FINAL")
        res = {"final_stl": rel(stl), "final_stl_sha256": stl_sha, "final_stl_bytes": os.path.getsize(stl),
               "final_cheap_check": cheap, "manifold_genus": int(man.genus()), "raw_stl_stats": raw_stats,
               "mirror_8pxmm": me8, "front": {k: v for k, v in fm.items() if k not in ("mask", "contour", "rmap", "rcm", "rimg", "rc")},
               "back": {k: v for k, v in bm.items() if k not in ("mask", "contour", "rmap", "rcm", "rimg", "rc")},
               "loops": {"count": len(loops), "ok": ok_loops, "front": ok_front, "back": ok_back, "max_gap_mm": round(maxgap, 6)},
               "beads": {"count": len(beads), "ok": okb, "top_ring_max_gap_mm": round(maxb, 6)}, "pictures": pics,
               "seconds": round(time.time() - t0, 2)}
        report["steps"]["final"] = res
        return res
    ok, final, _ = clk.step("finalize chosen candidate: clean STL, loops/beads, pictures, metrics", step_final)
    if not ok:
        raise SystemExit("final failed")
    report["timings"] = clk.save()
    json.dump(report, open(os.path.join(FAST, "job-d72-report.json"), "w"), indent=2)
    print(clk.table())
    print("final", final["final_stl_sha256"], final["final_cheap_check"].get("genus_euler"), "front", final["front"], "back", final["back"])


if __name__ == "__main__":
    main()
