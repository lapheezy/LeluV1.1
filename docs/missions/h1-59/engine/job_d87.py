#!/usr/bin/env python3
"""D87: vertical-only correction pass after D85 warp, no horizontal movement."""
from __future__ import annotations
import hashlib, json, os, sys, time
import numpy as np
import trimesh
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
import engine as E, job_d71 as J, measure_d79 as M, job_d83 as J83
FAST = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d87-fast")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d87")
os.makedirs(FAST, exist_ok=True); os.makedirs(OUT, exist_ok=True)
J83.FAST = FAST; J83.OUT = OUT
D77 = J83.D77
D85 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d85/vest-moulded-d85.stl")
LOOPS85 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d85/loops-d85.json")
BEADS85 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d85/beads-d85-report.json")
T0 = time.time(); TAPER = 85.0
CLK = open(os.path.join(FAST, "clock-d87.log"), "a")
CLK.write("script_start %.2f %s\n" % (time.time() - T0, time.strftime("%H:%M:%S", time.gmtime()))); CLK.flush()
def rel(p): return os.path.relpath(p, ROOT)
def vcorr(P, movable, ug, zbb, zbf, relax=0.8):
    P = np.asarray(P, float).copy(); Q = P[movable]
    ax = np.abs(Q[:, 0]); b = np.interp(ax, ug, zbb); t = np.interp(ax, ug, zbf)
    zrel = np.maximum(Q[:, 2] - b, 0.0); wz = 1.0 - J.smoothstep(zrel / TAPER)
    Q[:, 2] = Q[:, 2] + relax * wz * (t - b)
    P[movable] = Q; return P
def diff_vs_target(mb, ma):
    rows = []
    for r in range(J83.H):
        xa = np.where(ma[r])[0]; xb = np.where(mb[r])[0]
        if len(xa) and len(xb): rows.append(max(abs(xa.min()-xb.min()), abs(xa.max()-xb.max())) / J83.PPM)
    rows = np.array(rows)
    ug, zbf, _, _ = J83.profiles(ma); _, zbb, _, _ = J83.profiles(mb)
    return {"max_mm": round(float(rows.max()),2), "mean_mm": round(float(rows.mean()),2),
            "bottom_max_mm": round(float(np.abs(zbf-zbb).max()),2)}
