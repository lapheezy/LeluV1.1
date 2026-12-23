#!/usr/bin/env python3
"""D84: clean seam split. Move only back-only vertices (not used by any front face) to match back outline to the full front outline."""
from __future__ import annotations
import hashlib, json, os, sys, time
import cv2
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
import engine as E, job_d71 as J, measure_d79 as M, job_d83 as J83

FAST = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d85-fast")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d85")
os.makedirs(FAST, exist_ok=True); os.makedirs(OUT, exist_ok=True)
J83.FAST = FAST; J83.OUT = OUT
D77 = J83.D77
LOOPS77 = J83.LOOPS77; BEADS77 = J83.BEADS77
T0 = time.time(); TAPER = 85.0
CLK = open(os.path.join(FAST, "clock-d85.log"), "a")
CLK.write("script_start %.2f %s\n" % (time.time() - T0, time.strftime("%H:%M:%S", time.gmtime()))); CLK.flush()


def rel(p): return os.path.relpath(p, ROOT)


def warp_m(P, movable, ug, zb_b, zg, wz_b, zb_f, wz_f):
    P = np.asarray(P, float).copy()
    Q = P[movable]
    ax = np.abs(Q[:, 0]); z0 = Q[:, 2].copy()
    b = np.interp(ax, ug, zb_b); t = np.interp(ax, ug, zb_f)
    zrel = np.maximum(z0 - b, 0.0)
    wz = 1.0 - J.smoothstep(zrel / TAPER)
    z1 = z0 + wz * (t - b)
    wbz = np.interp(z0, zg, wz_b); wfz = np.interp(z1, zg, wz_f)
    ratio = np.where(wbz > 1.0, wfz / np.maximum(wbz, 1.0), 1.0)
    wx = J.smoothstep(ax / 12.0)
    Q[:, 0] = Q[:, 0] * (1.0 + wx * (ratio - 1.0))
    Q[:, 2] = z1
    P[movable] = Q
    return P


def back_mask(v, bf):
    return J83.fixed_mask(v, bf)


def diff_vs_target(mb, ma):
    rows = []
    for r in range(J83.H):
        xa = np.where(ma[r])[0]; xb = np.where(mb[r])[0]
        if len(xa) and len(xb):
            rows.append(max(abs(xa.min() - xb.min()), abs(xa.max() - xb.max())) / J83.PPM)
    rows = np.array(rows)
    ug, zbf, _, _ = J83.profiles(ma); _, zbb, _, _ = J83.profiles(mb)
    return {"max_mm": round(float(rows.max()), 2), "mean_mm": round(float(rows.mean()), 2),
            "bottom_max_mm": round(float(np.abs(zbf - zbb).max()), 2)}


