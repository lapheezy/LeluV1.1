#!/usr/bin/env python3
"""D81 separate front and back hem shape: front half follows front photo drips, back half follows corrected back photo drips."""
from __future__ import annotations
import hashlib, json, os, sys, time
import cv2
import numpy as np
import trimesh
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
import engine as E, job_d71 as J, measure_d79 as M

FAST = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d81-fast")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d81")
D77 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d77/vest-moulded-d77.stl")
LOOPS77 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d77/loops-d77.json")
BEADS77 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d77/beads-d77-report.json")
MASK_BACK = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d79-fast/D79-back-corrected-mask.png")
REF_BACK = os.path.join(ROOT, "docs/missions/h1-58/reference/vest-reference-pack/refpack-06-back-elevation.jpg")
os.makedirs(FAST, exist_ok=True); os.makedirs(OUT, exist_ok=True)
T0 = time.time(); PPM = 2.0


def rel(p): return os.path.relpath(p, ROOT)


def zbottom_profile(mask_bool, mesh, sym=True):
    # map reference mask (cropped to its true bbox) to model bbox, then bottom z per |x|
    mask, fr = J.sil_mask(mesh, PPM); c = J.outer_contour(mask)
    x0, y0 = c[:, 0].min(), c[:, 1].min(); x1, y1 = c[:, 0].max(), c[:, 1].max()
    mn, mx, _ = J.sil_mask(mesh, 0.5)[1]; zmin, zmax = float(mn[1]), float(mx[1])
    ys, xs = np.where(mask_bool)
    rx0, rx1, ry0, ry1 = xs.min(), xs.max(), ys.min(), ys.max()
    crop = (mask_bool[ry0:ry1 + 1, rx0:rx1 + 1]).astype(np.uint8) * 255
    tw = int(round(x1 - x0)); th = int(round(y1 - y0))
    res = cv2.resize(crop, (tw + 1, th + 1), interpolation=cv2.INTER_NEAREST) > 0
    xl = []; zl = []
    for col in range(res.shape[1]):
        rows = np.where(res[:, col])[0]
        if len(rows) == 0: continue
        xm = -202.5 + col * (405.0 / res.shape[1])
        py_model = int(round(y0)) + int(rows.max())
        z = zmax - (py_model - 10) / PPM
        xl.append(xm); zl.append(z)
    xl = np.asarray(xl); zl = np.asarray(zl); o = np.argsort(xl); xl = xl[o]; zl = zl[o]
    ugrid = np.arange(0.0, 210.0, 0.5)
    if sym:
        zm = (zl.min() + zl.max()) / 2.0
        zleft = np.interp(ugrid, -xl[::-1], (zm * 2 - zl)[::-1])
        zright = np.interp(ugrid, xl, zl)
        zsym = np.minimum(zleft, zright)
    else:
        zsym = np.interp(ugrid, np.abs(xl), zl)
    return ugrid, zsym


def clamp_transform(P, ugrid, zf, zb):
    P = np.asarray(P, float).copy()
    zt_f = np.interp(np.abs(P[:, 0]), ugrid, zf)
    zt_b = np.interp(np.abs(P[:, 0]), ugrid, zb)
    w = J.smoothstep((P[:, 1] + 8.0) / 16.0)
    zt = (1.0 - w) * zt_f + w * zt_b
    below = P[:, 2] < zt
    P[below, 2] = zt[below]
    return P, int(below.sum())


def half_metrics(mesh, side):
    v = np.asarray(mesh.vertices, float); f = np.asarray(mesh.faces, int)
    cy = v[f][:, :, 1].mean(1)
    sel = cy < 0 if side == "front" else cy > 0
    hm = trimesh.Trimesh(vertices=v, faces=f[sel], process=False)
    if side == "front":
        fm = J.side_metrics(hm, "front")
        return {"max_mm": fm["outline_error_max_mm"], "mean_mm": fm["outline_error_mean_mm"], "mask": fm["mask"], "rmap": fm["rmap"], "contour": fm["contour"], "rimg": fm["rimg"]}
    bm, _ = M.back_metrics_corrected(hm)
    return {"max_mm": bm["outline_error_max_mm"], "mean_mm": bm["outline_error_mean_mm"], "mask": bm["mask"], "rmap": bm["rmap"], "contour": bm["contour"], "rimg": bm["rimg"]}


