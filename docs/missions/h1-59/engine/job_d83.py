#!/usr/bin/env python3
"""D83: match back-half outer outline to front-half outer outline (front wins at sides)."""
from __future__ import annotations
import hashlib, json, os, sys, time
import cv2
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
import engine as E, job_d71 as J, measure_d79 as M

FAST = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d83-fast")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d83")
D77 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d77/vest-moulded-d77.stl")
LOOPS77 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d77/loops-d77.json")
BEADS77 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d77/beads-d77-report.json")
MASK_BACK = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d79-fast/D79-back-corrected-mask.png")
os.makedirs(FAST, exist_ok=True); os.makedirs(OUT, exist_ok=True)
T0 = time.time(); PPM = 2.0
X0, X1, Z0, Z1 = -210.0, 210.0, -15.0, 585.0
W = int(round((X1 - X0) * PPM)) + 1; H = int(round((Z1 - Z0) * PPM)) + 1
Y_RAMP = 3.0; TAPER = 85.0
CLK = open(os.path.join(FAST, "clock-d83.log"), "a")
CLK.write("script_start %.2f %s\n" % (time.time() - T0, time.strftime("%H:%M:%S", time.gmtime()))); CLK.flush()


def rel(p): return os.path.relpath(p, ROOT)


def fixed_mask(v, f):
    p = np.asarray(v, float)[np.asarray(f, int)][:, :, [0, 2]]
    px = (p[:, :, 0] - X0) * PPM; py = (Z1 - p[:, :, 1]) * PPM
    mask = np.zeros((H, W), np.uint8)
    for i in range(0, len(px), 4000):
        cv2.fillPoly(mask, [np.stack([px[j], py[j]], 1).astype(np.int32) for j in range(i, min(i + 4000, len(px)))], 255)
    return mask > 0


def profiles(mask):
    """bottom z(u) and half-width w(z) in mm, averaged left/right."""
    ug = np.arange(0.0, 205.1, 0.5)
    zb = np.full(len(ug), np.nan)
    for i, u in enumerate(ug):
        cols = [int(round((-u - X0) * PPM)), int(round((u - X0) * PPM))]
        zs = []
        for c in cols:
            if 0 <= c < W:
                rows = np.where(mask[:, c])[0]
                if len(rows): zs.append(Z1 - (rows.max() + 0.5) / PPM)
        if zs: zb[i] = float(np.mean(zs))
    ok = ~np.isnan(zb)
    if (~ok).any():
        idx = np.arange(len(zb)); zb = np.interp(idx, idx[ok], zb[ok])
    zg = np.arange(0.0, 571.1, 0.5)
    wz = np.full(len(zg), np.nan)
    for i, z in enumerate(zg):
        r = int(round((Z1 - z) * PPM))
        if 0 <= r < H:
            xs = np.where(mask[r])[0]
            if len(xs): wz[i] = max(abs(X0 + xs.min() / PPM), abs(X0 + xs.max() / PPM))
    ok = ~np.isnan(wz)
    if (~ok).any():
        idx = np.arange(len(wz)); wz = np.interp(idx, idx[ok], wz[ok])
    return ug, zb, zg, wz


