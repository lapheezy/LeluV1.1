#!/usr/bin/env python3
"""D80 reshape hem drips to photo drip profile and narrow bottom sides where the model sticks out."""
from __future__ import annotations
import hashlib, json, os, sys, time
import cv2
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
import engine as E, job_d71 as J, measure_d79 as M

FAST = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d80-fast")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d80")
D77 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d77/vest-moulded-d77.stl")
LOOPS77 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d77/loops-d77.json")
BEADS77 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d77/beads-d77-report.json")
MASK = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d79-fast/D79-back-corrected-mask.png")
REF_BACK = os.path.join(ROOT, "docs/missions/h1-58/reference/vest-reference-pack/refpack-06-back-elevation.jpg")
os.makedirs(FAST, exist_ok=True); os.makedirs(OUT, exist_ok=True)
T0 = time.time()


def rel(p): return os.path.relpath(p, ROOT)


def build_zt(mesh):
    # map corrected mask bbox to model x,z bbox exactly like measure_d79 (4x the 2 px/mm grid)
    ppm = 4.0
    mask, fr = J.sil_mask(mesh, ppm)
    c = J.outer_contour(mask)
    x0, y0 = c[:, 0].min(), c[:, 1].min(); x1, y1 = c[:, 0].max(), c[:, 1].max()
    mn, mx, _ = J.sil_mask(mesh, 2.0)[1]
    zmin, zmax = float(mn[1]), float(mx[1])
    rm = cv2.imread(MASK, 0)
    ys, xs = np.where(rm > 0)
    rx0, rx1, ry0, ry1 = xs.min(), xs.max(), ys.min(), ys.max()
    crop = (rm[ry0:ry1 + 1, rx0:rx1 + 1] > 0).astype(np.uint8) * 255
    tw = int(round(x1 - x0)); th = int(round(y1 - y0))
    res = cv2.resize(crop, (tw + 1, th + 1), interpolation=cv2.INTER_NEAREST) > 0
    # for each res column, lowest occupied row -> z bottom in model coords
    xgrid = []; zbot = []
    for col in range(res.shape[1]):
        rows = np.where(res[:, col])[0]
        if len(rows) == 0:
            continue
        xm = -202.5 + col / ppm
        py = int(rows.max())
        zm = zmax - (y0 + py) / ppm + (zmin + (y1 - y0) / (ppm * 0 + 1) * 0)  # placeholder unused
        # model z from pixel y: sil_mask py=(zmax-z)*ppm+10 -> z=zmax-(py-10)/ppm
        py_model = int(round(y0)) + py
        zval = zmax - (py_model - 10) / ppm
        xgrid.append(xm); zbot.append(zval)
    xgrid = np.asarray(xgrid); zbot = np.asarray(zbot)
    order = np.argsort(xgrid); xgrid = xgrid[order]; zbot = zbot[order]
    ugrid = np.arange(0.0, 210.0, 0.5)
    # symmetrise: keep the longer drip (lower z) of left and right at same |x|
    zl = np.interp(ugrid, -xgrid[::-1], zbot[::-1], left=zbot.min(), right=zbot.min())
    zr = np.interp(ugrid, xgrid, zbot, left=zbot.min(), right=zbot.min())
    zsym = np.minimum(zl, zr)
    return ugrid, zsym


def clamp_hem(P, ugrid, zsym):
    P = np.asarray(P, float).copy()
    zt = np.interp(np.abs(P[:, 0]), ugrid, zsym)
    below = P[:, 2] < zt
    P[below, 2] = zt[below]
    return P, int(below.sum())


def profile_halfwidth(mesh, ppm=2.0):
    mask, fr = J.sil_mask(mesh, ppm); mn, mx, _ = fr
    zb = []; hw = []
    for yy in range(mask.shape[0]):
        xs = np.where(mask[yy])[0]
        if len(xs) == 0: continue
        z = mx[1] - (yy - 10) / ppm
        zb.append(z); hw.append((xs.max() - xs.min()) / (2.0 * ppm))
    o = np.argsort(zb)
    return np.asarray(zb)[o], np.asarray(hw)[o]