def main():
    base = E.load_mesh(D77); v0 = np.asarray(base.vertices, float); f = np.asarray(base.faces, int)
    cy = v0[f][:, :, 1].mean(1)
    ff = f[cy < 0]; bf = f[cy > 0]
    front_verts = np.unique(ff)
    movable = np.ones(len(v0), bool); movable[front_verts] = False
    print("movable back-only verts", int(movable.sum()), "fixed", int((~movable).sum()), flush=True)
    ma = J83.fixed_mask(v0, f)          # full front outline (union of front and back)
    mf = J83.fixed_mask(v0, ff)         # front-half outline only
    od0 = J83.outline_diff(v0, f)       # front-half vs back-half (D83 metric)
    odf0 = diff_vs_target(J83.fixed_mask(v0, bf), ma)  # full front vs back
    print("BASE half-vs-half", od0["max_mm"], od0["mean_mm"], "full-vs-back", odf0, flush=True)
    ug, zbf, zg, wzf = J83.profiles(ma)
    v = v0.copy(); best_v = None; best_od = None; best_key = 1e9; best_any_v = v.copy(); best_any_od = odf0; best_any_key = 1e9
    for it in range(10):
        mb = back_mask(v, bf)
        _, zbb, _, wzb = J83.profiles(mb)
        vn = warp_m(v, movable, ug, zbb, zg, wzb, zbf, wzf)
        v = v + 0.7 * (vn - v)
        mb = back_mask(v, bf)
        extra = int((mb & ~ma).sum())
        odf = diff_vs_target(mb, ma)
        key = odf["max_mm"] + odf["mean_mm"]
        if key < best_any_key: best_any_key = key; best_any_v = v.copy(); best_any_od = odf
        if extra == 0 and key < best_key: best_key = key; best_v = v.copy(); best_od = odf
        print("iter", it, "extra px", extra, "full-vs-back", odf["max_mm"], odf["mean_mm"], "bottom", odf["bottom_max_mm"], "elapsed", round(time.time() - T0, 1), flush=True)
    if best_v is None: v = best_any_v; odf = best_any_od
    else: v = best_v; odf = best_od
    cand = trimesh.Trimesh(vertices=v, faces=f, process=False)
    man = E.to_man(cand); cheap = E.cheap_check(cand, "D85"); me = E.mirror_error(cand, 8.0)
    ff0m = J83.full_metrics(base); ff1m = J83.full_metrics(cand)
    fh0 = J83.half_metrics(base, "front"); fh1 = J83.half_metrics(cand, "front")
    bh0 = J83.half_metrics(base, "back"); bh1 = J83.half_metrics(cand, "back")
    od_after = J83.outline_diff(np.asarray(cand.vertices, float), f)
    m0, frt = E.top_mask(base, 4.0); m1, _ = E.top_mask(cand, 4.0)
    top_xor = float((m0 ^ m1).sum()) / 16.0
    ys, xs = np.where(m0 ^ m1)
    X0t, X1t, Y0t, Y1t, ppm_t = frt
    bbox = {"x_mm": [round(float(X0t + (xs.min() + 0.5) / ppm_t), 1), round(float(X0t + (xs.max() + 0.5) / ppm_t), 1)],
            "y_mm": [round(float(Y1t - (ys.max() + 0.5) / ppm_t), 1), round(float(Y1t - (ys.min() + 0.5) / ppm_t), 1)]} if len(xs) else None
    width = float(v[:, 0].max() - v[:, 0].min()); neck = ff1m["front_data"]["neck_depth_mm"]
    print("TOP xor", top_xor, "bbox", bbox, "width", width, "neck", neck, "cheap", cheap, "mirror", me, flush=True)
    print("HALF front Base", fh0["max_mm"], fh0["mean_mm"], "Cand", fh1["max_mm"], fh1["mean_mm"], "| back Base", bh0["max_mm"], bh0["mean_mm"], "Cand", bh1["max_mm"], bh1["mean_mm"], flush=True)
    print("FULL front", {k: ff1m[k] for k in ("front_max_mm", "front_mean_mm")}, "back_corr", {k: ff1m[k] for k in ("back_corrected_max_mm", "back_corrected_mean_mm")}, flush=True)
    print("OUTLINE half-vs-half", od_after["max_mm"], od_after["mean_mm"], "full-vs-back", odf, flush=True)
    front_ok = (ff1m["front_max_mm"] <= 54.5 + 1e-6 and ff1m["front_mean_mm"] <= 14.77 + 1e-6)
    keep = (front_ok and odf["mean_mm"] <= 0.5 and od_after["mean_mm"] < od0["mean_mm"] * 0.5 and
            len(man.decompose()) == 1 and abs(man.genus()) == 30 and cand.is_watertight and
            cheap["zero_area_triangles"] == 0 and abs(width - 405.0) < 0.5)
    print("KEEP", keep, "front_ok", front_ok, "elapsed", round(time.time() - T0, 1), flush=True)
    rep = {"step": "D85", "base": rel(D77), "base_sha256": hashlib.sha256(open(D77, "rb").read()).hexdigest(),
           "method": "clean seam split: only back-only vertices (not used by any front face) move; target is the full front outline (union of front and back); hem bottom + side width warp, 85 mm taper, 8 relaxed passes",
           "movable_back_only_verts": int(movable.sum()), "fixed_verts": int((~movable).sum()),
           "front_vs_back_outline_before": {k: od0[k] for k in ("max_mm", "mean_mm", "bottom_max_mm")},
           "front_vs_back_outline_after": {k: od_after[k] for k in ("max_mm", "mean_mm", "bottom_max_mm")},
           "full_front_vs_back_before": odf0, "full_front_vs_back_after": odf,
           "front_half_before": {"max_mm": fh0["max_mm"], "mean_mm": fh0["mean_mm"]}, "front_half_after": {"max_mm": fh1["max_mm"], "mean_mm": fh1["mean_mm"]},
           "back_half_corrected_before": {"max_mm": bh0["max_mm"], "mean_mm": bh0["mean_mm"]}, "back_half_corrected_after": {"max_mm": bh1["max_mm"], "mean_mm": bh1["mean_mm"]},
           "full_before": {k: ff0m[k] for k in ("front_max_mm", "front_mean_mm", "back_corrected_max_mm", "back_corrected_mean_mm")},
           "full_after": {k: ff1m[k] for k in ("front_max_mm", "front_mean_mm", "back_corrected_max_mm", "back_corrected_mean_mm")},
           "top_view": {"top_xor_mm2": top_xor, "change_bbox": bbox, "width_mm": round(width, 3), "neck_depth_mm": neck, "mirror_error_8pxmm": me},
           "cheap": cheap, "kept": bool(keep), "elapsed_s": round(time.time() - T0, 2)}
    if not keep:
        rep["reason"] = "candidate did not pass keep rule"
        json.dump(rep, open(os.path.join(FAST, "job-d85-report.json"), "w"), indent=2)
        CLK.write("script_stop %.2f %s\n" % (time.time() - T0, time.strftime("%H:%M:%S", time.gmtime()))); CLK.flush(); return
    stl = os.path.join(OUT, "vest-moulded-d84.stl"); cand.export(stl)
    saved = trimesh.load(stl, force="mesh", process=True); sha = hashlib.sha256(open(stl, "rb").read()).hexdigest()
    pics = J.make_pictures(saved, "D85", FAST, "D85-FINAL")
    p1, p2, bm_full = J83.back_pictures(saved, "D85-FINAL", None)
    od_after = J83.outline_diff(np.asarray(saved.vertices, float), np.asarray(saved.faces, int))
    p3 = J83.front_back_picture(np.asarray(saved.vertices, float), np.asarray(saved.faces, int), ff1m, od_after, "D85-FINAL")
    p3b = J83.front_back_picture(v0, f, ff0m, od0, "D85-BEFORE")
    p5 = J83.top_picture(base, saved, m0, m1, frt, "D85-FINAL", top_xor)
    # loops/beads: transform points with y>0 using same warp
    mb_last = back_mask(np.asarray(saved.vertices, float), np.asarray(saved.faces, int)[np.asarray(saved.vertices, float)[np.asarray(saved.faces, int)][:, :, 1].mean(1) > 0])
    _, zbb, _, wzb = J83.profiles(mb_last)
    def tr(Q):
        Q = np.asarray(Q, float); P = Q.copy(); mov = P[:, 1] > 0.0
        P2 = warp_m(P, mov, ug, zbb, zg, wzb, zbf, wzf)
        return P2
    lj = json.load(open(LOOPS77))
    for lp in lj["loops"]: lp["vertices_xyz"] = tr(lp["vertices_xyz"]).tolist()
    lj["step"] = "D85"; lj["d85_stl"] = rel(stl); lj["d85_stl_sha256"] = sha
    json.dump(lj, open(os.path.join(OUT, "loops-d85.json"), "w"), indent=2)
    pts = np.vstack([np.asarray(lp["vertices_xyz"], float) for lp in lj["loops"]])
    _, d, _ = trimesh.proximity.closest_point(saved, pts); loop_gap = float(d.max())
    br = json.load(open(BEADS77))
    for bd in br["beads"]:
        for key in ("base_ring_loop_vertices", "top_ring_vertices", "top_ring_inner_vertices"):
            if key in bd: bd[key] = tr(bd[key]).tolist()
    br["step"] = "D85"; br["d85_stl"] = rel(stl); br["d85_stl_sha256"] = sha
    json.dump(br, open(os.path.join(OUT, "beads-d85-report.json"), "w"), indent=2)
    topology = {"components": len(E.to_man(saved).decompose()), "genus": int(E.to_man(saved).genus()),
                "watertight": bool(saved.is_watertight), "zero_area_triangles": cheap["zero_area_triangles"],
                "loop_gap_mm": round(loop_gap, 4)}
    rep.update({"stl": rel(stl), "stl_sha256": sha, "topology": topology,
                "pictures": {k: rel(v) for k, v in pics.items()},
                "back_pictures": {"back_vs_reference": rel(p1), "back_difference": rel(p2)},
                "outline_picture": rel(p3), "outline_picture_before": rel(p3b), "top_change_picture": rel(p5)})
    json.dump(rep, open(os.path.join(FAST, "job-d85-report.json"), "w"), indent=2)
    print(json.dumps({k: rep[k] for k in ("stl_sha256", "front_vs_back_outline_after", "full_front_vs_back_after", "full_after", "topology", "elapsed_s")}, indent=2), flush=True)
    CLK.write("script_stop %.2f %s\n" % (time.time() - T0, time.strftime("%H:%M:%S", time.gmtime()))); CLK.flush()


if __name__ == "__main__":
    main()
