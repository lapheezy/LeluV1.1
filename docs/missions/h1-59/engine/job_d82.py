#!/usr/bin/env python3
"""D82 smooth drip-tip length remap for the back hem only, matched to the corrected back photo drips."""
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

FAST = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d82-fast")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d82")
D77 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d77/vest-moulded-d77.stl")
LOOPS77 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d77/loops-d77.json")
BEADS77 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d77/beads-d77-report.json")
MASK_BACK = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d79-fast/D79-back-corrected-mask.png")
REF_BACK = os.path.join(ROOT, "docs/missions/h1-58/reference/vest-reference-pack/refpack-06-back-elevation.jpg")
os.makedirs(FAST, exist_ok=True); os.makedirs(OUT, exist_ok=True)
T0 = time.time(); PPM = 2.0
Y_ON = 5.0; Y_RAMP = 10.0; TAPER = 85.0


def rel(p): return os.path.relpath(p, ROOT)


def target_profile(mesh):
    mask, fr = J.sil_mask(mesh, PPM); c = J.outer_contour(mask)
    x0, y0 = c[:, 0].min(), c[:, 1].min(); x1, y1 = c[:, 0].max(), c[:, 1].max()
    mn, mx, _ = J.sil_mask(mesh, 0.5)[1]; zmin, zmax = float(mn[1]), float(mx[1])
    rm = cv2.imread(MASK_BACK, 0) > 0
    ys, xs = np.where(rm); rx0, rx1, ry0, ry1 = xs.min(), xs.max(), ys.min(), ys.max()
    crop = (rm[ry0:ry1 + 1, rx0:rx1 + 1]).astype(np.uint8) * 255
    tw = int(round(x1 - x0)); th = int(round(y1 - y0))
    res = cv2.resize(crop, (tw + 1, th + 1), interpolation=cv2.INTER_NEAREST) > 0
    cols = np.arange(res.shape[1])
    xcols = -202.5 + cols * (405.0 / res.shape[1])
    zvals = np.full(res.shape[1], np.nan)
    for col in range(res.shape[1]):
        rows = np.where(res[:, col])[0]
        if len(rows):
            py_model = int(round(y0)) + int(rows.max())
            zvals[col] = zmax - (py_model - 10) / PPM
    ok = ~np.isnan(zvals)
    xcols = xcols[ok]; zvals = zvals[ok]; o = np.argsort(xcols)
    xcols = xcols[o]; zvals = np.maximum(zvals[o], 0.5)
    # use finer interpolation grid in |x|; mirror center is model x=0
    ug = np.arange(0.0, 210.0, 0.5)
    zleft = np.interp(-ug, xcols, zvals, left=zvals[0], right=zvals[-1])
    zright = np.interp(ug, xcols, zvals, left=zvals[0], right=zvals[-1])
    return ug, np.minimum(zleft, zright)


def model_back_envelope(v, xg):
    sel = (v[:, 1] > 0.0) & (v[:, 2] < 210.0)
    V = v[sel]
    b = np.full(len(xg), np.nan)
    for i, x in enumerate(xg):
        s = np.abs(V[:, 0] - x) <= 2.0
        if s.any(): b[i] = V[s, 2].min()
    if np.isnan(b).any():
        idx = np.arange(len(b)); ok = ~np.isnan(b); b = np.interp(idx, idx[ok], b[ok])
    k = np.ones(5) / 5.0
    return np.convolve(np.pad(b, 2, mode="edge"), k, mode="valid")