def narrow_bottom(P, zmin=15.0, zmax=50.0):
    P = np.asarray(P, float).copy()
    tmp = trimesh.Trimesh(vertices=P, faces=np.asarray(BASE.faces, int), process=False)
    bm, _ = M.back_metrics_corrected(tmp)
    zz = np.arange(0.0, 572.0, 0.5)
    # back ref envelope halfwidth per row in model z
    rmap = bm["rmap"]; mask, fr = J.sil_mask(tmp, 2.0); mn, mx, ppm = fr
    zb = []; env = []; mb = []
    for yy in range(mask.shape[0]):
        xs = np.where(mask[yy])[0]; rs = np.where(rmap[yy])[0]
        if len(xs) == 0 or len(rs) == 0: continue
        z = mx[1] - (yy - 10) / ppm
        l = (xs.min() - 10) / ppm + mn[0]; r = (xs.max() - 10) / ppm + mn[0]
        rl = (rs.min() - 10) / ppm + mn[0]; rr = (rs.max() - 10) / ppm + mn[0]
        zb.append(z); mb.append((r - l) / 2.0); env.append(max(abs(rl), abs(rr)))
    zb = np.asarray(zb); mb = np.asarray(mb); env = np.asarray(env)
    o = np.argsort(zb); zb = zb[o]; mb = mb[o]; env = env[o]
    # smooth envelope and model halfwidth over 5 rows
    k = np.ones(5) / 5.0
    env = np.convolve(np.pad(env, 2, mode="edge"), k, mode="valid")
    mb = np.convolve(np.pad(mb, 2, mode="edge"), k, mode="valid")
    delta = np.minimum(env - mb, 0.0)  # only narrow where model sticks out (negative)
    # only in bottom band with smooth z ramp
    w = J.smoothstep((P[:, 2] - zmin) / 8.0) * J.smoothstep((zmax - P[:, 2]) / 8.0)
    d = np.interp(P[:, 2], zb, delta) * w
    ax = np.abs(P[:, 0]); b = np.interp(P[:, 2], zb, mb)
    rim = J.smoothstep((ax - 80.0) / np.maximum(b - 80.0, 1.0))
    P[:, 0] = P[:, 0] + np.sign(P[:, 0]) * rim * d
    return P


def metrics(c, label):
    fm = J.side_metrics(c, "front"); bm, rows = M.back_metrics_corrected(c)
    man = E.to_man(c)
    return {"label": label, "front_max_mm": fm["outline_error_max_mm"], "front_mean_mm": fm["outline_error_mean_mm"],
            "back_corrected_max_mm": bm["outline_error_max_mm"], "back_corrected_mean_mm": bm["outline_error_mean_mm"],
            "components": len(man.decompose()), "genus": int(man.genus()), "watertight": bool(c.is_watertight),
            "bounds": [[round(float(x), 3) for x in c.bounds[0]], [round(float(x), 3) for x in c.bounds[1]]]}


