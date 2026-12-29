#!/usr/bin/env python3
"""D89: vertex-level outer-contour map at each vertex's own z + outside-outer-contour clamp on D85."""
from __future__ import annotations
import hashlib, json, os, sys, time
import cv2
import numpy as np
import trimesh
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
import engine as E, job_d71 as J, measure_d79 as M, job_d83 as J83
FAST = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d90-fast")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d90")
os.makedirs(FAST, exist_ok=True); os.makedirs(OUT, exist_ok=True)
J83.FAST = FAST; J83.OUT = OUT
D77 = J83.D77
D85 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d85/vest-moulded-d85.stl")
LOOPS85 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d85/loops-d85.json")
BEADS85 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d85/beads-d85-report.json")
T0 = time.time(); TAPER = 85.0
CLK = open(os.path.join(FAST, "clock-d90.log"), "a")
CLK.write("script_start %.2f %s\n" % (time.time()-T0, time.strftime("%H:%M:%S", time.gmtime()))); CLK.flush()
def rel(p): return os.path.relpath(p, ROOT)
def outer_filled(mask):
    cs, _ = cv2.findContours(mask.astype(np.uint8)*255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    f = np.zeros(mask.shape, np.uint8); cv2.drawContours(f, cs, -1, 255, -1)
    return f > 0
def row_extents(mask):
    zg = np.arange(0.0, 571.1, 0.5); xl = np.full(len(zg), np.nan); xr = np.full(len(zg), np.nan)
    for i, z in enumerate(zg):
        r = int(round((J83.Z1 - z) * J83.PPM))
        if 0 <= r < J83.H:
            xs = np.where(mask[r])[0]
            if len(xs):
                xl[i] = J83.X0 + xs.min() / J83.PPM; xr[i] = J83.X0 + xs.max() / J83.PPM
    ok = ~np.isnan(xl)
    if (~ok).any():
        idx = np.arange(len(zg)); xl = np.interp(idx, idx[ok], xl[ok]); xr = np.interp(idx, idx[ok], xr[ok])
    return zg, xl, xr
def diff_vs_target(mb, ma):
    rows = []
    for r in range(J83.H):
        xa = np.where(ma[r])[0]; xb = np.where(mb[r])[0]
        if len(xa) and len(xb): rows.append(max(abs(xa.min()-xb.min()), abs(xa.max()-xb.max())) / J83.PPM)
    rows = np.array(rows)
    ug, zbf, _, _ = J83.profiles(ma); _, zbb, _, _ = J83.profiles(mb)
    return {"max_mm": round(float(rows.max()),2), "mean_mm": round(float(rows.mean()),2),
            "bottom_max_mm": round(float(np.abs(zbf-zbb).max()),2)}
def vertex_map(P, movable, ug, zbb, zbf, zg, xlb, xrb, xlf, xrf, edge_mask=None, edge_band=8.0):
    P = np.asarray(P, float).copy(); Q = P[movable]
    x0 = Q[:,0].copy(); z0 = Q[:,2].copy(); ax0 = np.abs(x0)
    bl = np.interp(z0, zg, xlb); br = np.interp(z0, zg, xrb)
    fl = np.interp(z0, zg, xlf); fr = np.interp(z0, zg, xrf)
    t = np.clip((x0 - bl) / np.maximum(br - bl, 1e-6), 0.0, 1.0)
    x1 = fl + t * (fr - fl)
    if edge_mask is not None:
        # snap outer-edge vertices to front outer contour at their own z
        x1[edge_mask] = np.where(x0[edge_mask] >= 0, fr[edge_mask], fl[edge_mask])
    ax1 = np.abs(x1)
    b = np.interp(ax0, ug, zbb); tt = np.interp(ax1, ug, zbf)
    h = np.maximum(z0 - b, 0.0); wz = 1.0 - J.smoothstep(h / TAPER)
    z1 = z0 + wz * (tt - b)
    Q[:,0] = x1; Q[:,2] = z1; P[movable] = Q
    return P
def clamp_outside(P, movable, filled, margin=1.75):
    P = np.asarray(P, float).copy()
    ys, xs = np.where(filled); tree = cKDTree(np.column_stack([xs, ys]))
    for it in range(5):
        Q = P[movable]
        px = np.clip(np.round((Q[:,0]-J83.X0)*J83.PPM).astype(int), 0, J83.W-1)
        py = np.clip(np.round((J83.Z1-Q[:,2])*J83.PPM).astype(int), 0, J83.H-1)
        out = ~filled[py, px]
        if not out.any(): break
        _, idx = tree.query(np.column_stack([px[out], py[out]]))
        ix = xs[idx]; iy = ys[idx]
        nx = J83.X0 + (ix + 0.5) / J83.PPM; nz = J83.Z1 - (iy + 0.5) / J83.PPM
        vx = -nx; vz = 285.0 - nz; ln = np.hypot(vx, vz); ln[ln == 0] = 1.0
        Q[out,0] = nx + margin * vx / ln; Q[out,2] = nz + margin * vz / ln
        P[movable] = Q
    return P
def main():
    base = E.load_mesh(D77); v0 = np.asarray(base.vertices,float); f0 = np.asarray(base.faces,int)
    ma = J83.fixed_mask(v0, f0); filled = outer_filled(ma)
    ug, zbf, zg, wzf = J83.profiles(ma)
    zg2, xlf, xrf = row_extents(ma)
    d85 = E.load_mesh(D85); v = np.asarray(d85.vertices,float); f = np.asarray(d85.faces,int)
    cy = v[f][:,:,1].mean(1); ff = f[cy < 0]; bf = f[cy > 0]
    movable = np.ones(len(v), bool); movable[np.unique(ff)] = False
    mb0 = J83.fixed_mask(v, bf); odf0 = diff_vs_target(mb0, ma)
    extra0 = int((mb0 & ~filled).sum()); holes0 = int((mb0 & filled & ~ma).sum())
    _, zbb0, _, _ = J83.profiles(mb0); _, xlb, xrb = row_extents(mb0)
    # back outer contour points in mm for edge detection
    cs, _ = cv2.findContours(mb0.astype(np.uint8)*255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cpts = np.vstack([c[:,0,:] for c in cs]).astype(float)
    cpts_mm = np.column_stack([J83.X0 + cpts[:,0]/J83.PPM, J83.Z1 - cpts[:,1]/J83.PPM])
    ctree = cKDTree(cpts_mm)
    d_edge, _ = ctree.query(v[movable][:, [0,2]])
    edge_mask = d_edge < 8.0
    print("D85 base full-vs-back", odf0, "outside outer px", extra0, "inside holes px", holes0, "edge verts", int(edge_mask.sum()), flush=True)
    vw = vertex_map(v, movable, ug, zbb0, zbf, zg2, xlb, xrb, xlf, xrf, edge_mask=edge_mask)
    mbw = J83.fixed_mask(vw, bf); odfw = diff_vs_target(mbw, ma)
    extraw = int((mbw & ~filled).sum()); holesw = int((mbw & filled & ~ma).sum())
    print("vertex map full-vs-back", odfw, "outside outer px", extraw, "inside holes px", holesw, flush=True)
    vc = clamp_outside(vw, movable, filled)
    mbc = J83.fixed_mask(vc, bf); odfc = diff_vs_target(mbc, ma)
    extrac = int((mbc & ~filled).sum()); holesc = int((mbc & filled & ~ma).sum())
    print("after outside clamp full-vs-back", odfc, "outside outer px", extrac, "inside holes px", holesc, flush=True)
    v = vc if (extrac < extraw and odfc["max_mm"] <= odfw["max_mm"] + 1.0) else vw
    odf = odfc if v is vc else odfw; extra = extrac if v is vc else extraw; holes = holesc if v is vc else holesw
    cand = trimesh.Trimesh(vertices=v, faces=f, process=False)
    man = E.to_man(cand); cheap = E.cheap_check(cand, "D90"); me = E.mirror_error(cand, 8.0)
    ff0m = J83.full_metrics(base); ff1m = J83.full_metrics(cand)
    fh0 = J83.half_metrics(base, "front"); fh1 = J83.half_metrics(cand, "front")
    bh0 = J83.half_metrics(base, "back"); bh1 = J83.half_metrics(cand, "back")
    od_after = J83.outline_diff(v, f)
    mb = J83.fixed_mask(v, bf); extra = int((mb & ~filled).sum()); holes = int((mb & filled & ~ma).sum())
    m0, frt = E.top_mask(base, 4.0); m1, _ = E.top_mask(cand, 4.0)
    top_xor = float((m0 ^ m1).sum()) / 16.0
    ys, xs = np.where(m0 ^ m1); X0t, X1t, Y0t, Y1t, ppm_t = frt
    bbox = {"x_mm": [round(float(X0t+(xs.min()+0.5)/ppm_t),1), round(float(X0t+(xs.max()+0.5)/ppm_t),1)],
            "y_mm": [round(float(Y1t-(ys.max()+0.5)/ppm_t),1), round(float(Y1t-(ys.min()+0.5)/ppm_t),1)]} if len(xs) else None
    width = float(v[:,0].max()-v[:,0].min()); neck = ff1m["front_data"]["neck_depth_mm"]
    print("TOP xor", top_xor, "bbox", bbox, "width", width, "neck", neck, "cheap", cheap, "mirror", me, flush=True)
    print("HALF front Base", fh0["max_mm"], fh0["mean_mm"], "Cand", fh1["max_mm"], fh1["mean_mm"], "| back Base", bh0["max_mm"], bh0["mean_mm"], "Cand", bh1["max_mm"], bh1["mean_mm"], flush=True)
    print("FULL front", {k: ff1m[k] for k in ("front_max_mm","front_mean_mm")}, "back_corr", {k: ff1m[k] for k in ("back_corrected_max_mm","back_corrected_mean_mm")}, flush=True)
    print("OUTLINE half-vs-half", od_after["max_mm"], od_after["mean_mm"], "full-vs-back", odf, "outside outer px", extra, "inside holes px", holes, flush=True)
    front_half_ok = abs(fh1["max_mm"] - 54.5) <= 0.01 and abs(fh1["mean_mm"] - 15.07) <= 0.01
    front_ok = ff1m["front_max_mm"] <= 54.5 + 1e-6 and ff1m["front_mean_mm"] <= 14.77 + 1e-6
    keep = (front_half_ok and front_ok and odf["max_mm"] < 5.0 and odf["bottom_max_mm"] < 10.0 and extra < 100 and
            odf["max_mm"] < odf0["max_mm"] * 0.7 and odf["bottom_max_mm"] < odf0["bottom_max_mm"] * 0.5 and
            len(man.decompose()) == 1 and abs(man.genus()) == 30 and cand.is_watertight and
            cheap["zero_area_triangles"] == 0 and abs(width - 405.0) < 0.5)
    print("KEEP", keep, "front_half_ok", front_half_ok, "front_ok", front_ok, "elapsed", round(time.time()-T0,1), flush=True)
    rep = {"step": "D90", "base": rel(D85), "base_sha256": hashlib.sha256(open(D85,"rb").read()).hexdigest(),
           "method": "vertex-level outer-contour map at each vertex's own z (row extents left/right) + hem bottom profile at final x, 85 mm taper; outside-outer-contour clamp only",
           "movable_back_only_verts": int(movable.sum()),
           "full_front_vs_back_before": odf0, "vertex_map": odfw, "after_clamp": odfc, "full_front_vs_back_after": odf,
           "containment": {"outside_outer_px_before": extra0, "outside_outer_px_after": extra, "inside_holes_px_after": holes, "inside_outer_contour": bool(extra < 100)},
           "front_half_before": {"max_mm": fh0["max_mm"], "mean_mm": fh0["mean_mm"]}, "front_half_after": {"max_mm": fh1["max_mm"], "mean_mm": fh1["mean_mm"]},
           "back_half_corrected_before": {"max_mm": bh0["max_mm"], "mean_mm": bh0["mean_mm"]}, "back_half_corrected_after": {"max_mm": bh1["max_mm"], "mean_mm": bh1["mean_mm"]},
           "full_before": {k: ff0m[k] for k in ("front_max_mm","front_mean_mm","back_corrected_max_mm","back_corrected_mean_mm")},
           "full_after": {k: ff1m[k] for k in ("front_max_mm","front_mean_mm","back_corrected_max_mm","back_corrected_mean_mm")},
           "top_view": {"top_xor_mm2": top_xor, "change_bbox": bbox, "width_mm": round(width,3), "neck_depth_mm": neck, "mirror_error_8pxmm": me},
           "cheap": cheap, "kept": bool(keep), "elapsed_s": round(time.time()-T0,2)}
    if not keep:
        rep["reason"] = "candidate did not pass keep rule"
        json.dump(rep, open(os.path.join(FAST,"job-d90-report.json"),"w"), indent=2)
        CLK.write("script_stop %.2f %s\n" % (time.time()-T0, time.strftime("%H:%M:%S", time.gmtime()))); CLK.flush(); return
    stl = os.path.join(OUT, "vest-moulded-d90.stl"); cand.export(stl)
    saved = trimesh.load(stl, force="mesh", process=True); sha = hashlib.sha256(open(stl,"rb").read()).hexdigest()
    pics = J.make_pictures(saved, "D90", FAST, "D90-FINAL")
    p1, p2, bm_full = J83.back_pictures(saved, "D90-FINAL", None)
    od_after = J83.outline_diff(np.asarray(saved.vertices,float), np.asarray(saved.faces,int))
    p3 = J83.front_back_picture(np.asarray(saved.vertices,float), np.asarray(saved.faces,int), ff1m, od_after, "D90-FINAL")
    p5 = J83.top_picture(base, saved, m0, m1, frt, "D90-FINAL", top_xor)
    mb_last = J83.fixed_mask(np.asarray(saved.vertices,float), np.asarray(saved.faces,int)[np.asarray(saved.vertices,float)[np.asarray(saved.faces,int)][:,:,1].mean(1)>0])
    _, zbb, _, _ = J83.profiles(mb_last); _, xlb2, xrb2 = row_extents(mb_last)
    tree = cKDTree(v0)
    def tr(Q):
        Q = np.asarray(Q, float); P = Q.copy(); _, idx = tree.query(P); mov = movable[idx]
        em = edge_mask[np.clip(idx - np.argmax(movable), 0, len(edge_mask)-1)] if False else None
        P = vertex_map(P, mov, ug, zbb, zbf, zg2, xlb2, xrb2, xlf, xrf)
        return clamp_outside(P, mov, filled)
    lj = json.load(open(LOOPS85))
    for lp in lj["loops"]: lp["vertices_xyz"] = tr(lp["vertices_xyz"]).tolist()
    lj["step"] = "D90"; lj["d90_stl"] = rel(stl); lj["d90_stl_sha256"] = sha
    json.dump(lj, open(os.path.join(OUT,"loops-d90.json"),"w"), indent=2)
    pts = np.vstack([np.asarray(lp["vertices_xyz"],float) for lp in lj["loops"]])
    cp, d, _ = trimesh.proximity.closest_point(saved, pts); off = 0
    for lp in lj["loops"]:
        n = len(lp["vertices_xyz"]); lp["vertices_xyz"] = cp[off:off+n].tolist(); off += n
    json.dump(lj, open(os.path.join(OUT,"loops-d90.json"),"w"), indent=2)
    _, d2, _ = trimesh.proximity.closest_point(saved, np.vstack([np.asarray(lp["vertices_xyz"],float) for lp in lj["loops"]]))
    loop_gap = float(d2.max())
    br = json.load(open(BEADS85))
    for bd in br["beads"]:
        for key in ("base_ring_loop_vertices","top_ring_vertices","top_ring_inner_vertices"):
            if key in bd: bd[key] = tr(bd[key]).tolist()
    br["step"] = "D90"; br["d90_stl"] = rel(stl); br["d90_stl_sha256"] = sha
    json.dump(br, open(os.path.join(OUT,"beads-d90-report.json"),"w"), indent=2)
    topology = {"components": len(E.to_man(saved).decompose()), "genus": int(E.to_man(saved).genus()),
                "watertight": bool(saved.is_watertight), "zero_area_triangles": cheap["zero_area_triangles"], "loop_gap_mm": round(loop_gap,4)}
    rep.update({"stl": rel(stl), "stl_sha256": sha, "topology": topology,
                "pictures": {k: rel(v) for k,v in pics.items()},
                "back_pictures": {"back_vs_reference": rel(p1), "back_difference": rel(p2)},
                "outline_picture": rel(p3), "top_change_picture": rel(p5)})
    json.dump(rep, open(os.path.join(FAST,"job-d90-report.json"),"w"), indent=2)
    print(json.dumps({k: rep[k] for k in ("stl_sha256","full_front_vs_back_after","full_after","topology","elapsed_s")}, indent=2), flush=True)
    CLK.write("script_stop %.2f %s\n" % (time.time()-T0, time.strftime("%H:%M:%S", time.gmtime()))); CLK.flush()
if __name__ == "__main__": main()