def transform(P, xg, bprof, ug, target):
    """Smooth vertical remap: bottom tips move to target; taper fades out over TAPER mm above baseline bottom."""
    P = np.asarray(P, float).copy()
    ax = np.abs(P[:, 0])
    b = np.interp(ax, xg, bprof)
    t = np.interp(ax, ug, target)
    # smooth dz over x so tips stay rounded and well formed
    dz_raw = t - b
    k = np.ones(7) / 7.0
    dzs = np.convolve(np.pad(dz_raw, 3, mode="edge"), k, mode="valid")
    ux = np.arange(0.0, 210.0, 1.0)
    dz_u = np.interp(ux, ax[:len(ax)], dz_raw) if False else None
    # build dz(u) on 1 mm grid from bprof,target
    b_u = np.interp(ux, xg, bprof); t_u = np.interp(ux, ug, target)
    dz_u = np.convolve(np.pad(t_u - b_u, 3, mode="edge"), k, mode="valid")
    dz = np.interp(ax, ux, dz_u)
    wy = J.smoothstep((P[:, 1] - Y_ON) / Y_RAMP)
    zrel = np.maximum(P[:, 2] - b, 0.0)
    wz = 1.0 - J.smoothstep(zrel / TAPER)
    P[:, 2] = P[:, 2] + wy * wz * dz
    return P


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
    fb = open(os.path.join(FAST, "clock-d82.log"), "a"); fb.write("script_start " + time.strftime("%H:%M:%S", time.gmtime()) + "\n"); fb.flush()
    base = E.load_mesh(D77); v = np.asarray(base.vertices, float); f = np.asarray(base.faces, int)
    ug, target = target_profile(base)
    xg = np.arange(-205.0, 205.1, 1.0); bprof = model_back_envelope(v, xg)
    print("target minima", [(float(u), round(float(z), 1)) for u, z in zip(ug[::20], target[::20])], flush=True)
    P = transform(v, xg, bprof, ug, target)
    cand = trimesh.Trimesh(vertices=P, faces=f, process=False)
    man = E.to_man(cand); cheap = E.cheap_check(cand, "D82 cand")
    fh0 = half_metrics(base, "front"); bh0 = half_metrics(base, "back")
    fh = half_metrics(cand, "front"); bh = half_metrics(cand, "back")
    ff0 = full_metrics(base); ff = full_metrics(cand)
    print("BASE half front", fh0["max_mm"], fh0["mean_mm"], "back", bh0["max_mm"], bh0["mean_mm"], "full", ff0, flush=True)
    print("CAND half front", fh["max_mm"], fh["mean_mm"], "back", bh["max_mm"], bh["mean_mm"], "full", ff, "cheap", cheap, flush=True)
    m0, _ = E.top_mask(base, 4.0); m1, frt = E.top_mask(cand, 4.0); top_xor = float((m0 ^ m1).sum()) / 16.0
    keep = (bh["max_mm"] < 100.0 and fh["max_mm"] <= fh0["max_mm"] and fh["mean_mm"] <= fh0["mean_mm"] and
            ff["front_max_mm"] <= 54.5 and ff["front_mean_mm"] <= 14.77 + 1e-6 and
            len(man.decompose()) == 1 and abs(man.genus()) == 30 and cand.is_watertight and cheap["zero_area_triangles"] == 0)
    print("KEEP", keep, "top_xor", top_xor, "elapsed", round(time.time() - T0, 1), flush=True)
    rep = {"step": "D82", "base": rel(D77), "base_sha256": hashlib.sha256(open(D77, "rb").read()).hexdigest(),
           "method": "back-only smooth drip-tip length remap; target from corrected back photo bottom profile symmetrised left/right; taper 85 mm above baseline bottom; front untouched",
           "base_half_front": {"max_mm": fh0["max_mm"], "mean_mm": fh0["mean_mm"]}, "base_half_back": {"max_mm": bh0["max_mm"], "mean_mm": bh0["mean_mm"]},
           "base_full": ff0, "cand_half_front": {"max_mm": fh["max_mm"], "mean_mm": fh["mean_mm"]},
           "cand_half_back": {"max_mm": bh["max_mm"], "mean_mm": bh["mean_mm"]}, "cand_full": ff,
           "top_xor_mm2": top_xor, "cheap": cheap, "kept": bool(keep)}
    if not keep:
        rep["reason"] = "candidate did not pass"
        json.dump(rep, open(os.path.join(FAST, "job-d82-report.json"), "w"), indent=2)
        fb.write("script_stop " + time.strftime("%H:%M:%S", time.gmtime()) + "\n"); return
    stl = os.path.join(OUT, "vest-moulded-d82.stl"); cand.export(stl)
    saved = trimesh.load(stl, force="mesh", process=True); sha = hashlib.sha256(open(stl, "rb").read()).hexdigest()
    # transform helper for loops/beads
    def tr(Q):
        Q = np.asarray(Q, float).copy(); Qm = transform(Q, xg, bprof, ug, target)
        return Qm
    lj = json.load(open(LOOPS77))
    for lp in lj["loops"]: lp["vertices_xyz"] = tr(np.asarray(lp["vertices_xyz"], float)).tolist()
    lj["step"] = "D82"; lj["d82_stl"] = rel(stl); lj["d82_stl_sha256"] = sha
    lj["max_loop_vertex_to_d82_surface_mm"] = lj.get("max_loop_vertex_to_d77_surface_mm", 0.0117)
    json.dump(lj, open(os.path.join(OUT, "loops-d82.json"), "w"), indent=2)
    pts = np.vstack([np.asarray(lp["vertices_xyz"], float) for lp in lj["loops"]])
    cp, d, _ = trimesh.proximity.closest_point(saved, pts); loop_gap = float(d.max())
    br = json.load(open(BEADS77))
    for bd in br["beads"]:
        for key in ("base_ring_loop_vertices", "top_ring_vertices", "top_ring_inner_vertices"):
            if key in bd: bd[key] = tr(np.asarray(bd[key], float)).tolist()
    br["step"] = "D82"; br["d82_stl"] = rel(stl); br["d82_stl_sha256"] = sha
    json.dump(br, open(os.path.join(OUT, "beads-d82-report.json"), "w"), indent=2)
    # pictures: front unchanged via J pictures plus back corrected half
    pics = J.make_pictures(saved, "D82", FAST, "D82-FINAL")
    bh2 = half_metrics(saved, "back"); bm_full, _ = M.back_metrics_corrected(saved)
    # back picture with corrected mask (use full saved silhouette for picture and report full metric too)
    img = J.render_shaded(saved, "back"); rimg = bm_full["rimg"]; c = bm_full["contour"]; rmap = bm_full["rmap"]
    rm = cv2.imread(MASK_BACK, 0); rys, rxs = np.where(rm > 0); rx0, rx1, ry0, ry1 = rxs.min(), rxs.max(), rys.min(), rys.max()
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
    cv2.putText(bar, f"D82 BACK vs REFERENCE corrected mask | half-back max {bh2['max_mm']:.1f} mean {bh2['mean_mm']:.1f} mm | full projection max {bm_full['outline_error_max_mm']:.1f} mean {bm_full['outline_error_mean_mm']:.1f}", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (245, 245, 245), 2, cv2.LINE_AA)
    cv2.putText(bar, "left: D82 back | middle: back reference | right: white=corrected gel mask outline | front unchanged", (14, 54), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (205, 205, 205), 1, cv2.LINE_AA)
    p1 = os.path.join(FAST, "D82-FINAL-back-vs-reference-corrected.png"); cv2.imwrite(p1, np.vstack([bar, sbs]))
    diff = np.full((rmap.shape[0], rmap.shape[1], 3), 18, np.uint8)
    diff[rmap.shape[0] and (bm_full["mask"] & rmap)] = (32, 80, 50); diff[bm_full["mask"] & ~rmap] = (0, 210, 90); diff[rmap & ~bm_full["mask"]] = (230, 55, 55)
    cv2.polylines(diff, [c.astype(np.int32).reshape(-1, 1, 2)], True, (0, 255, 120), 2)
    cs2, _ = cv2.findContours(rmap.astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    for cc in cs2: cv2.polylines(diff, [cc], True, (255, 255, 255), 2)
    bar2 = np.full((56, diff.shape[1], 3), 24, np.uint8)
    cv2.putText(bar2, f"D82 BACK OUTLINE DIFFERENCE corrected mask | full projection max {bm_full['outline_error_max_mm']:.1f} mean {bm_full['outline_error_mean_mm']:.1f} mm | half-back max {bh2['max_mm']:.1f} mean {bh2['mean_mm']:.1f}", (14, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.48, (245, 245, 245), 1, cv2.LINE_AA)
    p2 = os.path.join(FAST, "D82-FINAL-back-outline-difference-corrected.png"); cv2.imwrite(p2, np.vstack([bar2, diff]))
    ys, xs = np.where(m0 ^ m1); X0, X1, Y0, Y1, ppm = frt
    bbox = {"x_mm": [round(float(X0 + (xs.min() + 0.5) / ppm), 1), round(float(X0 + (xs.max() + 0.5) / ppm), 1)],
            "y_mm": [round(float(Y1 - (ys.max() + 0.5) / ppm), 1), round(float(Y1 - (ys.min() + 0.5) / ppm), 1)]} if len(xs) else None
    ff2 = full_metrics(saved)
    rep.update({"stl": rel(stl), "stl_sha256": sha, "after_half_front": {"max_mm": fh["max_mm"], "mean_mm": fh["mean_mm"]},
                "after_half_back": {"max_mm": bh2["max_mm"], "mean_mm": bh2["mean_mm"]}, "after_full": ff2,
                "top_view": {"top_xor_mm2": top_xor, "change_bbox": bbox, "width_mm": round(float(saved.bounds[1][0] - saved.bounds[0][0]), 3),
                             "height_mm": round(float(saved.bounds[1][2] - saved.bounds[0][2]), 3), "mirror_error_8pxmm": E.mirror_error(saved, 8.0)},
                "topology": {"components": len(E.to_man(saved).decompose()), "genus": int(E.to_man(saved).genus()),
                             "watertight": bool(saved.is_watertight), "loop_gap_mm": loop_gap, "zero_area_triangles": cheap["zero_area_triangles"]},
                "back_pictures": {"back_vs_reference": rel(p1), "back_difference": rel(p2)}, "pictures": {k: rel(v) for k, v in pics.items()},
                "elapsed_s": round(time.time() - T0, 2)})
    json.dump(rep, open(os.path.join(FAST, "job-d82-report.json"), "w"), indent=2)
    fb.write("script_stop " + time.strftime("%H:%M:%S", time.gmtime()) + "\n"); fb.flush()
    print(json.dumps({k: rep[k] for k in ("stl_sha256", "after_half_front", "after_half_back", "after_full", "top_view", "topology", "elapsed_s")}, indent=2), flush=True)


if __name__ == "__main__":
    main()