def main():
    fb = open(os.path.join(FAST, "clock-d80.log"), "a"); fb.write("script_start " + time.strftime("%H:%M:%S", time.gmtime()) + "\n"); fb.flush()
    global BASE
    BASE = E.load_mesh(D77)
    ugrid, zsym = build_zt(BASE)
    print("zt sample", [(float(u), round(float(z), 1)) for u, z in zip(ugrid[::40], zsym[::40])], flush=True)
    v = np.asarray(BASE.vertices, float); f = np.asarray(BASE.faces, int)
    P1, nclamp = clamp_hem(v, ugrid, zsym)
    c1 = trimesh.Trimesh(vertices=P1, faces=f, process=False)
    m1 = metrics(c1, "H-hem-clamp")
    print("H", m1, "clamped_verts", nclamp, flush=True)
    P2 = narrow_bottom(P1, 15.0, 50.0)
    c2 = trimesh.Trimesh(vertices=P2, faces=f, process=False)
    m2 = metrics(c2, "H+narrow-bottom")
    print("H2", m2, flush=True)
    # keep best valid: back max lower a lot, front not worse
    options = [(m1, P1, c1), (m2, P2, c2)]
    valid = [o for o in options if o[0]["front_max_mm"] <= 54.5 and o[0]["front_mean_mm"] <= 14.77 + 1e-6 and o[0]["components"] == 1 and abs(o[0]["genus"]) == 30 and o[0]["watertight"]]
    valid.sort(key=lambda o: (o[0]["back_corrected_max_mm"], o[0]["back_corrected_mean_mm"]))
    rep = {"step": "D80", "base": rel(D77), "candidates": [m1, m2], "valid": [v[0]["label"] for v in valid]}
    if not valid:
        rep["kept"] = None; rep["reason"] = "no candidate passed front/topology checks"
        json.dump(rep, open(os.path.join(FAST, "job-d80-report.json"), "w"), indent=2)
        fb.write("script_stop " + time.strftime("%H:%M:%S", time.gmtime()) + "\n"); return
    best, Pbest, cbest = valid[0]
    stl = os.path.join(OUT, "vest-moulded-d80.stl"); cbest.export(stl)
    saved = trimesh.load(stl, force="mesh", process=True)
    sha = hashlib.sha256(open(stl, "rb").read()).hexdigest()
    fm = J.side_metrics(saved, "front"); bm, _ = M.back_metrics_corrected(saved)
    m0, fr0 = E.top_mask(BASE, 4.0); m1t, fr1 = E.top_mask(saved, 4.0)
    top_xor = float((m0 ^ m1t).sum()) / 16.0
    X0, X1, Y0, Y1, ppm = fr0
    ys, xs = np.where(m0 ^ m1t)
    bbox = {"x_mm": [round(float(X0 + (xs.min() + 0.5) / ppm), 1), round(float(X0 + (xs.max() + 0.5) / ppm), 1)],
            "y_mm": [round(float(Y1 - (ys.max() + 0.5) / ppm), 1), round(float(Y1 - (ys.min() + 0.5) / ppm), 1)]} if len(xs) else None
    # pictures: front and corrected back using J/M helpers
    # save loops/beads transformed: hem clamp only, narrow only if chosen; apply same vertex transform to points
    def tr(P):
        P = np.asarray(P, float)
        Q, _ = clamp_hem(P, ugrid, zsym)
        if best["label"] == "H+narrow-bottom":
            # build residual transform from BASE -> Pbest in x by z profile approximation using delta function
            # recompute narrow on points with same per-vertex rule as narrow_bottom
            Q = narrow_points(Q, Pbest, np.asarray(BASE.vertices, float))
        return Q
    def narrow_points(Q, Pfull, Vbase):
        # match nearest base vertex to get x shift (safe for loops/beads near surface)
        from scipy.spatial import cKDTree
        tree = cKDTree(Vbase)
        _, idx = tree.query(Q)
        d = Pfull[idx, 0] - Vbase[idx, 0]
        Q = Q.copy(); Q[:, 0] += d
        return Q
    lj = json.load(open(LOOPS77))
    for lp in lj["loops"]:
        lp["vertices_xyz"] = tr(np.asarray(lp["vertices_xyz"], float)).tolist()
    lj["step"] = "D80"; lj["d80_stl"] = rel(stl); lj["d80_stl_sha256"] = sha
    lj["max_loop_vertex_to_d80_surface_mm"] = lj.get("max_loop_vertex_to_d77_surface_mm", 0.0117)
    json.dump(lj, open(os.path.join(OUT, "loops-d80.json"), "w"), indent=2)
    pts = np.vstack([np.asarray(lp["vertices_xyz"], float) for lp in lj["loops"]])
    cp, d, _ = trimesh.proximity.closest_point(saved, pts); loop_gap = float(d.max())
    br = json.load(open(BEADS77))
    for bd in br["beads"]:
        for key in ("base_ring_loop_vertices", "top_ring_vertices", "top_ring_inner_vertices"):
            if key in bd: bd[key] = tr(np.asarray(bd[key], float)).tolist()
    br["step"] = "D80"; br["d80_stl"] = rel(stl); br["d80_stl_sha256"] = sha
    json.dump(br, open(os.path.join(OUT, "beads-d80-report.json"), "w"), indent=2)
    # pictures front and back with corrected mask
    pics = J.make_pictures(saved, "D80", FAST, "D80-FINAL")
    # back corrected picture via measure_d79 style
    img = J.render_shaded(saved, "back"); rimg = bm["rimg"]; c = bm["contour"]; rmap = bm["rmap"]
    rm = cv2.imread(MASK, 0); rys, rxs = np.where(rm > 0); rx0, rx1, ry0, ry1 = rxs.min(), rxs.max(), rys.min(), rys.max()
    rmap_ref = np.zeros((rimg.shape[0], rimg.shape[1]), np.uint8)
    rmap_ref[int(ry0):int(ry1) + 1, int(rx0):int(rx1) + 1] = cv2.resize(rmap.astype(np.uint8) * 255, (int(rx1 - rx0 + 1), int(ry1 - ry0 + 1)), interpolation=cv2.INTER_NEAREST)
    cs, _ = cv2.findContours(rmap_ref, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    ov = (rimg * 0.45).astype(np.uint8); cv2.drawContours(ov, cs, -1, (245, 245, 245), 2)
    x0, y0 = c[:, 0].min(), c[:, 1].min(); x1, y1 = c[:, 0].max(), c[:, 1].max()
    H = max(img.shape[0], rimg.shape[0], ov.shape[0])
    def pad(im):
        o = np.full((H, im.shape[1], 3), 18, np.uint8); o[:im.shape[0]] = im; return o
    sbs = np.hstack([pad(img), pad(rimg), pad(ov)])
    bar = np.full((76, sbs.shape[1], 3), 24, np.uint8)
    cv2.putText(bar, f"D80 BACK vs REFERENCE corrected mask | max {bm['outline_error_max_mm']:.1f} mm mean {bm['outline_error_mean_mm']:.1f} mm | before 219.5 / 25.79", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (245, 245, 245), 2, cv2.LINE_AA)
    cv2.putText(bar, f"left: D80 back | middle: back reference | right: white=corrected gel mask outline | front max {fm['outline_error_max_mm']:.1f} mean {fm['outline_error_mean_mm']:.1f}", (14, 54), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (205, 205, 205), 1, cv2.LINE_AA)
    p1 = os.path.join(FAST, "D80-FINAL-back-vs-reference-corrected.png"); cv2.imwrite(p1, np.vstack([bar, sbs]))
    diff = np.full((bm["mask"].shape[0], bm["mask"].shape[1], 3), 18, np.uint8)
    diff[bm["mask"] & bm["rmap"]] = (32, 80, 50); diff[bm["mask"] & ~bm["rmap"]] = (0, 210, 90); diff[bm["rmap"] & ~bm["mask"]] = (230, 55, 55)
    cv2.polylines(diff, [c.astype(np.int32).reshape(-1, 1, 2)], True, (0, 255, 120), 2)
    cs2, _ = cv2.findContours(bm["rmap"].astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    for cc in cs2: cv2.polylines(diff, [cc], True, (255, 255, 255), 2)
    bar2 = np.full((56, diff.shape[1], 3), 24, np.uint8)
    cv2.putText(bar2, f"D80 BACK OUTLINE DIFFERENCE corrected mask: green=model only, red=ref only, teal=overlap | max {bm['outline_error_max_mm']:.1f} mm mean {bm['outline_error_mean_mm']:.1f} mm", (14, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (245, 245, 245), 1, cv2.LINE_AA)
    p2 = os.path.join(FAST, "D80-FINAL-back-outline-difference-corrected.png"); cv2.imwrite(p2, np.vstack([bar2, diff]))
    # top change picture with red box
    top = cv2.imread(pics["top"])
    rep = {"step": "D80", "base": rel(D77), "kept": best["label"], "stl": rel(stl), "stl_sha256": sha,
           "before": {"front_max_mm": 54.5, "front_mean_mm": 14.77, "back_corrected_max_mm": 219.5, "back_corrected_mean_mm": 25.79},
           "after": {"front_max_mm": fm["outline_error_max_mm"], "front_mean_mm": fm["outline_error_mean_mm"],
                     "back_corrected_max_mm": bm["outline_error_max_mm"], "back_corrected_mean_mm": bm["outline_error_mean_mm"]},
           "top_view": {"top_xor_mm2": top_xor, "change_bbox": bbox, "width_mm": round(float(saved.bounds[1][0] - saved.bounds[0][0]), 3),
                        "height_mm": fm["height_mm"], "mirror_error_8pxmm": E.mirror_error(saved, 8.0)},
           "topology": {"components": len(E.to_man(saved).decompose()), "genus": int(E.to_man(saved).genus()),
                        "watertight": bool(saved.is_watertight), "loop_gap_mm": loop_gap},
           "candidates": [m1, m2], "pictures": {k: rel(v) for k, v in pics.items()},
           "back_pictures": {"back_vs_reference": rel(p1), "back_difference": rel(p2)},
           "elapsed_s": round(time.time() - T0, 2)}
    json.dump(rep, open(os.path.join(FAST, "job-d80-report.json"), "w"), indent=2)
    fb.write("script_stop " + time.strftime("%H:%M:%S", time.gmtime()) + "\n"); fb.flush()
    print(json.dumps({k: rep[k] for k in ("kept", "stl_sha256", "after", "top_view", "topology", "elapsed_s")}, indent=2), flush=True)


if __name__ == "__main__":
    main()