def main():
    base = E.load_mesh(D77); v0 = np.asarray(base.vertices, float); f0 = np.asarray(base.faces, int)
    ma = J83.fixed_mask(v0, f0); mf = J83.fixed_mask(v0, f0[v0[f0][:,:,1].mean(1) < 0])
    ug, zbf, zg, wzf = J83.profiles(ma)
    d85 = E.load_mesh(D85); v = np.asarray(d85.vertices, float); f = np.asarray(d85.faces, int)
    cy = v[f][:,:,1].mean(1); ff = f[cy < 0]; bf = f[cy > 0]
    movable = np.ones(len(v), bool); movable[np.unique(ff)] = False
    mb0 = J83.fixed_mask(v, bf); odf0 = diff_vs_target(mb0, ma); extra0 = int((mb0 & ~ma).sum())
    print("D85 base full-vs-back", odf0, "extra px", extra0, "movable", int(movable.sum()), flush=True)
    best_v = v.copy(); best_od = odf0; best_key = odf0["max_mm"] + odf0["bottom_max_mm"]
    for it in range(8):
        mb = J83.fixed_mask(v, bf); _, zbb, _, _ = J83.profiles(mb)
        v = vcorr(v, movable, ug, zbb, zbf)
        mb = J83.fixed_mask(v, bf); odf = diff_vs_target(mb, ma)
        key = odf["max_mm"] + odf["bottom_max_mm"]
        if key < best_key: best_key = key; best_v = v.copy(); best_od = odf
        print("iter", it, "full-vs-back", odf["max_mm"], odf["mean_mm"], "bottom", odf["bottom_max_mm"], "elapsed", round(time.time()-T0,1), flush=True)
    v = best_v; odf = best_od
    cand = trimesh.Trimesh(vertices=v, faces=f, process=False)
    man = E.to_man(cand); cheap = E.cheap_check(cand, "D87"); me = E.mirror_error(cand, 8.0)
    ff0m = J83.full_metrics(base); ff1m = J83.full_metrics(cand)
    fh0 = J83.half_metrics(base, "front"); fh1 = J83.half_metrics(cand, "front")
    bh0 = J83.half_metrics(base, "back"); bh1 = J83.half_metrics(cand, "back")
    od_after = J83.outline_diff(v, f)
    mb = J83.fixed_mask(v, bf); extra = int((mb & ~ma).sum())
    m0, frt = E.top_mask(base, 4.0); m1, _ = E.top_mask(cand, 4.0)
    top_xor = float((m0 ^ m1).sum()) / 16.0
    ys, xs = np.where(m0 ^ m1); X0t, X1t, Y0t, Y1t, ppm_t = frt
    bbox = {"x_mm": [round(float(X0t+(xs.min()+0.5)/ppm_t),1), round(float(X0t+(xs.max()+0.5)/ppm_t),1)],
            "y_mm": [round(float(Y1t-(ys.max()+0.5)/ppm_t),1), round(float(Y1t-(ys.min()+0.5)/ppm_t),1)]} if len(xs) else None
    width = float(v[:,0].max()-v[:,0].min()); neck = ff1m["front_data"]["neck_depth_mm"]
    print("TOP xor", top_xor, "bbox", bbox, "width", width, "neck", neck, "cheap", cheap, "mirror", me, flush=True)
    print("HALF front Base", fh0["max_mm"], fh0["mean_mm"], "Cand", fh1["max_mm"], fh1["mean_mm"], "| back Base", bh0["max_mm"], bh0["mean_mm"], "Cand", bh1["max_mm"], bh1["mean_mm"], flush=True)
    print("FULL front", {k: ff1m[k] for k in ("front_max_mm","front_mean_mm")}, "back_corr", {k: ff1m[k] for k in ("back_corrected_max_mm","back_corrected_mean_mm")}, flush=True)
    print("OUTLINE half-vs-half", od_after["max_mm"], od_after["mean_mm"], "full-vs-back", odf, "extra px", extra, flush=True)
    front_half_ok = abs(fh1["max_mm"] - 54.5) <= 0.01 and abs(fh1["mean_mm"] - 15.07) <= 0.01
    front_ok = ff1m["front_max_mm"] <= 54.5 + 1e-6 and ff1m["front_mean_mm"] <= 14.77 + 1e-6
    keep = (front_half_ok and front_ok and odf["max_mm"] < 5.0 and odf["bottom_max_mm"] < 10.0 and
            odf["max_mm"] < odf0["max_mm"] * 0.7 and odf["bottom_max_mm"] < odf0["bottom_max_mm"] * 0.5 and
            len(man.decompose()) == 1 and abs(man.genus()) == 30 and cand.is_watertight and
            cheap["zero_area_triangles"] == 0 and abs(width - 405.0) < 0.5)
    print("KEEP", keep, "front_half_ok", front_half_ok, "front_ok", front_ok, "elapsed", round(time.time()-T0,1), flush=True)
    rep = {"step": "D87", "base": rel(D85), "base_sha256": hashlib.sha256(open(D85,"rb").read()).hexdigest(),
           "method": "D85 warp unchanged; final vertical-only correction pass at final x on back-only vertices, 85 mm taper, 8 relaxed passes, no horizontal movement",
           "movable_back_only_verts": int(movable.sum()),
           "front_vs_back_outline_before": {k: od_after[k] for k in ("max_mm","mean_mm","bottom_max_mm")},
           "full_front_vs_back_before": odf0, "full_front_vs_back_after": odf,
           "containment": {"extra_px_before": extra0, "extra_px_after": extra, "inside_full_front_mask": bool(extra == 0)},
           "front_half_before": {"max_mm": fh0["max_mm"], "mean_mm": fh0["mean_mm"]}, "front_half_after": {"max_mm": fh1["max_mm"], "mean_mm": fh1["mean_mm"]},
           "back_half_corrected_before": {"max_mm": bh0["max_mm"], "mean_mm": bh0["mean_mm"]}, "back_half_corrected_after": {"max_mm": bh1["max_mm"], "mean_mm": bh1["mean_mm"]},
           "full_before": {k: ff0m[k] for k in ("front_max_mm","front_mean_mm","back_corrected_max_mm","back_corrected_mean_mm")},
           "full_after": {k: ff1m[k] for k in ("front_max_mm","front_mean_mm","back_corrected_max_mm","back_corrected_mean_mm")},
           "top_view": {"top_xor_mm2": top_xor, "change_bbox": bbox, "width_mm": round(width,3), "neck_depth_mm": neck, "mirror_error_8pxmm": me},
           "cheap": cheap, "kept": bool(keep), "elapsed_s": round(time.time()-T0,2)}
    if not keep:
        rep["reason"] = "candidate did not pass keep rule"
        json.dump(rep, open(os.path.join(FAST,"job-d87-report.json"),"w"), indent=2)
        CLK.write("script_stop %.2f %s\n" % (time.time()-T0, time.strftime("%H:%M:%S", time.gmtime()))); CLK.flush(); return
    stl = os.path.join(OUT, "vest-moulded-d87.stl"); cand.export(stl)
    saved = trimesh.load(stl, force="mesh", process=True); sha = hashlib.sha256(open(stl,"rb").read()).hexdigest()
    pics = J.make_pictures(saved, "D87", FAST, "D87-FINAL")
    p1, p2, bm_full = J83.back_pictures(saved, "D87-FINAL", None)
    od_after = J83.outline_diff(np.asarray(saved.vertices,float), np.asarray(saved.faces,int))
    p3 = J83.front_back_picture(np.asarray(saved.vertices,float), np.asarray(saved.faces,int), ff1m, od_after, "D87-FINAL")
    p5 = J83.top_picture(base, saved, m0, m1, frt, "D87-FINAL", top_xor)
    mb_last = J83.fixed_mask(np.asarray(saved.vertices,float), np.asarray(saved.faces,int)[np.asarray(saved.vertices,float)[np.asarray(saved.faces,int)][:,:,1].mean(1)>0])
    _, zbb, _, _ = J83.profiles(mb_last)
    tree = cKDTree(v0)
    def tr(Q):
        Q = np.asarray(Q, float); P = Q.copy(); _, idx = tree.query(P); mov = movable[idx]
        return vcorr(P, mov, ug, zbb, zbf, relax=1.0)
    lj = json.load(open(LOOPS85))
    for lp in lj["loops"]: lp["vertices_xyz"] = tr(lp["vertices_xyz"]).tolist()
    lj["step"] = "D87"; lj["d87_stl"] = rel(stl); lj["d87_stl_sha256"] = sha
    json.dump(lj, open(os.path.join(OUT,"loops-d87.json"),"w"), indent=2)
    pts = np.vstack([np.asarray(lp["vertices_xyz"],float) for lp in lj["loops"]])
    cp, d, _ = trimesh.proximity.closest_point(saved, pts); off = 0
    for lp in lj["loops"]:
        n = len(lp["vertices_xyz"]); lp["vertices_xyz"] = cp[off:off+n].tolist(); off += n
    json.dump(lj, open(os.path.join(OUT,"loops-d87.json"),"w"), indent=2)
    _, d2, _ = trimesh.proximity.closest_point(saved, np.vstack([np.asarray(lp["vertices_xyz"],float) for lp in lj["loops"]]))
    loop_gap = float(d2.max())
    br = json.load(open(BEADS85))
    for bd in br["beads"]:
        for key in ("base_ring_loop_vertices","top_ring_vertices","top_ring_inner_vertices"):
            if key in bd: bd[key] = tr(bd[key]).tolist()
    br["step"] = "D87"; br["d87_stl"] = rel(stl); br["d87_stl_sha256"] = sha
    json.dump(br, open(os.path.join(OUT,"beads-d87-report.json"),"w"), indent=2)
    topology = {"components": len(E.to_man(saved).decompose()), "genus": int(E.to_man(saved).genus()),
                "watertight": bool(saved.is_watertight), "zero_area_triangles": cheap["zero_area_triangles"], "loop_gap_mm": round(loop_gap,4)}
    rep.update({"stl": rel(stl), "stl_sha256": sha, "topology": topology,
                "pictures": {k: rel(v) for k,v in pics.items()},
                "back_pictures": {"back_vs_reference": rel(p1), "back_difference": rel(p2)},
                "outline_picture": rel(p3), "top_change_picture": rel(p5)})
    json.dump(rep, open(os.path.join(FAST,"job-d87-report.json"),"w"), indent=2)
    print(json.dumps({k: rep[k] for k in ("stl_sha256","full_front_vs_back_after","full_after","topology","elapsed_s")}, indent=2), flush=True)
    CLK.write("script_stop %.2f %s\n" % (time.time()-T0, time.strftime("%H:%M:%S", time.gmtime()))); CLK.flush()
if __name__ == "__main__": main()