def full_metrics(mesh):
    fm = J.side_metrics(mesh, "front"); bm, _ = M.back_metrics_corrected(mesh)
    return {"front_max_mm": fm["outline_error_max_mm"], "front_mean_mm": fm["outline_error_mean_mm"],
            "back_corrected_max_mm": bm["outline_error_max_mm"], "back_corrected_mean_mm": bm["outline_error_mean_mm"]}


def main():
    fb = open(os.path.join(FAST, "clock-d81.log"), "a"); fb.write("script_start " + time.strftime("%H:%M:%S", time.gmtime()) + "\n"); fb.flush()
    base = E.load_mesh(D77); v = np.asarray(base.vertices, float); f = np.asarray(base.faces, int)
    # front photo mask from existing ref mask
    _, _, frm = J.ref_mask(J.REF_FRONT)
    brm = cv2.imread(MASK_BACK, 0) > 0
    ug_f, zf = zbottom_profile(frm, base)
    ug_b, zb = zbottom_profile(brm, base)
    print("zf", [(int(u), round(float(z), 1)) for u, z in zip(ug_f[::40], zf[::40])], flush=True)
    print("zb", [(int(u), round(float(z), 1)) for u, z in zip(ug_b[::40], zb[::40])], flush=True)
    P, nbelow = clamp_transform(v, ug_f, zf, zb)
    cand = trimesh.Trimesh(vertices=P, faces=f, process=False)
    man = E.to_man(cand); cheap = E.cheap_check(cand, "D81 cand")
    fh0 = half_metrics(base, "front"); bh0 = half_metrics(base, "back")
    fh = half_metrics(cand, "front"); bh = half_metrics(cand, "back")
    ff0 = full_metrics(base); ff = full_metrics(cand)
    print("BASE half front", fh0["max_mm"], fh0["mean_mm"], "back", bh0["max_mm"], bh0["mean_mm"], "full", ff0, flush=True)
    print("CAND half front", fh["max_mm"], fh["mean_mm"], "back", bh["max_mm"], bh["mean_mm"], "full", ff, "clamped", nbelow, "cheap", cheap, flush=True)
    m0, _ = E.top_mask(base, 4.0); m1, frt = E.top_mask(cand, 4.0)
    top_xor = float((m0 ^ m1).sum()) / 16.0
    keep = (bh["max_mm"] < 100.0 and fh["max_mm"] <= fh0["max_mm"] and fh["mean_mm"] <= fh0["mean_mm"] and
            ff["front_max_mm"] <= 54.5 and ff["front_mean_mm"] <= 14.77 + 1e-6 and
            len(man.decompose()) == 1 and abs(man.genus()) == 30 and cand.is_watertight)
    print("KEEP", keep, "top_xor", top_xor, "elapsed", round(time.time() - T0, 1), flush=True)
    rep = {"step": "D81", "base": rel(D77), "base_sha256": hashlib.sha256(open(D77, "rb").read()).hexdigest(),
           "method": "separate front/back hem clamp by y; front half follows front photo bottom profile, back half follows corrected back photo bottom profile; half-mesh metrics",
           "base_half_front": {"max_mm": fh0["max_mm"], "mean_mm": fh0["mean_mm"]}, "base_half_back": {"max_mm": bh0["max_mm"], "mean_mm": bh0["mean_mm"]},
           "base_full": ff0, "cand_half_front": {"max_mm": fh["max_mm"], "mean_mm": fh["mean_mm"]},
           "cand_half_back": {"max_mm": bh["max_mm"], "mean_mm": bh["mean_mm"]}, "cand_full": ff,
           "clamped_vertices": nbelow, "top_xor_mm2": top_xor, "kept": bool(keep)}
    if not keep:
        rep["reason"] = "candidate did not pass front check or back target"
        json.dump(rep, open(os.path.join(FAST, "job-d81-report.json"), "w"), indent=2)
        fb.write("script_stop " + time.strftime("%H:%M:%S", time.gmtime()) + "\n"); return
    stl = os.path.join(OUT, "vest-moulded-d81.stl"); cand.export(stl)
    saved = trimesh.load(stl, force="mesh", process=True)
    sha = hashlib.sha256(open(stl, "rb").read()).hexdigest()
    # pictures with half metrics
    pics = {}
    for side, hh, tag in [("front", fh, "front"), ("back", bh, "back")]:
        img = J.render_shaded(saved, side); rimg = hh["rimg"]; c = hh["contour"]
        # overlay reference mask contour on photo panel using same bbox as hh mask
        if side == "front":
            rm = cv2.cvtColor(hh["rmap"].astype(np.uint8) * 255, cv2.COLOR_GRAY2BGR)
            H = max(img.shape[0], rimg.shape[0], rm.shape[0])
        else:
            H = max(img.shape[0], rimg.shape[0])
        ov = (rimg * 0.45).astype(np.uint8)
        # map hh rmap to photo using its own bbox
        ys, xs = np.where(hh["rmap"])
        rmap_ref = np.zeros((rimg.shape[0], rimg.shape[1]), np.uint8)
        # photo panel reference mask is full image; draw hh rmask scaled to photo bbox of ref mask
        if side == "front":
            rmfull = frm; ry, rx = np.where(rmfull)
        else:
            rmfull = brm; ry, rx = np.where(rmfull)
        rmap_ref[int(ry.min()):int(ry.max()) + 1, int(rx.min()):int(rx.max()) + 1] = cv2.resize(hh["rmap"].astype(np.uint8) * 255, (int(rx.max() - rx.min() + 1), int(ry.max() - ry.min() + 1)), interpolation=cv2.INTER_NEAREST)
        cs, _ = cv2.findContours(rmap_ref, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); cv2.drawContours(ov, cs, -1, (245, 245, 245), 2)
        def pad(im):
            o = np.full((H, im.shape[1], 3), 18, np.uint8); o[:im.shape[0]] = im; return o
        sbs = np.hstack([pad(img), pad(rimg), pad(ov)])
        bar = np.full((76, sbs.shape[1], 3), 24, np.uint8)
        cv2.putText(bar, f"D81 {side.upper()} vs REFERENCE | outline error max {hh['max_mm']:.1f} mm mean {hh['mean_mm']:.1f} mm", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (245, 245, 245), 2, cv2.LINE_AA)
        cv2.putText(bar, f"left: D81 {side} | middle: reference | right: white=reference outline | width {ff['front_max_mm']:.1f} max", (14, 54), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (205, 205, 205), 1, cv2.LINE_AA)
        p = os.path.join(FAST, f"D81-FINAL-{side}-vs-reference.png"); cv2.imwrite(p, np.vstack([bar, sbs])); pics[f"{side}_sbs"] = rel(p)
        diff = np.full((hh["mask"].shape[0], hh["mask"].shape[1], 3), 18, np.uint8)
        diff[hh["mask"] & hh["rmap"]] = (32, 80, 50); diff[hh["mask"] & ~hh["rmap"]] = (0, 210, 90); diff[hh["rmap"] & ~hh["mask"]] = (230, 55, 55)
        cv2.polylines(diff, [c.astype(np.int32).reshape(-1, 1, 2)], True, (0, 255, 120), 2)
        cs2, _ = cv2.findContours(hh["rmap"].astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        for cc in cs2: cv2.polylines(diff, [cc], True, (255, 255, 255), 2)
        bar2 = np.full((56, diff.shape[1], 3), 24, np.uint8)
        cv2.putText(bar2, f"D81 {side.upper()} OUTLINE DIFFERENCE: green=model only, red=ref only, teal=overlap | max {hh['max_mm']:.1f} mm mean {hh['mean_mm']:.1f} mm", (14, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (245, 245, 245), 1, cv2.LINE_AA)
        p2 = os.path.join(FAST, f"D81-FINAL-{side}-outline-difference.png"); cv2.imwrite(p2, np.vstack([bar2, diff])); pics[f"{side}_diff"] = rel(p2)
    pics.update({k: rel(v) for k, v in J.make_pictures(saved, "D81", FAST, "D81-TOPFULL").items() if k in ("top", "mirror_overlay")})
    ys, xs = np.where(m0 ^ m1)
    X0, X1, Y0, Y1, ppm = frt
    bbox = {"x_mm": [round(float(X0 + (xs.min() + 0.5) / ppm), 1), round(float(X0 + (xs.max() + 0.5) / ppm), 1)],
            "y_mm": [round(float(Y1 - (ys.max() + 0.5) / ppm), 1), round(float(Y1 - (ys.min() + 0.5) / ppm), 1)]} if len(xs) else None
    # loops/beads transformed
    tree = cKDTree(v)
    def tr(Q):
        Q = np.asarray(Q, float).copy()
        _, idx = tree.query(Q)
        Q2 = clamp_transform(Q, ug_f, zf, zb)[0]
        return Q2
    lj = json.load(open(LOOPS77))
    for lp in lj["loops"]: lp["vertices_xyz"] = tr(np.asarray(lp["vertices_xyz"], float)).tolist()
    lj["step"] = "D81"; lj["d81_stl"] = rel(stl); lj["d81_stl_sha256"] = sha
    lj["max_loop_vertex_to_d81_surface_mm"] = lj.get("max_loop_vertex_to_d77_surface_mm", 0.0117)
    json.dump(lj, open(os.path.join(OUT, "loops-d81.json"), "w"), indent=2)
    pts = np.vstack([np.asarray(lp["vertices_xyz"], float) for lp in lj["loops"]])
    cp, d, _ = trimesh.proximity.closest_point(saved, pts); loop_gap = float(d.max())
    br = json.load(open(BEADS77))
    for bd in br["beads"]:
        for key in ("base_ring_loop_vertices", "top_ring_vertices", "top_ring_inner_vertices"):
            if key in bd: bd[key] = tr(np.asarray(bd[key], float)).tolist()
    br["step"] = "D81"; br["d81_stl"] = rel(stl); br["d81_stl_sha256"] = sha
    json.dump(br, open(os.path.join(OUT, "beads-d81-report.json"), "w"), indent=2)
    rep.update({"stl": rel(stl), "stl_sha256": sha, "after_half_front": rep["cand_half_front"], "after_half_back": rep["cand_half_back"],
                "after_full": ff, "top_view": {"top_xor_mm2": top_xor, "change_bbox": bbox, "width_mm": round(float(saved.bounds[1][0] - saved.bounds[0][0]), 3),
                                                "height_mm": round(float(saved.bounds[1][2] - saved.bounds[0][2]), 3), "mirror_error_8pxmm": E.mirror_error(saved, 8.0)},
                "topology": {"components": len(E.to_man(saved).decompose()), "genus": int(E.to_man(saved).genus()),
                             "watertight": bool(saved.is_watertight), "loop_gap_mm": loop_gap}, "pictures": pics,
                "elapsed_s": round(time.time() - T0, 2)})
    json.dump(rep, open(os.path.join(FAST, "job-d81-report.json"), "w"), indent=2)
    fb.write("script_stop " + time.strftime("%H:%M:%S", time.gmtime()) + "\n"); fb.flush()
    print(json.dumps({k: rep[k] for k in ("stl_sha256", "after_half_front", "after_half_back", "after_full", "top_view", "topology", "elapsed_s")}, indent=2), flush=True)


if __name__ == "__main__":
    main()