def smooth(vals, k=5):
    return np.convolve(np.pad(vals, k // 2, mode="edge"), np.ones(k) / k, mode="valid")


def warp(P, ug, zb_b, zg, wz_b, zb_f, wz_f):
    P = np.asarray(P, float).copy()
    ax = np.abs(P[:, 0]); mn = P[:, 1] < 0
    wy = J.smoothstep(P[:, 1] / Y_RAMP)
    # vertical hem remap: move back bottom to front bottom
    b = np.interp(ax, ug, zb_b); t = np.interp(ax, ug, zb_f)
    zrel = np.maximum(P[:, 2] - b, 0.0)
    wz = 1.0 - J.smoothstep(zrel / TAPER)
    P[:, 2] = P[:, 2] + wy * wz * (t - b)
    # horizontal side remap: scale x so back half-width at z equals front half-width
    wbz = np.interp(P[:, 2], zg, wz_b); wfz = np.interp(P[:, 2], zg, wz_f)
    ratio = np.where(wbz > 1.0, wfz / np.maximum(wbz, 1.0), 1.0)
    # fade horizontal change out near centre and at shared seam
    wx = J.smoothstep(ax / 12.0)
    P[:, 0] = P[:, 0] * (1.0 + wy * wx * (ratio - 1.0))
    return P


def half_face_sel(v, f, side):
    cy = v[f][:, :, 1].mean(1)
    return f[cy < 0] if side == "front" else f[cy > 0]


def outline_diff(v, f):
    ff = half_face_sel(v, f, "front"); bf = half_face_sel(v, f, "back")
    mf = fixed_mask(v, ff); mb = fixed_mask(v, bf)
    rows = []
    for r in range(H):
        xf = np.where(mf[r])[0]; xb = np.where(mb[r])[0]
        if len(xf) and len(xb):
            rows.append(max(abs(xf.min() - xb.min()), abs(xf.max() - xb.max())) / PPM)
    rows = np.array(rows)
    # bottom profile diff
    ug, zbf, _, _ = profiles(mf); _, zbb, _, _ = profiles(mb)
    bot = float(np.abs(zbf - zbb).max())
    return {"max_mm": round(float(rows.max()), 2), "mean_mm": round(float(rows.mean()), 2),
            "bottom_max_mm": round(bot, 2), "mf": mf, "mb": mb}


def half_metrics(mesh, side):
    v = np.asarray(mesh.vertices, float); f = np.asarray(mesh.faces, int)
    hm = trimesh.Trimesh(vertices=v, faces=half_face_sel(v, f, side), process=False)
    if side == "front":
        fm = J.side_metrics(hm, "front")
        return {"max_mm": fm["outline_error_max_mm"], "mean_mm": fm["outline_error_mean_mm"], "data": fm}
    bm, _ = M.back_metrics_corrected(hm)
    return {"max_mm": bm["outline_error_max_mm"], "mean_mm": bm["outline_error_mean_mm"], "data": bm}


def full_metrics(mesh):
    fm = J.side_metrics(mesh, "front"); bm, _ = M.back_metrics_corrected(mesh)
    return {"front_max_mm": fm["outline_error_max_mm"], "front_mean_mm": fm["outline_error_mean_mm"],
            "back_corrected_max_mm": bm["outline_error_max_mm"], "back_corrected_mean_mm": bm["outline_error_mean_mm"],
            "front_data": fm, "back_data": bm}


def back_pictures(mesh, tag, fb):
    bm, _ = M.back_metrics_corrected(mesh)
    img = J.render_shaded(mesh, "back"); rimg = bm["rimg"]; c = bm["contour"]; rmap = bm["rmap"]
    rm = cv2.imread(MASK_BACK, 0); rys, rxs = np.where(rm > 0)
    rx0, rx1, ry0, ry1 = rxs.min(), rxs.max(), rys.min(), rys.max()
    rmap_ref = np.zeros((rimg.shape[0], rimg.shape[1]), np.uint8)
    rmap_ref[int(ry0):int(ry1) + 1, int(rx0):int(rx1) + 1] = cv2.resize(rmap.astype(np.uint8) * 255, (int(rx1 - rx0 + 1), int(ry1 - ry0 + 1)), interpolation=cv2.INTER_NEAREST)
    cs, _ = cv2.findContours(rmap_ref, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    ov = (rimg * 0.45).astype(np.uint8); cv2.drawContours(ov, cs, -1, (245, 245, 245), 2)
    Hh = max(img.shape[0], rimg.shape[0], ov.shape[0])
    def pad(im):
        o = np.full((Hh, im.shape[1], 3), 18, np.uint8); o[:im.shape[0]] = im; return o
    sbs = np.hstack([pad(img), pad(rimg), pad(ov)])
    bar = np.full((76, sbs.shape[1], 3), 24, np.uint8)
    cv2.putText(bar, f"{tag} BACK vs CORRECTED BACK REFERENCE | full back outline max {bm['outline_error_max_mm']:.1f} mm mean {bm['outline_error_mean_mm']:.1f} mm", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (245, 245, 245), 2, cv2.LINE_AA)
    cv2.putText(bar, "left: back | middle: back reference | right: white=corrected gel mask outline | back sides now match front", (14, 54), cv2.FONT_HERSHEY_SIMPLEX, 0.48, (205, 205, 205), 1, cv2.LINE_AA)
    p1 = os.path.join(FAST, f"{tag}-back-vs-reference-corrected.png"); cv2.imwrite(p1, np.vstack([bar, sbs]))
    diff = np.full((rmap.shape[0], rmap.shape[1], 3), 18, np.uint8)
    diff[bm["mask"] & rmap] = (32, 80, 50); diff[bm["mask"] & ~rmap] = (0, 210, 90); diff[rmap & ~bm["mask"]] = (230, 55, 55)
    cv2.polylines(diff, [c.astype(np.int32).reshape(-1, 1, 2)], True, (0, 255, 120), 2)
    cs2, _ = cv2.findContours(rmap.astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    for cc in cs2: cv2.polylines(diff, [cc], True, (255, 255, 255), 2)
    bar2 = np.full((56, diff.shape[1], 3), 24, np.uint8)
    cv2.putText(bar2, f"{tag} BACK OUTLINE DIFFERENCE corrected mask | max {bm['outline_error_max_mm']:.1f} mean {bm['outline_error_mean_mm']:.1f} mm | green=model only red=ref only", (14, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.48, (245, 245, 245), 1, cv2.LINE_AA)
    p2 = os.path.join(FAST, f"{tag}-back-outline-difference-corrected.png"); cv2.imwrite(p2, np.vstack([bar2, diff]))
    return p1, p2, bm


def front_back_picture(v, f, fd, od, tag):
    ff = half_face_sel(v, f, "front"); bf = half_face_sel(v, f, "back")
    mf = od["mf"]; mb = od["mb"]
    base = np.full((H, W, 3), 18, np.uint8)
    base[mf & mb] = (120, 120, 120); base[mf & ~mb] = (0, 200, 80); base[~mf & mb] = (220, 60, 60)
    cf, _ = cv2.findContours(mf.astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cb, _ = cv2.findContours(mb.astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(base, cf, -1, (0, 255, 90), 2)
    cv2.drawContours(base, cb, -1, (255, 80, 200), 2)
    bar = np.full((76, W, 3), 24, np.uint8)
    cv2.putText(bar, f"{tag} FRONT OUTLINE (green) + BACK OUTLINE (pink) on same x-z projection", (10, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.52, (245, 245, 245), 1, cv2.LINE_AA)
    cv2.putText(bar, f"front-vs-back outline diff max {od['max_mm']:.1f} mm mean {od['mean_mm']:.1f} mm bottom max {od['bottom_max_mm']:.1f} mm | front err {fd['front_max_mm']:.1f}/{fd['front_mean_mm']:.1f} back err {fd['back_corrected_max_mm']:.1f}/{fd['back_corrected_mean_mm']:.1f}", (10, 52), cv2.FONT_HERSHEY_SIMPLEX, 0.46, (205, 205, 205), 1, cv2.LINE_AA)
    p = os.path.join(FAST, f"{tag}-back-outline-on-front-outline.png"); cv2.imwrite(p, np.vstack([bar, base]))
    return p


def top_picture(base, cand, m0, m1, frt, tag, xor_mm2):
    X0t, X1t, Y0t, Y1t, ppm = frt
    img = np.full(m0.shape + (3,), 18, np.uint8)
    img[m0 & m1] = (60, 90, 70); img[m0 & ~m1] = (40, 200, 255); img[m1 & ~m0] = (0, 80, 230)
    c0, _ = cv2.findContours(m0.astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c1, _ = cv2.findContours(m1.astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(img, c0, -1, (255, 255, 255), 1); cv2.drawContours(img, c1, -1, (0, 255, 160), 2)
    ys, xs = np.where(m0 ^ m1)
    if len(xs): cv2.rectangle(img, (int(xs.min()) - 3, int(ys.min()) - 3), (int(xs.max()) + 3, int(ys.max()) + 3), (255, 60, 60), 2)
    bar = np.full((56, img.shape[1], 3), 24, np.uint8)
    cv2.putText(bar, f"{tag} TOP VIEW after | top-mask change {xor_mm2:.1f} mm2 | white=D77 top, green=cand top, red box=change area", (10, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.46, (245, 245, 245), 1, cv2.LINE_AA)
    p = os.path.join(FAST, f"{tag}-top-after-change.png"); cv2.imwrite(p, np.vstack([bar, img]))
    return p


def main():
    base = E.load_mesh(D77); v0 = np.asarray(base.vertices, float); f = np.asarray(base.faces, int)
    ff0 = half_face_sel(v0, f, "front"); bf0 = half_face_sel(v0, f, "back")
    mf = fixed_mask(v0, ff0)
    od0 = outline_diff(v0, f)
    print("BASE front-vs-back outline diff", {k: od0[k] for k in ("max_mm", "mean_mm", "bottom_max_mm")}, flush=True)
    ug, zbf, zg, wzf = profiles(mf)
    v = v0.copy(); best_v = v.copy(); best_od = od0; best_key = (od0["max_mm"] + od0["mean_mm"])
    for it in range(6):
        mb = fixed_mask(v, bf0)
        _, zbb, _, wzb = profiles(mb)
        vn = warp(v, ug, zbb, zg, wzb, zbf, wzf)
        v = v + 0.65 * (vn - v)
        od = outline_diff(v, f)
        key = od["max_mm"] + od["mean_mm"]
        if key < best_key: best_key = key; best_v = v.copy(); best_od = od
        print("iter", it, "outline diff", od["max_mm"], od["mean_mm"], "bottom", od["bottom_max_mm"], "elapsed", round(time.time() - T0, 1), flush=True)
    v = best_v; od = best_od
    cand = trimesh.Trimesh(vertices=v, faces=f, process=False)
    man = E.to_man(cand); cheap = E.cheap_check(cand, "D83"); me = E.mirror_error(cand, 8.0)
    ff0m = full_metrics(base); ff1m = full_metrics(cand)
    fh0 = half_metrics(base, "front"); bh0 = half_metrics(base, "back")
    fh1 = half_metrics(cand, "front"); bh1 = half_metrics(cand, "back")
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
    keep = (fh1["max_mm"] <= fh0["max_mm"] + 1e-9 and fh1["mean_mm"] <= fh0["mean_mm"] + 1e-9 and
            ff1m["front_max_mm"] <= 54.5 and ff1m["front_mean_mm"] <= 14.77 + 1e-6 and
            od["mean_mm"] <= od0["mean_mm"] * 0.35 and od["max_mm"] <= od0["max_mm"] * 0.7 and
            len(man.decompose()) == 1 and abs(man.genus()) == 30 and
            cand.is_watertight and cheap["zero_area_triangles"] == 0 and abs(width - 405.0) < 0.5)
    print("KEEP", keep, "elapsed", round(time.time() - T0, 1), flush=True)
    rep = {"step": "D83", "base": rel(D77), "base_sha256": hashlib.sha256(open(D77, "rb").read()).hexdigest(),
           "method": "back half (y>0) x-z warp: hem bottom remapped to front-half hem profile and side half-width remapped per z to front half; shared-side ramp y 0..3 mm; front half y<=0 untouched",
           "front_vs_back_outline_before": {k: od0[k] for k in ("max_mm", "mean_mm", "bottom_max_mm")},
           "front_vs_back_outline_after": {k: od[k] for k in ("max_mm", "mean_mm", "bottom_max_mm")},
           "front_half_before": {"max_mm": fh0["max_mm"], "mean_mm": fh0["mean_mm"]}, "front_half_after": {"max_mm": fh1["max_mm"], "mean_mm": fh1["mean_mm"]},
           "back_half_corrected_before": {"max_mm": bh0["max_mm"], "mean_mm": bh0["mean_mm"]}, "back_half_corrected_after": {"max_mm": bh1["max_mm"], "mean_mm": bh1["mean_mm"]},
           "full_before": {k: ff0m[k] for k in ("front_max_mm", "front_mean_mm", "back_corrected_max_mm", "back_corrected_mean_mm")},
           "full_after": {k: ff1m[k] for k in ("front_max_mm", "front_mean_mm", "back_corrected_max_mm", "back_corrected_mean_mm")},
           "top_view": {"top_xor_mm2": top_xor, "change_bbox": bbox, "width_mm": round(width, 3), "neck_depth_mm": neck, "mirror_error_8pxmm": me},
           "cheap": cheap, "kept": bool(keep), "elapsed_s": round(time.time() - T0, 2)}
    if not keep:
        rep["reason"] = "candidate did not pass keep rule"
        json.dump(rep, open(os.path.join(FAST, "job-d83-report.json"), "w"), indent=2)
        CLK.write("script_stop %.2f %s\n" % (time.time() - T0, time.strftime("%H:%M:%S", time.gmtime()))); CLK.flush(); return
    stl = os.path.join(OUT, "vest-moulded-d83.stl"); cand.export(stl)
    saved = trimesh.load(stl, force="mesh", process=True); sha = hashlib.sha256(open(stl, "rb").read()).hexdigest()
    # pictures
    pics = J.make_pictures(saved, "D83", FAST, "D83-FINAL")
    p1, p2, bm_full = back_pictures(saved, "D83-FINAL", None)
    p3 = front_back_picture(v0, f, None, od0, "D83-BEFORE")
    od_after = outline_diff(np.asarray(saved.vertices, float), np.asarray(saved.faces, int))
    p4 = front_back_picture(np.asarray(saved.vertices, float), np.asarray(saved.faces, int), ff1m, od_after, "D83-FINAL")
    p5 = top_picture(base, saved, m0, m1, frt, "D83-FINAL", top_xor)
    # loops/beads transformed with same warp
    ug, zbf, zg, wzf = profiles(mf)
    mb_last = fixed_mask(np.asarray(saved.vertices, float), np.asarray(saved.faces, int)[np.asarray(saved.vertices, float)[np.asarray(saved.faces, int)][:, :, 1].mean(1) > 0])
    _, zbb, _, wzb = profiles(mb_last)
    def tr(Q):
        return warp(np.asarray(Q, float), ug, zbb, zg, wzb, zbf, wzf)
    lj = json.load(open(LOOPS77))
    for lp in lj["loops"]: lp["vertices_xyz"] = tr(lp["vertices_xyz"]).tolist()
    lj["step"] = "D83"; lj["d83_stl"] = rel(stl); lj["d83_stl_sha256"] = sha
    json.dump(lj, open(os.path.join(OUT, "loops-d83.json"), "w"), indent=2)
    pts = np.vstack([np.asarray(lp["vertices_xyz"], float) for lp in lj["loops"]])
    _, d, _ = trimesh.proximity.closest_point(saved, pts); loop_gap = float(d.max())
    br = json.load(open(BEADS77))
    for bd in br["beads"]:
        for key in ("base_ring_loop_vertices", "top_ring_vertices", "top_ring_inner_vertices"):
            if key in bd: bd[key] = tr(bd[key]).tolist()
    br["step"] = "D83"; br["d83_stl"] = rel(stl); br["d83_stl_sha256"] = sha
    json.dump(br, open(os.path.join(OUT, "beads-d83-report.json"), "w"), indent=2)
    topology = {"components": len(E.to_man(saved).decompose()), "genus": int(E.to_man(saved).genus()),
                "watertight": bool(saved.is_watertight), "zero_area_triangles": cheap["zero_area_triangles"],
                "loop_gap_mm": round(loop_gap, 4)}
    rep.update({"stl": rel(stl), "stl_sha256": sha, "after_full": {k: ff1m[k] for k in ("front_max_mm", "front_mean_mm", "back_corrected_max_mm", "back_corrected_mean_mm")},
                "topology": topology, "pictures": {k: rel(v) for k, v in pics.items()},
                "back_pictures": {"back_vs_reference": rel(p1), "back_difference": rel(p2)},
                "outline_pictures": {"before": rel(p3), "after": rel(p4)}, "top_change_picture": rel(p5)})
    json.dump(rep, open(os.path.join(FAST, "job-d83-report.json"), "w"), indent=2)
    print(json.dumps({k: rep[k] for k in ("stl_sha256", "front_vs_back_outline_after", "full_after", "topology", "elapsed_s")}, indent=2), flush=True)
    CLK.write("script_stop %.2f %s\n" % (time.time() - T0, time.strftime("%H:%M:%S", time.gmtime()))); CLK.flush()


if __name__ == "__main__":
    main()
